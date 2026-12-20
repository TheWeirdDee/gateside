# Changelog

## 1.2.2, 20 December 2026

- A press report that does not show its flight was domestic is no longer run under domestic rules. Six reports are assessed and four are incomplete.
- Waits worked out from approximate times are labelled as estimates.
- The sample names its flight, P47100, and records the 25% ticket discount reported afterwards, which is not a cash payment.
- A new logo: a gate with the light on inside.
- The press reports were reviewed with ChatGPT's assistance and approved for inclusion by the builder.

## 1.2.1, 20 December 2026

- A shared page gives up on a request after 10 seconds. If a report may not have been saved, it says so.
- A reply from the reports API is checked in full, and must be for the same flight, before it is shown.
- The API stops reading a request at its size limit, counted in bytes.
- A report needs at least one answer. Equal counts of new times are ordered correctly past midnight.
- Screens repeat themselves less, and a few labels are plainer.
- The reports path is tested in two browsers against a local Worker and database.
- The evidence page states that no external usability testing has been done. Empty plan files are gone.

## 1.2.0, 20 December 2026

- Letters are rewritten as professional correspondence, and the kind of letter follows the facts: a request for an explanation, assistance, a refund, another flight or compensation, or a formal complaint.
- A follow-up letter once the first has gone. The complaint records whether the airline replied.
- The question about the reason for a delay is asked however short the delay, with the time it was given.
- Each document lists the clauses it cites and points out any number Gateside has no record of.
- A logo, on every page and as the app icon.
- A broken shared link now leads to a form that works.
- Changing the flight asks whether it is the same booking. Another booking gets its own claim, and the first stays open in the menu.
- Text edited before the facts changed cannot be copied, emailed, shared, printed or filed until it is reviewed or replaced.
- "Start a new check" asks before it discards a flight or a fare, not only a letter.
- Links to other sites open a new tab. The form's main action stays in view on a laptop.

## 1.1.0, 20 December 2026

- Each flight is its own journey. Two tabs no longer mix their claims, and Back brings every answer back.
- A reload clears private details and says so. Keeping a claim through a reload is a choice.
- Edited letters and complaints are kept when answers change, with a note that they are out of date.
- A Back control, steps and a menu on every screen. A full menu on phones.
- New look and layout on every screen, with the next step always in reach on a phone.
- Rules can be searched, and long pages have contents lists.

## 1.0.0, 20 December 2026

First version: delay and cancellation check, airline letter, NCAA complaint, refund date file, shared flight page, a reported delay to try, three NCAA texts compared, and the evidence page.
