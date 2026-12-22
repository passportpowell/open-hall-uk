const poundsWhole = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
const poundsExact = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 2 });

export const MAX_HOURS = 12;
export const MAX_SESSIONS = 52;

/** Days and times a visitor can ask for. `any` means they did not say. */
export const TIMES = ['any', 'weekday', 'evening', 'saturday', 'saturday-evening', 'weekend', 'sunday-evening'];

const TIME_WORDS = {
  any: 'Set price',
  evening: 'Evenings',
  saturday: 'Saturdays',
  'saturday-evening': 'Saturday evening',
  weekend: 'Weekends',
  'sunday-evening': 'Sunday evening'
};

export function money(pence) {
  return pence % 100 === 0 ? poundsWhole.format(pence / 100) : poundsExact.format(pence / 100);
}

/** The published standard rate only. Returns null when there is no rate or the inputs are out of range. */
export function estimateDetail(room, scenario, hours, sessions = 1) {
  if (!room || !['weekly', 'oneOff'].includes(scenario)) return null;
  const hourly = room[scenario];
  if (hourly == null || !(hours > 0 && hours <= MAX_HOURS)) return null;

  const count = scenario === 'weekly' ? sessions : 1;
  if (!Number.isInteger(count) || count < 1 || count > MAX_SESSIONS) return null;

  const roomHire = Math.round(hourly * hours * count);
  const fixedFee = scenario === 'oneOff' ? room.oneOffFee ?? 0 : 0;
  const deposit = scenario === 'oneOff' ? room.oneOffDeposit ?? 0 : 0;
  return { hourly, hours, sessions: count, roomHire, fixedFee, deposit, total: roomHire + fixedFee };
}

export function estimate(room, scenario, hours, sessions) {
  return estimateDetail(room, scenario, hours, sessions)?.total ?? null;
}

/** "Saturday evening £170", "Weekends £77 an hour", "Weekends £70 for 3 hours" */
export function describeRate(rate) {
  const price = rate.flat != null
    ? money(rate.flat) + (rate.hours ? ` for ${rate.hours} hours` : '')
    : `${money(rate.perHour)} an hour`;
  return `${TIME_WORDS[rate.when]} ${price}`;
}

const COVERS = {
  any: ['any'],
  weekday: ['any'],
  evening: ['any', 'evening'],
  saturday: ['any', 'saturday', 'weekend'],
  'saturday-evening': ['any', 'saturday-evening', 'saturday', 'weekend', 'evening'],
  weekend: ['any', 'weekend'],
  'sunday-evening': ['any', 'weekend', 'evening']
};

function costOf(rate, hours) {
  if (rate.perHour != null) return { hourly: rate.perHour, total: Math.round(rate.perHour * hours) };
  // A set price covers up to its stated length. We never stretch it to a longer booking.
  if (rate.hours && hours > rate.hours) return null;
  return { hourly: null, total: rate.flat };
}

const TIERS = {
  ...COVERS,
  'saturday-evening': ['saturday-evening', 'saturday', 'weekend', 'evening', 'any']
};

/** The hall's own rate for this time, `null` if it has none, or `false` if its rates do not stretch to this booking. */
export function specialRate(room, hours, when) {
  const covers = COVERS[when] ?? COVERS.any;
  const rates = (room.otherRates ?? []).filter(rate => covers.includes(rate.when));
  if (!rates.length) return null;
  // Named times beat general ones. Within a tier, take the cheapest package that is long enough.
  const tier = (TIERS[when] ?? TIERS.any).filter(name => name !== 'any').concat('any').find(name => rates.some(rate => rate.when === name));
  const options = rates
    .filter(rate => rate.when === tier)
    .map(rate => ({ rate, cost: costOf(rate, hours) }))
    .filter(option => option.cost)
    .sort((x, y) => x.cost.total - y.cost.total);
  return options[0] ?? false;
}

/**
 * Price a one-off booking for a given time and event, using only what the hall
 * publishes. Returns null when no published rate covers it.
 */
export function quoteOneOff(room, hours, when = 'any', event = null) {
  if (!(hours > 0 && hours <= MAX_HOURS)) return null;
  if (room.notAt?.includes(when)) return null;
  const billed = Math.max(hours, room.minHours ?? 0);
  const forEvent = room.eventRates?.[event];

  let cost, rate = null;
  if (forEvent?.perHour) cost = { hourly: forEvent.perHour, total: Math.round(forEvent.perHour * billed) };
  else {
    const special = specialRate(room, billed, when);
    if (special === false) return null;
    if (special) ({ rate, cost } = special);
    else {
      const base = estimateDetail(room, 'oneOff', billed);
      if (!base) return null;
      cost = { hourly: base.hourly, total: base.roomHire };
    }
  }

  const raised = forEvent?.minTotal > cost.total;
  if (raised) cost = { hourly: null, total: forEvent.minTotal };
  const feeApplies = !room.feeOnlyAt || (COVERS[when] ?? COVERS.any).includes(room.feeOnlyAt);
  const fixedFee = feeApplies ? room.oneOffFee ?? 0 : 0;
  return { ...cost, billedHours: billed, fixedFee, total: cost.total + fixedFee, rate };
}

export function medianPence(values) {
  const nums = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 1 ? nums[mid] : Math.round((nums[mid - 1] + nums[mid]) / 2);
}

export function formatFsaRating(fsa) {
  if (!fsa?.ratingValue) return null;
  const value = String(fsa.ratingValue);
  if (/^[0-5]$/.test(value)) return `Food hygiene ${value} out of 5`;
  if (value.toLowerCase().includes('awaiting')) return 'Food hygiene inspection due';
  return `Food hygiene: ${value}`;
}
