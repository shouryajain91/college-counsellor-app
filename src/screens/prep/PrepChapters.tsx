import { useMemo, useState } from 'react';
import { Badge, Card, Section, TopBar, useNav } from '../../components/ui';
import { todayISO } from '../../lib/format';
import { adminOn } from '../../lib/staff';
import { askHere } from '../../lib/askHere';
import { useStore } from '../../lib/store';
import { chapterKey, chapterList } from '../../lib/prep/engine';
import { coverage, coverageLine, type Pacing } from '../../lib/prep/coverage';
import { BOARD_LABEL, COACHING_LABEL, MONTH_NAME, type Board, type Coaching } from '../../lib/prep/pacing';
import { prepSubjects } from '../../lib/prep/bank';
import { setPacing, usePrep } from '../../lib/prep/store';
import { useBank } from './useBank';
import { useCoverage } from './useCoverage';
import './prep.css';

const BOARDS: Board[] = ['cbse', 'icse', 'state'];
const COACHINGS: Coaching[] = ['none', 'jee', 'neet', 'other'];
const PACE: { v: -1 | 0 | 1; label: string }[] = [{ v: -1, label: 'A month ahead' }, { v: 0, label: 'Usual pace' }, { v: 1, label: 'A month behind' }];
export const STATE_LABEL = { done: 'Done', now: 'This month', next: 'Next month', later: 'Not yet' } as const;
export const STATE_TONE = { done: 'green', now: 'blue', next: 'amber', later: 'gray' } as const;

/** Where the student is in class: board, coaching, pace, and the chapters they have finished. Prep then practises only
 *  chapters they have studied. Opened from Prep home or a subject; Save goes back there. */
export function PrepChapters() {
  const nav = useNav();
  const { bank } = useBank();
  const now = useCoverage(bank);
  const classLevel = useStore((x) => x.profile?.classLevel);
  const saved = usePrep((s) => s.pacing) ?? {};
  const today = todayISO();
  const [board, setBoard] = useState<Board | undefined>(saved.board);
  const [coaching, setCoaching] = useState<Coaching | undefined>(saved.coaching);
  const [shift, setShift] = useState<-1 | 0 | 1>(saved.shift ?? 0);
  const [ahead, setAhead] = useState(!!saved.ahead);
  // Ticks the student changed on this screen; the rest follow the guess.
  const [ticks, setTicks] = useState<Record<string, boolean>>({});

  const draft: Pacing = { ...saved, board: board ?? now?.input.boardGuess, coaching: coaching ?? 'none', shift };
  // The guess without the student's own word, so the ticks show what the calendars and answers say for the new answers.
  const { guess, preview } = useMemo(() => {
    if (!bank || !now) return { guess: null, preview: null };
    const refs = [...now.cover.values()];
    const base = { board: draft.board, coaching: draft.coaching, shift };
    return { guess: coverage(refs, { ...now.input, pacing: base }), preview: coverage(refs, { ...now.input, pacing: { ...saved, ...base } }) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank, now, draft.board, draft.coaching, shift]);
  if (!bank || !now || !guess || !preview) return (<><TopBar title="Where you are in class" back /><div className="page"><p className="muted">Loading…</p></div></>);

  const own = classLevel === '11' || classLevel === '12' ? classLevel : null;
  const all = chapterList(bank.questions, bank.chapters, own ?? undefined);
  const mine = prepSubjects(all.map((s) => s.subject));
  const lists = all
    .filter((s) => mine.includes(s.subject))
    .map((s) => ({ subject: s.subject, chapters: s.chapters.filter((c) => c.classLevel === own) }))
    .filter((s) => s.chapters.length);
  const current = now.cover;
  const isTicked = (k: string) => ticks[k] ?? (preview.get(k)?.state === 'done');

  const save = () => {
    const finished = { ...(saved.finished ?? {}) };
    const notYet = { ...(saved.notYet ?? {}) };
    for (const s of lists) for (const c of s.chapters) {
      const k = chapterKey(c);
      const g = guess.get(k)?.state === 'done';
      const t = isTicked(k);
      delete finished[k]; delete notYet[k];
      if (t && !g) finished[k] = saved.finished?.[k] ?? today;
      if (!t && g) notYet[k] = saved.notYet?.[k] ?? today;
    }
    setPacing(() => ({ ...saved, board: board ?? draft.board, coaching: coaching ?? 'none', shift, ahead, finished, notYet }), today);
    nav.toast('Your practice now follows the chapters you have studied');
    nav.back();
  };

  const tests = adminOn();
  return (
    <>
      <TopBar title="Where you are in class" back sub="So practice only uses chapters you have studied" />
      <div className="page">
        <Section title="Your board">
          <div className="chips">{BOARDS.map((b) => <button key={b} className={`chip${(board ?? now.input.boardGuess) === b ? ' chip-on' : ''}`} onClick={() => setBoard(b)}>{BOARD_LABEL[b]}</button>)}</div>
          {!saved.board && !board && <p className="muted small">We guessed {BOARD_LABEL[now.input.boardGuess]} from your home state. Tap yours.</p>}
        </Section>
        <Section title="Coaching">
          <div className="chips">{COACHINGS.map((c) => <button key={c} className={`chip${coaching === c ? ' chip-on' : ''}`} onClick={() => setCoaching(c)}>{COACHING_LABEL[c]}</button>)}</div>
        </Section>
        {own && (
          <Section title="Your school's pace">
            <div className="chips">{PACE.map((p) => <button key={p.v} className={`chip${shift === p.v ? ' chip-on' : ''}`} onClick={() => setShift(p.v)}>{p.label}</button>)}</div>
          </Section>
        )}

        {own ? (
          <Section title={`Class ${own} chapters you have finished`}>
            <p className="muted small">Ticked from what most students with your board{draft.coaching === 'jee' || draft.coaching === 'neet' ? ' and coaching' : ''} have done by {MONTH_NAME[Number(today.slice(5, 7)) - 1]}. Change any that are wrong.</p>
            {lists.map((s) => (
              <Card key={s.subject}>
                <strong>{s.subject}</strong>
                {s.chapters.map((c) => {
                  const k = chapterKey(c);
                  const g = guess.get(k);
                  return (
                    <label key={k} className="toggle" style={{ padding: '6px 0' }}>
                      <span className="small">{c.chapter}{g && g.state !== 'done' && g.month ? <><br /><small className="muted">{g.state === 'now' ? 'Usually this month' : `Usually by ${MONTH_NAME[g.month - 1]}`}</small></> : null}</span>
                      <input type="checkbox" checked={isTicked(k)} onChange={(e) => setTicks((t) => ({ ...t, [k]: e.target.checked }))} />
                    </label>
                  );
                })}
              </Card>
            ))}
          </Section>
        ) : (
          <p className="muted small">{classLevel === 'other' ? "You've finished class 12, so every chapter is in your practice." : <button type="button" className="link small" onClick={() => askHere({ ids: ['class'] })}>Set your class to tick chapters</button>}</p>
        )}

        <label className="toggle">
          <span><strong>Practise ahead</strong><br /><small className="muted">Let the Daily 10 include chapters you haven't reached yet</small></span>
          <input type="checkbox" checked={ahead} onChange={(e) => setAhead(e.target.checked)} />
        </label>

        <button className="btn btn-primary btn-block" onClick={save}>Save</button>

        {tests && (
          <Section title="For testers: how each chapter was guessed">
            <p className="muted small">{coverageLine(current, now.input, bank.chapters)}</p>
            {[...current.values()].filter((c) => c.classLevel).map((c) => (
              <div key={chapterKey(c)} className="prep-row" style={{ padding: '4px 0' }}>
                <span className="small" style={{ flex: 1.4 }}>{c.subject} {c.classLevel}: {c.chapter}<br /><small className="muted">{c.reason} ({c.source}, {c.confidence})</small></span>
                <Badge tone={STATE_TONE[c.state]}>{STATE_LABEL[c.state]}</Badge>
              </div>
            ))}
          </Section>
        )}
      </div>
    </>
  );
}
