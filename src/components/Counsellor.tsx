// The counsellor's voice in the app: one question at a time, in broad answers, only while it would change this student's
// list (lib/know.ts decides which), and always answered on the page where it is asked (Shourya, 30 Dec 2026).
import { useEffect, useMemo, useState } from 'react';
import { Check, GraduationCap, Plus } from 'lucide-react';
import { answerQuestion, quietToday, skip } from '../lib/answer';
import { fmtDate, sureTag, todayISO } from '../lib/format';
import { examPath, nextQuestion, remember, understand, type Choice, type Question } from '../lib/know';
import { collegesWord, dressed, liveLine, outcomeLine } from '../lib/options';
import { examTimeline } from '../lib/notify';
import { setExamStage } from '../lib/progress';
import { useSignals } from '../lib/signals';
import { firstName } from '../lib/start';
import { useStore } from '../lib/store';
import type { College, Profile } from '../lib/types';
import { useAffinity } from '../lib/useAffinity';
import { shortName } from '../lib/names';
import { byMarks, examIdeas, stateOfExam } from '../lib/worth';
import { PrefPicker } from './Prefs';
import { useNav } from './ui';

/** What we understand about the student, worked out again when something it rests on changes. */
export function useKnown() {
  const s = useStore((x) => x), sig = useSignals(), lean = useAffinity();
  const u = useMemo(() => understand(s, lean.leanings, new Date(), sig), [s, sig, lean]);
  return { s, sig, lean, u };
}
/** Keeps the saved preferences and how sure we are of them in step with what the student does. */
export function KeepKnown() {
  const s = useStore((x) => x), off = useSignals().off;
  useEffect(() => { if (s.profile) remember(); }, [s.profile, s.shortlist, s.follows, s.chat, s.chatServer, s.chatLinked, off]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// The first answer can move the student from the list without chances to the one with them, which draws the page anew.
// The thanks they were about to read goes along.
const kept = { text: '', at: 0 };

export const Face = () => <span className="cn-face" aria-hidden><GraduationCap size={20} /></span>;
/** The options, each with how many colleges fall in it and the counsellor's own suggestion marked. With multi, several can be
 *  picked: a line under them says what the picks leave, and Done saves them. */
export function Choices({ list, multi, live, now, onPick }: { list: Choice[]; multi?: boolean; /** The one that holds today, where a pick can be changed in place. */ now?: string; live?: (a: string[]) => string; onPick: (a: string[]) => void }) {
  const [on, setOn] = useState<string[]>([]), counted = list.some((x) => x.n != null || x.sub || x.best);
  const tap = (a: string) => (!multi || a === 'unsure' ? onPick([a]) : setOn(on.includes(a) ? on.filter((x) => x !== a) : [...on, a]));
  return (
    <div className="cn-pick">
      <div className={`cn-choices${counted ? ' counted' : ''}`}>{list.map((x) => {
        const mine = on.includes(x.a) || x.a === now;
        return (
          <button key={x.a} className={`chip pref-chip${x.a === 'unsure' ? ' cn-unsure' : ''}${mine ? ' on' : ''}${x.best ? ' cn-best' : ''}`} {...((multi || now) && x.a !== 'unsure' ? { 'aria-pressed': mine } : {})} onClick={() => tap(x.a)}>
            {x.best && <em>{x.tag ?? 'My suggestion'}</em>}
            <span>{mine && <Check size={14} strokeWidth={3} />}{x.label}</span>
            {x.sub ? <small>{x.sub}</small> : x.n != null && <small>{collegesWord(x.n)}</small>}
          </button>
        );
      })}</div>
      {multi && on.length > 0 && <div className="cn-live" role="status">{live && <p>{live(on)}</p>}<button className="btn btn-primary btn-sm" onClick={() => onPick(on)}>{on.length > 1 ? `Use these ${on.length}` : 'Use this'}</button></div>}
    </div>
  );
}

/** The one thing worth asking now, on Colleges and Home. After an answer it says what changed and offers to go on. */
export function CounsellorCard() {
  const nav = useNav();
  const { s, sig, lean, u } = useKnown();
  const p = s.profile!;
  const [done, setDone] = useState<string | null>(() => (Date.now() - kept.at < 1500 ? kept.text : null)), [open, setOpen] = useState<Question | null>(null);
  const due = useMemo(() => nextQuestion(s, u, lean.matches, todayISO(), sig), [s, u, lean, sig]);
  const next = useMemo(() => (done ? nextQuestion(s, u, lean.matches, todayISO(), sig, true) : null), [done, s, u, lean, sig]);
  const plain = open ?? due, q = useMemo(() => (plain ? dressed(plain, s.profile!) : null), [plain, s.profile]);
  // A student picking what matters taps several times, so that question stays until they press Done.
  useEffect(() => { if (due?.topic === 'matters' && !done) setOpen(due); }, [due, done]);
  if (sig.off) return null;
  if (done) {
    return (
      <div className="cn-card cn-done" role="status">
        <Face />
        <div className="cn-body"><p>{done}</p>
          <span className="cn-end">{next && <button className="btn btn-primary btn-sm" onClick={() => { setOpen(next); setDone(null); }}>Ask me another</button>}<button className="link small" onClick={() => { setDone(null); setOpen(null); quietToday(); }}>{next ? 'Enough for today' : 'Okay'}</button></span>
        </div>
      </div>
    );
  }
  if (!q) return null;
  const name = firstName(p), any = !!p.likes?.length;
  const pick = (picked: string[]) => {
    const text = answerQuestion(q, picked), a = picked[0];
    Object.assign(kept, { text, at: Date.now() });
    setOpen(null); setDone(text);
    if (q.topic === 'school' && a === 'no') { nav.toast('Tell me where you studied, and I will find the states that count you'); nav.push({ name: 'domicile' }); }
  };
  return (
    <div className="cn-card" role="group" aria-label={q.ask}>
      <Face />
      <div className="cn-body">
        <small className="cn-who">Your counsellor</small>
        <p className="cn-lead">{q.topic === 'matters' && name ? `Hi ${name}. ` : ''}{q.lead}</p>
        <strong>{q.ask}</strong>
        {q.topic === 'matters'
          ? <><PrefPicker p={p} best={q.choices.filter((x) => x.best).map((x) => x.a)} /><span className="cn-end">{any && <button className="btn btn-primary btn-sm" onClick={() => { quietToday(); remember(); setOpen(null); setDone(outcomeLine(s)); }}>Done</button>}{!any && <button className="link small" onClick={() => { skip('matters'); setOpen(null); }}>Not now</button>}</span></>
          : <><Choices list={q.choices} multi={q.multi} live={(a) => liveLine(s, q, a)} onPick={pick} /><span className="cn-end"><button className="link small" onClick={() => { skip(q.topic); setOpen(null); }}>Not now</button></span></>}
      </div>
    </div>
  );
}

const addExam = (exam: string) => (setExamStage(exam, 'planning') === 'limit' ? `Added ${exam}. Your free alerts are used up, so alerts for it are off.` : `Added ${exam}. You will get its alerts.`);

/** Under a row of recommended colleges: the exams that get the student there, theirs ticked, the missing ones one tap away. */
export function ExamPath({ p, list }: { p: Profile; list: College[] }) {
  const nav = useNav(), path = useMemo(() => examPath(p, list), [p, list]);
  if (!path.have.length && !path.add.length) return null;
  return (
    <div className="cn-path">
      <small>Exams that get you to these {list.length}</small>
      <div className="cn-exams">
        {path.have.slice(0, 3).map((x) => <button key={x.exam} className="cn-exam on" onClick={() => nav.push({ name: 'exam', exam: x.exam })}><Check size={13} strokeWidth={3} /> {x.exam}<em>{x.n} of {list.length}</em></button>)}
        {path.add.map((x) => <button key={x.exam} className="cn-exam" aria-label={`Add ${x.exam}`} onClick={() => nav.toast(addExam(x.exam))}><Plus size={13} strokeWidth={3} /> <b>Add {x.exam}</b><em>for {x.names[0]}{x.n > 1 ? ` and ${x.n - 1} more` : ''}</em></button>)}
      </div>
      {path.after && <small className="cn-after">{path.after.n} of these also need JEE Advanced, after JEE Main.</small>}
    </div>
  );
}

/** On the Exams tab: exams that make sense for this student but aren't on their list, each with the college that shows why. */
export function ExamIdeas() {
  const p = useStore((x) => x.profile)!, nav = useNav(), off = useSignals().off;
  const list = useMemo(() => (off ? [] : examIdeas(p)), [p, off]);
  if (!list.length) return null;
  return (
    <div className="cn-card" role="group" aria-label="Exams I would add for you">
      <Face />
      <div className="cn-body">
        <small className="cn-who">Your counsellor</small>
        <strong>Exams I would add for you</strong>
        {list.map(({ exam, c, n }) => {
          const next = examTimeline(exam).find((i) => i.kind === 'apply_close' && i.date >= todayISO()), state = stateOfExam(exam);
          return (
            <div className="cn-idea" key={exam}>
              <button className="cn-idea-text" onClick={() => nav.push({ name: 'exam', exam })}><b>{exam}</b>
                <small>{byMarks(exam) ? 'Goes by class 12 marks, with no test. ' : ''}{c ? `Opens ${shortName(c)}${state ? `, and is ${state}'s own` : ''}.` : `${state}'s own exam. ${n.toLocaleString('en-IN')} colleges take it.`}{next ? ` Forms close ${fmtDate(next.date)}${sureTag(next.conf, ', ')}.` : ''}</small></button>
              <span><button className="btn btn-primary btn-sm" aria-label={`Add ${exam}`} onClick={() => nav.toast(addExam(exam))}>Add</button>
                <button className="link small" aria-label={`Not taking ${exam}`} onClick={() => { setExamStage(exam, 'not'); nav.toast(`Okay. I won't bring up ${exam} again.`); }}>No</button></span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
