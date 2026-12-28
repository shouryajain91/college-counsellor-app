// Whether a scholarship's applications are open for the season the student joins college in (Shourya, 28 Dec 2026): a ribbon on its card ("can be added as
// ribbon on tuples"). The scheme's own sheet has it over the full dates (SchemeDates). Gradient with a sheen, like the rest.
import { CalendarCheck, CalendarClock, CalendarX, CircleHelp, School } from 'lucide-react';
import { roundTag, type RoundKind } from '../lib/scholarships';
import type { Scholarship } from '../lib/types';

const ICON: Record<RoundKind, typeof CalendarClock> = {
  soon: CalendarClock, far: CalendarCheck, open: CalendarCheck, closed: CalendarX, maybe: CalendarX, opens: CalendarClock, later: CalendarClock,
  admission: School, own: CalendarClock, ask: CircleHelp, unknown: CircleHelp,
};

/** A ribbon that folds round the card's left edge, with the date beside it. */
export function RoundRibbon({ s, season, now = new Date(), bare = false }: { s: Scholarship; season: number; now?: Date; /** On the sheet, where the dates themselves stand under it. */ bare?: boolean }) {
  const t = roundTag(s, now, season), Icon = ICON[t.kind];
  return (
    <span className={`rb rb-${t.kind}${t.kind === 'soon' && t.days! <= 7 ? ' rb-now' : ''}`}>
      <span className="rb-band"><Icon size={13} strokeWidth={2.4} />{bare && t.kind === 'opens' ? 'Not open yet' : t.text}</span>
      {!bare && t.day && <small className="rb-day">{t.day}{t.news ? ', per news reports' : ''}</small>}
    </span>
  );
}
