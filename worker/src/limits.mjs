/**
 * OpenRouter's free models allow 50 requests a day and 20 a minute. The day
 * limit stays under that, because failed requests count too.
 */
export const LIMITS = { siteDay: 45, siteMinute: 12, visitorDay: 10, visitorMinute: 4 };

export const DAY = 86400000;

/**
 * Can this visitor search now? Both limits look back over the last 24 hours and
 * the last 60 seconds, so there is no moment when everything resets at once.
 */
export function decide(uses, visitor, now, limits = LIMITS) {
  uses = uses.filter(use => use.at > now - DAY);
  const lastMinute = uses.filter(use => use.at > now - 60000);
  const codes = [visitor].flat();
  const theirs = use => codes.includes(use.visitor);
  return uses.length < limits.siteDay
    && lastMinute.length < limits.siteMinute
    && uses.filter(theirs).length < limits.visitorDay
    && lastMinute.filter(theirs).length < limits.visitorMinute;
}
