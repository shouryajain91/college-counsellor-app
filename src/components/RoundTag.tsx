// Whether a scholarship's applications are open for the season the student joins college in (Shourya, 28 Dec 2026): a ribbon on its card ("can be added as
// ribbon on tuples"), and the same in full on the scheme's own sheet. Gradient with a sheen, like the rest.
import { CalendarCheck, CalendarClock, CalendarX, CircleHelp, School } from 'lucide-react';
import { roundFor, roundTag, type RoundKind } from '../lib/scholarships';
import type { Scholarship } from '../lib/types';

const ICON: Record<RoundKind, typeof CalendarClock> = {
  soon: CalendarClock, far: CalendarCheck, open: CalendarCheck, closed: CalendarX, maybe: CalendarX, opens: CalendarClock, later: CalendarClock,
  admission: School, own: CalendarClock, ask: CircleHelp, unknown: CircleHelp,
};

/** A ribbon that folds round the card's left edge, with the date beside it. */
export function RoundRibbon({ s, season }: { s: Scholarship; season: number }) {
  const t = roundTag(s, new Date(), season), Icon = ICON[t.kind];
  return (
    <span className={`rb rb-${t.kind}${t.kind === 'soon' && t.days! <= 7 ? ' rb-now' : ''}`}>
      <span className="rb-band"><Icon size={13} strokeWidth={2.4} />{t.text}</span>
      {t.day && <small className="rb-day">{t.day}{t.news ? ', per news reports' : ''}</small>}
    </span>
  );
}

/** The ribbon on the scheme's own sheet, with only what the ribbon doesn't say already. */
export function RoundBox({ s, season }: { s: Scholarship; season: number }) {
  const t = roundTag(s, new Date(), season), x = roundFor(s, season);
  const lines = [
    t.says,
    t.news && t.kind !== 'maybe' ? 'That comes from news reports, so check the official page too.' : '',
    // A note belongs to its round, so it is said only for that year.
    x && !x.ahead && x.r.note && !((t.kind === 'unknown' || t.kind === 'ask') && x.r.state !== 'unknown') ? x.r.note : '',
  ].filter(Boolean);
  return (
    <div className={`rd-box rd-box-${t.kind}`}>
      <RoundRibbon s={s} season={season} />
      {lines.length > 0 && <p>{lines.join(' ')}</p>}
    </div>
  );
}
