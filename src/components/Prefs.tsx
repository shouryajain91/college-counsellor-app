// Asking the student for a preference where it comes up, instead of recording what they view (Shourya, 30 Dec 2026):
// "What matters most to you?" for a new student, chips on a college page and under Explore's filters, and "Taking it?" on
// an exam's page. Nothing is saved until they tap one, and every answer leaves them on the same page.
import { useState } from 'react';
import { Check, Heart, Plus, Sparkles } from 'lucide-react';
import { shortTitle } from '../lib/affinity';
import { fmtDate, sureTag, todayISO } from '../lib/format';
import { examTimeline } from '../lib/notify';
import { prefChoices, prefStates, setLike } from '../lib/prefs';
import { setExamStage } from '../lib/progress';
import { restQuestion, useSignals } from '../lib/signals';
import { useStore } from '../lib/store';
import { examsOf, streamOf } from '../lib/streams';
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

/** Whether the "What matters most" card is due: nothing picked yet, and not put off. */
export const useWhatMatters = () => {
  const p = useStore((x) => x.profile), sig = useSignals();
  return !!p && !sig.off && !p.likes?.length && (sig.rest.matters ?? '') <= todayISO();
};
/** For a student with nothing picked yet. It stays while they pick, and the lists under it change with every tap. */
export function WhatMatters({ onDone }: { onDone: () => void }) {
  const p = useStore((x) => x.profile)!, any = !!p.likes?.length;
  return (
    <div className="pref-card" role="group" aria-label="What matters most to you?">
      <strong><Sparkles size={17} /> What matters most to you?</strong>
      <small>Pick any, and the lists below change as you tap.</small>
      <PrefPicker p={p} />
      <span className="pref-end">{any ? <button className="btn btn-primary btn-sm" onClick={onDone}>Done</button> : <button className="link small" onClick={() => { restQuestion('matters', 7); onDone(); }}>Not now</button>}</span>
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
    nav.toast(on ? `Added. Colleges > For you now puts ${shortTitle(k, p)} first` : 'Taken off your preferences');
  };
  return (
    <div className="pref-here" role="group" aria-label={title}>
      <span><Heart size={15} /><strong>{title}</strong></span>
      {sub && <small>{sub}</small>}
      <div className="chips pref-chips">{show.map((k) => <PrefChip key={k} label={cap(shortTitle(k, p))} on={likes.includes(k)} onClick={() => tap(k)} />)}</div>
    </div>
  );
}

/** On the page of an exam that is on neither their list nor their "not taking" list. */
export function TakingIt({ exam }: { exam: string }) {
  const p = useStore((x) => x.profile)!, nav = useNav(), off = useSignals().off;
  if (off || !examsOf(streamOf(p)).includes(exam) || exam in p.scores || p.notTaking?.includes(exam)) return null;
  const next = examTimeline(exam).find((i) => i.kind === 'apply_close' && i.date >= todayISO());
  return (
    <div className="pref-here" role="group" aria-label={`Taking ${exam}?`}>
      <span><Heart size={15} /><strong>Taking {exam}?</strong></span>
      <small>Add it, and colleges that take it count for you.{next ? ` Forms close ${fmtDate(next.date)}${sureTag(next.conf, ', ')}.` : ''}</small>
      <span className="pref-btns">
        <button className="btn btn-primary btn-sm" onClick={() => nav.toast(setExamStage(exam, 'planning') === 'limit' ? `Added ${exam}. Your free alerts are used up, so alerts for it are off.` : `Added ${exam}. You will get its alerts.`)}>Yes, add it</button>
        <button className="btn btn-soft btn-sm" onClick={() => { setExamStage(exam, 'not'); nav.toast(`Noted. We won't bring up ${exam} again.`); }}>Not taking it</button>
      </span>
    </div>
  );
}
