import citiesData from '../data/cities.json' with { type: 'json' };
import venuesData from '../data/venues.json' with { type: 'json' };
import fsaSnapshot from '../data/p06-fsa-snapshot.json' with { type: 'json' };
import { medianPence, formatFsaRating } from './pricing.mjs';

export const checkedOn = '2026-12-02';

export const p06Meta = {
  syncedAtUtc: fsaSnapshot.syncedAtUtc,
  sourceEngine: fsaSnapshot.sourceEngine,
  attribution: fsaSnapshot.attribution,
  matchedCount: fsaSnapshot.matchedCount
};

export const cities = citiesData;
const cityMap = new Map(cities.map(c => [c.slug, c]));

export const rooms = venuesData.map(v => {
  const fsa = v.fhrsId ? (fsaSnapshot.records[String(v.fhrsId)] || null) : null;
  const cityObj = cityMap.get(v.city);
  return {
    ...v,
    cityName: cityObj ? cityObj.name : v.city,
    region: cityObj ? cityObj.region : '',
    nation: cityObj ? cityObj.nation : 'UK',
    fsa,
    hygiene: formatFsaRating(fsa),
    hasDocumentedAccess: v.roomAccess === 'yes' && v.accessibleToilet === 'yes',
    hasFsaMatch: Boolean(fsa)
  };
});

export function getCity(slug) {
  return cityMap.get(slug) || null;
}

export function getRoomsByCity(citySlug) {
  return rooms.filter(r => r.city === citySlug);
}

export function getRoomById(id) {
  return rooms.find(r => r.id === id) || null;
}

export function getCityStats(citySlug) {
  const list = (citySlug ? getRoomsByCity(citySlug) : rooms).filter(r => r.listing === 'room');
  const uniqueVenues = new Set(list.map(r => `${r.city}:${r.venue}`)).size;
  const hourlyRates = list.flatMap(r => [r.weekly, r.oneOff]).filter(v => v != null);
  const weeklyRates = list.map(r => r.weekly).filter(v => v != null);
  const oneOffRates = list.map(r => r.oneOff).filter(v => v != null);
  return {
    roomCount: list.length,
    venueCount: uniqueVenues,
    documentedAccessCount: list.filter(r => r.hasDocumentedAccess).length,
    fsaMatchedCount: list.filter(r => r.hasFsaMatch).length,
    minHourly: hourlyRates.length ? Math.min(...hourlyRates) : null,
    maxHourly: hourlyRates.length ? Math.max(...hourlyRates) : null,
    medianWeekly: medianPence(weeklyRates),
    medianOneOff: medianPence(oneOffRates),
    medianOverall: medianPence(hourlyRates)
  };
}

export function getRelatedRooms(room, limit = 3) {
  return rooms
    .filter(r => r.city === room.city && r.id !== room.id && r.listing === 'room')
    .sort((a, b) => Number(b.hasDocumentedAccess) - Number(a.hasDocumentedAccess))
    .slice(0, limit);
}
