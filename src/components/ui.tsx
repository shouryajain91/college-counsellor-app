import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, CircleAlert, ExternalLink, Info, Lock, Minus, Sparkles, X } from 'lucide-react';
import { hostOf } from '../lib/sources';
import { useBackStep } from '../lib/visit';
import type { Chance } from '../lib/types';
import { CHANCE_LABEL, type Reason } from '../lib/why';

export type Screen =
  | { name: 'home' } | { name: 'colleges'; mode?: 'map' | 'foryou' | 'explore'; exam?: string; fresh?: boolean; from?: 'chat'; bucket?: Chance; cluster?: string; group?: string } | { name: 'college'; id: number; from?: 'chat' | 'alerts' }
  | { name: 'exams' } | { name: 'exam'; exam: string; from?: 'chat' | 'alerts' } | { name: 'scholarships'; from?: 'chat' | 'alerts' | 'saved'; /** Opens this one over the list. */ scheme?: number } | { name: 'alerts' }
  | { name: 'chat'; prompt?: string; /** Asked as soon as the chat opens. */ ask?: string; from?: 'alerts'; college?: { id: number; name: string }; /** The exam page it was opened from. */ exam?: string } | { name: 'profile'; why?: string } | { name: 'paywall'; reason?: string } | { name: 'admin' } | { name: 'about' } | { name: 'privacy' } | { name: 'serverAdmin' } | { name: 'review' } | { name: 'shortlist' }
  | { name: 'similar'; id: number; route?: string; key?: string } | { name: 'compare' } | { name: 'choices' }
  | { name: 'prep'; from?: 'home' } | { name: 'prepSubject'; subject: string } | { name: 'prepProgress' } | { name: 'prepExams' } | { name: 'prepPapers' } | { name: 'prepImport' }
  | { name: 'prepPractice'; mode: 'daily' | 'chapter' | 'mistakes'; subject?: string; chapter?: string; cls?: '11' | '12' } | { name: 'prepMock' } | { name: 'prepChapters' } | { name: 'domicile' } | { name: 'noticed' };

export interface Nav {
  push: (s: Screen) => void;
  /** Leaves this screen for the one before it. */
  back: () => void;
  tab: (s: Screen) => void; toast: (msg: string) => void;
  /** The Back arrow: first closes what is open or undoes a jump inside the page (lib/visit.tsx), then goes back. */
  userBack?: () => void;
  /** This is a tab opened by a link in another screen, so it shows a Back arrow. */
  linked?: boolean;
}
export const NavContext = createContext<Nav>({ push: () => {}, back: () => {}, tab: () => {}, toast: () => {} });
export const useNav = () => useContext(NavContext);

export function TopBar({ title, back, right, sub }: { title: string; back?: boolean; right?: ReactNode; sub?: string }) {
  const nav = useNav();
  return (
    <header className="topbar">
      {(back || nav.linked) && <button className="icon-btn" aria-label="Back" onClick={nav.userBack ?? nav.back}><ArrowLeft size={22} /></button>}
      <div className="topbar-title"><h1>{title}</h1>{sub && <small>{sub}</small>}</div>
      <div className="topbar-right">{right}</div>
    </header>
  );
}

export function Card({ children, onClick, className = '' }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return onClick ? (
    <button className={`card card-btn ${className}`} onClick={onClick}>{children}</button>
  ) : (
    <div className={`card ${className}`}>{children}</div>
  );
}

export function Chip({ label, active, onClick, sub }: { label: string; active?: boolean; onClick?: () => void; sub?: string }) {
  return (
    <button className={`chip${active ? ' chip-on' : ''}${sub ? ' has-sub' : ''}`} onClick={onClick} aria-pressed={!!active}>
      {active && <Check size={14} strokeWidth={3} />}{label}{sub && <small>{sub}</small>}
    </button>
  );
}

const CHANCE_CLASS: Record<Chance, string> = { Safe: 'c-safe', Good: 'c-good', Reach: 'c-reach', Unlikely: 'c-no' };
/** estimated: the cutoff behind the chance is the app's estimate, not a published number; it says so next to the chance. */
export function ChanceBadge({ chance, prefix, estimated }: { chance: Chance; prefix?: string; estimated?: boolean }) {
  const badge = <span className={`chance ${CHANCE_CLASS[chance]}`}><i />{prefix ? `${prefix}: ` : ''}{CHANCE_LABEL[chance]}</span>;
  return estimated ? <span className="chance-wrap">{badge}<EstimatedTag /></span> : badge;
}

/** The "Estimated" mark on any cutoff or chance that comes from the app's estimate (lib/estimate.ts). */
export function EstimatedTag() {
  return <span className="est-tag" title="No published cutoff: worked out by the app">Estimated</span>;
}

/** A bar from "out of reach" to "comfortable", with the student's position marked. */
export function ChanceMeter({ chance }: { chance: Chance }) {
  const pos = { Unlikely: 10, Reach: 38, Good: 64, Safe: 88 }[chance];
  return (
    <div className="meter" aria-label={CHANCE_LABEL[chance]}>
      <div className="meter-track"><span style={{ left: `${pos}%` }} className={CHANCE_CLASS[chance]} /></div>
      <div className="meter-labels"><small>Unlikely</small><small>Stretch</small><small>Good</small><small>Strong</small></div>
    </div>
  );
}

export function Badge({ children, tone = 'gray' }: { children: ReactNode; tone?: 'green' | 'blue' | 'amber' | 'gray' | 'red' | 'purple' }) {
  return <span className={`badge b-${tone}`}>{children}</span>;
}

export function ReasonList({ reasons, compact }: { reasons: Reason[]; compact?: boolean }) {
  return (
    <ul className={`reasons ${compact ? 'compact' : ''}`}>
      {reasons.map((r, i) => (
        <li key={i} className={`r-${r.tone}`}>
          <span className="r-ic">{r.tone === 'good' ? <Check size={13} strokeWidth={3} /> : r.tone === 'warn' ? <CircleAlert size={13} strokeWidth={2.5} /> : <Minus size={13} strokeWidth={3} />}</span>
          <span>{r.text}</span>
        </li>
      ))}
    </ul>
  );
}

export function LockCard({ title, body, reason }: { title: string; body: string; reason: string }) {
  const nav = useNav();
  return (
    <div className="card lock">
      <div className="lock-icon" aria-hidden><Lock size={20} /></div>
      <h3>{title}</h3>
      <p>{body}</p>
      <button className="btn btn-primary" onClick={() => nav.push({ name: 'paywall', reason })}><Sparkles size={16} /> See Premium</button>
    </div>
  );
}

export function Empty({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return <div className="empty">{icon && <div className="empty-ic">{icon}</div>}<p>{children}</p></div>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

/** Why a question is asked, and what the student gets for answering it. */
/** One short grey line under a question: what the answer gets the student, with the reason one tap away
 *  (tester, 21 Dec: two boxes under every question took longer to read than the question). */
export function WhyGet({ why, get }: { why: string; get?: string }) {
  const [open, setOpen] = useState(false);
  if (!get) return <p className="q-hint">{why}</p>;
  return (
    <p className="q-hint">
      {get}{' '}
      {open ? <span className="q-why">{why}</span> : <button type="button" className="link q-why-btn" onClick={() => setOpen(true)}>Why we ask</button>}
    </p>
  );
}

export function Why({ children }: { children: ReactNode }) {
  return <p className="why"><Info size={16} /><span>{children}</span></p>;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <div className="section-head"><h2>{title}</h2>{action}</div>
      {children}
    </section>
  );
}

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  useBackStep(open, onClose, 1);
  if (!open) return null;
  return (
    <div className="sheet-wrap" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <div className="sheet-head"><h2>{title}</h2><button className="icon-btn" aria-label="Close" onClick={onClose}><X size={20} /></button></div>
        <div className="sheet-body">{children}</div>
        {footer ? <div className="sheet-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Progress({ value }: { value: number }) {
  return <div className="progress"><span style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} /></div>;
}

/** "Source: site" under a date; opens the page the date comes from in the phone's browser. */
export function SourceLink({ url }: { url?: string }) {
  const host = url ? hostOf(url) : '';
  if (!url || !host) return null;
  return (
    <a className="src-link" href={url} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}>
      Source: {host} <ExternalLink size={11} />
    </a>
  );
}
