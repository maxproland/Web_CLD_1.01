const UPSTREAM = 'https://script.google.com/macros/s/AKfycbz6q24IopFYNRjIOWApchl6G6CZltAXVP_nj3juh5j3VMZ5cdzmSQe7xI-b47_4nSmd/exec';
const FRESH_MS = 300000;

/* Browsers keep the list for 60 seconds; the edge copy is kept for a day. */
function forBrowser(response) {
  const copy = new Response(response.body, response);
  copy.headers.set('cache-control', 'public, max-age=60');
  return copy;
}

async function refresh(cache, key) {
  const upstream = await fetch(UPSTREAM, { redirect: 'follow' });
  if (!upstream.ok) throw new Error('Upstream error');
  const body = await upstream.text();
  if (!Array.isArray(JSON.parse(body).products)) throw new Error('Invalid data');
  const response = new Response(body, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=86400',
      'x-cached-at': String(Date.now()),
      'x-robots-tag': 'noindex, nofollow'
    }
  });
  await cache.put(key, response.clone());
  return response;
}

export async function onRequestGet(context) {
  const cache = caches.default;
  const key = new Request(new URL('/api/products', context.request.url).href);
  const cached = await cache.match(key);

  if (cached) {
    const age = Date.now() - Number(cached.headers.get('x-cached-at') || 0);
    if (age > FRESH_MS) {
      context.waitUntil(refresh(cache, key).catch(() => {}));
    }
    return forBrowser(cached);
  }

  try {
    return forBrowser(await refresh(cache, key));
  } catch {
    return new Response('{"products":[]}', {
      status: 502,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex, nofollow'
      }
    });
  }
}
