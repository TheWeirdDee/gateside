import { readFileSync } from 'node:fs';
import { plain } from '../data/plain';

export const GET = () => new Response(`${readFileSync('README.md', 'utf8')}\n\n# The rules\n\n${plain.rules}\n`);
