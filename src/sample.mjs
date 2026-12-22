// node src/sample.mjs <TRIBUNAL> <YYYY-MM-DD> [n] [days]  — freeze n notices spread evenly over the first 10,000 of the day
// (the first page of a court is one organ repeating itself). Written before any label or model call.
import { writeFileSync, existsSync } from 'node:fs';
import { fetchNotices } from './inbox.mjs';
const [tribunal, date, n = '15', only] = process.argv.slice(2);
if (!tribunal || !date) { console.error('usage: node src/sample.mjs TRT2 2026-12-17 [n]'); process.exit(2); }
const out = `out/sample-${tribunal}-${date}.json`;
if (existsSync(out)) { console.error(`${out} exists: a frozen sample is not redrawn`); process.exit(1); }
const step = Math.floor(10000 / (only ? 50 : 5) / Number(n)), rows = [];
for (let k = 0; k < Number(n); k++) {
  let page = 1 + k * step, got;
  for (let tries = 0; ;) {
    try { got = await fetchNotices({ tribunal, date, perPage: only ? 50 : 5, page }); }
    catch (e) { if (++tries > 4) throw e; await new Promise((r) => setTimeout(r, 15000)); continue; } // DJEN rate limit (HTTP 429)
    if (only) got = got.filter((x) => /(\d+|cinco|dez|quinze)\s*(\([^)]*\))?\s*dias/i.test(x.text)); // 'days': only notices that name a number of days
    if (got.length || !only || page >= k * step + step) break;
    page++; // a whole page of one organ may name no days: take the next page, before the next slot starts
  }
  if (!got.length) throw new Error(`page ${page} of ${tribunal} came back empty`);
  rows.push({ ...got[0], page });
}
const ids = new Set(rows.map((r) => r.id));
if (ids.size !== rows.length) throw new Error('repeated notice in the sample: the API ignored the page');
writeFileSync(out, JSON.stringify(rows, null, 1));
console.log(`${rows.length} notices -> ${out}`);
