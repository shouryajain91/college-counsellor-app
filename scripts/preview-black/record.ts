// Reads live data for the preview's students once, in CI, so the page shows real cutoffs and fees with no server.
import { STUDENTS } from '../preview-guide/students';
import type { Profile } from '../../src/lib/types';
import type { LivePayload } from '../../src/lib/live';

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, get length() { return mem.size; } } as Storage;
const seen: Record<string, unknown> = {}, real = globalThis.fetch;
export const keyOf = (url: string) => url.replace(/year=gte\.\d{4}/g, 'year=gte.Y');
const recording: typeof fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input), res = await real(input, init), text = await res.clone().text();
  if (res.ok) { try { seen[keyOf(url)] = JSON.parse(/\/cutoffs\?/.test(url) ? text.replace(/"year":2027/g, '"year":2026') : text); } catch { /* not JSON */ } }
  return res;
};
async function main() {
  const live = await import('../../src/lib/live');
  const { readTrust } = live, up = (...e: string[]) => Object.fromEntries(e.map((x) => [x, { status: 'upcoming' as const }]));
  const first = STUDENTS[0].profile, want: Profile[] = [
    { ...first, scores: up('JEE Main', 'JEE Advanced', 'MET', 'KCET', 'COMEDK', 'VITEEE', 'SRMJEEE', 'BITSAT') }, { ...first, category: 'OBC', scores: up('JEE Main', 'MET') },
    { ...first, stream: 'Medical', scores: up('NEET UG') }, { ...first, stream: 'Law', scores: up('CLAT', 'AILET') }];
  const all: LivePayload[] = []; for (const p of want) all.push(await live.fetchLive(p, real));
  const by = <T>(l: T[][], k: (x: T) => string) => [...new Map(l.flat().map((x) => [k(x), x])).values()];
  const payload = { ...all[0], colleges: by(all.map((x) => x.colleges), (c) => String(c.id)), routes: by(all.map((x) => x.routes), (r) => r.name),
    cutoffs: by(all.map((x) => x.cutoffs), (r) => [r.c, r.r, r.k, r.q].join('|')), courses: by(all.map((x) => x.courses ?? []), (r) => [r.c, r.r, r.k, r.q, r.n].join('|')) };
  // On 1 Jan 2027 the nightly data read stamped last year's JoSAA ranks as 2027. The preview says the year they are really from.
  payload.routes = payload.routes.map((r) => (/^JoSAA/.test(r.name) && r.year === 2027 ? { ...r, year: 2026 } : r));
  live.applyLive(payload);
  globalThis.fetch = recording;
  // Every college a student can tap on the map, in each of its preferences, has its exams; the ones named first have their whole page.
  const map = await import('../../src/lib/collegeMap'), { hereFor } = { hereFor: (p: Profile) => { const pool = map.mapPool(p), l = map.lenses(p, pool).map((x) => x.k), first = map.firstNames(p, pool); return { first, rest: [1, 2].flatMap((n) => map.firstNames(p, pool, [], n)).concat(l.flatMap((k) => Object.values(map.relight(p, pool, map.seat(pool, first), [k])))) }; } };
  const jobs: (() => Promise<unknown>)[] = [], full = new Set<string>(), some = new Set<string>(), away = Object.keys((await import('../../src/data/abroad.json')).default.routes).map((id) => `${id}|Engineering`);
  // One page can hold several records, one for each section: read the one each student sees.
  const { setSection } = await import('../../src/lib/sections'), { reindex } = await import('../../src/lib/data'), { streamOf } = await import('../../src/lib/streams');
  const key = (id: number) => `${id}|${now}`, at2 = (k: string, f: (id: number) => Promise<unknown>) => () => { const [id, stream] = k.split('|'); setSection(stream); return f(Number(id)); };
  let now = '';
  for (const st of STUDENTS) {
    now = streamOf(st.profile); setSection(now); reindex();
    const { first, rest } = hereFor(st.profile);
    for (const id of [st.college, ...(st.also ?? []), ...first]) { full.add(key(id)); jobs.push(at2(key(id), (x) => live.loadCollegeCourses(x, st.profile, { f: recording }))); }
    rest.forEach((id) => some.add(key(id)));
  }
  for (const k of new Set([...full, ...some, ...away])) jobs.push(at2(k, (id) => live.loadAcceptedExams(id, { f: recording })));
  for (const k of full) jobs.push(at2(k, (id) => live.loadCollegeFacts(id, { f: recording })), at2(k, (id) => live.loadAdmissionRoutes(id, { f: recording })), at2(k, (id) => live.loadApplyWindows(id, { f: recording })), at2(k, (id) => live.loadOfferedCourses(id, { f: recording })), at2(k, (id) => readTrust(id).catch(() => null)));
  let at = 0; await Promise.all(Array.from({ length: 10 }, async () => { while (at < jobs.length) await jobs[at++]().catch(() => null); }));
  process.stderr.write(`${full.size} whole pages, ${some.size + away.length} more with their exams, ${jobs.length} reads\n`);
  process.stderr.write(`recorded ${Object.keys(seen).length} answers, ${payload.colleges.length} colleges, ${payload.cutoffs.length} cutoffs, ${payload.courses.length} courses\n`);
  process.stdout.write(JSON.stringify({ payload, seen }));
}
void main();
