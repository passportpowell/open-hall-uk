const poundsWhole = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
const poundsExact = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 2 });

export const MAX_HOURS = 12;
export const MAX_SESSIONS = 52;

/** Days and times a visitor can ask for. `any` means they did not say. */
export const TIMES = ['any', 'weekday', 'evening', 'saturday', 'saturday-evening', 'weekend'];

const TIME_WORDS = {
  any: 'Set price',
  evening: 'Evenings',
  saturday: 'Saturdays',
  'saturday-evening': 'Saturday evening',
  weekend: 'Weekends'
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
  weekend: ['any', 'weekend']
};

function costOf(rate, hours) {
  if (rate.perHour != null) return { hourly: rate.perHour, total: Math.round(rate.perHour * hours) };
  // A set price covers up to its stated length. We never stretch it to a longer booking.
  if (rate.hours && hours > rate.hours) return null;
  return { hourly: null, total: rate.flat };
}

/**
 * Price a one-off booking for a given time, using the hall's evening or weekend
 * rate where it publishes one. Returns null when no published rate applies.
 */
export function quoteOneOff(room, hours, when = 'any') {
  if (!(hours > 0 && hours <= MAX_HOURS)) return null;
  const billed = Math.max(hours, room.minHours ?? 0);
  const covers = COVERS[when] ?? COVERS.any;
  const special = (room.otherRates ?? [])
    .filter(rate => covers.includes(rate.when))
    .sort((a, b) => covers.indexOf(a.when) - covers.indexOf(b.when));
  const specific = special.filter(rate => rate.when !== 'any');
  const pool = specific.length ? specific : special;

  if (pool.length) {
    // Named times beat general ones. Within a tier, take the shortest package that fits.
    const order = when === 'saturday-evening' ? ['saturday-evening', 'saturday', 'weekend', 'evening', 'any'] : covers;
    const tier = order.find(name => pool.some(rate => rate.when === name));
    const fits = pool
      .filter(rate => rate.when === tier)
      .map(rate => ({ rate, cost: costOf(rate, billed) }))
      .filter(option => option.cost)
      .sort((a, b) => a.cost.total - b.cost.total);
    if (!fits.length) return null;
    const { rate, cost } = fits[0];
    const fixedFee = room.oneOffFee ?? 0;
    return { ...cost, billedHours: billed, fixedFee, total: cost.total + fixedFee, rate };
  }

  const base = estimateDetail(room, 'oneOff', billed);
  return base && { hourly: base.hourly, billedHours: billed, fixedFee: base.fixedFee, total: base.total, rate: null };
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
