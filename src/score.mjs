// NEBIUS_API_KEY=... node src/score.mjs [model] [tag] [day]   — run the pipeline on the frozen labelled sample and score it.
// Stored answers are reused (out/answers-<tag>-<model>.json), so a guard change is re-scored without new model calls.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { askModel, decide } from './inbox.mjs';
const model = process.argv[2] || 'Qwen/Qwen3-30B-A3B-Instruct-2507', tag = process.argv[3] || 'v1', day = process.argv[4] || '2026-12-17';
const labels = JSON.parse(readFileSync(`labels/${day}.json`, 'utf8'));
const notices = new Map([...new Set(labels.map((l) => l.court))]
  .flatMap((c) => JSON.parse(readFileSync(`out/sample-${c}-${day}.json`, 'utf8'))).map((n) => [n.id, n]));
const store = `out/answers-${tag}-${model.split('/').pop()}${day === '2026-12-17' ? '' : '-' + day}.json`;
const answers = existsSync(store) ? JSON.parse(readFileSync(store, 'utf8')) : {};
const KIND = { due: 'date', needs_lawyer: 'lawyer', refused_ungrounded_quote: 'lawyer', no_deadline: 'none' };
const t = { right: 0, date_ok: 0, wrong_date: 0, missed: 0, over_asked: 0, date_unverified: 0, errors: 0 }, bad = [];
for (const l of labels) {
  const n = notices.get(l.id);
  if (!answers[l.id]) {
    try { answers[l.id] = (await askModel(n.text, { key: process.env.NEBIUS_API_KEY, model })).answer; }
    catch (e) { t.errors++; bad.push(`ERROR ${l.court} ${l.id} ${e.message}`); continue; }
    writeFileSync(store, JSON.stringify(answers));
  }
  const d = decide(n, answers[l.id]), got = KIND[d.status];
  const ok = got === l.expected && (got !== 'date' || (d.days === l.days && (!l.due || d.due === l.due))); // the date itself, not only the number of days
  if (ok && got === 'date' && !l.due) t.date_unverified++;
  if (ok) { t.right++; if (got === 'date') t.date_ok++; continue; }
  const what = got === 'date' ? 'wrong_date' : got === 'none' ? 'missed' : 'over_asked'; // missed = told "nothing opens" when something does
  t[what]++;
  bad.push(`${what} ${l.court} ${l.id} expected ${l.expected}${l.days ? ' ' + l.days : ''}, got ${d.status}${d.days ? ' ' + d.days : ''}${d.due ? ` due ${d.due}, label ${l.due}` : ''} (${l.why})`);
}
console.log(`${model} ${tag}: ${t.right}/${labels.length} right`, JSON.stringify(t));
bad.forEach((b) => console.log('  ' + b));
