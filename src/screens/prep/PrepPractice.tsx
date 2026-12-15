import { useEffect, useRef, useState } from 'react';
import { CircleCheck, CircleX, Flag, PartyPopper } from 'lucide-react';
import { Badge, Empty, Field, Progress, Sheet, SourceLink, TopBar, useNav } from '../../components/ui';
import { todayISO } from '../../lib/format';
import { chapterKey, chapterOrder, checkAnswer, dayOf, dueMistakes, marksFor, mistakes, pickDaily, DAILY_SIZE, type DailyCover } from '../../lib/prep/engine';
import { flushReports } from '../../lib/prep/reports';
import { prepSubjects } from '../../lib/prep/bank';
import { levelBadge, levelOf, levelScores, levelSummary } from '../../lib/prep/level';
import { getPrep, markNotYet, recordAttempt, reportQuestion, setDaily } from '../../lib/prep/store';
import type { Bank } from '../../lib/prep/bank';
import type { PrepMode, Question } from '../../lib/prep/types';
import { useBank } from './useBank';
import { dailyOpts, useCoverage } from './useCoverage';

type DailyOpts = { cover?: Map<string, DailyCover>; ahead?: boolean; classLevel?: string };
import './prep.css';

const SESSION = 10;
const letter = (i: number) => String.fromCharCode(65 + i);

/** The questions for this session, and how many of them were already done (Daily 10 picks up where it stopped). */
export function buildSession(bank: Bank, mode: PrepMode, today: string, subject?: string, chapter?: string, cls?: '11' | '12', daily: DailyOpts = {}): { ids: string[]; start: number } {
  const mine = prepSubjects([...new Set(bank.questions.map((q) => q.subject))]);
  const attempts = getPrep().attempts.filter((a) => bank.byId.has(a.q));
  if (mode === 'daily') {
    const saved = getPrep().daily;
    let ids = saved?.date === today ? saved.ids.filter((id) => bank.byId.has(id)) : [];
    if (!ids.length) {
      ids = pickDaily(bank.questions, attempts, today, { subjects: mine, ...daily });
      setDaily(today, ids);
    }
    const done = new Set(attempts.filter((a) => a.mode === 'daily' && dayOf(a.at) === today).map((a) => a.q));
    const start = ids.findIndex((id) => !done.has(id));
    return { ids, start: start < 0 ? ids.length : start };
  }
  if (mode === 'mistakes') {
    const due = dueMistakes(attempts, today).map((m) => m.q);
    const rest = mistakes(attempts).filter((m) => !m.mastered && !due.includes(m.q)).map((m) => m.q);
    return { ids: [...due, ...rest].filter((id) => bank.byId.has(id)).slice(0, SESSION), start: 0 };
  }
  if (subject && chapter) return { ids: chapterOrder(bank.questions, attempts, subject, chapter, cls).slice(0, SESSION).map((q) => q.id), start: 0 };
  return { ids: pickDaily(bank.questions, attempts, today, { subjects: mine, seed: `more${Date.now()}`, size: SESSION, ...daily }), start: 0 };
}

const titleOf = (mode: PrepMode, chapter?: string, cls?: string, twin?: boolean) => (mode === 'daily' ? 'Daily 10' : mode === 'mistakes' ? 'Redo mistakes' : chapter ? `${chapter}${twin && cls ? ` (class ${cls})` : ''}` : 'Practice');

export function PrepPractice({ mode, subject, chapter, cls }: { mode: PrepMode; subject?: string; chapter?: string; cls?: '11' | '12' }) {
  const nav = useNav();
  const { bank } = useBank();
  const cov = useCoverage(bank);
  const [session, setSession] = useState<{ ids: string[]; start: number } | null>(null);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const [score, setScore] = useState<number | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const [results, setResults] = useState<{ q: Question; score: number; marks: number }[]>([]);
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState('');
  const shownAt = useRef(Date.now());
  const today = todayISO();

  useEffect(() => {
    if (bank && cov && !session) {
      const s = buildSession(bank, mode, today, subject, chapter, cls, dailyOpts(cov));
      setSession(s);
      setIdx(s.start);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank, !!cov, session, mode, today, subject, chapter, cls]);
  useEffect(() => { shownAt.current = Date.now(); }, [idx]);

  const twin = !!bank && !!cls && bank.questions.some((x) => x.subject === subject && x.chapter === chapter && x.classLevel && x.classLevel !== cls);
  const title = titleOf(mode, chapter, cls, twin);
  if (!bank || !cov || !session) return (<><TopBar title={title} back /><div className="page"><p className="muted">Loading questions…</p></div></>);
  if (!session.ids.length) return (<><TopBar title={title} back /><div className="page"><Empty>{mode === 'mistakes' ? 'No mistakes to redo. Well done!' : 'No questions here yet.'}</Empty></div></>);

  if (idx >= session.ids.length) {
    const got = results.reduce((n, r) => n + r.score, 0);
    const marks = results.reduce((n, r) => n + r.marks, 0);
    const out = results.reduce((n, r) => n + r.q.marks, 0);
    return (
      <>
        <TopBar title={title} back />
        <div className="page">
          <div className="prep-hero">
            <PartyPopper size={28} />
            <h2>{results.length ? `${Math.round(got * 10) / 10} of ${results.length} right` : mode === 'daily' ? "Today's Daily 10 is done" : 'All done'}</h2>
            {results.length > 0 && <small>{Math.round(marks * 10) / 10} of {out} marks{results.some((r) => r.marks < 0) ? ', after negative marking' : ''}</small>}
            {results.length > 0 && <small>{levelSummary(results.map((r) => r.q))}</small>}
            <small>{mode === 'daily' ? 'Come back tomorrow to keep your streak going.' : 'Questions you got wrong come back in a day or two, until you get them right three times in a row.'}</small>
          </div>
          {results.length > 0 && (
            <div className="card">
              <strong>How you did at each exam's level</strong>
              {levelScores(results).map((x) => (
                <div key={x.level} className="prep-row" style={{ marginTop: 8 }}>
                  <span>{levelBadge(x.level)}</span>
                  <small className="muted">{x.right} of {x.total} right</small>
                </div>
              ))}
            </div>
          )}
          <button className="btn btn-primary btn-block" onClick={() => nav.back()}>Back to Prep</button>
        </div>
      </>
    );
  }

  const q = bank.byId.get(session.ids[idx])!;
  const answered = score !== null;
  const objective = q.type !== 'written';

  const finish = (s: number, given: string[]) => {
    setScore(s);
    setShowSolution(true);
    const secs = Math.min(3600, Math.round((Date.now() - shownAt.current) / 1000));
    recordAttempt({ q: q.id, at: new Date().toISOString(), score: s, given, secs, mode });
    setResults((r) => [...r, { q, score: s, marks: marksFor(q, { score: s, given }) }]);
  };
  const check = () => {
    const given = q.type === 'numeric' ? [typed.trim()] : picked;
    finish(checkAnswer(q, given), given.filter(Boolean));
  };
  const next = () => {
    setIdx((i) => i + 1);
    setPicked([]); setTyped(''); setScore(null); setShowSolution(false);
  };
  const studyingNow = mode !== 'chapter' && cov.cover.get(chapterKey(q))?.state === 'now';
  // "Haven't studied this yet": the chapter leaves practice for a while. In the Daily 10, its other questions are swapped
  // for ones from chapters the student has studied, so it still has ten.
  const notYet = () => {
    const k = chapterKey(q);
    markNotYet(k, today);
    if (mode === 'chapter' && chapter) { nav.toast("Got it. This chapter stays out of your Daily 10 until you've studied it"); nav.back(); return; }
    const done = session.ids.slice(0, idx);
    const rest = session.ids.slice(idx).filter((id) => chapterKey(bank.byId.get(id)!) !== k);
    const cover = new Map(cov.cover);
    const c = cover.get(k);
    if (c) cover.set(k, { ...c, state: 'later' });
    const attempts = getPrep().attempts.filter((a) => bank.byId.has(a.q));
    const mine = prepSubjects([...new Set(bank.questions.map((x) => x.subject))]);
    const need = session.ids.length - done.length - rest.length;
    const extra = pickDaily(bank.questions, attempts, today, { subjects: mine, ...dailyOpts(cov), cover, seed: `swap${Date.now()}`, size: 30 })
      .filter((id) => !session.ids.includes(id)).slice(0, need);
    const ids = [...done, ...rest, ...extra];
    if (mode === 'daily') setDaily(today, ids);
    setSession({ ids, start: session.start });
    setPicked([]); setTyped('');
    nav.toast("Got it. We'll keep this chapter out until you've studied it");
  };
  const toggle = (l: string) => {
    if (answered) return;
    setPicked((p) => (q.type === 'multi' ? (p.includes(l) ? p.filter((x) => x !== l) : [...p, l]) : [l]));
  };
  const optClass = (l: string) => {
    if (!answered) return picked.includes(l) ? 'prep-opt on' : 'prep-opt';
    if (q.answer.includes(l)) return 'prep-opt ok';
    return picked.includes(l) ? 'prep-opt bad' : 'prep-opt';
  };
  const canCheck = q.type === 'numeric' ? typed.trim() !== '' && Number.isFinite(Number(typed.trim())) : picked.length > 0;
  const where = [q.exam !== 'Original' ? q.exam : null, q.year, q.paper].filter(Boolean).join(' ');

  return (
    <>
      <TopBar title={title} back sub={`Question ${idx + 1} of ${session.ids.length}`} />
      <div className="page">
        <Progress value={idx / session.ids.length} />
        <div className="prep-meta">
          {where && <Badge tone="blue">{where}</Badge>}
          <Badge tone="gray">{q.chapter}</Badge>
          <Badge tone="amber">{levelBadge(levelOf(q))}</Badge>
          <Badge tone="purple">{q.marks} mark{q.marks === 1 ? '' : 's'}{q.negative ? `, −${q.negative} if wrong` : ''}</Badge>
          {q.type === 'multi' && <Badge tone="amber">More than one may be right</Badge>}
          {studyingNow && <Badge tone="blue">From what you're studying now</Badge>}
        </div>
        <p className="prep-q">{q.text}</p>
        {q.image && <img className="prep-img" src={q.image} alt="Figure for the question" />}

        {(q.type === 'single' || q.type === 'multi') && (
          <div className="prep-opts">
            {q.options!.map((o, i) => (
              <button key={i} className={optClass(letter(i))} disabled={answered} aria-pressed={picked.includes(letter(i))} onClick={() => toggle(letter(i))}>
                <b>{letter(i)}</b><span>{o}</span>
              </button>
            ))}
          </div>
        )}
        {q.type === 'numeric' && (
          <Field label="Your answer">
            <input inputMode="decimal" value={typed} disabled={answered} onChange={(e) => setTyped(e.target.value)} placeholder="Type a number" />
          </Field>
        )}
        {q.type === 'written' && !showSolution && (
          <p className="muted small">Write your answer on paper first, then compare it with the model answer and mark yourself.</p>
        )}

        {answered && objective && (
          <div className={`prep-result ${score! >= 1 ? 'ok' : 'bad'}`}>
            {score! >= 1 ? <><CircleCheck size={18} /> Right</> : <><CircleX size={18} /> Not quite. The answer is {q.type === 'numeric' ? (q.answer[1] ? `${q.answer[0]} to ${q.answer[1]}` : q.answer[0]) : q.answer.join(', ')}</>}
          </div>
        )}

        {showSolution && (
          <div className="card">
            <strong>{q.type === 'written' ? 'Model answer' : 'Solution'}</strong>
            <p className="prep-sol">{q.solution}</p>
            {q.solutionImage && <img className="prep-img" src={q.solutionImage} alt="Figure for the solution" />}
            <SourceLink url={q.source} />
            <button className="link small" onClick={() => setReporting(true)}><Flag size={14} /> Report a problem with this question</button>
          </div>
        )}

        <div className="prep-bottom">
          {q.type === 'written' && !showSolution && <button className="btn btn-primary btn-block" onClick={() => setShowSolution(true)}>Show model answer</button>}
          {q.type === 'written' && showSolution && !answered && (
            <div className="row-btns">
              <button className="btn btn-soft" onClick={() => finish(0, [])}>Missed it</button>
              <button className="btn btn-soft" onClick={() => finish(0.5, [])}>Partly</button>
              <button className="btn btn-primary" onClick={() => finish(1, [])}>Got it all</button>
            </div>
          )}
          {objective && !answered && <button className="btn btn-primary btn-block" disabled={!canCheck} onClick={check}>Check</button>}
          {!answered && !showSolution && mode !== 'mistakes' && q.classLevel && <button className="link small btn-block" onClick={notYet}>Haven't studied this yet</button>}
          {answered && <button className="btn btn-primary btn-block" onClick={next}>{idx + 1 >= session.ids.length ? 'Finish' : 'Next question'}</button>}
        </div>
      </div>

      <Sheet open={reporting} onClose={() => setReporting(false)} title="Report a problem" footer={
        <button className="btn btn-primary btn-block" disabled={!note.trim()} onClick={() => { reportQuestion(q.id, note, { subject: q.subject, chapter: q.chapter }); void flushReports(); setNote(''); setReporting(false); nav.toast('Thanks, noted'); }}>Send</button>
      }>
        <Field label="What looks wrong?" hint="For example a wrong answer, a typo or a missing figure.">
          <textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Sheet>
    </>
  );
}

export { DAILY_SIZE };
