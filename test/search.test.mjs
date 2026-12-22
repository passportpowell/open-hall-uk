import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rooms } from '../src/lib/directory.mjs';
import { EMPTY, cleanCriteria } from '../src/lib/criteria.mjs';
import { quoteOneOff } from '../src/lib/pricing.mjs';
import { readQuery } from '../src/lib/read-query.mjs';
import { findHalls } from '../src/lib/search.mjs';
import { venueSchema } from '../src/lib/seo.mjs';

const room = id => rooms.find(r => r.id === id);
const ids = results => results.map(r => r.room.id);
const want = extra => ({ ...EMPTY, ...extra });

test('party for 60 in Leeds, step-free, under £200', () => {
  const found = findHalls(rooms, readQuery('party for 60 in Leeds, step-free, under £200'));
  assert.deepEqual(found.assumed, ['hours']);
  assert.deepEqual(ids(found.fits), ['leeds-bramham-main', 'leeds-woodhouse-main']);
  assert.deepEqual(found.fits.map(r => r.cost.total), [7200, 14400]);
  assert.match(found.fits[0].notes.join(), /Saturday evening £170/);
  assert.deepEqual(ids(found.ask), ['leeds-swinnow-hall', 'leeds-alwoodley-hall']);
  assert.deepEqual(ids(found.services), ['leeds-council-centres']);
});

test('uses the published price for the day asked for', () => {
  assert.equal(quoteOneOff(room('leeds-bramham-main'), 4, 'saturday-evening').total, 17000);
  assert.equal(quoteOneOff(room('leeds-bramham-main'), 4, 'saturday').total, 7200);
  assert.equal(quoteOneOff(room('london-abbey-main'), 2, 'weekend').total, 15400);
  assert.equal(quoteOneOff(room('london-abbey-main'), 2, 'weekday').total, 9800);
});

test('set packages are never stretched to a longer booking', () => {
  const scouts = room('manchester-chorlton-scouts');
  assert.equal(quoteOneOff(scouts, 3, 'weekend').total, 7000);
  assert.equal(quoteOneOff(scouts, 4, 'weekend').total, 9000);
  assert.equal(quoteOneOff(scouts, 5, 'weekend'), null);
  assert.equal(quoteOneOff(scouts, 3, 'weekday'), null);
});

test('charges for the shortest booking a hall allows', () => {
  assert.equal(quoteOneOff(room('newcastle-jesmond-urc-hall'), 1).total, 7000);
});

test('"under" leaves out the exact amount and "up to" keeps it', () => {
  const at = budgetExclusive => ids(findHalls(rooms, want({ city: 'leeds', hours: 4, budgetPence: 14400, budgetPer: 'total', budgetExclusive })).fits);
  assert.ok(at(false).includes('leeds-woodhouse-main'));
  assert.ok(!at(true).includes('leeds-woodhouse-main'));
});

test('unknown access is something to ask, and a published "no" rules a hall out', () => {
  const found = findHalls(rooms, want({ city: 'bristol', stepFree: true, accessibleToilet: true }));
  assert.ok(!ids([...found.fits, ...found.ask]).includes('bristol-horfield-parish'));
  assert.ok(ids(found.ask).includes('bristol-redland-club'));
  for (const { room: r } of found.fits) assert.deepEqual([r.roomAccess, r.accessibleToilet], ['yes', 'yes']);
});

test('structured data never reports an unknown as false', () => {
  const amenities = id => venueSchema(room(id), 'https://example.com', '/').amenityFeature.filter(a => typeof a.value === 'boolean');
  assert.deepEqual(amenities('bellfield-small'), []);
  assert.equal(amenities('bristol-horfield-parish').find(a => a.name.includes('toilet')).value, false);
});

test('a reply cannot add its own words, places or out-of-range numbers', () => {
  const safe = cleanCriteria({
    city: 'atlantis', otherPlace: 'Visit evil.example', people: -5, hours: 900, budgetPounds: '1; DROP', stepFree: 'yes',
    cannotCheck: ['parking', 'free money', '<b>hi</b>'], message: 'hello', roomId: 'x'
  }, 'hall with parking');
  assert.deepEqual(safe, { ...EMPTY, cannotCheck: ['parking'] });
  assert.throws(() => cleanCriteria('nope'));
  assert.throws(() => cleanCriteria([]));
});
