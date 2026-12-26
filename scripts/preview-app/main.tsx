// The whole app in its new-look test version, for a made-up student, as one page to look at in a browser.
// No server is needed: the app uses the data bundled in the build. Nothing is sent anywhere: network calls are answered
// here with nothing, and sign-up, alerts and chat stay on this page.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import '../../src/styles.css';
import recorded from './recorded.json';
import { keyOf } from '../preview-college/shared';
import { DEMO, SHORTLIST } from './demo';

// Live answers saved in CI by record.ts; anything else (chat, alerts, sync) gets an empty answer and goes nowhere.
const saved = recorded as unknown as { at: string; payload: unknown; seen: Record<string, unknown> };
try { localStorage.clear(); } catch { /* private mode */ }
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input instanceof Request ? input.url : input);
  const hit = saved.seen[keyOf(url)];
  return new Response(JSON.stringify(hit ?? []), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

async function boot() {
  const live = await import('../../src/lib/live');
  try { live.applyLive(saved.payload as Parameters<typeof live.applyLive>[0]); } catch { /* bundled data stays */ }
  const store = await import('../../src/lib/store');
  const ui = await import('../../src/lib/ui');
  const hash = location.hash;
  // #get and #choose open the onboarding steps after the questions, for the sample student's answers.
  const pitch = ['#get', '#choose'].indexOf(hash);
  if (pitch >= 0) {
    const { questionsFor } = await import('../../src/screens/questions');
    const n = questionsFor(DEMO, { onboarding: true }).filter((q) => q.id !== 'alerts').length;
    store.setState((s) => ({ ...s, profile: null }));
    ui.setUi({ onboarding: { step: n + pitch, draft: { ...DEMO, phone: undefined } } });
    const { default: App } = await import('../../src/App');
    createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
    return;
  }
  // #colleges and #colleges-noscore open Colleges, For you, with and without a score, and swipe the first row, for the
  // build's swipe check (the result is written into #swipe-check).
  const noScore = hash === '#colleges-noscore';
  const profile = noScore ? { ...DEMO, scores: { 'JEE Main': { status: 'upcoming' as const } } } : DEMO;
  store.setState((s) => ({ ...s, profile, shortlist: SHORTLIST, follows: { exams: ['JEE Main'], colleges: SHORTLIST } }));
  if (hash === '#colleges' || noScore) {
    ui.setUi({ tour: 'done', collegesTab: 'foryou', stack: [{ name: 'colleges', mode: 'foryou' }] });
    const { default: App } = await import('../../src/App');
    createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
    setTimeout(() => {
      const rows = [...document.querySelectorAll<HTMLElement>('.card-row')];
      const r = rows[0];
      const before = r ? r.scrollLeft : -1;
      if (r) r.scrollLeft = 260;
      const out = document.createElement('div');
      out.id = 'swipe-check';
      out.textContent = `swipe-check rows=${rows.length} wide=${r ? r.scrollWidth : 0} shown=${r ? r.clientWidth : 0} moved=${r ? r.scrollLeft - before : 0}`;
      document.body.appendChild(out);
    }, 2500);
    return;
  }
  // #college, #exam and #story open those views straight away, for the build's screenshots.
  ui.setUi({ tour: 'done', stack: hash === '#college' ? [{ name: 'home' }, { name: 'college', id: 511 }] : hash === '#exam' ? [{ name: 'home' }, { name: 'exam', exam: 'JEE Main' }] : [{ name: 'home' }] });
  const { default: App } = await import('../../src/App');
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
  if (hash === '#menu') setTimeout(() => (document.querySelector('[aria-label="All sections"]') as HTMLButtonElement | null)?.click(), 1500);
  if (hash === '#story') setTimeout(() => (document.querySelector('.ux-insight') as HTMLButtonElement | null)?.click(), 1500);
}
void boot();
