/* assets/app.js */

/*
  Maxpro Land — Main Site Script
  Google Sheets API marketplace integration.
  Google Translate integration.
*/
(() => {
  'use strict';

  const doc = document;
  const root = doc.documentElement;
  const CONTACT_API = '/api/contact';
  const PRODUCTS_API = '/api/products';
  const CACHE_KEY = 'mxp-products-v1';

  const LANGUAGES = ['en', 'es', 'ar', 'ko', 'ru', 'fr', 'de', 'pt', 'ja', 'th'];
  const TRANSLATE_SCRIPT = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';

  /* ---------- SHARED HELPERS ---------- */

  function el(tag, attrs = {}, children = []) {
    const node = doc.createElement(tag);
    Object.entries(attrs).forEach(([key, value]) => {
      if (key === 'text') node.textContent = value;
      else node.setAttribute(key, value);
    });
    children.forEach(child => node.append(child));
    return node;
  }

  function safeUrl(value) {
    const text = String(value == null ? '' : value)
      .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, ' ')
      .trim();
    if (!text) return null;

    const found = text.match(/https?:\/\/[^\s"'<>]+/i);
    let candidate = found ? found[0] : text.split(/\s+/)[0];

    if (!/^https?:\/\//i.test(candidate)) {
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|\?|#|$)/i.test(candidate)) return null;
      candidate = 'https://' + candidate;
    }

    try {
      const url = new URL(candidate);
      return url.protocol === 'https:' ? url.href : null;
    } catch {
      return null;
    }
  }

  /* ---------- GOOGLE TRANSLATE ---------- */

  function getSavedLanguage() {
    try {
      const saved = localStorage.getItem('mxp-lang');
      return LANGUAGES.includes(saved) ? saved : 'en';
    } catch {
      return 'en';
    }
  }

  function setLanguageCookie(code) {
    const secure = location.protocol === 'https:' ? ';Secure' : '';

    if (code === 'en') {
      doc.cookie = 'googtrans=;path=/;max-age=0;SameSite=Lax' + secure;
      doc.cookie = 'googtrans=;path=/;expires=Thu, 01 Jan 1970 00:00:00 GMT;SameSite=Lax' + secure;
      return;
    }

    const value = '/en/' + code;
    doc.cookie = 'googtrans=' + value + ';path=/;SameSite=Lax' + secure;
  }

  function applyLanguageDirection(code) {
    root.lang = code;
    root.dir = code === 'ar' ? 'rtl' : 'ltr';
  }

  function initializeGoogleTranslate() {
    if (!doc.body) return;

    let container = doc.getElementById('google_translate_element');

    if (!container) {
      container = doc.createElement('div');
      container.id = 'google_translate_element';
      container.setAttribute('aria-hidden', 'true');
      container.style.cssText =
        'position:fixed;left:-10000px;top:0;width:1px;height:1px;overflow:hidden;pointer-events:none;';
      doc.body.appendChild(container);
    }

    window.googleTranslateElementInit = function () {
      if (!window.google || !window.google.translate ||
          !window.google.translate.TranslateElement) {
        return;
      }

      if (container.dataset.initialized === 'true') return;

      try {
        new window.google.translate.TranslateElement({
          pageLanguage: 'en',
          includedLanguages: 'es,ar,ko,ru,fr,de,pt,ja,th',
          autoDisplay: false,
          multilanguagePage: true
        }, 'google_translate_element');

        container.dataset.initialized = 'true';
      } catch (error) {
        console.error('Google Translate initialization failed:', error);
      }
    };

    if (window.google && window.google.translate &&
        window.google.translate.TranslateElement) {
      window.googleTranslateElementInit();
      return;
    }

    if (!doc.querySelector('script[data-google-translate]')) {
      const script = doc.createElement('script');
      script.src = TRANSLATE_SCRIPT;
      script.async = true;
      script.defer = true;
      script.dataset.googleTranslate = 'true';

      script.onerror = () => {
        console.error('Google Translate could not be loaded.');
      };

      doc.head.appendChild(script);
    }
  }

  function initializeLanguageSelector() {
    const langSelect = doc.getElementById('lang');
    const currentLanguage = getSavedLanguage();

    applyLanguageDirection(currentLanguage);

    if (langSelect) {
      langSelect.value = currentLanguage;

      langSelect.addEventListener('change', () => {
        const code = langSelect.value;

        if (!LANGUAGES.includes(code)) return;

        try {
          localStorage.setItem('mxp-lang', code);
        } catch {}

        applyLanguageDirection(code);
        setLanguageCookie(code);

        location.reload();
      });
    }

    if (currentLanguage !== 'en') {
      const currentCookie = doc.cookie
        .split(';')
        .map(item => item.trim())
        .find(item => item.startsWith('googtrans='));

      const expected = '/en/' + currentLanguage;

      if (!currentCookie ||
          decodeURIComponent(currentCookie.substring('googtrans='.length)) !== expected) {
        setLanguageCookie(currentLanguage);
      }
    }

    /* Load Google Translate only when a non-English language is chosen.
       The cookie check covers browsers that block localStorage. */
    if (currentLanguage !== 'en' ||
        /googtrans=\/en\/(?!en\b)/.test(doc.cookie)) {
      initializeGoogleTranslate();
    }
  }

  /* ---------- SHARED INCLUDES (header, footer, scroll-up) ---------- */

  const INCLUDE_URLS = {
    '/header.html': ['/header.html', '/header'],
    '/footer.html': ['/footer.html', '/footer'],
    '/scroll-up.html': ['/scroll-up.html', '/scroll-up']
  };

  const FALLBACK_HTML = {
    '/header.html':
      '<header class="site-header"><div class="wrap bar">' +
      '<a class="brand notranslate" translate="no" href="/" aria-label="Maxpro Land home">' +
      '<img src="/assets/logo-96.png" srcset="/assets/logo-96.png 1x, /assets/logo-192.png 2x" width="44" height="44" alt="">' +
      '<span class="brand-name">MAXPRO LAND</span>' +
      '<span class="notranslate" translate="no">CURATED SOLUTIONS</span></a>' +
      '<button class="btn icon nav-toggle" type="button" aria-expanded="false" aria-controls="nav" aria-label="Menu">' +
      '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>' +
      '<nav id="nav" class="nav" aria-label="Primary"><ul>' +
      '<li><a href="/">Main</a></li>' +
      '<li><a href="/marketplace">Marketplace</a></li>' +
      '<li><a href="/tools">Tools</a></li>' +
      '<li><a href="/guides">Guides</a></li>' +
      '<li><a href="https://maxprohealth.pages.dev" target="_blank" rel="noopener noreferrer">Healthcare &#8599;</a></li>' +
      '<li><a href="/contact">Contact</a></li>' +
      '</ul><div class="actions">' +
      '<div class="notranslate" translate="no"><select id="lang" aria-label="Select language">' +
      '<option value="en">EN - English</option>' +
      '<option value="es">ES - Español</option>' +
      '<option value="ar">AR - العربية</option>' +
      '<option value="ko">KR - 한국어</option>' +
      '<option value="ru">RU - Русский</option>' +
      '<option value="fr">FR - Français</option>' +
      '<option value="de">DE - Deutsch</option>' +
      '<option value="pt">PT - Português</option>' +
      '<option value="ja">JP - 日本語</option>' +
      '<option value="th">TH - ไทย</option>' +
      '</select></div>' +
      '<button id="theme-toggle" class="btn icon" type="button" aria-pressed="false" aria-label="Toggle color theme" title="Toggle color theme">' +
      '<span class="i-sun" aria-hidden="true">&#9728;</span><span class="i-moon" aria-hidden="true">&#9790;</span></button>' +
      '</div></nav></div></header>',

    '/footer.html':
      '<footer class="site-footer"><div class="wrap fgrid">' +
      '<div class="fbrand"><a class="brand notranslate" translate="no" href="/"><img src="/assets/logo-96.png" width="44" height="44" alt=""><span>Maxpro Land</span><span>CURATED SOLUTIONS</span></a>' +
      '<p>Digital products, software and tools: curated, explained and honestly disclosed.</p></div>' +
      '<nav aria-label="Explore"><h2>Explore</h2><ul>' +
      '<li><a href="/marketplace">Marketplace</a></li><li><a href="/tools">Tools</a></li><li><a href="/guides">Guides</a></li></ul></nav>' +
      '<nav aria-label="Company"><h2>Company</h2><ul><li><a href="/contact">Contact Us</a></li></ul></nav>' +
      '<nav aria-label="Legal"><h2>Legal</h2><ul>' +
      '<li><a href="/affiliate-disclosure">Affiliate Disclosure</a></li>' +
      '<li><a href="/terms">Terms of Use</a></li>' +
      '<li><a href="/privacy-policy">Privacy Policy</a></li></ul></nav>' +
      '</div><div class="wrap fbottom">' +
      '<p>Some links on Maxpro Land are affiliate links. We may earn a commission at no extra cost to you. <a href="/affiliate-disclosure">How we earn</a></p>' +
      '<p>&copy; <span data-year>2026</span> Maxpro Land. All rights reserved.</p></div></footer>'
  };

  function sanitize(fragment) {
    fragment.querySelectorAll('script,iframe,object,embed,link,style')
      .forEach(node => node.remove());

    fragment.querySelectorAll('*').forEach(node => {
      [...node.attributes].forEach(attr => {
        if (attr.name.startsWith('on') ||
            /^\s*javascript:/i.test(attr.value)) {
          node.removeAttribute(attr.name);
        }
      });
    });

    return fragment;
  }

  function render(mount, html) {
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const fragment = doc.createDocumentFragment();

    [...parsed.body.childNodes].forEach(node =>
      fragment.append(doc.importNode(node, true))
    );

    mount.replaceChildren(sanitize(fragment));
  }

  async function fetchInclude(path) {
    const urls = INCLUDE_URLS[path] || [path];

    for (const url of urls) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await fetch(url, {cache: 'no-cache'});
          if (!response.ok) continue;

          const text = await response.text();
          if (/<(header|footer|button)\b/i.test(text)) return text;
        } catch {}
      }
    }

    return null;
  }

  async function loadInclude(mount) {
    const path = mount.dataset.include;
    if (!INCLUDE_URLS[path]) return;

    const storeKey = 'mxp-inc:' + path;
    let html = await fetchInclude(path);

    if (html) {
      try { localStorage.setItem(storeKey, html); } catch {}
    } else {
      try { html = localStorage.getItem(storeKey); } catch {}
    }

    if (!html) html = FALLBACK_HTML[path] || null;
    if (!html) return;

    try {
      render(mount, html);
    } catch {
      if (FALLBACK_HTML[path]) render(mount, FALLBACK_HTML[path]);
    }
  }

  function initHeader() {
    const toggle = doc.querySelector('.nav-toggle');
    const nav = doc.getElementById('nav');

    if (toggle && nav) {
      toggle.addEventListener('click', () => {
        const open = !nav.classList.contains('open');
        nav.classList.toggle('open', open);
        toggle.setAttribute('aria-expanded', String(open));
      });

      nav.addEventListener('click', event => {
        if (event.target.closest('a')) {
          nav.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
        }
      });
    }

    const normalize = path =>
      path.replace(/\.html$/, '').replace(/\/+$/, '') || '/';

    const here = normalize(location.pathname);

    nav?.querySelectorAll('li a').forEach(link => {
      if (link.origin === location.origin &&
          normalize(link.pathname) === here) {
        link.setAttribute('aria-current', 'page');
      }
    });

    const themeButton = doc.getElementById('theme-toggle');

    if (themeButton) {
      const sync = () => themeButton.setAttribute(
        'aria-pressed',
        String(root.dataset.theme === 'dark')
      );

      sync();

      themeButton.addEventListener('click', () => {
        const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
        root.dataset.theme = next;

        try { localStorage.setItem('mxp-theme', next); } catch {}

        sync();
      });
    }

    initializeLanguageSelector();
  }

  function initFooter() {
    doc.querySelectorAll('[data-year]').forEach(node => {
      node.textContent = String(new Date().getFullYear());
    });
  }

  function initScrollUp() {
    const button = doc.getElementById('scroll-up');
    if (!button) return;

    const update = () =>
      button.classList.toggle('is-visible', window.scrollY > 400);

    window.addEventListener('scroll', update, {passive:true});

    button.addEventListener('click', () => {
      window.scrollTo({
        top: 0,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto' : 'smooth'
      });
    });

    update();
  }

  /* ---------- GOOGLE SHEETS DATABASE ---------- */

  function cleanField(value) {
    return value == null ? '' : String(value).trim();
  }

  function makeSlug(title) {
    const stopWords = new Set([
      'a','an','and','are','as','at','by','for','from','in',
      'into','is','of','on','or','the','to','with','your',
      'our','my','their','this','that','full','vol','volume'
    ]);

    const cleaned = cleanField(title)
      .replace(/\s*\((?:DE|EN|ES|FR|IT|PT|RU|AR|KO|JA|JP)\)\s*$/i, '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    const words = cleaned.match(/[a-z0-9]+/g) || [];
    const meaningful = words.filter(word => !stopWords.has(word));

    return (meaningful.length ? meaningful : words)
      .slice(0, 4).join('-');
  }

  function normalizeProduct(row, usedSlugs) {
    const source = {};

    Object.entries(row || {}).forEach(([key, value]) => {
      source[key.trim()] = value;
    });

    const name = cleanField(source.name_post);
    const status = cleanField(source.status).toLowerCase();

    if (!name || status !== 'live') return null;

    const base = makeSlug(name);
    if (!base) return null;

    let slug = base;
    let suffix = 2;

    while (usedSlugs.has(slug)) {
      slug = base + '-' + suffix++;
    }

    usedSlugs.add(slug);

    return {
      name,
      slug,
      description: cleanField(source.description),
      category: cleanField(source.category),
      affiliateUrl: safeUrl(source.affiliate_link),
      featured: cleanField(source.featured).toLowerCase() === 'true'
    };
  }

  let productsPromise = null;

  function fetchProducts() {
    if (!productsPromise) {
      productsPromise = fetch(PRODUCTS_API, {
        method: 'GET',
        headers: {accept:'application/json'}
      })
        .then(response => {
          if (!response.ok) throw new Error('Products API error');
          return response.json();
        })
        .then(data => {
          if (!data || !Array.isArray(data.products)) {
            throw new Error('Invalid database response');
          }

          const usedSlugs = new Set();

          const list = data.products
            .map(row => normalizeProduct(row, usedSlugs))
            .filter(Boolean);

          try {
            localStorage.setItem(
              CACHE_KEY,
              JSON.stringify({t: Date.now(), products: list})
            );
          } catch {}

          return list;
        })
        .catch(error => {
          productsPromise = null;
          throw error;
        });
    }

    return productsPromise;
  }

  function readCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;

      const data = JSON.parse(raw);

      return data && Array.isArray(data.products) ? data.products : null;
    } catch {
      return null;
    }
  }

  function getProducts(onData, onError) {
    const cached = readCache();

    if (cached) onData(cached);

    fetchProducts().then(fresh => {
      if (!cached || JSON.stringify(fresh) !== JSON.stringify(cached)) {
        onData(fresh);
      }
    }).catch(() => {
      if (!cached) onError();
    });
  }

  /* ---------- MARKETPLACE SEO STRUCTURED DATA ---------- */

  function updateMarketplaceStructuredData(products) {
    const results = doc.getElementById('results');
    if (!results) return;

    const scripts = doc.querySelectorAll(
      'script[type="application/ld+json"]'
    );

    let schemaScript = null;
    let schema = null;
    let pageNode = null;

    for (const script of scripts) {
      try {
        const parsed = JSON.parse(script.textContent);
        const nodes = parsed && Array.isArray(parsed['@graph'])
          ? parsed['@graph'] : [parsed];
        const page = nodes.find(node =>
          node && node['@type'] === 'CollectionPage');

        if (page) {
          schemaScript = script;
          schema = parsed;
          pageNode = page;
          break;
        }
      } catch {}
    }

    if (!schemaScript || !pageNode) return;

    const origin = location.origin || 'https://maxproland.pages.dev';
    const items = (Array.isArray(products) ? products : [])
      .filter(product => product && product.name)
      .map((product, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: origin + slugExtension(product),
        item: {
          '@type': 'Thing',
          name: product.name,
          url: origin + slugExtension(product),
          ...(product.description
            ? {description: product.description}
            : {})
        }
      }));

    pageNode.mainEntity = {
      '@type': 'ItemList',
      name: 'Maxpro Land Marketplace Products',
      itemListOrder: 'https://schema.org/ItemListUnordered',
      numberOfItems: items.length,
      itemListElement: items
    };

    schemaScript.textContent = JSON.stringify(schema);
  }

  const unique = list =>
    [...new Set(list.filter(Boolean))].sort();

  function slugExtension(product) {
    return '/marketplace/' + encodeURIComponent(product.slug);
  }

  function productCard(product) {
    const linkAttrs = {
      target: '_blank',
      rel: 'sponsored noopener noreferrer',
      text: product.name
    };

    if (product.affiliateUrl) {
      linkAttrs.href = slugExtension(product);
    } else {
      linkAttrs['aria-disabled'] = 'true';
    }

    return el('article', {class:'card'}, [
      el('span', {
        class:'badge partner',
        text:product.category || 'Product'
      }),
      el('h3', {}, [
        el('a', linkAttrs)
      ]),
      el('p', {text:product.description})
    ]);
  }

  function initMarketplace() {
    const results = doc.getElementById('results');
    const status = doc.getElementById('status');

    if (!results) return;

    const query = doc.getElementById('q');
    const category = doc.getElementById('cat');
    const sort = doc.getElementById('sort');
    const form = doc.getElementById('filters');
    const chips = doc.getElementById('cat-chips');
    const params = new URLSearchParams(location.search);

    let all = [];
    let pendingCat = params.get('cat') || '';

    if (query) query.value = params.get('q') || '';

    if (sort) {
      const requestedSort = params.get('sort') || 'default';

      sort.value = ['default','az','za'].includes(requestedSort)
        ? requestedSort : 'default';
    }

    const run = () => {
      const term = query ? query.value.trim().toLowerCase() : '';
      const selected = category ? category.value : '';
      const sortOrder = sort ? sort.value : 'default';

      const matches = all.filter(p =>
        (!selected || p.category === selected) &&
        (!term || [p.name,p.description,p.category]
          .join(' ').toLowerCase().includes(term))
      );

      if (sortOrder === 'az') {
        matches.sort((a, b) => a.name.localeCompare(b.name, undefined, {
          sensitivity: 'base', numeric: true
        }));
      } else if (sortOrder === 'za') {
        matches.sort((a, b) => b.name.localeCompare(a.name, undefined, {
          sensitivity: 'base', numeric: true
        }));
      }

      results.replaceChildren(...matches.map(productCard));

      if (status) {
        status.textContent = !all.length
          ? 'No products have been published yet. Please check back soon.'
          : matches.length
            ? matches.length + ' product' +
              (matches.length > 1 ? 's' : '') + ' found.'
            : 'No products match your search.';
      }

      const next = new URLSearchParams();

      if (term) next.set('q',term);
      if (selected) next.set('cat',selected);
      if (sortOrder !== 'default') next.set('sort',sortOrder);

      history.replaceState(
        null,'',
        '/marketplace' + (next.toString() ? '?' + next : '')
      );

      if (chips) {
        chips.querySelectorAll('button').forEach(chip => {
          const active = chip.textContent === selected && Boolean(selected);
          chip.setAttribute('aria-pressed', String(active));
        });
      }
    };

    const buildCategories = () => {
      const categories = unique(all.map(p => p.category));

      if (category) {
        const keep = category.value || pendingCat;
        pendingCat = '';

        [...category.options].forEach(option => {
          if (option.value) option.remove();
        });

        categories.forEach(value =>
          category.append(el('option',{value,text:value}))
        );

        category.value = categories.includes(keep) ? keep : '';
      }

      if (chips) {
        chips.hidden = !categories.length;

        chips.replaceChildren(...categories.map(name => {
          const chip = el('button', {
            type:'button',
            'aria-pressed':'false',
            text:name
          });

          chip.addEventListener('click', () => {
            if (category) {
              category.value = category.value === name ? '' : name;
            }

            run();
          });

          return chip;
        }));
      }
    };

    if (query) query.addEventListener('input', run);
    if (category) category.addEventListener('change', run);
    if (sort) sort.addEventListener('change', run);

    if (form) {
      form.addEventListener('reset',() => {
        setTimeout(() => {
          if (sort) sort.value = 'default';
          run();
        });
      });

      form.addEventListener('submit',event => event.preventDefault());
    }

    getProducts(list => {
      all = list;
      updateMarketplaceStructuredData(all);
      buildCategories();
      run();
    }, () => {
      if (status) {
        status.textContent =
          'The product catalog could not be loaded. Please try again later.';
      }
    });
  }

  function initFeatured() {
    const box = doc.getElementById('featured');
    const status = doc.getElementById('featured-status');

    if (!box) return;

    getProducts(all => {
      const featured = all.filter(p => p.featured).slice(0,6);

      box.replaceChildren(...featured.map(productCard));

      if (status) {
        status.textContent = featured.length
          ? ''
          : 'No featured products yet. The marketplace is being curated.';
      }
    }, () => {
      if (status) status.textContent =
        'Featured products are unavailable right now.';
    });
  }

  /* ---------- CONTACT FORM ---------- */

  function initContactForm() {
    const form = doc.getElementById('contact-form');

    if (!form) return;

    const status = doc.getElementById('form-status');
    const button = form.querySelector('button[type="submit"]');
    const openedAt = Date.now();

    form.addEventListener('submit', async event => {
      event.preventDefault();

      if (!form.reportValidity()) return;

      const data = Object.fromEntries(new FormData(form));
      data.consent = form.consent.checked;
      data.t = Date.now() - openedAt;

      button.disabled = true;
      status.className = '';
      status.textContent = 'Sending…';

      try {
        const response = await fetch(CONTACT_API, {
          method:'POST',
          headers:{'content-type':'application/json'},
          body:JSON.stringify(data)
        });

        const result = await response.json().catch(() => ({}));

        if (response.ok && result.ok) {
          location.assign('/thank-you');
          return;
        }

        status.className = 'err';
        status.textContent =
          result.error || 'Your message could not be sent. Please try again.';
      } catch {
        status.className = 'err';
        status.textContent =
          'Network problem. Please check your connection and try again.';
      }

      window.turnstile?.reset();
      button.disabled = false;
    });
  }

  /* ---------- START ---------- */

  function start() {
    Promise.all(
      [...doc.querySelectorAll('[data-include]')].map(loadInclude)
    ).catch(() => {}).then(() => {
      initHeader();
      initFooter();
      initScrollUp();
    });

    initMarketplace();
    initFeatured();
    initContactForm();
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }

})();
