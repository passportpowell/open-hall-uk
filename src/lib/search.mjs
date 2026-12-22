import { describeRate, estimateDetail, money, quoteOneOff } from './pricing.mjs';

/** Used only when the visitor did not say. The page always shows these as assumptions. */
export const DEFAULTS = { oneOff: { hours: 4, sessions: 1 }, weekly: { hours: 2, sessions: 12 } };

export function withDefaults(criteria) {
  const hireType = criteria.hireType ?? 'oneOff';
  const assumed = [];
  if (criteria.hireType === null) assumed.push('hireType');
  if (criteria.hours === null) assumed.push('hours');
  if (hireType === 'weekly' && criteria.sessions === null) assumed.push('sessions');
  return {
    booking: {
      hireType,
      hours: criteria.hours ?? DEFAULTS[hireType].hours,
      sessions: hireType === 'weekly' ? criteria.sessions ?? DEFAULTS.weekly.sessions : 1,
      when: criteria.when ?? 'any'
    },
    assumed
  };
}

export function price(room, booking) {
  if (booking.hireType === 'weekly') {
    const hours = Math.max(booking.hours, room.minHours ?? 0);
    const detail = estimateDetail(room, 'weekly', hours, booking.sessions);
    return detail && { total: detail.total, perSession: detail.total / booking.sessions, hourly: detail.hourly, billedHours: hours, fixedFee: 0, rate: null };
  }
  const quote = quoteOneOff(room, booking.hours, booking.when);
  return quote && { ...quote, perSession: quote.total };
}

function overBudget(cost, criteria, booking) {
  const spend = criteria.budgetPer === 'hour' ? cost.total / (booking.hours * booking.sessions)
    : criteria.budgetPer === 'session' ? cost.perSession
    : cost.total;
  return criteria.budgetExclusive ? spend >= criteria.budgetPence : spend > criteria.budgetPence;
}

/**
 * Judge one room. `no` lists published facts that rule it out, `ask` lists what
 * the hall has not published but this visitor needs, `notes` are worth knowing.
 */
export function assess(room, criteria) {
  const { booking } = withDefaults(criteria);
  const cost = price(room, booking);
  const no = [], ask = [], notes = [];

  if (criteria.city && room.city !== criteria.city) no.push('Different city');

  if (criteria.people) {
    if (room.seats === null) ask.push(`Ask if it holds ${criteria.people}`);
    else if (room.seats < criteria.people) no.push(`Seats ${room.seats}`);
  }
  for (const [wanted, value, unknown, ruledOut] of [
    [criteria.stepFree, room.roomAccess, 'Ask about step-free access to the room', 'No step-free access'],
    [criteria.accessibleToilet, room.accessibleToilet, 'Ask about an accessible toilet', 'No accessible toilet'],
    [criteria.kitchen, room.kitchen, 'Ask if you can use a kitchen', 'No kitchen']
  ]) {
    if (!wanted) continue;
    if (value === 'no') no.push(ruledOut);
    else if (value !== 'yes') ask.push(unknown);
  }
  if (criteria.stepFree && !criteria.accessibleToilet && room.accessibleToilet === 'no') notes.push('Toilets are not wheelchair accessible');
  if (criteria.event === 'party' && room.privateParties === 'unlikely') ask.push('Mostly takes regular groups, so ask about parties');

  if (criteria.budgetPence) {
    if (!cost) ask.push('Ask for a price');
    else if (overBudget(cost, criteria, booking)) no.push('Over budget');
  }

  if (cost) {
    if (cost.rate) notes.push(`${describeRate(cost.rate)} used here`);
    if (cost.fixedFee) notes.push(`Includes a ${money(cost.fixedFee)} fixed fee`);
    if (cost.billedHours > booking.hours) notes.push(`${cost.billedHours}-hour minimum charged`);
    if (room.excludesVat) notes.push('VAT may be added');
  }

  const others = (room.otherRates ?? []).filter(rate => rate.when !== 'any' && rate !== cost?.rate);
  if (booking.when === 'any' && others.length) {
    notes.push(others.map(describeRate).join('. '));
    if (criteria.budgetPence && cost && booking.hireType === 'oneOff' && !no.length) {
      const dearer = others.find(rate => {
        const other = quoteOneOff(room, booking.hours, rate.when);
        return !other || overBudget({ ...other, perSession: other.total }, criteria, booking);
      });
      if (dearer) ask.push('Check your day: some times cost more than your budget');
    }
  } else if (booking.hireType === 'weekly' && ['evening', 'weekend', 'saturday', 'saturday-evening'].includes(booking.when) && others.length) {
    ask.push(`Ask which rate applies: ${others.map(describeRate).join(', ')}`);
  }
  if (booking.hireType === 'oneOff' && room.oneOffDeposit) notes.push(`${money(room.oneOffDeposit)} refundable deposit on top`);

  return { room, cost, no, ask, notes };
}

const byPrice = (a, b) => (a.cost?.perSession ?? Infinity) - (b.cost?.perSession ?? Infinity) || a.room.id.localeCompare(b.room.id);

/** Sort rooms into ones that fit and ones that might, once something is confirmed. */
export function findHalls(rooms, criteria) {
  const { booking, assumed } = withDefaults(criteria);
  const possible = rooms.map(room => assess(room, criteria)).filter(result => result.no.length === 0);
  const listed = possible.filter(result => result.room.listing !== 'service');
  return {
    booking,
    assumed,
    fits: listed.filter(result => result.ask.length === 0).sort(byPrice),
    ask: listed.filter(result => result.ask.length > 0).sort((a, b) => a.ask.length - b.ask.length || byPrice(a, b)),
    services: possible.filter(result => result.room.listing === 'service')
  };
}
