// The questions a card asked for, one at a time in a sheet over the same page (lib/askHere.ts). Every answer is saved as it is
// given, and closing the sheet leaves the student exactly where they were.
import { useState, useSyncExternalStore } from 'react';
import { askDone, askNow, onAsk, type AskHereRequest } from '../lib/askHere';
import { QUICK } from '../lib/check';
import { getState, setState, useStore } from '../lib/store';
import type { Profile } from '../lib/types';
import { CORE_QUESTIONS, PHONE_QUESTION, scoreQuestion, TAIL_QUESTIONS, type Question } from '../screens/questions';
import { askById, AskInput, KeptLine, QuickSet } from '../screens/scholarAsk';
import { EditSheet } from './EditSheet';
import { Sheet } from './ui';

type Step = { set: string[] } | { id: string };
const formOf = (id: string): Question | undefined => (id.startsWith('score:') ? scoreQuestion(id.slice(6)) : askById.has(id) ? undefined : [...CORE_QUESTIONS, ...TAIL_QUESTIONS, PHONE_QUESTION].find((q) => q.id === id));
/** Those that are "no" for most students go on one card, as on Scholarships. */
export function stepsOf(ids: string[]): Step[] {
  const quick = ids.filter((x) => QUICK.includes(x)), known = ids.filter((x) => askById.has(x) || formOf(x));
  return quick.length < 2 ? known.map((id) => ({ id })) : [...known.filter((x) => !quick.includes(x)).map((id) => ({ id })), { set: quick }];
}

export function AskHere() {
  const r = useSyncExternalStore(onAsk, askNow, askNow);
  return r ? <Asking key={r.ids.join()} r={r} /> : null;
}
function Asking({ r }: { r: AskHereRequest }) {
  const p = useStore((x) => x.profile), [steps] = useState(() => stepsOf(r.ids)), [at, setAt] = useState(0), [said, setSaid] = useState(false), [end, setEnd] = useState<string | null>(null);
  const step = steps[at], n = steps.length;
  const next = (answered: boolean) => {
    if (at + 1 < n) { setAt(at + 1); return; }
    if (!answered) { askDone(); return; }
    const words = r.result?.(getState().profile!);
    if (words) { setEnd(words); return; }
    askDone(); r.then?.();
  };
  const save = (x: Profile) => { setState((s) => ({ ...s, profile: x })); setSaid(true); next(true); };
  if (!p || (!step && end == null)) return null;
  if (end != null) return (
    <Sheet open onClose={() => { askDone(); r.then?.(); }} title="Here is what I found">
      <div className="ah"><p className="ah-end" role="status">{end}</p><button type="button" className="btn btn-primary btn-block pg-sheen" onClick={() => { askDone(); r.then?.(); }}>Done</button></div>
    </Sheet>
  );
  const form = 'id' in step ? formOf(step.id) : undefined;
  // A question with its own form keeps its own Save, the same one My profile opens.
  if (form) return <EditSheet key={form.id} q={form} stay onClose={askDone} onSaved={() => { setSaid(true); next(true); }} />;
  const a = 'id' in step ? askById.get(step.id)! : null;
  return (
    <Sheet open onClose={askDone} title={a ? a.title(p) : 'A few quick ones. Change any that fit you.'}>
      <div className="ah" key={at}>
        <p className="q-hint">{n > 1 && <span className="ah-n">{at + 1} of {n}</span>}{a ? a.why : 'Each of these has scholarships of its own. They are set to No until you change them.'}</p>
        {a ? <AskInput key={a.id} a={a} p={p} onDone={save} /> : <QuickSet ids={(step as { set: string[] }).set} p={p} onDone={save} />}
        <div className="ah-foot"><KeptLine />{n > 1 && <button type="button" className="link small" onClick={() => next(said)}>Skip this one</button>}</div>
      </div>
    </Sheet>
  );
}
