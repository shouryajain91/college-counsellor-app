#!/usr/bin/env node
// Persona tester for the College Counsellor app (tester's ask, 22 Dec: "build an agent to double test this app with
// some personas"). It serves the built app (dist/), opens it in headless Chrome at a phone size, and plays each student
// in personas.mjs end to end: onboarding, Home, Colleges, a college page and back, the counsellor chat from that page,
// Exams and one exam. At every step it checks for the problems testers found by hand, and writes a report with a
// full-page screenshot of each step.
//
// Nothing reaches a live service: every request that isn't to the local server is answered by a stub here (the
// counsellor server, WhatsApp alerts sign-up, account sync) or blocked (Supabase live data, anything else). No chat
// message, WhatsApp message or registration is sent anywhere.
//
//   npm run build && node scripts/persona-test/run.mjs [--out dir] [--only id,id] [--sweep 8] [--base-url url] [--headed]
//
// Exit code 1 when any finding is severe (or the run itself failed), else 0.
// The browser: Playwright's Chromium (npx playwright install chromium), or a Chrome named by --chrome or PERSONA_CHROME.

import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PERSONAS } from './personas.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// ---- options --------------------------------------------------------------------------------------------------------
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt; };
const flag = (name) => argv.includes(`--${name}`);
const OUT = path.resolve(ROOT, opt('out', 'persona-test-output'));
const ONLY = (opt('only', '') || '').split(',').filter(Boolean);
const SWEEP = Number(opt('sweep', '8')); // buttons tried per screen to find dead or looping buttons (0 turns it off)
const BASE_URL = opt('base-url', '');
const CHROME = opt('chrome', process.env.PERSONA_CHROME || '');
const VIEW = { width: 412, height: 915 };
const KEYBOARD = 330; // a phone keyboard's height: the viewport shrinks by this much while an input has focus

// The app's live servers. Requests to them get a stub answer; anything else off this machine is blocked.
const AI_HOST = 'college-finder-eosin.vercel.app';

// ---- findings -------------------------------------------------------------------------------------------------------
/** severe: fails the run. moderate: a real problem to fix. minor: worth a look. */
const findings = [];
let current = { persona: '-', step: '-', shot: '' };
function find(severity, check, message, extra = {}) {
  findings.push({ severity, check, message, persona: current.persona, step: current.step, shot: current.shot, ...extra });
  const tag = severity === 'severe' ? 'SEVERE' : severity === 'moderate' ? 'moderate' : 'minor';
  console.log(`    [${tag}] ${check}: ${message}`);
}

// ---- the local server for dist/ -----------------------------------------------------------------------------------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
function serve(dir) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      let file = path.join(dir, decodeURIComponent(u.pathname));
      if (!file.startsWith(dir)) { res.writeHead(403).end(); return; }
      if (!existsSync(file) || statSync(file).isDirectory()) file = path.join(dir, 'index.html');
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, url: `http://127.0.0.1:${srv.address().port}/` }));
  });
}

// ---- dates the app's data holds, with how sure each one is --------------------------------------------------------
function loadDates() {
  const file = path.join(OUT, 'dates.json');
  const bin = path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'vitest.cmd' : 'vitest');
  const r = spawnSync(bin, ['run', '--config', 'scripts/persona-test/vitest.dates.config.ts'], { cwd: ROOT, env: { ...process.env, PERSONA_DATES_OUT: file }, encoding: 'utf8' });
  if (r.status !== 0 || !existsSync(file)) {
    console.log('  Could not read the exam dates from the app data, so date labels are not checked.\n', (r.stdout ?? '') + (r.stderr ?? ''));
    return null;
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}

// ---- helpers that run in the page ---------------------------------------------------------------------------------
/** Everything a step checks, read from the page in one go. */
function readPage() {
  const UI_KEY = 'college-counsellor:ui:v1';
  let ui = {};
  try { ui = JSON.parse(localStorage.getItem(UI_KEY) || '{}'); } catch { /* none */ }
  const stack = Array.isArray(ui.stack) ? ui.stack : [];
  const text = document.body.innerText;
  const html = document.documentElement.outerHTML;
  // "undefined", "NaN", "null" or "[object Object]" in what the student can read, or in labels a screen reader reads
  const bad = [];
  const BAD = /\b(undefined|NaN|null)\b|\[object Object\]/g;
  for (const m of text.matchAll(BAD)) bad.push(text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 30).replace(/\s+/g, ' ').trim());
  for (const el of document.querySelectorAll('[aria-label],[placeholder],[title],[alt]')) {
    for (const a of ['aria-label', 'placeholder', 'title', 'alt']) {
      const v = el.getAttribute(a);
      if (v && /\b(undefined|NaN|null)\b|\[object Object\]/.test(v)) bad.push(`${a}="${v}"`);
    }
  }
  const owner = /shourya/i.test(html) || /shourya/i.test(document.title);
  const ownerAt = owner ? (html.match(/.{0,60}shourya.{0,40}/i)?.[0] ?? '') : '';
  const txt = (el) => (el ? el.innerText.replace(/\s+/g, ' ').trim() : '');
  const own = (el) => (el ? [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim() : '');
  const matchCards = [...document.querySelectorAll('main .card.match')].map((el) => ({
    name: txt(el.querySelector('.match-title strong')), course: txt(el.querySelector('.match-course')) || null, other: txt(el.querySelector('.other-line')) || null,
  }));
  const rowCards = [...document.querySelectorAll('main .row-card')].map((el) => ({ name: txt(el.querySelector('strong')), text: txt(el) }));
  const tlRows = [...document.querySelectorAll('main .tl-row')].map((el) => ({
    title: txt(el.querySelector('.tl-body > span')), short: txt(el.querySelector('.tl-date strong')), label: txt(el.querySelector('.tl-body small')),
  }));
  const examRows = [...document.querySelectorAll('main .exam-row')].map((el) => ({ name: own(el.querySelector('.exam-text strong')) || txt(el.querySelector('.exam-text strong')), line: txt(el.querySelector('.exam-text small')) }));
  const heroBadges = txt(document.querySelector('main .hero-card .stats'));
  const h1 = txt(document.querySelector('main .topbar h1, .wizard .q-title, .welcome h1, .finding h2, main h1'));
  const wizard = document.querySelector('.wizard') ? { title: txt(document.querySelector('.q-title')), step: txt(document.querySelector('.step-count')), body: txt(document.querySelector('.wizard-body .q-hint')) } : null;
  const main = document.querySelector('main.screen');
  return {
    stack, top: stack[stack.length - 1] ?? null, scrollY: Math.round(window.scrollY), innerWidth, innerHeight,
    scrollWidth: document.scrollingElement.scrollWidth, bad, owner, ownerAt, matchCards, rowCards, tlRows, examRows, heroBadges, h1, wizard,
    hasMain: !!main, dialog: !!document.querySelector('[role="dialog"]'), toast: txt(document.querySelector('.toast')),
  };
}

/** A fingerprint of the screen, to tell whether a tap did anything. */
function signature() {
  let ui = {};
  try { ui = JSON.parse(localStorage.getItem('college-counsellor:ui:v1') || '{}'); } catch { /* none */ }
  const main = document.querySelector('main.screen') ?? document.querySelector('.app');
  const t = (main?.innerText ?? '') + '|' + [...document.querySelectorAll('[role="dialog"], .toast, .sheet')].map((e) => e.innerText).join('|')
    + '|' + [...document.querySelectorAll('[role="switch"]')].map((e) => e.getAttribute('aria-checked')).join();
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  return {
    stack: JSON.stringify(ui.stack ?? null), len: Array.isArray(ui.stack) ? ui.stack.length : 0, top: JSON.stringify(Array.isArray(ui.stack) ? ui.stack[ui.stack.length - 1] : null),
    hash: h, url: location.href, wizard: document.querySelector('.step-count')?.textContent ?? '', title: document.querySelector('.q-title, main .topbar h1')?.textContent ?? '',
    calls: (window.__pt?.calls ?? []).length,
  };
}

/** Where the focused input is once the keyboard is up, and what covers it. */
function focusedInputCover() {
  const el = document.activeElement;
  if (!el || el === document.body || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return { none: true, tag: el?.tagName ?? '' };
  const b = el.getBoundingClientRect();
  const desc = (x) => `${x.tagName.toLowerCase()}${x.className && typeof x.className === 'string' ? '.' + x.className.trim().split(/\s+/).join('.') : ''}`;
  const covers = [];
  const cx = b.left + b.width / 2, cy = b.top + Math.min(b.height / 2, 22);
  if (cy >= 0 && cy <= innerHeight) {
    const hit = document.elementFromPoint(cx, cy);
    if (hit && !(hit === el || el.contains(hit) || hit.contains(el))) covers.push(desc(hit));
  }
  for (const x of document.querySelectorAll('body *')) {
    if (x === el || x.contains(el) || el.contains(x)) continue;
    const cs = getComputedStyle(x);
    if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
    const r = x.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const overlap = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
    const side = Math.min(r.right, b.right) - Math.max(r.left, b.left);
    if (overlap > 4 && side > 4 && !covers.includes(desc(x))) covers.push(desc(x));
  }
  return { top: Math.round(b.top), bottom: Math.round(b.bottom), vh: innerHeight, covers, name: el.getAttribute('placeholder') || el.getAttribute('aria-label') || el.name || el.type };
}

/** Buttons on the current screen worth tapping to see whether they do anything. */
function sweepButtons() {
  const root = document.querySelector('main.screen');
  if (!root) return [];
  const all = [...root.querySelectorAll('button, [role="button"]')];
  const out = [];
  all.forEach((b, i) => {
    const r = b.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || b.disabled || b.closest('[hidden]')) return;
    if (b.hasAttribute('aria-pressed') || b.getAttribute('role') === 'tab' || b.classList.contains('heart') || b.closest('.tabbar')) return;
    const label = (b.getAttribute('aria-label') || b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 70);
    if (!label || label === 'Back') return;
    out.push({ i, label });
  });
  return out;
}

// ---- the run ------------------------------------------------------------------------------------------------------
async function loadPlaywright() {
  for (const m of [process.env.PERSONA_PLAYWRIGHT, 'playwright', 'playwright-core'].filter(Boolean)) {
    try { return await import(m); } catch { /* try the next */ }
  }
  throw new Error('Playwright is not installed. Run npm ci (it is a devDependency), then npx playwright install chromium.');
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function main() {
  // Clear the last run's output, but only a folder that holds nothing else (so --out can never delete other files).
  if (existsSync(OUT) && existsSync(path.join(OUT, 'findings.json')) && OUT !== ROOT) rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const dist = path.join(ROOT, 'dist');
  let server = null;
  let base = BASE_URL;
  if (!base) {
    if (!existsSync(path.join(dist, 'index.html'))) throw new Error('dist/ has no build. Run npm run build first (npm run persona-test does).');
    server = await serve(dist);
    base = server.url;
  }
  const dates = loadDates();
  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({ headless: !flag('headed'), ...(CHROME ? { executablePath: CHROME } : {}), args: ['--disable-dev-shm-usage'] });
  const results = [];
  const swept = new Set();
  const personas = PERSONAS.filter((p) => !ONLY.length || ONLY.includes(p.id));
  console.log(`Persona test: ${personas.length} students against ${base}`);
  try {
    for (const p of personas) {
      const r = { persona: p, steps: [], chats: [], failed: false };
      results.push(r);
      await runPersona(browser, base, p, dates, swept, r).catch((e) => {
        r.failed = true;
        find('severe', 'run', `The run stopped: ${String(e?.message ?? e).split('\n')[0]}`);
      });
    }
  } finally {
    await browser.close();
    server?.srv.close();
  }
  writeReport(results, base);
  const severe = findings.filter((f) => f.severity === 'severe').length;
  console.log(`\nDone: ${findings.length} findings (${severe} severe). Report: ${path.relative(ROOT, path.join(OUT, 'report.md'))}`);
  process.exit(severe ? 1 : 0);
}

async function runPersona(browser, base, p, dates, swept, result) {
  console.log(`\n== ${p.id}: ${p.about}`);
  const dir = path.join(OUT, p.id);
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({
    viewport: VIEW, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata',
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 PersonaTest',
  });
  // Links that would open WhatsApp, a share sheet or another site are recorded instead.
  await context.addInitScript(() => {
    window.__pt = { calls: [] };
    window.open = (u) => { window.__pt.calls.push(['open', String(u)]); return null; };
    try { navigator.share = async (d) => { window.__pt.calls.push(['share', JSON.stringify(d)]); }; } catch { /* read-only */ }
    try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__pt.calls.push(['copy', t]); } } }); } catch { /* read-only */ }
  });
  const chats = result.chats;
  await context.route('**/*', async (route) => {
    const req = route.request();
    let u;
    try { u = new URL(req.url()); } catch { return route.continue(); }
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return route.continue();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.hostname === AI_HOST && u.pathname === '/api/app-chat') {
      if (req.method() === 'GET') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ready: true }) });
      let body = {};
      try { body = JSON.parse(req.postData() || '{}'); } catch { /* not JSON */ }
      const json = (o) => route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(o) });
      if (body.action === 'register') return json({ id: `persona-${p.id}`, token: 'persona-test-token' });
      if (body.action === 'chat') {
        chats.push({ text: body.text, college: body.college ?? null, at: current.step });
        const text = `Persona test stub answer${body.college ? ` about ${body.college.name}` : ''}. Nothing was sent to the real counsellor.`;
        if (body.stream) {
          return route.fulfill({ status: 200, headers: cors, contentType: 'application/x-ndjson', body: `${JSON.stringify({ d: text, r: 0 })}\n${JSON.stringify({ done: true, text, chips: [] })}\n` });
        }
        return json({ text, chips: [] });
      }
      if (body.action === 'history') return json({ messages: [], linked: false, canLink: false });
      if (body.action === 'alerts') return json({ items: [] });
      return json({ ok: true });
    }
    if (u.hostname === AI_HOST) return route.fulfill({ status: 503, headers: cors, contentType: 'application/json', body: JSON.stringify({ error: 'stubbed by the persona test' }) });
    return route.abort('blockedbyclient');
  });

  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => find('severe', 'page error', `${e.message}`.slice(0, 300)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = m.location()?.url ?? '';
    // failed calls to the stubbed servers are expected noise
    if (/Failed to load resource|ERR_BLOCKED_BY_CLIENT|net::ERR_FAILED/.test(m.text()) && (!loc || !/127\.0\.0\.1|localhost/.test(loc) || /status of 503/.test(m.text()))) return;
    find('moderate', 'console error', m.text().slice(0, 300));
  });
  context.on('page', (pg) => { if (pg !== page) void pg.close(); });

  const steps = result.steps;
  let n = 0;
  const settle = async (ms = 450) => {
    await page.waitForTimeout(ms);
    await page.evaluate(() => document.fonts?.ready).catch(() => {});
  };

  /** One step: read the page, run the checks, take a full-page screenshot. */
  const step = async (name, o = {}) => {
    n++;
    const shot = `${p.id}/${String(n).padStart(2, '0')}-${slug(name)}.png`;
    current = { persona: p.id, step: `${n}. ${name}`, shot };
    console.log(`  ${n}. ${name}`);
    await settle(o.wait ?? 450);
    const info = await page.evaluate(readPage);
    if (o.top && info.scrollY > 4) find('moderate', 'opens scrolled down', `${name} opened scrolled ${info.scrollY}px down instead of at the top`);
    if (o.restoreTo != null && Math.abs(info.scrollY - o.restoreTo) > 60) find('moderate', 'back loses place', `Back returned to ${info.scrollY}px, but the student had left this screen at ${o.restoreTo}px`);
    if (info.scrollWidth > info.innerWidth + 2) find('moderate', 'sideways scroll', `The page is ${info.scrollWidth}px wide on a ${info.innerWidth}px phone, so it scrolls sideways`);
    for (const b of [...new Set(info.bad)].slice(0, 5)) find('severe', 'broken text', `Shows "${b}"`);
    if (info.owner) find('severe', 'owner name shown', `The page contains the owner's name: …${info.ownerAt}…`);
    checkCards(info, p, name);
    if (dates) checkDates(info, dates, name, o.exam);
    if (info.wizard) {
      const words = info.wizard.body.split(/\s+/).filter(Boolean).length;
      if (words > 35) find('minor', 'long onboarding copy', `"${info.wizard.title}": the line under the question is ${words} words long`);
      if (info.wizard.title.length > 70) find('minor', 'long onboarding copy', `The question "${info.wizard.title}" is ${info.wizard.title.length} characters long`);
    }
    await page.screenshot({ path: path.join(OUT, shot), fullPage: true }).catch(() => {});
    steps.push({ n, name, shot, screen: info.top?.name ?? (info.wizard ? 'onboarding' : '-'), scrollY: info.scrollY });
    return info;
  };

  /** Closes a sheet that opened by itself (a score sheet, say), so it doesn't sit over the tab bar. */
  const closeSheets = async () => {
    for (let i = 0; i < 3 && (await page.locator('.sheet-wrap').count()); i++) {
      find('minor', 'sheet opened by itself', `A sheet ("${(await page.locator('.sheet-head h2').first().innerText().catch(() => ''))}") was open over the screen`);
      await page.locator('.sheet-head button[aria-label="Close"]').first().click().catch(() => page.keyboard.press('Escape'));
      await settle(300);
    }
  };

  /** Taps something that should move the student on, and reports it when nothing changes or it opens the same screen again. */
  const tap = async (locator, what, o = {}) => {
    const before = await page.evaluate(signature);
    await locator.click({ timeout: 8000 });
    await settle(o.wait ?? 600);
    const after = await page.evaluate(signature);
    if (o.moves !== false) {
      const same = before.stack === after.stack && before.hash === after.hash && before.wizard === after.wizard && before.title === after.title && before.calls === after.calls;
      if (same) find('severe', 'button does nothing', `"${what}" left the screen exactly as it was`);
      else if (after.len > before.len && after.top === before.top) find('severe', 'button loops', `"${what}" opened the same screen again on top of itself`);
    }
    return after;
  };

  /** Focuses an input the way a tap does, raises a phone-sized keyboard, and checks the input is still in view and uncovered. */
  const keyboard = async (locator, what) => {
    await locator.click({ timeout: 8000 });
    await page.setViewportSize({ width: VIEW.width, height: VIEW.height - KEYBOARD });
    await page.waitForTimeout(800); // the app scrolls a focused input into view after 300 ms, smoothly
    const r = await page.evaluate(focusedInputCover);
    const shot = `${p.id}/${String(n).padStart(2, '0')}-keyboard-${slug(what)}.png`;
    await page.screenshot({ path: path.join(OUT, shot) }).catch(() => {});
    const was = current.shot;
    current.shot = shot;
    if (r.none) find('moderate', 'keyboard', `${what}: the input lost focus when the keyboard came up`);
    else if (r.bottom > r.vh || r.top < 0) find('severe', 'keyboard covers input', `${what}: with the keyboard up the input is at ${r.top}-${r.bottom}px, outside the ${r.vh}px the student can see`);
    else if (r.covers.length) find('severe', 'keyboard covers input', `${what}: with the keyboard up the input is covered by ${r.covers.join(', ')}`);
    current.shot = was;
    await page.setViewportSize(VIEW);
    await page.waitForTimeout(200);
  };

  /** Taps each button on this screen once (from the same saved state each time) to find buttons that do nothing or loop. */
  const sweep = async (screen) => {
    if (!SWEEP) return;
    const saved = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]))));
    const restore = async () => {
      await page.evaluate((s) => { localStorage.clear(); for (const [k, v] of Object.entries(JSON.parse(s))) localStorage.setItem(k, v); }, saved);
      await page.reload();
      await page.waitForSelector('main.screen', { timeout: 10000 });
      await settle(500);
    };
    const list = (await page.evaluate(sweepButtons)).filter((b) => !swept.has(`${screen}|${b.label.replace(/\d+/g, '#')}`)).slice(0, SWEEP);
    if (!list.length) return;
    console.log(`     trying ${list.length} buttons on ${screen}`);
    for (const b of list) {
      swept.add(`${screen}|${b.label.replace(/\d+/g, '#')}`);
      await restore();
      const loc = page.locator('main.screen').locator('button, [role="button"]').nth(b.i);
      if (!(await loc.count())) continue;
      const label = ((await loc.getAttribute('aria-label').catch(() => null)) || (await loc.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim().slice(0, 70);
      if (label !== b.label) continue; // the screen came back different after reloading; skip this one
      const before = await page.evaluate(signature);
      try {
        await loc.click({ timeout: 4000 });
      } catch (e) {
        const m = String(e?.message ?? e);
        const by = m.match(/<([a-z]+[^>]*)> (?:from <[^>]*> subtree )?intercepts pointer events/);
        find('minor', 'button hard to tap', `"${b.label}" on ${screen} can't be tapped${by ? `: <${by[1].slice(0, 80)}> is on top of it` : ''}`);
        continue;
      }
      await settle(700);
      const after = await page.evaluate(signature);
      const same = before.stack === after.stack && before.hash === after.hash && before.calls === after.calls && before.url === after.url;
      if (same) find('moderate', 'button does nothing', `"${b.label}" on ${screen} left the screen exactly as it was`);
      else if (after.len > before.len && after.top === before.top) find('severe', 'button loops', `"${b.label}" on ${screen} opened the same screen again on top of itself`);
      else if (after.len > before.len) {
        // A new screen: it should open at the top, and its Back should bring the student here.
        const y = await page.evaluate(() => window.scrollY);
        if (y > 4) find('moderate', 'opens scrolled down', `"${b.label}" on ${screen} opened ${JSON.parse(after.top)?.name ?? 'a screen'} scrolled ${Math.round(y)}px down`);
        const back = page.locator('main.screen .topbar button[aria-label="Back"]').first();
        if (await back.count()) {
          await back.click({ timeout: 4000 }).catch(() => {});
          await settle(500);
          const home = await page.evaluate(signature);
          if (home.top !== before.top) find('moderate', 'back goes elsewhere', `Back from the screen "${b.label}" opened did not return to ${screen}`);
        } else if (JSON.parse(after.top)?.name !== 'paywall') {
          find('minor', 'no way back', `"${b.label}" on ${screen} opened ${JSON.parse(after.top)?.name ?? 'a screen'} with no Back button`);
        }
      }
    }
    await restore();
  };

  try {
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('.welcome', { timeout: 15000 });
    await step('Welcome', { top: true });

    // ---- onboarding
    if (p.demo) {
      await tap(page.getByRole('button', { name: 'See an example' }), 'See an example');
      for (let i = 0; i < 8 && (await page.locator('.wizard-foot .btn-primary', { hasText: /Next|Start my profile/ }).count()); i++) {
        const btn = page.locator('.wizard-foot .btn-primary');
        const label = (await btn.innerText()).trim();
        await step(`Demo: ${await page.locator('.q-title').innerText().catch(() => label)}`, { top: true });
        await tap(btn, label);
        if (/Start my profile/.test(label)) break;
      }
    } else {
      await tap(page.getByRole('button', { name: /Get started/ }), 'Get started');
    }
    await onboard(page, p, { step, tap, keyboard });
    await page.waitForSelector('main.screen', { timeout: 15000 }).catch(() => find('severe', 'onboarding', 'Home did not open after "See my colleges"'));
    await settle(800);
    await step('Home', { top: true });
    await sweep('home');

    // ---- Colleges, a college page and back
    await closeSheets();
    await tap(page.locator('.tabbar button', { hasText: 'Colleges' }), 'Colleges tab');
    await step('Colleges', { top: true });
    if (await page.locator('.tab-tip').count()) {
      await page.locator('.tab-tip button').click();
      await settle(200);
      if (await page.locator('.tab-tip').count()) find('severe', 'tab tip', '"Got it" does not close the tip');
    } else find('moderate', 'tab tip', 'No tip on the first visit to Colleges');
    await answerLater(page, p, { step, tap });
    const card = page.locator('main.screen .card.match, main.screen .row-card');
    const cards = await card.count();
    if (!cards) find('moderate', 'no colleges', `Colleges shows no college for ${p.about}`);
    else {
      const pick = card.nth(Math.min(3, cards - 1));
      await pick.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      const leftAt = await page.evaluate(() => Math.round(window.scrollY));
      const collegeName = (await pick.locator('strong').first().innerText().catch(() => '')).trim();
      await tap(pick, `college card ${collegeName}`);
      const col = await step(`College page: ${collegeName}`, { top: true });
      if (col.top?.name !== 'college') find('severe', 'college card', `Tapping ${collegeName} opened ${col.top?.name ?? 'nothing'}, not its page`);
      await sweep('college page');
      await tap(page.locator('main.screen .topbar button[aria-label="Back"]').first(), 'Back from the college page');
      await step('Back on Colleges', { restoreTo: leftAt });

      // ---- the counsellor, from the college page
      const reopened = await tap(card.nth(Math.min(3, cards - 1)), `college card ${collegeName} again`);
      const chatFrom = reopened.top; // the college page the chat is opened from
      await settle(400);
      const ask = page.locator('main.screen .cp-bottom button', { hasText: /Ask about/ });
      if (!(await ask.count())) find('moderate', 'chat from college', `${collegeName}'s page has no Ask about button`);
      else {
        await tap(ask.first(), 'Ask about this college');
        const chat = await step('Counsellor chat about the college', { top: false });
        const about = (await page.locator('.chat-about').count()) ? (await page.locator('.chat-about').innerText()).replace(/\s+/g, ' ').trim() : '';
        if (!about) find('severe', 'chat loses the college', `The chat opened from ${collegeName}'s page doesn't say it is about ${collegeName}`);
        else if (!sameCollege(about, collegeName)) find('moderate', 'chat names another college', `Chat opened from ${collegeName} says "${about}"`);
        const starter = page.locator('.chips.suggest .chip').first();
        const sent0 = chats.length;
        if (await starter.count()) {
          await starter.click();
          await waitForReply(page);
          await step('Chat: first question about the college', { wait: 300 });
        }
        const box = page.locator('.composer input');
        await keyboard(box, 'chat message box');
        await box.fill('And what are the hostel fees there?');
        await page.locator('.composer button[aria-label="Send"]').click().catch(() => box.press('Enter'));
        await waitForReply(page);
        await step('Chat: follow-up question', { wait: 300 });
        const mine = chats.slice(sent0);
        const wantId = chat.top?.college?.id ?? JSON.parse(chatFrom ?? 'null')?.id;
        if (!mine.length) find('moderate', 'chat', 'No question reached the (stubbed) counsellor; answers came from the app\'s own data');
        mine.forEach((m, i) => {
          if (!m.college) find('severe', 'chat loses the college', `Question ${i + 1} ("${m.text}") went to the counsellor without the college it is about`);
          else if (wantId && m.college.id !== wantId) find('severe', 'chat loses the college', `Question ${i + 1} was sent about college ${m.college.id} (${m.college.name}), not ${wantId}`);
        });
        if (!(await page.locator('.chat-about').count())) find('severe', 'chat loses the college', 'After the follow-up, the chat no longer says which college it is about');
        // Back from the chat should bring the student to the college page they came from (owner's rule, 14 Dec).
        await tap(page.locator('main.screen .topbar button[aria-label="Back"]').first(), 'Back from the chat');
        const backTo = await step('Back from the chat');
        if (JSON.stringify(backTo.top) !== chatFrom) find('moderate', 'back goes elsewhere', `Back from the chat opened ${backTo.top?.name ?? 'nothing'}, not ${collegeName}'s page`);
      }
      // leave the college page
      while ((await page.evaluate(() => JSON.parse(localStorage.getItem('college-counsellor:ui:v1') || '{}').stack?.length ?? 1)) > 1) {
        const back = page.locator('main.screen .topbar button[aria-label="Back"]').first();
        if (!(await back.count())) break;
        await back.click();
        await settle(300);
      }
    }

    // ---- Exams and one exam
    await closeSheets();
    await tap(page.locator('.tabbar button', { hasText: 'Exams' }), 'Exams tab');
    await step('Exams', { top: true });
    const search = page.locator('main.screen input[type="search"]');
    if (await search.count()) {
      await keyboard(search, 'exam search');
      await search.fill(p.exam);
      await settle(300);
    }
    let row = page.locator('main.screen .exam-row').filter({ has: page.locator('.exam-text strong', { hasText: new RegExp(`^${esc(p.exam)}`) }) });
    if (!(await row.count())) {
      // the search may hide it behind the stream tabs: try All
      await page.locator('main.screen .chips.scroll .chip', { hasText: /^All$/ }).first().click().catch(() => {});
      await settle(300);
      row = page.locator('main.screen .exam-row').filter({ has: page.locator('.exam-text strong', { hasText: new RegExp(`^${esc(p.exam)}`) }) });
    }
    if (!(await row.count())) find('moderate', 'exam missing', `Searching Exams for ${p.exam} finds nothing`);
    else {
      await search.fill('').catch(() => {});
      await settle(300);
      const again = page.locator('main.screen .exam-row').filter({ has: page.locator('.exam-text strong', { hasText: new RegExp(`^${esc(p.exam)}`) }) });
      const target = (await again.count()) ? again.first() : row.first();
      await target.scrollIntoViewIfNeeded();
      const leftAt = await page.evaluate(() => Math.round(window.scrollY));
      await tap(target, `exam ${p.exam}`);
      await step(`Exam: ${p.exam}`, { top: true, exam: p.exam });
      await sweep('exam page');
      await tap(page.locator('main.screen .topbar button[aria-label="Back"]').first(), 'Back from the exam');
      await step('Back on Exams', { restoreTo: leftAt });
    }
  } finally {
    await context.close();
  }
}

/** Fills the short start with the persona's answers, one screen at a time, by the screen's title. */
async function onboard(page, p, { step, tap, keyboard }) {
  for (let guard = 0; guard < 8; guard++) {
    if (!(await page.locator('.wizard .q-title').count())) return;
    const title = (await page.locator('.wizard .q-title').innerText()).trim();
    const cont = page.locator('.wizard-foot .btn-primary');
    await step(`Onboarding: ${title}`, { top: true });
    if (/Tell us about you/i.test(title)) {
      if (await cont.isEnabled()) find('moderate', 'onboarding', 'Continue is on before a class and stream are picked');
      await pickTile(page, p.cls === 'Finished Class 12' ? 'Finished 12' : p.cls);
      await pickTile(page, p.stream);
      const box = page.locator('.wizard-body input.es-input');
      await keyboard(box, 'name');
      await box.fill(p.name);
    } else if (/Your state and category/i.test(title)) {
      const box = page.locator('.state-picker input');
      await keyboard(box, 'state search');
      await box.fill(p.state);
      await page.locator('.state-list button.state', { hasText: new RegExp(`^${esc(p.state)}$`) }).first().click();
      await page.waitForTimeout(150);
      if (await cont.isEnabled()) find('moderate', 'onboarding', 'Continue is on before a category is picked');
      await pickTile(page, p.category);
    } else if (/Which exams are you taking/i.test(title)) {
      if (p.exams) {
        const all = page.locator('.wizard-body button', { hasText: /^Show all/ });
        if ((await all.count())) {
          const first = await chipStates(page);
          if (p.exams.some((e) => !first.some((c) => c.label === e))) await tap(all, 'Show all exams');
        }
        const chips = await chipStates(page);
        for (const c of chips) if (p.exams.includes(c.label) !== c.on) await page.locator(PICKS).nth(c.i).click();
        for (const e of p.exams) if (!chips.some((c) => c.label === e)) find('moderate', 'onboarding', `${e} is not offered on the exams step for ${p.stream}`);
        await page.waitForTimeout(150);
      }
      if (!(await chipStates(page)).some((c) => c.on)) find('severe', 'onboarding', 'No exam is ticked, so the student cannot go on');
    } else if (/Do you have a result yet/i.test(title)) {
      for (const card of await page.locator('.es-score').all()) {
        const v = p.scores?.[(await card.locator('.es-label').innerText()).trim()];
        if (v != null) await card.locator('.big-number input').first().fill(String(v));
      }
    } else if (/You're all set/i.test(title)) {
      const box = page.locator('.phone-input input');
      await keyboard(box, 'mobile number');
      await box.fill(`+91 ${p.phone}`);
      if (await box.inputValue() !== p.phone) find('severe', 'number', `A pasted +91 number became "${await box.inputValue()}"`);
      if (await page.locator('.es-wa-card').getAttribute('aria-checked') !== 'false') find('severe', 'consent', 'WhatsApp alerts are on before the student chose them');
      await tap(page.locator('.es-wa-card'), 'Get alerts on WhatsApp');
      if (await page.locator('.es-wa-card').getAttribute('aria-checked') !== 'true') find('severe', 'consent', 'Tapping "Get alerts on WhatsApp" does not turn it on');
      if (await page.locator('.wizard input[type="checkbox"]').count()) find('moderate', 'consent', 'A second consent is asked after the WhatsApp choice');
      await step('Onboarding: WhatsApp alerts chosen, number filled in', { wait: 200 });
    } else find('moderate', 'onboarding', `A screen the test doesn't know: "${title}"`);
    if (!(await cont.isEnabled())) { find('severe', 'onboarding blocked', `"${title}": the button stays off after the student answered`); return; }
    await tap(cont, `${(await cont.innerText()).trim()} on "${title}"`);
  }
  find('severe', 'onboarding', 'Onboarding did not end after 8 screens');
}

/** Answers the branch question that now comes up on Colleges, in its sheet, when the persona has one in mind. */
async function answerLater(page, p, { step, tap }) {
  const card = page.locator('.es-later');
  if (!p.branches?.length) return;
  if (!(await card.count())) { find('moderate', 'asked later', 'Colleges does not ask for a branch'); return; }
  await tap(card.locator('.btn-primary'), 'Pick a branch');
  await step('Colleges: the branch question in a sheet', { wait: 200 });
  for (const b of p.branches) {
    const chip = page.locator('.sheet button.chip', { hasText: b }).first();
    if (await chip.count()) await chip.click(); else find('minor', 'asked later', `"${b}" is not offered`);
  }
  await tap(page.locator('.sheet-foot .btn-primary'), 'Save the branch');
  await step('Colleges after the branch is saved', { wait: 300 });
}

async function pickTile(page, label) {
  const btn = page.locator('.wizard-body button.es-pick').filter({ has: page.locator('strong', { hasText: new RegExp(`^${esc(label)}$`) }) });
  if (!(await btn.count())) { find('moderate', 'onboarding', `No "${label}" on this screen`); return; }
  await btn.first().click();
  if ((await btn.first().getAttribute('aria-pressed')) !== 'true') find('moderate', 'onboarding', `Tapping "${label}" didn't select it`);
}

/** The chips on the current onboarding question: their own label (without the small line under it) and whether ticked. */
// Picks on a step: plain chips, or the exam step's tiles (name in <strong>), both with aria-pressed.
const PICKS = '.wizard-body button.chip, .wizard-body button.ep-tile';
function chipStates(page) {
  return page.evaluate((sel) => [...document.querySelectorAll(sel)].map((b, i) => ({
    i, on: b.getAttribute('aria-pressed') === 'true',
    label: (b.classList.contains('ep-tile') ? b.querySelector('strong')?.textContent ?? '' : [...b.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent).join('')).trim(),
  })), PICKS);
}

async function waitForReply(page) {
  await page.waitForTimeout(400);
  await page.waitForFunction(() => !document.querySelector('.typing-dots, .caret'), null, { timeout: 20000 }).catch(() => find('moderate', 'chat', 'The answer was still being written after 20 seconds'));
  await page.waitForTimeout(600);
}

const norm = (s) => s.toLowerCase().replace(/^asking about\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const sameCollege = (about, name) => { const a = norm(about), b = norm(name); return !!a && !!b && (a.includes(b) || b.includes(a) || a.split(' ')[0] === b.split(' ')[0]); };

// ---- checks on what a screen shows --------------------------------------------------------------------------------
function checkCards(info, p, screen) {
  const noCourse = info.matchCards.filter((c) => !c.course && !c.other);
  if (noCourse.length) find('moderate', 'card without course', `${noCourse.length} of ${info.matchCards.length} college cards on ${screen} don't say which course the chance is for (e.g. ${noCourse.slice(0, 3).map((c) => c.name).join(', ')})`);
  const wrong = info.matchCards.filter((c) => c.course && p.courseHint && !p.courseHint.test(c.course));
  if (wrong.length) find('moderate', 'wrong course', `${wrong.length} cards on ${screen} name a course that doesn't fit ${p.about}: ${wrong.slice(0, 3).map((c) => `${c.name}: "${c.course}"`).join('; ')}`);
  const rowsNoCourse = info.rowCards.filter((c) => p.courseHint && !p.courseHint.test(c.text));
  if (info.rowCards.length && rowsNoCourse.length === info.rowCards.length) find('minor', 'card without course', `None of the ${info.rowCards.length} college rows on ${screen} names a course (e.g. ${rowsNoCourse.slice(0, 2).map((c) => c.name).join(', ')})`);
}

const SURE = (conf) => (conf === 'exact' ? '' : conf === 'tentative' ? 'tentative' : 'expected');
const shownSure = (s) => (/tentative/i.test(s) ? 'tentative' : /expected|estimate/i.test(s) ? 'expected' : '');
const fmtShort = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
function checkDates(info, dates, screen, exam) {
  const byKey = new Map();
  for (const it of dates.items) {
    const k = `${it.title}|${fmtShort(it.date)}`;
    byKey.set(k, [...(byKey.get(k) ?? []), it.conf]);
  }
  const wrong = [];
  let unchecked = 0;
  for (const r of info.tlRows) {
    const confs = byKey.get(`${r.title}|${r.short}`);
    if (!confs) { unchecked++; continue; }
    const want = SURE(confs[0]), got = shownSure(r.label);
    if (want !== got) wrong.push(`${r.title} on ${r.short} is marked "${got || 'confirmed (no mark)'}" but the date is ${want || 'confirmed'}`);
  }
  for (const r of info.examRows) {
    const e = dates.exams[r.name];
    if (!e) { unchecked++; continue; }
    if (!e.next) { if (!/not announced/i.test(r.line)) wrong.push(`${r.name}: shows "${r.line}" but has no date to come`); continue; }
    const want = SURE(e.next.conf), got = shownSure(r.line);
    if (want !== got) wrong.push(`${r.name}: "${r.line}" is marked "${got || 'confirmed (no mark)'}" but its next date is ${want || 'confirmed'}`);
  }
  if (exam && info.heroBadges != null && dates.exams[exam]) {
    const want = SURE(dates.exams[exam].conf), got = shownSure(info.heroBadges);
    if (want !== got) wrong.push(`${exam}'s header says "${got || 'nothing'}" about its dates, but they are ${want || 'confirmed'}`);
  }
  if (wrong.length) find('moderate', 'date label', `${wrong.length} dates on ${screen} have the wrong label: ${wrong.slice(0, 4).join('; ')}`, { all: wrong });
  if (unchecked) console.log(`     (${unchecked} dates on ${screen} not in the exam data, not checked)`);
}

// ---- the report ---------------------------------------------------------------------------------------------------
function writeReport(results, base) {
  const sev = ['severe', 'moderate', 'minor'];
  const count = (s) => findings.filter((f) => f.severity === s).length;
  const L = [];
  L.push('# Persona test report', '');
  L.push(`Run ${new Date().toISOString()} against ${base} at ${VIEW.width}x${VIEW.height}, keyboard ${KEYBOARD}px. Every call to the live servers was stubbed.`, '');
  L.push(`**${findings.length} findings: ${count('severe')} severe, ${count('moderate')} moderate, ${count('minor')} minor.** Severe findings fail the run.`, '');
  L.push('| Persona | Steps | Severe | Moderate | Minor |', '|---|---|---|---|---|');
  for (const r of results) {
    const mine = findings.filter((f) => f.persona === r.persona.id);
    L.push(`| ${r.persona.id} (${r.persona.about}) | ${r.steps.length}${r.failed ? ' (stopped)' : ''} | ${mine.filter((f) => f.severity === 'severe').length} | ${mine.filter((f) => f.severity === 'moderate').length} | ${mine.filter((f) => f.severity === 'minor').length} |`);
  }
  L.push('');
  // The same problem seen by several personas is listed once.
  for (const s of sev) {
    const list = findings.filter((f) => f.severity === s);
    if (!list.length) continue;
    L.push(`## ${s[0].toUpperCase()}${s.slice(1)}`, '');
    const groups = new Map();
    for (const f of list) {
      const k = `${f.check}|${f.message}`;
      groups.set(k, [...(groups.get(k) ?? []), f]);
    }
    for (const g of groups.values()) {
      const f = g[0];
      const who = [...new Set(g.map((x) => x.persona))];
      L.push(`- **${f.check}**: ${f.message}  `, `  ${who.length > 1 ? `${who.length} personas (${who.join(', ')})` : who[0]}, at ${f.step}${f.shot ? ` ([screenshot](${f.shot}))` : ''}`);
    }
    L.push('');
  }
  L.push('## Steps', '');
  for (const r of results) {
    L.push(`### ${r.persona.id}`, '', r.persona.about, '');
    for (const st of r.steps) L.push(`${st.n}. [${st.name}](${st.shot})${st.screen !== '-' ? ` (${st.screen})` : ''}`);
    if (r.chats?.length) L.push('', `Questions the stubbed counsellor received: ${r.chats.map((c) => `"${c.text}" ${c.college ? `about ${c.college.name}` : 'with no college'}`).join('; ')}`);
    L.push('');
  }
  L.push('## What is checked', '',
    '- every new screen opens at the top; Back returns to where the student left the screen',
    '- with a phone keyboard up, the focused input is in view and nothing (bottom buttons, bars) covers it',
    '- taps that should move on do something, and never open the same screen on top of itself; up to ' + SWEEP + ' buttons a screen are tried one by one',
    '- every college card names the course its chance is for, and the course fits the student',
    "- every date's label (none for confirmed, tentative, expected) matches how sure the app's data is",
    '- no "undefined", "NaN", "null" or "[object Object]"; no console errors or page errors; the page never scrolls sideways',
    "- the owner's name appears nowhere in the page",
    '- the chat opened from a college page stays about that college, for the first question and the follow-up',
    '');
  writeFileSync(path.join(OUT, 'report.md'), L.join('\n'));
  writeFileSync(path.join(OUT, 'findings.json'), JSON.stringify(findings, null, 1));
}

main().catch((e) => {
  console.error(e?.stack ?? e);
  try { mkdirSync(OUT, { recursive: true }); find('severe', 'run', String(e?.message ?? e).split('\n')[0]); writeReport([], BASE_URL || '-'); } catch { /* nothing more to do */ }
  process.exit(1);
});
