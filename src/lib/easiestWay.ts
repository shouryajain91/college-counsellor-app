// The easiest way into one college (Shourya, 30 Dec 2026: "use exam difficulty level to show which is easiest way to get to
// that college"). Every exam that opens it to this student is set side by side: first by what their own scores already
// open, then by how hard each exam and this college's seats through it are. In words with the reason, never a score.
import { collegeById, ROUTE_EXAM } from './data';
import { examWords, placesOf, type Place } from './collegeVersus';
import { andList, examDifficulty, examVersus, gapWord, partReasons } from './difficulty';
import { todayISO } from './format';
import { shortName } from './names';
import { examsForCollege } from './notify';
import { homeStates, predictCollege } from './predict';
import { hasNumber } from './scores';
import { collegeRows } from './similar';
import type { NamedExam } from './accepted';
import { examsOf, openTest, streamOf, type Stream } from './streams';
import type { Chance, Profile } from './types';
import { formOpen, stateOfExam } from './worth';

export interface Door { exam: string; /** On their list already. */ mine: boolean; /** What their own number there gives, when they have one. */ chance?: Chance; /** Only for seats left after the main rounds (CUET at UP's and IP University's engineering colleges). */ late?: boolean }
export interface EasiestWay { best: Door; others: Door[]; head: string; why: string; /** True when the exams could be set against each other. */ sure: boolean; /** True when the best one really is the easier way for them, so the page can lead with it. */ easier?: boolean }

/** Exams that open this college to this student, still worth sitting. accepted: more exams its own pages name for their
 *  stream's courses (doorExams), so a college-run test, SAT or CUET counts as much as the stream's usual exams. */
export function doorsInto(p: Profile, id: number, accepted: (string | NamedExam)[] = [], today = todayISO()): Door[] {
  const named = accepted.map((x) => (typeof x === 'string' ? { e: x } : x) as NamedExam), late = new Set(named.filter((x) => x.late).map((x) => x.e));
  const stream = streamOf(p), ours = new Set([...examsOf(stream), ...named.map((x) => x.e)]), no = new Set(p.notTaking ?? []), homes = homeStates(p);
  // The stream's own exams first, then other tests, then the ones for left over seats.
  const last = (e: string) => (late.has(e) ? 4 : e === 'ACT' ? 3 : openTest(e) ? 2 : examsOf(stream).includes(e) ? 0 : 1);
  const rows = collegeRows(id, p), cut = rows.map((r) => ROUTE_EXAM.get(r.r)).filter((e): e is string => !!e);
  // An exam whose cutoffs here are all for seats this student can't take opens nothing for them.
  const shut = new Set(examsForCollege(id).filter((e) => !cut.includes(e) && stateOfExam(e) && !homes.includes(stateOfExam(e)!)));
  return [...new Set([...cut, ...examsForCollege(id), ...named.map((x) => x.e)])]
    .filter((e) => ours.has(e) && !no.has(e) && !shut.has(e) && (cut.includes(e) || !stateOfExam(e) || homes.includes(stateOfExam(e)!)) && (e in p.scores || formOpen(e, p, today)))
    .sort((a, b) => last(a) - last(b))
    .map((exam) => {
      const own = p.scores[exam], pred = hasNumber(own) ? predictCollege({ ...p, scores: { [exam]: own } }, id) : null;
      return { exam, mine: exam in p.scores, ...(pred ? { chance: pred.chance === 'Unlikely' && pred.anyChance !== 'Unlikely' ? pred.anyChance : pred.chance } : {}), ...(late.has(exam) && !cut.includes(exam) ? { late: true } : {}) };
    });
}

export const share = (x: number) => { const v = x * 100; return v >= 10 ? Math.round(v) : v >= 1 ? Math.round(v * 2) / 2 : Math.round(v * 10) / 10 || 0.1; };
const up = (s: string) => s[0].toUpperCase() + s.slice(1);
const seatWord = (x: Place) => (x.label ? `its last ${x.label} seat` : 'a typical seat');

const orList = (x: string[]) => andList(x).replace(/ and ([^,]*)$/, ' or $1');
/** Hard to compare exams only within the student's own stream: CUET's figures are for science and commerce seats. */
const rate = (exam: string, stream: Stream) => { const d = examDifficulty(exam, stream); return d?.stream === stream ? d.score : null; };

export function easiestWay(p: Profile, id: number, accepted: (string | NamedExam)[] = [], today = todayISO()): EasiestWay | null {
  const c = collegeById.get(id), doors = doorsInto(p, id, accepted, today), stream = streamOf(p);
  if (!c || !doors.length) return null;
  const name = shortName(c), got = doors.find((d) => d.chance === 'Safe') ?? doors.find((d) => d.chance === 'Good');
  const rest = (b: Door) => doors.filter((d) => d !== b);
  if (doors.length === 1) return { best: doors[0], others: [], sure: false, head: `${doors[0].exam} is the way into ${name}`, why: '' };
  if (got) return { best: got, others: rest(got), sure: true, easier: true, head: `Your ${got.exam} number is your easiest way in`, why: `It is already inside last year's cutoffs here, so you don't need ${orList(rest(got).slice(0, 2).map((d) => d.exam))} for ${name}.` };
  // This college's own seats through each exam, when every exam has them; else the exams alone.
  const at = new Map<string, Place>();
  for (const x of placesOf(p, id)) if (!at.has(x.exam)) at.set(x.exam, x);
  // A science institute's own test and CUET often lead to different degrees there (ISI), so the exams alone can't settle it.
  const placed = doors.filter((d) => at.has(d.exam)), rated = stream === 'Sciences' ? [] : doors.filter((d) => !d.late && rate(d.exam, stream) != null);
  // Their number in one exam is outside the cutoffs here: another exam is the way that is left.
  const gone = doors.filter((d) => d.chance === 'Unlikely'), left = doors.filter((d) => d.chance !== 'Unlikely');
  if (gone.length && left.length) {
    const score = (d: Door) => at.get(d.exam)?.score ?? rate(d.exam, stream) ?? 99, best = [...left].sort((x, y) => Number(!!x.late) - Number(!!y.late) || score(x) - score(y))[0];
    return { best, others: rest(best), sure: true, easier: true, head: `${best.exam} can still get you into ${name}`, why: `Your ${gone[0].exam} number is outside last year's cutoffs here, so ${best.late ? `the seats left after its rounds, given on ${best.exam}, are your next chance` : `a good ${best.exam} score is the better way in now`}.` };
  }
  const bySeats = placed.length >= 2, list = bySeats ? placed : rated;
  if (list.length < 2) {
    const best = doors.find((d) => d.mine && !d.late) ?? doors.find((d) => d.mine) ?? doors[0], more = rest(best).filter((d) => !d.late).map((d) => d.exam), after = rest(best).filter((d) => d.late).map((d) => d.exam);
    const why = [best.mine ? `Stay with ${best.exam}, which is already on your list.` : `You don't have to take them all. I would start with ${best.exam}.`,
      more.length ? `A good ${orList(more.slice(0, 3))} score counts here too, if you want a second chance.` : '',
      after.length ? `Seats left after the main rounds go by ${orList(after)}, so a good score there is ${more.length ? 'one more' : 'a second'} chance.` : ''].filter(Boolean).join(' ');
    return { best, others: rest(best), sure: false, head: doors.length > 4 ? `${doors.length} exams can get you into ${name}` : `You can get into ${name} through ${orList(doors.map((d) => d.exam))}`, why };
  }
  const score = (d: Door) => (bySeats ? at.get(d.exam)!.score : rate(d.exam, stream)!), [a, b] = [...list].sort((x, y) => score(x) - score(y));
  const word = gapWord(score(a) - score(b));
  if (!word) {
    const own = [a, b].find((d) => d.mine) ?? [a, b].find((d) => stateOfExam(d.exam)) ?? a, other = own === a ? b : a, state = stateOfExam(own.exam);
    return { best: own, others: rest(own), sure: true, head: `${own.mine ? 'Stay with' : 'Start with'} ${own.exam} for ${name}`, why: `${other.exam} also gets you in, and is about as hard.${own.mine ? '' : state ? ` Its ${own.exam} seats are kept for ${state} students.` : ''}` };
  }
  // The easier paper, but its seats here go to a smaller share of its students: neither is plainly easier, so say both sides.
  if (bySeats) {
    const x = at.get(a.exam)!, y = at.get(b.exam)!, own = [a, b].find((d) => d.mine) ?? a;
    if (x.label === y.label && x.share < y.share * 0.8) return { best: own, others: rest(own), sure: false, head: `Keep both ${a.exam} and ${b.exam} open for ${name}`, why: `${a.exam} is the easier paper, but ${seatWord(x)} here went to about the top ${share(x.share)}% in it last year, against the top ${share(y.share)}% in ${b.exam}.` };
  }
  let why: string;
  if (bySeats) {
    const x = at.get(a.exam)!, y = at.get(b.exam)!, r = partReasons(x.parts, y.parts, examWords(a.exam, 'its seats here'));
    why = Math.abs(share(x.share) - share(y.share)) >= 0.5 && x.share > y.share && x.label === y.label
      ? `Last year ${seatWord(x)} went to about the top ${share(x.share)}% in ${a.exam}, against the top ${share(y.share)}% in ${b.exam}.`
      : `${up(andList(r.easier.map((x, i) => (i ? x.replace(`${a.exam} `, '') : x))))}.${r.harder.length ? ` But ${r.harder[0]}.` : ''}`;
  } else why = examVersus(a.exam, b.exam, stream)?.why ?? '';
  // By the exams alone, with no closing ranks here for each, it is a likely way and is said so.
  return { best: a, others: rest(a), sure: true, easier: true, head: bySeats ? `${a.exam} is your easiest way into ${name}` : `${a.exam} looks like your easiest way into ${name}`, why: bySeats ? why : `${a.exam} is the easier exam: ${why[0]?.toLowerCase()}${why.slice(1)}` };
}
