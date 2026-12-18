// Reads live data for the preview colleges once, in CI, and saves it so the preview page works with no server.
// Run: npx vite-node scripts/preview-college/record.ts > scripts/preview-college/recorded.json
import { COLLEGES, DEMO, keyOf } from './shared';

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(), key: () => null, get length() { return mem.size; },
} as Storage;

const seen: Record<string, unknown> = {};
const rawFetch = globalThis.fetch;
// The app's public key can't read exams.streams yet (the live app's own refresh is refused for it), so the preview
// reads exams without that column; exams then fall back to the streams the app files them under itself.
const realFetch: typeof fetch = (input, init) =>
  rawFetch(typeof input === 'string' ? input.replace(/(exams\?select=[^&]*),streams/, '$1') : input, init);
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
  await live.ensureColleges(ids, recording);
  for (const id of ids) {
    await live.loadCollegeCourses(id, DEMO, { f: recording });
    await live.loadCollegeFacts(id, { f: recording });
    await live.loadAcceptedExams(id, { f: recording });
    await live.loadAdmissionRoutes(id, { f: recording });
    await live.loadApplyWindows(id, { f: recording });
    await live.loadOfferedCourses(id, { f: recording });
  }
  process.stderr.write(`recorded ${Object.keys(seen).length} answers, ${payload.colleges.length} colleges\n`);
  process.stdout.write(JSON.stringify({ at: new Date().toISOString(), payload, seen }));
}
void main();
