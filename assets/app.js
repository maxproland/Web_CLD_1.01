/*
  Maxpro Land: site script
  1. Global components (header.html, footer.html, scroll-up.html) are loaded into every page.
  2. Header: mobile menu, current page highlight, dark/light toggle.
  3. Scroll-up button.
  4. Marketplace and featured products (from /products.json).
  5. Contact form (sends to /api/contact, then opens /thank-you).
  No innerHTML is used anywhere: all content is built with textContent and DOM nodes.
*/
(() => {
  'use strict';

  const doc = document;
  const root = doc.documentElement;

  /* ---------- Helpers ---------- */

  /** Create an element. options.text sets textContent; every other key is an attribute. */
  function el(tag, options = {}, children = []) {
    const node = doc.createElement(tag);
    for (const [key, value] of Object.entries(options)) {
      if (key === 'text') node.textContent = value;
      else node.setAttribute(key, value);
    }
    children.forEach((child) => node.append(child));
    return node;
  }

  /** Return the URL only if it is a valid https URL, otherwise null. */
  function safeUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' ? url.href : null;
    } catch (error) {
      return null;
    }
  }

  /** Only these files may be included. A page cannot ask for anything else. */
  const ALLOWED_INCLUDES = ['/header.html', '/footer.html', '/scroll-up.html'];

  /** Remove anything executable from a fetched fragment (defence in depth). */
  function sanitize(fragment) {
    fragment.querySelectorAll('script, iframe, object, embed, link, style').forEach((node) => node.remove());
    fragment.querySelectorAll('*').forEach((node) => {
      for (const attr of [...node.attributes]) {
        const isHandler = attr.name.startsWith('on');
        const isScriptUrl = /^\s*javascript:/i.test(attr.value);
        if (isHandler || isScriptUrl) node.removeAttribute(attr.name);
      }
    });
    return fragment;
  }

  /* ---------- 1. Global components ---------- */

  async function loadInclude(mount) {
    const path = mount.dataset.include;
    if (!ALLOWED_INCLUDES.includes(path)) return;
    try {
      const response = await fetch(path, { headers: { accept: 'text/html' } });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const parsed = new DOMParser().parseFromString(await response.text(), 'text/html');
      const fragment = doc.createDocumentFragment();
      [...parsed.body.childNodes].forEach((node) => fragment.append(doc.importNode(node, true)));
      mount.replaceChildren(sanitize(fragment));
    } catch (error) {
      /* Keep the <noscript> fallback links already inside the mount point. */
    }
  }

  /* ---------- 2. Header ---------- */

  function initHeader() {
    const toggle = doc.querySelector('.nav-toggle');
    const nav = doc.getElementById('nav');
    if (!toggle || !nav) return;

    const setMenu = (open) => {
      nav.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
    };

    toggle.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
    nav.addEventListener('click', (event) => { if (event.target.closest('a')) setMenu(false); });
    doc.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); toggle.focus(); }
    });
    doc.addEventListener('click', (event) => {
      if (nav.classList.contains('open') && !event.target.closest('.site-header')) setMenu(false);
    });

    /* Highlight the current page. */
    const normalize = (path) => path.replace(/\.html$/, '').replace(/\/+$/, '') || '/';
    const here = normalize(location.pathname === '/index.html' ? '/' : location.pathname);
    nav.querySelectorAll('li a').forEach((link) => {
      if (link.origin === location.origin && normalize(link.pathname) === here) {
        link.setAttribute('aria-current', 'page');
      }
    });

    /* Language dropdown: the navbar shows the short code, the list shows the full names. */
    const langBtn = doc.getElementById('lang-btn');
    const langMenu = doc.getElementById('lang-menu');
    const langCode = doc.getElementById('lang-code');
    if (langBtn && langMenu && langCode) {
      const langOptions = [...langMenu.querySelectorAll('[role="option"]')];
      const setLang = (choice) => {
        langOptions.forEach((option) => option.setAttribute('aria-selected', String(option === choice)));
        langCode.textContent = choice.dataset.code;
        try { localStorage.setItem('mxp-lang', choice.dataset.lang); } catch (error) { /* storage blocked */ }
      };
      const setLangOpen = (open) => {
        langMenu.hidden = !open;
        langBtn.setAttribute('aria-expanded', String(open));
      };

      let savedLang = null;
      try { savedLang = localStorage.getItem('mxp-lang'); } catch (error) { /* storage blocked */ }
      const startLang = langOptions.find((option) => option.dataset.lang === savedLang);
      if (startLang) setLang(startLang);

      langBtn.addEventListener('click', () => setLangOpen(langMenu.hidden));
      langMenu.addEventListener('click', (event) => {
        const choice = event.target.closest('[role="option"]');
        if (!choice) return;
        setLang(choice);
        setLangOpen(false);
        langBtn.focus();
      });
      doc.addEventListener('click', (event) => { if (!event.target.closest('.lang')) setLangOpen(false); });
      doc.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !langMenu.hidden) { setLangOpen(false); langBtn.focus(); }
      });
    }

    /* Dark / light toggle. The saved choice is applied earlier by theme-init.js. */
    const themeButton = doc.getElementById('theme-toggle');
    if (themeButton) {
      const sync = () => themeButton.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
      sync();
      themeButton.addEventListener('click', () => {
        const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
        root.dataset.theme = next;
        try { localStorage.setItem('mxp-theme', next); } catch (error) { /* storage blocked */ }
        sync();
      });
    }
  }

  /* ---------- Footer ---------- */

  function initFooter() {
    doc.querySelectorAll('[data-year]').forEach((node) => { node.textContent = String(new Date().getFullYear()); });
  }

  /* ---------- 3. Scroll-up button ---------- */

  function initScrollUp() {
    const button = doc.getElementById('scroll-up');
    if (!button) return;
    const update = () => button.classList.toggle('is-visible', window.scrollY > 400);
    window.addEventListener('scroll', update, { passive: true });
    button.addEventListener('click', () => {
      const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
    });
    update();
  }

  /* ---------- 4. Products ---------- */

  async function loadProducts() {
    const response = await fetch('/products.json', { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    return (data.products || []).filter((p) => p && p.published && p.slug && p.name);
  }

  const unique = (list) => [...new Set(list.filter(Boolean))].sort();

  function productCard(product) {
    const hasAffiliate = Boolean(safeUrl(product.affiliateUrl));
    const children = [
      el('span', { class: 'badge partner', text: hasAffiliate ? 'Partner offer' : (product.category || 'Product') }),
      el('h3', {}, [el('a', { href: '/marketplace?p=' + encodeURIComponent(product.slug), text: product.name })]),
      el('p', { text: product.description || '' }),
    ];
    if (hasAffiliate) {
      children.push(el('p', { class: 'muted' }, [el('small', {}, [
        doc.createTextNode('Affiliate link \u00b7 '),
        el('a', { href: '/affiliate-disclosure', text: 'how we earn' }),
      ])]));
    }
    return el('article', { class: 'card' }, children);
  }

  function productButtons(product) {
    const wrapper = el('p');
    const affiliate = safeUrl(product.affiliateUrl);
    if (affiliate) {
      wrapper.append(el('a', { class: 'btn primary', href: affiliate, rel: 'sponsored noopener noreferrer', target: '_blank', text: 'Visit offer (affiliate link)' }));
    } else {
      wrapper.append(el('span', { class: 'btn', role: 'link', 'aria-disabled': 'true', text: 'Offer currently unavailable' }));
    }
    const official = safeUrl(product.officialUrl);
    if (official) {
      wrapper.append(' ', el('a', { class: 'btn', href: official, rel: 'noopener noreferrer', target: '_blank', text: 'Official website' }));
    }
    return wrapper;
  }

  function showProductDetail(product, box) {
    box.replaceChildren(
      el('p', {}, [el('a', { href: '/marketplace', text: '\u2190 All products' })]),
      el('h1', { text: product.name }),
      el('p', { class: 'lead', text: product.description || '' })
    );

    const facts = el('dl', { class: 'facts' });
    const addFact = (label, value) => { if (value) facts.append(el('dt', { text: label }), el('dd', { text: value })); };
    addFact('Category', product.category);
    addFact('Type', product.type);
    addFact('Vendor', product.vendor);
    addFact('Network', product.network);
    const price = product.price;
    if (price && price.amount != null && product.verifiedOn) {
      addFact('Price', price.amount + ' ' + (price.currency || '') + ' (verified ' + product.verifiedOn + ')');
    } else if (product.verifiedOn) {
      addFact('Details verified', product.verifiedOn);
    }
    box.append(facts);

    [['Features', product.features], ['Limitations', product.limitations]].forEach(([heading, items]) => {
      if (items && items.length) box.append(el('h2', { text: heading }), el('ul', {}, items.map((text) => el('li', { text }))));
    });

    const disclosure = product.affiliateUrl
      ? 'This page contains a sponsored link; we may earn a commission. '
      : 'No affiliate link is configured for this product. ';
    box.append(
      productButtons(product),
      el('p', { class: 'muted' }, [doc.createTextNode(disclosure), el('a', { href: '/affiliate-disclosure', text: 'Affiliate Disclosure' })])
    );
  }

  function initMarketplace() {
    const results = doc.getElementById('results');
    const status = doc.getElementById('status');
    if (!results) return;

    loadProducts().then((all) => {
      const query = doc.getElementById('q');
      const category = doc.getElementById('cat');
      const type = doc.getElementById('type');
      const form = doc.getElementById('filters');
      const chips = doc.getElementById('cat-chips');
      const params = new URLSearchParams(location.search);

      /* Single product page: /marketplace?p=<slug> */
      const slug = params.get('p');
      if (slug) {
        const product = all.find((item) => item.slug === slug);
        const detail = doc.getElementById('detail-view');
        doc.getElementById('list-view').hidden = true;
        doc.querySelector('.hero').hidden = true;
        detail.hidden = false;
        if (product) {
          showProductDetail(product, detail);
          doc.title = product.name + ' | Maxpro Land';
          const robots = doc.querySelector('meta[name="robots"]');
          if (robots) robots.content = 'noindex,follow';
        } else {
          detail.replaceChildren(
            el('h1', { text: 'Product not found' }),
            el('p', { text: 'This product is not in the catalog.' }),
            el('a', { class: 'btn', href: '/marketplace', text: 'Back to the marketplace' })
          );
        }
        return;
      }

      /* Filters */
      const fillSelect = (select, values, current) => {
        values.forEach((value) => select.append(el('option', { value, text: value })));
        select.value = values.includes(current) ? current : '';
      };
      const categories = unique(all.map((p) => p.category));
      fillSelect(category, categories, params.get('cat'));
      fillSelect(type, unique(all.map((p) => p.type)), params.get('type'));
      query.value = params.get('q') || '';

      const run = () => {
        const term = query.value.trim().toLowerCase();
        const matches = all.filter((p) =>
          (!category.value || p.category === category.value) &&
          (!type.value || p.type === type.value) &&
          (!term || [p.name, p.description, p.vendor, p.category, (p.tags || []).join(' ')].join(' ').toLowerCase().includes(term)));

        results.replaceChildren(...matches.map(productCard));
        chips.querySelectorAll('button').forEach((chip) => chip.setAttribute('aria-pressed', String(chip.textContent === category.value)));

        if (!all.length) status.textContent = 'No products have been published yet. The marketplace is being curated, so please check back soon or read our guides.';
        else if (matches.length) status.textContent = matches.length + ' product' + (matches.length > 1 ? 's' : '') + ' found.';
        else status.textContent = 'No products match your search. Try different words or reset the filters.';

        const next = new URLSearchParams();
        if (query.value.trim()) next.set('q', query.value.trim());
        if (category.value) next.set('cat', category.value);
        if (type.value) next.set('type', type.value);
        history.replaceState(null, '', '/marketplace' + (next.toString() ? '?' + next : ''));
      };

      if (categories.length) {
        chips.hidden = false;
        chips.replaceChildren(...categories.map((name) => {
          const chip = el('button', { type: 'button', 'aria-pressed': 'false', text: name });
          chip.addEventListener('click', () => { category.value = category.value === name ? '' : name; run(); });
          return chip;
        }));
      }

      ['input', 'change'].forEach((name) => form.addEventListener(name, run));
      form.addEventListener('reset', () => setTimeout(run));
      form.addEventListener('submit', (event) => event.preventDefault());
      run();
    }).catch(() => {
      status.textContent = 'The product catalog could not be loaded. Please try again later.';
    });
  }

  function initFeatured() {
    const box = doc.getElementById('featured');
    const status = doc.getElementById('featured-status');
    if (!box) return;

    loadProducts().then((all) => {
      const featured = all.filter((p) => p.featured).slice(0, 6);
      box.replaceChildren(...featured.map(productCard));
      status.textContent = featured.length ? '' : 'No featured products yet. The marketplace is being curated.';

      const categories = unique(all.map((p) => p.category));
      const chips = doc.getElementById('cat-chips');
      if (categories.length) {
        chips.hidden = false;
        chips.replaceChildren(...categories.map((name) => el('a', { href: '/marketplace?cat=' + encodeURIComponent(name), text: name })));
      }
    }).catch(() => {
      status.textContent = 'Featured products are unavailable right now.';
    });
  }

  /* ---------- 5. Contact form ---------- */

  function initContactForm() {
    const form = doc.getElementById('contact-form');
    if (!form) return;
    const status = doc.getElementById('form-status');
    const button = form.querySelector('button[type="submit"]');
    const openedAt = Date.now();

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;

      const data = Object.fromEntries(new FormData(form));
      data.consent = form.consent.checked;
      data.t = Date.now() - openedAt; /* time on page: the server rejects instant bot posts */

      button.disabled = true;
      status.className = '';
      status.textContent = 'Sending\u2026';

      try {
        const response = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(data),
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok && result.ok) {
          location.assign('/thank-you');
          return;
        }
        status.className = 'err';
        status.textContent = result.error || 'Sorry, your message could not be sent. Please try again later.';
      } catch (error) {
        status.className = 'err';
        status.textContent = 'Network problem. Please check your connection and try again.';
      }
      button.disabled = false;
    });
  }

  /* ---------- Start ---------- */

  Promise.all([...doc.querySelectorAll('[data-include]')].map(loadInclude)).then(() => {
    initHeader();
    initFooter();
    initScrollUp();
  });
  initMarketplace();
  initFeatured();
  initContactForm();
})();
