import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readQuery } from '../src/lib/read-query.mjs';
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
