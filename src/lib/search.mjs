import { MAX_HOURS, MAX_SESSIONS, describeRate, estimateDetail, money, quoteOneOff, specialRate } from './pricing.mjs';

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
      when: criteria.when ?? 'any',
      event: criteria.event ?? null,
      kitchen: criteria.kitchen === true
    },
    assumed
  };
}

/** Times a visitor might mean when they have not named one exactly. */
const COULD_BE = { any: ['weekday', 'evening', 'saturday', 'saturday-evening', 'weekend', 'sunday-evening'], weekend: ['saturday', 'saturday-evening', 'sunday-evening'] };
const AT = { evening: 'on weekday evenings', saturday: 'on Saturdays', 'saturday-evening': 'on Saturday evenings', weekend: 'at weekends', 'sunday-evening': 'on Sunday evenings' };

function kitchenCost(room, booking, hours) {
  if (!booking.kitchen || !room.kitchenFee) return 0;
  const { flat, perHour } = room.kitchenFee;
  return flat ?? (perHour ? Math.round(perHour * hours) : 0);
}

export function price(room, booking) {
  if (booking.hireType === 'weekly') {
    if (room.notAt?.includes(booking.when)) return null;
    const hours = Math.max(booking.hours, room.minHours ?? 0);
    const { sessions } = booking;
    if (!(booking.hours > 0 && hours <= MAX_HOURS && Number.isInteger(sessions) && sessions >= 1 && sessions <= MAX_SESSIONS)) return null;
    // An evening or weekend rate replaces the regular one. A general package does not.
    const special = booking.when === 'any' ? null
      : specialRate({ otherRates: (room.otherRates ?? []).filter(rate => rate.when !== 'any') }, hours, booking.when);
    if (special === false) return null;
    const detail = special ? null : estimateDetail(room, 'weekly', hours, sessions);
    if (!special && !detail) return null;
    const kitchenFee = kitchenCost(room, booking, hours);
    const perSession = (special ? special.cost.total : detail.total / sessions) + kitchenFee;
    return { total: Math.round(perSession * sessions), perSession, hourly: special ? special.cost.hourly : detail.hourly, billedHours: hours, fixedFee: 0, kitchenFee, rate: special?.rate ?? null };
  }
  const quote = quoteOneOff(room, booking.hours, booking.when, booking.event);
  if (!quote) return null;
  const kitchenFee = kitchenCost(room, booking, quote.billedHours);
  return { ...quote, kitchenFee, total: quote.total + kitchenFee, perSession: quote.total + kitchenFee };
}

function overBudget(cost, criteria, booking, vat = 1) {
  const spend = vat * (criteria.budgetPer === 'hour' ? cost.total / (booking.hours * booking.sessions)
    : criteria.budgetPer === 'session' ? cost.perSession
    : cost.total);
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

  if (booking.kitchen && room.kitchenFee?.unknown) ask.push('The kitchen costs extra, so ask how much');

  const forEvent = booking.hireType === 'oneOff' ? room.eventRates?.[booking.event] : null;
  if (forEvent?.ask) ask.push(forEvent.ask);
  if (forEvent?.note) notes.push(forEvent.note);

  const oneOff = booking.hireType === 'oneOff';
  const others = (room.otherRates ?? []).filter(rate => rate.when !== 'any' && rate !== cost?.rate);
  const notCovered = (COULD_BE[booking.when] ?? []).filter(when => room.notAt?.includes(when));

  if (criteria.budgetPence) {
    if (!cost) ask.push('Ask for a price');
    else if (overBudget(cost, criteria, booking)) {
      const child = forEvent?.childPackage;
      const fits = child && booking.hours <= child.hours && !overBudget({ total: child.flat, perSession: child.flat }, criteria, booking);
      if (fits) ask.push("Only fits your budget as a children's party, so ask about that package");
      else no.push('Over budget');
    }
    else {
      // The published price fits. Say so only if nothing else could push it over.
      const dearer = (COULD_BE[booking.when] ?? []).some(when => {
        const other = price(room, { ...booking, when });
        return !other || overBudget(other, criteria, booking);
      });
      if (dearer) ask.push('Check your day: some times cost more than your budget');
      if (room.startsFrom) ask.push('Prices start here, so ask for the exact rate');
      if (room.excludesVat && overBudget(cost, criteria, booking, 1.2)) ask.push('VAT could take this over your budget');
    }
  }

  if (cost) {
    if (cost.rate) notes.push(`${describeRate(cost.rate)} used here`);
    if (cost.fixedFee) notes.push(`Includes a ${money(cost.fixedFee)} fixed fee`);
    if (cost.kitchenFee) notes.push(`Includes ${money(cost.kitchenFee)} for the kitchen`);
    if (cost.billedHours > booking.hours) notes.push(`${cost.billedHours}-hour minimum charged`);
    if (room.excludesVat) notes.push('VAT may be added');
    if (blockNote(room, booking)) notes.push(blockNote(room, booking));
    if (room.discount) notes.push(`${room.discount.who} may pay less, from ${money(room.discount.perHour)} an hour`);
  }
  if (oneOff && room.feeOnlyAt && !cost?.fixedFee && COULD_BE[booking.when]) notes.push(`A ${money(room.oneOffFee)} cleaning fee applies ${AT[room.feeOnlyAt]}`);
  if (notCovered.length) notes.push(`Ask for the price ${notCovered.includes('weekend') ? AT.weekend : notCovered.map(when => AT[when]).join(' or ')}`);

  if (booking.when === 'any' && others.length) notes.push(others.map(describeRate).join('. '));
  if (!oneOff && cost?.rate) notes.push('Ask if regular groups pay less at this time');
  if (booking.hireType === 'oneOff' && room.oneOffDeposit) notes.push(`${money(room.oneOffDeposit)} refundable deposit on top`);

  return { room, cost, no, ask, notes };
}

const byPrice = (a, b) => (a.cost?.perSession ?? Infinity) - (b.cost?.perSession ?? Infinity) || a.room.id.localeCompare(b.room.id);

/** A published discount for long blocks. We mention it but never take it off, because the hall decides who gets it. */
export function blockNote(room, booking) {
  const block = room.blockDiscount;
  return block && booking.hireType === 'weekly' && booking.sessions >= block.sessions
    ? `${block.percent}% off is published for ${block.sessions} or more sessions, not included here` : null;
}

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
