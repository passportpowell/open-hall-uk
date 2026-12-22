import { cleanCriteria } from './criteria.mjs';

// A search as part of a page address. Exact, unlike a sentence, and nothing in it is trusted when read back.
const TICKS = { stepFree: 'step-free', accessibleToilet: 'accessible-toilet', kitchen: 'kitchen' };
const NAMES = ['city', 'place', 'for', 'people', 'booking', 'hours', 'weeks', 'when', 'budget', 'per', 'under', 'need', 'ask'];

/** Write a search into `params`, replacing any that was there. */
export function toAddress(c, params = new URLSearchParams()) {
  for (const name of NAMES) params.delete(name);
  if (!c) return params;
  const values = {
    city: c.city, place: c.otherPlace, for: c.event, people: c.people, booking: c.hireType, hours: c.hours, weeks: c.sessions, when: c.when,
    budget: c.budgetPence && c.budgetPence / 100, per: c.budgetPence && c.budgetPer, under: c.budgetPence && c.budgetExclusive && 'yes',
    need: Object.keys(TICKS).filter(key => c[key]).map(key => TICKS[key]).join(','), ask: (c.cannotCheck ?? []).join(',')
  };
  for (const [name, value] of Object.entries(values)) if (value) params.set(name, String(value));
  return params;
}

/** Read a search back, or `null` if the address doesn't hold one. */
export function fromAddress(params) {
  if (!NAMES.some(name => params.get(name))) return null;
  const number = name => (params.get(name) ? Number(params.get(name)) : null);
  const list = name => (params.get(name) ?? '').split(',').filter(Boolean);
  const need = list('need');
  return cleanCriteria({
    city: params.get('city'), otherPlace: params.get('place'), event: params.get('for'), people: number('people'), hireType: params.get('booking'),
    hours: number('hours'), sessions: number('weeks'), when: params.get('when'), budgetPounds: number('budget'), budgetPer: params.get('per'), budgetExclusive: params.get('under') === 'yes',
    ...Object.fromEntries(Object.entries(TICKS).map(([key, word]) => [key, need.includes(word)])), cannotCheck: list('ask')
  }, `${params.get('place') ?? ''} ${params.get('ask') ?? ''}`);
}
