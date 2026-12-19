// The whole app in its new-look test version, for a made-up student, as one page to look at in a browser.
// No server is needed: the app uses the data bundled in the build. Nothing is sent anywhere: network calls are answered
// here with nothing, and sign-up, alerts and chat stay on this page.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import '../../src/styles.css';
import type { Profile } from '../../src/lib/types';

try { localStorage.clear(); } catch { /* private mode */ }
globalThis.fetch = (async () => new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;

const DEMO: Profile = {
  name: 'Aarav', stream: 'Engineering', classLevel: '12', homeState: 'Uttar Pradesh', category: 'OPEN', gender: 'male',
  scores: { 'JEE Main': { status: 'upcoming', percentile: 94 } }, branches: ['Computer Science'], class12Pct: 88, incomeInr: 600000,
};

async function boot() {
  const store = await import('../../src/lib/store');
  store.setState((s) => ({ ...s, profile: DEMO, shortlist: [511, 510, 138], follows: { exams: ['JEE Main'], colleges: [511, 510, 138] } }));
  const { default: App } = await import('../../src/App');
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
}
void boot();
