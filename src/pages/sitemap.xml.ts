import { cities, rooms, checkedOn } from '../lib/directory.mjs';
import { absoluteUrl } from '../lib/seo.mjs';

export function GET({ site }) {
  const origin = site ? site.toString() : 'https://passportpowell.github.io';
  const base = import.meta.env.BASE_URL;

  const paths = [
    { path: '/', priority: '1.0', freq: 'weekly' },
    { path: '/uk-hall-hire-prices/', priority: '0.9', freq: 'weekly' },
    { path: '/accessible-halls/', priority: '0.9', freq: 'weekly' },
    { path: '/halls-with-verified-kitchens/', priority: '0.9', freq: 'weekly' },
    { path: '/methodology/', priority: '0.6', freq: 'monthly' },
    { path: '/list-your-hall/', priority: '0.7', freq: 'monthly' },
    ...cities.map(c => ({ path: `/${c.slug}/`, priority: '0.9', freq: 'weekly' })),
    ...rooms.map(r => ({ path: `/venues/${r.id}/`, priority: '0.8', freq: 'monthly' }))
  ];

  const urls = paths
    .map(
      item =>
        `  <url>\n` +
        `    <loc>${absoluteUrl(item.path, origin, base)}</loc>\n` +
        `    <lastmod>${checkedOn}</lastmod>\n` +
        `    <changefreq>${item.freq}</changefreq>\n` +
        `    <priority>${item.priority}</priority>\n` +
        `  </url>`
    )
    .join('\n');

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${urls}\n` +
    `</urlset>\n`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' }
  });
}
