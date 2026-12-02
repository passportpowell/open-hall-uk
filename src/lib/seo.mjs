export const SITE_NAME = 'Open Hall UK';
export const DEFAULT_SITE = 'https://passportpowell.github.io';
export const REPO_ISSUES_URL = 'https://github.com/passportpowell/open-hall-uk/issues/new';

export function normalizeBase(base = '/') {
  if (!base || base === '/') return '/';
  const withLead = base.startsWith('/') ? base : `/${base}`;
  return withLead.endsWith('/') ? withLead : `${withLead}/`;
}

export function withBase(path = '/', base = '/') {
  const b = normalizeBase(base);
  const clean = String(path).replace(/^\/+/, '');
  if (!clean) return b;
  return `${b}${clean}`;
}

export function absoluteUrl(path = '/', site = DEFAULT_SITE, base = '/') {
  const origin = String(site || DEFAULT_SITE).replace(/\/+$/, '');
  return `${origin}${withBase(path, base)}`;
}

export function websiteSchema(site, base) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: absoluteUrl('/', site, base),
    description: 'Independent UK community hall directory comparing full booking-block costs, room-level accessibility evidence and Food Standards Agency kitchen hygiene ratings.'
  };
}

export function breadcrumbSchema(items, site, base) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: absoluteUrl(item.path, site, base)
    }))
  };
}

export function cityItemListSchema(city, cityRooms, site, base) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `${city.name} community hall and room hire`,
    numberOfItems: cityRooms.length,
    itemListElement: cityRooms.map((room, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: `${room.venue} — ${room.room}`,
      url: absoluteUrl(`/venues/${room.id}/`, site, base)
    }))
  };
}

export function faqSchema(faqItems) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map(item => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a
      }
    }))
  };
}

export function venueSchema(room, site, base) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'CivicStructure',
    name: `${room.venue} — ${room.room}`,
    url: absoluteUrl(`/venues/${room.id}/`, site, base),
    sameAs: room.url,
    address: {
      '@type': 'PostalAddress',
      addressLocality: room.cityName,
      addressRegion: room.region,
      postalCode: room.postcode,
      addressCountry: 'GB'
    },
    isAccessibleForFree: false
  };
  if (room.seats) {
    schema.maximumAttendeeCapacity = room.seats;
  }
  const rates = [room.weekly, room.oneOff].filter(v => v != null);
  if (rates.length) {
    const minGBP = (Math.min(...rates) / 100).toFixed(2);
    const maxGBP = (Math.max(...rates) / 100).toFixed(2);
    schema.priceRange = minGBP === maxGBP ? `£${minGBP}/hr` : `£${minGBP}–£${maxGBP}/hr`;
  }
  return schema;
}
