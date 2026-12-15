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
  admit_card: 'Admit card', answer_key: 'Answer key', counselling_open: 'Counselling opens', choice_close: 'Choice filling closes',
  allotment: 'Seat allotment', fee_close: 'Fee deadline', college_apply_close: 'College application closes',
  college_exam: 'College test', college_result: 'College result', broadcast: 'Announcement',
};

/** "City, State", or just the state when the city is not known (some newly added medical colleges). */
export const placeOf = (c: { city: string; state: string }) => [c.city, c.state].filter(Boolean).join(', ');
