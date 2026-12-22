// Read real court notices (DJEN, public CNJ API), let an open model on Nebius Token Factory
// say whether the notice opens a deadline and quote the sentence that sets it; the date itself
// comes only from the deterministic engine (deadline.js). A quote not found in the notice is refused.
import { computeDeadline, computeEditalChain } from './deadline.js';
import { placeOf, TRT2_EXTENSION } from './places.js';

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

const MAX_TEXT = 40000; // the order sits at the end of a ruling; a notice longer than this goes to the lawyer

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
      messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: text.slice(0, MAX_TEXT) }] }) });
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

function chainedDecision(notice, a, place) {
  const base = { status: 'needs_lawyer', reason: 'chained period: the days start only after another period (e.g. the edital) ends',
    days: a.days, action: a.action, quote: a.quote };
  const edital_days = editalDaysIn(notice.text);
  const response_days = edital_days ? responseDaysIn(notice.text, edital_days) : null;
  if (!edital_days || !response_days) return base;
  if (Number.isInteger(a.days) && a.days !== response_days) return base;
  const calendar_edital = computeEditalChain({ madeAvailable: notice.date, editalDays: edital_days, responseDays: response_days, editalCounting: 'calendar', ...place });
  const business_edital = computeEditalChain({ madeAvailable: notice.date, editalDays: edital_days, responseDays: response_days, editalCounting: 'business', ...place });
  return { ...base, edital_days, response_days, candidates: { calendar_edital, business_edital },
    reason: 'chained period: STJ 3rd Turma (REsp 2.205.765) counts the edital dilação in calendar days and the 4th Turma (REsp 1.933.297) in business days; both candidate dues are shown and neither is written as the due date' };
}

// "Nothing opens" is the costliest mistake (a missed appeal), so it needs proof: only these two texts are informative on their own.
const INFORMATIVE = /^Processo \S+ distribu[ií]do para|foi expedido alvar[áa] judicial para libera[çc][ãa]o/i;
const SEALED = /Processo sigiloso|^Tomar ci[êe]ncia d[oae()]+ \S+ de ID/i;
const RULING = /senten[çc]a|ac[óo]rd[ãa]o|julgo |julgamento|por unanimidade|por maioria|provimento|n[ãa]o-acolhidos|decis[ãa]o/i;
const WORDS = { um: 1, dois: 2, três: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20, trinta: 30, sessenta: 60 };

const SOMEONE_ELSE = /(?:intim|oficie|cite)\S*\s+(?:o|a|ao|à)\s+(?:r[ée]u?\s+)?(?:inss|uni[ãa]o|fazenda|perit[oa]|minist[ée]rio|munic[íi]pio|estado|ceab)|requisitar|ao empregador|encaminhe-se|oficie-se/;
const CRIMINAL = /(?:apela|recorr|agrava|embarga)\S* - minist[ée]rio p[úu]blico|a[çc][ãa]o penal|(?<!c[íi]vel e )\bcriminal\b/i;
const daysIn = (t, lead = '') => [...t.matchAll(new RegExp(`${lead}(\\d+|[a-zê]+)\\s*(?:\\([^)]*\\))?\\s*dias`, 'g'))].map((m) => WORDS[m[1]] ?? Number(m[1])).filter(Boolean);

// Left out of the TRT2 extension by its art. 2: skipping the two days here would show a date after the real one.
const NOT_EXTENDED = /urg[êe]n|tutela|liminar|precat[óo]rio|requisi[çc][ãa]o de pequeno valor|\bRPV\b/i;

const YOUTH = /inf[âa]ncia|\bECA\b/i;

function silentReason(text) {
  if (ORDER_WORDING.test(text)) return 'the notice orders the party ("deverá a parte") but the model said nothing opens';
  if (SEALED.test(text)) return 'the content is not in the notice (sealed case or a pointer to another document): open the case file';
  if (RULING.test(text)) return 'a ruling: the notice states no period, but an appeal period set by law may be running';
  return 'the model saw no deadline and the text is not a known informative notice: read it';
}

// The quote with the rest of its sentence: the model may stop quoting before "antes da perícia" or "corridos".
function sentenceOf(text, quote) {
  const t = norm(text), q = norm(quote), at = t.indexOf(q);
  return t.slice(0, at).split(/[.;:]/).pop() + q + t.slice(at + q.length).split(/[.;]/)[0];
}

// A date needs proof too (v9): an order next to the party it names, with the days running from the publication itself.
const PARTY = '(?:partes?|autora?s?|ré|réus?|reclamantes?|reclamad[oa]s?|exequentes?|executad[oa]s?|embarga(?:nte|d[oa])s?|requere(?:nte|ntes)|requerid[oa]s?|'
  + 'benefici[áa]ri[oa]s?|credor(?:a|es|\\(a\\))?|devedor(?:a|es)?|agrava(?:nte|d[oa])s?|apela(?:nte|d[oa])s?|recorr(?:ente|id[oa])s?|impugna(?:nte|d[oa])s?|interessad[oa]s?|v\\. ?s[ªa]|vossa senhoria)';
const ORDER = '(?:intim\\S*|fica[mr]?|vista|ou[çc]am?-se|providenciem?|conced[eo]\\S*|faculta\\S*|manifestem?(?:-se)?|dever[áa]o?|diga[m]?|esclare[çc]am?|junte[m]?|apresentem?|comprovem?|recolham?|para que)';
const ADDRESSED = new RegExp(`(?<![\\wà-ú])${ORDER}\\s[^.;:]{0,30}?(?<![\\wà-ú])${PARTY}(?![\\wà-ú])|intim[áa]-l[oa]s?`);
const OTHER_START = /(?:contad[oa]s?|a partir|a contar|subsequentes)(?: a partir)? (?:d[aeo]s?|a[os]?|à) (?!(?:data d[ae] )?(?:sua |presente |respectiva |efetiva )?(?:publica|intima|ci[êe]ncia))/;
const AFTER_EVENT = /(?:^|ordin[áa]t[óo]rio|despacho|decis[ãa]o|vistos|[-–])[\]\s]*(?:interpost|realizad|cumprid|efetuad|juntad|apresentad|recolhid|comprovad|decorrid|findo|transcorrid|certificad|ap[óo]s |com (?:a |o )?(?:vinda|juntada|resposta|proposta|manifesta[çc][ãa]o|contesta[çc][ãa]o|laudo|c[áa]lculos?|cumprimento|decurso)|vind[oa])|mediante (?:o|a|pr[ée]vi[oa]) (?:preparo|recolhimento|pagamento|comprova)/;

// A public body has its own periods and is notified through its own portal (CPC 183): "a parte exequente" may be the Treasury (v11).
const PUBLIC_ROLE = /(?<![\wà-ú])(exequente|executad[oa]|autora?|r[ée]u?|requerente|requerid[oa]|embargante|embargad[oa]|apelante|apelad[oa]|agravante|agravad[oa]|recorrente|recorrid[oa])(?:\([as]\))* ?: ?(?:uni[ãa]o(?! de )|fazenda|instituto nacional|inss|munic[íi]pio|estado d|minist[ée]rio)/g;
const PUBLIC_SUED = /em face d[aeo]s? (?:uni[ãa]o(?! de )|fazenda|instituto nacional|inss|munic[íi]pio|estado d)/; // some notices name the defendant only here
const DEFENDANT = /(?<![\wà-ú])r[ée]u?s?(?![\wà-ú])/;
const isPublicRole = (t, addressed) => (DEFENDANT.test(addressed) && PUBLIC_SUED.test(t)) || [...t.matchAll(PUBLIC_ROLE)].some(([, role]) =>
  /^r[ée]u?$/.test(role) ? DEFENDANT.test(addressed) : addressed.includes(role.replace(/[oa]$/, '')));

// Why a quoted number of days must not be counted forward for this addressee, or null when it may.
function undatable(text, a) {
  if (text.length > MAX_TEXT) return 'the notice is longer than what the model read';
  const t = norm(text), q = norm(a.quote), sentence = sentenceOf(text, a.quote);
  if (!daysIn(q).includes(a.days)) return 'the quoted sentence does not say that number of days (hours are not days)';
  if (/anteced[êe]ncia|dias (?:úteis |corridos )?antes/.test(sentence)) return 'the days are counted back from an event, not forward from publication';
  if (/dila[çc][ãa]o d[eo] prazo|prorrog/.test(sentence)) return 'an extension: the notice does not say from which day it runs';
  if (/em caso de|na hip[óo]tese de|ap[óo]s (?:a|o) (?:preclus|tr[âa]nsito)|na sequ[êe]ncia/.test(sentence)) return 'the period depends on an event or a choice of the party';
  if (SOMEONE_ELSE.test(sentence)) return 'the days belong to someone else (public body, expert or employer)';
  if (OTHER_START.test(sentence)) return 'the days are counted from something other than this publication';
  if (AFTER_EVENT.test(sentence)) return 'the days start only after another act of the case: check whether it already happened';
  // a bare "Prazo: 5 dias." takes the party from the text right before it
  const order = /^prazo\b.{0,30}$/.test(q) ? t.slice(Math.max(0, t.indexOf(q) - 300), t.indexOf(q)) : sentence;
  const m = order.match(ADDRESSED);
  if (!m) return 'the sentence does not say which party has to act';
  const addressed = m[0] + (/partes?$/.test(m[0]) ? order.slice(m.index + m[0].length).match(/^ [\wà-ú]+/)?.[0] ?? '' : ''); // 'a parte' + 'exequente'
  if (isPublicRole(t, addressed)) return 'the party that has to act is a public body, with its own periods (CPC 183)';
  if (CRIMINAL.test(text)) return 'the case looks criminal: calendar days (CPP 798), to be confirmed by the lawyer';
  if (new Set(daysIn(t, '(?:prazo (?:comum |legal |sucessivo )?de|em|por|at[ée])\\s+')).size > 1) return 'the notice sets more than one period';
  // labour notices name the addressee at the end and the roles at the top
  const to = text.match(/Intimado\(s\) \/ Citado\(s\) - (.+)$/)?.[1];
  const role = to && text.slice(0, text.indexOf(to)).match(/(RECLAMANTE|RECLAMADO)[^:]*: [^:]*$/)?.[1];
  const plaintiff = /reclamante/.test(sentence), defendant = /reclamad[oa]/.test(sentence);
  if ((role === 'RECLAMANTE' && defendant && !plaintiff) || (role === 'RECLAMADO' && plaintiff && !defendant)) return 'the days belong to the other party';
  return null;
}

// The model proposes, this decides: an ungrounded quote or a missing number never becomes a date.
export function decide(notice, a) {
  const place = placeOf(notice);
  // the text, not the model flag, has the last word on the two misses measured with Nemotron (TJSP 17/12)
  if (!a.opens_deadline) return INFORMATIVE.test(notice.text) ? { status: 'no_deadline', action: null }
    : { status: 'needs_lawyer', reason: silentReason(notice.text), action: a.action ?? null, quote: a.quote ?? null };
  if (!a.quote || !norm(notice.text).includes(norm(a.quote))) return { status: 'refused_ungrounded_quote', quote: a.quote };
  if (a.starts_after_another_period || CHAINED_WORDING.test(notice.text)) return chainedDecision(notice, a, place);
  if (!Number.isInteger(a.days)) return { status: 'needs_lawyer', reason: 'action ordered without a number of days (CPC 218 §3 default 5 days applies only if the judge set none)', action: a.action, quote: a.quote };
  const why = notice.kind === 'Edital' ? 'published as an edital: the days start only after the edital wait, which this notice does not state (CPC 231 IV)' : undatable(notice.text, a);
  if (why) return { status: 'needs_lawyer', reason: why, days: a.days, action: a.action, quote: a.quote };
  if (YOUTH.test(`${notice.organ} ${notice.text}`)) return { status: 'needs_lawyer', reason: 'child and youth case: days are calendar days by law (ECA art. 152 §2), to be confirmed by the lawyer', days: a.days, action: a.action, quote: a.quote };
  // business days unless the notice says otherwise (CPC 219); the model's own flag once put a due date inside the recess
  const counting = /corridos|cont[íi]nuos/.test(sentenceOf(notice.text, a.quote)) ? 'calendar' : 'business';
  const r = computeDeadline({ madeAvailable: notice.date, days: a.days, counting, ...place });
  const local_days = r.skipped.filter((s) => place.local.some((l) => l.reason === s.reason));
  if (NOT_EXTENDED.test(notice.text) && local_days.some((s) => s.reason === TRT2_EXTENSION))
    return { status: 'needs_lawyer', reason: 'TRT2 suspended 21 and 22 January 2027, but not for urgent measures, precatório or small-claims payment orders (Portaria GP/CR 30/2026): confirm which applies', days: a.days, action: a.action, quote: a.quote };
  return { status: 'due', due: r.due, start: r.start, days: a.days, counting, action: a.action, quote: a.quote, skipped: r.skipped.length, local_days };
}
