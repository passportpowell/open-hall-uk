/**
 * OpenRouter's free models allow 50 requests a day and 20 a minute. The day
 * limit stays under that, because failed requests count too.
 */
export const LIMITS = { siteDay: 45, siteMinute: 12, visitorDay: 10, visitorMinute: 4 };

/** Can this visitor search now? `uses` holds today's searches (UTC day, the same as OpenRouter). */
export function decide(uses, visitor, now, limits = LIMITS) {
  const lastMinute = uses.filter(use => use.at > now - 60000);
  const theirs = use => use.visitor === visitor;
  return uses.length < limits.siteDay
    && lastMinute.length < limits.siteMinute
    && uses.filter(theirs).length < limits.visitorDay
    && lastMinute.filter(theirs).length < limits.visitorMinute;
}
