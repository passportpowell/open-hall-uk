import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rooms } from '../src/lib/directory.mjs';
import { EMPTY, cleanCriteria } from '../src/lib/criteria.mjs';
import { combine, numbersIn } from '../src/lib/combine.mjs';
import { quoteOneOff } from '../src/lib/pricing.mjs';
import { readQuery } from '../src/lib/read-query.mjs';
import { assess, findHalls } from '../src/lib/search.mjs';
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
  assert.deepEqual(safe, { ...EMPTY, cannotCheck: ['parking'], outOfRange: ['people', 'hours'] });
  assert.throws(() => cleanCriteria('nope'));
  assert.throws(() => cleanCriteria([]));
});

test('gives no price for times the published rate does not cover', () => {
  assert.equal(quoteOneOff(room('bellfield-small'), 2, 'saturday-evening'), null);
  assert.equal(quoteOneOff(room('bellfield-small'), 2, 'saturday').total, 6400);
  assert.equal(quoteOneOff(room('glasgow-roystonhill-hub'), 3, 'weekend'), null);
  assert.equal(quoteOneOff(room('cardiff-mynachdy-hall'), 2, 'weekend'), null);
  assert.equal(quoteOneOff(room('st-columbas-hall'), 2, 'evening'), null);
});

test('uses weekday prices on weekdays, and weekend fees only at weekends', () => {
  assert.equal(quoteOneOff(room('bristol-horfield-parish'), 2, 'weekday').total, 3300);
  assert.equal(quoteOneOff(room('bristol-horfield-parish'), 2, 'weekend').total, 4000);
  assert.equal(quoteOneOff(room('bristol-full-circle-docklands'), 2, 'weekday').total, 5000);
  assert.equal(quoteOneOff(room('bristol-full-circle-docklands'), 2, 'saturday').total, 8000);
});

test('uses the event price or minimum where a hall has one', () => {
  assert.equal(quoteOneOff(room('bristol-redland-club'), 2, 'saturday', 'party').total, 12000);
  assert.equal(quoteOneOff(room('bristol-st-werburghs-main'), 2, 'any', 'party').total, 8800);
  assert.equal(quoteOneOff(room('bristol-st-werburghs-main'), 2, 'any', 'meeting').total, 8400);
});

test('counts the kitchen and flags VAT when there is a budget', () => {
  const asked = (id, extra) => assess(room(id), want({ hours: 2, budgetPence: 8000, budgetPer: 'total', ...extra }));
  assert.deepEqual(asked('newcastle-jesmond-urc-hall', { kitchen: true }).no, ['Over budget']);
  assert.deepEqual(asked('newcastle-jesmond-urc-hall', {}).no, []);
  assert.ok(asked('cardiff-srcdc-warehouse', { kitchen: true }).ask.some(text => text.includes('kitchen')));
  const vat = asked('glasgow-pyramid-community', { when: 'weekday', budgetPence: 7000 });
  assert.ok(vat.ask.some(text => text.includes('VAT')));
});

test('a discount for some groups is never the price shown to everyone', () => {
  for (const r of rooms.filter(item => item.discount)) {
    assert.ok(r.discount.perHour < Math.min(r.weekly ?? Infinity, r.oneOff ?? Infinity), r.id);
  }
});

test('numbers we cannot search for are named, not dropped in silence', () => {
  assert.deepEqual(cleanCriteria({ people: 2001, hours: 13 }).outOfRange, ['people', 'hours']);
  assert.deepEqual(cleanCriteria({ people: 60, hours: null }).outOfRange, []);
});

test('the AI can correct the rules but not invent numbers or swap a named place', () => {
  const read = (query, ai) => combine(readQuery(query), cleanCriteria(ai, query), query);
  // Real mistakes the free models made while this was being built.
  const coast = read('Need parking in Whitby for a wedding', { city: 'london', event: 'wedding' });
  assert.deepEqual([coast.city, coast.otherPlace, coast.hireType], [null, 'Whitby', 'oneOff']);
  assert.equal(read('Somewhere cheap for a few of us?', { people: 2 }).people, null);
  assert.equal(read('Saturday evening in Birmingham with a kitchen please', { city: 'birmingham', kitchen: false }).kitchen, true);
  assert.equal(read('Manchester up to £22.50 an hour', { city: 'manchester', budgetPounds: 22.5, budgetPer: 'hour', budgetExclusive: true }).budgetExclusive, false);
  // And things it is better at.
  const typo = read('party for thirty sorry make that fifty in Newcastel, my nan is in a wheelchair', { city: 'newcastle', people: 50, event: 'party', cannotCheck: ['wheelchair'] });
  assert.deepEqual([typo.city, typo.otherPlace, typo.people, typo.stepFree, typo.cannotCheck], ['newcastle', null, 50, true, []]);
  assert.equal(read('party for thirty sorry make that fifty in Newcastle', { city: 'newcastle', people: 50 }).people, 50);
  assert.equal(read('somewhere my nan can get in with her chair, Leeds', { city: 'leeds', stepFree: true }).stepFree, true);
});

test('finds numbers written as words', () => {
  assert.deepEqual([...numbersIn('one hundred and twenty people')].filter(n => n === 120), [120]);
  assert.ok(numbersIn('twenty-five of us').has(25));
  assert.ok(!numbersIn('a few of us').size);
});

const result = (id, query) => assess(room(id), readQuery(query));

test('a time written as 19:00 or on a Sunday evening is still an evening', () => {
  assert.equal(result('bellfield-small', 'Edinburgh Saturday 19:00 for 2 hours').cost, null);
  assert.equal(result('st-columbas-hall', 'Edinburgh Sunday evening for 3 hours').cost, null);
});

test('regular weekend bookings use the weekend rate', () => {
  assert.equal(result('bristol-horfield-parish', 'Bristol every Saturday for 2 hours for 10 weeks').cost.total, 40000);
  assert.equal(result('bristol-horfield-parish', 'Bristol every Tuesday for 2 hours for 10 weeks').cost.total, 33000);
});

test('the AI cannot swap a named city or mistake a length for a head count', () => {
  const query = 'Bristol 80 guests for 2 hours';
  const both = combine(readQuery(query), cleanCriteria({ city: 'leeds', people: 2 }, query), query);
  assert.deepEqual([both.city, both.people, both.hours], ['bristol', 80, 2]);
});

test('a warning only the AI raised is kept', () => {
  const query = 'London for 900 minutes';
  assert.deepEqual(combine(readQuery(query), cleanCriteria({ city: 'london', hours: 15 }, query), query).outOfRange, ['hours']);
});

test('extra charges and packages become something to ask', () => {
  const asks = (id, query, text) => { const r = result(id, query); assert.deepEqual(r.no, []); assert.ok(r.ask.some(line => line.includes(text)), id); };
  asks('cardiff-mynachdy-hall', 'Cardiff weekday 2 hours kitchen', 'kitchen costs extra');
  asks('manchester-ladybarn-main', "Manchester children's party for 4 hours up to £130", "children's party");
  asks('bristol-redland-club', 'Bristol birthday party for 2 hours up to £120', 'about £120');
});

test('every access claim is backed by the note beside it', () => {
  for (const r of rooms) {
    if (r.accessibleToilet === 'yes') assert.match(r.accessNote, /toilet|changing places/i, r.id);
    if (r.roomAccess === 'yes') assert.match(r.accessNote, /step-free|level|ground|wheelchair|ramp|lift|accessible entrance/i, r.id);
  }
});

test('the AI cannot add an evening or a wish the visitor ruled out', () => {
  const read = (query, ai) => combine(readQuery(query), cleanCriteria(ai, query), query);
  assert.equal(read('Sunday 10am to noon, below £75 total', { when: 'sunday-evening' }).when, 'weekend');
  assert.deepEqual(read("Just a kitchen. We don't need parking either.", { kitchen: true, cannotCheck: ['parking'] }).cannotCheck, []);
});

test('a published discount for long blocks is mentioned but not taken off', () => {
  const room = rooms.find(item => item.id === 'quaker-hall');
  const weekly = sessions => assess(room, { ...EMPTY, hireType: 'weekly', hours: 2, sessions, when: 'evening' });
  assert.equal(weekly(10).cost.total, 104000);
  assert.ok(weekly(10).notes.some(note => note.startsWith('10% off')));
  assert.ok(!weekly(9).notes.some(note => note.startsWith('10% off')));
});
