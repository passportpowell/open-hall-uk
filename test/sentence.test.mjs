import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readQuery } from '../src/lib/read-query.mjs';
import { fromAddress, toAddress } from '../src/lib/address.mjs';
import { EMPTY } from '../src/lib/criteria.mjs';
import { toSentence } from '../src/lib/sentence.mjs';

const FIELDS = ['city', 'people', 'event', 'hireType', 'hours', 'sessions', 'when', 'stepFree', 'kitchen', 'budgetPence', 'budgetPer', 'budgetExclusive'];

test('a booking written as a sentence reads back as the same booking', () => {
  for (const event of ['party', 'wedding', 'class', 'meeting', 'performance', 'sport'])
    for (const when of [null, 'weekday', 'evening', 'saturday', 'saturday-evening', 'sunday-evening', 'weekend'])
      for (const hireType of ['oneOff', 'weekly'])
        for (const extra of [{}, { stepFree: true }, { kitchen: true, city: 'leeds' }, { hours: 1 }, { hours: 2.5, city: 'cardiff', stepFree: true, budgetPence: 20000, budgetPer: 'total', budgetExclusive: true }, { hours: 3, budgetPence: 4550, budgetPer: 'hour', budgetExclusive: false }]) {
          const wanted = { city: null, people: 60, event, hireType, hours: null, sessions: hireType === 'weekly' ? 10 : null, when, stepFree: false, accessibleToilet: false, kitchen: false, budgetPence: null, budgetPer: null, budgetExclusive: false, ...extra };
          const text = toSentence(wanted), read = readQuery(text);
          for (const field of FIELDS) assert.deepEqual(read[field], wanted[field], `${field} in "${text}"`);
        }
});

test('a place we do not cover and wishes we cannot check survive a rewrite', () => {
  const read = readQuery('Meeting for 30 in York, hearing loop, parking, 2 hours');
  const again = readQuery(toSentence({ ...read, people: 35 }));
  assert.equal(again.otherPlace, 'York');
  assert.deepEqual([...again.cannotCheck].sort(), ['hearing loop', 'parking']);
  assert.equal(again.people, 35);
});

test('a search kept in an address comes back exactly', () => {
  for (const search of [
    { ...EMPTY, city: 'leeds', people: 60, event: 'party', hireType: 'oneOff', hours: 2.5, budgetPence: 4550, budgetPer: 'hour', budgetExclusive: true, when: 'saturday-evening' },
    { ...EMPTY, hireType: 'weekly', hours: 2, sessions: 10, accessibleToilet: true },
    { ...EMPTY, otherPlace: 'York', cannotCheck: ['hearing loop', 'parking'], stepFree: true, kitchen: true }
  ]) assert.deepEqual(fromAddress(new URLSearchParams(toAddress(search).toString())), search);
  assert.equal(fromAddress(new URLSearchParams('compare=a,b&q=party')), null);
  const odd = fromAddress(new URLSearchParams('city=<b>&people=99999&hours=abc&place=<script>&ask=<img>,parking&need=pool'));
  assert.deepEqual([odd.city, odd.people, odd.hours, odd.otherPlace, odd.cannotCheck, odd.stepFree], [null, null, null, null, ['parking'], false]);
});
