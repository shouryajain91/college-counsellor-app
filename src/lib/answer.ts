// What an answer to the counsellor changes. Every answer is broad, saved with the profile, and can be undone under
// "What I know about you".
import { affinityNow } from './affinityNow';
import { rankFromPercentile, examInput } from './scores';
import { examByName } from './data';
import { hear, remember, SCORE_BANDS, type HereAsk, type Question } from './know';
import { setLike } from './prefs';
import { getSignals, restQuestion, setSignals } from './signals';
import { getState, setState } from './store';
import type { Profile } from './types';

const edit = (fn: (p: Profile) => Profile) => setState((s) => (s.profile ? { ...s, profile: fn(s.profile) } : s));
/** Runs an answer and says how the student's lists changed. */
function changing(fn: () => void): string {
  const ids = () => { const a = affinityNow(); return { row: a.picks.map((x) => x.c.id), n: a.matches.length }; };
  const was = ids();
  fn();
  remember();
  const is = ids(), fresh = is.row.filter((id) => !was.row.includes(id)).length;
  if (is.n && !was.n) return `Thanks. ${is.n.toLocaleString('en-IN')} colleges look within your reach. They are below, best chances first.`;
  return fresh ? `Thanks, that helps. ${fresh === 1 ? 'One college is' : `${fresh} colleges are`} new at the top of your list.` : 'Thanks, that helps. I will keep it in mind.';
}

/** One question a day: after an answer or a "Not now" the counsellor stays quiet until tomorrow, unless asked to go on. */
export const quietToday = () => restQuestion('ask:any', 1);
export function skip(topic: string) {
  const n = (getSignals().skips?.[topic] ?? 0) + 1;
  setSignals((s) => ({ ...s, skips: { ...s.skips, [topic]: n } }));
  restQuestion(`ask:${topic}`, n > 1 ? 30 : 7);
  quietToday();
}

export function answerQuestion(q: Question, a: string): string {
  quietToday();
  if (a === 'unsure') { restQuestion(`ask:${q.topic}`, 30); return "That's fine. We can come back to it whenever you like."; }
  return changing(() => {
    // A broad answer given now replaces a number typed before.
    if (q.topic === 'budget') { edit(({ budgetLakh: _, ...p }) => p); hear({ t: 'budget', a }); }
    if (q.topic === 'place') { hear({ t: 'place', a }); const home = getState().profile!.homeState; if (home) setLike(`state:${home}`, a === 'home'); }
    if (q.topic === 'matters') setLike(a, true);
    if (q.topic === 'goal') edit((p) => ({ ...p, goals: [a] }));
    if (q.topic === 'branch') edit((p) => ({ ...p, branches: [a] }));
    if (q.topic === 'school') hear({ t: 'school', a });
    if (q.topic === 'score' && q.exam) {
      const band = SCORE_BANDS.find((x) => x.a === a)!, exam = q.exam, pct = Math.round((100 - band.mid * 100) * 100) / 100;
      const n = examInput(exam)?.kind === 'percentile' ? { percentile: pct } : exam === 'JEE Main' ? { percentile: pct, rank: rankFromPercentile(pct) } : { rank: Math.max(1, Math.round((examByName.get(exam)?.pool ?? 100000) * band.mid)) };
      edit((p) => ({ ...p, scores: { ...p.scores, [exam]: { ...p.scores[exam], ...n, status: 'upcoming', band: a } } }));
    }
  });
}
export function answerHere(q: HereAsk, a: string): string {
  restQuestion('ask:here', 1);
  return changing(() => {
    hear({ t: q.t, a, ...(q.x != null ? { x: q.x } : {}), ...(q.s ? { s: q.s } : {}) });
    if (q.t === 'more' && a === 'yes') setLike(`state:${q.s}`, true);
    if (q.t === 'more' && a === 'home') { const home = getState().profile!.homeState; hear({ t: 'place', a: 'home' }); if (home) setLike(`state:${home}`, true); }
  });
}
