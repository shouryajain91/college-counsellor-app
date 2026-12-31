export const todayISO = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not announced';
export const fmtShort = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
export const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export const fmtNum = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const relDays = (iso: string, today = todayISO()) => {
  const d = daysBetween(today, iso);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  return d > 0 ? `In ${d} days` : `${-d} days ago`;
};
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const EVENT_KIND: Record<string, string> = {
  apply_open: 'Applications open', apply_close: 'Applications close', exam: 'Exam day', result: 'Result',
  correction_window: 'Form corrections', admit_card: 'Admit card', answer_key: 'Answer key', counselling_open: 'Counselling opens', choice_close: 'Choice filling closes',
  allotment: 'Seat allotment', fee_close: 'Fee deadline', college_apply_close: 'College application closes',
  college_exam: 'College test', college_result: 'College result', broadcast: 'Announcement',
};

/** "City, State", or just the state when the city is not known (some newly added medical colleges). */
export const placeOf = (c: { city: string; state: string }) => [c.city, c.state].filter(Boolean).join(', ');

/**
 * How sure a date is, from its conf: 'exact' is on the exam body's own site; 'tentative' is reported (a third-party
 * site, or an official "tentative"); anything else is our estimate from last year. Before, every date that wasn't
 * exact said "expected", so a reported date looked like a guess (tester, 21 Dec).
 */
export type DateSure = 'confirmed' | 'tentative' | 'expected';
export const dateSure = (conf: string | null | undefined): DateSure => (conf === 'exact' ? 'confirmed' : conf === 'tentative' ? 'tentative' : 'expected');
/** " · tentative" or " · expected" after a date; nothing for a confirmed one. */
export const sureTag = (conf: string | null | undefined, sep = ' · ') => { const s = dateSure(conf); return s === 'confirmed' ? '' : `${sep}${s}`; };

/** The conf of one of an exam's dates: its own when the server gives it (exams.date_confs), else the exam's weakest. */
export function examDateConf(e: { conf: string; dateConfs?: { apply?: [string, string][]; exam?: string; result?: string } }, which: 'exam' | 'result' | ['open' | 'close', number]): string {
  const dc = e.dateConfs;
  if (!dc) return e.conf;
  if (which === 'exam') return dc.exam || e.conf;
  if (which === 'result') return dc.result || e.conf;
  return dc.apply?.[which[1]]?.[which[0] === 'open' ? 0 : 1] || e.conf;
}
