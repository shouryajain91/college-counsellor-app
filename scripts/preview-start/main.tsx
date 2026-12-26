// The whole app from its very first screen, as one page to try in a browser. It uses the data bundled in the build.
// Nothing is sent anywhere: every network call is answered here with nothing, and answers typed in stay on the page and
// are cleared each time it opens.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import '../../src/styles.css';

try { localStorage.clear(); sessionStorage.clear(); } catch { /* private mode */ }
globalThis.fetch = (async () => new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;

void import('../../src/App').then(({ default: App }) => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>));
