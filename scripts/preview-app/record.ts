// Reads live data once, in CI, for the preview's made-up student and the colleges they would open, and saves every
// answer, so the preview page shows real college highlights with no server. Run: npx vite-node scripts/preview-app/record.ts
import { keyOf } from '../preview-college/shared';
import { DEMO, SHORTLIST } from './demo';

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
  const { matches } = await import('../../src/lib/why');
  const payload = await live.fetchLive(DEMO, recording);
  live.applyLive(payload);
  const ids = [...new Set([...SHORTLIST, ...matches(DEMO).slice(0, 25).map((m) => m.college.id)])];
  await live.ensureColleges(ids, recording);
  for (const id of ids) {
    await live.loadCollegeCourses(id, DEMO, { f: recording });
    await live.loadCollegeFacts(id, { f: recording });
    await live.loadAcceptedExams(id, { f: recording });
    await live.loadAdmissionRoutes(id, { f: recording });
    await live.loadApplyWindows(id, { f: recording });
    await live.loadOfferedCourses(id, { f: recording });
  }
  process.stderr.write(`recorded ${Object.keys(seen).length} answers for ${ids.length} colleges\n`);
  process.stdout.write(JSON.stringify({ at: new Date().toISOString(), payload, seen }));
}
void main();
