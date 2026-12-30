// Reads live data for the preview's students once, in CI, so the page shows real cutoffs and fees with no server.
import { STUDENTS } from './students';
import type { Profile } from '../../src/lib/types';
import type { LivePayload } from '../../src/lib/live';

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, get length() { return mem.size; } } as Storage;
const seen: Record<string, unknown> = {}, real = globalThis.fetch;
export const keyOf = (url: string) => url.replace(/year=gte\.\d{4}/g, 'year=gte.Y');
const recording: typeof fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input), res = await real(input, init), text = await res.clone().text();
  if (res.ok) { try { seen[keyOf(url)] = JSON.parse(text); } catch { /* not JSON */ } }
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
  live.applyLive(payload);
  globalThis.fetch = recording;
  for (const st of STUDENTS) for (const id of [st.college, ...(st.also ?? [])]) {
    await live.loadCollegeCourses(id, st.profile, { f: recording }); await live.loadCollegeFacts(id, { f: recording }); await live.loadAcceptedExams(id, { f: recording });
    await live.loadAdmissionRoutes(id, { f: recording }); await live.loadApplyWindows(id, { f: recording }); await live.loadOfferedCourses(id, { f: recording }); await readTrust(id).catch(() => null);
  }
  process.stderr.write(`recorded ${Object.keys(seen).length} answers, ${payload.colleges.length} colleges, ${payload.cutoffs.length} cutoffs, ${payload.courses.length} courses\n`);
  process.stdout.write(JSON.stringify({ payload, seen }));
}
void main();
