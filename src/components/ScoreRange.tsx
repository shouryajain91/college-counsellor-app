// The range a student expects before the result, as options to tap (Shourya, 31 Dec 2026): one marked as my suggestion, or as
// what they said before once the paper is over. Used wherever a score is entered; the counsellor asks the same question.
import { useMemo } from 'react';
import { askRange } from '../lib/know';
import { dressed } from '../lib/options';
import { rangeFor, withRange } from '../lib/scores';
import { useStore } from '../lib/store';
import type { ExamScore } from '../lib/types';
import { Choices } from './Counsellor';

export function ScoreRange({ exam, value, onChange }: { exam: string; value: ExamScore; onChange: (s: ExamScore) => void }) {
  const p = useStore((x) => x.profile);
  // Asked as if this exam were on their list, so the counts are right also before it is saved.
  const q = useMemo(() => (p ? dressed(askRange(exam, p), exam in p.scores ? p : { ...p, scores: { ...p.scores, [exam]: { status: 'upcoming' } } }) : null), [p, exam]);
  if (!q) return null;
  return (
    <div className="sr" role="group" aria-label={q.ask}>
      <strong>{q.ask}</strong>
      <p>{q.lead}</p>
      <Choices list={q.choices.filter((x) => x.a !== 'unsure')} now={rangeFor(exam, value)?.a ?? ''} onPick={([a]) => onChange(withRange(exam, value, a))} />
    </div>
  );
}
