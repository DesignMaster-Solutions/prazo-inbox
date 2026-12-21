// Deterministic Brazilian court-deadline engine (CPC 219/224, Lei 11.419 art. 4, CNJ recess, CPP 798).
// Dates are ISO strings 'YYYY-MM-DD' handled in UTC so no timezone can shift a day.

const DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const parse = (s) => {
  const t = Date.parse(s + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(t) || iso(t) !== s) throw new Error(`invalid date: ${s}`);
  return t;
};

function easter(y) { // Meeus/Jones/Butcher
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(y, month - 1, day);
}

const NATIONAL = { '01-01': 'Confraternização Universal', '04-21': 'Tiradentes', '05-01': 'Dia do Trabalho',
  '09-07': 'Independência', '10-12': 'Nossa Senhora Aparecida', '11-02': 'Finados',
  '11-15': 'Proclamação da República', '11-20': 'Consciência Negra (Lei 14.759/2023)', '12-25': 'Natal' };
// shortcut: only states with a parity case are listed; add a state together with its oracle case.
export const STATE = { SP: { '07-09': 'Revolução Constitucionalista' }, RJ: { '04-23': 'São Jorge' } };

export function holiday(t, uf = '') {
  const md = iso(t).slice(5), e = easter(new Date(t).getUTCFullYear());
  const mobile = { [-48]: 'Carnaval (segunda)', [-47]: 'Carnaval (terça)', [-2]: 'Sexta-feira Santa', [60]: 'Corpus Christi' };
  const off = Math.round((t - e) / DAY);
  if (NATIONAL[md]) return `feriado nacional: ${NATIONAL[md]}`;
  if (mobile[off]) return `feriado nacional: ${mobile[off]}`;
  if (uf && STATE[uf]?.[md]) return `feriado estadual (${uf}): ${STATE[uf][md]}`;
  return null;
}

const inRecess = (t) => { const md = iso(t).slice(5); return md >= '12-20' || md <= '01-20'; };
const weekend = (t) => { const w = new Date(t).getUTCDay(); return w === 0 ? 'domingo' : w === 6 ? 'sábado' : null; };

// Reason a day does not count, or null when it counts.
// local: [{date:'MM-DD'|'YYYY-MM-DD', reason, countingOnly?}] from places.js; countingOnly = periods stop but the court is open.
function offReason(t, uf, recess, local) {
  const d = iso(t), l = local.find((h) => (h.date === d || h.date === d.slice(5)) && (recess || !h.countingOnly));
  return weekend(t) || holiday(t, uf) || (recess && inRecess(t) ? 'recesso forense (20/12 a 20/01)' : null) || l?.reason || null;
}

/**
 * @param {{madeAvailable:string, days:number, counting?:'business'|'calendar', uf?:string, local?:object[]}} q
 * @returns {{published:string, start:string, due:string, skipped:{date:string, reason:string}[]}}
 */
export function computeDeadline({ madeAvailable, days, counting = 'business', uf = '', local = [] }) {
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new Error('days must be an integer 1-365');
  if (!['business', 'calendar'].includes(counting)) throw new Error('counting must be business or calendar');
  if (uf && !STATE[uf]) throw new Error(`state ${uf} not supported yet (supported: ${Object.keys(STATE).join(', ')})`);
  const skipped = [];
  const next = (t, recess) => { // first counting day after t, logging the skipped ones
    for (t += DAY; ; t += DAY) { const r = offReason(t, uf, recess, local); if (!r) return t; skipped.push({ date: iso(t), reason: r }); }
  };
  const published = next(parse(madeAvailable), false); // Lei 11.419 art. 4 §3: first business day after availability
  const business = counting === 'business';
  const start = next(published, business); // CPC 224 §3 / Súmula 310 STF: first business day after publication
  let due = start;
  for (let n = 1; n < days; n++) {
    if (business) due = next(due, true);
    else { due += DAY; }
  }
  if (!business && offReason(due, uf, false, local)) due = next(due, false); // CPP 798 §3: ends on a non-business day → next one
  return { published: iso(published), start: iso(start), due: iso(due), skipped };
}

/**
 * Citação por edital: dilação (CPC 257 III) then the response period (CPC 231 IV).
 * STJ 3rd Turma (REsp 2.205.765) counts the dilação in calendar days; 4th Turma (REsp 1.933.297) in business days.
 * This returns ONE chain for the counting the caller asked; decide() asks for both and never picks.
 * @param {{madeAvailable:string, editalDays:number, responseDays:number, editalCounting:'calendar'|'business', uf?:string, local?:object[]}} q
 */
export function computeEditalChain({ madeAvailable, editalDays, responseDays, editalCounting, uf = '', local = [] }) {
  if (!Number.isInteger(editalDays) || editalDays < 1 || editalDays > 365) throw new Error('editalDays must be an integer 1-365');
  if (!Number.isInteger(responseDays) || responseDays < 1 || responseDays > 365) throw new Error('responseDays must be an integer 1-365');
  if (!['business', 'calendar'].includes(editalCounting)) throw new Error('editalCounting must be business or calendar');
  if (uf && !STATE[uf]) throw new Error(`state ${uf} not supported yet (supported: ${Object.keys(STATE).join(', ')})`);
  const skipped = [];
  const next = (t, recess) => {
    for (t += DAY; ; t += DAY) { const r = offReason(t, uf, recess, local); if (!r) return t; skipped.push({ date: iso(t), reason: r }); }
  };
  const publishedT = next(parse(madeAvailable), false); // CPC 224 §2
  let editalEndT;
  if (editalCounting === 'calendar') {
    editalEndT = publishedT + editalDays * DAY; // CPC 257 III: flows from publication; CPC 224 excludes the start day
    if (offReason(editalEndT, uf, false, local)) editalEndT = next(editalEndT, false);
  } else {
    editalEndT = next(publishedT, true); // first business day after publication, recess counts
    for (let n = 1; n < editalDays; n++) editalEndT = next(editalEndT, true);
  }
  const responseStartT = next(editalEndT, true); // CPC 231 IV: next business day after the dilação ends
  let dueT = responseStartT;
  for (let n = 1; n < responseDays; n++) dueT = next(dueT, true); // CPC 219: response in business days
  return { published: iso(publishedT), edital_end: iso(editalEndT), response_start: iso(responseStartT),
    due: iso(dueT), editalCounting, skipped };
}
