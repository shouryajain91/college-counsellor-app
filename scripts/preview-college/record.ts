// Reads live data for the preview colleges once, in CI, and saves it so the preview page works with no server.
// Run: npx vite-node scripts/preview-college/record.ts > scripts/preview-college/recorded.json
import { COLLEGES, DEMO, keyOf, STUDENTS } from './shared';
import sites from './sites.json';

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(), key: () => null, get length() { return mem.size; },
} as Storage;

const seen: Record<string, unknown> = {};
const realFetch = globalThis.fetch;
const recording: typeof fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  const res = await realFetch(input, init);
  const text = await res.clone().text();
  if (res.ok) { try { seen[keyOf(url)] = JSON.parse(text); } catch { /* not JSON */ } }
  return res;
};

async function main() {
  const live = await import('../../src/lib/live');
  const payload = await live.fetchLive(DEMO, realFetch);
  live.applyLive(payload);
  globalThis.fetch = recording;
  const ids = COLLEGES.map(([id]) => id);
  // The app opens with a small bundled copy; read these colleges afresh, a few at a time, so their fees are today's.
  const { collegeById, data } = await import('../../src/lib/data');
  for (let i = 0; i < COLLEGES.length; i += 9) {
    const some = COLLEGES.slice(i, i + 9).map(([id]) => id);
    data.colleges = data.colleges.filter((c) => !some.includes(c.id));
    for (const id of some) collegeById.delete(id);
    await live.ensureColleges(some, recording);
  }
  for (const id of ids) {
    await live.loadCollegeCourses(id, DEMO, { f: recording });
    await live.loadCollegeFacts(id, { f: recording });
    await live.loadAcceptedExams(id, { f: recording });
    await live.loadAdmissionRoutes(id, { f: recording });
    await live.loadApplyWindows(id, { f: recording });
    await live.loadOfferedCourses(id, { f: recording });
  }
  for (const [, , p, id] of STUDENTS) if (p.category !== DEMO.category) await live.loadCollegeCourses(id, p, { f: recording });
  // Checked official sites that are not in the live answers yet: added so the preview shows the link.
  for (const [k, v] of Object.entries(seen)) {
    const id = /rpc\/college_facts\?cid=(\d+)/.exec(k)?.[1];
    const site = id ? (sites as Record<string, unknown>)[id] : undefined;
    if (site && v && typeof v === 'object') seen[k] = { ...(v as object), site };
  }
  process.stderr.write(`recorded ${Object.keys(seen).length} answers, ${payload.colleges.length} colleges\n`);
  process.stdout.write(JSON.stringify({ at: new Date().toISOString(), payload, seen }));
}
void main();
