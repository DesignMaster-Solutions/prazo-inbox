// Each case is a mistake measured on the 45 labelled notices (labels/), with invented parties.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, askModel } from '../src/inbox.mjs';
const n = (text) => ({ date: '2026-12-17', process: '', text });
const says = (days, quote) => ({ opens_deadline: true, days, counting: 'business', quote });
const nothing = { opens_deadline: false };

test('hours never become days', () => {
  const t = 'Intime-se a requerente para pagamento das custas, no prazo de 48 horas.';
  for (const d of [48, 2]) assert.equal(decide(n(t), says(d, 'no prazo de 48 horas')).status, 'needs_lawyer');
});
test('days counted back from an event are not counted forward, even when the quote stops early', () => {
  const t = 'Faculta-se a apresentação de quesitos até 5 dias úteis antes da data da realização da perícia.';
  assert.equal(decide(n(t), says(5, 'Faculta-se a apresentação de quesitos até 5 dias úteis')).status, 'needs_lawyer');
});
const labour = (who) => `ATOrd RECLAMANTE: ANA TESTE RECLAMADO: OBRA TESTE LTDA DESPACHO Intime-se a 1ª reclamada para que, no prazo de 10 dias, proceda à baixa na CTPS. Intimado(s) / Citado(s) - ${who}`;
const labourQuote = 'Intime-se a 1ª reclamada para que, no prazo de 10 dias, proceda à baixa na CTPS';
test('days that belong to the other party are not dated for the addressee', () => {
  assert.equal(decide(n(labour('ANA TESTE')), says(10, labourQuote)).status, 'needs_lawyer');
  assert.equal(decide(n(labour('OBRA TESTE LTDA')), says(10, labourQuote)).status, 'due');
});
test('two different periods in one notice go to the lawyer', () => {
  const t = 'Intime-se a União no prazo de 10 dias. Intime-se a autora para réplica no prazo de 15 (quinze) dias.';
  assert.equal(decide(n(t), says(15, 'no prazo de 15 (quinze) dias')).status, 'needs_lawyer');
});
test('a number of days that is not in the quote is not dated', () => {
  assert.equal(decide(n('Manifeste-se no prazo de 15 (quinze) dias.'), says(5, 'no prazo de 15 (quinze) dias')).status, 'needs_lawyer');
  assert.equal(decide(n('Concede-se ao autor o prazo de cinco dias para juntar carta.'), says(5, 'o prazo de cinco dias')).status, 'due');
});
test('"nothing opens" needs proof: rulings, sealed texts and pointers go to the lawyer with the reason', () => {
  const ruling = decide(n('SENTENÇA Diante da satisfação da obrigação, JULGO EXTINTO o cumprimento de sentença.'), nothing);
  assert.equal(ruling.status, 'needs_lawyer');
  assert.match(ruling.reason, /appeal/);
  assert.match(decide(n('Processo sigiloso Para visualização do documento, consulte os autos digitais'), nothing).reason, /not in the notice/);
  assert.equal(decide(n('Tomar ciência do(a) Intimação de ID fc1af03.'), nothing).status, 'needs_lawyer');
});
test('distribution lists and payment-order notices stay informative', () => {
  assert.equal(decide(n('Processo 1 distribuído para 12ª Turma na data 15/12/2026 Para maiores informações, clique no link'), nothing).status, 'no_deadline');
  assert.equal(decide(n('Fica o beneficiário intimado de que foi expedido alvará judicial para liberação de valores'), nothing).status, 'no_deadline');
});
test('the order at the end of a long ruling reaches the model', async () => {
  let sent;
  const fetchImpl = async (_, o) => { sent = o.body; return { ok: true, json: async () => ({ choices: [{ message: { content: '{}' } }] }) }; };
  await askModel('x'.repeat(26000) + ' FIM DO TEXTO', { key: 'k', model: 'm', fetchImpl });
  assert.match(sent, /FIM DO TEXTO/);
  assert.equal(decide(n('x'.repeat(40001) + ' no prazo de 15 dias'), says(15, 'no prazo de 15 dias')).status, 'needs_lawyer');
});

// Measured on the first held-out set (labels/2026-12-16.json): 5 of the 6 dates written there were wrong.
const notDated = (text, days, quote) => assert.equal(decide(n(text), says(days, quote)).status, 'needs_lawyer');
test('days given to the INSS, the expert or an employer are not the addressee\'s', () => {
  notDated('Diante do exposto, intime-se o INSS para, no prazo de 09 (nove) dias, ponderar sobre acordo.', 9, 'no prazo de 09 (nove) dias');
  notDated('Após a preclusão desta decisão, intime-se o perito para, no prazo de 10 dias, apresentar cálculos.', 10, 'no prazo de 10 dias');
  notDated('A parte autora fica autorizada a REQUISITAR à empresa empregadora, no prazo de 30 dias, cópia do PPP.', 30, 'no prazo de 30 dias');
});
test('an extension, a conditional period and a criminal case go to the lawyer', () => {
  notDated('Fica deferido o pedido de dilação de prazo por 15 (quinze) dias.', 15, 'dilação de prazo por 15 (quinze) dias');
  notDated('Em caso de eventual oposição ao julgamento virtual, as partes deverão se manifestar no prazo de cinco dias.', 5, 'no prazo de cinco dias');
  notDated('Apelante(s) - MINISTÉRIO PÚBLICO - MPMG; Intimação: manifeste-se a parte no prazo de 5 dias.', 5, 'no prazo de 5 dias');
});
test('a second period written in words also counts as a second period', () => {
  notDated('Manifeste-se a ré no prazo de 10 dias. Depois, manifeste-se a autora em cinco dias.', 10, 'no prazo de 10 dias');
});
test('a plain order to the party is still dated', () => {
  const q = 'Intima-se a parte exequente para prestar contas, no prazo de 30 dias';
  assert.equal(decide(n(`ATO ORDINATÓRIO ${q}, juntando aos autos nota fiscal.`), says(30, q)).status, 'due');
});

test('left over by the third set: bank, "if an appeal is filed", and a court merely named "Cível e Criminal"', () => {
  notDated('Encaminhe-se esta decisão ao Banco do Brasil S/A (Agência 1) para proceder, no prazo de até 10 (dez) dias, à transferência.', 10, 'no prazo de até 10 (dez) dias');
  notDated('Na hipótese de interposição de agravo, intime-se a parte recorrida para contrarrazões no prazo de 15 (quinze) dias.', 15, 'no prazo de 15 (quinze) dias');
  const q = 'Intimar o(a) recorrido(a) para, no prazo de 10 (dez) dias, querendo, apresentar contrarrazões';
  assert.equal(decide(n(`4ª Vara Federal de Juizado Especial Cível e Criminal ATO ORDINATÓRIO ${q}.`), says(10, q)).status, 'due');
});

// v9, after the first blind run of v8 (18 Dec): a date needs proof of who must act and of when the days start.
test('no date when the sentence does not say which party must act, or starts the days from something else (4 real notices)', () => {
  const refuse = (text, days, quote) => {
    const d = decide({ date: '2026-12-18', process: 'x', text }, { opens_deadline: true, days, starts_after_another_period: false, quote });
    assert.equal(d.status, 'needs_lawyer', text);
    assert.equal(d.due, undefined);
  };
  refuse('Vistos. Determino providências para ser implementado e comprovado nos autos, no prazo de 10 dias, o beneficio concedido nos termos do acórdão, em favor da parte autora.', 10, 'no prazo de 10 dias');
  refuse('ATO ORDINATÓRIO Mediante o preparo da taxa de intimação postal, intime-se o(a) executado(a) do bloqueio realizado para as manifestações pertinentes, no prazo de 05 (cinco) dias.', 5, 'no prazo de 05 (cinco) dias.');
  refuse('Indefiro o pedido. Realizada a pesquisa pelo SNIPER, dê-se vista ao exequente para manifestação, no prazo de 5 (cinco) dias.', 5, 'dê-se vista ao exequente para manifestação, no prazo de 5 (cinco) dias.');
  refuse('Durante o prazo de 10 (dez) dias, subsequentes ao protocolo de sua petição, o patrono continuará a representar o mandante.', 10, 'Durante o prazo de 10 (dez) dias, subsequentes ao protocolo de sua petição');
  refuse('Intime-se a parte autora para, no prazo de 10 dias, contados da audiência, juntar documentos.', 10, 'no prazo de 10 dias');
});

test('a plain order to a named party still gets its date, wherever the quote starts', () => {
  const date = (text, days, quote) => assert.equal(
    decide({ date: '2026-12-18', process: 'x', text }, { opens_deadline: true, days, starts_after_another_period: false, quote }).status, 'due', text);
  date('Ouça-se o (a) credor(a) sobre o depósito efetuado. Silêncio interpretado como anuência. Prazo: 05 dias.', 5, 'Prazo: 05 dias.');
  date('Evento 93. Fica a parte exequente intimada (a contar da publicação deste no DJEN) para se manifestar no prazo máximo de 05 dias.', 5, 'para se manifestar no prazo máximo de 05 dias.');
  date('Defiro o pedido e concedo à ré o prazo de 15 (quinze) dias para apresentar o extrato.', 15, 'o prazo de 15 (quinze) dias');
  date('Fixo prazo de 5 (cinco) dias para que o agravante instrua o recurso.', 5, 'Fixo prazo de 5 (cinco) dias');
});

// v10, after the blind run of v9 (TRT3, 18 Dec)
test('a notice published as an edital never gets a date: the wait is not always written in it', () => {
  const text = 'Estando a ré em lugar ignorado, fica INTIMADA para ciência do despacho: Dê-se vista às reclamadas, no prazo de 05 dias.';
  const a = { opens_deadline: true, days: 5, starts_after_another_period: false, quote: 'Dê-se vista às reclamadas, no prazo de 05 dias.' };
  const made = { date: '2026-12-18', process: 'x', text };
  assert.equal(decide({ ...made, kind: 'Intimação' }, a).status, 'due');
  assert.equal(decide({ ...made, kind: 'Edital' }, a).status, 'needs_lawyer');
});

// v11: the two wrong dates of the first blind round of v10 (TRF3, 18 Dec), the same with both models
test('days given to a creditor that is the National Treasury get no date; the same order to a private creditor does', () => {
  const order = 'DESPACHO Proceda à transferência do montante. Intime-se a parte exequente, com prazo de 5 dias. No silêncio, ao arquivo.';
  const a = { opens_deadline: true, days: 5, quote: 'Intime-se a parte exequente, com prazo de 5 dias.' };
  const at = (who) => decide({ date: '2026-12-18', process: '', text: `EXECUÇÃO FISCAL EXEQUENTE: ${who} EXECUTADO: FULANO DE TAL ${order}` }, a);
  assert.equal(at('UNIAO FEDERAL - FAZENDA NACIONAL').status, 'needs_lawyer');
  assert.equal(at('MUNICÍPIO DE CAMPINAS').status, 'needs_lawyer');
  assert.equal(at('PADARIA MODELO LTDA').due, '2027-01-27');
});

test('the public body on the other side does not take the date from the private claimant', () => {
  const n = { date: '2026-12-18', process: '', text: 'AUTOR: FULANA DE TAL REU: INSTITUTO NACIONAL DO SEGURO SOCIAL - INSS Intime-se a parte autora para se manifestar sobre a defesa do réu, no prazo de 5 dias.' };
  assert.equal(decide(n, { opens_deadline: true, days: 5, quote: 'Intime-se a parte autora para se manifestar sobre a defesa do réu, no prazo de 5 dias.' }).due, '2027-01-27');
});

test('days that open only with the answer of the other side get no date', () => {
  const n = { date: '2026-12-18', process: '', text: 'DESPACHO Cite-se o INSS. Com proposta ou manifestação do INSS, vista à parte autora para manifestação, no prazo de 10 (dez) dias. Intime-se.' };
  assert.equal(decide(n, { opens_deadline: true, days: 10, quote: 'vista à parte autora para manifestação, no prazo de 10 (dez) dias' }).status, 'needs_lawyer');
});

// v12: the three wrong dates of the blind round of v11 (TRF2 and TRF5, 18 Dec), the same with both models
test('no date when the public body is named only in the text, or when the order waits for an appeal or a defence', () => {
  const at = (text, days, quote) => decide({ date: '2026-12-18', process: '', text }, { opens_deadline: true, days, quote });
  const q = 'determino a intimação da parte ré a, no prazo de 15 (quinze) dias, se manifestar sobre os novos documentos';
  assert.equal(at(`Ação anulatória ajuizada por TREVO LTDA. em face da UNIÃO FEDERAL/FAZENDA NACIONAL, pedindo tutela. Assim, ${q}.`, 15, q).status, 'needs_lawyer');
  assert.equal(at(`Ação ajuizada por TREVO LTDA. em face da UNIÃO DE EDUCAÇÃO E CULTURA, pedindo tutela. Assim, ${q}.`, 15, q).due, '2027-02-12');
  assert.equal(at('SENTENÇA. Julgo improcedente. Interposto(s) recurso(s) contra a presente, intime(m)-se o(a)(s) recorrido(a)(s) para oferecer(em) resposta(s), em dez (10) dias.', 10, 'intime(m)-se o(a)(s) recorrido(a)(s) para oferecer(em) resposta(s), em dez (10) dias').status, 'needs_lawyer');
  assert.equal(at('DECISÃO [...] Apresentada contestação com documentos, intime-se a parte autora para impugnar, no prazo de 15 (quinze) dias.', 15, 'intime-se a parte autora para impugnar, no prazo de 15 (quinze) dias').status, 'needs_lawyer');
});
