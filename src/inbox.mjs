// Read real court notices (DJEN, public CNJ API), let an open model on Nebius Token Factory
// say whether the notice opens a deadline and quote the sentence that sets it; the date itself
// comes only from the deterministic engine (deadline.js). A quote not found in the notice is refused.
import { computeDeadline, computeEditalChain, STATE } from './deadline.js';

const DJEN = 'https://comunicaapi.pje.jus.br/api/v1/comunicacao';
const TF = 'https://api.tokenfactory.nebius.com/v1/chat/completions';

// DJEN texts arrive with HTML entities (&aacute;, &ccedil;); a quote check against the raw text refused correct quotes.
const MARK = { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', uml: '\u0308', cedil: '\u0327' };
const NAMED = { nbsp: ' ', amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", ordm: 'º', ordf: 'ª', sect: '§', deg: '°' };
const entity = (m, n) => n[0] === '#' ? String.fromCodePoint(n[1] === 'x' ? parseInt(n.slice(2), 16) : Number(n.slice(1)))
  : NAMED[n] ?? (MARK[n.slice(1)] ? (n[0] + MARK[n.slice(1)]).normalize('NFC') : m);
export const plain = (html) => html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, entity).replace(/\s+/g, ' ').trim();
const norm = (s) => s.normalize('NFC').replace(/\s+([,.;:)])/g, '$1').replace(/\s+/g, ' ').trim().toLowerCase(); // court texts write '15 dias , que'

export async function fetchNotices({ tribunal, date, oab, uf, perPage = 20, page = 1 }) {
  const q = new URLSearchParams({ itensPorPagina: String(perPage), pagina: String(page) });
  if (tribunal) q.set('siglaTribunal', tribunal);
  if (date) { q.set('dataDisponibilizacaoInicio', date); q.set('dataDisponibilizacaoFim', date); }
  if (oab) { q.set('numeroOab', oab); q.set('ufOab', uf); }
  const r = await fetch(`${DJEN}?${q}`, { headers: { 'User-Agent': 'Mozilla/5.0 prazo-inbox' } });
  if (!r.ok) throw new Error(`DJEN HTTP ${r.status}`);
  const d = await r.json();
  return d.items.map((i) => ({ id: i.id, date: i.data_disponibilizacao, court: i.siglaTribunal, organ: i.nomeOrgao,
    kind: i.tipoComunicacao, process: i.numeroprocessocommascara || i.numero_processo, link: i.link, text: plain(i.texto || '') }));
}

const PROMPT = `You read one Brazilian court notice (intimação). Answer ONLY a JSON object:
{"opens_deadline": true|false, "days": integer|null, "starts_after_another_period": true|false, "counting": "business"|"calendar"|null,
 "action": "what the party must do, in English, max 12 words"|null, "quote": "exact sentence copied from the notice that sets the deadline"|null}
Rules: days only if the notice states a number of days (words or digits). Civil/labour deadlines count business days unless the notice says "dias corridos".
If the notice orders an action without a number of days, opens_deadline=true, days=null. If it only informs (juntada, certidão, distribuição), opens_deadline=false.
starts_after_another_period=true when the days only start after another period ends (e.g. "que fluirá após o decurso do prazo do edital").
The quote must be copied character by character from the notice. Never compute a date.`;

export async function askModel(text, { key, model, fetchImpl = fetch }) {
  const r = await fetchImpl(TF, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, temperature: 0, max_tokens: 300, response_format: { type: 'json_object' },
      // reasoning models (Nemotron) spend the 300 tokens thinking and return content null; the answer is a short JSON
      chat_template_kwargs: { enable_thinking: false },
      messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: text.slice(0, 6000) }] }) });
  if (!r.ok) throw new Error(`Token Factory HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const d = await r.json();
  const c = d.choices?.[0];
  if (!c?.message?.content) throw new Error(`no answer from ${model} (finish_reason ${c?.finish_reason})`);
  return { answer: JSON.parse(c.message.content), usage: d.usage };
}

const ORDER_WORDING = /dever[áa]\s+(?:a|o)\s+parte/i;
const CHAINED_WORDING = /(?:fluir[áa]|correr[áa]|contar-se-[áa])\s+(?:a\s+partir\s+d[oe]|ap[óo]s)\s+(?:o\s+)?(?:decurso|t[ée]rmino|fim)/i;
const EDITAL_HEAD = /edital[\s\S]{0,160}?prazo de\s+(\d+)\s*(?:\([^)]*\))?\s*dias/i;
const PRAZO_DAYS = /prazo de\s+(\d+)\s*(?:\([^)]*\))?\s*dias/gi;

export function editalDaysIn(text) {
  const m = text.match(EDITAL_HEAD);
  return m ? Number(m[1]) : null;
}

// Distinct day-counts named as "prazo de N dias", excluding the edital dilação itself.
export function responseDaysIn(text, editalDays) {
  const found = [...text.matchAll(PRAZO_DAYS)].map((m) => Number(m[1])).filter((n) => n !== editalDays);
  const uniq = [...new Set(found)];
  return uniq.length === 1 ? uniq[0] : null;
}

function chainedDecision(notice, a, uf) {
  const base = { status: 'needs_lawyer', reason: 'chained period: the days start only after another period (e.g. the edital) ends',
    days: a.days, action: a.action, quote: a.quote };
  const edital_days = editalDaysIn(notice.text);
  const response_days = edital_days ? responseDaysIn(notice.text, edital_days) : null;
  if (!edital_days || !response_days) return base;
  if (Number.isInteger(a.days) && a.days !== response_days) return base;
  const calendar_edital = computeEditalChain({ madeAvailable: notice.date, editalDays: edital_days, responseDays: response_days, editalCounting: 'calendar', uf: STATE[uf] ? uf : '' });
  const business_edital = computeEditalChain({ madeAvailable: notice.date, editalDays: edital_days, responseDays: response_days, editalCounting: 'business', uf: STATE[uf] ? uf : '' });
  return { ...base, edital_days, response_days, candidates: { calendar_edital, business_edital },
    reason: 'chained period: STJ 3rd Turma (REsp 2.205.765) counts the edital dilação in calendar days and the 4th Turma (REsp 1.933.297) in business days; both candidate dues are shown and neither is written as the due date' };
}

// The model proposes, this decides: an ungrounded quote or a missing number never becomes a date.
export function decide(notice, a) {
  const uf = (notice.process || '').match(/\.8\.26\./) ? 'SP' : (notice.process || '').match(/\.8\.19\./) ? 'RJ' : '';
  // the text, not the model flag, has the last word on the two misses measured with Nemotron (TJSP 17/12)
  if (!a.opens_deadline) return ORDER_WORDING.test(notice.text)
    ? { status: 'needs_lawyer', reason: 'the notice orders the party ("deverá a parte") but the model said nothing opens', action: a.action ?? null, quote: a.quote ?? null }
    : { status: 'no_deadline', action: null };
  if (!a.quote || !norm(notice.text).includes(norm(a.quote))) return { status: 'refused_ungrounded_quote', quote: a.quote };
  if (a.starts_after_another_period || CHAINED_WORDING.test(notice.text)) return chainedDecision(notice, a, uf);
  if (!Number.isInteger(a.days)) return { status: 'needs_lawyer', reason: 'action ordered without a number of days (CPC 218 §3 default 5 days applies only if the judge set none)', action: a.action, quote: a.quote };
  const r = computeDeadline({ madeAvailable: notice.date, days: a.days, counting: a.counting === 'calendar' ? 'calendar' : 'business', uf: STATE[uf] ? uf : '' });
  return { status: 'due', due: r.due, start: r.start, days: a.days, counting: a.counting, action: a.action, quote: a.quote, skipped: r.skipped.length };
}
