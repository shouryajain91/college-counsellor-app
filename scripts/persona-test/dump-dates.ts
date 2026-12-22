// Writes every exam date the app's bundled data holds, with how sure it is (conf), so the persona test can check that
// each date on screen carries the right label: nothing for a confirmed date, "tentative" or "expected" otherwise.
// Run through vitest with vitest.dates.config.ts (it reads the app's TypeScript as the tests do); the file to write
// comes in PERSONA_DATES_OUT.
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { data } from '../../src/lib/data';
import { examTimeline } from '../../src/lib/notify';
import { todayISO } from '../../src/lib/format';

const out = process.env.PERSONA_DATES_OUT ?? 'persona-test-output/dates.json';
it('writes the exam dates for the persona test', () => {
const today = todayISO();
const exams: Record<string, { conf: string | null; next: { date: string; conf: string; kind: string } | null }> = {};
const items: { exam: string; title: string; date: string; conf: string }[] = [];
for (const e of data.exams) {
  const tl = examTimeline(e.name);
  const next = tl.find((i) => i.date >= today) ?? null;
  exams[e.name] = { conf: e.conf ?? null, next: next ? { date: next.date, conf: next.conf, kind: next.kind } : null };
  for (const i of tl) items.push({ exam: e.name, title: i.title, date: i.date, conf: i.conf });
}
writeFileSync(out, JSON.stringify({ today, exams, items }, null, 1));
console.log(`persona-test: ${items.length} dates for ${data.exams.length} exams written to ${out}`);
});
