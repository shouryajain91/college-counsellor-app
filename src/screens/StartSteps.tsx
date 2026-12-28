// The three screens of the short start, and a fourth only when a picked exam's result is already out (lib/start.ts says
// which come up and what each still needs). Each screen joins questions that were a screen of their own before.
import { seasonFor, seasonWords, withClass } from '../lib/season';
import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { WhyGet } from '../components/ui';
import { examInput, resultOut } from '../lib/scores';
import { firstExams, scoresDue, stateExams, type Asked } from '../lib/start';
import { STREAMS, streamInfo, streamOf } from '../lib/streams';
import type { Profile } from '../lib/types';
import { CATS, classChoice, CLASSES, CORE_QUESTIONS, ExamPicker, pickStream, ScoreEditor, StatePicker, UNSURE } from './questions';

export interface StepProps { p: Profile; set: (p: Profile) => void; asked: Asked; tap: (a: Asked) => void }
const why = (id: string, p: Profile) => CORE_QUESTIONS.find((q) => q.id === id)!.why(p);

function Pick({ on, label, sub, wide, onClick }: { on: boolean; label: string; sub?: string; wide?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`es-pick${on ? ' on' : ''}${wide ? ' wide' : ''}`} aria-pressed={on} onClick={onClick}>
      <strong>{label}</strong>{sub && <small>{sub}</small>}
    </button>
  );
}

/** First name on top (Shourya, 26 Dec), for those who want to give it, then class and stream. */
export function YouStep({ p, set, asked, tap }: StepProps) {
  const stream = p.streamUnsure ? UNSURE : p.stream;
  return (
    <>
      <h1 className="q-title">Tell us about you</h1>
      <WhyGet get="So you see only the exams, dates and colleges that fit you." why={`Your class decides which dates matter now, and your subject decides your exams and colleges. Your name: ${why('name', p).replace(/^Just so/, 'just so')}`} />
      <label className="es-block">
        <span className="es-label">First name <small>optional</small></span>
        <input className="es-input" value={p.name} onChange={(e) => set({ ...p, name: e.target.value })} placeholder="What should we call you?" autoComplete="given-name" enterKeyHint="done"
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      </label>
      <div className="es-block">
        <h2 className="es-label">What class are you in?</h2>
        <div className="es-two es-class" role="group" aria-label="Class">
          {CLASSES.map((c) => <Pick key={c.value} on={!!asked.class && classChoice(p.classLevel) === c.value} label={c.label} sub={`Admission in ${seasonWords(seasonFor(c.value))}`} onClick={() => { set(withClass(p, c.value)); tap({ class: true }); }} />)}
        </div>
      </div>
      <div className="es-block">
        <h2 className="es-label">What do you want to study?</h2>
        <div className="es-two" role="group" aria-label="What to study">
          {STREAMS.map((x) => <Pick key={x.id} on={stream === x.id} label={x.label} sub={x.sub} onClick={() => set(pickStream(p, x.id))} />)}
          <Pick wide on={stream === UNSURE} label="Not sure yet" sub="Start with engineering, and the counsellor helps you pick" onClick={() => set(pickStream(p, UNSURE))} />
        </div>
      </div>
    </>
  );
}

/** Home state and category: both decide which seats and closing ranks count for the student. */
export function PlaceStep({ p, set, asked, tap }: StepProps) {
  const [open, setOpen] = useState(!p.homeState);
  return (
    <>
      <h1 className="q-title">Your state and category</h1>
      <WhyGet get="Many seats are kept for your own state and category, so your college list uses both." why={`${why('state', p)} ${why('category', p)}`} />
      <div className="es-block">
        <h2 className="es-label">Which state are you from?</h2>
        {open ? (
          <StatePicker value={p.homeState} onChange={(s) => {
            set({ ...p, homeState: s, alsoHome: (p.alsoHome ?? []).filter((x) => x !== s) });
            setOpen(false);
            // the list folds away, so the category question comes up without scrolling
            requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
          }} />
        ) : (
          <button type="button" className="es-pick on es-chosen" onClick={() => setOpen(true)}>
            <MapPin size={18} aria-hidden /><strong>{p.homeState}</strong><span className="link small">Change</span>
          </button>
        )}
      </div>
      {!open && (
        <div className="es-block">
          <h2 className="es-label">Which category do you belong to?</h2>
          <div className="es-two" role="group" aria-label="Category">
            {CATS.map((c) => <Pick key={c.value} wide={c.value === 'OPEN'} on={!!asked.category && p.category === c.value} label={c.label} sub={c.sub} onClick={() => { set({ ...p, category: c.value }); tap({ category: true }); }} />)}
          </div>
        </div>
      )}
    </>
  );
}

/** Exams, with the main one ticked and the home state's own right beside it. */
export function ExamsStep({ p, set }: StepProps) {
  const main = streamInfo(streamOf(p)).main;
  const own = stateExams(p);
  const later = Object.keys(p.scores).some((e) => examInput(e) && !resultOut(e, p.scores[e]));
  return (
    <>
      <h1 className="q-title">Which exams are you taking?</h1>
      <WhyGet get={`We've ticked ${main.length > 1 ? 'the main ones' : 'the main one'}. Tap any others${own.length ? `, like ${own[0]} for ${p.homeState}` : ''}.${later ? ' No score needed now.' : ''}`} why={why('exams', p)} />
      <ExamPicker key={streamOf(p)} p={p} set={set} first={firstExams(p)} />
    </>
  );
}

/** Scores for exams whose result is out, together on one screen. */
export function ScoresStep({ p, set }: StepProps) {
  const [due] = useState(() => scoresDue(p));
  return (
    <>
      <h1 className="q-title">Do you have a result yet?</h1>
      <WhyGet get="Your rank or score shows your real chances at each college. You can add it later too." why="We compare it with last year's closing ranks at every college to show your real chances." />
      {due.map((exam) => (
        <div key={exam} className="es-score">
          <h2 className="es-label">{exam}</h2>
          <ScoreEditor exam={exam} category={p.category} value={p.scores[exam] ?? {}} hideStatus onChange={(s) => set({ ...p, scores: { ...p.scores, [exam]: s } })} />
        </div>
      ))}
    </>
  );
}
