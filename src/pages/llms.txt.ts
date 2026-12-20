import { plain } from '../data/plain';

export const GET = () =>
  new Response(`# Gateside

> Gateside shows what may apply under Part 19 when a flight within Nigeria is delayed or cancelled, with each clause quoted, and writes the letter to the airline.

- /check: enter a flight and see what applies now
- /sample: a delay from the news, loaded and labelled
- /rules: every clause quoted, three NCAA texts compared, with readings and gaps
- /evidence: what was run and what was not tested
- /llms-full.txt: the README and the rules in full

${plain.summary}
`);
