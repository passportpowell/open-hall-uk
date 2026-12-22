import { cleanCriteria } from './criteria.mjs';

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
const NUM = `(\\d+(?:\\.\\d+)?|${Object.keys(WORDS).join('|')})`;
const CITIES = [
  [/\blondon\b/, 'london'], [/\bbristol\b/, 'bristol'], [/\bmanchester\b/, 'manchester'], [/\b(birmingham|brum)\b/, 'birmingham'],
  [/\bedinburgh\b/, 'edinburgh'], [/\bleeds\b/, 'leeds'], [/\bglasgow\b/, 'glasgow'], [/\bnewcastle\b(?!.under)/, 'newcastle'],
  [/\bsheffield\b/, 'sheffield'], [/\b(cardiff|caerdydd)\b/, 'cardiff']
];
const EVENT_WORDS = [
  [/\bwedding|reception\b/, 'wedding'], [/\b(party|parties|birthday|christening|baby shower|anniversary)\b/, 'party'],
  [/\b(yoga|pilates|class|classes|lesson|lessons|workshop|playgroup|toddler|choir|rehearsal|dance)\b/, 'class'],
  [/\b(badminton|football|martial arts|karate|judo|sport|sports)\b/, 'sport'],
  [/\b(gig|concert|play|show|performance|screening)\b/, 'performance'],
  [/\b(meeting|agm|conference|training|committee|talk)\b/, 'meeting']
];
const CANNOT_CHECK = /\b(parking|car park|stage|projector|wi-?fi|bar|alcohol|bouncy castle|garden|piano|sound system|heating|dogs?|vegan|catering|chairs|tables|hearing loop)\b/g;

const number = text => (text === undefined ? null : WORDS[text] ?? Number(text));
// "no kitchen" and "don't need a kitchen", but not "no kitchen but step-free access".
export const not = (text, word) => new RegExp(`\\b(no|not|without|don'?t|isn'?t)\\b(?:(?!\\bbut\\b)[^,.;]){0,25}${word}`).test(text);

/** "2pm to 5pm", "10am to noon" and "6pm to 8:30pm", as hours */
function timeRange(text) {
  const time = '(noon|midday|midnight|\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm)?';
  const found = text.replace(/£\s*\d+/g, '').match(new RegExp(`\\b${time}\\s*(?:to|until|till|-|–)\\s*${time}(?![\\w])`));
  if (!found || !/am|pm|noon|midday|midnight/.test(found[0])) return null;
  const clock = (hour, minutes, half, other) => {
    if (hour === 'noon' || hour === 'midday') return 12;
    if (hour === 'midnight') return 24;
    return (Number(hour) % 12) + Number(minutes ?? 0) / 60 + ((half ?? other) === 'pm' ? 12 : 0);
  };
  const [, h1, m1, half1, h2, m2, half2] = found;
  const length = clock(h2, m2, half2, half1) - clock(h1, m1, half1, half2);
  return length > 0 ? length : null;
}

/**
 * Reads common wording with fixed rules. This is the backup for when the AI is
 * busy or its daily allowance has run out, and the baseline it is scored against.
 */
export function readQuery(query) {
  const text = query.toLowerCase().replace(/,(?=\d{3}\b)/g, '').replace(/[’‘]/g, "'");
  const pick = pattern => text.match(new RegExp(pattern));

  // Ignore a city they have ruled out, as in "forget London" or "not Leeds".
  const places = text.replace(/\b(forget|not|instead of|rather than)\s+(in\s+)?\w+/g, '');
  const city = CITIES
    .map(([pattern, slug]) => ({ slug, at: places.search(pattern) }))
    .filter(found => found.at >= 0)
    .sort((a, b) => a.at - b.at)[0]?.slug ?? null;
  const place = city ? null : query.match(/\b(?:in|near|around)\s+([A-Z][\p{L}'-]+(?:\s[A-Z][\p{L}'-]+)?)/u)?.[1] ?? null;

  const people = pick(`${NUM}\\s*(?:people|guests|kids|children|adults|attendees|seats|of us|persons|members|students|pax)\\b`)
    ?? pick(`(?:for|about|around|up to|seats|seating)\\s+(?:about |around |up to )?(?:\\d+\\s*(?:to|-)\\s*)?${NUM}\\b(?!\\s*(?:-|\\s)?(?:hours?|hrs?|weeks?|sessions?|pounds|quid|months?|pm|am|%|(?:st|nd|rd|th)\\b))`);

  const money = text.match(/(under|below|less than|up to|max(?:imum)?(?: of)?|within|no more than|budget(?: of| is|:)?|around|about)?\s*£\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:pounds|quid)/);
  const afterMoney = money ? text.slice(money.index + money[0].length, money.index + money[0].length + 22) : '';
  const budgetPer = /^\s*(an|per|\/|a)\s*(hour|hr)/.test(afterMoney) ? 'hour'
    : /^\s*(a|per|\/|each)\s*(session|week|class|time)/.test(afterMoney) ? 'session' : 'total';

  const hours = pick(`${NUM}(?:\\s|-)*(?:and a half\\s*)?(?:hours?|hrs?)\\b`);
  const sessions = pick(`${NUM}(?:\\s|-)*(?:weeks|sessions|classes)\\b`);
  const weekly = /\b(weekly|every week|each week|regular|term|every (mon|tues|wednes|thurs|fri|satur|sun)day|(mon|tues|wednes|thurs|fri|satur|sun)days|recurring)\b/.test(text) || Boolean(sessions);

  const saturday = /\bsat(urday)?s?\b/.test(text);
  const evening = /\b(evenings?|nights?|tonight)\b|\b([6-9]|1[01])(?:[:.]\d{2})?\s*pm\b|\b(1[89]|2[0-3])[:.][0-5]\d\b/.test(text);
  const when = saturday && evening ? 'saturday-evening'
    : saturday ? 'saturday'
    : /\bsun(day)?s?\b/.test(text) && evening ? 'sunday-evening'
    : /\b(weekend|sunday)s?\b/.test(text) ? 'weekend'
    : evening ? 'evening'
    : /\b(weekday|daytime|(mon|tues|wednes|thurs|fri)day)s?\b/.test(text) ? 'weekday' : null;

  const halfHour = hours && /and a half/.test(hours[0]) ? 0.5 : 0;
  const event = EVENT_WORDS.find(([pattern]) => pattern.test(text))?.[1] ?? null;

  return cleanCriteria({
    city,
    otherPlace: place,
    people: people ? number(people[1]) : null,
    hireType: weekly ? 'weekly' : event || /\bone[- ]off\b/.test(text) ? (event === 'class' && !/\bone[- ]off\b/.test(text) ? null : 'oneOff') : null,
    hours: hours ? number(hours[1]) + halfHour : timeRange(text),
    sessions: sessions ? number(sessions[1]) : null,
    budgetPounds: money ? Number(money[2] ?? money[3]) : null,
    budgetPer,
    budgetExclusive: /^(under|below|less than)/.test(money?.[1] ?? ''),
    stepFree: /\b(step[- ]?free|wheelchairs?|level access|accessible|no steps|no stairs|disabled access|ramp|mobility)\b/.test(text) && !not(text, '(step|wheelchair|accessible)'),
    accessibleToilet: /\b(accessible|disabled|wheelchair)[- ](friendly )?(toilet|loo|wc|bathroom)s?\b/.test(text) && !not(text, '(toilet|loo)'),
    kitchen: /\b(kitchen|cook|cooking|oven)\b/.test(text) && !not(text, '(kitchen|cook|oven)'),
    when,
    event,
    cannotCheck: [...new Set(text.match(CANNOT_CHECK) ?? [])].filter(wish => !not(text, wish))
  }, query);
}
