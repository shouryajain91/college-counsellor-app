// A tag for colleges that keep seats for their own state's students. Tapping it shows who counts as a student
// of that state (the domicile rule), and whether the student has said they do.
import { useState } from 'react';
import { Info, MapPinned } from 'lucide-react';
import { domicileRule } from '../lib/domicile';
import { stateSeatsOf } from '../lib/stateSeats';
import { useStore } from '../lib/store';
import { DomicileRuleBox } from './DomicileRule';
import { Sheet } from './ui';

export function StateSeatsTag({ collegeId, withCourses = false }: { collegeId: number; withCourses?: boolean }) {
  const [open, setOpen] = useState(false);
  const p = useStore((s) => s.profile);
  const seats = stateSeatsOf(collegeId, withCourses);
  if (!seats || !p) return null;
  const { state, routes } = seats;
  const mine = [p.homeState, ...(p.alsoHome ?? [])].includes(state);
  const nit = routes.some((r) => /^JoSAA \(NIT/.test(r));
  const via = routes.filter((r) => !/^JoSAA/.test(r));
  const hasRule = !!domicileRule(state, p);
  // Inside a card that opens the college page, a tap here only opens the rule.
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <span className="state-seats" onClick={stop} onKeyDown={stop}>
      <button className={`state-tag${mine ? ' mine' : ''}`} onClick={() => setOpen(true)} aria-label={`${state} quota seats. See who counts as a ${state} student`}>
        <MapPinned size={12} /> {state} quota <Info size={12} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Seats for ${state} students`}>
        <p>Some seats here are kept for students who count as {state} students{via.length ? `, through ${via.join(' and ')}` : ''}{nit ? `${via.length ? ', and' : ','} as the Home State quota at this NIT` : ''}.</p>
        {nit && <p className="small">At NITs, your home state is the state where you passed class 12, not where you live.</p>}
        <p className={`state-you${mine ? ' mine' : ''}`}>{mine
          ? `You told us you count as a ${state} student, so these seats are open to you.`
          : `You haven't said you count as a ${state} student, so your chances here use the seats open to students from other states.`}</p>
        {hasRule ? <DomicileRuleBox state={state} p={p} /> : <p className="muted small">We don't have {state}'s rule on who counts as a home student yet.</p>}
      </Sheet>
    </span>
  );
}
