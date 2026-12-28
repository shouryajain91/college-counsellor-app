import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Download } from 'lucide-react';
import { noteDue, noteShown, squeezedByKeyboard } from '../lib/keyboardCheck';
import { APK_URL } from '../lib/updates';
import { openExternal } from '../lib/sources';

const typing = (el: Element | null) =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'button', 'submit'].includes(el.type));

/** Asks phones whose app file squeezes the page with the keyboard open to install the new app (28 Dec 2026). */
export function KeyboardNote() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    let full = window.innerHeight, width = window.innerWidth, timer = 0;
    const onResize = () => {
      if (window.innerWidth !== width) { width = window.innerWidth; full = window.innerHeight; return; }
      if (!typing(document.activeElement)) { full = Math.max(full, window.innerHeight); return; }
      // the squeeze can land after the focus check, so look again once the page has settled
      window.clearTimeout(timer); timer = window.setTimeout(check, 400);
    };
    const check = () => {
      if (!typing(document.activeElement) || !squeezedByKeyboard(full, window.innerHeight, window.innerWidth) || !noteDue()) return;
      noteShown();
      (document.activeElement as HTMLElement).blur();
      setOpen(true);
    };
    const onFocus = () => { window.clearTimeout(timer); timer = window.setTimeout(check, 900); };
    window.addEventListener('resize', onResize);
    document.addEventListener('focusin', onFocus);
    return () => { window.removeEventListener('resize', onResize); document.removeEventListener('focusin', onFocus); window.clearTimeout(timer); };
  }, []);
  if (!open) return null;
  return (
    <div className="sheet-wrap kb-note" role="dialog" aria-label="Install the new app">
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <div className="sheet-body">
          <h2>Please install the new app</h2>
          <p>On this copy of the app, the keyboard hides what you type. The new app fixes it.</p>
          <p className="fine">Android may ask you to remove this app first.</p>
          <button className="btn btn-primary btn-block btn-lg" onClick={() => { setOpen(false); openExternal(APK_URL); }}><Download size={18} /> Download the new app</button>
          <button className="btn btn-ghost btn-block" onClick={() => setOpen(false)}>Not now</button>
        </div>
      </div>
    </div>
  );
}
