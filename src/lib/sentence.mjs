import { money } from './pricing.mjs';

const CITY = { london: 'London', bristol: 'Bristol', manchester: 'Manchester', birmingham: 'Birmingham', edinburgh: 'Edinburgh', leeds: 'Leeds', glasgow: 'Glasgow', newcastle: 'Newcastle', sheffield: 'Sheffield', cardiff: 'Cardiff' };
const WHEN = { weekday: 'on a weekday', evening: 'in the evening', saturday: 'on a Saturday', 'saturday-evening': 'on a Saturday evening', 'sunday-evening': 'on a Sunday evening', weekend: 'at the weekend' };
const EVENT = { party: 'Party', wedding: 'Wedding', class: 'Class', meeting: 'Meeting', performance: 'Performance', sport: 'Sport' };

/** Write a booking the way someone would type it. `readQuery` reads it back to the same thing. */
export function toSentence(c) {
  const start = [EVENT[c.event] ?? 'Room', c.people && `for ${c.people}`, c.city ? `in ${CITY[c.city]}` : c.otherPlace && `in ${c.otherPlace}`, c.when && WHEN[c.when]].filter(Boolean).join(' ');
  return [
    start,
    c.hireType === 'weekly' ? 'every week' : c.hireType === 'oneOff' && (!c.event || c.event === 'class') && 'one-off',
    c.hours && `${c.hours} ${c.hours === 1 ? 'hour' : 'hours'}`,
    c.hireType === 'weekly' && c.sessions && `${c.sessions} weeks`,
    c.stepFree && 'step-free',
    c.accessibleToilet && 'accessible toilet',
    c.kitchen && 'kitchen',
    ...(c.cannotCheck ?? []),
    c.budgetPence && `${c.budgetExclusive ? 'under' : 'up to'} ${money(c.budgetPence)}${{ hour: ' an hour', session: ' a session' }[c.budgetPer] ?? ''}`
  ].filter(Boolean).join(', ');
}
