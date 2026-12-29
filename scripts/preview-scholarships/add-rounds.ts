// Puts application dates that are not live yet onto the bundled scholarships, for the preview page only.
// npx vite-node scripts/preview-scholarships/add-rounds.ts <rounds.json>   { rounds: scholarship_rounds rows, texts: { id: apply } }
import { readFileSync, writeFileSync } from 'node:fs';
import { putRounds, toAbout, toAwards, toHowTo, toRound } from '../../src/lib/live';
import type { Scholarship } from '../../src/lib/types';

const file = new URL('../../src/data/dataset.json', import.meta.url);
const d = JSON.parse(readFileSync(file, 'utf8')) as { scholarships: Scholarship[] };
const add = JSON.parse(readFileSync(process.argv[process.argv.length - 1], 'utf8')) as { rounds: Parameters<typeof toRound>[0][]; texts: Record<string, string>; howto?: Parameters<typeof toHowTo>[0][]; awards?: Parameters<typeof toAwards>[0][]; about?: Parameters<typeof toAbout>[0][]; yes?: Record<string, number[]> };
const bad = add.rounds.filter((r) => !toRound(r));
if (bad.length) throw new Error(`${bad.length} rounds don't read, such as scheme ${bad[0].scheme_id}`);
const how = new Map((add.howto ?? []).map((r) => [r.scheme_id, toHowTo(r)]));
for (const [id, h] of how) if (!h) throw new Error(`scheme ${id}: no steps`);
const n = putRounds(add.rounds, d.scholarships);
const awards = new Map((add.awards ?? []).map((r) => [r.scheme_id, toAwards(r)]));
const about = new Map((add.about ?? []).map((r) => [r.scheme_id, toAbout(r)]));
let k = 0, m = 0, b = 0;
for (const s of d.scholarships) {
  const h = how.get(s.id);
  if (h) { s.howto = h; k++; }
  const a = awards.get(s.id);
  if (a) { s.awards = a; m++; }
  const x = about.get(s.id);
  if (x) { s.about = x; b++; }
  if (add.yes?.[s.id] && s.cover) s.cover.yes = add.yes[s.id];
  if (add.texts[s.id] && s.cover) s.cover.apply = add.texts[s.id];
}
writeFileSync(file, JSON.stringify(d));
console.log(`${n} of ${add.rounds.length} rounds put on ${d.scholarships.length} scholarships, steps on ${k}, counts or later dates on ${m}, plain lines on ${b}`);
