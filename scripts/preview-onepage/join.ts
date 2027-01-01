// What the server would answer once the pages are joined, worked out from today's separate answers. Nothing is written
// anywhere: this only lets the preview show the one page with real figures.
import { sectionRow, type LivePayload } from '../../src/lib/live';
import type { Dataset } from '../../src/lib/types';
import { GROUPS, keyOf, SAME_SCHEME, TO, type Group } from './shared';

type Row = Record<string, unknown>;
type Seen = Record<string, unknown>;
const norm = (x: unknown) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const at = (id: number) => TO.get(id) ?? id;
const gone = (id: number) => TO.has(id) && TO.get(id) !== id;
const arr = (x: unknown): Row[] => (Array.isArray(x) ? (x as Row[]) : []);
/** The page that stays first, then the others. */
const order = (g: Group) => [g.keep, ...g.pages.map(([, id]) => id).filter((id) => id !== g.keep)];
function once<T>(list: T[], key: (x: T) => string, merge?: (a: T, b: T) => T): T[] {
  const out = new Map<string, T>();
  for (const x of list) { const k = key(x), had = out.get(k); out.set(k, had && merge ? merge(had, x) : had ?? x); }
  return [...out.values()];
}
/** Two rows for one course: the official figure wins, and what one lacks comes from the other. */
function course(a: Row, b: Row): Row {
  const o = { ...a };
  if (a.s == null || (b.s != null && a.sc !== 'official' && b.sc === 'official')) for (const k of ['s', 'sy', 'sc', 'ss']) o[k] = b[k];
  if ((a.f == null && a.ft == null) || ((b.f != null || b.ft != null) && a.fc !== 'official' && b.fc === 'official')) for (const k of ['f', 'ft', 'fy', 'fv', 'fc', 'fs']) o[k] = b[k];
  return o;
}
const words = (...l: unknown[]) => [...new Set(l.flatMap((x) => (Array.isArray(x) ? (x as string[]) : [])))];
function route(a: Row, b: Row): Row {
  const progs = words(a.progs, b.progs);
  const exams = once([...arr(a.exams), ...arr(b.exams)], (x) => norm(x.db ?? x.e), (x, y) => { const p = words(x.p, y.p); return { ...x, p, np: p.length, allp: !!x.allp && !!y.allp }; });
  return { ...a, progs, nprogs: progs.length, exams, streams: words(a.streams, b.streams) };
}

export function joinedAnswer(seen: Seen, url: string): unknown {
  const cid = Number(/[?&]cid=(\d+)/.exec(url)?.[1] ?? /college_id=eq\.(\d+)/.exec(url)?.[1]);
  const g = GROUPS.find((x) => x.keep === cid);
  if (!g) return seen[keyOf(url)];
  // The student's own section's exams, steps and dates.
  const sec = /[?&]sec=([^&]+)/.exec(url)?.[1];
  if (sec) return seen[keyOf(url.replace(/&sec=[^&]+/, '').replace(/cid=\d+/, `cid=${g.pages.find(([s]) => s === decodeURIComponent(sec))![1]}`))];
  const all = order(g).map((id) => seen[keyOf(url.replace(/(cid=|college_id=eq\.)\d+/, `$1${id}`))]);
  if (/\/cutoffs\?/.test(url)) return all.flatMap(arr).map((r) => ({ ...r, college_id: g.keep }));
  if (/college_facts/.test(url)) {
    const f = all as ({ parts?: Row; usp?: string[]; site?: unknown } | undefined)[];
    return { parts: Object.assign({}, ...[...f].reverse().map((x) => x?.parts ?? {})), usp: words(...f.map((x) => x?.usp)), site: f.find((x) => x?.site)?.site };
  }
  if (/college_trust/.test(url)) {
    const t = all as (Row | undefined)[];
    return {
      naac: t.find((x) => x?.naac)?.naac, nba: once(t.flatMap((x) => arr(x?.nba)), (x) => `${norm(x.program)}${x.level}${x.till}`),
      fees: once(t.flatMap((x) => arr(x?.fees)), (x) => JSON.stringify([x.courses, x.quota, x.year, x.total, x.first])), hostel: once(t.flatMap((x) => arr(x?.hostel)), (x) => JSON.stringify([x.room, x.who, x.total, x.year])),
    };
  }
  if (/college_course_list/.test(url)) return once(all.flatMap(arr), (x) => `${norm(x.d)}|${norm(x.n)}`, course);
  if (/college_exam_list/.test(url)) return once(all.flatMap(arr), (x) => norm(x.e), (a, b) => ({ ...a, n: !!a.n && !!b.n, s: !!a.s && !!b.s }));
  if (/college_admission_routes/.test(url)) return once(all.flatMap(arr), (x) => String(x.id), route);
  return once(all.flatMap(arr), (x) => JSON.stringify(x));
}

const moved = <T extends { c: number }>(l: T[] | undefined): T[] => (l ?? []).map((x) => (gone(x.c) ? { ...x, c: at(x.c) } : x));
export function joinedData<T extends Pick<Dataset, 'colleges' | 'cutoffs'>>(d: T): T {
  return { ...d, colleges: d.colleges.filter((c) => !gone(c.id)).map((c) => (TO.has(c.id) ? { ...c } : c)), cutoffs: moved(d.cutoffs) };
}
export function joinedPayload(p: LivePayload, seen: Seen, base: string, kept: Dataset['cutoffs']): LivePayload {
  const sections = GROUPS.flatMap((g) => g.pages.flatMap(([s, id]) => {
    const c = p.colleges.find((x) => x.id === id), usp = (seen[`${base}/rpc/college_facts?cid=${id}`] as { usp?: string[] } | undefined)?.usp;
    const read = Object.entries(seen).filter(([k]) => k.includes(`/cutoffs?`) && k.includes(`college_id=eq.${id}&`)).flatMap(([, v]) => arr(v)).map((r) => String(r.route));
    const routes = [...new Set([...[...p.cutoffs, ...kept].filter((k) => k.c === id).map((k) => k.r), ...read])];
    return c ? [{ ...sectionRow(c, s, { usp, routes }), id: g.keep }] : [];
  }));
  const names = new Set<string>();
  const scholarships = p.scholarships.filter((x) => {
    const id = x.college_ids?.find((i) => TO.has(i));
    if (id == null) return true;
    if (SAME_SCHEME.includes(x.name)) return false;
    const k = `${at(id)}|${norm(x.name)}`;
    return !names.has(k) && !!names.add(k);
  }).map((x) => (x.college_ids?.some(gone) ? { ...x, college_ids: [...new Set(x.college_ids.map(at))] } : x));
  const nirf = p.nirf && once(p.nirf.map((r) => (gone(r.college_id) ? { ...r, college_id: at(r.college_id) } : r)), (r) => `${r.college_id}|${r.list}|${r.year}`);
  return { ...joinedData(p), courses: moved(p.courses), scholarships, ...(nirf ? { nirf } : {}), sections };
}
