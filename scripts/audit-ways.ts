// Reads every college's exams once and checks that the advice names each one that opens it. Read only; run in CI.
import { writeFileSync } from 'node:fs';
import type { Profile } from '../src/lib/types';
import type { Stream } from '../src/lib/streams';
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: () => {}, removeItem: () => {}, clear: () => {}, key: () => null, length: 0 } as Storage;
const today = new Date().toISOString().slice(0, 10), MAIN: Record<Stream, string> = { Engineering: 'JEE Main', Medical: 'NEET UG', Law: 'CLAT', Design: 'UCEED', Sciences: 'CUET UG', Commerce: 'CUET UG' };
async function main() {
  const live = await import('../src/lib/live'), acc = await import('../src/lib/accepted'), how = await import('../src/lib/howIn'), w = await import('../src/lib/easiestWay'), pool = await import('../src/lib/pool'), nf = await import('../src/lib/notify'), st = await import('../src/lib/streams'), wo = await import('../src/lib/worth'), names = await import('../src/lib/names');
  const base: Profile = { name: '', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: { 'JEE Main': { status: 'upcoming' } }, branches: [] };
  live.applyLive(await live.fetchLive(base, fetch));
  const out: Record<string, unknown> = {}, samples: string[] = [], failed: number[] = [];
  for (const stream of Object.keys(MAIN) as Stream[]) {
    const list = pool.streamPool(stream), n = { colleges: list.length, several: 0, oldMissed: 0, oldNone: 0, missed: 0, easier: 0, same: 0, unsure: 0, late: 0 }, why: Record<string, number> = {}, gained: Record<string, number> = {}, un: Record<string, number> = {}, picks: Record<string, string[]> = {};
    const queue = [...list];
    await Promise.all(Array.from({ length: 40 }, async () => {
      for (let c = queue.pop(); c; c = queue.pop()) {
        try {
          const a = await live.fetchAcceptedExams(c.id), r = stream === 'Medical' || !(a.length || nf.examsForCollege(c.id).length) ? [] : await live.fetchAdmissionRoutes(c.id);
          const all0 = acc.collegeExamChips(nf.examsForCollege(c.id), a, stream), chips = all0.main, ways = how.waysIn(how.routesFor(r, stream)), named = acc.doorExams(chips, ways, stream, all0.nri);
          const p: Profile = { ...base, stream, homeState: c.state as Profile['homeState'], scores: { [MAIN[stream]]: { status: 'upcoming' } } };
          const now = w.doorsInto(p, c.id, named, today), had = now.filter((d) => st.examsOf(stream).includes(d.exam)), all = new Set([...chips, ...named.map((x) => x.e)]);
          if (all.size > 1) n.several++;
          if (now.length > had.length) { n.oldMissed++; if (!had.length) n.oldNone++; for (const d of now) if (!had.includes(d)) gained[d.exam] = (gained[d.exam] ?? 0) + 1; }
          for (const e of all) if (!now.some((d) => d.exam === e)) { const k = `${st.otherField(e) && !st.openTest(e) ? 'other field' : !wo.formOpen(e, p, today) ? 'form closed' : wo.stateOfExam(e) && wo.stateOfExam(e) !== c.state ? 'other state' : 'OTHER'}: ${e}`; why[k] = (why[k] ?? 0) + 1; }
          if (now.length > 1) { const x = w.easiestWay(p, c.id, named, today)!, kind = x.easier ? 'easier' : x.sure || /^Keep both/.test(x.head) ? 'same' : 'unsure'; n[kind]++; if (now.some((d) => d.late)) n.late++; if (kind === 'unsure') { const k = now.map((d) => d.exam + (d.late ? '*' : '')).join('+'); un[k] = (un[k] ?? 0) + 1; }
            const key = `${kind}|${x.best.exam}|${x.others.map((o) => o.exam).join('+')}`; (picks[key] ??= []).push(`${names.shortName(c)} [${c.id}]: ${x.head}. ${x.why}`); }
        } catch { failed.push(c.id); }
      }
    }));
    const top = (o: Record<string, number>, k: number) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, k));
    out[stream] = { ...n, gained: top(gained, 30), leftOut: top(why, 25), unsure: top(un, 20) };
    for (const [k, l] of Object.entries(picks).sort((a, b) => b[1].length - a[1].length).slice(0, 14)) samples.push(`${stream} ${k} (${l.length}) ${l[0]}`);
  }
  writeFileSync(process.argv[2], JSON.stringify({ out, failed: failed.length, samples }, null, 1));
}
void main();
