// Reads live data once, in CI, so the preview shows real closing ranks with no server: the lists for each made-up student,
// and the pages of the colleges their cards can open.
import { STUDENTS } from './students';
import type { Category, Profile } from '../../src/lib/types';
import type { LivePayload } from '../../src/lib/live';

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, get length() { return mem.size; } } as Storage;
const seen: Record<string, unknown> = {}, real = globalThis.fetch;
const recording: typeof fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input), res = await real(input, init), text = await res.clone().text();
  if (res.ok) { try { seen[url.replace(/year=gte\.\d{4}/g, 'year=gte.Y')] = JSON.parse(text); } catch { /* not JSON */ } }
  return res;
};
async function main() {
  const live = await import('../../src/lib/live'), { edgesFor } = await import('../../src/lib/edge');
  const p0 = STUDENTS[0].profile, want: Profile[] = [...(['OPEN', 'OBC', 'SC'] as Category[]).map((category) => ({ ...p0, category, gender: 'female' as const })), STUDENTS.find((s) => s.profile.stream === 'Medical')!.profile];
  const all: LivePayload[] = []; for (const p of want) all.push(await live.fetchLive(p, real));
  const by = <T>(l: T[][], k: (x: T) => string) => [...new Map(l.flat().map((x) => [k(x), x])).values()];
  const course = (r: { c: number; r: string; k: string; q: string; n: string }) => [r.c, r.r, r.k, r.q, r.n].join('|');
  const payload: LivePayload = { ...all[0], colleges: by(all.map((x) => x.colleges), (c) => String(c.id)), routes: by(all.map((x) => x.routes), (r) => r.name),
    cutoffs: by(all.map((x) => x.cutoffs), (r) => [r.c, r.r, r.k, r.q].join('|')), courses: by(all.map((x) => x.courses ?? []), course), girls: by(all.map((x) => x.girls ?? []), course) };
  live.applyLive(payload);
  const rows = STUDENTS.map((s) => ({ s, list: edgesFor(s.profile) }));
  for (const { s, list } of rows) process.stderr.write(`EDGE ${s.key}: ${list.map((e) => `${e.c.name} [${e.course}, ${e.route} ${e.year}] ${e.mine} v ${e.others}${e.girls ? ' girls' : ''}`).join(' || ') || 'none'}\n`);
  // How many students would see an edge: every state, for the three categories read above.
  const states = [...new Set(payload.colleges.map((c) => c.state))].sort();
  for (const category of ['OPEN', 'OBC', 'SC'] as Category[]) for (const gender of ['male', 'female'] as const) for (const branch of ['Computer Science', 'Mechanical']) {
    const on = states.flatMap((homeState) => { const e = edgesFor({ ...p0, homeState, category, gender, branches: [branch] })[0]; return e ? [`${homeState} ${e.c.id} ${e.c.name.slice(0, 34)} ${e.mine}/${e.others}`] : []; });
    process.stderr.write(`COVER ${category} ${gender} ${branch}: ${on.length} of ${states.length}: ${on.join('; ')}\n`);
  }
  globalThis.fetch = recording;
  // Every college their Home can open: their edges, and for those without one the college the advice names.
  const [store, { homeGuide }, { affinityNow }, { understand }, { getSignals }] = await Promise.all([import('../../src/lib/store'), import('../../src/lib/guide'), import('../../src/lib/affinityNow'), import('../../src/lib/know'), import('../../src/lib/signals')]);
  for (const { s, list } of rows) {
    store.resetState(); store.setState((x) => ({ ...x, profile: s.profile })); const st = store.getState(), a = affinityNow();
    const first = homeGuide({ s: st, u: understand(st, a.leanings), sig: getSignals(), matches: a.matches, picks: a.picks.map((x) => x.c) }).first;
    for (const id of new Set([...list.map((e) => e.c.id), ...(first ? [first.id] : [])])) {
    await live.loadCollegeCourses(id, s.profile, { f: recording }); await live.loadCollegeFacts(id, { f: recording }); await live.loadAcceptedExams(id, { f: recording });
    await live.loadAdmissionRoutes(id, { f: recording }); await live.loadApplyWindows(id, { f: recording }); await live.loadOfferedCourses(id, { f: recording }); await live.readTrust(id).catch(() => null);
    }
  }
  process.stderr.write(`recorded ${Object.keys(seen).length} answers, ${payload.colleges.length} colleges, ${payload.courses!.length} courses, ${payload.girls!.length} girls' rows\n`);
  process.stdout.write(JSON.stringify({ payload, seen }));
}
void main();
