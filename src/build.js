'use strict';
// Static site builder v2: data.json (+ case.json, content2.json, seo.json) + cfg.json -> dist/*.html, sitemap.xml, robots.txt, 404.html
// Usage: node src/build.js [--source=files|db] [--out=<dir>] [--static-from=<dir>] [--wait]
//   --source=db   read published documents from Supabase (also PF_SOURCE=db); fails the build (exit 1, output untouched) if unavailable
//   --out=<dir>   output directory (default dist). Static assets are never overwritten; use --static-from=<dir> to copy them in.
//   --wait        files mode only: poll up to 12 min for case.json and content2.json
const fs = require('fs');
const path = require('path');
const { load } = require('./content-source');

const ROOT = path.resolve(__dirname, '..');
const argVal = (n) => { const h = process.argv.find((a) => a.startsWith('--' + n + '=')); return h ? h.slice(n.length + 3) : null; };
const DIST = path.resolve(process.cwd(), argVal('out') || 'dist');
const STATIC_FROM = argVal('static-from') ? path.resolve(process.cwd(), argVal('static-from')) : null;
const SITE = 'https://hasibcuetmie.github.io';

main().catch((e) => { console.error('BUILD FAILED, output left untouched:', e && e.message ? e.message : e); process.exit(1); });

async function main() {
const src = await load({ root: ROOT, argv: process.argv });
const data = src.data, cfg = src.cfg, seo = src.seo || {}, caseJson = src.caseJson, c2 = src.c2;
const seoHome = seo.home || {};
const seoProj = seo.projects || {};
const caseBy = (caseJson && (caseJson.projects || caseJson)) || {};

const S = data.settings || {};
const sec = (k) => (data.sections || []).find((s) => s.section_key === k) || { content: {} };
const C = (k) => sec(k).content || {};
const NAME = S.full_name || 'Md Hasibul Hossain';
const EMAIL = S.email || '';
const LINKEDIN = S.linkedin_url || '';
const GITHUB = S.github_url || '';
const LOCATION = S.location || 'Dhaka, Bangladesh';
const OG_IMAGE = SITE + '/og.png';
// db mode: newest document updated_at, so unchanged content gives byte-identical pages; files mode: today (as before)
const TODAY = src.lastmod || new Date().toISOString().slice(0, 10);
// Structured data wants a full date-time with a timezone (Google flags a bare date). Dhaka is UTC+6.
const ISO_DT = (d) => (/T/.test(String(d)) ? String(d) : String(d) + 'T00:00:00+06:00');
const YEAR = new Date().getFullYear();

// ---------- helpers ----------
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const noDash = (s) => String(s).replace(/—/g, ', ');
const slugify = (t) => String(t).toLowerCase().replace(/&/g, '').replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
const stripTags = (s) => String(s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const clip = (s, n) => {
  s = String(s).replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s;
  let c = s.slice(0, n - 1);
  const i = c.lastIndexOf(' ');
  if (i > n * 0.6) c = c.slice(0, i);
  return c.replace(/[ ,;:.\-]+$/, '') + '…';
};
const firstSentence = (s) => {
  const m = String(s).match(/^.*?[.!?](?=\s|$)/);
  return (m ? m[0] : String(s)).trim();
};
// never print RFP or UAT item counts
const BAD = /RFP|\b\d[\d,]*\s+(?:items?|of\s+\d[\d,]*)[^.]*UAT|UAT[^.]*\b\d[\d,]*\s+items?|\bUAT[- ]signed[- ]off[^.]*\d/i;
const scrub = (s) => {
  if (s == null) return '';
  return String(s).split(/(?<=[.!?])\s+/).filter((x) => !BAD.test(x)).join(' ').trim();
};
const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []).map((v) => (typeof v === 'string' ? scrub(v) : v)).filter(Boolean);
const jsonLd = (o) => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, '\\u003c') + '</script>';
const tagsUl = (a, cls) => (a && a.length ? '<ul class="' + (cls || 'tags') + '">' + a.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul>' : '');
const plainUl = (a, cls) => (a && a.length ? '<ul class="' + (cls || 'plain') + '">' + a.map((t) => '<li>' + md(t) + '</li>').join('') + '</ul>' : '');
const monthYear = (iso) => {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
};
// trusted seo html: only <em class="accent"> survives, all else escaped
const trustedAccent = (raw) => String(raw).split(/(<em class="accent">|<\/em>)/).map((p) => (p === '<em class="accent">' || p === '</em>' ? p : esc(p))).join('');
const num2 = (n) => (n < 10 ? '0' : '') + n;

// ---------- projects ----------
const FILTERS = [['all', 'All'], ['banking', 'Digital banking'], ['payments', 'Payments and remittance'], ['lending', 'Lending'], ['health', 'Health'], ['ai', 'AI and automation'], ['product', 'Product definition']];
function deriveTags(p) {
  const t = p.title.toLowerCase();
  const tagText = (p.tags || []).join(' ').toLowerCase();
  const f = new Set();
  if (/digital banking|audit/.test(t)) f.add('banking');
  if (/remittance|payout/.test(t)) f.add('payments');
  if (/credit-based|ride-share/.test(t) || /digital lending/.test(tagText)) f.add('lending');
  if (/health|saastho/.test(t)) f.add('health');
  if (/ai recruitment|ride-share|audit/.test(t)) f.add('ai');
  if (/aml|project management saas/.test(t) || /product|founder/i.test(p.role || '')) f.add('product');
  if (!f.size) {
    if (/banking/.test(tagText)) f.add('banking');
    if (/payments|remittance|wallet/.test(tagText)) f.add('payments');
    if (/health/.test(tagText)) f.add('health');
    if (/\bai\b|automation/.test(tagText)) f.add('ai');
  }
  return Array.from(f);
}
const MONTHS = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;
const STOP = /^(and|in|with|was|were|the|of|to|for|by|a|an|at|on|from|is|are|but|that|which)$/i;
function extractMetric(p) {
  const text = scrub(p.impact);
  const re = /(\d[\d,]*(?:\.\d+)?(?:\+|%)(?:\s+of\s+\d[\d,]*)?|\d{1,3}(?:,\d{3})+\+?)((?:\s+[A-Za-z][A-Za-z\/\-]*){1,4})/g;
  let m;
  while ((m = re.exec(text))) {
    let words = m[2].trim().split(/\s+/);
    if (MONTHS.test(words[0])) continue;
    while (words.length && STOP.test(words[words.length - 1])) words.pop();
    if (words.length) return { num: m[1], label: words.join(' ') };
  }
  if (p.users) return { num: p.users, label: 'users' };
  return { num: String(p.year || ''), label: String(p.role || '').toLowerCase() };
}
const projects = (C('projects').projects || []).filter((p) => !p.hidden).map((p) => {
  const slug = slugify(p.title);
  const cs = caseBy[slug] || {};
  const s = seoProj[slug] || {};
  const q = Object.assign({}, p, { slug, url: '/work-' + slug, abs: SITE + '/work-' + slug, cs, seo: s });
  q.problem = scrub(p.problem); q.solution = scrub(p.solution); q.impact = scrub(p.impact);
  q.contributions = arr(p.contributions);
  q.filters = deriveTags(p);
  const ex = extractMetric(q);
  q.metricNum = s.metric || ex.num;
  q.metricLabel = s.metricLabel || ex.label;
  q.metric = (q.metricNum + ' ' + q.metricLabel).trim();
  q.h1 = s.h1 || p.title;
  q.pageTitle = clip(s.title || (p.title.length + 13 <= 60 ? p.title + ' | Case Study' : p.title), 60);
  q.desc = clip(s.description || (firstSentence(q.problem) + ' ' + firstSentence(q.impact)), 155);
  q.keywords = (s.keywords && s.keywords.length ? s.keywords : (p.tags || []).concat([p.role])).filter(Boolean);
  return q;
});

// ---------- chrome ----------
const NAV = [['work', 'Work', '/work'], ['about', 'How I work', '/about'], ['experience', 'Experience', '/experience'], ['certifications', 'Certifications', '/certifications'], ['writing', 'Writing', '/writing'], ['contact', 'Contact', '/contact']];
const ICON = '<svg class="icon-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="icon-moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

const AVATAR = '<svg class="brand-avatar" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="34" height="34" aria-hidden="true" focusable="false"><g><rect width="64" height="64" fill="#dbe7ee"/><rect x="25" y="44" width="14" height="12" rx="3" fill="#dba98a"/><path d="M4 66C5 55 14 52 25 50.5L32 56l7-5.5C50 52 59 55 60 66Z" fill="#a8cadb"/><path d="M25 50.5L32 58l-4.5 3.2-6.4-8.2Zm14 0L32 58l4.5 3.2 6.4-8.2Z" fill="#c4dce9" stroke="#8db3c7" stroke-width=".6" stroke-linejoin="round"/><ellipse cx="17.6" cy="31" rx="1.9" ry="3.3" fill="#e3b394"/><ellipse cx="46.4" cy="31" rx="1.9" ry="3.3" fill="#e3b394"/><ellipse cx="32" cy="30.5" rx="14.4" ry="16.2" fill="#efc3a4"/><path d="M20 36c.6 6 3 10 7 12.4M44 36c-.6 6-3 10-7 12.4" fill="none" stroke="#e3b090" stroke-width="2" stroke-linecap="round" opacity=".55"/><path d="M17.4 31C14.8 18 20.4 7.2 31 6.2c11.6-1 18.6 7.4 15.8 24.8-.4-4.8-1.6-8.6-4-10.6-1.2-1.8-3.6-2.6-6.2-2.8-5-.4-10.2.2-13.2 2-2.4 1.6-4 5.4-5.6 11.4Z" fill="#171514"/><path d="M24 14.4c3.6-2.8 9.4-3.6 14.2-2.4M21 19c3-3.2 9.6-4.8 16.4-3.6M28.6 10c3.6-.8 7.4-.2 10.2 1.6" fill="none" stroke="#3a3532" stroke-width="1.1" stroke-linecap="round"/><path d="M17.8 30C17.4 41 20.8 50 32 53.2c11.2-3.2 14.6-12.2 14.2-23.2-1 5.4-3.8 8-7.8 8.6-2.4-1.5-10.4-1.5-12.8 0-4-.6-6.8-3.2-7.8-8.6Z" fill="#1b1817"/><path d="M26 46.6c2 1.4 4 1.8 6 1.8M36 46.2c1.4-.4 2.6-1 3.6-1.8" fill="none" stroke="#4a4543" stroke-width=".9" stroke-linecap="round" opacity=".8"/><ellipse cx="32" cy="41.8" rx="3.7" ry="1.15" fill="#cf8b84"/><path d="M22.6 25.4c2.4-1.8 5-2 7.2-.7M34.2 24.7c2.2-1.3 4.8-1.1 7.2.7" fill="none" stroke="#171514" stroke-width="2.1" stroke-linecap="round"/><path d="M24.4 28.9c1.5-1.4 3.7-1.4 5.2 0-1.5 1.1-3.7 1.1-5.2 0Zm10 0c1.5-1.4 3.7-1.4 5.2 0-1.5 1.1-3.7 1.1-5.2 0Z" fill="#2a1d17"/><path d="M32 29.8v4.8c-1.2.9-.6 1.7.1 1.9h2" fill="none" stroke="#d7a283" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
const MENU_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
const FONTS_INLINE = (() => { try { const fs_ = require('fs'), p_ = require('path'); const f_ = [p_.join(__dirname, '..', 'fonts.css'), p_.join(__dirname, '..', 'dist', 'fonts.css')].find((x) => fs_.existsSync(x)); return fs_.readFileSync(f_, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim(); } catch (e) { return ''; } })();
const RESUME_URL = 'https://drive.google.com/uc?export=download&id=1kD3D9PBvH8PyprbHZMVgRpLBuR04xfip';
const MOBILE_NAV = (cur) => '<details class="mobile-nav" id="mobile-nav"><summary class="icon-btn" aria-label="Menu">' + MENU_ICON + '</summary><nav aria-label="Mobile">' + NAV.map((n) => '<a href="' + n[2] + '" data-nav="' + n[0] + '"' + (cur === n[0] ? ' aria-current="page"' : '') + '>' + n[1] + '</a>').join('') + '<a href="mailto:' + esc(EMAIL) + '">Email me</a><a href="' + RESUME_URL + '" download rel="noopener">Download resume</a><a href="' + esc(LINKEDIN) + '" rel="me noopener" target="_blank">LinkedIn</a></nav></details>';
function header(cur) {
  return '<a class="skip-link" href="#main">Skip to content</a>\n' +
        '<header class="site-header" id="site-header"><div class="container header-inner">' +
    '<a class="brand" href="/" aria-label="' + esc(NAME) + ', home">' + AVATAR + '<span class="brand-name">Hasibul Hossain</span></a>' +
    '<nav class="site-nav" id="site-nav" aria-label="Primary">' + NAV.map((n) => '<a href="' + n[2] + '" data-nav="' + n[0] + '"' + (cur === n[0] ? ' aria-current="page"' : '') + '>' + n[1] + '</a>').join(' ') + '</nav>' +
    '<div class="header-actions"><button class="icon-btn" id="cmdk-open" type="button" aria-label="Open quick search" aria-keyshortcuts="Control+K"><kbd>Ctrl K</kbd></button> ' +
    '<button class="icon-btn" id="theme-toggle" type="button" aria-label="Switch colour theme" aria-pressed="false">' + ICON + '</button> ' +
    '<a class="btn btn-primary btn-sm" href="mailto:' + esc(EMAIL) + '">Email me</a>' + MOBILE_NAV(cur) + '</div></div></header>\n';
}
function footer() {
  return '<footer class="site-footer"><div class="container footer-inner"><p class="footer-tagline">' + esc(S.footer_tagline || '') + '</p>' +
    '<p class="footer-meta">© ' + YEAR + ' ' + esc(NAME) + ' · Dhaka, Bangladesh</p>' +
    '<ul class="footer-links"><li><a href="' + esc(LINKEDIN) + '" rel="me noopener" target="_blank">LinkedIn</a></li><li><a href="' + esc(GITHUB) + '" rel="me noopener" target="_blank">GitHub</a></li><li><a href="mailto:' + esc(EMAIL) + '">Email</a></li><li><a href="' + RESUME_URL + '" download rel="noopener">Resume</a></li><li><a href="/">Home</a></li></ul></div></footer>\n' +
    '<div class="cmdk" id="cmdk" role="dialog" aria-modal="true" aria-label="Quick search" hidden></div>\n';
}
const SECTION_LINKS = [['/work', 'Work'], ['/about', 'How I work'], ['/experience', 'Experience'], ['/certifications', 'Certifications'], ['/writing', 'Writing'], ['/contact', 'Contact']];
function cmdkJson() {
  const items = [];
  SECTION_LINKS.forEach((s) => items.push({ label: s[1], href: s[0], group: 'Pages' }));
  if (projects.some((p) => /bank|remittance|wallet|credit|microfinance|AML|CFT|payment|payout|lending|loan/i.test(p.title))) items.push({ label: 'Fintech product management', href: '/fintech-product-management', group: 'Pages' });
  projects.forEach((p) => items.push({ label: p.title, href: p.url, group: 'Projects' }));
  items.push({ label: 'LinkedIn', href: LINKEDIN, group: 'Links' });
  items.push({ label: 'GitHub', href: GITHUB, group: 'Links' });
  items.push({ label: 'Email ' + EMAIL, href: 'mailto:' + EMAIL, group: 'Links' });
  return '<script type="application/json" id="cmdk-data">' + JSON.stringify(items).replace(/</g, '\\u003c') + '</script>\n';
}
function head(o) {
  const title = o.title, desc = o.description;
  const lines = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>' + esc(title) + '</title>',
    '<meta name="description" content="' + esc(desc) + '">',
    o.canonical ? '<link rel="canonical" href="' + esc(o.canonical) + '">' : '',
    '<meta name="robots" content="' + (o.noindex ? 'noindex,nofollow' : 'index,follow') + '">',
    '<meta name="author" content="' + esc(NAME) + '">',
    '<meta property="og:type" content="' + (o.ogType || 'website') + '">',
    '<meta property="og:title" content="' + esc(title) + '">',
    '<meta property="og:description" content="' + esc(desc) + '">',
    o.canonical ? '<meta property="og:url" content="' + esc(o.canonical) + '">' : '',
    '<meta property="og:image" content="' + OG_IMAGE + '">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="' + esc(o.ogAlt) + '">',
    '<meta property="og:site_name" content="' + esc(NAME) + '">',
    '<meta property="og:locale" content="en_US">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + esc(title) + '">',
    '<meta name="twitter:description" content="' + esc(desc) + '">',
    '<meta name="twitter:image" content="' + OG_IMAGE + '">',
    '<meta name="twitter:image:alt" content="' + esc(o.ogAlt) + '">',
    '<meta name="theme-color" content="#F6F3EC" media="(prefers-color-scheme: light)">',
    '<meta name="theme-color" content="#121211" media="(prefers-color-scheme: dark)">',
    '<style>' + FONTS_INLINE + '</style>',
    '<link rel="stylesheet" href="/style.css">',
    '<link rel="preload" href="/inter-var.woff2" as="font" type="font/woff2" crossorigin>',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    '<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    (o.jsonld || []).map(jsonLd).join('\n'),
    '<script>(function(){var p=location.pathname,q=location.search+location.hash,n=p.replace(/(^|\\/)index\\.html$/,"$1").replace(/\\.html$/,"");if(n!==p&&n!=="/404"){location.replace((n||"/")+q)}})();</script>',
    '<script>try{var t=localStorage.getItem("theme");if(t==="dark"||t==="light"){document.documentElement.setAttribute("data-theme",t)}}catch(e){}</script>',
    '<script>window.__CFG=' + JSON.stringify({ url: cfg.url, key: cfg.key }) + ';</script>',
    '<script src="/site.js" defer></script>',
  ];
  return lines.filter(Boolean).join('\n');
}
function page(o, body, dataPage, navKey) {
  const html = '<!doctype html>\n<html lang="en">\n<head>\n' + head(o) + '\n</head>\n<body data-page="' + dataPage + '">\n' +
    header(navKey || dataPage) + '<main id="main" tabindex="-1">\n' + body + '</main>\n' + footer() + cmdkJson() + '</body>\n</html>\n';
  return noDash(html);
}
const secHead = (n, id, title, sub) =>
  '<div class="section-head"><span class="section-index" aria-hidden="true">' + num2(n) + '</span><h2 class="section-title" id="' + id + '-title">' + esc(title) + '</h2><span class="rule" aria-hidden="true"></span></div>' +
  (sub ? '<p class="section-sub">' + esc(sub) + '</p>' : '');

// ---------- home ----------
const DIAGRAM = '<figure class="hero-diagram" aria-hidden="true"><svg viewBox="0 0 320 300" width="320" height="300" fill="none" stroke="currentColor" stroke-width="1.2" focusable="false">' +
  '<circle class="dg dg-1" cx="124" cy="116" r="82" pathLength="1"/><circle class="dg dg-2" cx="196" cy="116" r="82" pathLength="1"/><circle class="dg dg-3" cx="160" cy="180" r="82" pathLength="1"/>' +
  '<g fill="currentColor" stroke="none" font-family="Inter, system-ui, sans-serif" font-size="9.5" letter-spacing="1" text-anchor="middle"><text x="78" y="119">BUSINESS</text><text x="244" y="119">TECHNOLOGY</text><text x="160" y="240">PRODUCT</text><circle cx="160" cy="138" r="2.5"/></g>' +
  '<path class="dg dg-4" d="M160 138V70M160 138L100 172M160 138L220 172" stroke-width="0.8" stroke-dasharray="2 3"/></svg></figure>';

function parts() {
  const exp = (C('experience').entries || []).filter((e) => !e.hidden);
  const hero = C('hero');
  const before = exp.find((e) => /Project Manager/.test(e.role));
  const beforePeriod = before ? ' (' + before.period.replace(/\s*–\s*/, ' to ') + ')' : '';
  const meta = [
    ['Now', 'Product Manager, connected health platform for doctors and patients'],
    ['Before', 'Project Manager, retail and corporate banking, remittance and AI automation' + beforePeriod],
    ['Focus', 'Fintech, healthtech and AI-enabled products'],
    ['Based in', LOCATION],
  ];
  const proof = (hero.highlights || []).filter((h) => !h.hidden).map((h, i) => {
    const m = String(h.value).match(/^(\d[\d,]*)(\+?)(?:\s+(.+))?$/);
    let num = esc(h.value), attrs = '', sub = '';
    if (m) {
      num = esc(m[1] + m[2]);
      attrs = ' data-count="' + m[1].replace(/,/g, '') + '" data-count-prefix="" data-count-suffix="' + esc(m[2]) + '"';
      if (m[3]) sub = '<span class="proof-sub">' + esc(m[3]) + '</span>';
    }
    return '<li class="proof-item" data-delay="' + i * 80 + '"><span class="proof-num"' + attrs + '>' + num + '</span>' + sub + '<span class="proof-label">' + esc(h.label) + '</span></li>';
  }).join('');

  // B overview
  let ovItems = (c2 && c2.overview) || null;
  if (!ovItems) ovItems = (C('impact').cards || []).filter((c) => !c.hidden).map((c) => ({ title: c.title, statement: c.text, evidence: [] }));
  const overview = ovItems.map((o, i) =>
    '<article class="overview-item"><h3>' + esc(o.title) + '</h3><p>' + md(scrub(o.statement)) + '</p>' + plainUl(arr(o.evidence), 'evidence') + '</article>').join('\n');

  // C experience
  const tl = exp.map((e) => {
    const brief = /Sales/i.test(e.role) || (!(e.points || []).length && !e.summary);
    if (brief) {
      return '<li class="tl-item tl-item--brief"><div class="tl-when"><span class="tl-period">' + esc(e.period) + '</span><span class="tl-place">' + esc(e.location) + '</span></div>' +
        '<div class="tl-body"><h2 class="tl-role">' + esc(e.role) + ' <span class="tl-company">' + esc(e.company) + '</span></h2>' + (e.summary ? '<p>' + md(e.summary) + '</p>' : '') + '</div></li>';
    }
    const pts = arr(e.points);
    const resp = arr(e.responsibilities);
    const contrib = arr(e.contributions);
    let lists = '';
    if (resp.length || contrib.length) {
      lists += resp.length ? '<h3>Responsibilities</h3>' + plainUl(resp) : '';
      const head3 = contrib.slice(0, 5), rest = contrib.slice(5);
      lists += contrib.length ? '<h3>Key contributions</h3>' + plainUl(head3) + (rest.length ? '<details><summary>More contributions</summary>' + plainUl(rest) + '</details>' : '') : '';
    } else if (pts.length) {
      const head3 = pts.slice(0, 4), rest = pts.slice(4);
      lists += '<h3>Responsibilities and key contributions</h3>' + plainUl(head3, 'plain') + (rest.length ? '<details><summary>More of what I did</summary>' + plainUl(rest) + '</details>' : '');
    }
    const doms = arr(e.domains);
    return '<li class="tl-item"><div class="tl-when"><span class="tl-period">' + esc(e.period) + '</span><span class="tl-place">' + esc(e.location) + '</span></div>' +
      '<div class="tl-body"><h2 class="tl-role">' + esc(e.role) + ' <span class="tl-company">' + esc(e.company) + '</span></h2><p>' + md(e.summary) + '</p>' + lists +
      (doms.length ? '<p class="tl-domains-label">Domains and products</p>' + tagsUl(doms) : '') + '</div></li>';
  }).join('\n');

  // D work index
  const firstCs = (p) => (arr(p.cs.contribution)[0] || p.contributions[0] || '');
  const rows = projects.map((p, i) => {
    const prevProblem = scrub(p.cs.problem || p.problem);
    const outcome = arr(p.cs.outcome)[0] || p.impact;
    const feature = i < 3;
    const tease = scrub(p.cs.overview || '') || firstSentence(p.problem);
    return '<li class="work-row' + (feature ? ' work-row--feature' : '') + '" data-tags="' + p.filters.join(' ') + '"' +
      ' data-preview-title="' + esc(p.title) + '" data-preview-problem="' + esc(clip(prevProblem, 260)) + '" data-preview-role="' + esc(clip(firstCs(p) || p.role, 260)) + '" data-preview-outcome="' + esc(clip(outcome, 260)) + '">' +
      '<a class="work-row-link" href="' + p.url + '"><span class="work-num" aria-hidden="true">' + num2(i + 1) + '</span>' +
      '<span class="work-title">' + esc(p.title) + '</span><span class="work-domain">' + esc((p.tags || []).slice(0, 3).join(' · ')) + '</span>' +
      '<span class="work-meta">' + esc(p.role) + ' · ' + esc(p.year) + '</span><span class="work-metric">' + esc(p.metric) + '</span><span class="work-arrow" aria-hidden="true">→</span>' +
      (feature ? '<p class="work-teaser">' + esc(tease) + '</p>' : '') + '</a></li>';
  }).join('\n');

  // E approach
  let stages = (c2 && c2.approach) || null;
  if (!stages) stages = (C('build').steps || []).filter((s) => !s.hidden).map((s) => ({ stage: s.title, how: s.description, example: '' }));
  const aiParas = (C('ai-method').paragraphs || []);
  const aiQuote = aiParas.find((t) => /verif/i.test(t)) || aiParas[0] || '';
  const stageHtml = stages.map((s, i) =>
    '<li class="stage"><span class="stage-num" aria-hidden="true">' + num2(i + 1) + '</span><h3>' + esc(s.stage || s.title) + '</h3><p class="stage-how">' + md(scrub(s.how)) + '</p>' +
    (s.example ? '<p class="stage-example"><span class="stage-example-label">In practice. </span>' + md(scrub(s.example)) + '</p>' : '') + '</li>').join('\n');

  // F expertise
  let groups = (c2 && c2.expertise) || null;
  if (!groups) groups = (C('skills').categories || []).filter((c) => !c.hidden).map((c) => ({ group: c.title, summary: '', items: c.skills || [] }));
  const expertise = groups.map((g) =>
    '<details class="expertise-group"><summary><h3>' + esc(g.group) + '</h3>' + (g.summary ? '<span class="expertise-summary">' + esc(scrub(g.summary)) + '</span>' : '') + '</summary>' +
    tagsUl(arr(g.items).filter((x) => typeof x === 'string')) + '</details>').join('\n');

  // G writing + contact
  const posts = (data.posts || []).filter((p) => p.published !== false && p.external_url)
    .sort((a, b) => String(b.published_at).localeCompare(String(a.published_at))).slice(0, C('blog').max_posts || 12)
    .map((p) => '<li class="post"><a href="' + esc(p.external_url) + '" target="_blank" rel="noopener"><time datetime="' + esc(String(p.published_at).slice(0, 10)) + '">' + esc(monthYear(p.published_at)) + '</time><span class="post-title">' + esc(p.title) + '</span><span class="post-go" aria-hidden="true">LinkedIn ↗</span></a></li>').join('\n');

  const ct = C('contact');
  const skillsAll = [].concat.apply([], groups.map((g) => arr(g.items).filter((x) => typeof x === 'string')));
  const homeBase = stripTags(seoHome.h1 || 'Product Manager and Project Manager for fintech, healthtech and AI-enabled products');
  const homeTitleText = homeBase;

  // compact project list used on home (first 4) and on /work (all)
  const plainRows = (list) => '<ul class="plain-list">' + list.map((p) =>
    '<li><a href="' + p.url + '"><span class="pl-title">' + esc(p.title) + '</span><span class="pl-meta">' + esc(p.role) + ', ' + esc(p.year) + '</span></a>' +
    '<p>' + esc(firstSentence(scrub(p.cs.overview || '')) || firstSentence(p.problem)) + '</p></li>').join('') + '</ul>';
  const contactBlock = '<p>I am a product manager and project manager based in Dhaka, Bangladesh. I have worked on fintech, digital banking, remittance, lending and healthcare products, and I am open to remote conversations.</p><p>' + esc(ct.connect_text || '') + '</p>' +
    '<ul class="links"><li><a href="mailto:' + esc(EMAIL) + '">' + esc(EMAIL) + '</a></li><li><a href="' + RESUME_URL + '" download rel="noopener">Download resume (PDF)</a></li><li><a href="' + esc(LINKEDIN) + '" rel="me noopener" target="_blank">LinkedIn</a></li><li><a href="' + esc(GITHUB) + '" rel="me noopener" target="_blank">GitHub</a></li><li>' + esc(LOCATION) + '</li></ul>';
  const formHtml = '<form id="contact-form" novalidate><div class="field"><label for="cf-name">Your name</label><input id="cf-name" name="name" type="text" autocomplete="name" autocapitalize="words" required></div>' +
    '<div class="field"><label for="cf-email">Your email</label><input id="cf-email" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required></div>' +
    '<div class="field"><label for="cf-message">Message</label><textarea id="cf-message" name="message" rows="5" required></textarea></div>' +
    '<div class="hp" aria-hidden="true"><label>Company<input name="company" tabindex="-1" autocomplete="off"></label></div>' +
    '<button class="btn btn-primary" type="submit">' + esc(ct.button_label || 'Send message') + '</button><p class="form-status" id="form-status" role="status" aria-live="polite"></p></form>';
  const pageHead = (h1, lead) => '<header class="page-head container"><h1 class="page-title">' + esc(h1) + '</h1>' + (lead ? '<p class="lead">' + esc(lead) + '</p>' : '') + '</header>';
  const personId = SITE + '/#person';
  const personRef = { '@id': personId };
  const crumb = (name, url) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name, item: url }] });
  const sub = (name, slugPath, title, description, bodyHtml, nav) => page({ title, description, canonical: SITE + '/' + slugPath, ogType: 'website', ogAlt: NAME + ', ' + name, jsonld: [crumb(name, SITE + '/' + slugPath), { '@context': 'https://schema.org', '@type': 'WebPage', name: title, url: SITE + '/' + slugPath, isPartOf: { '@id': SITE + '/#website' }, about: personRef, inLanguage: 'en' }] }, bodyHtml, slugPath, nav);

  // ----- certifications (facts from LinkedIn, issuer pages and the credential pages themselves; url only where the credential is publicly verifiable) -----
  // hidden:true entries stay in the data so they can be restored with one edit.
  const ALL_CERTS = [
    { group: 'Product', name: 'Product-led Certification', issuer: 'Pendo', issued: 'Aug 2025', url: 'https://www.credly.com/badges/d447ae26-8a6c-47be-99e9-2178cdb586d2', desc: 'Badge for knowing how to put the product at the centre of the customer experience and use it to solve challenges across the business.', skills: ['Product-led Growth', 'Product Management', 'Customer Success', 'Data Analysis'] },
    { group: 'Product', name: 'Technical Product Management', issuer: 'LinkedIn Learning', issued: 'Aug 2023', url: 'https://www.linkedin.com/learning/certificates/3d8b77f68979afaee4cf8967b24647951400d85ea8d89b1ed03360b7549bde7d', desc: 'Covers the technical product manager role and responsibilities across the product lifecycle, from idea generation through rollout.', skills: ['Technical Product Management'] },
    { group: 'Requirements and delivery', name: 'From Concept to Clarity: 4 Days to Sharpen Your Requirement Analysis Skills', issuer: 'Brain Station 23', issued: 'Sep 2026', desc: 'Four-day training: SDLC foundations and requirement basics; elicitation, modelling and prioritisation; requirement specification, acceptance criteria and testability; traceability, change requests and continuous learning.', skills: ['Requirement Analysis', 'Acceptance Criteria', 'Traceability'] },
    { group: 'Requirements and delivery', name: 'QMS: Fixed Price Project', issuer: 'Brain Station 23', issued: 'Feb 2025', skills: ['Defining Product Requirements', 'Project Estimation'] },
    { group: 'Technical', name: 'Programming for Everybody (Getting Started with Python)', issuer: 'University of Michigan, via Coursera', issued: 'May 2020', id: 'S2FEJRKDDLFK', url: 'https://www.coursera.org/account/accomplishments/verify/S2FEJRKDDLFK', skills: ['Python Programming', 'Computer Programming', 'Debugging'] },
    { group: 'Technical', name: 'Using Python to Access Web Data', issuer: 'University of Michigan, via Coursera', issued: 'Jun 2020', id: 'FGVKNHXGNHFT', url: 'https://www.coursera.org/account/accomplishments/verify/FGVKNHXGNHFT', skills: ['Web Services', 'RESTful API', 'JSON', 'XML', 'Web Scraping'] },
    { group: 'Technical', name: 'Excel Skills for Business: Essentials', issuer: 'Macquarie University, via Coursera', issued: 'May 2020', id: 'JFJ4VMWC9X55', url: 'https://www.coursera.org/account/accomplishments/verify/JFJ4VMWC9X55', skills: ['Microsoft Excel', 'Excel Formulas', 'Business Analytics'] },
    { group: 'Security and workplace', name: 'Cyber Security and Physical Protection', issuer: 'Brain Station 23', issued: 'Oct 2026', desc: 'Certificate of completion for a Brain Station 23 course on cyber security and physical protection.' },
    { group: 'Security and workplace', name: 'Safeguarding at Workplace', issuer: 'Brain Station 23', issued: 'Jul 2026', desc: 'Certificate of completion for a Brain Station 23 course on safeguarding at the workplace.' },
    { group: 'Business and leadership', name: 'B2B Sales Foundations', issuer: 'LinkedIn Learning', issued: 'Aug 2023', url: 'https://www.linkedin.com/learning/certificates/1b19d676fbb6fc1b6fdb63c7f384f4da8a1123913c39ecff0997a5465a8fc5e8', desc: 'Beginner course on the basics of business-to-business sales.', skills: ['Business-to-Business (B2B)', 'Inbound Marketing'] },
    { group: 'Business and leadership', name: 'Certified Supply Chain Analyst (CSCA)', issuer: 'ISCEA (International Supply Chain Education Alliance)', issued: 'Sep 2021', expired: 'Sep 2024', id: '2109172046', desc: 'Supply chain certification covering strategy and planning, sourcing and purchasing, transportation, warehousing and distribution, and lean.' },
    { group: 'Business and leadership', name: 'Entrepreneurship: Managing Financial Uncertainties', issuer: 'BYLCx (Bangladesh Youth Leadership Center)', issued: 'Jun 2019', id: '2f6fefdc551342b69189008c6be61f33', desc: 'Certificate of completion for an online course on BYLCx, the online learning platform of the Bangladesh Youth Leadership Center.' },
    { group: 'Business and leadership', name: 'The Art of Public Speaking', issuer: 'BYLCx (Bangladesh Youth Leadership Center)', issued: 'Apr 2019', id: 'APS200342', desc: 'Certificate of completion for an online course on BYLCx, the online learning platform of the Bangladesh Youth Leadership Center.' },
    { hidden: true, group: 'Security and workplace', name: 'Occupational Safety for Fire and Earthquake', issuer: 'Brain Station 23', issued: 'Apr 2026' },
  ];
  const CERTS = ALL_CERTS.filter((c) => !c.hidden);
  const certVerifiable = CERTS.filter((c) => c.url).length;
  const certItem = (c) => '<li class="cert"><div class="cert-main"><p class="cert-name">' + esc(c.name) + '</p>' +
    '<p class="cert-meta">' + esc(c.issuer) + ' \u00b7 Issued ' + esc(c.issued) + (c.expired ? ' \u00b7 <span class="cert-tag">Expired ' + esc(c.expired) + '</span>' : '') + (c.id ? ' \u00b7 ID <span class="cert-id">' + esc(c.id) + '</span>' : '') + '</p>' +
    (c.desc ? '<p class="cert-desc">' + esc(c.desc) + '</p>' : '') +
    (c.skills && c.skills.length ? '<p class="cert-skills">' + c.skills.map((k) => '<span>' + esc(k) + '</span>').join('') + '</p>' : '') + '</div>' +
    (c.url ? '<a class="cert-verify" href="' + esc(c.url) + '" target="_blank" rel="noopener" aria-label="Verify ' + esc(c.name) + ' (opens the issuer page)">Verify<span aria-hidden="true"> \u2197</span></a>' : '') + '</li>';
  const certGroups = ['Product', 'Requirements and delivery', 'Technical', 'Security and workplace', 'Business and leadership'].filter((g) => CERTS.some((c) => c.group === g));
  const certsIntro = 'Product-led and technical product management courses taught me to start from the customer and talk with engineers on their terms. The requirements, estimation and Python courses sharpened how I write, size and check work; the rest widen how I see the business.';
  const certsPageHtml = '<section class="block container certs" id="certifications" aria-label="Certifications">' +
    '<p class="cert-note">Where the issuer publishes a public page, the Verify link opens it. Other entries show the credential ID where one was given.</p>' +
    '<div class="cert-groups">' + certGroups.map((g) => '<div class="cert-group"><h3 class="cert-group-title">' + esc(g) + '</h3><ul class="cert-list">' + CERTS.filter((c) => c.group === g).sort((a, b) => Date.parse('1 ' + b.issued) - Date.parse('1 ' + a.issued)).map(certItem).join('') + '</ul></div>').join('') + '</div></section>\n';
  const certsTeaser = '<section class="block container"><p class="cert-teaser">My certifications and trainings have their own page: <a href="/certifications">see all ' + CERTS.length + ', with verification links</a>.</p></section>\n';

  // ----- organisations worked with (logo where an official one is available, otherwise the name as text) -----
  const CLIENT_NAMES = ['AB Bank', 'Apon Bazaar', 'RevoGlobal', 'Gigly Tech', 'Monifly', 'Zoober Pay', 'TalkRemit', 'Celloscope', 'Brain Station 23', 'TS4U'];
  let logoMap = {};
  try { logoMap = JSON.parse(require('fs').readFileSync(path.join(ROOT, 'logos', 'manifest.json'), 'utf8')); } catch (e) { logoMap = {}; }
  const clientsHtml = '<section class="block container worked-with" aria-labelledby="ww-title"><h2 id="ww-title">Worked with</h2><ul class="clients">' +
    CLIENT_NAMES.map((n) => { const l = logoMap[n]; if (l && l.icon) return '<li class="client client--icon"><img src="/logos/' + l.file + '" alt="" width="' + l.w + '" height="' + l.h + '" loading="lazy" decoding="async"><span>' + esc(n) + '</span></li>'; return '<li class="client' + (l ? ' client--logo' : '') + '">' + (l ? '<img src="/logos/' + l.file + '" alt="' + esc(n) + '" width="' + l.w + '" height="' + l.h + '" loading="lazy" decoding="async">' : '<span>' + esc(n) + '</span>') + '</li>'; }).join('') +
    '</ul></section>\n';

  // ----- home (short) -----
  const featured = projects.slice(0, 4);
  const homeBody =
    '<section class="intro container"><h1 class="home-title" id="hero-title">' + esc(homeTitleText) + '</h1>' +
    '<p class="lead">' + esc((function () { const l = String(seoHome.lead || scrub(hero.intro) || '').trim(); return /Bangladesh/.test(l) ? l : l + ' Based in Dhaka, Bangladesh.'; })()) + '</p>' +
    '<dl class="facts">' + meta.map((m) => '<div><dt>' + m[0] + '</dt><dd>' + esc(m[1]) + '</dd></div>').join('') + '</dl>' +
    '<p class="home-links"><a href="/work">See my work</a> <a href="/contact">Get in touch</a> <a href="' + RESUME_URL + '" download rel="noopener">Resume (PDF)</a></p></section>\n' + clientsHtml +
        '<section class="block container" aria-labelledby="featured-title"><h2 id="featured-title">Selected work</h2>' + plainRows(featured) + '<p class="more"><a href="/work">All ' + projects.length + ' projects</a></p></section>\n' +
    '<section class="block container" aria-labelledby="more-title"><h2 id="more-title">More</h2><ul class="plain-list plain-list--links">' +
    '<li><a href="/about"><span class="pl-title">How I work</span></a><p>My approach in seven stages, the five things I am used for, and the tools and domains I know.</p></li>' +
    '<li><a href="/experience"><span class="pl-title">Experience</span></a><p>Product Manager, Project Manager and earlier roles.</p></li>' +
    '<li><a href="/certifications"><span class="pl-title">Certifications</span></a><p>Courses and credentials, with verification links.</p></li>' +
    '<li><a href="/writing"><span class="pl-title">Writing</span></a><p>Recent LinkedIn posts.</p></li>' +
    '<li><a href="/fintech-product-management"><span class="pl-title">Fintech</span></a><p>Banking, payments, lending and compliance projects, with case studies.</p></li>' +
    '<li><a href="/contact"><span class="pl-title">Contact</span></a><p>Email, LinkedIn and a message form.</p></li></ul></section>\n';
  // Name first so searches for the name match; keeps the role and country words people search for.
  const title = clip(NAME + ' | Product & Project Manager, Bangladesh', 60);
  const desc = clip(stripTags(seoHome.description || 'Product Manager and Project Manager in Dhaka. Case studies in fintech, healthtech and AI-enabled products.'), 155);
  const person = { '@context': 'https://schema.org', '@type': 'Person', '@id': personId, name: NAME, alternateName: ['Hasibul Hossain', 'Hasib Hossain', 'hasibcuetmie'], jobTitle: 'Product Manager', worksFor: { '@type': 'Organization', name: 'Celloscope' }, description: desc, url: SITE + '/', sameAs: [LINKEDIN, GITHUB].filter(Boolean), address: { '@type': 'PostalAddress', addressLocality: 'Dhaka', addressCountry: 'BD' }, knowsAbout: skillsAll.slice(0, 30), hasCredential: CERTS.filter((c) => c.url).map((c) => ({ '@type': 'EducationalOccupationalCredential', name: c.name, credentialCategory: 'certificate', url: c.url, recognizedBy: { '@type': 'Organization', name: c.issuer.split(',')[0] } })) };
  const website = { '@context': 'https://schema.org', '@type': 'WebSite', '@id': SITE + '/#website', name: NAME + ' | Portfolio', url: SITE + '/', inLanguage: 'en', publisher: { '@id': personId } };
  const profile = { '@context': 'https://schema.org', '@type': 'ProfilePage', '@id': SITE + '/#profile', url: SITE + '/', name: title, description: desc, inLanguage: 'en', isPartOf: { '@id': SITE + '/#website' }, mainEntity: { '@id': personId }, dateModified: ISO_DT(TODAY) };
  const itemList = { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Selected work', itemListElement: projects.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.title, url: p.abs })) };
  const out = {};
  out['index'] = page({ title, description: desc, canonical: SITE + '/', ogType: 'website', ogAlt: stripTags(seoHome.ogAlt || NAME + ', Product Manager and Project Manager in Dhaka'), jsonld: [person, website, profile, itemList] }, homeBody, 'home', 'home');

  // ----- /work -----
  out['work'] = sub('Work', 'work', 'Work | ' + NAME, 'Eleven projects in banking, payments, lending, healthtech and AI, each with a case study.',
    pageHead('Work', sec('projects').subtitle || 'Eleven projects across banking, payments, lending, healthtech and AI. Each one has its own case study.') +
    '<section class="block container">' + plainRows(projects) + '</section>\n', 'work');

  // ----- /experience -----
  out['experience'] = sub('Experience', 'experience', 'Experience | ' + NAME, 'Product Manager, Project Manager and earlier roles, with responsibilities and key contributions.',
    pageHead('Experience', sec('experience').subtitle) + '<section class="block container"><ol class="timeline">\n' + tl + '\n</ol></section>\n' + certsTeaser + clientsHtml, 'experience');

  // ----- /about (how I work + expertise) -----
  out['about'] = sub('About', 'about', 'How I work | ' + NAME, 'My product and delivery approach in seven stages, what I am used for, and the domains and tools I know.',
    pageHead('How I work', 'Seven stages I work through, with an example from my own work for each.') +
    '<section class="block container" id="approach"><h2>Approach</h2><ol class="stages">\n' + stageHtml + '\n</ol>' + (aiQuote ? '<blockquote class="pullquote"><p>' + md(aiQuote) + '</p><footer>Working with AI</footer></blockquote>' : '') + '</section>\n' +
    '<section class="block container" id="overview"><h2>What I am used for</h2><div class="overview-grid">\n' + overview + '\n</div></section>\n' +
    '<section class="block container" id="expertise"><h2>Domains and tools</h2><p class="section-sub">Only what my projects show.</p><div class="expertise-list">\n' + expertise + '\n</div></section>\n', 'about');

  // ----- /writing -----
  out['writing'] = sub('Writing', 'writing', 'Writing | ' + NAME, 'Recent LinkedIn posts by Md Hasibul Hossain on product management, project management and delivery in fintech and healthtech.',
    pageHead('Writing', sec('blog').subtitle) + '<section class="block container"><p class="section-sub">Short posts I wrote on LinkedIn about product decisions, project delivery, and fintech and healthtech work.</p><ul class="post-list" id="post-list">\n' + posts + '\n</ul></section>\n', 'writing');

  // ----- /certifications -----
  out['certifications'] = sub('Certifications', 'certifications', 'Certifications | ' + NAME, 'Certifications and trainings of Md Hasibul Hossain: product management, requirements and delivery, Python and more, with issuer verification links.',
    pageHead('Certifications', certsIntro) + certsPageHtml, 'certifications');

  // ----- /contact -----
  out['contact'] = sub('Contact', 'contact', 'Contact | ' + NAME, 'Email, LinkedIn and a message form for product and project management work in fintech, healthtech and AI.',
    pageHead('Contact') + '<section class="block container contact-grid"><div class="contact-copy">' + contactBlock + '</div>' + formHtml + '</section>\n', 'contact');
  const fin = projects.filter((p) => /bank|remittance|wallet|credit|microfinance|AML|CFT|payment|payout|lending|loan/i.test(p.title));
  if (fin.length) {
    out['fintech-product-management'] = sub('Fintech product management', 'fintech-product-management', 'Fintech Product Manager in Bangladesh | ' + NAME, 'Fintech and banking product and project management by ' + NAME + ': digital banking, remittance, wallets, lending and compliance, each with a case study.',
      pageHead('Fintech product and project management', 'Banking, payments, lending and compliance projects I have worked on.') +
      '<section class="block container prose"><p>I am ' + esc(NAME) + ', a product manager and project manager in Dhaka, Bangladesh. These are the fintech and banking projects I have worked on, from retail and corporate internet banking to remittance and wallets, credit and microfinance, and audit and compliance. Each one links to a full case study with the problem, my role and the outcome.</p>' +
      '<p>For my roles and dates see <a href="/experience">Experience</a>, for how I run delivery see <a href="/about">How I work</a>, or <a href="/contact">get in touch</a>.</p></section>\n' +
      '<section class="block container">' + plainRows(fin) + '</section>\n', 'work');
  }
  return out;
}

// ---------- case pages ----------
function work(p, i) {
  const prev = projects[(i - 1 + projects.length) % projects.length];
  const next = projects[(i + 1) % projects.length];
  const cs = p.cs;
  const lead = scrub(cs.overview) || firstSentence(p.problem);
  const contrib = arr(cs.contribution).length ? arr(cs.contribution) : p.contributions;
  const complexity = arr(cs.complexity);
  const approach = arr(cs.approach);
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const outcome = (p.impact ? [p.impact] : []).concat(arr(cs.outcome).filter((o) => !p.impact || (!norm(p.impact).includes(norm(o)) && !norm(o).includes(norm(p.impact)))));
  const highlights = arr(cs.highlights);
  const domains = arr(cs.domains).length ? arr(cs.domains) : (p.tags || []);
  const integrations = arr(cs.integrations);
  const facts = [['Industry', cs.industry || (p.tags || [])[0] || ''], ['Role', p.role], ['Year', p.year], ['Domain', domains.slice(0, 3).join(', ')]];
  if (cs.team || cs.scope) facts.push(['Team and scope', cs.team || cs.scope]);
  else if (p.users) facts.push(['Scale', p.users + ' users']);
  const sections = [];
  const S_ = (id, title, inner) => sections.push({ id, title, html: '<section class="case-section" id="' + id + '"><h2>' + esc(title) + '</h2>' + inner + '</section>' });
  const callout = highlights[0] ? '<blockquote class="case-callout"><p>' + md(highlights[0]) + '</p></blockquote>' : '';
  S_('overview', 'Overview', '<p>' + md(scrub(cs.overview) || p.solution) + '</p>' + (cs.overview && p.solution ? '<p>' + md(p.solution) + '</p>' : '') + callout + tagsUl(domains));
  S_('problem', 'The business problem', '<p>' + md(scrub(cs.problem) || p.problem) + '</p>');
  S_('role', 'My role and contribution', (cs.role ? '<p>' + md(scrub(cs.role)) + '</p>' : '<p>' + esc(p.role) + ', ' + esc(p.year) + '.</p>') + plainUl(contrib, 'check-list'));
  if (complexity.length || integrations.length) S_('complexity', 'Technical complexity', plainUl(complexity, 'check-list') + (integrations.length ? '<p class="case-label">Integrations</p>' + tagsUl(integrations) : ''));
  S_('approach', 'Solution approach', approach.length ? plainUl(approach, 'check-list') : '<p>' + md(p.solution) + '</p>');
  if (outcome.length) S_('outcome', cs.outcomeIsStatus ? 'Status and delivery' : 'Outcome', outcome.length === 1 ? '<p>' + md(outcome[0]) + '</p>' : plainUl(outcome, 'check-list'));
  if (highlights.length > 1) S_('highlights', 'What I would highlight', plainUl(highlights.slice(1, 3), 'plain'));
  const body =
    '<article class="case"><div class="container"><nav class="breadcrumb" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="/work" data-nav="work">Work</a></li><li><span aria-current="page">' + esc(p.title) + '</span></li></ol></nav></div>' +
    '<header class="case-hero container"><p class="case-kicker">' + esc(p.year) + ' · ' + esc(p.role) + '</p><h1 class="case-title">' + esc(p.h1) + '</h1><p class="lead">' + esc(lead) + '</p>' +
    '<dl class="case-facts">' + facts.filter((f) => f[1]).map((f) => '<div><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + '</dd></div>').join('') + '</dl></header>' +
    '<div class="container case-layout"><nav class="case-toc" aria-label="On this page"><p class="case-toc-title">On this page</p><ol>' + sections.map((s) => '<li><a href="#' + s.id + '">' + esc(s.title) + '</a></li>').join('') + '</ol></nav>' +
    '<div class="case-body"><details class="case-toc-mobile"><summary>On this page</summary><ol>' + sections.map((s) => '<li><a href="#' + s.id + '">' + esc(s.title) + '</a></li>').join('') + '</ol></details>' + sections.map((s) => s.html).join('') + '</div></div>' +
    '<nav class="case-pager container" aria-label="More work"><a class="pager-link pager-prev" rel="prev" href="' + prev.url + '"><span class="pager-dir">Previous</span><span class="pager-title">' + esc(prev.title) + '</span></a>' +
    '<a class="pager-link pager-next" rel="next" href="' + next.url + '"><span class="pager-dir">Next</span><span class="pager-title">' + esc(next.title) + '</span></a></nav></article>\n';
  const personRef = { '@type': 'Person', '@id': SITE + '/#person', name: NAME, url: SITE + '/' };
  const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' },
    { '@type': 'ListItem', position: 2, name: 'Work', item: SITE + '/work' },
    { '@type': 'ListItem', position: 3, name: p.title, item: p.abs }] };
  const yr = String(p.year || '').match(/\b(19|20)\d\d\b/);
  const article = { '@context': 'https://schema.org', '@type': 'Article', mainEntityOfPage: p.abs, headline: clip(stripTags(p.h1), 110), description: p.desc, author: personRef, publisher: personRef, url: p.abs, image: OG_IMAGE, inLanguage: 'en', keywords: p.keywords.join(', ') };
  if (yr) article.datePublished = ISO_DT(yr[0] + '-01-01');
  article.dateModified = ISO_DT(TODAY);
  return page({ title: (function () { let t = stripTags(p.pageTitle).replace(/\|\s*Hasibul(\s+Hossain)?\s*$/, '| ' + NAME); if (t.length > 60) t = t.replace(/ case study/i, ''); return t; })(), description: p.desc, canonical: p.abs, ogType: 'article', ogAlt: stripTags((p.seo && p.seo.ogAlt) || p.title + ' case study by ' + NAME), jsonld: [crumbs, article] }, body, 'work', 'work');
}

function notFound() {
  const body = '<script>(function(){var p=location.pathname;if(p.length>1&&p.charAt(p.length-1)==="/"){location.replace(p.replace(/\\/+$/,"")+location.search+location.hash)}})();</script><section class="section"><div class="container prose"><p class="case-kicker">404</p><h1 class="case-title">Page not found</h1><p class="lead">That page does not exist. Try the home page or one of the case studies.</p><p><a class="btn btn-primary" href="/">Back to home</a></p>' +
    '<ul class="links">' + projects.map((p) => '<li><a href="' + p.url + '">' + esc(p.title) + '</a></li>').join('') + '</ul></div></section>\n';
  return page({ title: 'Page not found | ' + NAME, description: 'This page does not exist. Go back to the portfolio of ' + NAME + '.', noindex: true, canonical: '', ogAlt: NAME + ' portfolio', ogType: 'website', jsonld: [] }, body, '404');
}

// ---------- emit ----------
// Render everything first; touch the output directory only when all pages rendered.
const pg = parts();
const outputs = Object.keys(pg).map((k) => [k + '.html', pg[k]]);
projects.forEach((p, i) => outputs.push(['work-' + p.slug + '.html', work(p, i)]));
outputs.push(['404.html', notFound()]);
const urls = [SITE + '/'].concat(['work', 'about', 'experience', 'certifications', 'writing', 'contact'].concat(pg['fintech-product-management'] ? ['fintech-product-management'] : []).map((k) => SITE + '/' + k), projects.map((p) => p.abs));
outputs.push(['sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((u, i) => '  <url><loc>' + esc(u) + '</loc><lastmod>' + TODAY + '</lastmod><changefreq>' + (i ? 'yearly' : 'monthly') + '</changefreq><priority>' + (i ? '0.7' : '1.0') + '</priority></url>').join('\n') + '\n</urlset>\n']);
outputs.push(['robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: ' + SITE + '/sitemap.xml\n']);
fs.mkdirSync(DIST, { recursive: true });
for (const o of outputs) fs.writeFileSync(path.join(DIST, o[0]), o[1], 'utf8');
if (STATIC_FROM && STATIC_FROM !== DIST) {
  // static assets (css, js, fonts, icons, og images) are copied only on request, never generated
  const skip = /\.(html|map)$|^(sitemap\.xml|robots\.txt|_.*)$/;
  const copy = (from, to) => {
    fs.mkdirSync(to, { recursive: true });
    for (const n of fs.readdirSync(from)) {
      const f = path.join(from, n), t = path.join(to, n);
      if (fs.statSync(f).isDirectory()) copy(f, t); else if (!skip.test(n)) fs.copyFileSync(f, t);
    }
  };
  copy(STATIC_FROM, DIST);
}
console.log('built', outputs.length - 2, 'pages;', projects.length, 'projects; source=' + src.source + '; out=' + DIST + '; lastmod=' + TODAY);
}
