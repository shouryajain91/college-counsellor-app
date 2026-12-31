import { joinYear, seasonChoices, seasonFor, seasonWords, withClass } from '../lib/season';
import { useRef, useState, type RefObject } from 'react';
import { Check, Search } from 'lucide-react';
import { Chip } from '../components/ui';
import { ALL_STATES, examByName } from '../lib/data';
import { examTileLine } from '../lib/examInfo';
import { examDateConf, fmtDate, sureTag, todayISO } from '../lib/format';
import { badStart, phoneDigits, typePhone, validPhone } from '../lib/phone';
import { defaultStatus, examInput, hasNumber, rangesOf, rankFromPercentile, resultOut, sliderSpec } from '../lib/scores';
import { ScoreRange } from '../components/ScoreRange';
import { goalOptions, STREAMS, streamInfo, streamOf, withStream, type Stream } from '../lib/streams';
import { STAGES } from '../lib/progress';
import type { Category, ExamScore, ExamStage, Profile } from '../lib/types';

export const emptyProfile = (): Profile => ({
  name: '', classLevel: '12', homeState: '', category: 'OPEN', gender: 'other', scores: {}, branches: [],
});

export interface Question {
  id: string;
  title: (p: Profile) => string;
  why: (p: Profile) => string;
  /** What the student gets for answering: shown beside the reason on every question. */
  get?: (p: Profile) => string;
  optional?: boolean;
  valid: (p: Profile) => boolean;
  render: (p: Profile, set: (p: Profile) => void) => React.ReactNode;
  /** What the sheet opens with when the student hasn't answered: the usual answer already picked, saved only by their Save. */
  start?: (p: Profile) => Profile;
  /** The button's words in the sheet when "Save" doesn't say enough, and what saving adds to the answer. */
  save?: string;
  onSave?: (p: Profile) => Profile;
  /** One line for the profile summary. */
  summary: (p: Profile) => string;
}

export const UNSURE = 'unsure';
const first = (p: Profile) => p.name.trim().split(' ')[0];
const n = (x: number) => x.toLocaleString('en-IN');

export function Choice<T extends string | number>({ options, value, onChange }: { options: { value: T; label: string; sub?: string }[]; value: T | undefined; onChange: (v: T) => void }) {
  return (
    <div className="choices">
      {options.map((o) => (
        <button key={String(o.value)} className={`choice ${value === o.value ? 'on' : ''}`} onClick={() => onChange(o.value)} aria-pressed={value === o.value}>
          <span className="choice-dot" />
          <span className="choice-text"><strong>{o.label}</strong>{o.sub && <small>{o.sub}</small>}</span>
        </button>
      ))}
    </div>
  );
}

export function StatePicker({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  const [q, setQ] = useState('');
  const list = ALL_STATES.filter((s) => s.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="state-picker">
      <div className="search-box"><Search size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your state" /></div>
      <div className="state-list">
        {list.map((s) => <button key={s} className={`state ${value === s ? 'on' : ''}`} onClick={() => onChange(s)}>{s}</button>)}
      </div>
    </div>
  );
}

/** The grey line on an exam tile while picking exams: what the exam opens (colleges), never a date. Most dates aren't
 *  announced yet, and a bare date there read as final (tester, 21 Dec). The Exams tab has every date with how sure it is. */
export function examSub(exam: string, stream: Stream, main: boolean): string | undefined {
  if (main) return 'Main exam, added for you';
  return examTileLine(exam, stream);
}

/**
 * The exam step as tidy two-column tiles under small headings (tester, 21 Dec: "UI can be better", pointing at a clean
 * teaching app): a highlighted card with what is picked, then each tile with the exam's name and one grey line.
 */
export function ExamPicker({ p, set, first }: { p: Profile; set: (p: Profile) => void; first?: string[] }) {
  // Onboarding starts with a few exams (`first`), with the rest one tap away; the profile shows them all.
  const [all, setAll] = useState(!first);
  const info = streamInfo(streamOf(p));
  const picked = Object.keys(p.scores);
  const total = new Set(info.groups.flatMap(([, list]) => list)).size;
  const [start] = useState(first);
  const groups: [string, string[]][] = all || !start ? info.groups : [['', start]];
  const toggle = (exam: string) => {
    const scores = { ...p.scores };
    if (exam in scores) delete scores[exam]; else scores[exam] = { status: defaultStatus(exam) };
    set({ ...p, scores });
  };
  return (
    <div className="exam-pick">
      <div className="ep-summary" aria-live="polite">
        <small>{picked.length ? `${picked.length} picked` : 'None picked yet'}</small>
        <strong>{picked.length ? picked.join(', ') : 'Tap the exams you are taking'}</strong>
      </div>
      {groups.map(([g, list]) => (
        <div key={g} className="ep-group">
          {g && <h3 className="group-label">{g}</h3>}
          <div className="ep-grid">
            {list.map((exam) => {
              const on = exam in p.scores;
              const main = info.main.includes(exam);
              const sub = examSub(exam, info.id, main);
              return (
                <button key={exam} className={`ep-tile${on ? ' on' : ''}${main ? ' main' : ''}`} aria-pressed={on} onClick={() => toggle(exam)}>
                  <span className="ep-tick">{on && <Check size={13} strokeWidth={3} />}</span>
                  <strong>{exam}</strong>
                  {sub && <small>{sub}</small>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {!all && start && total > start.length && <button type="button" className="btn btn-soft btn-block" onClick={() => setAll(true)}>Show all {total} {streamOf(p).toLowerCase()} exams</button>}
    </div>
  );
}

/** Turns a slider position (0 to 1000) into a rank on a log scale, so small ranks get fine control. */
const niceRank = (r: number) => (r < 1000 ? Math.round(r / 10) * 10 || 1 : r < 10000 ? Math.round(r / 100) * 100 : Math.round(r / 500) * 500);
const toRank = (t: number, min: number, max: number) => niceRank(Math.exp(Math.log(min) + (t / 1000) * (Math.log(max) - Math.log(min))));
const fromRank = (r: number, min: number, max: number) => Math.round(((Math.log(Math.max(min, r)) - Math.log(min)) / (Math.log(max) - Math.log(min))) * 1000);

export function ScoreEditor({ exam, value, category, onChange, hideStatus }: { exam: string; value: ExamScore; category: Category; onChange: (s: ExamScore) => void; hideStatus?: boolean }) {
  // Once the result is due, a range no longer does, unless they say it is late.
  const [late, setLate] = useState(false);
  const status = !late && value.band && defaultStatus(exam) === 'taken' ? 'taken' : value.status ?? defaultStatus(exam);
  const kind = examInput(exam)?.kind ?? 'rank';
  const spec = sliderSpec(exam);
  const e = examByName.get(exam);
  const upcoming = status === 'upcoming';
  const [mode, setMode] = useState<'percentile' | 'rank'>(exam === 'JEE Main' && !value.rank ? 'percentile' : 'rank');
  // A number typed here takes the place of the rough range, and of every number worked out from it.
  const set = (patch: Partial<ExamScore>) => onChange({ ...value, status, ...(value.band ? { band: undefined, rank: undefined, percentile: undefined, score: undefined } : {}), ...(upcoming ? { bandAt: todayISO() } : {}), ...patch });
  const num = (v: string) => (v.trim() === '' ? undefined : Number(v));

  const pctMode = kind === 'percentile' || (exam === 'JEE Main' && mode === 'percentile');
  const field: keyof ExamScore = pctMode ? 'percentile' : kind === 'rank' ? 'rank' : 'score';
  const cur = value.band ? undefined : value[field] as number | undefined; // the middle of a range is not a result
  const label = pctMode ? 'percentile' : kind === 'rank' ? 'rank' : kind === 'mark' ? 'cutoff mark' : 'score';
  // Until the result is out a range is enough; a number from mock tests can still be typed.
  const ranges = upcoming && rangesOf(exam).length > 0, [typing, setTyping] = useState(hasNumber(value) && !value.band), exact = !ranges || typing;

  return (
    <div className="score-editor">
      {!hideStatus && (
        <div className="seg">
          <button className={!upcoming ? 'on' : ''} onClick={() => { setLate(false); onChange({ ...value, status: 'taken' }); }}>I have my result</button>
          <button className={upcoming ? 'on' : ''} onClick={() => { setLate(true); onChange({ ...value, status: 'upcoming' }); }}>Not yet</button>
        </div>
      )}
      {upcoming && !hideStatus && (
        <div className="pg-stage-row" role="group" aria-label={`Where are you with ${exam}?`}>
          <small className="muted">Where are you with it?</small>
          <div className="chips">
            {STAGES.filter((x) => x.value !== 'result').map((x) => (
              <button key={x.value} className={`chip${value.stage === x.value ? ' chip-on' : ''}`} aria-pressed={value.stage === x.value}
                onClick={() => onChange({ ...value, status, stage: value.stage === x.value ? undefined : x.value as ExamStage, stageAt: todayISO() })}>{x.short}</button>
            ))}
          </div>
        </div>
      )}
      {e?.examDate && <p className="muted small">{exam} {e.examDate >= todayISO() ? `is on ${fmtDate(e.examDate)}${sureTag(examDateConf(e, 'exam'), ' (')}${examDateConf(e, 'exam') === 'exact' ? '' : ')'}` : `was held on ${fmtDate(e.examDate)}`}{e.resultDate ? `, result ${e.resultDate >= todayISO() ? 'due' : 'out'} ${fmtDate(e.resultDate)}` : ''}.</p>}

      {ranges && <ScoreRange exam={exam} value={value} onChange={(x) => { setTyping(false); onChange(x); }} />}
      {ranges && !typing && <button type="button" className="link small" onClick={() => setTyping(true)}>I have a number from mock tests</button>}

      {exact && exam === 'JEE Main' && (
        <div className="seg seg-sm">
          <button className={mode === 'percentile' ? 'on' : ''} onClick={() => { setMode('percentile'); set({ rank: undefined }); }}>Percentile</button>
          <button className={mode === 'rank' ? 'on' : ''} onClick={() => { setMode('rank'); set({ percentile: undefined }); }}>Rank</button>
        </div>
      )}

      {exact && <div className="big-number">
        <small>{upcoming ? `Your expected ${label}` : `Your ${label}`}</small>
        <input
          inputMode="decimal"
          value={cur ?? ''}
          placeholder={pctMode ? '90.5' : kind === 'rank' ? '25000' : '150'}
          onChange={(ev) => set({ [field]: num(ev.target.value) } as Partial<ExamScore>)}
          aria-label={upcoming ? `Expected ${label}` : label}
        />
        {exam === 'JEE Main' && pctMode && cur ? <small className="est">About rank {n(rankFromPercentile(cur))} out of {n(e?.pool ?? 1400000)} students</small> : null}
      </div>}

      {upcoming && exact && (
        pctMode || kind !== 'rank' ? (
          <input type="range" className="slider" min={pctMode ? 50 : spec.min} max={pctMode ? 100 : spec.max} step={pctMode ? 0.1 : spec.step}
            value={cur ?? (pctMode ? 90 : Math.round((spec.min + spec.max) / 2))}
            onChange={(ev) => set({ [field]: Number(ev.target.value) } as Partial<ExamScore>)} aria-label={`Expected ${label} slider`} />
        ) : (
          <input type="range" className="slider" min={0} max={1000} step={1}
            value={fromRank(cur ?? 20000, 1, spec.max)}
            onChange={(ev) => set({ rank: toRank(Number(ev.target.value), 1, spec.max) })} aria-label="Expected rank slider" />
        )
      )}
      {upcoming && exact && <p className="muted small">Drag to a realistic guess. Mock test results are a good guide.</p>}

      {exact && kind === 'rank' && category !== 'OPEN' && (!pctMode || exam !== 'JEE Main') && (
        <label className="field">
          <span className="field-label">{upcoming ? `Expected ${category} category rank` : `${category} category rank`} <small className="muted">optional</small></span>
          <input inputMode="numeric" value={value.categoryRank ?? ''} onChange={(ev) => set({ categoryRank: num(ev.target.value) })} placeholder="If you know it" />
        </label>
      )}
    </div>
  );
}

const BUDGETS = [
  { value: 5, label: 'Under ₹5 lakh', sub: 'Mostly government colleges' },
  { value: 10, label: '₹5 to 10 lakh' },
  { value: 15, label: '₹10 to 15 lakh' },
  { value: 25, label: '₹15 to 25 lakh', sub: 'Most private colleges fit' },
  { value: 0, label: 'No fixed budget' },
];
export const CATS: { value: Category; label: string; sub: string }[] = [
  { value: 'OPEN', label: 'General', sub: 'No reservation' },
  { value: 'EWS', label: 'EWS', sub: 'General with family income under ₹8 lakh' },
  { value: 'OBC', label: 'OBC (non-creamy layer)', sub: 'Needs an OBC-NCL certificate' },
  { value: 'SC', label: 'SC', sub: 'Scheduled Caste' },
  { value: 'ST', label: 'ST', sub: 'Scheduled Tribe' },
];
/** Class 12 and finished class 12 are one choice (Shourya, 26 Dec: "is same for us"), saved as '12'. A profile saved as
 *  'other' before that shows as this choice too, and keeps its value until the student picks again. */
export const CLASSES = [
  { value: '11', label: 'Class 11', sub: 'Plenty of time to plan' },
  { value: '12', label: 'Class 12 or finished', sub: 'Exams or college this year' },
] as const;
export const classChoice = (v: Profile['classLevel']): '11' | '12' => (v === '11' ? '11' : '12');

/** The profile after a tap on a stream, or on "Not sure yet" (which shows engineering until they pick). */
export const pickStream = (p: Profile, v: string): Profile =>
  (v === UNSURE ? { ...withStream(p, 'Engineering'), streamUnsure: true } : { ...withStream(p, v as Stream), streamUnsure: undefined });

/** The admission year the dates are for. It follows the class, and can be put right where it doesn't fit (a drop year, or a
 *  student already in college). In My profile and on Scholarships. */
export const SEASON_QUESTION: Question = {
  id: 'season',
  title: () => 'Which year are you joining college?',
  why: () => 'Scholarship dates are shown for this admission year.',
  valid: () => true,
  render: (p, set) => <Choice options={seasonChoices()} value={joinYear(p)} onChange={(v) => set({ ...p, joinYear: v })} />,
  summary: (p) => seasonWords(joinYear(p)),
};

export const CORE_QUESTIONS: Question[] = [
  {
    id: 'name',
    title: () => 'First, what should we call you?',
    why: () => 'Just so your counsellor can talk to you properly. It stays on this phone until you add your mobile number. Then it is saved with your account on our server.',
    valid: (p) => p.name.trim().length > 1,
    render: (p, set) => <input className="big-input" autoFocus value={p.name} onChange={(e) => set({ ...p, name: e.target.value })} placeholder="Your first name" autoComplete="given-name" />,
    summary: (p) => p.name.trim() || 'Not added',
  },
  {
    id: 'class',
    title: (p) => `Hi ${first(p) || 'there'}! Where are you in school?`,
    why: () => 'This decides which exam dates and deadlines matter to you right now, so your alerts stay useful.',
    valid: () => true,
    render: (p, set) => <Choice options={CLASSES.map((c) => ({ ...c, sub: `${c.sub}. Admission in ${seasonWords(seasonFor(c.value))}` }))} value={classChoice(p.classLevel)} onChange={(v) => set(withClass(p, v as Profile['classLevel']))} />,
    summary: (p) => CLASSES.find((c) => c.value === classChoice(p.classLevel))?.label ?? '',
  },
  {
    id: 'stream',
    title: () => 'What do you want to study after school?',
    why: (p) => p.streamUnsure
      ? "That's fine. Until you pick, you'll see engineering, the most common choice. Ask the counsellor in Chat and it will suggest a stream from the subjects and things you enjoy. You can change this any time in your profile."
      : p.stream
      ? 'Your exams, colleges, dates and scholarships all follow this. Changing it resets your exams and specialisation to the new stream.'
      : 'Your exams, colleges, dates and scholarships all follow this, so you only see what fits you.',
    valid: (p) => !!p.stream,
    render: (p, set) => (
      <Choice<string> options={[...STREAMS.map((x) => ({ value: x.id as string, label: x.label, sub: x.sub })), { value: UNSURE, label: 'Not sure yet', sub: 'The counsellor asks what you enjoy and suggests a stream' }]}
        value={p.streamUnsure ? UNSURE : p.stream}
        onChange={(v) => set(pickStream(p, v))} />
    ),
    summary: (p) => (p.streamUnsure ? 'Not sure yet (showing engineering)' : streamOf(p)),
  },
  {
    id: 'state',
    title: () => 'Which state are you from?',
    why: () => 'Many colleges keep half or more of their seats for students of their own state. Your home state opens those seats to you, often with easier cutoffs.',
    valid: (p) => !!p.homeState,
    render: (p, set) => (
      <>
        <StatePicker value={p.homeState} onChange={(s) => set({ ...p, homeState: s, alsoHome: (p.alsoHome ?? []).filter((x) => x !== s) })} />
        {(p.alsoHome ?? []).length > 0 && (
          <div className="also-states">
            <small className="muted">You also count as a student of</small>
            {(p.alsoHome ?? []).map((s) => (
              <button key={s} className="chip chip-on" aria-label={`Remove ${s}`} onClick={() => set({ ...p, alsoHome: (p.alsoHome ?? []).filter((x) => x !== s), notHome: [...new Set([...(p.notHome ?? []), s])] })}>{s} ✕</button>
            ))}
          </div>
        )}
      </>
    ),
    summary: (p) => [p.homeState || 'Not added', ...(p.alsoHome ?? [])].join(', '),
  },
  {
    id: 'category',
    title: () => 'Which category do you belong to?',
    why: () => 'Reserved categories have their own seats and lower closing ranks, so this can change your chances a lot. You need the certificate at admission.',
    valid: () => true,
    render: (p, set) => <Choice options={CATS} value={p.category} onChange={(v) => set({ ...p, category: v })} />,
    summary: (p) => CATS.find((c) => c.value === p.category)?.label ?? p.category,
  },
  {
    id: 'exams',
    title: (p) => `Which ${streamOf(p).toLowerCase()} entrance exams are you taking?`,
    why: (p) => {
      const main = streamInfo(streamOf(p)).main;
      return `${main.join(', ').replace(/, ([^,]*)$/, ' and $1')} ${main.length > 1 ? 'are' : 'is'} the main ${main.length > 1 ? 'exams' : 'exam'} for ${streamOf(p).toLowerCase()}, so we've added ${main.length > 1 ? 'them' : 'it'}. Tap to remove any you're not taking, and pick any others, so we match you only with colleges you can actually reach.${Object.keys(p.scores).some((e) => examInput(e) && !resultOut(e, p.scores[e])) ? " You don't need a score now. We'll ask for it once results are out." : ''}`;
    },
    valid: (p) => Object.keys(p.scores).length > 0,
    render: (p, set) => <ExamPicker p={p} set={set} />,
    summary: (p) => Object.keys(p.scores).join(', ') || 'None yet',
  },
];

export function scoreQuestion(exam: string): Question {
  return {
    id: `score:${exam}`,
    title: (p) => ((p.scores[exam]?.status ?? defaultStatus(exam)) === 'upcoming' ? `What do you expect in ${exam}?` : `How did ${exam} go?`),
    why: (p) =>
      (p.scores[exam]?.status ?? defaultStatus(exam)) === 'upcoming'
        ? `Your result isn't out yet, and that's fine. A realistic guess shows where you stand today, and you can update it the day results come.`
        : `We compare it with last year's closing ranks at every college to show your real chances.`,
    optional: true,
    valid: () => true,
    render: (p, set) => (
      <ScoreEditor exam={exam} category={p.category} value={p.scores[exam] ?? {}} onChange={(s) => set({ ...p, scores: { ...p.scores, [exam]: s } })} />
    ),
    summary: () => '',
  };
}

export const TAIL_QUESTIONS: Question[] = [
  {
    id: 'branch',
    title: (p) => (streamOf(p) === 'Engineering' ? 'Which branch would you like?' : `Which area of ${streamOf(p).toLowerCase()} interests you?`),
    why: (p) => streamInfo(streamOf(p)).specWhy,
    optional: true,
    valid: () => true,
    render: (p, set) => <BranchPicker p={p} set={set} />,
    summary: (p) => {
      const specs = streamInfo(streamOf(p)).specialisations;
      return p.branches.map((b) => specs.find((x) => x.key === b)?.label).filter(Boolean).join(', ') || 'Not added';
    },
  },
  {
    id: 'goals',
    title: () => 'What do you want to do after college?',
    why: (p) => (streamOf(p) === 'Law'
      ? 'Law schools differ a lot: some are known for corporate recruitment, others for moots, litigation or judiciary results. This lets us point you to the ones that fit.'
      : streamOf(p) === 'Medical'
        ? 'Medical colleges differ in hospital exposure, how their students do in NEET PG, and fees. This lets us point you to the ones that fit what you want after MBBS or BDS.'
        : 'Colleges are strong at different things. Placements, a good base for an MBA, or a path to MS and research each favour different colleges, so we rank yours by what you want.'),
    optional: true,
    valid: () => true,
    render: (p, set) => {
      const goals = p.goals ?? [];
      return (
        <div className="chips">
          {goalOptions(streamOf(p)).map((o) => {
            const on = goals.includes(o.value);
            return <Chip key={o.value} label={o.label} sub={o.sub} active={on} onClick={() => {
              const next = on ? goals.filter((g) => g !== o.value) : o.value === 'unsure' ? ['unsure'] : [...goals.filter((g) => g !== 'unsure'), o.value];
              set({ ...p, goals: next });
            }} />;
          })}
        </div>
      );
    },
    summary: (p) => {
      const opts = goalOptions(streamOf(p));
      return (p.goals ?? []).map((g) => opts.find((o) => o.value === g)?.label).filter(Boolean).join(', ') || 'Not added';
    },
  },
  {
    id: 'budget',
    title: () => 'What can your family spend on fees for 4 years?',
    why: () => "We'll put colleges in your budget first. Scholarships can bring costs down, so we'll still show you good options above it.",
    optional: true,
    valid: () => true,
    render: (p, set) => <Choice options={BUDGETS} value={p.budgetLakh} onChange={(v) => set({ ...p, budgetLakh: v })} />,
    summary: (p) => (p.budgetLakh ? `Up to ₹${p.budgetLakh} lakh` : p.budgetLakh === 0 ? 'No fixed budget' : 'Not added'),
  },
];

export const PHONE_QUESTION: Question = {
  id: 'phone',
  title: () => 'Your mobile number',
  why: () => "It lets you use the online counsellor, the same one as on WhatsApp and the website, and get WhatsApp alerts if you turn them on. It's saved on College Finder's server for these only.",
  valid: (p) => validPhone(p.phone),
  render: (p, set) => <><PhoneInput value={p.phone ?? ''} onChange={(v) => set({ ...p, phone: v })} /><NameIfBlank p={p} set={set} /></>,
  summary: (p) => (validPhone(p.phone) ? `+91 ${phoneDigits(p.phone)}` : 'Not added'),
};

export const WHATSAPP_QUESTION: Question = {
  id: 'whatsapp',
  title: () => 'Alerts on WhatsApp?',
  why: () => 'Reminders before application deadlines, exam days, results and counselling rounds for the exams and colleges you follow. Reply STOP on WhatsApp any time to stop them.',
  optional: true,
  valid: () => true,
  render: (p, set) => <WhatsAppConsent p={p} set={set} />,
  summary: (p) => (p.whatsapp ? 'On' : 'Off'),
};

/** What the student gets on WhatsApp, said on the choice itself, so choosing it once is the opt-in. */
export const WA_GET = 'Messages about your form, exam, counselling and result dates. Reply STOP any time to stop.';

/** Records the one WhatsApp choice. A yes given earlier keeps its own time. */
export const waOptIn = (p: Profile): Profile => (validPhone(p.phone)
  ? { ...p, phone: phoneDigits(p.phone), whatsapp: true, whatsappAt: (p.whatsapp && p.whatsappAt) || new Date().toISOString() } : p);

/** Alerts on WhatsApp, asked where reminders come up: Home and Alerts. Saving the number is the yes. */
export const ALERTS_QUESTION: Question = {
  id: 'alerts',
  title: () => 'Get alerts on WhatsApp',
  why: PHONE_QUESTION.why,
  valid: (p) => validPhone(p.phone),
  render: (p, set) => (
    <div className="alerts-step">
      <PhoneInput value={p.phone ?? ''} onChange={(v) => set({ ...p, phone: v })} />
      <NameIfBlank p={p} set={set} />
    </div>
  ),
  save: 'Turn on alerts',
  onSave: waOptIn,
  summary: () => '',
};

/** Asks for the name beside the number, only when the student left it out at the start: the counsellor uses it. */
export function NameIfBlank({ p, set }: { p: Profile; set: (p: Profile) => void }) {
  const [ask] = useState(() => !p.name.trim());
  if (!ask) return null;
  return (
    <label className="field">
      <span className="field-label">Your first name <small className="muted">optional</small></span>
      <input value={p.name} onChange={(e) => set({ ...p, name: e.target.value })} autoComplete="given-name" placeholder="So the counsellor can use it" />
    </label>
  );
}

export { validPhone };

/** Ten digits and no more. +91, 0091 or a 0 in front, pasted or filled in by the phone, is dropped (lib/phone.ts). */
export function PhoneInput({ value, onChange, box }: { value: string; onChange: (v: string) => void; box?: RefObject<HTMLInputElement> }) {
  const extra = useRef('');
  const shown = phoneDigits(value);
  return (
    <>
      <div className="phone-input"><span>+91</span>
        <input className="big-input" type="tel" inputMode="numeric" autoComplete="tel-national" aria-label="Mobile number" ref={box}
          onFocus={(e) => { const t = e.currentTarget; if (box) setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300); }} value={shown} placeholder="10-digit mobile number"
          onChange={(e) => { const next = typePhone(shown, extra.current, e.target.value); extra.current = next.extra; onChange(next.value); }} />
      </div>
      {badStart(shown) && <p className="err">Indian mobile numbers start with 6, 7, 8 or 9.</p>}
    </>
  );
}

export function WhatsAppConsent({ p, set }: { p: Profile; set: (p: Profile) => void }) {
  return (
    <label className="consent">
      <input type="checkbox" checked={!!p.whatsapp}
        onChange={(e) => set({ ...p, whatsapp: e.target.checked, whatsappAt: e.target.checked ? new Date().toISOString() : undefined })} />
      <span>Also send them on WhatsApp. Reply STOP any time to stop.</span>
    </label>
  );
}

/** The questions on My profile for this student, with one score question for each picked exam that has cutoffs to
 *  compare with. Onboarding asks far fewer (lib/start.ts, screens/StartSteps.tsx). */
export function questionsFor(p: Profile): Question[] {
  const exams = Object.keys(p.scores).filter((e) => examInput(e));
  return [...CORE_QUESTIONS, ...exams.map(scoreQuestion), ...TAIL_QUESTIONS];
}

/** Branches grouped under headings (Computers: CSE, AI, Data Science, IT...), with a link to pick a whole group. */
function BranchPicker({ p, set }: { p: Profile; set: (p: Profile) => void }) {
  const specs = streamInfo(streamOf(p)).specialisations;
  const toggle = (key: string) => {
    const on = p.branches.includes(key);
    if (key === 'Any') return set({ ...p, branches: on ? [] : ['Any'] });
    const rest = p.branches.filter((x) => x !== 'Any');
    set({ ...p, branches: on ? rest.filter((x) => x !== key) : [...rest, key] });
  };
  const groups: [string | undefined, typeof specs][] = [];
  for (const s of specs) {
    const last = groups[groups.length - 1];
    if (last && last[0] === s.group) last[1].push(s); else groups.push([s.group, [s]]);
  }
  return (
    <div className="exam-groups">
      {groups.map(([g, list], i) => {
        const all = list.every((s) => p.branches.includes(s.key));
        return (
          <div key={g ?? `g${i}`}>
            {g && (
              <h3 className="group-label branch-group">
                {g}
                <button type="button" className="link small" onClick={() => {
                  const keys = list.map((s) => s.key);
                  const rest = p.branches.filter((x) => x !== 'Any' && !keys.includes(x));
                  set({ ...p, branches: all ? rest : [...rest, ...keys] });
                }}>{all ? 'Clear' : 'Pick all'}</button>
              </h3>
            )}
            <div className="chips">
              {list.map(({ key, label, sub }) => <Chip key={key} label={label} sub={sub} active={p.branches.includes(key)} onClick={() => toggle(key)} />)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** What each answer gets the student, shown under "Why we ask" on every question. */
const GETS: Record<string, (p: Profile) => string> = {
  name: () => 'Your counsellor talks to you by name, in the app and on WhatsApp.',
  class: () => 'Only the dates that matter for your year, like the application deadlines coming up now.',
  stream: (p) => `Exams, colleges and scholarships for ${streamOf(p).toLowerCase()} only, not a list of everything.`,
  state: () => "Your home state's reserved seats added to your list, often at easier cutoffs.",
  category: () => "Your chances worked out on your own category's closing ranks, not General ones.",
  exams: () => 'A college list built from these exams, and reminders for each one\'s dates.',
  branch: () => 'Cutoffs for these branches at every college, and similar colleges in the same range.',
  goals: () => 'Colleges ranked by what you want after college: jobs, an MBA, MS or research.',
  budget: () => 'Colleges you can afford shown first, and scholarships that bring the fees down.',
  phone: () => 'Answers from the online counsellor, the same one as on WhatsApp and the website.',
  whatsapp: () => 'A WhatsApp message before each deadline, exam day and result, with a link to the official page.',
  alerts: () => WA_GET,
  income: () => 'The scholarships you qualify for, with how much each one pays.',
  marks: () => 'Merit scholarships that pick students by board marks, if you qualify.',
};

export function whatYouGet(q: Question, p: Profile): string | undefined {
  if (q.get) return q.get(p);
  if (q.id.startsWith('score:')) {
    const exam = q.id.slice(6);
    return (p.scores[exam]?.status ?? defaultStatus(exam)) === 'upcoming'
      ? `Your chances at each college today, from your expected ${exam} result. Update it when results come out.`
      : `Colleges sorted into strong, good and stretch chances, from your real ${exam} result.`;
  }
  return GETS[q.id]?.(p);
}
