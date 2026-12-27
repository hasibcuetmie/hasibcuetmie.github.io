'use strict';
// Content loader for build.js. Two modes:
//   files (default): data.json, case.json, content2.json, seo.json, cfg.json from ROOT (or ROOT/cms-fallback).
//   db   (PF_SOURCE=db or --source=db): Supabase REST (public publishable key, read-only).
// load() resolves to { data, cfg, seo, caseJson, c2, lastmod, source }.
// The db branch is the exact inverse of cms/db/make-seed.js (document keys, wrapping of arrays as {items}, project docs).
const fs = require('fs');
const path = require('path');

const MIN_DOCS = 20;
const TIMEOUT_MS = 15000;
const RETRIES = 2;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stripBom = (s) => s.replace(/^﻿/, '');

function argValue(argv, name) {
  const hit = argv.find((a) => a.startsWith('--' + name + '='));
  return hit ? hit.slice(name.length + 3) : null;
}

function pickSource(argv, env) {
  const s = argValue(argv, 'source') || env.PF_SOURCE || 'files';
  if (s !== 'files' && s !== 'db') throw new Error('unknown source "' + s + '" (use files or db)');
  return s;
}

// ---------- files mode ----------
function loadFiles(root, argv) {
  const dirs = [root, path.join(root, 'cms-fallback')];
  const find = (f) => { for (const d of dirs) if (fs.existsSync(path.join(d, f))) return path.join(d, f); return null; };
  const exists = (f) => !!find(f);
  const readJson = (f, opt) => {
    const p = find(f);
    if (!p) { if (opt) return null; throw new Error('missing ' + f); }
    return JSON.parse(stripBom(fs.readFileSync(p, 'utf8')));
  };
  if (argv.includes('--wait')) {
    const wait = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    for (let i = 0; i < 24 && !(exists('case.json') && exists('content2.json')); i++) wait(30000);
  }
  const data = readJson('data.json');
  const cfg = readJson('cfg.json', true) || { url: process.env.PF_SUPABASE_URL || '', key: process.env.PF_SUPABASE_KEY || '' };
  if (!cfg.url || !cfg.key) throw new Error('missing cfg.json (or PF_SUPABASE_URL and PF_SUPABASE_KEY)');
  const seo = readJson('seo.json', true) || {};
  const soft = (f) => { try { return readJson(f, true); } catch (e) { console.log(f + ' unreadable:', e.message); return null; } };
  const caseJson = soft('case.json');
  const c2 = soft('content2.json');
  console.log('sources: data.json, cfg.json, seo.json=' + exists('seo.json') + ', case.json=' + !!caseJson + ', content2.json=' + !!c2);
  return { data, cfg, seo, caseJson, c2, lastmod: null, source: 'files' };
}

// ---------- db mode ----------
function resolveCfg(root, env) {
  let cfg = {};
  for (const d of [root, path.join(root, 'cms-fallback')]) {
    const p = path.join(d, 'cfg.json');
    if (fs.existsSync(p)) { try { cfg = JSON.parse(stripBom(fs.readFileSync(p, 'utf8'))); break; } catch (e) { /* ignore */ } }
  }
  const url = (env.PF_SUPABASE_URL || cfg.url || '').replace(/\/+$/, '');
  const key = env.PF_SUPABASE_KEY || cfg.key || '';
  if (!url || !key) throw new Error('db mode needs PF_SUPABASE_URL and PF_SUPABASE_KEY (or cfg.json)');
  return { url, key };
}

async function getJson(fetchImpl, url, key, label) {
  let lastErr;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      const res = await fetchImpl(url, {
        headers: { apikey: key, Accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) {
      lastErr = e;
      if (attempt < RETRIES) await sleep(1000 * (attempt + 1));
    }
  }
  throw new Error(label + ' failed after ' + (RETRIES + 1) + ' attempts: ' + (lastErr && lastErr.message));
}

const unwrap = (c) => (c && typeof c === 'object' && Array.isArray(c.items) && Object.keys(c).length === 1 ? c.items : c);

// Pure inverse of make-seed.js. docs: [{key, content, published, position, updated_at?}]
function reconstruct(docs, extras) {
  extras = extras || {};
  const byKey = {};
  for (const d of docs) byKey[d.key] = d;
  const need = (k) => { if (!byKey[k]) throw new Error('document missing: ' + k); return byKey[k].content || {}; };

  const hero = need('hero'), about = need('about'), impact = need('impact'), delivery = need('delivery');
  const ai = need('ai_note'), build = need('build_steps'), exp = need('experience'), skills = need('skills'), contact = need('contact');
  const c2 = { overview: unwrap(need('overview')), approach: unwrap(need('approach')), expertise: unwrap(need('expertise')) };
  const seoHome = need('seo:home');

  const projDocs = docs.filter((d) => d.key.startsWith('project:') && d.published !== false)
    .sort((a, b) => (a.position - b.position) || (a.key < b.key ? -1 : 1));
  if (!projDocs.length) throw new Error('no project documents');
  const projects = [], caseBy = {}, seoProjects = {};
  for (const d of projDocs) {
    const slug = d.key.slice('project:'.length);
    const c = d.content || {};
    projects.push({ title: c.title, year: c.year, role: c.role, tags: c.tags, users: c.users, impact: c.impact, problem: c.problem, solution: c.solution, contributions: c.contributions });
    caseBy[slug] = { overview: c.overview, problem: c.problem2, role: c.role_text, contribution: c.contribution, complexity: c.complexity, approach: c.approach, outcome: c.outcome, outcomeIsStatus: c.outcomeIsStatus, highlights: c.highlights, domains: c.domains, integrations: c.integrations };
    seoProjects[slug] = c.seo || {};
  }

  const S = (key, subtitle, content) => ({ section_key: key, subtitle: subtitle == null ? '' : subtitle, content, is_visible: true });
  const sections = [
    S('hero', '', { intro: hero.intro, highlights: hero.highlights }),
    S('about', '', { paragraphs: about.paragraphs }),
    S('impact', impact.subtitle, { cards: impact.cards }),
    S('projects', extras.projectsSubtitle, { projects }),
    S('delivery-model', delivery.subtitle, { cards: delivery.cards }),
    S('ai-method', '', { paragraphs: ai.paragraphs }),
    S('build', '', { steps: build.steps }),
    S('experience', exp.subtitle, { entries: exp.entries }),
    S('skills', '', { categories: skills.categories }),
    S('blog', extras.blogSubtitle, { max_posts: extras.maxPosts }),
    S('contact', '', { connect_text: contact.connect_text, button_label: contact.button_label, success_message: contact.success_message }),
  ];
  const data = { settings: extras.settings || {}, sections, posts: extras.posts || [] };
  return { data, seo: { home: seoHome, projects: seoProjects }, caseJson: caseBy, c2 };
}

async function loadDb(root, env, fetchImpl) {
  const { url, key } = resolveCfg(root, env);
  const rest = url + '/rest/v1/';
  const docs = await getJson(fetchImpl, rest + 'pf_documents?select=key,content,published,position,updated_at&published=eq.true&order=position.asc', key, 'pf_documents');
  if (!Array.isArray(docs) || docs.length < MIN_DOCS) throw new Error('pf_documents returned ' + (Array.isArray(docs) ? docs.length : 'non-array') + ' documents (need at least ' + MIN_DOCS + '); refusing to publish a half-empty site');

  const settingsRows = await getJson(fetchImpl, rest + 'site_settings?select=*&order=id.asc&limit=1', key, 'site_settings');
  const posts = await getJson(fetchImpl, rest + 'blog_posts?select=*&published=eq.true&order=published_at.desc', key, 'blog_posts');
  if (!Array.isArray(settingsRows) || !settingsRows[0]) throw new Error('site_settings returned no row');

  // Two section-level values are not held in pf_documents (projects subtitle, blog subtitle and max_posts).
  // Source order: public sections table, then cms-fallback/data.json, then build defaults.
  const extras = { settings: settingsRows[0], posts };
  let secs = null;
  try { secs = await getJson(fetchImpl, rest + 'sections?select=section_key,subtitle,content&section_key=in.(projects,blog)', key, 'sections'); } catch (e) { console.log('sections table unavailable (' + e.message + '), using cms-fallback'); }
  let fb = null;
  try { const p = path.join(root, 'cms-fallback', 'data.json'); if (fs.existsSync(p)) fb = JSON.parse(stripBom(fs.readFileSync(p, 'utf8'))); } catch (e) { /* ignore */ }
  const pick = (k) => (Array.isArray(secs) && secs.find((s) => s.section_key === k)) || (fb && fb.sections && fb.sections.find((s) => s.section_key === k)) || {};
  extras.projectsSubtitle = pick('projects').subtitle;
  extras.blogSubtitle = pick('blog').subtitle;
  extras.maxPosts = (pick('blog').content || {}).max_posts;

  const out = reconstruct(docs, extras);
  const stamps = docs.map((d) => Date.parse(d.updated_at)).filter((n) => !isNaN(n));
  const lastmod = stamps.length ? new Date(Math.max.apply(null, stamps)).toISOString().slice(0, 10) : null;
  console.log('sources: db ' + url + ' (' + docs.length + ' documents, ' + posts.length + ' posts), lastmod=' + lastmod);
  return Object.assign(out, { cfg: { url, key }, lastmod, source: 'db' });
}

async function load(opts) {
  opts = opts || {};
  const root = opts.root, argv = opts.argv || [], env = opts.env || process.env;
  const source = opts.source || pickSource(argv, env);
  if (source === 'db') return loadDb(root, env, opts.fetch || globalThis.fetch);
  return loadFiles(root, argv);
}

module.exports = { load, reconstruct, pickSource, MIN_DOCS };
