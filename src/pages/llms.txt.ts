import { cities, checkedOn, p06Meta, getCityStats } from '../lib/directory.mjs';
import { money } from '../lib/pricing.mjs';
import { absoluteUrl } from '../lib/seo.mjs';

export function GET({ site }) {
  const origin = site ? site.toString() : 'https://passportpowell.github.io';
  const base = import.meta.env.BASE_URL;
  const uk = getCityStats(null);

  const link = (path: string) => absoluteUrl(path, origin, base);
  const cityLines = cities.map(c => {
    const s = getCityStats(c.slug);
    return `- [${c.name}](${link(`/${c.slug}/`)}): ${s.roomCount} rooms, from ${money(s.minHourly)} an hour`;
  });

  const body = [
    '# Open Hall UK',
    '',
    `> Community halls to hire in ${cities.length} UK cities: ${uk.roomCount} rooms with published prices, size, access and food hygiene ratings.`,
    '',
    `Prices were checked against each hall's website on ${checkedOn}. "Not confirmed" means the hall has not published the detail. Totals are estimates.`,
    '',
    '## Main pages',
    `- [Find a hall](${link('/')}): search every room`,
    `- [Prices by city](${link('/uk-hall-hire-prices/')}): the middle one-off price is ${money(uk.medianOneOff)} an hour`,
    `- [Step-free halls](${link('/accessible-halls/')}): ${uk.documentedAccessCount} rooms where the hall says there is step-free access and an accessible toilet`,
    `- [Food hygiene ratings](${link('/halls-with-verified-kitchens/')}): official ratings for halls on the register`,
    `- [How this works](${link('/methodology/')}): sources and limits`,
    `- [Add your hall](${link('/list-your-hall/')})`,
    '',
    '## Cities',
    ...cityLines,
    '',
    '## Source',
    `- ${p06Meta.attribution}`,
    ''
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
