// How many scholarship and college pairs the official rules settle, before and after knowing who runs each college.
// npx vite-node scripts/preview-scholarships/count-kinds.ts
import { data, stateName } from '../../src/lib/data';
import { coverageAt } from '../../src/lib/scholarships';
import { listedStream } from '../../src/lib/pool';
const cs = data.colleges, tot = { b: [0, 0, 0], a: [0, 0, 0] };
console.log('colleges', cs.length, 'with owner', cs.filter((c) => c.own).length, 'tech', cs.filter((c) => c.tech).length);
const rows: string[] = []; let changed = 0, full = 0, fullB = 0, kinds = 0;
for (const s of data.scholarships) {
  if (!s.cover || s.level === 'college' || s.cover.scope === 'closed') continue;
  const pool = s.level === 'state' && s.state ? cs.filter((c) => stateName(c.state) === stateName(s.state!)) : cs;
  const count = (x: typeof s) => { const r = [0, 0, 0]; for (const c of pool) r[['yes', 'no', 'ask'].indexOf(coverageAt(x, c)!)]++; return r; };
  const a = count(s), b = count({ ...s, cover: { ...s.cover, kinds: undefined } });
  a.forEach((n, i) => { tot.a[i] += n; tot.b[i] += b[i]; });
  if (s.cover.scope === 'kind') { kinds++; if (a[2] === 0) full++; if (b[2] === 0) fullB++; if (a[2] < b[2]) changed++; rows.push([s.id, s.level, s.state ?? '', `yes ${b[0]}>${a[0]}`, `no ${b[1]}>${a[1]}`, `ask ${b[2]}>${a[2]}`, s.name].join('\t')); }
}
console.log('pairs yes/no/ask before', tot.b.join('/'), 'after', tot.a.join('/'));
console.log('kind schemes', kinds, 'better', changed, 'no college left to ask before', fullB, 'after', full);
console.log(rows.join('\n'));
const un = new Map<string, number>(); for (const c of cs) if (!c.own) { const k = listedStream(c.id) ?? 'none'; un.set(k, (un.get(k) ?? 0) + 1); } console.log('no owner', [...un]);
