// "How hard is it?" on an exam's page: a step from Easier to Extreme, what makes it so, which courses are harder to get, and
// how it compares with the student's other exams, all in words (lib/difficulty.ts). No score is ever shown.
import { WomenSign } from './WomenSign';
import { BookOpen, ChevronRight, Hourglass, Repeat, Scale, Timer, Users, type LucideIcon } from 'lucide-react';
import { BANDS, compareWith, difficultyLine, difficultyShown, examDifficulty, examVersus, type Band, type DifficultyPart } from '../lib/difficulty';
import { easiestFirst, pairsOf } from '../lib/collegeVersus';
import { collegeById } from '../lib/data';
import { shortName } from '../lib/names';
import type { Stream } from '../lib/streams';
import type { Profile } from '../lib/types';

const ICON: Record<DifficultyPart['key'], LucideIcon> = { seats: Users, questions: BookOpen, length: Hourglass, speed: Timer, chances: Repeat };
export const bandClass = (b: Band) => `xd-${b.toLowerCase().replace(' ', '-')}`;

/** "B.Sc. (Hons.) Physics" reads as Physics and "B.Des (Fashion Design)" as Fashion Design: the exam already says the degree. */
const courseShort = (n: string) => n.replace(/^B\.Sc\. \((Hons|Prog)\.\) /, '').replace(/^B\.(Des|FTech) \((.+)\)$/, '$2').replace(/\/ /, '/');

/** The word on an exam's row in the list. */
export function DifficultyTag({ exam, stream }: { exam: string; stream?: Stream }) {
  const d = examDifficulty(exam, stream);
  return d ? <span className={`xd-tag ${bandClass(d.band)}`}>{d.band}</span> : null;
}

/** Five steps from Easier to Extreme, filled up to this one. */
export function BandSteps({ band, ends }: { band: Band; ends?: boolean }) {
  const n = BANDS.indexOf(band) + 1;
  return (
    <div className={`xd-steps ${bandClass(band)}`}>
      <span className="xd-meter" role="img" aria-label={`${band}, on a line from Easier to Extreme`}>{BANDS.map((b, i) => <i key={b} className={`${bandClass(b)}${i < n ? ' on' : ''}`} />)}</span>
      {ends && <span className="xd-ends" aria-hidden="true"><small>Easier</small><small>Extreme</small></span>}
    </div>
  );
}

export function ExamDifficulty({ exam, stream, profile, also, onExam }: { exam: string; stream?: Stream; profile?: Profile | null; also?: string[]; onExam: (exam: string) => void }) {
  const d = examDifficulty(exam, stream, 'top', profile?.branches);
  if (!d) return null;
  const versus = compareWith(exam, stream, Object.keys(profile?.scores ?? {}), also ?? []);
  const groups = ([['top', 'Harder to get'], ['middle', 'In between'], ['low', 'Easier to get']] as const).map(([place, label]) => ({ label, list: d.courses.filter((c) => c.place === place) })).filter((g) => g.list.length > 0);
  const category = profile?.category;
  return (
    <div className={`xd ${bandClass(d.band)}`}>
      <div className="xd-hero">
        <strong>{d.band}</strong>
        <BandSteps band={d.band} ends />
        <p>{difficultyLine(exam, stream)}</p>
      </div>
      <ul className="xd-parts">
        {d.parts.map((p) => {
          const Icon = ICON[p.key];
          return (
            <li key={p.key}>
              <span className="xd-ic"><Icon size={16} /></span>
              <div>
                <span className="xd-label"><strong>{p.label}</strong><span className="xd-word">{p.word}<span className="xd-dots" aria-hidden="true">{[1, 2, 3, 4].map((i) => <i key={i} className={i <= p.step ? 'on' : ''} />)}</span></span></span>
                <small className="xd-why">{p.why}</small>
              </div>
            </li>
          );
        })}
      </ul>
      {versus.length > 0 && (
        <div className="xd-block">
          <strong>How it compares</strong>
          {versus.map((x) => { const v = examVersus(x, exam, stream)!; return (
            <button key={x} className="xd-vs" onClick={() => onExam(x)}><span><strong>{v.head}</strong><small>{v.why}</small></span><ChevronRight size={18} /></button>
          ); })}
        </div>
      )}
      {groups.length > 1 && (
        <div className="xd-block">
          <strong>Which courses are harder to get</strong>
          {groups.map((g) => (
            <div key={g.label} className="xd-group"><small>{g.label}</small><div>{g.list.map((c) => <span key={c.name} className={`xd-course${c.mine ? ' mine' : ''}`}>{courseShort(c.name)}{c.mine && <em>Your pick</em>}</span>)}</div></div>
          ))}
        </div>
      )}
      <small className="xd-note">
        {d.sure === 'strong' ? 'From closing ranks, seat counts and past papers.' : 'Some of this is estimated, because full numbers are not published.'}
        {category && category !== 'OPEN' && d.stream !== 'Humanities' ? ' Seats are counted for the General category. Seats kept for your category often close later.' : ''}
      </small>
    </div>
  );
}

/** Two or three colleges from easiest to hardest to get into, and why, in words. Nothing when last year's figures can't settle it. */
export function CollegeDifficulty({ profile, ids }: { profile: Profile; ids: number[] }) {
  if (!difficultyShown.on) return null; // the preview's "App today"
  const r = easiestFirst(profile, ids);
  const lines = r ? r.steps : pairsOf(profile, ids);
  if (!lines.length) return null;
  return (
    <div className="xd xd-colleges">
      <span className="xd-title"><span className="xd-ic"><Scale size={16} /></span><strong>Which is easier to get into?</strong></span>
      {r && <ol className="xd-order">
        {r.ids.map((id, i) => (
          <li key={id}><span><strong>{shortName(collegeById.get(id)!)}<WomenSign c={collegeById.get(id)!} /></strong><small>{i === 0 ? 'Easiest of these' : i === r.ids.length - 1 ? 'Hardest of these' : 'In between'}</small></span>{r.bands[i] && <span className="xd-side"><span className={`xd-tag ${bandClass(r.bands[i]!)}`}>{r.bands[i]}</span><BandSteps band={r.bands[i]!} /></span>}</li>
        ))}
      </ol>}
      {lines.map((v) => <p key={v.head} className="xd-because"><strong>{v.head}.</strong> {v.why}</p>)}
    </div>
  );
}
