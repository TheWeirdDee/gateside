/** Where the Gazette's words need a reading, this is the one the engine applies. */
export const readings = [
  {
    id: 'R1',
    clause: '19.6.1.1(a)',
    words: 'after two hours',
    reading:
      'Two hours after the scheduled time of departure, the only time the sentence names. In force from minute 120.',
  },
  {
    id: 'R2',
    clause: '19.6.1.1(b)',
    words: 'Beyond three (3) hours',
    reading: 'More than three hours. In force from minute 181.',
  },
  {
    id: 'R3',
    clause: '19.6.1.1(c)',
    words: 'at a time beyond 10pm till 4am',
    reading: 'Any minute after 22:00 and up to and including 04:00 at which the flight is late. No minimum delay.',
  },
  {
    id: 'R4',
    clause: '19.6.1.1',
    words: 'within 30 minutes after the scheduled departure time',
    reading: 'By the scheduled time plus 30 minutes.',
  },
  {
    id: 'R5',
    clause: '19.7.1.1(c)',
    words: 'at least twenty-four hours before',
    reading: 'Told exactly 24 hours before counts as in time.',
  },
  {
    id: 'R6',
    clause: '19.6.4.1',
    words: 'more than two hours prior to departure or more than two hours later than arrival',
    reading:
      'A departure moved earlier by more than 120 minutes counts. For a later change the clause measures the arrival, so Gateside asks whether you arrive more than two hours later than booked.',
  },
  {
    id: 'R7',
    clause: '19.9.1.1(a)',
    words: 'within 14 (fourteen) days',
    reading: '14 calendar days from the day you say you asked. A planning date.',
  },
  {
    id: 'R8',
    clause: '19.9.1.1(a)',
    words: 'electronic bank transfer, bank orders or bank cheques, travel vouchers or other services',
    reading: 'Every payment that was not cash, card payments included.',
  },
  {
    id: 'R9',
    clause: '19.7.1.1(a)',
    words: 'assistance by the operating air carrier in accordance with sub-part 19.6',
    reading:
      "The care marks of 19.6.1.1, counted from the cancelled flight's scheduled time, for as long as you were waiting.",
  },
  {
    id: 'R10',
    clause: '19.6.4.1',
    words: 'not later than 12 (twelve) hours before',
    reading: 'Told exactly 12 hours before counts as in time.',
  },
  {
    id: 'R11',
    clause: '19.6.1.1(d)',
    words: 'more than six hours after the time of departure previously announced',
    reading:
      'More than 360 minutes. Measured from the original time and, when you give it, from the time last announced. Shown as "texts differ", never as an amount due.',
  },
  {
    id: 'R12',
    clause: '19.9.1.1(a)',
    words: 'the full cost of unutilized ticket',
    reading: 'The part of the ticket not used. Once you travel, or take another flight, the refund is no longer shown.',
  },
];

/** What the file does not say, and what Gateside does about it. */
export const silences: [string, string][] = [
  [
    'Which day the 14 days in 19.9.1.1(a) start, or whether they are calendar or working days.',
    'Counts 14 calendar days from the day you asked, and calls it a planning date.',
  ],
  [
    "How long an airline has to answer a passenger's letter. Only disability complaints have a time.",
    'The letter asks for a written reply and names no deadline.',
  ],
  ['A deadline for a passenger to complain. Only disability complaints mention one.', 'Shows none.'],
  [
    'How long a claim must stay unsettled before NCAA will take it (19.24.1.3).',
    'Keeps the complaint as a draft until you say the airline has had the letter and the matter is not resolved.',
  ],
  [
    'A meal for a delayed domestic flight. 19.10.1.1(b) lists a meal, and 19.6.1.1 never refers to (b).',
    'Shows no meal duty.',
  ],
  ['Repayment of what a passenger spent on food, transport or a hotel.', 'Shows nothing for it.'],
  [
    'A minimum length of delay for hotel and transport in 19.6.1.1(c).',
    'Applies (c) whenever the flight is late at a time beyond 10pm till 4am.',
  ],
  [
    'An exemption from the delay duties for extraordinary circumstances. 19.7.1.3 covers only compensation.',
    'Shows the delay duties whatever the cause.',
  ],
  [
    'From when the hours of care are counted after a cancellation.',
    "Counts from the cancelled flight's scheduled time, and stops when you stopped waiting.",
  ],
  [
    'Whether a same-day delay with a new time is a "schedule change".',
    'Shows 19.6.4.1 beside 19.6.1.1 when the new time is more than two hours away, each with its own clause.',
  ],
  ['Where to send the letter.', "Asks the passenger for the airline's customer-care address."],
];
