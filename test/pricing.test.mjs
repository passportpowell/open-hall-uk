import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rooms, cities, p06Meta, getCityStats } from '../src/lib/directory.mjs';
import { estimate, estimateDetail, money, medianPence } from '../src/lib/pricing.mjs';
import { venueSchema, datasetSchema, collectionItemListSchema } from '../src/lib/seo.mjs';

test('keeps weekly block calculations in integer pence and handles one-off fees separately from deposits', () => {
  const bellfield = rooms.find(({ id }) => id === 'bellfield-small');
  assert.ok(bellfield);
  assert.equal(money(estimate(bellfield, 'weekly', 2, 12)), '£564');
  assert.equal(money(estimate(bellfield, 'oneOff', 2, 12)), '£64');

  const birch = rooms.find(({ id }) => id === 'manchester-birch-hall');
  assert.ok(birch);
  const birchDetail = estimateDetail(birch, 'oneOff', 2, 1);
  assert.equal(birchDetail.roomHire, 12000);
  assert.equal(birchDetail.fixedFee, 1750);
  assert.equal(birchDetail.total, 13750);
  assert.equal(birchDetail.deposit, 10000);
  assert.equal(money(birchDetail.total), '£137.50');
});

test('does not estimate where the applicable tariff is missing or inputs are out of bounds', () => {
  const quaker = rooms.find(({ id }) => id === 'quaker-hall');
  assert.equal(estimate(quaker, 'weekly', 2, 12), null);
  assert.equal(estimate(quaker, 'unknown', 2, 12), null);
  assert.equal(estimate(rooms[0], 'weekly', -1, 12), null);
  assert.equal(estimate(rooms[0], 'weekly', 2, 0), null);
});

test('all rooms have unique IDs, valid cities, postcodes, and direct HTTPS operator URLs', () => {
  const citySlugs = new Set(cities.map(c => c.slug));
  assert.equal(cities.length, 10);
  assert.ok(rooms.length >= 80, `Expected >=80 rooms, found ${rooms.length}`);
  assert.equal(new Set(rooms.map(({ id }) => id)).size, rooms.length);

  for (const room of rooms) {
    assert.ok(citySlugs.has(room.city), `Unknown city ${room.city} on ${room.id}`);
    assert.equal(new URL(room.url).protocol, 'https:', `Non-HTTPS URL on ${room.id}`);
    assert.ok(room.postcode && room.postcode.length >= 5, `Missing postcode on ${room.id}`);
    assert.ok(room.accessNote && room.accessNote.length > 10, `Missing accessNote on ${room.id}`);
  }
});

test('P06 FSA snapshot integrates cleanly with matched venues across England, Scotland and Wales', () => {
  assert.ok(p06Meta.matchedCount >= 30, `Expected >=30 P06 FSA matches, found ${p06Meta.matchedCount}`);
  const matched = rooms.filter(r => r.hasFsaMatch);
  assert.ok(matched.length >= 30);
  const nations = new Set(matched.map(r => r.nation));
  assert.ok(nations.has('England') && nations.has('Scotland') && nations.has('Wales'));
  for (const room of matched) {
    assert.ok(room.fsa.recordId.startsWith('food_standards_agency:'));
    assert.ok(room.fsa.sourceUrl.startsWith('https://ratings.food.gov.uk/'));
    assert.ok(room.fsa.contentHash && room.fsa.contentHash.length === 64);
    assert.ok(room.hygiene);
  }
});

test('city stats compute valid benchmarks for every launch city', () => {
  assert.equal(medianPence([1000, 2000, 3000]), 2000);
  assert.equal(medianPence([1000, 2000, 3000, 4000]), 2500);
  for (const city of cities) {
    const stats = getCityStats(city.slug);
    assert.ok(stats.roomCount >= 6, `${city.slug} should have >=6 rooms (got ${stats.roomCount})`);
    assert.ok(stats.minHourly > 0, `${city.slug} minHourly should be >0`);
  }
});

test('SEO schema helpers emit valid amenityFeature, Dataset, and collection ItemList markup', () => {
  const fsaRoom = rooms.find(r => r.hasFsaMatch && r.hasDocumentedAccess);
  assert.ok(fsaRoom);
  const vs = venueSchema(fsaRoom, 'https://passportpowell.github.io', '/open-hall-uk');
  assert.equal(vs['@type'], 'CivicStructure');
  assert.ok(Array.isArray(vs.amenityFeature) && vs.amenityFeature.length === 3);

  const ds = datasetSchema({
    name: 'Test Dataset',
    description: 'Test',
    path: '/uk-hall-hire-prices/',
    site: 'https://passportpowell.github.io',
    base: '/open-hall-uk',
    checkedOn: '2026-12-02',
    cityCount: cities.length,
    roomCount: rooms.length
  });
  assert.equal(ds['@type'], 'Dataset');
  assert.equal(ds.url, 'https://passportpowell.github.io/open-hall-uk/uk-hall-hire-prices/');

  const cl = collectionItemListSchema('Accessible halls', rooms.filter(r => r.hasDocumentedAccess), 'https://passportpowell.github.io', '/open-hall-uk');
  assert.equal(cl['@type'], 'ItemList');
  assert.equal(cl.numberOfItems, rooms.filter(r => r.roomAccess === 'yes' && r.accessibleToilet === 'yes').length);
});
