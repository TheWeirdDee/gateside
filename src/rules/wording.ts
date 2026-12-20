/** Fixed sentences. The result screen shows these and the clause file, and nothing else. */
export const TEXT = {
  outside: 'Gateside covers flights within Nigeria. Part 19 has separate rules for international flights.',
  sameCity: 'From and To are the same city.',
  missing: 'This link is missing some details.',
  addWhat: 'Add what happened to your flight.',
  reason: 'The reason for the delay.',
  notice: 'A written notice of how to get compensation and assistance.',
  refreshments: 'Refreshments such as water, soft drinks and snacks. Two telephone calls, SMS or emails.',
  refund: 'Your choice: your money back, the next flight, or a flight on a later date.',
  hotel: 'Hotel accommodation, and transport between the airport and the hotel.',
  airportClosed: 'The airport is closed.',
  scheduleChange: 'Notice of a significant change at least 12 hours ahead, and your choice of refund or re-routing.',
  scheduleCheck:
    'Part 19 measures a later change by the arrival time. This applies if you arrive more than two hours later than booked.',
  cRefund: 'Your choice: your money back, or re-routing.',
  cCompensation: 'Compensation of at least 25 per cent of the fare.',
  cCompensationUnknown: 'Compensation depends on when you were told.',
  cExplanation: 'An explanation of other ways to travel.',
  longDelay: 'Possible compensation for a delay over six hours.',
  longDelayWhy:
    "NCAA's April 2023 text gives compensation here. The Gazette copy of September 2023 does not print the clause. Ask NCAA which one applies.",
  longDelayProof:
    'Under that text the airline owes nothing if it proves extraordinary circumstances it could not have avoided. 19.6.1.2.',
  longDelayMissing:
    'It counts from the departure time the airline last announced. Add the new time if you were given one.',
  longDelayGeneral: "Over six hours, NCAA's published texts differ on compensation. 19.6.1.1(d).",
  paidCash: 'Paid in cash: money back immediately. 19.9.1.1(a).',
  paidOther: 'Paid by transfer or card: money back within 14 days. 19.9.1.1(a).',
  refundUnused: 'The full cost of the part of your ticket you have not used.',
  refundIfNotTravelled: 'Only if you did not travel on this flight.',
  refundTravelled: 'You travelled, so the used journey is not refunded.',
  refundRerouted: 'You took another flight, so the refund no longer applies. It is one or the other.',
  ifWaiting: 'Only if you were still waiting at the time shown.',
  extraordinary:
    'The airline owes no compensation if it proves extraordinary circumstances it could not have avoided. 19.7.1.3.',
  howPaid: 'Paid in cash, by bank transfer, bank order or cheque. A voucher only if you sign for it. 19.8.1.3.',
  toldInTime: 'No compensation: you were told at least twenty-four hours before departure. 19.7.1.1(c).',
  toldUnknown: 'It is for the airline to prove when it told you. 19.7.1.4.',
  noWaiver: "The airline's contract cannot limit or waive these duties. 19.19.1.1.",
  otherRights: 'Part 19 leaves your rights under any contract or other law in place. 19.14.1.1.',
  scopeUnknown:
    'This assumes a confirmed booking, check-in on time and a fare sold to the public. 19.2.1.2(a), 19.2.1.3.',
  scopeBooking: 'Part 19 covers passengers with a confirmed booking. 19.2.1.2(a).',
  scopeCheckIn: 'For a delay, Part 19 covers passengers who checked in on time. 19.2.1.2(a).',
  scopeTicket: 'Part 19 does not cover tickets that were free or at a fare not sold to the public. 19.2.1.3.',
} as const;

/** Words the product never uses in its own voice. */
export const RESERVED = /\b(illegal|guilty|guaranteed|you will get|lawsuit|sue)\b/i;

/** ₦85,000, or ₦19,999.75 when the amount is not whole. Takes whole kobo, so nothing drifts. */
export function naira(kobo: number): string {
  const whole = Math.floor(kobo / 100).toLocaleString('en-US');
  const rest = kobo % 100;
  return rest === 0 ? `₦${whole}` : `₦${whole}.${String(rest).padStart(2, '0')}`;
}

/** Reads a typed fare into whole kobo. Null means it is not an amount. */
export function parseFare(typed: string): number | null {
  const m = /^(?:N|₦|NGN)?\s*(\d{1,3}(?:,\d{3})+|\d{1,9})(?:\.(\d{1,2}))?$/i.exec(typed.trim());
  if (!m) return null;
  const kobo = Number(m[1]!.replace(/,/g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return kobo > 0 && kobo < 1e11 ? kobo : null;
}
/** A share of the fare, rounded to the nearest kobo. */
export const shareOf = (kobo: number, thousandths: number) => Math.round((kobo * thousandths) / 1000);
