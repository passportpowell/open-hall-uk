const poundsWhole = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0
});

const poundsExact = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

export const VALID_HOURS = [1, 2, 3, 4];
export const VALID_SESSIONS = [1, 4, 8, 12];

export function money(pence) {
  return pence % 100 === 0 ? poundsWhole.format(pence / 100) : poundsExact.format(pence / 100);
}

/**
 * Returns total estimated hire cost in integer pence (including any compulsory
 * one-off flat fee published by the operator), or null if the selected tariff
 * is unavailable or inputs are out of range.
 */
export function estimate(room, scenario, hours, sessions) {
  const detail = estimateDetail(room, scenario, hours, sessions);
  return detail ? detail.total : null;
}

export function estimateDetail(room, scenario, hours, sessions) {
  if (!room || !['weekly', 'oneOff'].includes(scenario)) return null;

  const hourly = room[scenario];
  if (hourly == null || !VALID_HOURS.includes(hours)) return null;

  const count = scenario === 'weekly' ? sessions : 1;
  if (!VALID_SESSIONS.includes(count)) return null;

  const roomHire = hourly * hours * count;
  const fixedFee = scenario === 'oneOff' && room.oneOffFee ? room.oneOffFee : 0;
  const deposit = scenario === 'oneOff' && room.oneOffDeposit ? room.oneOffDeposit : 0;

  return {
    hourly,
    hours,
    sessions: count,
    roomHire,
    fixedFee,
    deposit,
    total: roomHire + fixedFee
  };
}

export function medianPence(values) {
  const nums = values.filter(v => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 1 ? nums[mid] : Math.round((nums[mid - 1] + nums[mid]) / 2);
}

export function formatFsaRating(fsa) {
  if (!fsa || !fsa.ratingValue) return null;
  const val = String(fsa.ratingValue);
  if (/^[0-5]$/.test(val)) {
    return {
      short: `FSA ${val}/5`,
      full: `Food Hygiene Rating ${val} out of 5`,
      tone: Number(val) >= 4 ? 'good' : 'warn'
    };
  }
  if (val === 'Pass' || val === 'Pass and Eat Safe') {
    return {
      short: `FHIS ${val}`,
      full: `Food Hygiene Information Scheme: ${val}`,
      tone: 'good'
    };
  }
  if (val.toLowerCase().includes('awaiting')) {
    return {
      short: 'FSA Awaiting',
      full: 'Registered food business awaiting inspection',
      tone: 'neutral'
    };
  }
  return {
    short: `FSA ${val}`,
    full: `Food Standards Agency status: ${val}`,
    tone: 'neutral'
  };
}
