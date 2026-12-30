// Asking the student for a preference where it comes up, instead of recording what they view (Shourya, 30 Dec 2026):
// chips on a college page and under Explore's filters. Nothing is saved until they tap one, and every answer leaves them on
// the same page. The counsellor's questions are in components/Counsellor.tsx.
import { useState } from 'react';
import { Check, Heart, Plus } from 'lucide-react';
import { shortTitle } from '../lib/affinity';
import { prefChoices, prefStates, setLike } from '../lib/prefs';
import { useSignals } from '../lib/signals';
import { useStore } from '../lib/store';
import type { Profile } from '../lib/types';
import { useNav } from './ui';

const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
function PrefChip({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return <button className={`chip pref-chip${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}>{on ? <Check size={14} strokeWidth={3} /> : <Plus size={14} />} {label}</button>;
}

/** Every preference a student can pick, theirs marked. */
export function PrefPicker({ p }: { p: Profile }) {
  const likes = p.likes ?? [], base = prefChoices(p), more = likes.filter((k) => !base.some((x) => x.k === k)).map((k) => ({ k, label: cap(shortTitle(k, p)) }));
  return (
    <div className="chips pref-chips">
      {[...base, ...more].map((x) => <PrefChip key={x.k} label={x.label} on={likes.includes(x.k)} onClick={() => setLike(x.k, !likes.includes(x.k))} />)}
      <select className="chip pref-state" value="" aria-label="Add another state" onChange={(e) => { if (e.target.value) setLike(`state:${e.target.value}`, true); }}>
        <option value="">+ Another state</option>
        {prefStates(p).filter((s) => !likes.includes(`state:${s}`)).map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
    </div>
  );
}

/** Preferences to add from what is on this page: a college's state, kind, fees and placements, or the filters picked.
 *  Ones they already have are left out, so it goes away once there is nothing to add. */
export function PrefsHere({ keys, title, sub }: { keys: string[]; title: string; sub?: string }) {
  const p = useStore((x) => x.profile)!, nav = useNav(), likes = p.likes ?? [], off = useSignals().off;
  const [mine, setMine] = useState<string[]>([]);
  const show = keys.filter((k) => !likes.includes(k) || mine.includes(k));
  if (off || !show.length) return null;
  const tap = (k: string) => {
    const on = !likes.includes(k);
    setLike(k, on); setMine((m) => [...new Set([...m, k])]);
    nav.toast(on ? `Okay, I will put ${shortTitle(k, p)} first` : 'Okay, I took that off');
  };
  return (
    <div className="pref-here" role="group" aria-label={title}>
      <span><Heart size={15} /><strong>{title}</strong></span>
      {sub && <small>{sub}</small>}
      <div className="chips pref-chips">{show.map((k) => <PrefChip key={k} label={cap(shortTitle(k, p))} on={likes.includes(k)} onClick={() => tap(k)} />)}</div>
    </div>
  );
}
