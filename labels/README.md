# Hand-labelled set, 45 notices, 3 courts

DJEN notices made available on 17 Dec 2026: 15 each from TRT2 (labour, São Paulo), TRF3 (federal, SP/MS) and
TJRS (state, Rio Grande do Sul). `src/sample.mjs` takes one notice every 133 pages, so a single organ does not fill the sample.

**Labelled before any model read them**: this file was committed before the first model run on the set.
Labelled by the AI coding agent that builds this project, reading the notices. Not yet reviewed by a lawyer.

| expected | meaning |
|---|---|
| `date` | the notice gives the addressee a plain number of days, so the engine may write a due date |
| `lawyer` | something opens, or may open, but the notice alone does not support a date: no number, hours, counted back from an event, days that belong to another party, several periods, sealed text, or a ruling whose appeal period comes from the law |
| `none` | informative only |

Only ids and labels are here. The texts name real parties and stay local; each id opens in the public DJEN API.

## Second set, 30 notices, for the held-out measure

`2026-12-16.json`: TRT15, TJMG and TRF4, 10 each, another day. Drawn and labelled **after** the v4 guards were written and
committed together with them, before any model read it. The 17 Dec set shaped the guards; this one did not.

## Third set, 24 notices that name a number of days

`2026-12-15.json`: TRT3, TJPR and TRF1, 8 each, drawn only among notices that mention days, because that is where a wrong
date can happen. Labelled after the v5 guards were committed (93ef439) and before any model read it.

## Fourth set, 67 notices that name a number of days

`2026-12-18.json`: TJSP and TJDFT, 10 each, labelled and committed (fe12a3f) before any model read them, with the v8 guards.
TRT3, 7 more, labelled and committed (589b3ec) after the v9 guards (8cbf3db) and before any model read them.
TJMG, TRF1 and TRF3, 8 each, labelled and committed after the v10 guards (0cb2264) and before any model read them. The closed days of
TJMG, TRF1, TRF2 and TRF5 for 2027 were not read in an official act: those due dates use national holidays and the recess only.
TRF2 and TRF5, 8 each, labelled and committed after the v11 guards (909d1a6) and before any model read them; same note on closed days.
The first two rounds found wrong dates; the [README](../README.md) has the numbers.

## Due dates

`due` was added on 21 Dec 2026, after the model runs, by `due.py`: numpy business days with holidays typed by hand, not
the engine under test. Two TRF3 rows got theirs later that day, once Portaria CATRF3R 59/2026 (25 January, São Paulo seat) was read
at the source; until then `score.mjs` counted them as `date_unverified`, and the engine had both one business day early.
