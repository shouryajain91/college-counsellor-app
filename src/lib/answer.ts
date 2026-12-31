// What an answer to the counsellor changes. Every answer is broad, saved with the profile, and can be undone under
// "What I know about you".
import { affinityNow } from './affinityNow';
import { hear, remember, type HereAsk, type Question } from './know';
import { outcomeLine, withAnswer } from './options';
import { setLike } from './prefs';
import { getSignals, restQuestion, setSignals } from './signals';
import { getState, setState } from './store';
import type { College, Profile } from './types';

const edit = (fn: (p: Profile) => Profile) => setState((s) => (s.profile ? { ...s, profile: fn(s.profile) } : s));
/** Runs an answer and says how the student's lists changed, and whether the college they are on still fits. */
function changing(fn: () => void, c?: College): string {
  const was = affinityNow().matches.length;
  fn();
  remember();
  const is = affinityNow().matches.length;
  if (is && !was) return `Thank you. ${is.toLocaleString('en-IN')} colleges look within your reach, best chances first.`;
  return outcomeLine(getState(), c);
}

/** One question a day: after an answer or a "Not now" the counsellor stays quiet until tomorrow, unless asked to go on. */
export const quietToday = () => restQuestion('ask:any', 1);
export function skip(topic: string) {
  const n = (getSignals().skips?.[topic] ?? 0) + 1;
  setSignals((s) => ({ ...s, skips: { ...s.skips, [topic]: n } }));
  restQuestion(`ask:${topic}`, n > 1 ? 30 : 7);
  quietToday();
}

export function answerQuestion(q: Question, picked: string | string[], c?: College): string {
  quietToday();
  const a = [picked].flat().filter((x) => x !== 'unsure');
  if (!a.length) { restQuestion(`ask:${q.topic}`, 30); return "That's fine. We can come back to it whenever you like."; }
  const text = changing(() => {
    edit((p) => withAnswer(p, q, a));
    if (q.topic === 'matters') a.forEach((k) => setLike(k, true)); // and anything they had taken off as "not me" comes back
  }, c);
  return q.topic === 'school' ? (a[0] === 'yes' ? 'Thank you. I will count the seats kept for students of the state for you.' : 'Thank you. Next, let us see which state counts you as its student.') : q.topic === 'branch' ? 'Thank you. I will look at these courses first in every college.' : text;
}
export function answerHere(q: HereAsk, a: string, c?: College): string {
  restQuestion('ask:here', 1);
  return changing(() => {
    hear({ t: q.t, a, ...(q.x != null ? { x: q.x } : {}), ...(q.s ? { s: q.s } : {}) });
    if (q.t === 'more' && a === 'yes') setLike(`state:${q.s}`, true);
    if (q.t === 'more' && a === 'home') { const home = getState().profile!.homeState; hear({ t: 'place', a: 'home' }); if (home) setLike(`state:${home}`, true); }
  }, c);
}
