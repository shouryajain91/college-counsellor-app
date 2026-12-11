import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { loadCachedLive } from './lib/live';
import '@fontsource-variable/plus-jakarta-sans';
import './styles.css';

// Use the live data saved on the phone last time, so the first screen already shows it.
loadCachedLive();

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
