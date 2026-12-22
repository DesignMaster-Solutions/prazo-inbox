# Prazo Inbox: court notices in, proposed due dates out, each with the sentence that sets it

Entry in progress for the [Nebius AI Builder Hackathon](https://nebiusaibuilderhackathon.devpost.com/) (submission period 18 Dec 2026 – 11 Mar 2027).
Entrant: Design Master Solutions LLC. License: MIT.

## Who and what hurts

A Brazilian lawyer opens dozens of court notices (intimações) a day in the national gazette (DJEN).
Each one may open a deadline. Counting from the wrong day, or missing that the days only start after
an edital period, loses the client's case.

**Video, 78 seconds:** https://youtu.be/a3linnSpXEI

## How it works

1. Pulls real notices from the public CNJ API (`comunicaapi.pje.jus.br`, no login).
2. An open model on **Nebius Token Factory** (`Qwen/Qwen3-30B-A3B-Instruct-2507`, JSON mode, called directly) says whether the
   notice opens a deadline, how many days, whether the days only start after another period, and **quotes the sentence**.
3. Code decides, the model never dates, and since v7 it no longer chooses between business and calendar days either: the quote must exist in the notice (else refused), a chained period or an order
   without a number of days goes to the lawyer, and only a grounded, plain deadline gets a date from the
   deterministic engine reused from [Prazo Certo](https://github.com/DesignMaster-Solutions/prazo-certo)
   (CPC business days, CNJ recess 20/12–20/01, holidays; 12/12 parity with AdvPlan, a separate calculator our own team works on).
   The local calendar comes from the organ that issued the notice ([src/places.js](src/places.js)); the card names each
   local day that moved the date.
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
npm test                                   # 54 tests, no network
NEBIUS_API_KEY=... node src/run.mjs TJSP 2026-12-17 20 [nvidia/nemotron-3-super-120b-a12b]
node src/page.mjs out/TJSP-2026-12-17-<model>.json > out/inbox.html   # the lawyer's inbox, no new model call
```

## Measured on 166 labelled notices from 13 courts

**On notices it has never seen, no deadline was missed, but about 1 in 4 of the dates it wrote was wrong.** Each round below was
labelled and committed before any model read it, and scored with the guards already frozen. "Wrong date" compares the due date itself.

| blind round, notices of 18 Dec 2026 that name days | guards | model | right | dates right | wrong dates | deadlines missed |
|---|---|---|---|---|---|---|
| TJSP + TJDFT, 20 | v8 | Qwen3-30B | 15 of 20 | 7 of 8 | **3** | 0 |
| | | Nemotron-3-Super | 15 of 20 | 8 of 8 | **4** | 0 |
| TRT3, 7 | v9 | Qwen3-30B | 6 of 7 | 3 of 3 | **1** | 0 |
| | | Nemotron-3-Super | 6 of 7 | 3 of 3 | **1** | 0 |
| TJMG + TRF1 + TRF3, 24 | v10 | Qwen3-30B | 18 of 24 | 11 of 15 | **2** | 0 |
| | | Nemotron-3-Super | 18 of 24 | 11 of 15 | **2** | 0 |
| TRF2 + TRF5, 16 | v11 | Qwen3-30B | 12 of 16 | 8 of 9 | **3** | 0 |
| | | Nemotron-3-Super | 12 of 16 | 8 of 9 | **3** | 0 |
| **all four, 67** | | Qwen3-30B | 51 | 29 of 35 | **9 of the 38 written** | **0** |
| | | Nemotron-3-Super | 51 | 30 of 35 | **10 of the 40 written** | **0** |

Every mistake became a guard with a test, and the next set of courts brought a new kind of mistake: the wrong dates did not fall
to zero. So a date here is a proposal. The card says so, with the error rate, and shows the sentence to confirm.

- **v9: a date needs proof too.** The four v8 mistakes were days given to the INSS, days given to the debtor, days that
  start only after an asset search, and days counted from 2 December. The sentence must now say which party has to act, and the days must run
  from this publication; anything else goes to the lawyer.
- **v10: an edital never gets a date.** The v9 mistake was a 5-day order served by edital on a party with no known
  address. The edital wait was not written in the notice, so no wording guard could see it; the gazette's own notice type does.
- **v11: "the creditor" may be the Treasury.** The two v10 mistakes were 5 days for a creditor that is the National Treasury, which has
  its own periods, and 10 days that open only when the INSS answers.
- **v12 (current).** The three v11 mistakes were days for a defendant that is the Union, named only in the body of the text, and two orders
  that wait for something that may not have happened: an appeal, a defence.
- With v12 all 166 notices, replayed from the stored answers, give 0 wrong dates and 0 missed deadlines with both models,
  and 45 (Qwen) or 47 (Nemotron) of the 53 labelled dates. **That is not a blind result**: these notices shaped the guards.
  v12 has had no blind round yet, and the four rounds above say what to expect from one.
- The sets are small, and the draw skipped courts: TRF4, TRT1, TRT2, TRT4, TRT15, TJRJ, TJPR and TJSC were tried and gave no complete sample.
  The 2027 closed days of TJMG, TRF1, TRF2 and TRF5 were not read in an official act.

## The first 99 notices, 9 courts

One court and 20 notices were not enough to trust "0 wrong dates", so we labelled three more sets and committed the
labels before any model read them ([labels/](labels/), 99 notices, labour, federal and state courts, 15-17 Dec 2026).

| set, first run only | guards | model | wrong dates | deadlines missed ("nothing opens") | dates found |
|---|---|---|---|---|---|
| 17 Dec, TRT2 TRF3 TJRS, 45 notices | v3 | Qwen3-30B | 3 | **22 of 28** | 6 of 6 |
| | | Nemotron-3-Super | 5 | **21 of 28** | 6 of 6 |
| 16 Dec, TRT15 TJMG TRF4, 30 notices | v4 | Qwen3-30B | **5** | 0 of 20 | 1 of 1 |
| | | Nemotron-3-Super | **5** | 0 of 20 | 1 of 1 |
| 15 Dec, TRT3 TJPR TRF1, 24 notices that all name days | v5 | Qwen3-30B | 1 | 0 of 13 | 10 of 11 |
| | | Nemotron-3-Super | 2 | 0 of 13 | 10 of 11 |

"Missed" counts notices that needed the lawyer and were filed as "nothing opens".

What each set taught:

- **v3 was unsafe outside the first sample.** Judgments open an appeal period by law without naming a single day, and the
  model read them as informative. Since v4, "nothing opens" needs proof: only distribution lists and automatic
  payment-order notices are filed without the lawyer; everything else goes to the queue with the reason.
- **A number of days is not a deadline.** "48 hours", "5 days *before* the exam", days given to the other party, the INSS,
  an expert or a bank, extensions and conditional periods all became dates. Each is now a guard with a test (v4, v5).
- v6 also fixes the mistakes left by the third set, except one: Nemotron still dates a 10-day order given to a
  bank. No set is unseen any more for v6, so the table keeps the first runs.
- **Our own score was too kind (v7, 21 Dec).** It compared the *number of days*, not the date. Compared by date, against
  due dates written by a separate numpy script ([labels/due.py](labels/due.py)), v6 had 2 wrong dates with each model
  where this page used to say 0 and 1. v7 fixes both new ones; the table above still counts by number of days.

| 99 notices, same stored answers, compared by date | v6 | v7 | v8 |
|---|---|---|---|
| Qwen3-30B, wrong dates | 4 | 2 | **0** |
| Nemotron-3-Super, wrong dates | 4 | 3 | **1** (the bank order) |
| missed, either model | 0 | 0 | 0 |

- **"Unverified" was hiding two wrong dates (v8, 21 Dec).** This table used to say 2, then 0 and 1, because two notices from the
  federal court TRF3 were left out of the count: we had not managed to open the act with that court's calendar. It is online
  ([Portaria CATRF3R 59/2026](https://web.trf3.jus.br/atos-normativos/atos-normativos-dir/Conselho%20de%20Administra%C3%A7%C3%A3o/Portarias/2026/Portaria0059.htm)),
  it closes the São Paulo seat on 25 January, and both dates were one business day early with either model. The engine now
  carries the TRF3 calendar, and all 18 dates labelled at that point are checked against the independent count.

What v8 changed: on 600 TRF3 notices of 18 Dec, a 15-day period moves from 12 to 15 February in 319 (the Tribunal, the appeal
panels and the courts of the capital). The 25 January closure of the capital's first-level courts comes from the city holiday, and the
court [closed them for it in 2024](https://web.trf3.jus.br/noticias-sjsp/Noticiar/ExibirNoticia/1163-justica-federal-da-capital-opera-em-regime-de-plantao);
the 2027 act for those courts lists only the days common to the whole region. Cases from Mato Grosso do Sul keep 9 July as a working day.

What v7 changed:

- **The city of São Paulo and the labour court TRT2.** 25 January 2027 is a city holiday, and TRT2 suspended periods on
  21 and 22 January too ([court notice with the full act](https://ww2.trt2.jus.br/noticias/noticias/noticia/2a-regiao-prorroga-suspensao-de-prazos-processuais-ate-22-de-janeiro)).
  A 5-day order from a São Paulo labour court came out as 27 January; it is 1 February. On 500 fresh notices of
  18 Dec, a 15-day period moves in 92 of 300 from TJSP (the capital's courts) and in all 200 from TRT2.
  The act leaves out urgent measures and precatórios, where a later date would lose the deadline: those go to the lawyer.
- **Days only the court closes (added later on 21 Dec).** The TJSP and TRT2 acts for 2027 close the courts on days that are no
  holiday, such as 28 May, and the TRT2 act lists 32 cities. [src/courts.js](src/courts.js) is the same file as in
  [prazo-certo](https://github.com/DesignMaster-Solutions/prazo-certo/blob/main/docs/parity.md), where 2,170 due dates match a
  separate count made from the acts' text. No labelled date changes, so the table above stays the same.
- **The model was choosing how to count.** Qwen answered "calendar" for a civil 30-day order that says no such thing, and
  the due date landed on 18 January, inside the recess; it is 4 March. Now days are business days unless the sentence
  itself says "corridos" (CPC 219); child and youth cases, calendar days by law, go to the lawyer.

The price is lawyer time: 8 of the 21 purely informative notices now sit in the lawyer queue. Every date the engine writes on the labelled set matches the independent
count. Limits: labels were made by the AI coding agent that builds this project and no lawyer has reviewed
them yet; holidays of other cities are not in the engine, and every dated card says so. A missing holiday can only make
the date too early, never too late.

```
node src/sample.mjs TRT2 2026-12-17 15          # draw and freeze a sample
uv run --no-project --with numpy python3 labels/due.py --check   # the labelled dates, without our engine
NEBIUS_API_KEY=... node src/score.mjs <model> v4 2026-12-15   # needs the frozen sample in out/ (texts are not published)
```

## First sample (TJSP, made available 17 Dec 2026, first 20 of the day)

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
2027-03-24, calendar edital 2027-04-15, business edital 2027-04-26). Raw outputs stay local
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

https://youtu.be/a3linnSpXEI (78 seconds, current version, v12). Seven real notices of 18 Dec 2026 in the inbox: three with a proposed date, four with the
lawyer and the reason. Party names and case numbers are hidden and the notice text is cut to the sentence around the quote; the
decisions were made on the full text, from the stored Nemotron answers. The seven were picked to show each kind of answer, and v12 was
written after seeing them: the measure is the blind table above, not the video.

## Status

19 Dec 2026: pipeline, tests, v1 measurement, v2 chained candidates, v3 text guard measured with Qwen and Nemotron,
inbox page, demo video, 99 labelled notices from 9 courts, v6 guards.
21 Dec 2026: v7, local court calendars (TJSP and TRT2 closed days for 2027, by city), counting taken from the notice, score by date. 
22 Dec 2026: four blind rounds, v9 to v12 guards, 166 labelled notices from 13 courts, video of the current version. Open: a blind round for v12, lawyer review of the labels, Devpost submission via the LLC representative.
