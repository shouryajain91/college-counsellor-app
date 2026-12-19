// The home-state (domicile) check screen with a demo student, for looking at before it ships. #form shows the
// questions, anything else the results. No server is called.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import '../../src/styles.css';
import type { Profile } from '../../src/lib/types';

try { localStorage.clear(); } catch { /* private mode */ }
globalThis.fetch = (async () => new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;

const DEMO: Profile = {
  name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Uttar Pradesh', category: 'OPEN', gender: 'female', scores: {}, branches: [],
};
const ANSWERS = {
  born: 'Uttar Pradesh', parentBorn: ['Uttar Pradesh', 'Kerala'], school: { c1_5: 'Uttar Pradesh', c6_8: 'Delhi', c9_10: 'Delhi', c11_12: 'Delhi' },
  lives: 'Uttar Pradesh', livesYears: 10, ownCert: [], parentCert: ['Uttar Pradesh'], job: { kind: 'none' as const },
};

async function boot() {
  const store = await import('../../src/lib/store');
  const ui = await import('../../src/components/ui');
  const { DomicileCheck } = await import('../../src/screens/DomicileCheck');
  const { applyToProfile } = await import('../../src/lib/domicileCheck');
  store.setState((s) => ({ ...s, profile: location.hash === '#form' ? DEMO : applyToProfile(DEMO, ANSWERS) }));
  function Shell() {
    const [toast, setToast] = useState<string | null>(null);
    return (
      <ui.NavContext.Provider value={{ push: () => {}, back: () => {}, tab: () => {}, toast: setToast }}>
        <div className="app"><main className="screen"><DomicileCheck /></main>{toast && <div className="toast">{toast}</div>}</div>
      </ui.NavContext.Provider>
    );
  }
  createRoot(document.getElementById('root')!).render(<StrictMode><Shell /></StrictMode>);
}
void boot();
