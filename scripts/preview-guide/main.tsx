// The whole app for made-up students, each opened on a college page where the counsellor leads. It uses data read by
// record.ts. Nothing is sent anywhere: every network call is answered here with nothing, and taps stay on the page.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import '../../src/styles.css';
import recorded from './recorded.json';
import { STUDENTS } from './students';

try { localStorage.clear(); sessionStorage.clear(); } catch { /* private mode */ }
const saved = recorded as unknown as { payload: never; seen: Record<string, unknown> };
globalThis.fetch = (async (input: RequestInfo | URL) => new Response(JSON.stringify(saved.seen[String(input instanceof Request ? input.url : input).replace(/year=gte\.\d{4}/g, 'year=gte.Y')] ?? []), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;
const [{ default: App }, store, ui, signals] = await Promise.all([import('../../src/App'), import('../../src/lib/store'), import('../../src/lib/ui'), import('../../src/lib/signals')]);
(await import('../../src/lib/live')).applyLive(saved.payload);
const start = (key: string, on: boolean) => {
  const st = STUDENTS.find((x) => x.key === key) ?? STUDENTS[0];
  store.resetState();
  ui.setUi({ stack: [{ name: 'home' }, { name: 'college', id: st.college }], tips: [] });
  signals.setSignals((s) => ({ ...s, off: !on }));
  store.setState((x) => ({ ...x, profile: structuredClone(st.profile), shortlist: [...(st.list ?? [])], follows: { exams: [], colleges: [] } }));
};
function Preview() {
  const [key, setKey] = useState(() => { const k = location.hash.slice(1); const v = STUDENTS.some((s) => s.key === k) ? k : STUDENTS[0].key; start(v, true); return v; });
  const [n, setN] = useState(0);
  const go = (k: string) => { start(k, true); setKey(k); setN(n + 1); window.scrollTo(0, 0); };
  return (
    <>
      <div className="pv-bar">
        <label className="pv-row"><span>Made-up student</span><select id="pv" value={key} onChange={(e) => go(e.target.value)}>{STUDENTS.map((s) => <option key={s.key} value={s.key}>{s.pick}</option>)}</select></label>
      </div>
      <App key={`${key}-${n}`} />
    </>
  );
}
const css = document.createElement('style');
css.textContent = `.pv-bar{display:flex;flex-direction:column;gap:8px;max-width:480px;margin:0 auto;padding:10px 12px;background:linear-gradient(180deg,rgba(255,255,255,.12),rgba(255,255,255,0) 60%),linear-gradient(135deg,#13233a,#2b4a78);color:#fff;font:600 13px/1.35 'Plus Jakarta Sans Variable',sans-serif}
.pv-row{display:flex;gap:8px;align-items:center}.pv-row span{flex-shrink:0}.pv-row select{flex:1;min-width:0;height:40px;border-radius:10px;border:0;padding:0 8px;font:inherit;color:#13233a;background:#fff}`;
document.head.append(css);
createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>);
