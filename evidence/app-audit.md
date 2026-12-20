# Gateside application audit

Reviewed on 20 December 2026. This is a code, behavior and integration review, not a fresh verification of the legal sources or newspaper reports.

## Findings fixed

| Priority | Finding | Change and verification |
| --- | --- | --- |
| Medium | Empty answer objects passed validation and increased the report count without contributing an answer. | Require at least one answer. Added a Worker regression test; existing date/id tests now use valid nonempty answers so they still exercise their intended branches. |
| Medium | Tied reported times were sorted as strings, placing next-day departures before later same-day times in the wrong order. | Sort by elapsed minutes, preserving report count as the primary order. Added a midnight regression test. |
| Medium | Browser report tests mocked the API; Worker tests used SQLite through a D1 adapter. Neither established the complete browser/Worker/D1 path. | Added `npm run test:integration`, using two browser contexts and Wrangler's real local Worker/D1 runtime. Add, replace, read after reload, remove and final count zero passed. Added it to CI. |
| Medium | The Evidence build checked saved expected/output pairs without checking the current engine output. Matching old records could survive an engine change. | Build now reruns each row and rejects stale saved output, including duration and rulepack differences. |
| Low | Two heavy tests exceeded their default five-second budget during concurrent browser testing. | Gave only the 4,000-flight invariant test and 500-report capacity test a 30-second allowance. Assertions remain intact. |
| Low | PWA configuration emitted a deprecated `workbox` option warning. | Migrated to `generateSW`; local build succeeds. |
| Low | Several comments overstated privacy or error handling. | Corrected fare-storage and shared-id comments and removed the claim that every browser helper was wrapped. Kept comments explaining intent and domain decisions. |

## Remaining gaps

1. **No external usability testing has been done.** No passenger outside the project has been observed using it, so whether it changes what they do is unknown.
2. **Source sign-off remains incomplete.** `press-run.json` explicitly says `readByOwner: false`. Running all fixtures proves agreement with encoded expectations, not that the reporting or interpretation is correct. One runnable row does not establish a domestic destination; its result should be treated as a conditional scenario. Obtain owner review and qualified review of the disputed provisions before presenting these as validated legal conclusions.
3. **External hand-offs stop short of completion.** Letters are generated locally; email uses a mail-app link or share sheet. The calendar feature downloads ICS. NCAA filing opens its portal. Delivery, calendar import, filing, refund receipt and airline responses are unverified. This limits claims about recovered money or completed complaints.
4. **Network failure handling. Fixed after this audit.** Requests stop after 10 seconds, every field of a reply is checked, and the reply must be for the requested flight. Covered by `tests/unit/api.test.ts` and two browser tests.
5. **Anonymous reports are device reports, not verified passenger counts.** A new storage context can submit another report. IP rate limits can also affect many passengers sharing airport Wi-Fi. The UI already labels reports anonymous and unverified; retain that wording and test shared-network behavior before scaling.
6. **Request size. Fixed after this audit.** The Worker stops reading at 2,048 bytes. Covered by a Worker test with an endless body.
7. **Browser/device coverage is limited.** Chromium viewport tests are useful, but do not establish Safari, Firefox, real touch keyboards, native share/email, or native calendar behavior. No formal accessibility conformance audit was performed.

## Integration depth

| Layer | Assessment |
| --- | --- |
| Rules to UI | Strong: a shared deterministic engine powers the live result, timeline, sample and document flow. |
| Documents and state | Strong: letters, follow-up, complaint, stale-edit review and per-journey state are connected; browser tests cover editing, navigation, privacy and reload choices. |
| Offline | Substantial: service-worker precaching supports sample-to-letter and rules journeys after installation. Initial installation and native external apps still need separate verification. |
| Worker and persistence | Substantial: schema validation, D1 writes/upserts/deletion, origins, rate limits and retention have tests. The added browser test verifies real local runtime integration. |
| External services | Limited to hand-offs: no airline submission/status API, automatic NCAA filing, delivered-email confirmation, payment integration or AI model. |

## Verification record

These are the results at the time of the audit. The README has the current counts.

- `npm test`: 195 tests passed across seven files after the fixes.
- `npm run test:integration`: one two-browser test passed against an isolated local Worker/D1 store; both test reports were removed.
- `npm run test:e2e`: the final complete Chromium suite passed 103 tests with 25 intentional skips after the fixes, including the PWA configuration change.
- `npm run lint` passed after the code changes. Final type checking reported six deprecation hints and no errors.
- Builds succeeded through both Playwright server setups. `npm run press-run` matched all ten saved expectations: seven runnable rows and three incomplete rows.
- Read-only production checks returned HTTP 200 for the Worker health endpoint, Vercel homepage and public GitHub repository. Health returned `ok: true`, `answersEnabled: true`, build `03322cf`. These are availability checks, not production mutation or full production acceptance tests.
- Reviewed the saved phone result screenshot. No outside user, external calendar import, delivered email, filed complaint or airline response was simulated as a real-world result.

Review and integration-test additions made with Codex. Existing build credits remain in the README.
