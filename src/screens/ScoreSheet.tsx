import { useState } from 'react';
import { Chip, Sheet, useNav } from '../components/ui';
import { askHere } from '../lib/askHere';
import { examInput, hasNumber, resultOut } from '../lib/scores';
import { getState, setState, useStore } from '../lib/store';
import type { Profile } from '../lib/types';
import { ScoreEditor } from './questions';

/** The exams a score sheet asks about: the ones given, else every picked exam that takes a rank or score. */
export function sheetExams(p: Profile, only?: string[]) {
  const list = only?.length ? only : Object.keys(p.scores);
  return [...new Set(list)].filter((e) => examInput(e));
}

/**
 * Adds or changes ranks and scores in a sheet over the current screen, so the student never leaves the list
 * they were looking at. `only` limits it to some exams (say, the ones a college admits through).
 */
export function ScoreSheet({ open, onClose, only, title, save = 'Save', onSaved }: { open: boolean; onClose: () => void; only?: string[]; title?: string; /** What the button does on this screen. */ save?: string; onSaved?: () => void }) {
  const nav = useNav();
  const profile = useStore((x) => x.profile);
  const [draft, setDraft] = useState<Profile | null>(null);
  const [wasOpen, setWasOpen] = useState(false), [more, setMore] = useState(false);
  if (open !== wasOpen) { setWasOpen(open); setMore(false); setDraft(open ? profile : null); }
  if (!open || !profile || !draft) return null;
  const exams = sheetExams(draft, only);
  // Changed over this sheet, so nothing typed here is lost (Shourya, 1 Jan 2027: ask in place, not on My profile).
  const change = (id: string) => askHere({ ids: [id], then: () => setDraft((d) => { const p = getState().profile!; return { ...p, scores: Object.fromEntries(Object.entries(p.scores).map(([e, v]) => [e, d?.scores[e] ?? v])) }; }) });
  const empty = exams.filter((e) => !hasNumber(draft.scores[e]));

  return (
    <Sheet open onClose={onClose} title={title ?? (exams.length === 1 ? `Your ${exams[0]} score` : 'Your scores')} footer={<>
      {exams.length > 0 && (
        <button className="btn btn-primary btn-block btn-lg" onClick={() => {
          setState((x) => ({ ...x, profile: draft }));
          onClose();
          if (onSaved) onSaved(); else nav.toast('Updated your college matches');
        }}>{save}</button>
      )}
      {more ? <div className="chips ss-more" role="group" aria-label="What to change">{([['exams', 'Exams'], ['category', 'Category'], ['state', 'Home state']] as const).map(([id, label]) => <Chip key={id} label={label} onClick={() => change(id)} />)}</div>
        : <button className="btn btn-ghost btn-block" onClick={() => (exams.length ? setMore(true) : change('exams'))}>{exams.length ? 'Change exams, category or home state' : 'Pick my exams'}</button>}
    </>}>
      {exams.length === 0 ? (
        <p className="muted">Pick the exams you're taking first, then add a rank or score for each.</p>
      ) : (
        <p className="muted small">{empty.length ? (exams.some((e) => resultOut(e, draft.scores[e])) ? 'Once a result is out, add the exact rank or score. Until then a range is enough.' : 'A range is enough until the result is out. I will ask for the exact number then.') : 'Change any score and save. Your matches update straight away.'}</p>
      )}
      {exams.map((exam) => (
        <div key={exam} className="sheet-exam">
          <h3 className="group-label">{exam}</h3>
          <ScoreEditor exam={exam} category={draft.category} value={draft.scores[exam] ?? {}} onChange={(s) => setDraft({ ...draft, scores: { ...draft.scores, [exam]: s } })} />
        </div>
      ))}
    </Sheet>
  );
}
