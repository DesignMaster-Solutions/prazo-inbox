# Prazo Inbox — court notices in, due dates out, no guessed dates

Entry in progress for the [Nebius AI Builder Hackathon](https://nebiusaibuilderhackathon.devpost.com/) (submission period 18 Dec 2026 – 11 Mar 2027).
Entrant: Design Master Solutions LLC. License: MIT.

## Who and what hurts

A Brazilian lawyer opens dozens of court notices (intimações) a day in the national gazette (DJEN).
Each one may open a deadline. Counting from the wrong day, or missing that the days only start after
an edital period, loses the client's case.

## How it works

1. Pulls real notices from the public CNJ API (`comunicaapi.pje.jus.br`, no login).
2. An open model on **Nebius Token Factory** (`Qwen/Qwen3-30B-A3B-Instruct-2507`, JSON mode, called directly) says whether the
   notice opens a deadline, how many days, whether the days only start after another period, and **quotes the sentence**.
3. Code decides, the model never dates: the quote must exist in the notice (else refused), a chained period or an order
   without a number of days goes to the lawyer, and only a grounded, plain deadline gets a date from the
   deterministic engine reused from [Prazo Certo](https://github.com/DesignMaster-Solutions/prazo-certo)
   (CPC business days, CNJ recess 20/12–20/01, holidays; 12/12 parity with an independent calculator).

```
npm test                                   # 8 tests, no network
NEBIUS_API_KEY=... node src/run.mjs TJSP 2026-12-17 20
```

## Measured on real notices (TJSP, made available 17 Dec 2026, first 20 of the day)

| version | dated automatically | wrong dates | sent to lawyer | refused quote | no deadline |
|---|---|---|---|---|---|
| v0: model extracts days, engine counts from publication | 7 | **7 of 7** (all editais: the 15 days start only after the edital period) | 3 | 3 (HTML entities) | 7 |
| v1: entity decoding + chained-period check | 0 | 0 | 13 | 1 | 6 |

v0 would have put 7 wrong due dates in a lawyer's calendar. v1 puts none and says why for each notice.
This sample is edital-heavy; the next step is a larger sample across courts and computing the chained
edital period when the notice states it ("prazo do presente edital (20 dias)"). Raw outputs stay local
(`out/*.json` is not published: the notices name real parties).

## Status

19 Dec 2026: pipeline, tests and the first measurement above. Open: hand-labelled set across courts,
web inbox, demo video, Devpost submission via the LLC representative.
