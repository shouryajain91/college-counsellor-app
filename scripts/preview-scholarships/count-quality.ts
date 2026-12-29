// What the NAAC, NBA and NIRF tests settle for each scheme that uses them, against its rules before, by stream.
// npx vite-node scripts/preview-scholarships/count-quality.ts <rounds.json>   { was: { id: yes ids before } }
import { existsSync, readFileSync } from 'node:fs';
import { data, stateName } from '../../src/lib/data';
import { listedStream } from '../../src/lib/pool';
import { coverageAt } from '../../src/lib/scholarships';
const file = process.argv[process.argv.length - 1];
const was = existsSync(file) && file.endsWith('.json') ? ((JSON.parse(readFileSync(file, 'utf8')) as { was?: Record<string, number[]> }).was ?? {}) : {};
const old: Record<number, number> = { 206: 1, 944: 1 }; // how many lines of its rules were there before the tests
const n = data.colleges.filter((c) => c.q);
console.log('colleges with a test', n.length, ...['a', 'n', 'b', 'o', 'r', 'v'].map((q) => `${q}:${n.filter((c) => c.q!.includes(q)).length}`));
for (const id of [89, 190, 191, 201, 206, 209, 211, 931, 944]) {
  const s = data.scholarships.find((x) => x.id === id);
  if (!s?.cover) { console.log(id, 'missing'); continue; }
  const b = { ...s, cover: { ...s.cover, yes: was[id] ?? s.cover.yes, kinds: (s.cover.kinds ?? []).slice(0, old[id] ?? (id === 190 ? 9 : 0)) } };
  const row = (cs: typeof data.colleges) => ['yes', 'no', 'ask'].map((f) => `${f} ${cs.filter((c) => coverageAt(b, c) === f).length}>${cs.filter((c) => coverageAt(s, c) === f).length}`).join('  ');
  console.log(id, s.name, '\n  all', row(data.colleges));
  for (const st of ['Engineering', 'Medical', 'Law', 'Sciences', 'Commerce', 'Design']) console.log('  ', st, row(data.colleges.filter((c) => listedStream(c.id) === st)));
  if (s.state) console.log('   in', s.state, row(data.colleges.filter((c) => stateName(c.state) === stateName(s.state!))));
  const lost = data.colleges.filter((c) => coverageAt(b, c) === 'yes' && coverageAt(s, c) !== 'yes');
  if (lost.length) console.log('   no longer sure', lost.length, lost.slice(0, 60).map((c) => c.name).join(' | '));
}
