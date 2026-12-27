// The whole app opened on Scholarships for a made-up student, as one page to try in a browser. It uses the data bundled in
// the build. Nothing is sent anywhere: every network call is answered here with nothing, and answers stay on the page.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import '../../src/styles.css';
import { STUDENTS } from './students';

try { localStorage.clear(); sessionStorage.clear(); } catch { /* private mode */ }
globalThis.fetch = (async () => new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;

const [{ default: App }, store, ui, screen] = await Promise.all([import('../../src/App'), import('../../src/lib/store'), import('../../src/lib/ui'), import('../../src/screens/Scholarships')]);
const start = (key: string) => {
  const st = STUDENTS.find((x) => x.key === key) ?? STUDENTS[0];
  store.resetState();
  screen.resetScholarshipView();
  ui.setUi({ stack: [{ name: 'scholarships' }], tips: [] });
  store.setState((x) => ({ ...x, profile: structuredClone(st.profile), shortlist: [...st.list] }));
};
function Preview() {
  const [key, setKey] = useState(() => { const k = location.hash.slice(1); const v = STUDENTS.some((s) => s.key === k) ? k : STUDENTS[0].key; start(v); return v; });
  const [n, setN] = useState(0);
  return (
    <>
      <div className="pv-bar">
        <label htmlFor="pv">Made-up student</label>
        <select id="pv" value={key} onChange={(e) => { start(e.target.value); setKey(e.target.value); setN(n + 1); window.scrollTo(0, 0); }}>
          {STUDENTS.map((s) => <option key={s.key} value={s.key}>{s.pick}</option>)}
        </select>
      </div>
      <App key={`${key}-${n}`} />
    </>
  );
}
const css = document.createElement('style');
css.textContent = `.pv-bar{display:flex;gap:8px;align-items:center;max-width:480px;margin:0 auto;padding:8px 12px;background:linear-gradient(135deg,#13233a,#2b4a78);color:#fff;font:600 12.5px 'Plus Jakarta Sans Variable',sans-serif}
.pv-bar label{flex-shrink:0}.pv-bar select{flex:1;min-width:0;height:36px;border-radius:10px;border:0;padding:0 8px;font:inherit;color:#13233a;background:#fff}`;
document.head.append(css);
createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>);
