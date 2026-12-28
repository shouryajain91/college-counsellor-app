// A scholarship's dates in one place, at the top of its sheet (Shourya, 28 Dec 2026: "Date of application clearly mentioned",
// "if needed we can show timeline too"): when forms open and the last date in big, what comes after under them, all for the
// year the student joins college, and the button that turns on its alerts.
import { Check } from 'lucide-react';
import { roundFor, roundTag } from '../lib/scholarships';
import { canFollow, schemeDates } from '../lib/schemeDates';
import { seasonWords } from '../lib/season';
import type { Scholarship } from '../lib/types';
import { FollowButton } from './FollowScheme';
import { RoundRibbon } from './RoundTag';

const longDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
interface Step { what: string; date?: string; words?: string; tentative?: boolean; big?: boolean }

export function SchemeDates({ s, season, now = new Date(), follow = true, ribbon = true }: { s: Scholarship; season: number; now?: Date; follow?: boolean; /** Off where the line over it already says it. */ ribbon?: boolean }) {
  const t = roundTag(s, now, season), x = roundFor(s, season), d = schemeDates(s, season, now);
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const running = t.kind === 'soon' || t.kind === 'far' || t.kind === 'open';
  const steps: Step[] = [];
  if (d.opens || d.last || (t.kind === 'open' && x?.r.state === 'open')) {
    if (d.opens) steps.push({ what: 'Forms open', ...d.opens, big: true });
    else if (running) steps.push({ what: 'Forms open', words: 'Open now', big: true });
    else if (d.from) steps.push({ what: 'Forms open', words: 'Not known yet', big: true });
    if (d.last) steps.push({ what: 'Last date to apply', ...d.last, big: true });
    else steps.push({ what: 'Last date to apply', words: running ? 'None is printed, so apply soon' : 'Not known yet', big: true });
  }
  for (const a of d.after) steps.push({ ...a });
  const done = (y: Step) => (y.date ? y.date < today : y.words === 'Open now');
  const next = steps.findIndex((y) => !done(y));
  const lines = [
    // The dates themselves are in the steps, so the line under them says only where they come from.
    d.from && steps.length ? `The dates for ${seasonWords(season)} aren't out yet. These go by the ${d.from} round${d.news ? ', as news sites gave it' : ''}.` : steps.length && t.kind === 'open' ? '' : t.says,
    d.news && !d.from && t.kind !== 'maybe' ? 'That comes from news reports, so check the official page too.' : '',
    x && !x.ahead && x.r.note && !((t.kind === 'unknown' || t.kind === 'ask') && x.r.state !== 'unknown') ? x.r.note : '',
  ].filter(Boolean);
  // Never an empty box: these two have no dates of their own to show.
  if (!steps.length && !lines.length && x?.r.state === 'all_year') lines.push('There is no last date. You can send the form on any day.');
  if (!steps.length && !lines.length && x?.r.state === 'varies') lines.push("Each state prints its own dates, so go by your state's scholarship page.");
  return (
    <section className={`rd-box rd-box-${t.kind}`}>
      {ribbon && <RoundRibbon s={s} season={season} now={now} bare />}
      {steps.length > 0 && (
        <>
          <p className="sd-for">Dates for joining college in {seasonWords(season)}</p>
          <ol className="sd">
            {steps.map((y, i) => (
              <li key={`${y.what}-${i}`} className={`${y.big ? 'sd-big' : 'sd-small'} ${done(y) ? 'sd-done' : i === next ? 'sd-next' : 'sd-later'}`}>
                <span className="sd-dot">{done(y) && <Check size={11} strokeWidth={4} role="img" aria-label="Done" />}</span>
                <span className="sd-text"><small>{y.what}</small><span className="sd-day"><strong>{y.date ? longDay(y.date) : y.words}</strong>{y.tentative && <em className="sd-tent">Tentative</em>}</span></span>
              </li>
            ))}
          </ol>
        </>
      )}
      {lines.length > 0 && <p>{lines.join(' ')}</p>}
      {follow && canFollow(s, season) && <FollowButton s={s} />}
    </section>
  );
}
