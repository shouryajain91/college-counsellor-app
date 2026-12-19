// Stories for the new-look test app (lib/newUx.ts): a row of circles on Home, a strip of cards on college and exam
// pages, and the full-screen viewer that opens from either. Tap the right side for the next story, the left side for
// the one before; the button at the bottom does the one thing the story suggests.
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { overlay } from '../lib/newUx';
import type { Story } from '../lib/stories';
import { getUi, setUi } from '../lib/ui';

export const isSeen = (id: string) => (getUi().storiesSeen ?? []).includes(id);
function markSeen(id: string) {
  const seen = getUi().storiesSeen ?? [];
  if (!seen.includes(id)) setUi({ storiesSeen: [...seen, id].slice(-200) });
}

/** Home: circles, unseen ones with a coloured ring. */
export function StoryRow({ stories, onOpen }: { stories: Story[]; onOpen: (i: number) => void }) {
  if (!stories.length) return null;
  return (
    <div className="ux-stories" role="list" aria-label="New for you">
      {stories.map((st, i) => {
        const seen = isSeen(st.id);
        return (
          <button key={st.id} role="listitem" className={`ux-story${seen ? ' seen' : ''}`} onClick={() => onOpen(i)} aria-label={`${st.label}${seen ? '' : ', new'}`}>
            <span className="ux-ring"><span className={`ux-dot ux-${st.tone}`}>{st.mark}</span></span>
            <small>{st.label}</small>
          </button>
        );
      })}
    </div>
  );
}

/** College and exam pages: a short strip of cards, each opening the viewer. */
export function StoryStrip({ title, stories, onOpen }: { title: string; stories: Story[]; onOpen: (i: number) => void }) {
  if (!stories.length) return null;
  return (
    <div className="ux-strip-wrap">
      <div className="ux-strip-head"><strong>{title}</strong><small>Tap a card</small></div>
      <div className="ux-strip">
        {stories.map((st, i) => (
          <button key={st.id} className={`ux-card ux-${st.tone}`} onClick={() => onOpen(i)}>
            {st.tag ? <span className="ux-card-tag">{st.tag}</span> : <span />}
            <strong>{st.label}</strong>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The full-screen viewer. onAction runs after the viewer closes, so Back from the screen it opens lands here again. */
export function StoryViewer({ stories, start, onClose, onAction }: { stories: Story[]; start: number; onClose: () => void; onAction: (st: Story) => void }) {
  const [i, setI] = useState(start);
  const st = stories[i];
  useEffect(() => { if (st) markSeen(st.id); }, [st]);
  useEffect(() => {
    overlay.close = onClose;
    return () => { if (overlay.close === onClose) overlay.close = null; };
  }, [onClose]);
  if (!st) return null;
  const next = () => (i + 1 < stories.length ? setI(i + 1) : onClose());
  const prev = () => (i > 0 ? setI(i - 1) : undefined);
  return (
    <div className={`ux-viewer ux-v-${st.tone}`} role="dialog" aria-modal="true" aria-label={st.title}>
      <div className="ux-segs" aria-hidden="true">{stories.map((x, k) => <span key={x.id} className={k <= i ? 'on' : ''} />)}</div>
      <div className="ux-v-top">
        <small>{i + 1} of {stories.length}</small>
        <button className="ux-v-close" aria-label="Close" onClick={onClose}><X size={20} /></button>
      </div>
      <div className="ux-v-body">
        <button className="ux-v-tap left" aria-label="Previous story" onClick={prev} disabled={i === 0} />
        <button className="ux-v-tap right" aria-label={i + 1 < stories.length ? 'Next story' : 'Close stories'} onClick={next} />
        <div className="ux-v-content">
          <span className="ux-v-mark" aria-hidden="true"><span className={`ux-dot ux-${st.tone}`}>{st.mark}</span></span>
          {st.tag && <span className="ux-v-tag">{st.tag}</span>}
          <h2>{st.title}</h2>
          {st.body && <p>{st.body}</p>}
          {st.stat && <div className="ux-v-stat"><strong>{st.stat}</strong><span>{st.statSub}</span></div>}
        </div>
      </div>
      <div className="ux-v-foot">
        {st.action && <button className="ux-v-cta" onClick={() => { const s = st; onClose(); onAction(s); }}>{st.action.label}</button>}
        <div className="ux-v-nav">
          <button onClick={prev} disabled={i === 0} aria-label="Previous story"><ChevronLeft size={18} /> Back</button>
          <button onClick={next}>{i + 1 < stories.length ? <>Next <ChevronRight size={18} /></> : 'Done'}</button>
        </div>
      </div>
    </div>
  );
}
