/* Portfolio scripts. Plain multi-page site, no dependencies. Each feature is isolated. */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  try { root.classList.add('js'); } catch (e) {}

  function safe(fn) { try { fn(); } catch (e) { /* never break other features */ } }
  function $(s, c) { try { return (c || doc).querySelector(s); } catch (e) { return null; } }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function mq(q) { try { return window.matchMedia(q); } catch (e) { return { matches: false }; } }
  function listen(m, fn) {
    if (m.addEventListener) m.addEventListener('change', fn);
    else if (m.addListener) m.addListener(fn);
  }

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
    listen(sys, function () { if (!lsGet('theme')) sync(); });
  });

  /* ---------- mobile menu and case "On this page": close on link click ---------- */
  safe(function () {
    var menus = [$('#mobile-nav'), $('.case-toc-mobile')].filter(function (d) { return d; });
    if (!menus.length) return;
    function closeD(d) { if (d && d.open) d.open = false; }
    menus.forEach(function (d) {
      d.addEventListener('click', function (ev) {
        var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
        if (a) setTimeout(function () { closeD(d); }, 0);
      });
    });
    doc.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      menus.forEach(function (d) {
        if (!d.open) return;
        d.open = false;
        var s = $('summary', d);
        if (s) { try { s.focus(); } catch (e) {} }
      });
    });
    doc.addEventListener('pointerdown', function (ev) {
      menus.forEach(function (d) { if (d.open && !d.contains(ev.target)) closeD(d); });
    }, { passive: true });
    var mnav = $('#mobile-nav');
    if (mnav) {
      window.addEventListener('resize', function () { if (window.innerWidth > 820) closeD(mnav); });
    }
  });

  /* ---------- command palette ---------- */
  safe(function () {
    var host = $('#cmdk');
    var opener = $('#cmdk-open');
    var dataEl = $('#cmdk-data');
    if (!host || !dataEl) return;
    var items = [];
    try { items = JSON.parse(dataEl.textContent || '[]') || []; } catch (e) { items = []; }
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
    function setActive(n, scroll) {
      if (rows[active]) { rows[active].classList.remove('is-active'); rows[active].setAttribute('aria-selected', 'false'); }
      active = n;
      if (rows[n]) {
        rows[n].classList.add('is-active'); rows[n].setAttribute('aria-selected', 'true');
        input.setAttribute('aria-activedescendant', rows[n].id);
        if (scroll !== false && rows[n].scrollIntoView) { try { rows[n].scrollIntoView({ block: 'nearest' }); } catch (e) {} }
      } else input.removeAttribute('aria-activedescendant');
    }
    function go(href) {
      close(false);
      if (/^https?:\/\//i.test(href) && href.indexOf(window.location.origin) !== 0) { window.open(href, '_blank', 'noopener'); return; }
      window.location.href = href;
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
    function open() {
      if (isOpen) return;
      isOpen = true;
      lastFocus = doc.activeElement;
      host.hidden = false;
      host.classList.add('is-open');
      root.classList.add('cmdk-lock');
      input.value = ''; render('');
      if (opener) opener.setAttribute('aria-expanded', 'true');
      setTimeout(function () { try { input.focus(); } catch (e) {} }, 0);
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

  /* ---------- live posts (writing page) ---------- */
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

  /* ---------- motion: header auto-hide, started after load, in idle time ---------- */
  safe(function () {
    var hdr = $('#site-header');
    if (!hdr || mq('(prefers-reduced-motion: reduce)').matches) return;
    function start() {
      var last = window.pageYOffset || 0, busy = false, mn = $('#mobile-nav');
      function upd() {
        busy = false;
        var y = window.pageYOffset || 0, d = y - last;
        if (y < 80) hdr.classList.remove('is-hid');
        else if (Math.abs(d) > 8) hdr.classList.toggle('is-hid', d > 0 && !(mn && mn.open));
        last = y;
      }
      window.addEventListener('scroll', function () { if (!busy) { busy = true; window.requestAnimationFrame(upd); } }, { passive: true });
    }
    function idle() { (window.requestIdleCallback ? window.requestIdleCallback(start) : setTimeout(start, 200)); }
    if (doc.readyState === 'complete') idle(); else window.addEventListener('load', idle);
  });

  /* pinned scene: keyboard focus on a card scrolls the page so that the card is on screen */
  safe(function () {
    var sec = $('[aria-labelledby="featured-title"]');
    if (!sec) return;
    sec.addEventListener('focusin', function (e) {
      var li = e.target.closest && e.target.closest('li'), ul = li && li.parentNode;
      if (!ul || window.getComputedStyle(ul).position !== 'sticky') return;
      var n = ul.children.length, i = Array.prototype.indexOf.call(ul.children, li);
      var top = sec.getBoundingClientRect().top + window.pageYOffset;
      window.scrollTo(0, top + (sec.offsetHeight - window.innerHeight) * (n > 1 ? i / (n - 1) : 0));
    });
  });})();
