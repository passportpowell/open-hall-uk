import { cities, rooms, checkedOn, p06Meta, getCityStats } from '../lib/directory.mjs';
import { money } from '../lib/pricing.mjs';
import { absoluteUrl } from '../lib/seo.mjs';

export function GET({ site }) {
  const origin = site ? site.toString() : 'https://passportpowell.github.io';
  const base = import.meta.env.BASE_URL;
  const uk = getCityStats(null);

  const cityLines = cities.map(c => {
    const s = getCityStats(c.slug);
    const med = s.medianWeekly ? `median ${money(s.medianWeekly)}/hr` : `from ${money(s.minHourly)}/hr`;
    return `- [${c.name} community halls (${c.region})](${absoluteUrl(`/${c.slug}/`, origin, base)}): ${s.roomCount} rooms across ${s.venueCount} operators, from ${money(s.minHourly)}/hr (${med}), ${s.documentedAccessCount} with documented room & toilet access, ${s.fsaMatchedCount} with verified FSA kitchen records.`;
  });

  const body = [
    '# Open Hall UK',
    '',
    `> Independent UK community hall comparison directory (${uk.roomCount} verified rooms across ${uk.venueCount} direct operators in ${cities.length} UK cities across England, Scotland and Wales). Every room links directly to the operator's published tariff, separates compulsory fees from refundable deposits, checks room-level step-free access and accessible toilets, and joins official Food Standards Agency (FHRS/FHIS) kitchen hygiene ratings via P06.`,
    '',
    `Last verified: ${checkedOn} | P06 FSA sync: ${p06Meta.syncedAtUtc} (${p06Meta.matchedCount} matched kitchen establishments)`,
    '',
    '## National Guides & Filtered Hubs',
    `- [Home — Compare all ${uk.roomCount} UK rooms](${absoluteUrl('/', origin, base)}): Interactive weekly-block & one-off booking cost calculator.`,
    `- [UK Community Hall Hire Prices (2026 Benchmark)](${absoluteUrl('/uk-hall-hire-prices/', origin, base)}): 10-city comparison of lowest hourly rates, median weekly rates (${money(uk.medianWeekly)}/hr UK median), 12-week block totals, and cheapest verified halls.`,
    `- [Step-Free & Accessible UK Community Halls](${absoluteUrl('/accessible-halls/', origin, base)}): ${uk.documentedAccessCount} rooms with both step-free room access and wheelchair-accessible toilets documented.`,
    `- [UK Community Halls with Official FSA-Rated Kitchens](${absoluteUrl('/halls-with-verified-kitchens/', origin, base)}): ${uk.fsaMatchedCount} rooms across ${p06Meta.matchedCount} venues joined live to Food Standards Agency FHRS (England/Wales) and FHIS (Scotland) records.`,
    `- [Methodology & FSA Data Sources](${absoluteUrl('/methodology/', origin, base)}): Integer-pence pricing math, accessibility rules, and OGL v3.0 attribution.`,
    `- [List or Update a Hall (Free)](${absoluteUrl('/list-your-hall/', origin, base)}): Free basic operator listing intake and correction form.`,
    '',
    '## UK City Directories',
    ...cityLines,
    '',
    '## Attribution & Reuse',
    `- ${p06Meta.attribution}`,
    `- XML Sitemap: ${absoluteUrl('/sitemap.xml', origin, base)}`,
    ''
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
