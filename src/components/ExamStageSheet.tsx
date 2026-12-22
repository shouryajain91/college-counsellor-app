// Where the student is with one exam: planning, registered, written or result out (then the rank or score), or
// not taking it. A sheet over the current page, so the student stays where they were. See lib/progress.ts.
import { useState } from 'react';
import { Sheet, useNav } from './ui';
import { Choice, ScoreEditor } from '../screens/questions';
import { examByName } from '../lib/data';
import { fmtDate, todayISO } from '../lib/format';
import { STAGES, setExamStage, stageOf, type Stage } from '../lib/progress';
import { examInput } from '../lib/scores';
import { setState, useStore } from '../lib/store';
import type { ExamScore } from '../lib/types';

export function ExamStageSheet({ exam, open, onClose }: { exam: string; open: boolean; onClose: () => void }) {
  const nav = useNav();
  const p = useStore((x) => x.profile);
  const [stage, setStage] = useState<Stage | 'not' | null>(null);
  const [score, setScore] = useState<ExamScore>({});
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) { setStage(stageOf(p?.scores[exam])); setScore({ ...(p?.scores[exam] ?? {}), status: 'taken' }); }
  }
  if (!open || !p) return null;
  const e = examByName.get(exam);
  const today = todayISO();
  const dates = [
    e?.apply.length ? `Forms ${e.apply.map(([a, b]) => `${fmtDate(a)} to ${fmtDate(b)}`).join(', then ')}` : null,
    e?.examDate ? `exam ${e.examDate >= today ? 'on' : 'was on'} ${fmtDate(e.examDate)}` : null,
    e?.resultDate ? `result ${e.resultDate >= today ? 'due' : 'out'} ${fmtDate(e.resultDate)}` : null,
  ].filter(Boolean).join(', ');
  const save = () => {
    if (!stage) return;
    const r = setExamStage(exam, stage);
    if (stage === 'result' && examInput(exam)) setState((x) => ({ ...x, profile: { ...x.profile!, scores: { ...x.profile!.scores, [exam]: { ...x.profile!.scores[exam], ...score, status: 'taken' } } } }));
    nav.toast(stage === 'not' ? `Took ${exam} off your exams. Its alerts are off and your matches are updated.`
      : stage === 'registered' ? `Saved: registered for ${exam}. Form reminders for it stop; exam-day and result alerts carry on.`
        : stage === 'appeared' ? `Saved: you wrote ${exam}. We'll ask for your result when it's out.`
          : stage === 'result' ? `Saved your ${exam} result. Your matches are updated.`
            : `Saved: planning to apply for ${exam}.${r === 'on' ? ' Its alerts are on.' : ''}`);
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={`Where are you with ${exam}?`} footer={
      <button className="btn btn-primary btn-block btn-lg pg-sheen" disabled={!stage} onClick={save}>Save</button>
    }>
      {dates && <p className="muted small">{dates}.{e && e.conf !== 'exact' ? (e.conf === 'tentative' ? ' Dates marked tentative are reported but not yet on the official site.' : ' Dates marked expected are estimates from last year.') : ''}</p>}
      <Choice options={[...STAGES.map((s) => ({ value: s.value as Stage | 'not', label: s.label })), { value: 'not', label: "I'm not taking it" }]} value={stage ?? undefined} onChange={setStage} />
      {stage === 'result' && examInput(exam) && <ScoreEditor exam={exam} category={p.category} value={score} hideStatus onChange={(s) => setScore({ ...s, status: 'taken' })} />}
      {stage === 'not' && <p className="muted small">It comes off your exams and its alerts stop. Colleges that take only {exam} drop out of your matches. You can add it back in My colleges and exams.</p>}
    </Sheet>
  );
}
