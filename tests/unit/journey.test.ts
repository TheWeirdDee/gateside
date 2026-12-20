import { expect, test } from 'vitest';
import { draftFrom } from '../../src/components/app/FlightForm';
import { forTab, hasPrivateWork, hasUnsavedWork, losesOnReload, newJourney } from '../../src/components/app/journey';
import { changesIn, leftIn } from '../../src/components/app/review';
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
test('anything typed is unsaved work, and a filled-in date is not', () => {
  const draft = draftFrom({}, undefined, now);
  expect(hasUnsavedWork(newJourney())).toBe(false);
  expect(hasUnsavedWork(newJourney({ draft }))).toBe(false);
  expect(hasUnsavedWork(newJourney({ draft: { ...draft, airline: 'Ibom Air' } }))).toBe(true);
  expect(hasUnsavedWork(newJourney({ draft: { ...draft, fare: '5' } }))).toBe(true);
  expect(hasUnsavedWork(newJourney({ query: 'e=delay' }))).toBe(true);
  expect(hasUnsavedWork({ ...filled, isSample: true })).toBe(false);
});
test('only what is not stored is lost on a reload', () => {
  const draft = draftFrom({}, undefined, now);
  expect(losesOnReload(newJourney({ draft: { ...draft, airline: 'Ibom Air' } }))).toBe(false);
  expect(losesOnReload(newJourney({ draft: { ...draft, fare: '5' } }))).toBe(true);
  expect(losesOnReload(filled)).toBe(true);
  expect(losesOnReload({ ...filled, keep: true })).toBe(false);
});
test('a review names old facts still in the text, and not ones that are still true', () => {
  const was = { Airline: 'Ibom Air', From: 'Lagos', To: 'Abuja', Name: '' };
  const is = { Airline: 'Air Peace', From: 'Abuja', To: 'Lagos', Name: 'A Person' };
  const changes = changesIn(was, is);
  expect(changes.map((c) => c.label)).toEqual(['Airline', 'From', 'To', 'Name']);
  expect(leftIn('IBOM AIR, Lagos to Abuja', changes, is)).toEqual(['Ibom Air']);
  expect(leftIn('Air Peace', changes, is)).toEqual([]);
});
