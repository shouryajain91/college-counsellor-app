// One tile of a scholarship's own page: what it is about and the answer in a few words. A tap opens its details right under its
// row, the other tiles staying where they are (Shourya, 29 Dec 2026: tiles rather than a list on the scholarship detail page).
import { useRef, type ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';

export function SheetTile({ id, icon: Icon, label, main, sub, bad, open, onToggle, children }: {
  id: 'who' | 'courses' | 'dates' | 'gives' | 'colleges'; icon: LucideIcon; label: string; main: ReactNode; sub?: ReactNode; /** Said in maroon: it rules the student out. */ bad?: boolean;
  open: boolean; onToggle: () => void; /** Without it there is nothing more to open. */ children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const tap = () => { onToggle(); if (!open) requestAnimationFrame(() => box.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })); };
  const face = (
    <>
      <span className="sk-top"><span className="sk-ic"><Icon size={17} strokeWidth={2.2} /></span><small>{label}</small>{children && <ChevronDown size={16} className={`sc-caret ${open ? 'up' : ''}`} />}</span>
      <strong className={bad ? 'sk-bad' : ''}>{main}</strong>
      {sub && <span className="sk-sub">{sub}</span>}
    </>
  );
  return (
    <section className={`sk sk-${id}${open ? ' on' : ''}`}>
      {children ? <button type="button" className="sk-head" aria-expanded={open} aria-controls={`sk-${id}`} onClick={tap}>{face}</button> : <div className="sk-head">{face}</div>}
      {children && <div ref={box} className="sk-body" id={`sk-${id}`} hidden={!open}>{children}</div>}
    </section>
  );
}
