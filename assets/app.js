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

  function el(tag, options = {}, children = []) {
    const node = doc.createElement(tag);
    for (const [key, value] of Object.entries(options)) {
      if (key === 'text') node.textContent = value;
      else node.setAttribute(key, value);
    }
    children.forEach((child) => node.append(child));
    return node;
  }

  function safeUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' ? url.href : null;
    } catch (error) {
      return null;
    }
  }

  const ALLOWED_INCLUDES = ['/header.html', '/footer.html', '/scroll-up.html'];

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

  /* Fallback links shown when a component cannot be loaded (network error, blocked fetch). */
  const FALLBACK_LINKS = {
    '/header.html': {
      label: 'Primary',
      links: [
        ['Home', '/'],
        ['Marketplace', '/marketplace'],
        ['Our Tools', '/tools'],
        ['Guides', '/guides'],
        ['Healthcare', 'https://maxprohealth.pages.dev', true],
        ['Contact', '/contact'],
      ],
    },
    '/footer.html': {
      label: 'Legal',
      links: [
        ['Affiliate Disclosure', '/affiliate-disclosure'],
        ['Terms of Use', '/terms'],
        ['Privacy Policy', '/privacy-policy'],
      ],
    },
  };

  function buildFallback(path) {
    const config = FALLBACK_LINKS[path];
    if (!config) return null;

    const nav = el('nav', { class: 'nojs-nav', 'aria-label': config.label });
    config.links.forEach(([text, href, external]) => {
      const attrs = { href, text };
      if (external) {
        attrs.target = '_blank';
        attrs.rel = 'noopener noreferrer';
      }
      nav.append(el('a', attrs));
    });
    return nav;
  }

  async function fetchInclude(path) {
    const response = await fetch(path, { headers: { accept: 'text/html' } });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.text();
  }

  async function loadInclude(mount) {
    const path = mount.dataset.include;
    if (!ALLOWED_INCLUDES.includes(path)) return;

    try {
      let html;
      try {
        html = await fetchInclude(path);
      } catch (firstError) {
        html = await fetchInclude(path); /* one retry for a temporary network error */
      }

      const parsed = new DOMParser().parseFromString(html, 'text/html');
      const fragment = doc.createDocumentFragment();

      [...parsed.body.childNodes].forEach((node) => {
        fragment.append(doc.importNode(node, true));
      });

      mount.replaceChildren(sanitize(fragment));
    } catch (error) {
      /* Show plain fallback links so the page is never left without navigation. */
      const fallback = buildFallback(path);
      if (fallback) mount.replaceChildren(fallback);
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

    toggle.addEventListener('click', () => {
      setMenu(!nav.classList.contains('open'));
    });

    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setMenu(false);
    });

    doc.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('open')) {
        setMenu(false);
        toggle.focus();
      }
    });

    doc.addEventListener('click', (event) => {
      if (nav.classList.contains('open') && !event.target.closest('.site-header')) {
        setMenu(false);
      }
    });

    /* Highlight current page. */

    const normalize = (path) =>
      path.replace(/\.html$/, '').replace(/\/+$/, '') || '/';

    const here = normalize(
      location.pathname === '/index.html' ? '/' : location.pathname
    );

    nav.querySelectorAll('li a').forEach((link) => {
      if (
        link.origin === location.origin &&
        normalize(link.pathname) === here
      ) {
        link.setAttribute('aria-current', 'page');
      }
    });

    /* ---------- LANGUAGE TRANSLATION ---------- */

    const langSelect = doc.getElementById('lang');

    if (langSelect) {
      const LANGS = [
        'en',
        'es',
        'ar',
        'ko',
        'ru',
        'fr',
        'de',
        'pt',
        'ja',
        'th'
      ];

      const store = {
        get(key) {
          try {
            return localStorage.getItem(key);
          } catch (error) {
            return null;
          }
        },

        set(key, value) {
          try {
            localStorage.setItem(key, value);
          } catch (error) {
            /* Storage unavailable. */
          }
        }
      };

      const setDir = (code) => {
        root.lang = code;
        root.dir = code === 'ar' ? 'rtl' : 'ltr';
      };

      const setLoading = (on) => {
        langSelect.classList.toggle('is-loading', on);
        langSelect.setAttribute('aria-busy', String(on));
      };

      /* Google Translate language cookie. */

      function setGoogleCookie(code) {
        const value = code && code !== 'en' ? '/en/' + code : '';

        const secure =
          location.protocol === 'https:' ? ';Secure' : '';

        const base = 'path=/;SameSite=Lax' + secure;

        if (value) {
          doc.cookie =
            'googtrans=' + value +
            ';' + base +
            ';max-age=31536000';

          return;
        }

        const expired =
          'googtrans=;expires=Thu, 01 Jan 1970 00:00:00 GMT;';

        doc.cookie = expired + base;

        doc.cookie =
          expired +
          'path=/;domain=' + location.hostname +
          ';SameSite=Lax' + secure;

        doc.cookie =
          expired +
          'path=/;domain=.' + location.hostname +
          ';SameSite=Lax' + secure;
      }

      /* Load Google Translate only once per page. */

      let googleLoad = null;

      function loadGoogle() {
        if (googleLoad) return googleLoad;

        googleLoad = new Promise((resolve, reject) => {
          let settled = false;

          const finish = (error) => {
            if (settled) return;

            settled = true;

            if (error) {
              googleLoad = null;
              reject(error);
            } else {
              resolve();
            }
          };

          if (!doc.getElementById('mxpGoogleTranslate')) {
            doc.body.append(
              el('div', {
                id: 'mxpGoogleTranslate',
                class: 'mxp-gt-host notranslate',
                translate: 'no',
                'aria-hidden': 'true'
              })
            );
          }

          window.mxpGoogleInit = () => {
            try {
              if (!window.google || !window.google.translate) {
                throw new Error('Google Translate unavailable');
              }

              new window.google.translate.TranslateElement(
                {
                  pageLanguage: 'en',
                  includedLanguages: LANGS
                    .filter((code) => code !== 'en')
                    .join(','),
                  autoDisplay: false
                },
                'mxpGoogleTranslate'
              );

              finish();
            } catch (error) {
              finish(error);
            }
          };

          const existing = doc.querySelector(
            'script[data-mxp-google-translate]'
          );

          if (existing) {
            if (window.google && window.google.translate) {
              window.mxpGoogleInit();
            } else {
              existing.addEventListener(
                'error',
                () => finish(new Error('Google Translate script failed')),
                { once: true }
              );
            }
          } else {
            const script = doc.createElement('script');

            script.src =
              'https://translate.google.com/translate_a/element.js?cb=mxpGoogleInit';

            script.async = true;
            script.dataset.mxpGoogleTranslate = 'true';

            script.onerror = () => {
              finish(new Error('Google Translate script failed'));
            };

            doc.head.append(script);
          }

          window.setTimeout(() => {
            finish(new Error('Google Translate timed out'));
          }, 15000);
        });

        return googleLoad;
      }

      /* Wait until Google's language selector is available. */

      function waitForGoogleSelect() {
        return new Promise((resolve, reject) => {
          let attempts = 0;

          const check = () => {
            const combo = doc.querySelector(
              '#mxpGoogleTranslate select.goog-te-combo'
            );

            if (combo && combo.options.length > 1) {
              resolve(combo);
              return;
            }

            attempts++;

            if (attempts >= 120) {
              reject(
                new Error('Google Translate language list did not load')
              );
              return;
            }

            window.setTimeout(check, 100);
          };

          check();
        });
      }

      /* Apply selected language. */

      async function applyLanguage(code) {
        if (!LANGS.includes(code)) return;

        langSelect.value = code;
        store.set('mxp-lang', code);
        setDir(code);

        if (code === 'en') {
          setGoogleCookie('en');
          location.reload();
          return;
        }

        setLoading(true);

        try {
          setGoogleCookie(code);

          await loadGoogle();

          const combo = await waitForGoogleSelect();

          combo.value = code;

          combo.dispatchEvent(
            new Event('change', { bubbles: true })
          );

        } catch (error) {
          setGoogleCookie('en');

          store.set('mxp-lang', 'en');

          langSelect.value = 'en';

          setDir('en');

          alert(
            'Translation could not be loaded. Please check your connection and try again.'
          );

        } finally {
          setLoading(false);
        }
      }

      /* Language selection event. */

      langSelect.addEventListener('change', () => {
        applyLanguage(langSelect.value);
      });

      /* Restore saved language on every page. */

      const saved = store.get('mxp-lang');

      if (saved && LANGS.includes(saved)) {
        langSelect.value = saved;

        setDir(saved);

        if (saved !== 'en') {
          setLoading(true);

          setGoogleCookie(saved);

          loadGoogle()
            .then(waitForGoogleSelect)
            .then((combo) => {
              combo.value = saved;

              combo.dispatchEvent(
                new Event('change', { bubbles: true })
              );
            })
            .catch(() => {
              /* Site remains usable if Google is unavailable. */
            })
            .finally(() => {
              setLoading(false);
            });
        }

      } else {
        setDir('en');
      }
    }

    /* ---------- DARK / LIGHT MODE ---------- */

    const themeButton = doc.getElementById('theme-toggle');

    if (themeButton) {
      const sync = () => {
        themeButton.setAttribute(
          'aria-pressed',
          String(root.dataset.theme === 'dark')
        );
      };

      sync();

      themeButton.addEventListener('click', () => {
        const next =
          root.dataset.theme === 'dark' ? 'light' : 'dark';

        root.dataset.theme = next;

        try {
          localStorage.setItem('mxp-theme', next);
        } catch (error) {
          /* Storage unavailable. */
        }

        sync();
      });
    }
  }

  /* ---------- Footer ---------- */

  function initFooter() {
    doc.querySelectorAll('[data-year]').forEach((node) => {
      node.textContent = String(new Date().getFullYear());
    });
  }

  /* ---------- 3. Scroll-up button ---------- */

  function initScrollUp() {
    const button = doc.getElementById('scroll-up');

    if (!button) return;

    const update = () => {
      button.classList.toggle('is-visible', window.scrollY > 400);
    };

    window.addEventListener('scroll', update, { passive: true });

    button.addEventListener('click', () => {
      const smooth = !matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;

      window.scrollTo({
        top: 0,
        behavior: smooth ? 'smooth' : 'auto'
      });
    });

    update();
  }

  /* ---------- 4. Products ---------- */

  async function loadProducts() {
    const response = await fetch('/products.json', {
      headers: { accept: 'application/json' }
    });

    if (!response.ok) throw new Error('HTTP ' + response.status);

    const data = await response.json();

    return (data.products || []).filter(
      (p) => p && p.published && p.slug && p.name
    );
  }

  const unique = (list) =>
    [...new Set(list.filter(Boolean))].sort();

  function productCard(product) {
    const hasAffiliate = Boolean(safeUrl(product.affiliateUrl));

    const children = [
      el('span', {
        class: 'badge partner',
        text: hasAffiliate
          ? 'Partner offer'
          : (product.category || 'Product')
      }),

      el('h3', {}, [
        el('a', {
          href: '/marketplace?p=' + encodeURIComponent(product.slug),
          text: product.name
        })
      ]),

      el('p', {
        text: product.description || ''
      })
    ];

    if (hasAffiliate) {
      children.push(
        el('p', { class: 'muted' }, [
          el('small', {}, [
            doc.createTextNode('Affiliate link · '),
            el('a', {
              href: '/affiliate-disclosure',
              text: 'how we earn'
            })
          ])
        ])
      );
    }

    return el('article', { class: 'card' }, children);
  }

  function productButtons(product) {
    const wrapper = el('p');

    const affiliate = safeUrl(product.affiliateUrl);

    if (affiliate) {
      wrapper.append(
        el('a', {
          class: 'btn primary',
          href: affiliate,
          rel: 'sponsored noopener noreferrer',
          target: '_blank',
          text: 'Visit offer (affiliate link)'
        })
      );
    } else {
      wrapper.append(
        el('span', {
          class: 'btn',
          role: 'link',
          'aria-disabled': 'true',
          text: 'Offer currently unavailable'
        })
      );
    }

    const official = safeUrl(product.officialUrl);

    if (official) {
      wrapper.append(
        ' ',
        el('a', {
          class: 'btn',
          href: official,
          rel: 'noopener noreferrer',
          target: '_blank',
          text: 'Official website'
        })
      );
    }

    return wrapper;
  }

  function showProductDetail(product, box) {
    box.replaceChildren(
      el('p', {}, [
        el('a', {
          href: '/marketplace',
          text: '← All products'
        })
      ]),

      el('h1', { text: product.name }),

      el('p', {
        class: 'lead',
        text: product.description || ''
      })
    );

    const facts = el('dl', { class: 'facts' });

    const addFact = (label, value) => {
      if (value) {
        facts.append(
          el('dt', { text: label }),
          el('dd', { text: value })
        );
      }
    };

    addFact('Category', product.category);
    addFact('Type', product.type);
    addFact('Vendor', product.vendor);
    addFact('Network', product.network);

    const price = product.price;

    if (price && price.amount != null && product.verifiedOn) {
      addFact(
        'Price',
        price.amount + ' ' +
        (price.currency || '') +
        ' (verified ' + product.verifiedOn + ')'
      );
    } else if (product.verifiedOn) {
      addFact('Details verified', product.verifiedOn);
    }

    box.append(facts);

    [
      ['Features', product.features],
      ['Limitations', product.limitations]
    ].forEach(([heading, items]) => {
      if (items && items.length) {
        box.append(
          el('h2', { text: heading }),
          el('ul', {}, items.map((text) => el('li', { text })))
        );
      }
    });

    const disclosure = product.affiliateUrl
      ? 'This page contains a sponsored link; we may earn a commission. '
      : 'No affiliate link is configured for this product. ';

    box.append(
      productButtons(product),

      el('p', { class: 'muted' }, [
        doc.createTextNode(disclosure),

        el('a', {
          href: '/affiliate-disclosure',
          text: 'Affiliate Disclosure'
        })
      ])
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

      /* Single product page. */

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

          if (robots) {
            robots.content = 'noindex,follow';
          }

        } else {
          detail.replaceChildren(
            el('h1', { text: 'Product not found' }),

            el('p', {
              text: 'This product is not in the catalog.'
            }),

            el('a', {
              class: 'btn',
              href: '/marketplace',
              text: 'Back to the marketplace'
            })
          );
        }

        return;
      }

      /* Filters. */

      const fillSelect = (select, values, current) => {
        values.forEach((value) => {
          select.append(el('option', {
            value,
            text: value
          }));
        });

        select.value = values.includes(current) ? current : '';
      };

      const categories = unique(all.map((p) => p.category));

      fillSelect(category, categories, params.get('cat'));

      fillSelect(
        type,
        unique(all.map((p) => p.type)),
        params.get('type')
      );

      query.value = params.get('q') || '';

      const run = () => {
        const term = query.value.trim().toLowerCase();

        const matches = all.filter((p) =>
          (!category.value || p.category === category.value) &&
          (!type.value || p.type === type.value) &&
          (
            !term ||
            [
              p.name,
              p.description,
              p.vendor,
              p.category,
              (p.tags || []).join(' ')
            ].join(' ').toLowerCase().includes(term)
          )
        );

        results.replaceChildren(...matches.map(productCard));

        chips.querySelectorAll('button').forEach((chip) => {
          chip.setAttribute(
            'aria-pressed',
            String(chip.textContent === category.value)
          );
        });

        if (!all.length) {
          status.textContent =
            'No products have been published yet. The marketplace is being curated, so please check back soon or read our guides.';
        } else if (matches.length) {
          status.textContent =
            matches.length + ' product' +
            (matches.length > 1 ? 's' : '') +
            ' found.';
        } else {
          status.textContent =
            'No products match your search. Try different words or reset the filters.';
        }

        const next = new URLSearchParams();

        if (query.value.trim()) {
          next.set('q', query.value.trim());
        }

        if (category.value) next.set('cat', category.value);
        if (type.value) next.set('type', type.value);

        history.replaceState(
          null,
          '',
          '/marketplace' + (next.toString() ? '?' + next : '')
        );
      };

      if (categories.length) {
        chips.hidden = false;

        chips.replaceChildren(
          ...categories.map((name) => {
            const chip = el('button', {
              type: 'button',
              'aria-pressed': 'false',
              text: name
            });

            chip.addEventListener('click', () => {
              category.value =
                category.value === name ? '' : name;

              run();
            });

            return chip;
          })
        );
      }

      ['input', 'change'].forEach((name) => {
        form.addEventListener(name, run);
      });

      form.addEventListener('reset', () => {
        setTimeout(run);
      });

      form.addEventListener('submit', (event) => {
        event.preventDefault();
      });

      run();

    }).catch(() => {
      status.textContent =
        'The product catalog could not be loaded. Please try again later.';
    });
  }

  function initFeatured() {
    const box = doc.getElementById('featured');
    const status = doc.getElementById('featured-status');

    if (!box) return;

    loadProducts().then((all) => {
      const featured = all
        .filter((p) => p.featured)
        .slice(0, 6);

      box.replaceChildren(...featured.map(productCard));

      status.textContent = featured.length
        ? ''
        : 'No featured products yet. The marketplace is being curated.';

      const categories = unique(all.map((p) => p.category));

      const chips = doc.getElementById('cat-chips');

      if (categories.length) {
        chips.hidden = false;

        chips.replaceChildren(
          ...categories.map((name) =>
            el('a', {
              href: '/marketplace?cat=' + encodeURIComponent(name),
              text: name
            })
          )
        );
      }

    }).catch(() => {
      status.textContent =
        'Featured products are unavailable right now.';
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

      data.t = Date.now() - openedAt;

      button.disabled = true;

      status.className = '';
      status.textContent = 'Sending…';

      try {
        const response = await fetch('/api/contact', {
          method: 'POST',

          headers: {
            'content-type': 'application/json'
          },

          body: JSON.stringify(data)
        });

        const result = await response.json().catch(() => ({}));

        if (response.ok && result.ok) {
          location.assign('/thank-you');
          return;
        }

        status.className = 'err';

        status.textContent =
          result.error ||
          'Sorry, your message could not be sent. Please try again later.';

      } catch (error) {
        status.className = 'err';

        status.textContent =
          'Network problem. Please check your connection and try again.';
      }

      button.disabled = false;
    });
  }

  /* ---------- Start ---------- */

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
