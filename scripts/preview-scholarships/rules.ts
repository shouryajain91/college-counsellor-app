// Every rule as the app words it, once each, to read through: npx vite-node scripts/preview-scholarships/rules.ts
import { ruleOf } from '../../src/lib/ruleWords';
import { data } from '../../src/lib/data';
import type { Profile } from '../../src/lib/types';

const p: Profile = { name: 'A', stream: 'Engineering', classLevel: '12', homeState: 'Maharashtra', category: 'OPEN', gender: 'female', scores: {}, branches: [] };
const seen = new Map<string, number>();
for (const s of data.scholarships) for (const t of s.tiers) for (const c of t.conds) {
  const r = ruleOf(c, p, { scheme: s, tier: t }), k = `${c[0]}\t${s.level === 'college' ? 'c' : 'g'}\t${r.name}: ${r.need}`;
  seen.set(k, (seen.get(k) ?? 0) + 1);
}
for (const [k, n] of [...seen].sort()) console.log(`${k}\t${n}`);
