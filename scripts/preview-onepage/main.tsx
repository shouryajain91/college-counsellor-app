// One college, one page: the app's own college page with today's real figures, beside the separate pages it has now.
import { StrictMode, useCallback, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import '../../src/styles.css';
import type { LivePayload } from '../../src/lib/live';
import recorded from './recorded.json';
import { joinedAnswer, joinedData, joinedPayload } from './join';
import { GROUPS, keyOf, SECTION_WORDS, STUDENT } from './shared';

const saved = recorded as unknown as { at: string; payload: LivePayload; seen: Record<string, unknown> };
const wipe = () => { try { localStorage.clear(); } catch { /* private mode */ } };
wipe();
let one = true;
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input instanceof Request ? input.url : input);
  return new Response(JSON.stringify((one ? joinedAnswer(saved.seen, url) : saved.seen[keyOf(url)]) ?? []), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;
const SCREEN: Record<string, string> = { exam: "that exam's page", compare: 'Compare', similar: 'colleges with a similar cutoff', profile: 'the profile', scholarships: 'Scholarships', paywall: 'Premium', chat: 'the Counsellor chat', alerts: 'Alerts' };

async function boot() {
  const { undoStep } = await import('../../src/lib/visit');
  const live = await import('../../src/lib/live');
  const store = await import('../../src/lib/store');
  const ui = await import('../../src/components/ui');
  const { bundled } = await import('../../src/lib/data');
  const { forgetTrust } = await import('../../src/lib/trust');
  const { CollegeDetail } = await import('../../src/screens/CollegeDetail');
  const before = { ...bundled }, after = joinedData(before), joined = joinedPayload(saved.payload, saved.seen, live.LIVE_URL, before.cutoffs);
  const show = (mode: boolean, section: string) => {
    one = mode;
    wipe(); forgetTrust();
    Object.assign(bundled, mode ? after : before);
    live.applyLive(mode ? joined : saved.payload);
    store.setState((s) => ({ ...s, profile: STUDENT[section].p }));
  };
  // #one-0-law or #now-0-law: the view, the college's place in the list, the section.
  const h = /^#(one|now)-(\d+)-(\w+)$/.exec(location.hash), g0 = GROUPS[Number(h?.[2] ?? 0)] ?? GROUPS[0];
  const first = { mode: h?.[1] !== 'now', g: g0, section: g0.pages.find(([s]) => s.toLowerCase() === h?.[3])?.[0] ?? g0.pages[0][0] };
  show(first.mode, first.section);

  function Shell() {
    const [v, set] = useState({ ...first, n: 0 });
    const [toast, setToast] = useState<string | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout>>();
    const say = useCallback((m: string) => { setToast(m); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(null), 3200); }, []);
    const nav = useMemo(() => ({
      push: (s: { name: string }) => say(`In the app this opens ${SCREEN[s.name] ?? 'another screen'}. This preview shows only the college page.`),
      back: () => say('In the app, Back goes to the screen you came from.'),
      userBack: () => { if (!undoStep()) say('In the app, Back goes to the screen you came from.'); },
      tab: () => say('This preview shows only the college page.'), toast: say,
    }), [say]);
    const go = (x: Partial<typeof first>) => {
      const next = { ...v, ...x, n: v.n + 1 };
      if (!next.g.pages.some(([s]) => s === next.section)) next.section = next.g.pages.some(([s]) => s === v.section) ? v.section : next.g.pages[0][0];
      show(next.mode, next.section); set(next); window.scrollTo(0, 0);
    };
    const id = v.mode ? v.g.keep : v.g.pages.find(([s]) => s === v.section)![1], word = (s: string) => SECTION_WORDS[s] ?? s;
    return (
      <>
        <div className="pv-bar">
          <select aria-label="College" value={v.g.keep} onChange={(e) => { const g = GROUPS.find((x) => x.keep === Number(e.target.value))!; go({ g, section: g.pages.some(([s]) => s === v.section) ? v.section : g.pages[0][0] }); }}>
            {GROUPS.map((g) => <option key={g.keep} value={g.keep}>{g.name}</option>)}
          </select>
          <div className="pv-row pv-mode" role="group" aria-label="View">
            <button className={v.mode ? 'on' : ''} aria-pressed={v.mode} onClick={() => go({ mode: true })}>New: 1 page</button>
            <button className={v.mode ? '' : 'on'} aria-pressed={!v.mode} onClick={() => go({ mode: false })}>Now: {v.g.pages.length} pages</button>
          </div>
          <div className="pv-row" role="group" aria-label="Student">
            {v.g.pages.map(([s]) => <button key={s} className={s === v.section ? 'on' : ''} aria-pressed={s === v.section} onClick={() => go({ section: s })}>{word(s)}</button>)}
          </div>
          <small>Seen by a made-up {word(v.section).toLowerCase()} student from Delhi: {STUDENT[v.section].words}. Real college data from {new Date(saved.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}.</small>
        </div>
        <ui.NavContext.Provider value={nav as never}>
          <div className="app">
            <main className="screen slide-in" key={`${v.n}-${id}`}><CollegeDetail id={id} /></main>
            {toast && <div className="toast" role="status">{toast}</div>}
          </div>
        </ui.NavContext.Provider>
      </>
    );
  }
  createRoot(document.getElementById('root')!).render(<StrictMode><Shell /></StrictMode>);
}
void boot();
