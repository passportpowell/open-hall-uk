import { absoluteUrl } from '../lib/seo.mjs';

export function GET({ site }) {
  const origin = site ? site.toString() : 'https://passportpowell.github.io';
  const base = import.meta.env.BASE_URL;
  const sitemapUrl = absoluteUrl('/sitemap.xml', origin, base);

  const body = `User-agent: *\nAllow: /\n\nSitemap: ${sitemapUrl}\n`;
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
