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
