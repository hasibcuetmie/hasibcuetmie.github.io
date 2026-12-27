/* Portfolio enhancements. Vanilla ES2018, no dependencies. Every feature is isolated. */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  try { root.classList.add('js'); } catch (e) {}

  function safe(fn) { try { fn(); } catch (e) { /* never break other features */ } }
  function $(s, c) { try { return (c || doc).querySelector(s); } catch (e) { return null; } }
  function $$(s, c) { try { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); } catch (e) { return []; } }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function mq(q) { try { return window.matchMedia(q); } catch (e) { return { matches: false, addEventListener: function () {} }; } }

  var reduced = mq('(prefers-reduced-motion: reduce)');
  function isReduced() { return !!reduced.matches; }
  var page = (doc.body && doc.body.getAttribute('data-page')) || '';
  var isHome = page === 'home';
  var raf = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : function (f) { return setTimeout(f, 16); };

  window.__portfolio = { version: '1.0.0' };

  /* ---------- helpers ---------- */
  function headerH() {
    var h = $('#site-header');
    return h ? h.offsetHeight : 64;
  }
  function cleanUrl() {
    try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
  }
  function scrollToId(id, smooth) {
    var el = id ? doc.getElementById(id) : null;
    if (!el) return false;
    var top = el.getBoundingClientRect().top + (window.pageYOffset || 0) - headerH() + 1;
    if (id === 'top') top = 0;
    try {
      window.scrollTo({ top: Math.max(0, top), behavior: smooth && !isReduced() ? 'smooth' : 'auto' });
    } catch (e) { window.scrollTo(0, Math.max(0, top)); }
    return true;
  }

  /* ---------- reveal on scroll ---------- */
  safe(function () {
    var els = $$('[data-reveal]');
    if (!els.length) return;
    els.forEach(function (el) {
      var d = parseInt(el.getAttribute('data-delay'), 10);
      if (d > 0) el.style.transitionDelay = d + 'ms';
    });
    function showAll() { els.forEach(function (el) { el.classList.add('is-in'); }); }
    if (isReduced() || !('IntersectionObserver' in window)) { showAll(); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (el) { io.observe(el); });
    // Safety net: if something stays hidden for long, show it.
    setTimeout(function () {
      els.forEach(function (el) {
        if (!el.classList.contains('is-in') && el.getBoundingClientRect().top < window.innerHeight) el.classList.add('is-in');
      });
    }, 2500);
  });

  /* ---------- count up ---------- */
  safe(function () {
    var els = $$('[data-count]');
    if (!els.length) return;
    function prep(el) {
      var orig = el.textContent;
      var raw = el.getAttribute('data-count') || '';
      var target = parseFloat(String(raw).replace(/,/g, ''));
      if (!isFinite(target)) return null;
      var m = /^(\D*)([\d,]*\.?\d+)(.*)$/.exec(orig.trim());
      var prefix = el.getAttribute('data-count-prefix');
      var suffix = el.getAttribute('data-count-suffix');
      if (!prefix && m && m[1]) prefix = m[1];
      if (!suffix && m && m[3] && /^[^\d]*$/.test(m[3]) && m[3].length < 6) suffix = m[3];
      var dec = (String(raw).split('.')[1] || '').length;
      return {
        orig: orig, target: target, prefix: prefix || '', suffix: suffix || '', dec: dec,
        sep: /,/.test(orig) || /,/.test(raw) || target >= 10000
      };
    }
    function fmt(v, s) {
      var n = s.dec ? v.toFixed(s.dec) : String(Math.round(v));
      if (s.sep) {
        var parts = n.split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        n = parts.join('.');
      }
      return s.prefix + n + s.suffix;
    }
    function run(el) {
      var s = prep(el);
      if (!s) return;
      if (isReduced()) { el.textContent = s.orig; return; }
      var dur = 1200, t0 = null;
      function step(ts) {
        if (t0 === null) t0 = ts;
        var p = Math.min(1, (ts - t0) / dur);
        var e = 1 - Math.pow(1 - p, 3);
        if (p < 1) { el.textContent = fmt(s.target * e, s); raf(step); }
        else { el.textContent = s.orig; }
      }
      el.textContent = fmt(0, s);
      raf(step);
    }
    if (isReduced() || !('IntersectionObserver' in window)) return; // static text already final
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { io.unobserve(en.target); safe(function () { run(en.target); }); }
      });
    }, { threshold: 0.4 });
    els.forEach(function (el) { io.observe(el); });
  });

  /* ---------- scroll progress, header state, scrollspy ---------- */
  safe(function () {
    var bar = $('#progress i');
    var header = $('#site-header');
    var links = $$('#site-nav [data-nav]');
    var items = [];
    if (isHome) {
      var seen = {};
      links.forEach(function (a) {
        var id = a.getAttribute('data-nav');
        if (!id || seen[id]) return;
        var sec = doc.getElementById(id);
        if (sec) { seen[id] = 1; items.push({ id: id, el: sec }); }
      });
    }
    var current = null, ticking = false;
    function update() {
      ticking = false;
      var y = window.pageYOffset || root.scrollTop || 0;
      var max = Math.max(1, (root.scrollHeight || 1) - window.innerHeight);
      if (bar) bar.style.width = Math.min(100, Math.max(0, (y / max) * 100)).toFixed(2) + '%';
      if (header) header.classList.toggle('is-scrolled', y > 8);
      if (isHome && items.length) {
        var act = null, best = -Infinity, line = headerH() + window.innerHeight * 0.25;
        for (var i = 0; i < items.length; i++) {
          var tp = items[i].el.getBoundingClientRect().top;
          if (tp <= line && tp > best) { best = tp; act = items[i].id; }
        }
        if (y + window.innerHeight >= (root.scrollHeight || 0) - 4) {
          var lastEl = null, lastTop = -Infinity;
          items.forEach(function (it) { var t2 = it.el.getBoundingClientRect().top; if (t2 > lastTop) { lastTop = t2; lastEl = it; } });
          if (lastEl) act = lastEl.id;
        }
        if (act !== current) {
          current = act;
          links.forEach(function (a) {
            if (a.getAttribute('data-nav') === act) a.setAttribute('aria-current', 'true');
            else a.removeAttribute('aria-current');
          });
        }
      }
    }
    function onScroll() { if (!ticking) { ticking = true; raf(update); } }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('load', onScroll);
    update();
  });

  /* ---------- smooth in-page navigation, no hash left ---------- */
  safe(function () {
    doc.addEventListener('click', function (ev) {
      safe(function () {
        if (ev.defaultPrevented || ev.button > 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        var a = ev.target && ev.target.closest ? ev.target.closest('[data-nav]') : null;
        if (!a || !isHome) return; // on other pages the href (/#id) navigates normally
        var id = a.getAttribute('data-nav');
        if (!doc.getElementById(id)) return;
        ev.preventDefault();
        scrollToId(id, true);
        cleanUrl();
        var t = doc.getElementById(id);
        if (t) { if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1'); try { t.focus({ preventScroll: true }); } catch (e) {} }
      });
    });
    function fromHash() {
      var h = (window.location.hash || '').replace(/^#/, '');
      if (!h) return;
      var id; try { id = decodeURIComponent(h); } catch (e) { id = h; }
      if (!doc.getElementById(id)) return;
      scrollToId(id, false);
      setTimeout(function () { scrollToId(id, false); cleanUrl(); }, 350);
      cleanUrl();
    }
    if (isHome) {
      if (window.location.hash) {
        if (doc.readyState === 'complete') fromHash();
        else window.addEventListener('load', fromHash);
      }
      window.addEventListener('hashchange', fromHash);
    }
  });

  /* ---------- work filters ---------- */
  safe(function () {
    var group = $('.work-filters');
    var grid = $('#work-grid') || $('.work-index');
    if (!group || !grid) return;
    var chips = $$('[data-filter]', group);
    var cards = $$('.work-row, .work-card', grid);
    var live = doc.createElement('div');
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    live.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0';
    group.parentNode.insertBefore(live, group.nextSibling);
    var timers = new Map();
    function setCard(card, show, animate) {
      var t = timers.get(card);
      if (t) { clearTimeout(t); timers.delete(card); }
      if (show) {
        card.hidden = false;
        if (animate) { void card.offsetWidth; }
        card.classList.remove('is-hidden');
      } else if (animate) {
        card.classList.add('is-hidden');
        timers.set(card, setTimeout(function () { card.hidden = true; timers.delete(card); }, 300));
      } else {
        card.classList.add('is-hidden');
        card.hidden = true;
      }
    }
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        safe(function () {
          var f = chip.getAttribute('data-filter') || 'all';
          var animate = !isReduced();
          chips.forEach(function (c) {
            var on = c === chip;
            c.classList.toggle('is-active', on);
            c.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
          var n = 0;
          cards.forEach(function (card) {
            var tags = (card.getAttribute('data-tags') || '').split(/\s+/);
            var match = f === 'all' || tags.indexOf(f) !== -1;
            if (match) { n++; card.classList.add('is-in'); }
            setCard(card, match, animate);
          });
          var label = (chip.textContent || '').trim();
          live.textContent = f === 'all'
            ? 'Showing all ' + n + ' projects'
            : 'Showing ' + n + (n === 1 ? ' project' : ' projects') + ' for ' + label;
        });
      });
    });
  });

  /* ---------- theme toggle ---------- */
  safe(function () {
    var btn = $('#theme-toggle');
    if (!btn) return;
    var sys = mq('(prefers-color-scheme: dark)');
    function isDark() {
      var t = root.getAttribute('data-theme');
      if (t === 'dark') return true;
      if (t === 'light') return false;
      return !!sys.matches;
    }
    function sync() {
      var d = isDark();
      btn.setAttribute('aria-pressed', d ? 'true' : 'false');
      btn.classList.toggle('is-dark', d);
    }
    btn.addEventListener('click', function () {
      safe(function () {
        var next = isDark() ? 'light' : 'dark';
        root.setAttribute('data-theme', next);
        lsSet('theme', next);
        sync();
      });
    });
    var stored = lsGet('theme');
    if (stored === 'dark' || stored === 'light') root.setAttribute('data-theme', stored);
    sync();
    var onSys = function () { if (!lsGet('theme')) sync(); };
    if (sys.addEventListener) sys.addEventListener('change', onSys);
    else if (sys.addListener) sys.addListener(onSys);
  });

  /* ---------- command palette ---------- */
  safe(function () {
    var host = $('#cmdk');
    var opener = $('#cmdk-open');
    var dataEl = $('#cmdk-data');
    if (!host) return;
    var items = [];
    try { items = JSON.parse(dataEl ? dataEl.textContent : '[]') || []; } catch (e) { items = []; }
    items = items.filter(function (i) { return i && i.label && i.href; });
    if (!items.length) return;

    var backdrop = doc.createElement('div'); backdrop.className = 'cmdk-backdrop';
    var panel = doc.createElement('div'); panel.className = 'cmdk-panel';
    var search = doc.createElement('div'); search.className = 'cmdk-search';
    var input = doc.createElement('input');
    input.className = 'cmdk-input'; input.type = 'text'; input.id = 'cmdk-input';
    input.setAttribute('placeholder', 'Search pages and projects');
    input.setAttribute('aria-label', 'Search pages and projects');
    input.setAttribute('autocomplete', 'off'); input.setAttribute('autocapitalize', 'off');
    input.setAttribute('spellcheck', 'false');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-controls', 'cmdk-list');
    input.setAttribute('aria-autocomplete', 'list');
    var closeBtn = doc.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'cmdk-close'; closeBtn.textContent = 'Esc';
    closeBtn.setAttribute('aria-label', 'Close quick search');
    search.appendChild(input); search.appendChild(closeBtn);
    var list = doc.createElement('ul');
    list.className = 'cmdk-list'; list.id = 'cmdk-list'; list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Results');
    var empty = doc.createElement('p'); empty.className = 'cmdk-empty'; empty.hidden = true;
    empty.textContent = 'No matches'; empty.setAttribute('role', 'status');
    var foot = doc.createElement('p'); foot.className = 'cmdk-foot'; foot.setAttribute('aria-hidden', 'true');
    foot.textContent = 'Up and down to move, Enter to open, Esc to close';
    panel.appendChild(search); panel.appendChild(list); panel.appendChild(empty); panel.appendChild(foot);
    host.appendChild(backdrop); host.appendChild(panel);

    var rows = [], active = -1, lastFocus = null, isOpen = false;

    function score(q, text) {
      text = text.toLowerCase();
      var idx = text.indexOf(q);
      if (idx !== -1) return 1000 - idx - text.length * 0.1 + (idx === 0 ? 50 : 0);
      var ti = 0, s = 0, last = -2;
      for (var i = 0; i < q.length; i++) {
        var c = q.charAt(i);
        if (c === ' ') continue;
        var f = text.indexOf(c, ti);
        if (f === -1) return 0;
        s += (f === last + 1) ? 5 : 1;
        last = f; ti = f + 1;
      }
      return s;
    }
    function render(q) {
      q = (q || '').toLowerCase().trim();
      var res = items.map(function (it, i) { return { it: it, i: i, s: q ? Math.max(score(q, it.label), score(q, it.label + ' ' + (it.group || '')) * 0.5) : 1 }; })
        .filter(function (r) { return r.s > 0; });
      if (q) res.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
      var order = [];
      res.forEach(function (r) { var g = r.it.group || ''; if (order.indexOf(g) === -1) order.push(g); });
      list.textContent = ''; rows = [];
      order.forEach(function (g) {
        if (g) {
          var h = doc.createElement('li');
          h.className = 'cmdk-group'; h.setAttribute('role', 'presentation'); h.textContent = g;
          list.appendChild(h);
        }
        res.forEach(function (r) {
          if ((r.it.group || '') !== g) return;
          var li = doc.createElement('li');
          li.className = 'cmdk-item'; li.setAttribute('role', 'option');
          li.id = 'cmdk-opt-' + rows.length; li.setAttribute('aria-selected', 'false');
          li.textContent = r.it.label;
          li.__href = r.it.href;
          li.addEventListener('mousemove', function () { var k = rows.indexOf(li); if (k !== active) setActive(k, false); });
          li.addEventListener('click', function () { go(li.__href); });
          list.appendChild(li); rows.push(li);
        });
      });
      empty.hidden = rows.length > 0;
      setActive(rows.length ? 0 : -1, false);
    }
    function setActive(n, scroll) {
      if (rows[active]) { rows[active].classList.remove('is-active'); rows[active].setAttribute('aria-selected', 'false'); }
      active = n;
      if (rows[n]) {
        rows[n].classList.add('is-active'); rows[n].setAttribute('aria-selected', 'true');
        input.setAttribute('aria-activedescendant', rows[n].id);
        if (scroll !== false && rows[n].scrollIntoView) { try { rows[n].scrollIntoView({ block: 'nearest' }); } catch (e) {} }
      } else input.removeAttribute('aria-activedescendant');
    }
    function open() {
      if (isOpen) return;
      isOpen = true;
      lastFocus = doc.activeElement;
      host.hidden = false;
      host.classList.add('is-open');
      root.classList.add('cmdk-lock');
      input.value = ''; render('');
      if (opener) opener.setAttribute('aria-expanded', 'true');
      raf(function () { try { input.focus(); } catch (e) {} });
    }
    function close(restore) {
      if (!isOpen) return;
      isOpen = false;
      host.hidden = true;
      host.classList.remove('is-open');
      root.classList.remove('cmdk-lock');
      if (opener) opener.setAttribute('aria-expanded', 'false');
      if (restore !== false && lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    }
    function go(href) {
      close(false);
      var m = /^\/?#(.+)$/.exec(href);
      if (m && isHome && doc.getElementById(m[1])) { scrollToId(m[1], true); cleanUrl(); return; }
      if (/^\/$/.test(href) && isHome && (window.location.pathname === '/' )) { window.scrollTo({ top: 0, behavior: isReduced() ? 'auto' : 'smooth' }); return; }
      if (/^https?:\/\//i.test(href) && href.indexOf(window.location.origin) !== 0) { window.open(href, '_blank', 'noopener'); return; }
      window.location.href = href;
    }
    input.addEventListener('input', function () { render(input.value); });
    closeBtn.addEventListener('click', function () { close(); });
    backdrop.addEventListener('click', function () { close(); });
    if (opener) opener.addEventListener('click', function (e) { e.preventDefault(); open(); });
    doc.addEventListener('keydown', function (e) {
      safe(function () {
        var k = e.key;
        if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === 'k' || k === 'K')) {
          e.preventDefault();
          if (isOpen) close(); else open();
          return;
        }
        if (!isOpen) return;
        if (k === 'Escape') { e.preventDefault(); close(); }
        else if (k === 'ArrowDown') { e.preventDefault(); if (rows.length) setActive((active + 1) % rows.length); }
        else if (k === 'ArrowUp') { e.preventDefault(); if (rows.length) setActive((active - 1 + rows.length) % rows.length); }
        else if (k === 'Home' && doc.activeElement === input && false) { /* keep native caret behaviour */ }
        else if (k === 'Enter') { if (rows[active]) { e.preventDefault(); go(rows[active].__href); } }
        else if (k === 'Tab') {
          var f = [input, closeBtn];
          var i = f.indexOf(doc.activeElement);
          e.preventDefault();
          var n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === -1 || i === f.length - 1 ? 0 : i + 1);
          f[n].focus();
        }
      });
    });
    doc.addEventListener('focusin', function (e) {
      if (isOpen && !host.contains(e.target)) { try { input.focus(); } catch (x) {} }
    });
  });

  /* ---------- work preview (fine pointers only) ---------- */
  safe(function () {
    var aside = $('#work-preview');
    var rows = $$('.work-index .work-row');
    if (!aside || !rows.length) return;
    if (!mq('(hover: hover) and (pointer: fine)').matches) { aside.hidden = true; return; }
    var kicker = $('.preview-kicker', aside), title = $('.preview-title', aside);
    var blocks = $$('.preview-block', aside);
    var cur = null, tm = null;
    function fill(row) {
      if (title) title.textContent = row.getAttribute('data-preview-title') || '';
      if (kicker && row.hasAttribute('data-preview-kicker')) kicker.textContent = row.getAttribute('data-preview-kicker');
      var vals = [row.getAttribute('data-preview-problem'), row.getAttribute('data-preview-role'), row.getAttribute('data-preview-outcome')];
      blocks.forEach(function (b, i) {
        var p = $('p', b); if (p) p.textContent = vals[i] || '';
        b.hidden = !vals[i];
      });
      rows.forEach(function (r) { r.classList.toggle('is-previewed', r === row); });
    }
    function show(row) {
      if (!row || row === cur || row.hidden) return;
      cur = row;
      clearTimeout(tm);
      if (isReduced()) { fill(row); return; }
      aside.classList.add('is-swapping');
      tm = setTimeout(function () { fill(row); aside.classList.remove('is-swapping'); }, 110);
    }
    aside.hidden = false; aside.classList.add('is-ready');
    rows.forEach(function (r) {
      r.addEventListener('mouseenter', function () { show(r); });
      r.addEventListener('focusin', function () { show(r); });
    });
    var first = rows.filter(function (r) { return !r.hidden; })[0] || rows[0];
    cur = first; fill(first);
    // keep preview valid when filters hide the previewed row
    var group = $('.work-filters');
    if (group) group.addEventListener('click', function () {
      setTimeout(function () {
        var v = rows.filter(function (r) { return !r.hidden && !r.classList.contains('is-hidden'); })[0];
        if (v && v !== cur) { cur = null; show(v); }
      }, 340);
    });
  });

  /* ---------- approach rail fill ---------- */
  safe(function () {
    var sec = $('.approach');
    if (!sec) return;
    var tick = false;
    function upd() {
      tick = false;
      var r = sec.getBoundingClientRect(), vh = window.innerHeight || 1;
      var start = vh * 0.6;
      var p = (start - r.top) / Math.max(1, r.height);
      sec.style.setProperty('--fill', Math.min(1, Math.max(0, p)).toFixed(3));
    }
    function on() { if (!tick) { tick = true; raf(upd); } }
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on, { passive: true });
    upd();
  });

  /* ---------- expertise: single-open accordion on desktop ---------- */
  safe(function () {
    var groups = $$('details.expertise-group');
    if (groups.length < 2) return;
    groups.forEach(function (g) {
      g.addEventListener('toggle', function () {
        if (!g.open || !mq('(min-width: 900px)').matches) return;
        groups.forEach(function (o) { if (o !== g && o.open) o.open = false; });
      });
    });
  });

  /* ---------- case page table of contents: smooth, no hash ---------- */
  safe(function () {
    doc.addEventListener('click', function (ev) {
      safe(function () {
        if (ev.defaultPrevented || ev.button > 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        var a = ev.target && ev.target.closest ? ev.target.closest('.case-toc a[href^="#"]') : null;
        if (!a) return;
        var id = a.getAttribute('href').slice(1);
        if (!doc.getElementById(id)) return;
        ev.preventDefault();
        scrollToId(id, true); cleanUrl();
      });
    });
  });
  /* ---------- mobile: nav drawer, toc, filter chip scroll ---------- */
  safe(function () {
    var mnav = $('#mobile-nav');
    var toc = $('.case-toc-mobile');
    function sum(d) { return d ? $('summary', d) : null; }
    function closeD(d, refocus) {
      if (d && d.open) { d.open = false; if (refocus) { var s = sum(d); if (s) { try { s.focus(); } catch (e) {} } } }
    }
    [mnav, toc].forEach(function (d) {
      if (!d) return;
      d.addEventListener('click', function (ev) {
        var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
        if (a) setTimeout(function () { closeD(d, false); }, 0);
      });
    });
    doc.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      [mnav, toc].forEach(function (d) { if (d && d.open) closeD(d, true); });
    });
    doc.addEventListener('pointerdown', function (ev) {
      [mnav, toc].forEach(function (d) { if (d && d.open && !d.contains(ev.target)) closeD(d, false); });
    }, { passive: true });
    var wide = mq('(min-width: 821px)');
    var onW = function () { if (wide.matches) closeD(mnav, false); };
    if (wide.addEventListener) wide.addEventListener('change', onW); else if (wide.addListener) wide.addListener(onW);
    window.addEventListener('resize', function () { if (window.innerWidth > 820) closeD(mnav, false); }, { passive: true });

    var group = $('.work-filters');
    if (group) group.addEventListener('click', function (ev) {
      var chip = ev.target && ev.target.closest ? ev.target.closest('[data-filter]') : null;
      if (!chip || group.scrollWidth <= group.clientWidth) return;
      var left = group.scrollLeft + chip.getBoundingClientRect().left - group.getBoundingClientRect().left - (group.clientWidth - chip.offsetWidth) / 2;
      try { group.scrollTo({ left: Math.max(0, left), behavior: isReduced() ? 'auto' : 'smooth' }); } catch (e) { group.scrollLeft = left; }
    });
  });
  /* ---------- live posts ---------- */
  safe(function () {
    var ul = $('#post-list');
    var cfg = window.__CFG;
    if (!ul || !cfg || !cfg.url || !cfg.key || !window.fetch) return;
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { try { if (ctrl) ctrl.abort(); } catch (e) {} }, 6000);
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var url = String(cfg.url).replace(/\/+$/, '') + '/rest/v1/blog_posts?select=title,external_url,published_at,published&order=published_at.desc.nullslast';
    window.fetch(url, {
      method: 'GET',
      headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key },
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('bad status');
      return r.json();
    }).then(function (rows) {
      if (!Array.isArray(rows)) return;
      var frag = doc.createDocumentFragment(), n = 0;
      rows.forEach(function (p) {
        if (!p || p.published === false || !p.title) return;
        var href = String(p.external_url || '');
        if (!/^https?:\/\//i.test(href)) return;
        var li = doc.createElement('li'); li.className = 'post';
        var a = doc.createElement('a');
        a.href = href; a.target = '_blank'; a.rel = 'noopener';
        if (p.published_at) {
          var d = new Date(p.published_at);
          if (!isNaN(d.getTime())) {
            var t = doc.createElement('time');
            t.setAttribute('datetime', String(p.published_at).slice(0, 10));
            t.textContent = months[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
            a.appendChild(t);
          }
        }
        var s = doc.createElement('span'); s.className = 'post-title'; s.textContent = String(p.title);
        var go = doc.createElement('span'); go.className = 'post-go'; go.setAttribute('aria-hidden', 'true');
        go.textContent = /linkedin\.com/i.test(href) ? 'LinkedIn ↗' : 'Read ↗';
        a.appendChild(s); a.appendChild(go); li.appendChild(a); frag.appendChild(li); n++;
      });
      if (n > 0) { ul.textContent = ''; ul.appendChild(frag); }
    }).catch(function () { clearTimeout(timer); /* keep static list */ });
  });

  /* ---------- contact form ---------- */
  safe(function () {
    var form = $('#contact-form');
    if (!form) return;
    var status = $('#form-status');
    var btn = $('button[type="submit"]', form);
    var sending = false;
    var MSG_OK = "Message sent. I'll get back to you soon.";
    var MSG_RATE = 'You have already sent a message in the last hour. Please try again later.';
    var MSG_ERR = 'Could not send the message. Please email me instead.';
    function setStatus(text, state) {
      if (!status) return;
      status.textContent = text || '';
      if (state) status.setAttribute('data-state', state); else status.removeAttribute('data-state');
      status.classList.toggle('is-success', state === 'success');
      status.classList.toggle('is-error', state === 'error');
    }
    function field(n) { return form.elements[n] || null; }
    function errEl(f) {
      var id = 'err-' + f.name, e = doc.getElementById(id);
      if (!e) {
        e = doc.createElement('p'); e.id = id; e.className = 'field-error';
        f.parentNode.appendChild(e);
      }
      return e;
    }
    function setErr(f, msg) {
      var e = errEl(f);
      if (msg) {
        e.textContent = msg; e.hidden = false;
        f.setAttribute('aria-invalid', 'true'); f.setAttribute('aria-describedby', e.id);
        f.classList.add('is-invalid');
      } else {
        e.textContent = ''; e.hidden = true;
        f.removeAttribute('aria-invalid'); f.removeAttribute('aria-describedby');
        f.classList.remove('is-invalid');
      }
    }
    function validate() {
      var bad = [];
      var n = field('name'), em = field('email'), m = field('message');
      var nv = n ? n.value.trim() : '', ev = em ? em.value.trim() : '', mv = m ? m.value.trim() : '';
      if (n) { if (nv.length < 2) { setErr(n, 'Please enter your name.'); bad.push(n); } else setErr(n, ''); }
      if (em) {
        if (!ev) { setErr(em, 'Please enter your email address.'); bad.push(em); }
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(ev)) { setErr(em, 'Please enter a valid email address.'); bad.push(em); }
        else setErr(em, '');
      }
      if (m) { if (mv.length < 10) { setErr(m, 'Please write a message of at least 10 characters.'); bad.push(m); } else setErr(m, ''); }
      return { bad: bad, name: nv, email: ev, message: mv };
    }
    ['name', 'email', 'message'].forEach(function (k) {
      var f = field(k);
      if (f) f.addEventListener('input', function () { if (f.getAttribute('aria-invalid')) setErr(f, ''); });
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      safe(function () {
        if (sending) return;
        setStatus('', null);
        var hp = field('company');
        var v = validate();
        if (v.bad.length) {
          setStatus('Please fix the highlighted fields.', 'error');
          try { v.bad[0].focus(); } catch (e) {}
          return;
        }
        if (hp && String(hp.value || '').trim() !== '') { // bot: fake success, send nothing
          setStatus(MSG_OK, 'success');
          form.reset();
          return;
        }
        var cfg = window.__CFG;
        if (!cfg || !cfg.url || !cfg.key || !window.fetch) { setStatus(MSG_ERR, 'error'); return; }
        sending = true;
        var label = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = 'Sending...'; }
        var ctrl = window.AbortController ? new AbortController() : null;
        var timer = setTimeout(function () { try { if (ctrl) ctrl.abort(); } catch (e) {} }, 15000);
        function done() {
          clearTimeout(timer); sending = false;
          if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = label; }
        }
        window.fetch(String(cfg.url).replace(/\/+$/, '') + '/rest/v1/contact_submissions', {
          method: 'POST',
          headers: {
            apikey: cfg.key,
            Authorization: 'Bearer ' + cfg.key,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal'
          },
          body: JSON.stringify([{ name: v.name, email: v.email, message: v.message }]),
          signal: ctrl ? ctrl.signal : undefined
        }).then(function (r) {
          if (r.ok) { done(); setStatus(MSG_OK, 'success'); form.reset(); return; }
          return r.text().then(function (t) { return t; }, function () { return ''; }).then(function (t) {
            done();
            setStatus(r.status === 429 || /too many/i.test(t || '') ? MSG_RATE : MSG_ERR, 'error');
          });
        }).catch(function () { done(); setStatus(MSG_ERR, 'error'); });
      });
    });
  });
})();





