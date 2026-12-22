import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderInbox } from '../src/page.mjs';

const rows = [
  { id: 1, process: 'P-none', organ: 'Vara A', date: '2026-12-17', decision: { status: 'no_deadline' }, text: 'Juntada de certidão.' },
  { id: 2, process: 'P-chain', organ: 'Vara B', date: '2026-12-17', text: 'Edital... no prazo de 15 dias, que fluirá após o decurso do prazo do edital.',
    decision: { status: 'needs_lawyer', reason: 'chained period', quote: 'no prazo de 15 dias',
      candidates: { calendar_edital: { due: '2027-02-12' }, business_edital: { due: '2027-03-01' } } } },
  { id: 3, process: 'P-due', organ: 'Vara <C>', date: '2026-12-17', text: 'Manifeste-se no prazo de 5 dias <script>alert(1)</script>.',
    decision: { status: 'due', due: '2027-01-27', days: 5, action: 'reply', quote: 'no prazo de 5 dias' } },
  { id: 4, error: 'no answer from model' },
];

test('dated notices come first, then the lawyer queue, then the rest', () => {
  const html = renderInbox(rows, { title: 't' });
  const at = (s) => html.indexOf(s);
  assert.ok(at('P-due') < at('P-chain') && at('P-chain') < at('P-none'));
});

test('notice text is escaped, never injected', () => {
  const html = renderInbox(rows, { title: 't' });
  assert.ok(!html.includes('<script>alert(1)'));
  assert.ok(html.includes('&lt;script&gt;') && html.includes('Vara &lt;C&gt;'));
});

test('grounded quote is highlighted inside the notice and chained notices show both candidates, no due date', () => {
  const html = renderInbox(rows, { title: 't' });
  assert.ok(html.includes('<mark>no prazo de 5 dias</mark>'));
  const chain = html.slice(html.indexOf('P-chain'), html.indexOf('P-none'));
  assert.ok(chain.includes('2027-02-12') && chain.includes('2027-03-01'));
  assert.ok(!/class="due"/.test(chain));
});

test('counts per status and errors are visible in the header', () => {
  const html = renderInbox(rows, { title: 't' });
  assert.match(html, /1 dated · 1 to the lawyer · 1 no deadline · 0 refused · 1 error/);
});

test('the big due-date style applies to the date line only, not to the whole dated card', () => {
  assert.doesNotMatch(renderInbox(rows, { title: 't' }), /[}\s,]\.due\{/);
});

test('a dated card tells the lawyer to confirm the sentence, with the measured error rate', () => {
  const html = renderInbox(rows, { title: 't' });
  const due = html.slice(html.indexOf('P-due'), html.indexOf('P-chain'));
  assert.match(due, /Proposed date: confirm the highlighted sentence/);
  assert.ok(!html.slice(html.indexOf('P-chain')).includes('Proposed date'));
});
