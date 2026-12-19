// node src/run.mjs <TRIBUNAL> <YYYY-MM-DD> [n] [model]  — key in NEBIUS_API_KEY
import { writeFileSync } from 'node:fs';
import { fetchNotices, askModel, decide } from './inbox.mjs';
const [tribunal = 'TJSP', date, n = '20', model = 'Qwen/Qwen3-30B-A3B-Instruct-2507'] = process.argv.slice(2);
const key = process.env.NEBIUS_API_KEY;
if (!key || !date) { console.error('usage: NEBIUS_API_KEY=... node src/run.mjs TJSP 2026-12-17 [n] [model]'); process.exit(2); }
const notices = await fetchNotices({ tribunal, date, perPage: Number(n) });
const rows = []; let tokens = 0;
for (const nt of notices) {
  try {
    const { answer, usage } = await askModel(nt.text, { key, model });
    tokens += usage?.total_tokens || 0;
    rows.push({ id: nt.id, process: nt.process, date: nt.date, organ: nt.organ, model, answer, decision: decide(nt, answer), text: nt.text });
  } catch (e) { rows.push({ id: nt.id, error: String(e.message) }); }
}
const out = `out/${tribunal}-${date}-${model.split("/").pop()}.json`; // one file per model, so runs compare instead of overwrite
writeFileSync(out, JSON.stringify(rows, null, 1));
const count = (s) => rows.filter((r) => r.decision?.status === s).length;
console.log(`${rows.length} notices, model ${model}, ${tokens} tokens -> ${out}`);
for (const s of ['due', 'needs_lawyer', 'no_deadline', 'refused_ungrounded_quote']) console.log(`  ${s}: ${count(s)}`);
console.log(`  errors: ${rows.filter((r) => r.error).length}`);
