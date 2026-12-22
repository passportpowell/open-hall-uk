import { not } from './read-query.mjs';

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };

/** Every number the visitor typed, in figures or words. "Twenty-five" gives 20, 5 and 25. */
export function numbersIn(query) {
  const found = new Set();
  let run = null;
  for (const word of query.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?|[a-z]+/g) ?? []) {
    if (/^\d/.test(word)) { found.add(Number(word)); run = null; continue; }
    if (word === 'and' && run) continue;
    const value = WORDS[word];
    if (value === undefined) { run = null; continue; }
    found.add(value);
    run = value === 100 && run ? run * 100 : run && value < run ? run + value : value;
    found.add(run);
  }
  return found;
}

/** How many letters must change to turn one word into the other. A swapped pair counts as one. */
function slips(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

/** Did they type this city, allowing for a small spelling mistake? */
const typedCity = (query, city) => (query.toLowerCase().match(/\p{L}+/gu) ?? []).some(word => slips(word, city) <= (city.length > 6 ? 2 : 1));

/** Things the filters already cover, so they are not something we "can't check". */
const COVERED = /step|wheelchair|access|toilet|kitchen/;

/** The same request without its times, lengths and prices, so "80 guests for 2 hours" cannot mean 2 guests. */
const UNITS = new RegExp(`£\\s*[\\d,.]+|\\d{1,2}[:.]\\d{2}|(\\d+(?:\\.\\d+)?|${Object.keys(WORDS).join('|')})[\\s-]*(?:and a half\\s*)?(?:hours?|hrs?|minutes?|mins?|weeks?|months?|sessions?|classes|pounds|quid|am|pm)\\b`, 'gi');

/**
 * Put the two readings together. The AI copes with odd wording and changes of
 * mind. The fixed rules never invent anything. So the AI leads, but it cannot
 * add a number the visitor did not type or replace a place they named, and
 * anything either one noticed as a must-have is kept.
 */
export function combine(rules, ai, query) {
  const typed = numbersIn(query);
  const people = ai.people > 1 && numbersIn(query.replace(UNITS, ' ')).has(ai.people) ? ai.people : rules.people;
  const budgetPence = rules.budgetPence ?? (typed.has(ai.budgetPence / 100) ? ai.budgetPence : null);

  const city = ai.city && ((!rules.city && !rules.otherPlace) || typedCity(query, ai.city)) ? ai.city : rules.city;

  const hours = rules.hours ?? ai.hours;
  const sessions = rules.sessions ?? (typed.has(ai.sessions) ? ai.sessions : null);
  const known = { people, hours, sessions, budget: budgetPence };

  return {
    ...rules,
    city,
    otherPlace: city ? null : rules.otherPlace ?? ai.otherPlace,
    people,
    hireType: ai.hireType ?? rules.hireType,
    hours,
    sessions,
    budgetPence,
    budgetPer: budgetPence ? ai.budgetPer ?? rules.budgetPer ?? 'total' : null,
    budgetExclusive: rules.budgetPence ? rules.budgetExclusive : budgetPence !== null && ai.budgetExclusive,
    stepFree: rules.stepFree || ai.stepFree,
    accessibleToilet: rules.accessibleToilet || ai.accessibleToilet,
    kitchen: rules.kitchen || ai.kitchen,
    // Evenings change the price. If the rules found a day, the AI cannot add or remove "evening".
    when: rules.when && ai.when && rules.when.endsWith('evening') !== ai.when.endsWith('evening') ? rules.when : ai.when ?? rules.when,
    event: ai.event && ai.event !== 'other' ? ai.event : rules.event,
    cannotCheck: [...new Set([...rules.cannotCheck, ...ai.cannotCheck.map(item => item.toLowerCase()).filter(item => !COVERED.test(item) && !not(query.toLowerCase().replace(/[’‘]/g, "'"), item))])].slice(0, 4),
    outOfRange: [...new Set([...rules.outOfRange, ...ai.outOfRange])].filter(name => known[name] === null)
  };
}
