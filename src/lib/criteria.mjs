import { MAX_HOURS, MAX_SESSIONS, TIMES } from './pricing.mjs';

export const EVENTS = ['party', 'class', 'meeting', 'wedding', 'performance', 'sport', 'other'];
export const CITY_SLUGS = ['london', 'bristol', 'manchester', 'birmingham', 'edinburgh', 'leeds', 'glasgow', 'newcastle', 'sheffield', 'cardiff'];
export const MAX_QUERY = 300;

/** What a search can ask for. `null` always means the visitor did not say. */
export const EMPTY = Object.freeze({
  city: null,
  otherPlace: null,
  people: null,
  hireType: null,
  hours: null,
  sessions: null,
  budgetPence: null,
  budgetPer: null,
  budgetExclusive: false,
  stepFree: false,
  accessibleToilet: false,
  kitchen: false,
  when: null,
  event: null,
  cannotCheck: [],
  outOfRange: []
});

const oneOf = (value, list) => (list.includes(value) ? value : null);
const whole = (value, max) => (Number.isInteger(value) && value >= 1 && value <= max ? value : null);

/** Free text is only kept when the visitor typed it, so a reply can never add words of its own. */
function quoted(value, query) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text.length < 2 || text.length > 40 || !/^[\p{L}\p{N} '&-]+$/u.test(text)) return null;
  return query.toLowerCase().includes(text.toLowerCase()) ? text : null;
}

/**
 * Turn an untrusted reply into safe criteria. Unknown keys are dropped. A
 * number we cannot use is left out and named in `outOfRange`, so the page can
 * say so. Throws if it is not an object.
 */
export function cleanCriteria(raw, query = '') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('Criteria must be an object');
  const city = oneOf(raw.city, CITY_SLUGS);
  const budget = Number.isFinite(raw.budgetPounds) && raw.budgetPounds > 0 && raw.budgetPounds <= 20000
    ? Math.round(raw.budgetPounds * 100)
    : null;
  const hours = Number.isFinite(raw.hours) && raw.hours >= 0.5 && raw.hours <= MAX_HOURS
    ? Math.round(raw.hours * 2) / 2
    : null;
  const people = whole(raw.people, 2000);
  const sessions = whole(raw.sessions, MAX_SESSIONS);
  const outOfRange = Object.entries({ people: [raw.people, people], hours: [raw.hours, hours], sessions: [raw.sessions, sessions], budget: [raw.budgetPounds, budget] })
    .filter(([, [given, kept]]) => Number.isFinite(given) && kept === null)
    .map(([name]) => name);
  return {
    city,
    otherPlace: city ? null : quoted(raw.otherPlace, query),
    people,
    hireType: oneOf(raw.hireType, ['oneOff', 'weekly']),
    hours,
    sessions,
    budgetPence: budget,
    budgetPer: budget ? oneOf(raw.budgetPer, ['total', 'session', 'hour']) ?? 'total' : null,
    budgetExclusive: budget !== null && raw.budgetExclusive === true,
    stepFree: raw.stepFree === true,
    accessibleToilet: raw.accessibleToilet === true,
    kitchen: raw.kitchen === true,
    when: oneOf(raw.when, TIMES.filter(t => t !== 'any')),
    event: oneOf(raw.event, EVENTS),
    cannotCheck: (Array.isArray(raw.cannotCheck) ? raw.cannotCheck : []).map(item => quoted(item, query)).filter(Boolean).slice(0, 4),
    outOfRange
  };
}
