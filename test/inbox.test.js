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
  assert.equal(decide(notice, { opens_deadline: false }).status, 'no_deadline');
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
});

test('a space before punctuation in the court text does not refuse a faithful quote', () => {
  const n = { date: '2026-12-17', process: '', text: 'no prazo de 15 dias , que fluirá' };
  assert.equal(decide(n, { opens_deadline: true, days: 15, quote: 'no prazo de 15 dias, que fluirá' }).status, 'due');
});
