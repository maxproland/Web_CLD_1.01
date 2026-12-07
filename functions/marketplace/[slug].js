const PRODUCTS_API = 'https://script.google.com/macros/s/AKfycbz6q24IopFYNRjIOWApchl6G6CZltAXVP_nj3juh5j3VMZ5cdzmSQe7xI-b47_4nSmd/exec';

const clean = value => (value == null ? '' : String(value).trim());

function safeUrl(value) {
  try {
    const url = new URL(clean(value));
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function makeSlug(title) {
  const stopWords = new Set([
    'a','an','and','are','as','at','by','for','from','in',
    'into','is','of','on','or','the','to','with','your',
    'our','my','their','this','that','full','vol','volume'
  ]);

  const cleaned = clean(title)
    .replace(/\s*\((?:DE|EN|ES|FR|IT|PT|RU|AR|KO|JA|JP)\)\s*$/i, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const words = cleaned.match(/[a-z0-9]+/g) || [];
  const meaningful = words.filter(word => !stopWords.has(word));
  return (meaningful.length ? meaningful : words).slice(0, 4).join('-');
}

function go(location) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow'
    }
  });
}

export async function onRequestGet({ request, params }) {
  const home = new URL('/marketplace', request.url).href;
  const wanted = String(params.slug || '').toLowerCase();

  try {
    const response = await fetch(PRODUCTS_API, {
      headers: { accept: 'application/json' },
      redirect: 'follow',
      cf: { cacheTtl: 300, cacheEverything: true }
    });
    if (!response.ok) return go(home);

    const data = await response.json();
    if (!Array.isArray(data.products)) return go(home);

    const used = new Set();
    for (const row of data.products) {
      const source = {};
      Object.entries(row || {}).forEach(([key, value]) => {
        source[key.trim()] = value;
      });

      const name = clean(source.name_post);
      const status = clean(source.status).toLowerCase();
      if (!name || status !== 'live') continue;

      const base = makeSlug(name);
      if (!base) continue;

      let slug = base;
      let suffix = 2;
      while (used.has(slug)) slug = base + '-' + suffix++;
      used.add(slug);

      if (slug !== wanted) continue;

      const target = safeUrl(source.affiliate_link) || safeUrl(source.sales_page);
      return go(target || home);
    }
  } catch {
    return go(home);
  }

  return go(home);
}
