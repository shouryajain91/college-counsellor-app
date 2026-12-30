// The redesigned college page with real data saved by record.ts, for looking at before it ships. No server is called.
import { StrictMode, useCallback, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import '../../src/styles.css';
import recorded from './recorded.json';
import { COLLEGES, DEMO, keyOf, STUDENTS } from './shared';

const saved = recorded as unknown as { at: string; payload: unknown; seen: Record<string, unknown> };
try { localStorage.clear(); } catch { /* private mode */ }
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input instanceof Request ? input.url : input);
  const trust = /rpc\/college_trust\?cid=(\d+)/.exec(url);
  if (trust) return new Response(JSON.stringify((window as unknown as { __TRUST__?: Record<string, unknown> }).__TRUST__?.[trust[1]] ?? {}), { status: 200, headers: { 'content-type': 'application/json' } });
  const hit = saved.seen[keyOf(url)];
  return new Response(JSON.stringify(hit ?? []), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

const SCREEN_WORDS: Record<string, string> = {
  exam: 'that exam\'s page', colleges: 'the college list', compare: 'Compare', similar: 'colleges with a similar cutoff', profile: 'the profile',
  scholarships: 'Scholarships', paywall: 'Premium', chat: 'the Counsellor chat', alerts: 'Alerts', choices: 'your choices',
};

async function boot() {
  const { undoStep } = await import('../../src/lib/visit');
  const live = await import('../../src/lib/live');
  const store = await import('../../src/lib/store');
  const ui = await import('../../src/components/ui');
  const { CollegeDetail } = await import('../../src/screens/CollegeDetail');
  const { MatchCard } = await import('../../src/components/MatchCard');
  const { predictCollege } = await import('../../src/lib/predict');
  live.applyLive(saved.payload as Parameters<typeof live.applyLive>[0]);
  // The app opens with a small bundled copy; read these colleges afresh, a few at a time, so their fees are today's.
  const { collegeById, data } = await import('../../src/lib/data');
  for (let i = 0; i < COLLEGES.length; i += 9) {
    const some = COLLEGES.slice(i, i + 9).map(([id]) => id);
    data.colleges = data.colleges.filter((c) => !some.includes(c.id));
    for (const id of some) collegeById.delete(id);
    await live.ensureColleges(some);
  }
  // #aid: a student who has finished Class 12 with 92%, and the first scholarship card on the page opened.
  // #aid-dtu and #aid-iitd: a Delhi SC student with 57% and family income of Rs 2 lakh, at DTU with the Delhi scheme opened
  // (covered, 55% for SC/ST), and at IIT Delhi, where the Delhi scheme no longer shows.
  const aid = location.hash === '#aid';
  const delhi = location.hash === '#aid-dtu' || location.hash === '#aid-iitd';
  // #match-top, #match-sc, #match-py: one of the made-up students, at a college where the matching fixes show.
  const pick = STUDENTS.find(([k]) => location.hash.startsWith(`#match-${k}`));
  const first = pick ? Number(/-(\d+)$/.exec(location.hash)?.[1]) || pick[3] : location.hash === '#aid-dtu' ? 138 : location.hash === '#aid-iitd' ? 3 : COLLEGES[0][0];
  store.setState((s) => ({ ...s, profile: pick ? pick[2] : aid ? { ...DEMO, classLevel: 'other', class12Pct: 92 } : delhi ? { ...DEMO, classLevel: 'other', class12Pct: 57, category: 'SC', incomeInr: 200000 } : DEMO }));
  if (aid) setTimeout(() => document.querySelector<HTMLButtonElement>('button.aid-line')?.click(), 2500);
  if (location.hash === '#aid-dtu') setTimeout(() => [...document.querySelectorAll<HTMLButtonElement>('button.aid-line')].find((b) => /Delhi Merit/.test(b.textContent ?? ''))?.click(), 2500);

  function Shell() {
    const [stack, setStack] = useState<number[]>([first]);
    const [who, setWho] = useState(pick?.[0] ?? 'demo');
    const [list, setList] = useState(location.hash === '#list');
    const [toast, setToast] = useState<string | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout>>();
    const listFrom = useRef(location.hash === '#list');
    const version = live.useLiveStatus().version;
    const showToast = useCallback((m: string) => { setToast(m); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(null), 3200); }, []);
    const navRef = useRef<{ back: () => void } | null>(null);
    const nav = useMemo(() => ({
      push: (s: { name: string; id?: number }) => {
        if (s.name === 'college' && typeof s.id === 'number') { setList(false); setStack((x) => [...x, s.id!]); window.scrollTo(0, 0); return; }
        showToast(`In the app this opens ${SCREEN_WORDS[s.name] ?? 'another screen'}, and Back brings you here. This preview shows only college pages.`);
      },
      back: () => setStack((x) => { if (x.length > 1) { window.scrollTo(0, 0); return x.slice(0, -1); } if (listFrom.current) { setList(true); return x; } showToast('In the app, Back goes to the screen you came from.'); return x; }),
      userBack: () => { if (!undoStep()) navRef.current?.back(); },
      tab: (s: { name: string }) => showToast(`In the app this opens ${SCREEN_WORDS[s.name] ?? 'another tab'}. This preview shows only college pages.`),
      toast: showToast,
    }), [showToast]);
    navRef.current = nav;
    const id = stack[stack.length - 1];
    return (
      <>
        <div className="pv-bar">
          <div className="pv-views">
            <button className={list ? '' : 'on'} onClick={() => { listFrom.current = false; setList(false); }}>College page</button>
            <button className={list ? 'on' : ''} onClick={() => { listFrom.current = true; setList(true); setStack((x) => [x[0]]); window.scrollTo(0, 0); }}>College list cards</button>
          </div>
          <label>College <select value={stack[0]} onChange={(e) => { setList(false); listFrom.current = false; setStack([Number(e.target.value)]); window.scrollTo(0, 0); }}>
            {COLLEGES.map(([cid, name]) => <option key={cid} value={cid}>{name}</option>)}
          </select></label>
          <label>Student <select value={who} onChange={(e) => {
            const st = STUDENTS.find(([k]) => k === e.target.value)!;
            store.setState((s) => ({ ...s, profile: st[2] })); setWho(st[0]); setList(false); listFrom.current = false; setStack([st[3]]); window.scrollTo(0, 0);
          }}>{STUDENTS.map(([k, words]) => <option key={k} value={k}>{words}</option>)}</select></label>
          <small>Preview with real data from {new Date(saved.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}. The students are made up. Try "No rank yet" too.</small>
        </div>
        <ui.NavContext.Provider value={nav as never}>
          <div className="app">
            {list
              ? <main className="screen fade-in page" key={`list-${version}`}>{COLLEGES.map(([cid]) => predictCollege(DEMO, cid)).map((m) => m && <MatchCard key={m.college.id} pred={m} />)}</main>
              : <main className="screen slide-in" key={`${who}-${stack.length}-${id}-${version}`}><CollegeDetail id={id} /></main>}
            {toast && <div className="toast" role="status">{toast}</div>}
          </div>
        </ui.NavContext.Provider>
      </>
    );
  }
  createRoot(document.getElementById('root')!).render(<StrictMode><Shell /></StrictMode>);
}
void boot();
