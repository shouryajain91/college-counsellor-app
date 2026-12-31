// The whole app for made-up students, each opened on Home, with a switch to a college page, where the counsellor leads. It uses data read by
// record.ts. Nothing is sent anywhere: every network call is answered here with nothing, and taps stay on the page.
import { StrictMode, useEffect, useState } from 'react';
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
  ui.setUi({ stack: [{ name: 'home' }], tips: [] });
  signals.setSignals((s) => ({ ...s, off: !on }));
  store.setState((x) => ({ ...x, profile: structuredClone(st.profile), shortlist: [...(st.list ?? [])], follows: { exams: [], colleges: [] } }));
};
function Preview() {
  const [key, setKey] = useState(() => { const k = location.hash.slice(1); const v = STUDENTS.some((s) => s.key === k) ? k : STUDENTS[0].key; start(v, true); return v; });
  const [n, setN] = useState(0);
  const go = (k: string) => { start(k, true); setKey(k); setN(n + 1); window.scrollTo(0, 0); };
  // The same student on Home or on their college. What they have said so far stays, so Home shows what I learned.
  const [at, setAt] = useState('home'), college = STUDENTS.find((s) => s.key === key)!.college;
  useEffect(() => { const t = setInterval(() => { const st = ui.getUi().stack ?? []; setAt(st[st.length - 1]?.name ?? 'home'); }, 300); return () => clearInterval(t); }, []);
  const show = (page: 'home' | 'college') => { ui.setUi({ stack: page === 'home' ? [{ name: 'home' }] : [{ name: 'home' }, { name: 'college', id: college }] }); setAt(page); setN(n + 1); window.scrollTo(0, 0); };
  return (
    <>
      <div className="pv-bar">
        <label className="pv-row"><span>Made-up student</span><select id="pv" value={key} onChange={(e) => go(e.target.value)}>{STUDENTS.map((s) => <option key={s.key} value={s.key}>{s.pick}</option>)}</select></label>
        <div className="pv-tabs" role="group" aria-label="Page">{(['home', 'college'] as const).map((x) => <button key={x} className={at === x ? 'on' : ''} aria-pressed={at === x} onClick={() => show(x)}>{x === 'home' ? 'Home page' : 'College page'}</button>)}</div>
      </div>
      <App key={`${key}-${n}`} />
    </>
  );
}
const css = document.createElement('style');
css.textContent = `.pv-bar{display:flex;flex-direction:column;gap:8px;max-width:480px;margin:0 auto;padding:10px 12px;background:linear-gradient(180deg,rgba(255,255,255,.12),rgba(255,255,255,0) 60%),linear-gradient(135deg,#13233a,#2b4a78);color:#fff;font:600 13px/1.35 'Plus Jakarta Sans Variable',sans-serif}
.pv-row{display:flex;gap:8px;align-items:center}.pv-row span{flex-shrink:0}.pv-row select{flex:1;min-width:0;height:40px;border-radius:10px;border:0;padding:0 8px;font:inherit;color:#13233a;background:#fff}
.pv-tabs{display:flex;gap:6px;padding:4px;border-radius:12px;background:rgba(255,255,255,.14)}.pv-tabs button{flex:1;min-height:36px;border:0;border-radius:9px;background:none;color:#fff;font:inherit}.pv-tabs .on{color:#13233a;background:linear-gradient(180deg,#fff,#dfeaf9)}`;
document.head.append(css);
createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>);
