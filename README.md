# Gateside

**Your flight is delayed. Know what to ask for.**

Gateside is for passengers on flights within Nigeria. Say what happened to the flight, and it shows what may apply under Part 19 of the civil aviation rules, quotes each clause, and writes the letter to the airline.

**Live:** [gateside.mummer-app.workers.dev](https://gateside.mummer-app.workers.dev), and on Vercel at [gateside-seven.vercel.app](https://gateside-seven.vercel.app)

![The Gateside landing page](public/share.png)

## Try it in a minute

1. Open [the reported delay](https://gateside.mummer-app.workers.dev/sample). It is an Air Peace flight from Lagos to Enugu that the press reported in September 2026.
2. Choose "See what applies". The wait known from the reports is 5 minutes. The announced change is 10 hours 5 minutes. They are kept apart.
3. Choose "Prepare my claim", then "Use sample details", then "Write my letter".

Nothing is sent, and no sign-up is needed.

## Why it matters

Part 19 sets out what an airline should do during a delay, hour by hour. A passenger at the gate rarely has it to hand.

In August 2026, 4,765 of 7,961 domestic flights ran late, according to [Daily Trust's report](https://dailytrust.com/?p=1952804) of NCAA's summary. Of those, 642 ran past two hours, where refreshments begin. [Air Peace disputes the summary](https://blueprint.ng/?p=846940) and says more than 700 of its flights are missing.

## What it does

| Part | What you get |
|---|---|
| Delay check | What applies now, what comes next and when, against the real clock |
| Cancellation check | Refund or another flight, and compensation when you were told less than 24 hours before |
| Money | Refund and compensation as two separate amounts, never added up |
| Airline letter | Built only from facts you gave. You can edit it, then copy, email, share or print it |
| NCAA complaint | A draft until you say the airline has had your letter and the matter is not resolved |
| Edits | Your words are kept when an answer changes, with a note that they are out of date |
| Refund date | A calendar file for day 14, counted from the day you asked |
| Shared flight page | Anonymous reports from others on the flight. Remove yours at any time |
| Offline | After one visit, everything except the shared page works with no connection |

## The six-hour question

NCAA's published texts do not agree on compensation for a domestic delay over six hours.

| Text | Clause 19.6.1.1(d) |
|---|---|
| [Official Gazette No. 167, 19 September 2023](https://ncaa.gov.ng/media/idpf5g44/nigcars-part-19-consumer-protection.pdf) | Not printed |
| [NCAA text, Amendment 4, April 2023](https://ncaa.gov.ng/media/co1nbi24/nig-cars-part-19-consumer-protection.pdf) | Printed |
| [NCAA statement of compliance, undated](https://ncaa.gov.ng/media/rwgp0f2z/soc-nig-cars-part-19.pdf) | Printed |

Gateside shows the difference, asks the airline about it in the letter, and does not count that compensation as due. NCAA has not been asked to settle it.

## How it works

```mermaid
flowchart LR
  F[Your flight] --> E[Rules engine]
  C[(44 quoted clauses)] --> E
  E --> R[What applies]
  R --> P[Letter, complaint, refund date]
  F --> S[Shared flight page]
  S <--> W[(Worker and D1)]
```

- The clauses are data in `src/rules/part19.json`, each with its page and source.
- `src/rules/engine.ts` applies them. It is plain code. No AI model decides what applies.
- A wait and an announced time are separate facts. A new time alone never shows that a passenger waited.
- A missing fact is shown as a question, not filled in.
- Each flight is a journey with its own id, held by one tab. Two tabs cannot mix two claims.
- Where the rules are silent, `/rules` says so and gives the reading used.

## What has been checked

| What | Result | Where |
|---|---|---|
| Quotations against the printed page | 44 of 44 match | `evidence/clause-check.md` |
| Unit and Worker tests | 166 pass | `npm test` |
| Browser tests, every screen at 12 sizes from 320 to 1920 px | 79 pass | `npm run test:e2e` |
| Press reports run through the engine | 10 reports: 5 with a wait, 2 with only a new time, 3 with too little to run | `npm run press-run` |

### Not checked yet

- The browser tests of the shared page use a stand-in for its API. The live API was checked separately with two browsers.
- No outside tester has finished the journey.
- The calendar file has not been opened in a phone's own calendar app.
- The builder has not signed off each press report row. The coding assistant opened the sources.
- No airline or NCAA reply to a letter or complaint has been seen.

## Privacy

Your name, contact, booking reference, fare and letter stay in the browser's memory. A reload clears them and says so. Tick "Keep this claim if the page reloads" and they stay in that one tab until you close it. The flight itself, with no fare or name, is remembered on the device so you can resume the last check.

A shared page holds only answers picked from fixed lists. Each is stored under a one-way hash of a random key kept on your device, and is deleted 30 days after its last change. There are no accounts, cookies or analytics.

Flight details such as the route and time are in the page address, so a link you share shows them. A shared link leaves out payment and ticket facts.

## Run it

Node 22.23.4 or later.

```sh
npm install
npm run dev
```

That serves the site at `http://localhost:4321`. For the shared pages as well:

```sh
npm run build
npm run db:migrate:local
npm run worker:dev
```

That serves the site and its API at `http://localhost:8787`.

## Check the results yourself

```sh
npm test
npm run press-run
npx playwright install chromium
npm run test:e2e
```

## Deploy

- **Cloudflare:** set your addresses in `ALLOWED_ORIGINS` in `wrangler.jsonc`, then `npm run db:migrate:remote` and `npm run deploy:worker`.
- **Vercel:** build with `PUBLIC_API_BASE` set to the Worker's address, then `npm run deploy:vercel`.

## API

| Call | Returns |
|---|---|
| `GET /api/flight?f=<id>` | Counts for one flight. Count 0 when nobody has reported |
| `POST /api/flight/answers` | Saves one device's report, then the same counts |
| `DELETE /api/flight/answers` | Removes that device's report |
| `GET /api/health` | Whether the API is up, and its build |

An id looks like `air-peace_lagos_enugu_20260921_0645`.

## Project layout

```
src/rules/       clauses, sources, engine, readings and wording
src/pack/        letter, complaint and calendar file
src/flight/      shared page ids, questions and counts
src/components/  landing and app screens
worker/          API and its one table
evidence/        what was checked and what it returned
tests/           unit, Worker and browser tests
```

## Built with

Astro, React, TypeScript, Zod, Vite PWA, Cloudflare Workers, D1, Wrangler, Vitest, Playwright, sharp, ESLint, Prettier and tsx. IBM Plex Sans and Mono are under the SIL Open Font License, via Fontsource. The map outline is from Natural Earth, public domain.

Built by TheWeirdDee for Zura Hack: Beta Edition, with Claude Code as coding assistant.

Gateside is independent. It is not part of NCAA or any airline, and it gives information, not legal advice. [MIT licence](LICENSE), [contributing](CONTRIBUTING.md), [security](SECURITY.md).
