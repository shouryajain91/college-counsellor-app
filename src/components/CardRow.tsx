// A sideways, snap-scrolling row of cards, about 80% of the screen wide with the next card peeking. It remembers how
// far it was swiped (lib/ui.ts), so coming back from a college page finds the row where the student left it.
import { useCallback, type ReactNode } from 'react';
import { getRowScroll, setRowScroll } from '../lib/ui';

export function CardRow({ id, label, children }: { id: string; label?: string; children: ReactNode }) {
  // Set as the row is put on the screen, before it is painted, so it never shows the first card and then jumps.
  const restore = useCallback((el: HTMLDivElement | null) => { if (el) el.scrollLeft = getRowScroll(id); }, [id]);
  return (
    <div ref={restore} className="carousel card-row" role="list" aria-label={label} onScroll={(e) => setRowScroll(id, e.currentTarget.scrollLeft)}>
      {children}
    </div>
  );
}

export function RowSlide({ children }: { children: ReactNode }) {
  return <div className="slide row-slide" role="listitem">{children}</div>;
}
