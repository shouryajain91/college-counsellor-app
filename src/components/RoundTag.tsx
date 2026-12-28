// Whether a scholarship's applications are open this year (Shourya, 28 Dec 2026): a ribbon on its card ("can be added as
// ribbon on tuples"), and the same in full on the scheme's own sheet. Gradient with a sheen, like the rest.
import { CalendarCheck, CalendarClock, CalendarX, CircleHelp, School } from 'lucide-react';
import { roundTag, type RoundKind } from '../lib/scholarships';
import type { Scholarship } from '../lib/types';

const ICON: Record<RoundKind, typeof CalendarClock> = {
  soon: CalendarClock, far: CalendarCheck, open: CalendarCheck, closed: CalendarX, maybe: CalendarX, opens: CalendarClock, later: CalendarClock,
  admission: School, own: CalendarClock, ask: CircleHelp, unknown: CircleHelp,
};

/** A ribbon that folds round the card's left edge, with the date beside it. */
export function RoundRibbon({ s }: { s: Scholarship }) {
  const t = roundTag(s), Icon = ICON[t.kind];
  return (
    <span className={`rb rb-${t.kind}${t.kind === 'soon' && t.days! <= 7 ? ' rb-now' : ''}`}>
      <span className="rb-band"><Icon size={13} strokeWidth={2.4} />{t.text}</span>
      {t.day && <small className="rb-day">{t.day}{t.news ? ', per news reports' : ''}</small>}
    </span>
  );
}

const CHECKED = { day: 'numeric', month: 'short', year: 'numeric' } as const;
export function RoundBox({ s }: { s: Scholarship }) {
  const t = roundTag(s), r = s.round, live = t.kind === 'soon' || t.kind === 'far' || r?.state === 'open';
  const lines = [
    t.says,
    t.news && t.kind !== 'maybe' ? 'That comes from news reports, so check the official page too.' : '',
    // A note belongs to its round, so it goes once that year is over.
    r?.note && !((t.kind === 'unknown' || t.kind === 'ask') && r.state !== 'unknown') ? r.note : '',
  ].filter(Boolean);
  return (
    <div className={`rd-box rd-box-${t.kind}`}>
      <RoundRibbon s={s} />
      <p>{lines.join(' ')}</p>
      {live && s.level !== 'college' && r?.year === '2026-27' && <p>It is mostly for students already in college. Joining in 2027? Look out for the 2027-28 round.</p>}
      {r?.checkedOn && <small className="muted">Dates last checked on {new Date(`${r.checkedOn}T00:00:00`).toLocaleDateString('en-IN', CHECKED)}.</small>}
    </div>
  );
}
