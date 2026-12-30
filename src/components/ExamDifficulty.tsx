// "How hard is it?" on an exam's page: the score, what the counsellor makes of it, and the five parts behind it with their
// reasons (lib/difficulty.ts). A student can switch between the most wanted seats and an ordinary one.
import { useState } from 'react';
import { BookOpen, Hourglass, Repeat, Timer, Users, type LucideIcon } from 'lucide-react';
import { difficultyLine, examDifficulty, neighbours, type Band, type DifficultyPart, type SeatView } from '../lib/difficulty';
import type { Stream } from '../lib/streams';
import type { Category } from '../lib/types';

const ICON: Record<DifficultyPart['key'], LucideIcon> = { seats: Users, questions: BookOpen, length: Hourglass, speed: Timer, chances: Repeat };
export const bandClass = (b: Band) => `xd-${b.toLowerCase().replace(' ', '-')}`;

/** The word on an exam's row in the list. */
export function DifficultyTag({ exam, stream }: { exam: string; stream?: Stream }) {
  const d = examDifficulty(exam, stream);
  return d ? <span className={`xd-tag ${bandClass(d.band)}`}>{d.band}</span> : null;
}

export function ExamDifficulty({ exam, stream, branches, category, onExam }: { exam: string; stream?: Stream; branches?: string[]; category?: Category; onExam: (exam: string) => void }) {
  const [view, setView] = useState<SeatView>('top');
  const [all, setAll] = useState(false);
  const d = examDifficulty(exam, stream, view, branches);
  if (!d) return null;
  const near = neighbours(exam, stream);
  const shown = all ? d.courses : d.courses.slice(0, 4);
  return (
    <div className={`xd ${bandClass(d.band)}`}>
      <div className="xd-top">
        <div className="xd-score" aria-label={`Difficulty ${d.score.toFixed(1)} out of 25`}><strong>{d.score.toFixed(1)}</strong><small>out of 25</small></div>
        <div className="xd-say"><strong>{d.band}</strong><p>{difficultyLine(exam, stream)}</p></div>
      </div>
      {d.twoViews && (
        <div className="seg xd-seg" role="group" aria-label="Which seat">
          <button className={view === 'top' ? 'on' : ''} aria-pressed={view === 'top'} onClick={() => setView('top')}>Most wanted seats</button>
          <button className={view === 'typical' ? 'on' : ''} aria-pressed={view === 'typical'} onClick={() => setView('typical')}>An ordinary seat</button>
        </div>
      )}
      <ul className="xd-parts">
        {d.parts.map((p) => {
          const Icon = ICON[p.key];
          return (
            <li key={p.key}>
              <span className="xd-ic"><Icon size={16} /></span>
              <div>
                <span className="xd-label"><strong>{p.label}</strong><small>{p.value % 1 ? p.value.toFixed(1) : p.value} of 5</small></span>
                <span className="xd-bar" aria-hidden="true"><i style={{ width: `${p.value * 20}%` }} /></span>
                <small className="xd-why">{p.why}</small>
              </div>
            </li>
          );
        })}
      </ul>
      {d.courses.length > 0 && (
        <div className="xd-courses">
          <strong>By course</strong>
          {shown.map((c) => (
            <div key={c.name} className={`xd-course${c.mine ? ' mine' : ''}`}>
              <span>{c.name}{c.mine && <em>Your pick</em>}</span><span className={`xd-tag ${bandClass(c.band)}`}>{c.score.toFixed(1)}</span>
            </div>
          ))}
          {d.courses.length > 4 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `See all ${d.courses.length}`}</button>}
        </div>
      )}
      {(near.easier || near.harder) && (
        <div className="xd-near">
          {near.harder && <button className="chip has-sub" onClick={() => onExam(near.harder!)}>{near.harder}<small>Harder than this</small></button>}
          {near.easier && <button className="chip has-sub" onClick={() => onExam(near.easier!)}>{near.easier}<small>Easier than this</small></button>}
        </div>
      )}
      <small className="xd-note">
        {d.sure === 'strong' ? 'From closing ranks, seat counts and past papers.' : 'Some of this is estimated, because full numbers are not published.'}
        {category && category !== 'OPEN' && d.stream !== 'Humanities' ? ' Seats are counted for the General category. Seats kept for your category often close later.' : ''}
      </small>
    </div>
  );
}
