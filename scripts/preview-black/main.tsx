// The whole app in black and gold for made-up students, opened on Home. It uses data read by record.ts. Nothing is sent
// anywhere: every network call is answered here with what was read before or with nothing, and taps stay on the page.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import '../../src/styles.css';
import '../../src/black.css';
import recorded from './recorded.json';
import { STUDENTS } from '../preview-guide/students';

try { localStorage.clear(); sessionStorage.clear(); } catch { /* private mode */ }
const saved = recorded as unknown as { payload: never; seen: Record<string, unknown> };
globalThis.fetch = (async (input: RequestInfo | URL) => new Response(JSON.stringify(saved.seen[String(input instanceof Request ? input.url : input).replace(/year=gte\.\d{4}/g, 'year=gte.Y')] ?? []), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;
const [{ default: App }, store, ui, signals] = await Promise.all([import('../../src/App'), import('../../src/lib/store'), import('../../src/lib/ui'), import('../../src/lib/signals')]);
(await import('../../src/lib/live')).applyLive(saved.payload);
const start = (key: string) => {
  const st = STUDENTS.find((x) => x.key === key) ?? STUDENTS[0];
  store.resetState();
  ui.setUi({ stack: [{ name: 'home' }], tips: [], collegesTab: undefined });
  signals.setSignals((s) => ({ ...s, off: false }));
  store.setState((x) => ({ ...x, profile: structuredClone(st.profile), shortlist: [...(st.list ?? [])], follows: { exams: [], colleges: [] } }));
};
function Preview() {
  const [key, setKey] = useState(() => { const k = location.hash.slice(1), v = STUDENTS.some((s) => s.key === k) ? k : STUDENTS[0].key; start(v); return v; });
  const [n, setN] = useState(0);
  return (
    <>
      <label className="pv-bar"><span>Preview as</span><select id="pv" value={key} onChange={(e) => { start(e.target.value); setKey(e.target.value); setN(n + 1); window.scrollTo(0, 0); }}>{STUDENTS.map((s) => <option key={s.key} value={s.key}>{s.pick}</option>)}</select></label>
      <App key={`${key}-${n}`} />
    </>
  );
}
const css = document.createElement('style');
css.textContent = `.pv-bar{display:flex;gap:10px;align-items:center;max-width:560px;margin:0 auto;padding:8px 16px;background:#000;border-bottom:1px solid #24252b;color:#8f8f97;font:600 12.5px/1.35 'Plus Jakarta Sans Variable',sans-serif}.pv-bar span{flex-shrink:0}.pv-bar select{flex:1;min-width:0;height:44px;border-radius:10px;border:1px solid #30323a;padding:0 8px;font:inherit;color:#d9d6cf;background:#131419}`;
document.head.append(css);
createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>);
