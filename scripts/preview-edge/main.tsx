// "Your edge" for made-up students with no score: every card side by side, and the whole app as any one of them. It uses data read by
// record.ts. Nothing is sent anywhere: every network call is answered here with nothing, and taps stay on the page.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import '../../src/styles.css';
import recorded from './recorded.json';
import { STUDENTS } from './students';
import type { Screen } from '../../src/components/ui';
import type { Guidance } from '../../src/lib/guide';

try { localStorage.clear(); sessionStorage.clear(); } catch { /* private mode */ }
const saved = recorded as unknown as { payload: never; seen: Record<string, unknown> };
globalThis.fetch = (async (input: RequestInfo | URL) => new Response(JSON.stringify(saved.seen[String(input instanceof Request ? input.url : input).replace(/year=gte\.\d{4}/g, 'year=gte.Y')] ?? []), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;
const [{ default: App }, store, ui, signals] = await Promise.all([import('../../src/App'), import('../../src/lib/store'), import('../../src/lib/ui'), import('../../src/lib/signals')]);
const [{ HomeTop }, { NavContext }, { homeGuide }, { affinityNow }, { understand }] = await Promise.all([import('../../src/components/Guide'), import('../../src/components/ui'), import('../../src/lib/guide'), import('../../src/lib/affinityNow'), import('../../src/lib/know')]);
(await import('../../src/lib/live')).applyLive(saved.payload);
const start = (key: string, on: boolean, then?: Screen) => {
  const st = STUDENTS.find((x) => x.key === key) ?? STUDENTS[0];
  store.resetState();
  ui.setUi({ stack: then ? [{ name: 'home' }, then] : [{ name: 'home' }], tips: [] });
  signals.setSignals((s) => ({ ...s, off: !on }));
  store.setState((x) => ({ ...x, profile: structuredClone(st.profile), shortlist: [], follows: { exams: [], colleges: [] } }));
};
// What the counsellor would open Home with for each of them, worked out the way the app does it.
const TOPS = STUDENTS.map((x) => { start(x.key, true); const s = store.getState(), a = affinityNow(); return { x, n: a.matches.length, g: homeGuide({ s, u: understand(s, a.leanings), sig: signals.getSignals(), matches: a.matches, picks: a.picks.map((m) => m.c) }) }; });
function Top({ x, g, n }: { x: (typeof STUDENTS)[number]; g: Guidance; n: number }) {
  const [at, setAt] = useState(0);
  return <section className="gd"><HomeTop v={g.verdict!} say={g.say} first={g.first} n={n} p={x.profile} edge={g.edge && { ...g.edge, at }} onNext={() => setAt(at + 1)} /></section>;
}
const ALL = 'all';
function Preview() {
  const [key, setKey] = useState(() => { const k = location.hash.slice(1), v = STUDENTS.some((x) => x.key === k) ? k : ALL; if (v !== ALL) start(v, true); return v; });
  const [n, setN] = useState(0);
  const go = (k: string, then?: Screen) => { if (k !== ALL) start(k, true, then); setKey(k); setN(n + 1); window.scrollTo(0, 0); };
  if (key === ALL) {
    return (
      <main className="pv-all">
        <h1>Your edge, for {STUDENTS.length} made-up students</h1>
        <p>None of them has a score yet. Each card is what the counsellor opens Home with, from the state, category, gender and branch they gave when signing up. Closing ranks are the real 2026 ones. Open the app as one of them to see the scholarship and the next step under it.</p>
        <div className="pv-grid">
          {TOPS.map(({ x, g, n: k }) => (
            <article key={x.key}>
              <h2>{x.profile.name}</h2><p>{x.pick}</p>
              <NavContext.Provider value={{ push: (to) => go(x.key, to), back: () => {}, tab: () => go(x.key), toast: () => {} }}>
                <Top x={x} g={g} n={k} />
              </NavContext.Provider>
              <button className="pv-open" onClick={() => go(x.key)}>Open the app as {x.profile.name}</button>
            </article>
          ))}
        </div>
      </main>
    );
  }
  return (
    <>
      <div className="pv-bar"><button onClick={() => go(ALL)}>All students</button><span>You are {STUDENTS.find((x) => x.key === key)!.profile.name}, a made-up student</span></div>
      <App key={`${key}-${n}`} />
    </>
  );
}
const css = document.createElement('style');
css.textContent = `.pv-bar{display:flex;align-items:center;gap:12px;max-width:480px;margin:0 auto;padding:8px 12px;background:linear-gradient(135deg,#13233a,#2b4a78);color:#fff;font:600 13px/1.35 'Plus Jakarta Sans Variable',sans-serif}
.pv-bar button{min-height:44px;border:0;border-radius:12px;padding:0 14px;font:inherit;color:#13233a;background:linear-gradient(180deg,#fff,#e6eefb);white-space:nowrap}
.pv-all{max-width:1240px;margin:0 auto;padding:24px 16px 48px;color:#13233a}.pv-all h1{margin:0;font-size:30px;line-height:1.12;letter-spacing:-.02em;text-wrap:balance}.pv-all>p{margin:10px 0 24px;max-width:66ch;font-size:16px;line-height:1.5;color:#44566d}
.pv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:32px 20px}.pv-grid article{display:flex;flex-direction:column;min-width:0}.pv-grid h2{margin:0;font-size:19px;color:#13233a}.pv-grid article>p{margin:2px 0 12px;font-size:14px;line-height:1.4;color:#44566d}
.pv-grid .gd-top h2{font-size:21px;color:#fff}.pv-grid .gd{margin:0}
.pv-open{align-self:flex-start;margin-top:6px;min-height:44px;border:0;padding:0;background:none;font:650 14px 'Plus Jakarta Sans Variable',sans-serif;color:#1766b8;cursor:pointer}`;
document.head.append(css);
createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>);
