import { defineConfig } from 'astro/config';

const site = process.env.SITE_URL || 'https://passportpowell.github.io';
const base = process.env.BASE_PATH !== undefined ? process.env.BASE_PATH : '/open-hall-uk';

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  build: {
    format: 'directory'
  }
});
