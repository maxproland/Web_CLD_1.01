const PRODUCTS_API = 'https://script.google.com/macros/s/AKfycbz6q24IopFYNRjIOWApchl6G6CZltAXVP_nj3juh5j3VMZ5cdzmSQe7xI-b47_4nSmd/exec';

const clean = value => (value == null ? '' : String(value).trim());

function affiliateUrl(value) {
  const text = clean(value).replace(/[\u200B-\u200D\uFEFF\u00A0]/g, ' ');
  if (!text) return null;

  const found = text.match(/https?:\/\/[^\s"'<>]+/i);
  let candidate = found ? found[0] : text.split(/\s+/)[0];

  if (!/^https?:\/\//i.test(candidate)) {
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|\?|#|$)/i.test(candidate)) return null;
    candidate = 'https://' + candidate;
  }

  try {
    const url = new URL(candidate);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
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

function problem(message) {
  return new Response(message, {
    status: 404,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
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
      redirect: 'follow'
    });
    if (!response.ok) return problem('Products API error: ' + response.status);

    const data = await response.json();
    if (!Array.isArray(data.products)) return problem('Invalid database response');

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

      const target = affiliateUrl(source.affiliate_link);
      if (target) return go(target);

      return problem('Affiliate link missing or invalid for: ' + name + ' (check column affiliate_link in the Google Sheet)');
    }
  } catch (error) {
    return problem('Redirect error: ' + (error && error.message ? error.message : 'unknown'));
  }

  return go(home);
}
