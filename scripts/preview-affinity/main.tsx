// The whole app for made-up students who did different things, as one page to try in a browser. It uses the data bundled
// in the build. Nothing is sent anywhere: every network call is answered here with nothing, and taps stay on the page.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import '../../src/styles.css';
import { STUDENTS } from './students';

try { localStorage.clear(); sessionStorage.clear(); } catch { /* private mode */ }
globalThis.fetch = (async () => new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;

const [{ default: App }, store, ui, signals] = await Promise.all([import('../../src/App'), import('../../src/lib/store'), import('../../src/lib/ui'), import('../../src/lib/signals')]);
const start = (key: string, on: boolean) => {
  const st = STUDENTS.find((x) => x.key === key) ?? STUDENTS[0];
  store.resetState();
  ui.setUi({ stack: [{ name: 'colleges', mode: 'foryou' }], tips: [] });
  signals.setSignals((s) => ({ ...s, off: !on, opensOn: st.key === 'neel' ? undefined : !!(st.opened || st.searched), searches: [...(st.searched ?? [])], taps: [...(st.taps ?? [])], opens: (st.opened ?? []).map((c, i) => ({ c, at: new Date(Date.now() - (i + 1) * 36e5).toISOString() })) }));
  store.setState((x) => ({ ...x, profile: structuredClone(st.profile), shortlist: [...(st.list ?? [])], follows: { exams: Object.keys(st.profile.scores), colleges: [...(st.list ?? [])] }, compare: [...(st.compare ?? [])], chat: [...(st.chat ?? [])],
    chatServer: [...(st.server ?? [])], chatLinked: !!st.linked }));
};
function Preview() {
  const [key, setKey] = useState(() => { const k = location.hash.slice(1); const v = STUDENTS.some((s) => s.key === k) ? k : STUDENTS[0].key; start(v, true); return v; });
  const [on, setOn] = useState(true);
  const [n, setN] = useState(0);
  const go = (k: string, o: boolean) => { start(k, o); setKey(k); setOn(o); setN(n + 1); window.scrollTo(0, 0); };
  return (
    <>
      <div className="pv-bar">
        <label className="pv-row"><span>Made-up student</span>
          <select id="pv" value={key} onChange={(e) => go(e.target.value, on)}>{STUDENTS.map((s) => <option key={s.key} value={s.key}>{s.pick}</option>)}</select></label>
        <p>{STUDENTS.find((s) => s.key === key)!.did}</p>
        <div className="pv-seg" role="group" aria-label="Compare"><button aria-pressed={!on} onClick={() => go(key, false)}>App today</button><button aria-pressed={on} onClick={() => go(key, true)}>With learning</button></div>
      </div>
      <App key={`${key}-${n}`} />
    </>
  );
}
const css = document.createElement('style');
css.textContent = `.pv-bar{display:flex;flex-direction:column;gap:8px;max-width:480px;margin:0 auto;padding:10px 12px;background:linear-gradient(180deg,rgba(255,255,255,.12),rgba(255,255,255,0) 60%),linear-gradient(135deg,#13233a,#2b4a78);color:#fff;font:600 12.5px 'Plus Jakarta Sans Variable',sans-serif}
.pv-row{display:flex;gap:8px;align-items:center}.pv-row span{flex-shrink:0}.pv-row select{flex:1;min-width:0;height:36px;border-radius:10px;border:0;padding:0 8px;font:inherit;color:#13233a;background:#fff}
.pv-bar p{margin:0;font-weight:500;line-height:1.4;color:#d5e2f4}
.pv-seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:3px;border-radius:12px;background:rgba(255,255,255,.14)}.pv-seg button{min-height:36px;border:0;border-radius:9px;background:transparent;color:#fff;font:inherit}.pv-seg button[aria-pressed=true]{background:linear-gradient(180deg,#fff,#dfeafa);color:#13233a}`;
document.head.append(css);
createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>);
