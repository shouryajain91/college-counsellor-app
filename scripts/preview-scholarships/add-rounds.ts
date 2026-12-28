// Puts application dates that are not live yet onto the bundled scholarships, for the preview page only.
// npx vite-node scripts/preview-scholarships/add-rounds.ts <rounds.json>   { rounds: scholarship_rounds rows, texts: { id: apply } }
import { readFileSync, writeFileSync } from 'node:fs';
import { toHowTo, toRound } from '../../src/lib/live';
import type { Scholarship } from '../../src/lib/types';

const file = new URL('../../src/data/dataset.json', import.meta.url);
const d = JSON.parse(readFileSync(file, 'utf8')) as { scholarships: Scholarship[] };
const add = JSON.parse(readFileSync(process.argv[process.argv.length - 1], 'utf8')) as { rounds: Parameters<typeof toRound>[0][]; texts: Record<string, string>; howto?: Parameters<typeof toHowTo>[0][] };
const byId = new Map(add.rounds.map((r) => [r.scheme_id, toRound(r)]));
const bad = add.rounds.filter((r) => !byId.get(r.scheme_id));
if (bad.length) throw new Error(`${bad.length} rounds don't read, such as scheme ${bad[0].scheme_id}`);
const how = new Map((add.howto ?? []).map((r) => [r.scheme_id, toHowTo(r)]));
for (const [id, h] of how) if (!h) throw new Error(`scheme ${id}: no steps`);
let n = 0, k = 0;
for (const s of d.scholarships) {
  const r = byId.get(s.id);
  if (r) { s.round = r; n++; }
  const h = how.get(s.id);
  if (h) { s.howto = h; k++; }
  if (add.texts[s.id] && s.cover) s.cover.apply = add.texts[s.id];
}
writeFileSync(file, JSON.stringify(d));
console.log(`${n} of ${add.rounds.length} rounds put on ${d.scholarships.length} scholarships, and steps on ${k}`);
