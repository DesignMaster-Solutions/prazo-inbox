// Local court calendars. Sources are quoted next to each entry in src/places.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../src/inbox.mjs';
import { placeOf } from '../src/places.js';
import { renderInbox } from '../src/page.mjs';

const text = 'Manifeste-se a parte autora, no prazo de 15 (quinze) dias, sobre a contestação.';
const answer = { opens_deadline: true, days: 15, counting: 'business', action: 'reply', quote: 'no prazo de 15 (quinze) dias' };
const at = (process, organ, extra = '') => ({ date: '2026-12-17', process, organ, text: text + extra });
const TJSP = '1000123-45.2026.8.26.0100', TRT2 = '1000123-45.2026.5.02.0005';

test('city of São Paulo: 25 January does not count, in the central and the regional courts', () => {
  for (const organ of ['22ª Vara Cível - Foro Central Cível', 'UPJ da 1ª a 5ª Varas Cíveis - Regional XI - Pinheiros'])
    assert.equal(decide(at(TJSP, organ), answer).due, '2027-02-15', organ);
});
test('the rest of the state still counts 25 January', () => {
  for (const organ of ['UPJ da 5ª a 8ª Varas Cíveis da Comarca de Ribeirão Preto', '10ª Vara Cível - Campinas', 'Foro Regional de Vila Mimosa'])
    assert.equal(decide(at(TJSP, organ), answer).due, '2027-02-12', organ);
});
test('TRT2 restarts on 25 January 2027, and on the 26th in the city of São Paulo (Portaria GP/CR 30/2026), and closes on Ash Wednesday (Portaria GP 19/2026)', () => {
  const out = decide(at(TRT2, '1ª Vara do Trabalho de Diadema'), answer), city = decide(at(TRT2, '5ª Vara do Trabalho de São Paulo'), answer);
  assert.deepEqual([out.start, out.due], ['2027-01-25', '2027-02-17']);
  assert.deepEqual([city.start, city.due], ['2027-01-26', '2027-02-18']);
});
test('a TRT2 appeal panel sits in the capital whatever court the case came from', () => {
  assert.equal(decide(at('1000123-45.2026.5.02.0442', '10ª Turma - Cadeira 1'), answer).start, '2027-01-26');
});
test('what the TRT2 extension leaves out (urgent measures, precatório) is never dated later: it goes to the lawyer', () => {
  for (const extra of [' Defiro a tutela de urgência.', ' Expeça-se o precatório.'])
    assert.equal(decide(at(TRT2, '1ª Vara do Trabalho de Diadema', extra), answer).status, 'needs_lawyer');
  // outside the two extra days the wording changes nothing
  assert.equal(decide({ ...at(TRT2, '1ª Vara do Trabalho de Diadema', ' Defiro a tutela de urgência.'), date: '2027-03-02' }, answer).status, 'due');
});
test('labour courts of SP and RJ get their state holidays', () => {
  const july = (process) => decide({ ...at(process, ''), date: '2027-07-05' }, { ...answer }).due;
  assert.equal(july('1000123-45.2026.5.15.0051'), july('1000123-45.2026.8.26.0506'));
  assert.notEqual(july('1000123-45.2026.5.15.0051'), july('1000123-45.2026.8.13.0051'));
  assert.equal(placeOf({ process: '1000123-45.2026.5.01.0051' }).uf, 'RJ');
});
test('chained candidates use the same local calendar', () => {
  const edital = { ...at(TJSP, '22ª Vara Cível - Foro Central Cível'),
    text: 'EDITAL DE CITAÇÃO - PRAZO DE 20 DIAS. no prazo de 15 dias, que fluirá após o decurso do prazo do presente edital, apresente resposta' };
  const d = decide(edital, { ...answer, starts_after_another_period: true, quote: 'no prazo de 15 dias, que fluirá após o decurso do prazo do presente edital' });
  assert.deepEqual([d.candidates.calendar_edital.due, d.candidates.business_edital.due], ['2027-02-15', '2027-03-15']);
});
test('the card names the local days that moved the date, and says what the calendar does not cover', () => {
  const row = (organ) => { const n = at(TJSP, organ); return { ...n, decision: decide(n, answer) }; };
  const city = renderInbox([row('22ª Vara Cível - Foro Central Cível')], { title: 't' });
  assert.match(city, /2027-01-25: feriado municipal/);
  assert.match(renderInbox([row('10ª Vara Cível - Campinas')], { title: 't' }), /can only move the due date later/);
});

// Measured on 16 Dec 2026, TRF4: Qwen answered "calendar" for a civil 30-day order and the date fell inside the recess.
const order = (text) => ({ date: '2026-12-16', process: '5000123-45.2026.4.04.7100', organ: '5ª Vara Federal de Porto Alegre', text });
const says = (counting) => ({ opens_deadline: true, days: 30, counting, action: 'x', quote: 'no prazo de 30 dias' });
test('the notice, not the model, says when days are calendar days (CPC 219)', () => {
  const civil = order('Intima-se a parte exequente para prestar contas, no prazo de 30 dias, juntando nota fiscal.');
  assert.deepEqual([decide(civil, says('calendar')).due, decide(civil, says('calendar')).counting], ['2027-03-04', 'business']);
  const running = order('Intima-se a parte exequente para prestar contas, no prazo de 30 dias corridos.');
  assert.deepEqual([decide(running, says('business')).due, decide(running, says('business')).counting], ['2027-01-18', 'calendar']);
});
test('child and youth cases count calendar days by law (ECA 152 §2): the lawyer confirms', () => {
  assert.equal(decide({ ...order('Manifeste-se a parte no prazo de 30 dias.'), organ: 'Vara da Infância e da Juventude' }, says('business')).status, 'needs_lawyer');
});
test('days only the court closes, and the municipal holiday of a labour court city (acts in prazo-certo/parity/acts)', () => {
  const at15 = (process, organ, date) => decide({ ...at(process, organ), date }, answer).due;
  assert.equal(at15(TJSP, '10ª Vara Cível - Campinas', '2027-05-18'), '2027-06-11'); // 28 May, TJSP
  assert.equal(at15(TRT2, '1ª Vara do Trabalho de Santo André', '2027-03-29'), '2027-04-22'); // 8 April, Santo André
  assert.equal(at15(TRT2, '1ª Vara do Trabalho de Diadema', '2027-03-29'), '2027-04-20');
});

test('TRF3: 25 January closes the seat, the appeal panels and the courts of the capital, not the interior nor Mato Grosso do Sul', () => {
  const due = (origin, organ, head = '') => decide({ ...at(`5000123-45.2026.4.03.${origin}`, organ), text: head + text }, answer).due;
  const seat = 'Tribunal Regional Federal da 3ª Região 2ª Turma Avenida Paulista, 1842, Bela Vista, São Paulo - SP ';
  for (const [origin, organ, head] of [['6137', 'Gab. 04 - JUÍZA CONVOCADA', seat], ['9999', 'Gab. 49 - DES. FED.', seat],
    ['6124', 'Gab. Vice Presidência', 'Vice Presidência Condomínio Cetenco Plaza - Torre Sul, 1842, Bela Vista, São Paulo - SP '],
    ['6302', 'Juiz Federal para Admissibilidade da 15ª TR SP'], ['6301', '1ª Vara Gabinete JEF de São Paulo'], ['6100', '17ª Vara Cível Federal de São Paulo']])
    assert.equal(due(origin, organ, head), '2027-02-15', organ);
  for (const [origin, organ] of [['6342', '1ª Vara Gabinete JEF de Barueri'], ['6201', '2º Juiz Federal da 1ª TR MS'], ['6000', 'Gab. 10 - Turma Regional de Mato Grosso do Sul']])
    assert.equal(due(origin, organ), '2027-02-12', organ);
});
test('TRF3 closes on 28 May in both states, and on 9 July only in São Paulo', () => {
  const due = (origin, organ, date) => decide({ ...at(`5000123-45.2026.4.03.${origin}`, organ), date }, { ...answer }).due;
  assert.equal(due('6105', '5ª Vara Federal de Campinas', '2027-05-18'), '2027-06-11');
  assert.equal(due('6000', '6ª Vara Federal de Campo Grande', '2027-05-18'), '2027-06-11');
  assert.equal(due('6105', '5ª Vara Federal de Campinas', '2027-06-28'), '2027-07-21');
  assert.equal(due('6000', '6ª Vara Federal de Campo Grande', '2027-06-28'), '2027-07-20');
});
