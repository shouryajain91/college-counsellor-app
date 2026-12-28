// The tag that says whether a scholarship's applications are open this year (Shourya, 28 Dec 2026), and the same in full for
// the scheme's own sheet. Gradient with a sheen, like the other tags.
import { CalendarCheck, CalendarClock, CalendarX, CircleHelp, School } from 'lucide-react';
import { roundTag, type RoundKind } from '../lib/scholarships';
import type { Scholarship } from '../lib/types';

const ICON: Record<RoundKind, typeof CalendarClock> = {
  soon: CalendarClock, far: CalendarCheck, open: CalendarCheck, closed: CalendarX, maybe: CalendarX, opens: CalendarClock, later: CalendarClock,
  admission: School, own: CalendarClock, ask: CircleHelp, unknown: CircleHelp,
};

export function RoundTag({ s }: { s: Scholarship }) {
  const t = roundTag(s), Icon = ICON[t.kind];
  return (
    <span className="rd-row">
      <span className={`rd rd-${t.kind}${t.kind === 'soon' && t.days! <= 7 ? ' rd-now' : ''}`}><Icon size={12} strokeWidth={2.4} />{t.text}</span>
      {t.day && <small className="rd-day">{t.day}{t.news ? ', per news reports' : ''}</small>}
    </span>
  );
}

const CHECKED = { day: 'numeric', month: 'short', year: 'numeric' } as const;
export function RoundBox({ s }: { s: Scholarship }) {
  const t = roundTag(s), r = s.round, live = t.kind === 'soon' || t.kind === 'far' || t.kind === 'open';
  const lines = [
    t.says,
    t.news && t.kind !== 'maybe' ? 'This is from news reports, not the official page, so check the portal too.' : '',
    // A note belongs to its round, so it goes once that year is over.
    r?.note && !((t.kind === 'unknown' || t.kind === 'ask') && r.state !== 'unknown') ? r.note : '',
    live && s.level !== 'college' && r?.year === '2026-27' ? 'This round is mostly for students already in college. If you join in 2027, look out for the 2027-28 one.' : '',
  ].filter(Boolean);
  return (
    <div className={`rd-box rd-box-${t.kind}`}>
      <RoundTag s={s} />
      <p>{lines.join(' ')}</p>
      {r?.checkedOn && <small className="muted">Dates last checked on {new Date(`${r.checkedOn}T00:00:00`).toLocaleDateString('en-IN', CHECKED)}.</small>}
    </div>
  );
}
