// The whole app, as it is on branch my-applications, for a made-up student (Test User), as one page to try in a
// browser: exam stages, applications and the questions on Home. Nothing is sent anywhere: network calls get an empty
// answer, so live college pages show the bundled data only. #saved and #college open those screens straight away.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import '../../src/styles.css';
import type { Profile } from '../../src/lib/types';

try { localStorage.clear(); } catch { /* private mode */ }
globalThis.fetch = (async () => new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;

const today = new Date().toISOString().slice(0, 10);
const DEMO: Profile = {
  name: 'Test User', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', branches: ['Computer Science'],
  scores: {
    'JEE Main': { status: 'upcoming', percentile: 94, stage: 'registered', stageAt: today },
    VITEEE: { status: 'upcoming' },
    BITSAT: { status: 'upcoming', stage: 'planning', stageAt: today },
  },
  applications: [{ c: 2261, n: 'Manipal University Jaipur', status: 'applied', via: 'JEE Main', course: 'B.Tech Computer Science', appliedOn: today, at: new Date().toISOString() }],
};
const SHORTLIST = [138, 139, 2269, 2261, 2257];

async function boot() {
  const store = await import('../../src/lib/store');
  store.setState((s) => ({ ...s, profile: DEMO, shortlist: SHORTLIST, follows: { exams: ['JEE Main', 'VITEEE', 'BITSAT'], colleges: SHORTLIST } }));
  const ui = await import('../../src/lib/ui');
  const hash = location.hash;
  const saved = hash.startsWith('#saved'), college = hash.startsWith('#college');
  ui.setUi({ tour: 'done', stack: saved ? [{ name: 'home' }, { name: 'shortlist' }] : college ? [{ name: 'home' }, { name: 'college', id: 2269 }] : [{ name: 'home' }] });
  const { default: App } = await import('../../src/App');
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
  const tap = (sel: string, text: string) => (Array.from(document.querySelectorAll(sel)).find((b) => b.textContent === text) as HTMLButtonElement | undefined)?.click();
  // #college-sheet and #saved-stage also open the application sheet and an exam's stage sheet, for the screenshots.
  if (college) setTimeout(() => { tap('.cp-tabs button', 'Admissions'); if (hash === '#college-sheet') setTimeout(() => tap('.pg-app-btns button', "Yes, I've applied"), 300); }, 400);
  if (hash === '#saved-stage') setTimeout(() => tap('.pg-stage', 'Tell us'), 400);
}
void boot();
