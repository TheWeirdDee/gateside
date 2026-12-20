import { expect, test } from 'vitest';
import { draftFrom } from '../../src/components/app/FlightForm';
import { forTab, hasPrivateWork, newJourney } from '../../src/components/app/journey';
import { emptyDetails } from '../../src/pack/pack';

const now = 29_000_000;
const filled = newJourney({
  query: 'e=delay&a=Ibom+Air',
  draft: draftFrom({ airline: 'Ibom Air' }, 7_391_100, now),
  fare: 7_391_100,
  details: { ...emptyDetails, name: 'Private Person', reference: 'QX7PLM', contact: '0800' },
  written: now,
  edits: { letter: { text: 'private words', from: 'x' } },
});

test('a tab stores the flight, and nothing private, unless asked', () => {
  const saved = JSON.stringify(forTab(filled));
  expect(saved).toContain('Ibom Air');
  expect(saved).not.toMatch(/Private Person|QX7PLM|0800|private words|73911|7391100/);
  expect(forTab(filled).lost).toEqual({ fare: true, claim: true });
});
test('asked to keep it, the tab stores all of it', () => {
  expect(forTab({ ...filled, keep: true })).toMatchObject({
    fare: 7_391_100,
    written: now,
    details: { name: 'Private Person' },
  });
});
test('only real work is guarded', () => {
  expect(hasPrivateWork(undefined)).toBe(false);
  expect(hasPrivateWork(newJourney())).toBe(false);
  expect(hasPrivateWork(filled)).toBe(true);
  expect(hasPrivateWork({ ...filled, isSample: true })).toBe(false);
});
test('every journey has its own id', () => {
  expect(new Set(Array.from({ length: 200 }, () => newJourney().id)).size).toBe(200);
});
