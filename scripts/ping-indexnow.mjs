#!/usr/bin/env node
/**
 * Submit all live Open Hall UK sitemap URLs to IndexNow (Bing, DuckDuckGo,
 * Yandex, Seznam, Naver, Copilot). Free, open protocol, zero credentials.
 */
const SITE_HOST = 'passportpowell.github.io';
const BASE_URL = 'https://passportpowell.github.io/open-hall-uk';
const INDEXNOW_KEY = 'e4b9c2a7d1f84e6b9a3c5d7e8f1a2b4c';
const KEY_LOCATION = `${BASE_URL}/${INDEXNOW_KEY}.txt`;
const SITEMAP_URL = `${BASE_URL}/sitemap.xml`;

async function main() {
  const keyRes = await fetch(KEY_LOCATION);
  if (!keyRes.ok) {
    throw new Error(`Key file not live at ${KEY_LOCATION} (HTTP ${keyRes.status})`);
  }
  const keyText = (await keyRes.text()).trim();
  if (keyText !== INDEXNOW_KEY) {
    throw new Error(`Key mismatch at ${KEY_LOCATION}`);
  }

  const smRes = await fetch(SITEMAP_URL);
  if (!smRes.ok) {
    throw new Error(`Sitemap not live at ${SITEMAP_URL} (HTTP ${smRes.status})`);
  }
  const xml = await smRes.text();
  const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim());
  if (!urlList.length) {
    throw new Error('No <loc> URLs found in live sitemap.xml');
  }

  const payload = {
    host: SITE_HOST,
    key: INDEXNOW_KEY,
    keyLocation: KEY_LOCATION,
    urlList
  };

  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload)
  });
  const text = await res.text();
  console.log(`IndexNow response: HTTP ${res.status} (${urlList.length} URLs submitted)`);
  if (text) console.log(text.slice(0, 500));
  if (res.status !== 200 && res.status !== 202) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('INDEXNOW ERROR:', err.message || err);
  process.exit(1);
});
