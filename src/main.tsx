import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { loadCachedLive } from './lib/live';
import { startUpdates } from './lib/updates';
import '@fontsource-variable/plus-jakarta-sans';
import './styles.css';

// Use the live data saved on the phone last time, so the first screen already shows it.
loadCachedLive();
// Confirm this version works, then look for a newer one to use from the next start.
startUpdates();

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
// test only (emulator): show the page heights so the run can read them
{
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;top:0;left:0;z-index:99;font:10px monospace;background:#ff0;color:#000';
  const up = () => { d.textContent = `kbdbg full=${screen.height} now=${window.innerHeight} w=${window.innerWidth} vv=${window.visualViewport?.height ?? -1}`; };
  window.addEventListener('resize', up); document.addEventListener('focusin', () => setTimeout(up, 1500)); setInterval(up, 1000);
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(d)); if (document.body) document.body.appendChild(d);
}
