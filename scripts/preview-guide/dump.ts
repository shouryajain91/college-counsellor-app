// Prints what the counsellor says and recommends to made-up students at many colleges, for reading before anyone sees it.
import { affinityNow } from '../../src/lib/affinityNow';
import { collegeById } from '../../src/lib/data';
import { collegeGuide, examGuide, homeGuide, nextSet, type Guidance } from '../../src/lib/guide';
import { questionOn, understand } from '../../src/lib/know';
import { dressed, liveLine } from '../../src/lib/options';
import { shortName } from '../../src/lib/names';
import { nirfSortKey } from '../../src/lib/nirf';
import { streamPool } from '../../src/lib/pool';
import { resetState, setState, getState } from '../../src/lib/store';
import { streamOf } from '../../src/lib/streams';
import { ease, insteadFor, minded, worryChoices, type WorryKind } from '../../src/lib/worry';
import { STUDENTS } from './students';
import { aidLead } from '../../src/lib/aidLead';
import { applyLive } from '../../src/lib/live';
import { readFileSync } from 'node:fs';
applyLive(JSON.parse(readFileSync('scripts/preview-guide/recorded.json', 'utf8')).payload);
const show = (g: Guidance, tag: string) => {
  console.log(`\n## ${tag}\n${g.verdict ? `>> ${g.verdict.head} | ${g.verdict.line}` : ''}${g.way ? `\n   way: ${g.way.head} | ${g.way.why} | ${[g.way.best, ...g.way.others].map((d) => d.exam).join(', ')}` : ''}`);
  const done: string[] = [];
  for (let i = 0; i < 3; i++) { const set = nextSet(g.recs, {}, done); if (!set.length) break; console.log(set.map((r) => `   ${i + 1}. [${r.kind} ${Math.round(r.w)}] ${r.title} :: ${r.why}${r.choices ? ` {${r.choices.map((c) => `${c.best ? '*' : ''}${c.label}${c.n != null ? ` ${c.n}` : ''}`).join(' / ')}}` : ` (${r.cta})`}`).join('\n')); done.push(...set.map((r) => r.id)); }
};
let slow = 0;
for (const st of STUDENTS) {
  resetState(); setState((x) => ({ ...x, profile: structuredClone(st.profile), shortlist: st.list ?? [], follows: { exams: [], colleges: [] } }));
  const s = getState(), a = affinityNow(), ctx = { s, u: understand(s, a.leanings), sig: { v: 1 as const, not: [], rest: {} }, matches: a.matches, picks: a.picks.map((x) => x.c), schemes: 2 };
  console.log(`\n\n######## ${st.pick}`);
  const pool = [...streamPool(streamOf(s.profile!))].sort((x, y) => nirfSortKey(x.id, streamOf(s.profile!)) - nirfSortKey(y.id, streamOf(s.profile!)));
  for (const id of new Set([st.college, ...[0, 7, 23, 45, 90, 180, 400].map((i) => pool[i]?.id).filter(Boolean)])) { const c = collegeById.get(id); if (!c) { console.log('missing', id); continue; } const t = performance.now(); const g = collegeGuide(c, ctx); slow = Math.max(slow, performance.now() - t); show(g, shortName(c)); { const a = aidLead(c, s.profile!); console.log(`   AID ${a ? `${a.was ? `${a.was} -> ` : ''}${a.big} ${a.what} | ${a.s?.name ?? 'no single one'} | ${a.why} | of ${a.n}` : 'none'}`); } }
  show(homeGuide(ctx), 'HOME');
  // Every question to this student, with the counts and my suggestion.
  for (const t of ['matters', 'budget', 'place', 'goal', 'branch', 'score'] as const) { const t0 = performance.now(), raw = t === 'matters' ? { topic: t, lead: '', ask: 'What matters most to you?', choices: [] } : questionOn(t, s, ctx.u, a.matches), q = raw && dressed(raw, s.profile!); if (q) console.log(`   ASK ${t}${q.multi ? ' (several)' : ''}: ${q.ask} | ${q.lead} | ${q.choices.map((c) => `${c.best ? '*' : ''}${c.label}${c.n != null ? ` ${c.n}` : ''}`).join(' / ')}${q.multi ? ` | first two: ${liveLine(s, q, q.choices.slice(0, 2).map((c) => c.a))}` : ''} ${q.choices.some((c) => c.sub) ? ` subs: ${q.choices.map((c) => c.sub ?? '-').join(', ')}` : ''} [${Math.round(performance.now() - t0)} ms]`); }
  // The talk about what worries them: every worry at two colleges, then what the next college and Home say after it.
  const p = s.profile!, two = [st.college, pool[23]?.id].map((id) => collegeById.get(id!)).filter((c) => !!c);
  for (const c of two) {
    const g = collegeGuide(c!, ctx); console.log(`\n## TALK ${shortName(c!)} {${worryChoices(p, c!).map((x) => x.label).join(' / ')}}`);
    for (const k of ['fees', 'in', 'branch', 'prep', 'far', 'jobs', 'trust', 'family', 'bond'] as WorryKind[]) {
      const e = ease(k, p, c!, { u: ctx.u, schemes: 2, ...g.tips }), heard = [{ t: 'worry' as const, s: k, x: c!.id, a: 'still', at: '2026-12-30' }], after = { ...p, heard }, alt = insteadFor(k, after, c!, ctx.u, ctx.matches), next = pool[7] && pool[7].id !== c!.id ? pool[7] : pool[0];
      setState((x) => ({ ...x, profile: after })); const s2 = getState(), home = homeGuide({ ...ctx, s: s2, u: understand(s2, a.leanings) });
      console.log(`   ${k}: ${e.ok ? 'GOOD' : 'FAIR WORRY'} | ${e.head} | ${e.lines.join(' ')}\n      still -> ${alt ? `${shortName(alt.c)}: ${alt.why}` : 'the chat'} | next ${shortName(next)}: ${minded(after, next)?.say ?? '-'} | home: ${home.say}`);
    }
    setState((x) => ({ ...x, profile: p }));
  }
  for (const e of [...Object.keys(s.profile!.scores), 'BITSAT', 'KCET'].slice(0, 3)) show(examGuide(e, ctx), `EXAM ${e}`);
}
console.log('slowest ms', Math.round(slow));
// every college for two students: nothing may break or read oddly
let n = 0;
for (const st of STUDENTS) {
  resetState(); setState((x) => ({ ...x, profile: structuredClone(st.profile) }));
  const s = getState(), a = affinityNow(), ctx = { s, u: understand(s, a.leanings), sig: { v: 1 as const, not: [], rest: {} }, matches: a.matches, schemes: 0 };
  for (const c of streamPool(streamOf(s.profile!)).slice(0, 250)) { const g = collegeGuide(c, ctx), t = JSON.stringify(g); n++; if (/undefined|NaN|null,"line"|  /.test(t.replace(/"[a-z]+":null/g, '')) || !g.verdict || g.recs.length < 2) console.log('ODD', st.key, shortName(c), t.slice(0, 300)); }
}
console.log('checked', n);
