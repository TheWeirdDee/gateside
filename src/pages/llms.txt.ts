import { plain } from '../data/plain';

const host = import.meta.env.PUBLIC_LIVE_HOST || 'http://localhost:4321';

export const GET = () =>
  new Response(`# Gateside

> Gateside shows what may apply under Part 19 when a flight within Nigeria is delayed or cancelled, with each clause quoted, and writes the letter to the airline.

## Pages

- [check](${host}/check): enter a flight and see what applies now
- [sample](${host}/sample): a delay from the news, loaded and labelled
- [rules](${host}/rules): every clause quoted, three NCAA texts compared, with readings and gaps
- [evidence](${host}/evidence): what was run and what was not tested
- [llms-full.txt](${host}/llms-full.txt): the README and the rules in full

${plain.summary}
`);
