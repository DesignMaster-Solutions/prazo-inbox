// The lawyer's inbox: one static page from a run file. node src/page.mjs out/<run>.json > out/inbox.html
// Output stays in out/ (gitignored): DJEN notices carry party names.
import { readFileSync } from 'node:fs';
import { decide } from './inbox.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ORDER = { due: 0, needs_lawyer: 1, refused_ungrounded_quote: 2, no_deadline: 3 };
const LABEL = { due: 'Proposed due date', needs_lawyer: 'Lawyer decides', refused_ungrounded_quote: 'Refused: quote not in notice', no_deadline: 'No deadline' };

function highlight(text, quote) {
  const t = esc(text), q = esc(quote);
  const i = q ? t.indexOf(q) : -1;
  return i < 0 ? t : `${t.slice(0, i)}<mark>${q}</mark>${t.slice(i + q.length)}`;
}

function card(r) {
  const d = r.decision, c = d.candidates;
  const verdict = d.status === 'due' ? `<p class="due">${esc(d.due)}</p><p>${esc(d.days)} ${esc(d.counting || 'business')} days · ${esc(d.action)}</p><p class="check">Proposed date: confirm the highlighted sentence before it goes to the calendar. On notices never seen before, about 1 in 4 dates was wrong.</p>${(d.local_days || []).map((l) => `<p class="why">Not counted, ${esc(l.date)}: ${esc(l.reason)}</p>`).join('')}<p class="why">Other local holidays are not in this calendar: one of them can only move the due date later.</p>`
    : c ? `<p>Two candidate dues, none written as the due date: <b>${esc(c.calendar_edital.due)}</b> (edital in calendar days) or <b>${esc(c.business_edital.due)}</b> (business days)</p><p class="why">${esc(d.reason)}</p>`
    : d.reason ? `<p class="why">${esc(d.reason)}</p>` : '';
  return `<article class="${esc(d.status)}"><header><span class="tag">${esc(LABEL[d.status] || d.status)}</span> <b>${esc(r.process)}</b> · ${esc(r.organ)} · ${esc(r.date)}</header>${verdict}<details${d.status === 'due' ? ' open' : ''}><summary>Notice text</summary><p>${highlight(r.text, d.quote)}</p></details></article>`;
}

export function renderInbox(rows, { title }) {
  const ok = rows.filter((r) => r.decision).sort((a, b) => (ORDER[a.decision.status] ?? 9) - (ORDER[b.decision.status] ?? 9));
  const n = (s) => ok.filter((r) => r.decision.status === s).length;
  const errors = rows.length - ok.length;
  const summary = `${n('due')} dated · ${n('needs_lawyer')} to the lawyer · ${n('no_deadline')} no deadline · ${n('refused_ungrounded_quote')} refused · ${errors} error${errors === 1 ? '' : 's'}`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:860px;margin:0 auto;padding:24px;color:#1b1f24;background:#f6f7f9}
h1{font-size:22px;margin:0}.sum{color:#555;margin:4px 0 20px}article{background:#fff;border-left:6px solid #aab;border-radius:6px;padding:12px 16px;margin:10px 0}
article.due{border-color:#1f7a3f}article.needs_lawyer{border-color:#c77700}article.refused_ungrounded_quote{border-color:#b3261e}
.tag{font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em}p.due{font-size:28px;font-weight:700;margin:6px 0 0}.why{color:#555;font-size:14px}.check{border:1px solid #c77700;border-radius:6px;padding:6px 10px;font-size:14px}
b{white-space:nowrap}mark{background:#ffe58a}details{font-size:14px;color:#333}</style>
<h1>${esc(title)}</h1><p class="sum">${summary}</p>${ok.map(card).join('\n')}</html>\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) { console.error('usage: node src/page.mjs out/<run>.json > out/inbox.html'); process.exit(2); }
  // re-decide from the stored model answer, so the page always reflects the current guard (no new model call)
  const rows = JSON.parse(readFileSync(file, 'utf8')).map((r) => (r.answer ? { ...r, decision: decide(r, r.answer) } : r));
  process.stdout.write(renderInbox(rows, { title: `Prazo Inbox · ${file.split('/').pop().replace(/\.json$/, '')}` }));
}
