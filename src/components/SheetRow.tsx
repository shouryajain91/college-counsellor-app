// One line of a scholarship's sheet: what it is about, the answer in a few words, and the details behind a tap (Shourya,
// 28 Dec 2026: "we need to show what we offer sucintly and then user can expand on what he wants to see").
import { useRef, type ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';

export function SheetRow({ id, icon: Icon, label, main, sub, bad, open, onToggle, children }: {
  id: 'who' | 'courses' | 'dates' | 'gives' | 'colleges'; icon: LucideIcon; label: string; main: ReactNode; sub?: ReactNode; /** Said in maroon: it rules the student out. */ bad?: boolean;
  open: boolean; onToggle: () => void; /** Without it there is nothing more to open. */ children?: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const tap = () => { onToggle(); if (!open) requestAnimationFrame(() => box.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })); };
  const head = (
    <>
      <span className="sk-ic"><Icon size={19} strokeWidth={2.2} /></span>
      <span className="sk-text"><small>{label}</small><strong className={bad ? 'sk-bad' : ''}>{main}</strong>{sub && <span className="sk-sub">{sub}</span>}</span>
    </>
  );
  if (!children) return <section className={`sk sk-${id}`}><div className="sk-head">{head}</div></section>;
  return (
    <section ref={box} className={`sk sk-${id}${open ? ' on' : ''}`}>
      <button type="button" className="sk-head" aria-expanded={open} aria-controls={`sk-${id}`} onClick={tap}>
        {head}
        <ChevronDown size={18} className={`sc-caret ${open ? 'up' : ''}`} />
      </button>
      <div className="sk-body" id={`sk-${id}`} hidden={!open}>{children}</div>
    </section>
  );
}
