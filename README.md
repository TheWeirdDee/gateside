<p align="center"><img src="public/icon.svg" alt="" width="72" height="72"></p>
<h1 align="center">Gateside</h1>
<p align="center"><strong>Your flight in Nigeria is delayed or cancelled. Know what to ask for.</strong></p>
<p align="center">
  <a href="https://gateside.mummer-app.workers.dev">Live app</a> ·
  <a href="https://gateside.mummer-app.workers.dev/sample">Try a reported delay</a> ·
  <a href="https://gateside.mummer-app.workers.dev/rules">Rules</a> ·
  <a href="https://gateside.mummer-app.workers.dev/evidence">Evidence</a> ·
  <a href="https://gateside-seven.vercel.app">Second host</a>
</p>
<p align="center">
  <a href="https://github.com/TheWeirdDee/gateside/actions/workflows/ci.yml"><img src="https://github.com/TheWeirdDee/gateside/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
</p>

Say what happened to the flight. Gateside shows what may apply under Part 19 of Nigeria's civil aviation rules, quotes each clause, and writes a letter the airline can act on. No account is needed.

Built for Zura Hack: Beta Edition, Social Impact track.

![What may apply to a delayed flight, with a timeline of the wait and the clause behind each item](docs/images/result-desktop.webp)

<p align="center">
  <img src="docs/images/form-phone.webp" alt="The flight form on a phone" width="260">
  <img src="docs/images/result-phone.webp" alt="What may apply, on a phone" width="260">
  <img src="docs/images/letter-phone.webp" alt="A sample airline letter, ready to edit, on a phone" width="260">
</p>

<p align="center"><sub>Example Air and its flight are made up. The letter is the app's own marked sample.</sub></p>

## The problem

Part 19 sets out what an airline should do during a delay, hour by hour: a reason, refreshments, a refund choice, a hotel. A passenger at the gate rarely has those clauses to hand, or a way to put them to the airline.

[Daily Trust reported](https://dailytrust.com/?p=1952804) NCAA's summary for August 2026: 4,765 of 7,961 domestic flights ran late, and 642 of them ran past two hours, where refreshments begin. [Air Peace disputes the summary](https://blueprint.ng/?p=846940) and says more than 700 of its flights are missing.

Gateside is for passengers checking their own domestic flight, often on a phone with a weak connection.

## Try it in a minute

1. Open [the reported delay](https://gateside.mummer-app.workers.dev/sample), an Air Peace flight from Lagos to Enugu that the press reported in September 2026, and choose **See what applies**.
2. Compare the two times. The reports support a wait of 5 minutes. The airline announced a change of 10 hours 5 minutes. An announced time does not show that anyone waited, so Gateside keeps them apart.
3. Choose **Read the clause** under any item.
4. Choose **Prepare my claim**, **Use sample details**, then **Write my letter**.
5. Open **NCAA complaint** and **Refund date** beside the letter.

Everything in the sample is marked as a sample, and nothing is sent. For a flight of your own, use **Check my flight**. That adds nothing to any shared page.

## What it does

| Part | What the passenger gets |
|---|---|
| Delay or cancellation check | What may apply now, what comes next and when, and what one more fact would settle |
| Clauses | The wording, page and source behind every item |
| Money | Refund and compensation as two separate amounts, never added up |
| Airline letter | The right kind of letter for the facts: a request for an explanation, assistance, a refund, another flight or compensation, or a formal complaint |
| Follow-up | A second letter once the first has gone unanswered |
| Traceable text | Each document lists the clauses it cites, in full, and points out a clause number typed by hand that Gateside has no record of |
| NCAA complaint | A draft until the airline has had the letter and the matter is not resolved |
| Refund date | A calendar file for day 14, counted from the day the passenger asked |
| Shared flight page | Anonymous reports from others on the same flight, removable at any time |

## The six-hour question

NCAA's published texts do not agree on compensation for a domestic delay over six hours.

| Text | Clause 19.6.1.1(d) |
|---|---|
| [Official Gazette No. 167, 19 September 2023](https://ncaa.gov.ng/media/idpf5g44/nigcars-part-19-consumer-protection.pdf) | Not printed |
| [NCAA text, Amendment 4, April 2023](https://ncaa.gov.ng/media/co1nbi24/nig-cars-part-19-consumer-protection.pdf) | Printed |
| [NCAA statement of compliance, undated](https://ncaa.gov.ng/media/rwgp0f2z/soc-nig-cars-part-19.pdf) | Printed |

Gateside shows the difference, asks the airline about it in the letter, and does not count that compensation as due. NCAA has not been asked to settle it. Other open readings are in [the decisions file](evidence/decisions.md).

## How the letters are written

No AI model writes them. Templates in [pack.ts](src/pack/pack.ts) turn the passenger's answers and the engine's result into a letter, on the device.

- **The kind of letter follows the facts.** A flight that left 14 minutes late gets a request for an explanation, not a claim.
- **"Not sure" is never written as "no".** If the passenger does not know whether a reason was given, the letter asks.
- **A clause goes in only when it matters.** It must bear on something asked for, or something the passenger says was missed.
- **No invented deadline.** A time limit appears only where Part 19 gives one.
- **An old edit cannot slip out.** If the facts change after the passenger edits a letter, it has to be reviewed or replaced before it can be copied, emailed, shared or printed.

[letters.test.ts](tests/unit/letters.test.ts) checks the wording for ten situations, then every mix of answers across 39 flights. [The saved letters](tests/unit/__snapshots__/letters.test.ts.snap) can be read in full.

## How it works

```mermaid
flowchart TD
  U[Passenger] --> UI
  subgraph device [On the device, no server needed]
    UI[Astro pages and a React app]
    C[44 quoted clauses] --> E[Rules engine]
    UI --> E
    E --> R[What may apply, and when]
    R --> D[Letter, complaint and calendar file]
    UI <--> J[One journey per flight, in memory]
    J -. only if asked .-> S[Session storage of this tab]
    P[Service worker] -. saved copy of the app .-> UI
  end
  UI -. optional anonymous report .-> W
  subgraph online [Cloudflare]
    W[Reports API: origin, schema and rate checks] --> DB[(D1)]
    T[Daily clean-up] --> DB
  end
```

- The rules engine is plain TypeScript. No AI model decides what applies.
- A missing fact becomes a question. It is never filled in.
- Each flight is a journey with its own id, held by one tab, so two tabs cannot mix two claims.
- Cloudflare serves the app and the API. Vercel serves the same app, built separately, and uses the same API.

## What has been checked

Checked on 20 December 2026.

| What | Result | Record |
|---|---|---|
| Quotations against the printed page | 44 of 44 match | [clause-check.md](evidence/clause-check.md) |
| Unit and Worker tests | 212 pass | [test-count.json](evidence/test-count.json) |
| Browser tests in Chromium, phone and laptop, 12 sizes from 320 to 1920 px | 107 pass. 25 are skipped because they set their own screen size and only need to run once | [CI runs](https://github.com/TheWeirdDee/gateside/actions/workflows/ci.yml) |
| Press reports run through the engine | 10 reports. 6 assessed: 4 with a wait, 2 with only a new time. 4 incomplete: 3 say too little, 1 is not shown to be domestic | [press-run.json](evidence/press-run.json) |
| Shared reports on the live sites | One browser on each host saw both sample reports, then both were removed | Run by hand |
| Local Worker and D1 integration | Two browsers add, update, reload and remove reports without API mocks | [reports.spec.ts](tests/integration/reports.spec.ts) |

**Not checked yet**

- No external usability testing has been done. Nobody outside the project has been watched using it.
- Safari, Firefox and real phones have not been tested, nor has the calendar file in a phone's own calendar app.
- Nobody has confirmed the press reports beyond reading them. They were reviewed with ChatGPT's assistance and approved for inclusion by the builder on 20 December 2026. That does not mean the builder opened every source.
- No airline or NCAA reply to a letter or complaint has been seen.

## Privacy

Name, contact, booking reference, fare and letter stay in the browser's memory. A reload clears them and says so. Ticking "Keep this claim if the page reloads" holds them in that one tab. A browser that restores closed tabs may bring that copy back, so leave it off on a shared device.

The last flight checked is remembered on the device without the fare or name. The route and time are in the page address, so a link you share shows them.

A shared page holds only answers picked from fixed lists. Each is stored under a one-way hash of a random key kept on the device, and is deleted 30 days after its last change. Reports are anonymous and nobody verifies them. There are no accounts, cookies or analytics. The API logs each call's route, status and time taken, and Cloudflare keeps its own operating logs.

**Offline:** once the browser has finished saving the app, checks, letters, rules and calendar files work without a connection. The first visit needs a few seconds online for that, each host saves its own copy, and a browser may clear it. Shared reports, email and NCAA's portal always need a connection.

## Run it

You need Git and Node 24.13.1, the version in [.nvmrc](.nvmrc). Node 22.23.4 or later should also work.

```sh
git clone https://github.com/TheWeirdDee/gateside.git
cd gateside
npm ci
npm run dev
```

That serves the app at `http://localhost:4321`. For the shared pages as well:

```sh
npm run build
npm run db:migrate:local
npm run worker:dev
```

That serves the app and its API at `http://localhost:8787`.

### Run the checks

```sh
npm run lint
npm run check
npm test
npm run build
npm run press-run
npx playwright install chromium
npm run test:e2e
npm run test:integration
```

The browser tests use a stand-in for the reports API. Set `BASE_URL` to run `tests/e2e/claims.spec.ts` against a site that is already up.

`test:integration` builds the app, applies migrations to an isolated local D1 store in `.wrangler/integration`, and runs Chromium against the local Worker on port 8788. It does not write to production.

## Deploy your own

1. Create a database with `npx wrangler d1 create gateside` and put its id in [wrangler.jsonc](wrangler.jsonc). Keep the binding name `DB`.
2. Put your own addresses in `ALLOWED_ORIGINS`.
3. Run `npm run db:migrate:remote`, then `npm run deploy:worker`.
4. Open `/api/health` on your Worker.

For a second host on Vercel, link a project of your own, set `PUBLIC_API_BASE` to the Worker's address for the build, and run `npm run deploy:vercel`. Its address must be in `ALLOWED_ORIGINS`.

| Setting | Used by | What it does |
|---|---|---|
| `ALLOWED_ORIGINS` | Worker | Sites that may add or remove reports |
| `ANSWERS_ENABLED` | Worker | Turns new reports off. Removing still works |
| `SAMPLE_ID` | Worker | The sample flight, which has no date limit |
| `BUILD_ID` | Worker | The build shown by `/api/health` |
| `PUBLIC_API_BASE` | Build | Address of the API. Empty when the Worker serves the app |
| `PUBLIC_LIVE_HOST` | Build | The site's public address |
| `PUBLIC_BUILD_ID`, `PUBLIC_REPO_URL` | Build | Shown on the Evidence page |

## Reports API

| Call | Does |
|---|---|
| `GET /api/health` | Says whether the API is up, and its build |
| `GET /api/flight?f=<id>` | Counts for one flight. Count 0 when nobody has reported |
| `POST /api/flight/answers` | Saves one device's report, then returns the counts |
| `DELETE /api/flight/answers` | Removes that device's report |

An id looks like `air-peace_lagos_enugu_20260921_0645`. Reports are taken from two days before a flight to 14 days after it, up to 500 a flight. A device can write 6 times and read 60 times a minute. The accepted answers are in [answers.ts](src/flight/answers.ts).

## Where things are

```
src/rules/       clauses, sources, engine, readings and wording
src/pack/        letter, complaint and calendar file
src/flight/      shared page ids, questions and counts
src/components/  landing page and app screens
src/pages/       addresses, with Rules and Evidence
worker/          reports API and its one table
evidence/        what was checked and what it returned
tests/           unit, Worker and browser tests
```

Built with Astro, React, TypeScript, Zod, Vite PWA, Cloudflare Workers, D1, Vitest and Playwright.

## Limits, and what comes next

Gateside covers flights within Nigeria only. It does not track aircraft, file complaints, or settle whether an airline owes money. It is not part of NCAA or any airline, and it gives information, not legal advice.

Next: ask NCAA which text applies over six hours, put the open readings of Part 19 to an aviation or consumer-rights lawyer, and open the calendar file in real calendar apps.

## Credits

Built by [TheWeirdDee](https://github.com/TheWeirdDee), with Claude Code as coding assistant. Codex [reviewed it](evidence/app-audit.md) and added fixes and tests. IBM Plex Sans and Mono are under the SIL Open Font License, via Fontsource. The map outline is from Natural Earth, public domain.

[MIT licence](LICENSE) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)
