// The one question that settles the most scholarships right now, answered in place on the Scholarships screen. It never
// blocks the list below it, and skipping or closing it is always one tap (Shourya, 27 Dec: "more user friendly").
import { useState } from 'react';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import type { Next } from '../lib/check';
import { askById, AskInput, KeptLine } from '../screens/scholarAsk';
import type { Profile } from '../lib/types';

/** One question with its answers. Used in the card and, for a detail tapped elsewhere, in a sheet. */
export function QuickAsk({ next, p, left, onDone, onSkip, onScore, onHide }: {
  next: Next; p: Profile;
  /** Questions still useful, this one included. */
  left: number;
  onDone: (p: Profile) => void; onSkip: () => void; onHide: () => void;
  /** Opens the score question of an exam. */
  onScore: (exam: string) => void;
}) {
  const [why, setWhy] = useState(false);
  const exam = next.id.startsWith('score:') ? next.id.slice(6) : null;
  const a = askById.get(next.id);
  if (!a && !exam) return null;
  return (
    <section className="sc-ask" aria-label="Quick question">
      <div className="sc-ask-head">
        <span className="sc-ask-n"><Sparkles size={13} /> Settles {next.n} scholarship{next.n === 1 ? '' : 's'}</span>
        <button type="button" className="icon-btn" aria-label="Hide the questions for now" onClick={onHide}><X size={18} /></button>
      </div>
      <h2>{exam ? `What do you expect in ${exam}?` : a!.title(p)}</h2>
      {exam ? <button type="button" className="btn btn-primary btn-block pg-sheen" onClick={() => onScore(exam)}>Add my {exam} score <ArrowRight size={16} /></button>
        : <AskInput key={a!.id} a={a!} p={p} onDone={onDone} />}
      {why && <p className="sc-why">{exam ? 'Some scholarships go by your rank or percentile. A realistic guess is fine until the result is out.' : a!.why}</p>}
      <div className="sc-ask-foot">
        <KeptLine kept={exam ? 'profile' : a!.kept} />
        <span>
          {!why && <button type="button" className="link small" onClick={() => setWhy(true)}>Why?</button>}
          <button type="button" className="link small" onClick={onSkip}>Skip{left > 1 ? ` (${left - 1} more)` : ''}</button>
        </span>
      </div>
    </section>
  );
}
