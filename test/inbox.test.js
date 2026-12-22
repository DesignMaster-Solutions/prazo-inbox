import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, plain, askModel } from '../src/inbox.mjs';

const notice = { date: '2026-12-17', process: '1000123-45.2026.8.26.0100',
  text: plain('<p>Manifeste-se a parte autora, no prazo de 15 (quinze) dias, sobre a contestação.</p>') };

test('grounded quote with days becomes a date from the engine, never from the model', () => {
  const d = decide(notice, { opens_deadline: true, days: 15, counting: 'business', action: 'reply', quote: 'no prazo de 15 (quinze) dias' });
  assert.equal(d.status, 'due');
  assert.equal(d.due, '2027-02-12'); // same date the parity-checked engine gives on the live Prazo Certo site
});

test('quote that is not in the notice is refused', () => {
  const d = decide(notice, { opens_deadline: true, days: 5, counting: 'business', quote: 'no prazo de 5 dias' });
  assert.equal(d.status, 'refused_ungrounded_quote');
});

test('order without a number of days goes to the lawyer, not to a guessed date', () => {
  const d = decide(notice, { opens_deadline: true, days: null, quote: 'Manifeste-se a parte autora' });
  assert.equal(d.status, 'needs_lawyer');
});

test('informative notice opens nothing', () => {
  const list = { ...notice, text: 'Processo 1000123-45.2026.8.26.0100 distribuído para 1ª Vara Cível na data 15/12/2026' };
  assert.equal(decide(list, { opens_deadline: false }).status, 'no_deadline');
  assert.equal(decide(notice, { opens_deadline: false }).status, 'needs_lawyer'); // the notice does set 15 days: the model is wrong
});

test('model call sends JSON mode to Token Factory and parses the answer', async () => {
  let sent;
  const fetchImpl = async (url, opt) => { sent = { url, body: JSON.parse(opt.body) };
    return { ok: true, json: async () => ({ choices: [{ message: { content: '{"opens_deadline":false}' } }], usage: { total_tokens: 9 } }) }; };
  const r = await askModel('x', { key: 'k', model: 'm', fetchImpl });
  assert.match(sent.url, /tokenfactory\.nebius\.com/);
  assert.equal(sent.body.response_format.type, 'json_object');
  assert.equal(r.answer.opens_deadline, false);
});

test('HTML entities from DJEN are decoded so a correct quote is accepted', () => {
  const n = { date: '2026-12-17', process: '', text: plain('no prazo de 15 (quinze) dias &uacute;teis, que fluir&aacute; ap&oacute;s, a&ccedil;&atilde;o &sect;2&ordm;') };
  assert.equal(n.text, 'no prazo de 15 (quinze) dias úteis, que fluirá após, ação §2º');
});

test('chained period (after the edital) never gets a date counted from publication', () => {
  const d = decide(notice, { opens_deadline: true, days: 15, starts_after_another_period: true, quote: 'no prazo de 15 (quinze) dias' });
  assert.equal(d.status, 'needs_lawyer');
  assert.equal(d.due, undefined);
});

const editalText = 'EDITAL DE CITAÇÃO - PRAZO DE 20 DIAS. para que, no prazo de 15 dias, que fluirá após o decurso do prazo do presente edital, apresente resposta';
const editalAnswer = { opens_deadline: true, days: 15, starts_after_another_period: true, counting: 'business',
  quote: 'no prazo de 15 dias, que fluirá após o decurso do prazo do presente edital' };

test('chained edital with both periods in the text shows two candidate dues and never a single due', () => {
  const n = { date: '2027-03-02', process: '1000123-45.2026.8.26.0100', text: editalText };
  const d = decide(n, editalAnswer);
  assert.equal(d.status, 'needs_lawyer');
  assert.equal(d.due, undefined);
  assert.equal(d.edital_days, 20);
  assert.equal(d.response_days, 15);
  assert.equal(d.candidates.calendar_edital.due, '2027-04-15');
  assert.equal(d.candidates.business_edital.due, '2027-04-26');
  const plain = decide({ ...n, text: notice.text }, { opens_deadline: true, days: 15, counting: 'business', quote: 'no prazo de 15 (quinze) dias' });
  assert.equal(plain.due, '2027-03-24');
  assert.notEqual(d.candidates.calendar_edital.due, plain.due);
  assert.notEqual(d.candidates.business_edital.due, plain.due);
});

test('during the forensic recess a 20-day calendar edital can land on the same due as a plain 15-day count', () => {
  const n = { date: '2026-12-17', process: '1000123-45.2026.8.26.0100', text: editalText };
  const d = decide(n, editalAnswer);
  const plain = decide({ ...n, text: notice.text }, { opens_deadline: true, days: 15, counting: 'business', quote: 'no prazo de 15 (quinze) dias' });
  assert.equal(d.status, 'needs_lawyer');
  assert.equal(d.due, undefined);
  assert.equal(plain.due, '2027-02-12');
  assert.equal(d.candidates.calendar_edital.due, '2027-02-12'); // recess swallows the 20 calendar days
  assert.equal(d.candidates.business_edital.due, '2027-03-12');
});

test('chained edital without the edital length in the text stays with the lawyer and has no candidates', () => {
  const n = { date: '2026-12-17', process: '', text: 'para que, no prazo de 15 dias, que fluirá após o decurso do prazo do presente edital, apresente resposta' };
  const d = decide(n, { opens_deadline: true, days: 15, starts_after_another_period: true, quote: 'no prazo de 15 dias, que fluirá após o decurso do prazo do presente edital' });
  assert.equal(d.status, 'needs_lawyer');
  assert.equal(d.candidates, undefined);
});

test('edital with two response periods (pay in 3 or object in 15) stays with the lawyer and has no candidates', () => {
  const n = { date: '2026-12-17', process: '1000123-45.2026.8.26.0100',
    text: 'EDITAL DE CITAÇÃO - PRAZO DE 20 DIAS. no prazo de 03 (três) dias, efetue o pagamento. para opor embargos no prazo de 15 dias. Os prazos fluirão após o decurso do prazo do presente edital ( 20 dias ).' };
  const d = decide(n, { opens_deadline: true, days: null, starts_after_another_period: true,
    quote: 'Os prazos fluirão após o decurso do prazo do presente edital ( 20 dias ).' });
  assert.equal(d.status, 'needs_lawyer');
  assert.equal(d.candidates, undefined);
});

test('a space before punctuation in the court text does not refuse a faithful quote', () => {
  const n = { date: '2026-12-17', process: '', text: 'intime-se a parte autora, no prazo de 15 dias , que fluirá' };
  assert.equal(decide(n, { opens_deadline: true, days: 15, quote: 'no prazo de 15 dias, que fluirá' }).status, 'due');
});

test('reasoning model: thinking is turned off and an empty answer is an explicit error, not a crash in decide', async () => {
  let sent;
  const fetchImpl = async (_u, o) => { sent = JSON.parse(o.body);
    return { ok: true, json: async () => ({ choices: [{ finish_reason: 'length', message: { content: null } }], usage: {} }) }; };
  await assert.rejects(askModel('x', { key: 'k', model: 'nvidia/nemotron-3-super-120b-a12b', fetchImpl }), /no answer from nvidia\/nemotron-3-super-120b-a12b \(finish_reason length\)/);
  assert.deepEqual(sent.chat_template_kwargs, { enable_thinking: false });
});

test('text says the days run after the edital: chained even when the model flag says otherwise (Nemotron, TJSP 17/12)', () => {
  const n = { date: '2026-12-17', process: 'x', text: plain('EDITAL DE INTIMAÇÃO, EXPEDIDO COM PRAZO DE 20 DIAS. para que, no prazo de 30 (trinta) dias, fluirá após o decurso do prazo deste edital, cumpra a obrigação') };
  const d = decide(n, { opens_deadline: true, days: 30, starts_after_another_period: false, counting: 'calendar',
    quote: 'para que, no prazo de 30 (trinta) dias, fluirá após o decurso do prazo deste edital, cumpra a obrigação' });
  assert.equal(d.status, 'needs_lawyer');
  assert.equal(d.due, undefined);
  assert.equal(d.response_days, 30);
});

test('"deverá a parte" in the text goes to the lawyer even when the model says nothing opens (Nemotron missed 3 of 20)', () => {
  const n = { date: '2026-12-17', process: 'x', text: plain('ATO ORDINATÓRIO Haja vista determinação evento 67, deverá a parte autora indicar quais endereços pretende a tentativa de citação.') };
  const d = decide(n, { opens_deadline: false, days: null, quote: null });
  assert.equal(d.status, 'needs_lawyer');
  assert.equal(d.due, undefined);
});
