// Reads today's live data for the preview colleges once, in CI, read only, so the preview works with no server.
// Run: npx vite-node scripts/preview-onepage/record.ts > scripts/preview-onepage/recorded.json
import type { LivePayload } from '../../src/lib/live';
import { GROUPS, IDS, keyOf, STUDENT } from './shared';

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(), key: () => null, get length() { return mem.size; },
} as Storage;
const seen: Record<string, unknown> = {};
const real = globalThis.fetch;
const recording: typeof fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  const res = await real(input, init);
  const text = await res.clone().text();
  if (res.ok) { try { seen[keyOf(url)] = JSON.parse(text); } catch { /* not JSON */ } }
  else process.stderr.write(`${res.status} ${url.slice(0, 160)}\n`);
  return res;
};

async function main() {
  const live = await import('../../src/lib/live');
  const { collegeById, reindex } = await import('../../src/lib/data');
  // Read as the separate pages they are on the server.
  const { setGroups } = await import('../../src/lib/sections');
  setGroups(null); reindex();
  let all: LivePayload | null = null;
  // The app reads only the routes of the student's own section, so read once for each section and put them together.
  for (const s of new Set(GROUPS.flatMap((g) => g.pages.map(([x]) => x)))) {
    const p = await live.fetchLive(STUDENT[s].p, real);
    if (!all) { all = p; continue; }
    const had = new Set(all.colleges.map((c) => c.id)), routes = new Set(all.routes.map((r) => r.name));
    all.colleges.push(...p.colleges.filter((c) => !had.has(c.id)));
    all.cutoffs.push(...p.cutoffs.filter((c) => !routes.has(c.r)));
    all.courses = [...(all.courses ?? []), ...(p.courses ?? []).filter((c) => !routes.has(c.r))];
    all.routes.push(...p.routes.filter((r) => !routes.has(r.name)));
  }
  const payload = all!;
  delete payload.girls;
  // Course lists are only needed for the colleges shown.
  payload.courses = (payload.courses ?? []).filter((c) => IDS.includes(c.c));
  for (const id of IDS) collegeById.delete(id);
  for (let i = 0; i < IDS.length; i += 9) await live.ensureColleges(IDS.slice(i, i + 9), real);
  payload.colleges = [...payload.colleges.filter((c) => !IDS.includes(c.id)), ...IDS.map((id) => collegeById.get(id)!).filter(Boolean)];
  for (const id of IDS) {
    for (const rpc of ['college_facts', 'college_trust', 'college_course_list', 'college_exam_list', 'college_admission_routes', 'college_application_dates', 'college_affiliates']) {
      await recording(`${live.LIVE_URL}/rpc/${rpc}?cid=${id}`, { headers: { apikey: live.LIVE_KEY, Accept: 'application/json' } });
    }
    await live.fetchCollegeCourses(id, STUDENT.Engineering.p, recording);
  }
  process.stderr.write(`recorded ${Object.keys(seen).length} answers, ${payload.colleges.length} colleges, ${IDS.filter((id) => payload.colleges.some((c) => c.id === id)).length} of ${IDS.length} shown pages\n`);
  process.stdout.write(JSON.stringify({ at: new Date().toISOString(), payload, seen }));
}
void main();
