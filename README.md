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
4. When the notice itself states both the edital length and a single response period, the engine computes
   **two candidate dues** and still writes neither as the due date:
   - calendar dilação: STJ 3rd Turma, REsp 2.205.765/MT (2026), CPC 257 III + 231 IV
   - business dilação: STJ 4th Turma, REsp 1.933.297/MT (2026), CPC 219
   The response period after the dilação is always business days (CPC 219). Two response periods in the same
   edital (pay in 3 or object in 15) stay with the lawyer and get no candidates.
5. **The inbox** (`src/page.mjs`) is what the lawyer opens: dated notices first, then the lawyer queue with the reason
   and, for chained editais, both candidate dues side by side; every card opens the notice with the model's quote
   highlighted, so the lawyer checks the sentence in one click. It re-decides from the stored model answers, so the page
   always shows the current guard. Notice text is HTML-escaped; the page stays in `out/` (notices carry party names).

```
npm test                                   # 19 tests, no network
NEBIUS_API_KEY=... node src/run.mjs TJSP 2026-12-17 20 [nvidia/nemotron-3-super-120b-a12b]
node src/page.mjs out/TJSP-2026-12-17-<model>.json > out/inbox.html   # the lawyer's inbox, no new model call
```

## Measured on real notices (TJSP, made available 17 Dec 2026, first 20 of the day)

| version | dated automatically | wrong dates | sent to lawyer | refused quote | no deadline |
|---|---|---|---|---|---|
| v0: model extracts days, engine counts from publication | 7 | **7 of 7 skipped the edital wait** (see the recess coincidence below) | 3 | 3 (HTML entities) | 7 |
| v1: entity decoding + chained-period check | 0 | 0 | 13 | 1 | 6 |
| v2: chained edital shows two candidate dues, still no single date | 0 | 0 | 13 (8 with both candidates) | 1 | 6 |
| v3, Qwen3-30B rerun 19 Dec: text guard ("fluirá após o decurso", "deverá a parte") | 0 | 0 | 14 (8 with both candidates) | 1 | 5 |
| v3, **NVIDIA Nemotron-3-Super-120B** on Token Factory, same 20 notices | 0 | 0 | 14 (8 with both candidates) | 0 | 6 |

v0 would have put 7 due dates in a lawyer's calendar without waiting for the edital. v1 put none and said why.
v2, replaying the same 20 model answers against the full DJEN texts (no new Token Factory call): 8 of the 13
lawyer notices now carry both candidate dues. On this sample every one of those 8 is a 20-day edital + 15-day
response made available on 17 Dec 2026: calendar dilação ends inside the forensic recess, so the 15 business
days still start on 21 Jan 2027 and the candidate due is **2027-02-12** — the same day a plain 15-day count
from publication would give. The business-day dilação candidate is **2027-03-12**. The coincidence is why a
single date is still refused: outside recess the three dates diverge (availability 2 Mar 2027: plain
2027-03-24, calendar edital 2027-04-14, business edital 2027-04-23). Raw outputs stay local
(`out/*.json` is not published: the notices name real parties). Replay of v2 used the live DJEN page, because
v1 had stored only the first 1,500 characters of each notice.

### Same pipeline, two open models (19 Dec 2026)

Nemotron-3-Super-120B (`nvidia/nemotron-3-super-120b-a12b`, thinking off: with thinking on it spent the 300-token
budget reasoning and returned an empty answer on 15 of 20) read the same 20 notices. Raw, it made the two mistakes
this project exists to stop: it quoted "no prazo de 30 (trinta) dias, fluirá após o decurso do prazo deste edital"
and still flagged the period as not chained, so v2 dated it **2027-01-19 counted from publication**; and it said
"nothing opens" on 3 notices that read "deverá a parte ... indicar". v3 lets the notice text overrule the model
flag in both directions that are safe (chained wording forces the chained path; order wording sends to the lawyer,
never to a date). After v3 the two models reach the same decision on 19 of 20 notices and neither dates any of them
wrongly; the one difference is a "Ciência às partes" notice (Nemotron: informative; Qwen: quote refused).
The Qwen rerun moved one notice from "no deadline" to "lawyer" against v1 at temperature 0, so the table shows
both runs instead of reusing v1. Both runs: 16.6k-16.7k tokens for 20 notices.

## Demo

Video, 85 seconds, the inbox on the same 20 TJSP notices (party names redacted in the notice text):
https://youtu.be/7OsZLP-lG58

The first frame is the result: 0 dated, 14 to the lawyer, and the two candidate dues of a chained edital
(2027-02-12 or 2027-03-12), neither written as the due date.

## Status

19 Dec 2026: pipeline, tests, v1 measurement, v2 chained candidates, v3 text guard measured with Qwen and Nemotron,
inbox page, demo video. Open: hand-labelled set across courts, Devpost submission via the LLC representative.
