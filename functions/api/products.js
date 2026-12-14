const UPSTREAM = 'https://script.google.com/macros/s/AKfycbz6q24IopFYNRjIOWApchl6G6CZltAXVP_nj3juh5j3VMZ5cdzmSQe7xI-b47_4nSmd/exec';
const FRESH_MS = 300000;

async function refresh(cache, key) {
  const upstream = await fetch(UPSTREAM, { redirect: 'follow' });
  if (!upstream.ok) throw new Error('Upstream error');
  const body = await upstream.text();
  JSON.parse(body);
  const response = new Response(body, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=86400',
      'x-cached-at': String(Date.now())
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
    return cached;
  }

  try {
    return await refresh(cache, key);
  } catch {
    return new Response('{"products":[]}', {
      status: 502,
      headers: { 'content-type': 'application/json' }
    });
  }
}
