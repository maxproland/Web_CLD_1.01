/*
  Maxpro Land — Main Site Script
  Google Sheets API marketplace integration.
*/
(() => {
  'use strict';

  const doc = document;
  const root = doc.documentElement;
  const CONTACT_API = '/api/contact';

  const PRODUCTS_API = 'https://script.google.com/macros/s/AKfycbz6q24IopFYNRjIOWApchl6G6CZltAXVP_nj3juh5j3VMZ5cdzmSQe7xI-b47_4nSmd/exec';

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
    try {
      const url = new URL(value);
      return url.protocol === 'https:' ? url.href : null;
    } catch {
      return null;
    }
  }

  const ALLOWED_INCLUDES = ['/header.html', '/footer.html', '/scroll-up.html'];

  const FALLBACK_LINKS = {
    '/header.html': {
      label: 'Primary',
      links: [
        ['Home', '/'],
        ['Marketplace', '/marketplace'],
        ['Our Tools', '/tools'],
        ['Guides', '/guides'],
        ['Healthcare', 'https://maxprohealth.pages.dev', true],
        ['Contact', '/contact']
      ]
    },
    '/footer.html': {
      label: 'Legal',
      links: [
        ['Affiliate Disclosure', '/affiliate-disclosure'],
        ['Terms of Use', '/terms'],
        ['Privacy Policy', '/privacy-policy']
      ]
    }
  };

  function buildFallback(path) {
    const config = FALLBACK_LINKS[path];
    if (!config) return null;
    const nav = el('nav', {'aria-label': config.label});
    config.links.forEach(([text, href, external]) => {
      const attrs = {href, text};
      if (external) {
        attrs.target = '_blank';
        attrs.rel = 'noopener noreferrer';
      }
      nav.append(el('a', attrs));
    });
    return nav;
  }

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

  async function loadInclude(mount) {
    const path = mount.dataset.include;
    if (!ALLOWED_INCLUDES.includes(path)) return;

    try {
      const response = await fetch(path);
      if (!response.ok) throw new Error('Include failed');
      const html = await response.text();
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      const fragment = doc.createDocumentFragment();
      [...parsed.body.childNodes].forEach(node =>
        fragment.append(doc.importNode(node, true))
      );
      mount.replaceChildren(sanitize(fragment));
    } catch {
      const fallback = buildFallback(path);
      if (fallback) mount.replaceChildren(fallback);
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

    /* Language control */
    const langSelect = doc.getElementById('lang');
    if (langSelect) {
      const languages = ['en','es','ar','ko','ru','fr','de','pt','ja','th'];

      langSelect.addEventListener('change', () => {
        const code = langSelect.value;
        if (!languages.includes(code)) return;

        root.lang = code;
        root.dir = code === 'ar' ? 'rtl' : 'ltr';

        try { localStorage.setItem('mxp-lang', code); } catch {}

        const value = code === 'en' ? '' : '/en/' + code;
        doc.cookie = 'googtrans=' + value + ';path=/;SameSite=Lax;Secure';
        location.reload();
      });

      try {
        const saved = localStorage.getItem('mxp-lang');
        if (saved && languages.includes(saved)) {
          langSelect.value = saved;
          root.lang = saved;
          root.dir = saved === 'ar' ? 'rtl' : 'ltr';
        }
      } catch {}
    }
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
      officialUrl: safeUrl(source.sales_page),
      featured: cleanField(source.featured).toLowerCase() === 'true'
    };
  }

  async function loadProducts() {
    const response = await fetch(PRODUCTS_API, {
      method: 'GET',
      headers: {accept:'application/json'},
      cache: 'no-store'
    });

    if (!response.ok) throw new Error('Products API error');

    const data = await response.json();
    if (!Array.isArray(data.products)) {
      throw new Error('Invalid database response');
    }

    const usedSlugs = new Set();
    return data.products
      .map(row => normalizeProduct(row, usedSlugs))
      .filter(Boolean);
  }

  const unique = list =>
    [...new Set(list.filter(Boolean))].sort();

  function productPath(product) {
    return '/marketplace/' + encodeURIComponent(product.slug);
  }

  function productCard(product) {
    return el('article', {class:'card'}, [
      el('span', {
        class:'badge partner',
        text:product.category || 'Product'
      }),
      el('h3', {}, [
        el('a', {
          href:productPath(product),
          target:'_blank',
          rel:'sponsored noopener noreferrer',
          text:product.name,
          title:'https://maxproland.pages.dev' + productPath(product)
        })
      ]),
      el('p', {text:product.description})
    ]);
  }

  function productButtons(product) {
    const wrapper = el('p');

    if (product.affiliateUrl) {
      wrapper.append(el('a', {
        class:'btn primary',
        href:product.affiliateUrl,
        rel:'sponsored noopener noreferrer',
        target:'_blank',
        text:'Visit offer'
      }));
    } else {
      wrapper.append(el('span', {
        class:'btn',
        role:'link',
        'aria-disabled':'true',
        text:'Offer currently unavailable'
      }));
    }

    if (product.officialUrl) {
      wrapper.append(' ', el('a', {
        class:'btn',
        href:product.officialUrl,
        rel:'noopener noreferrer',
        target:'_blank',
        text:'Sales page'
      }));
    }

    return wrapper;
  }

  function showProductDetail(product, box) {
    box.replaceChildren(
      el('p', {}, [
        el('a', {href:'/marketplace',text:'← All products'})
      ]),
      el('h1', {text:product.name}),
      el('p', {class:'lead',text:product.description})
    );

    if (product.category) {
      const facts = el('dl', {class:'facts'});
      facts.append(
        el('dt', {text:'Category'}),
        el('dd', {text:product.category})
      );
      box.append(facts);
    }

    box.append(
      productButtons(product),
      el('p', {class:'muted'}, [
        doc.createTextNode(
          product.affiliateUrl
            ? 'This page contains a sponsored link; we may earn a commission. '
            : 'No affiliate link is configured for this product. '
        ),
        el('a', {
          href:'/affiliate-disclosure',
          text:'Affiliate Disclosure'
        })
      ])
    );
  }

  function initMarketplace() {
    const results = doc.getElementById('results');
    const status = doc.getElementById('status');
    if (!results) return;

    loadProducts().then(all => {
      const query = doc.getElementById('q');
      const category = doc.getElementById('cat');
      const form = doc.getElementById('filters');
      const chips = doc.getElementById('cat-chips');

      const match = location.pathname.match(
        /^\/marketplace\/([^/]+)\/?$/
      );
      const slug = match ? decodeURIComponent(match[1]) : null;

      if (slug) {
        const detail = doc.getElementById('detail-view');
        const list = doc.getElementById('list-view');
        const hero = doc.querySelector('.hero');
        const product = all.find(item => item.slug === slug);

        if (list) list.hidden = true;
        if (hero) hero.hidden = true;
        if (detail) detail.hidden = false;

        if (detail && product) {
          showProductDetail(product, detail);
          doc.title = product.name + ' | Maxpro Land';
        } else if (detail) {
          detail.replaceChildren(
            el('h1', {text:'Product not found'}),
            el('p', {text:'This product is not in the catalog.'}),
            el('a', {
              class:'btn',
              href:'/marketplace',
              text:'Back to the marketplace'
            })
          );
        }
        return;
      }

      const params = new URLSearchParams(location.search);
      const categories = unique(all.map(p => p.category));

      if (category) {
        categories.forEach(value =>
          category.append(el('option',{value,text:value}))
        );
        category.value = params.get('cat') || '';
      }
      if (query) query.value = params.get('q') || '';

      const run = () => {
        const term = query ? query.value.trim().toLowerCase() : '';
        const selected = category ? category.value : '';

        const matches = all.filter(p =>
          (!selected || p.category === selected) &&
          (!term || [p.name,p.description,p.category]
            .join(' ').toLowerCase().includes(term))
        );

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

        history.replaceState(
          null,'',
          '/marketplace' + (next.toString() ? '?' + next : '')
        );
      };

      if (chips && categories.length) {
        chips.hidden = false;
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

      if (form) {
        ['input','change'].forEach(event =>
          form.addEventListener(event,run)
        );
        form.addEventListener('reset',() => setTimeout(run));
        form.addEventListener('submit',event => event.preventDefault());
      }

      run();
    }).catch(() => {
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

    loadProducts().then(all => {
      const featured = all.filter(p => p.featured).slice(0,6);
      box.replaceChildren(...featured.map(productCard));
      if (status) {
        status.textContent = featured.length
          ? ''
          : 'No featured products yet. The marketplace is being curated.';
      }
    }).catch(() => {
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

      button.disabled = false;
    });
  }

  /* ---------- START ---------- */

  Promise.all(
    [...doc.querySelectorAll('[data-include]')].map(loadInclude)
  ).then(() => {
    initHeader();
    initFooter();
    initScrollUp();
  });

  initMarketplace();
  initFeatured();
  initContactForm();

})();
