// One page for a college that teaches in more than one section (Engineering, Commerce, Law...). college-finder keeps one
// record per section, and each record's fee, salary, cutoffs and exams are that section's own. The app shows them as one
// college: its name and place come from the page that stays, and every figure comes from the record of the student's own
// section, so a B.Com student never sees the B.Tech fee. What is the college's as a whole (approvals, national ranks,
// course list, scholarships) is put together from all of them. Nothing on the server changes.
// src/data/sections.json: pages: the page that stays -> each section's record. schemes: a scholarship stored a second time
// under another name -> the one that is shown. names and places: where the page that stays has its name in capitals or with a
// street address in it, the record (or the words) the name, or the town, is taken from. states: GGSIPU colleges outside Delhi.
import raw from '../data/sections.json';
import type { College, Scholarship } from './types';

type Pages = Record<string, Record<string, number>>;
let groups = new Map<number, Record<string, number>>();
const homeOf = new Map<number, number>();
let schemes: Record<string, number> = {};
let now: string | null = null;
const NAMES = raw.names as unknown as Record<string, number | string>, PLACES = raw.places as unknown as Record<string, number>;

const STATES = raw.states as unknown as Record<string, string>;
/** GGSIPU keeps its home seats for Delhi students at its colleges in Haryana and Uttar Pradesh too, so the server calls them
 *  Delhi colleges. The app shows the state the campus is in, and keeps Delhi as the state the home seats go by. */
export function realState(c: College): void { const s = STATES[String(c.id)]; if (s) { c.state = s; c.seat = 'Delhi'; } }
/** The state whose students get a college's home-state seats. */
export const seatState = (c: Pick<College, 'state' | 'seat'>): string => c.seat ?? c.state;

/** Puts a set of joined colleges in use. None: every record is a page of its own, as before. */
export function setGroups(pages: Pages | null, same: Record<string, number> = {}): void {
  groups = new Map(Object.entries(pages ?? {}).map(([k, v]) => [Number(k), v]));
  homeOf.clear();
  for (const [h, by] of groups) for (const id of Object.values(by)) homeOf.set(id, h);
  schemes = pages ? same : {};
}
export const bundledGroups = (): void => setGroups(raw.pages as unknown as Pages, raw.schemes as unknown as Record<string, number>);
bundledGroups();

/** The student's section changed. True when what is shown has to be put together again. */
export function setSection(stream: string | null): boolean {
  if (stream === now) return false;
  now = stream;
  return groups.size > 0;
}

const values = (h: number) => [...new Set(Object.values(groups.get(h) ?? {}))];
/** The college's one page, for any of its records. */
export const homeId = (id: number): number => homeOf.get(id) ?? id;
/** True when this one page covers the section. */
export const hasSection = (id: number, stream: string): boolean => groups.get(homeId(id))?.[stream] != null;
/** Every section on a college's one page; none for a college with one section. */
export const sectionsOf = (id: number): string[] => Object.keys(groups.get(homeId(id)) ?? {});
/** The student's own section here, when the page covers several and theirs is one of them. */
export const mySection = (id: number): string | null => (now && hasSection(id, now) ? now : null);
/** The record the student's own figures are read from: their section's, else the page that stays. */
export const sectionPage = (id: number): number => { const h = homeOf.get(id); if (h == null) return id; const g = groups.get(h); return (g && now ? g[now] : undefined) ?? h; };
/** All the college's records, the student's own section's first and then the page that stays. */
export const pagesOf = (id: number): number[] => { const h = homeOf.get(id); if (h == null) return [id]; return [...new Set([sectionPage(h), h, ...values(h)])]; };
/** The records whose cutoffs count for this student: their section's alone, or all of them when it isn't taught here. */
export const cutoffPages = (id: number): number[] => (mySection(id) ? [sectionPage(id)] : pagesOf(id));
const counts = (page: number): boolean => !mySection(page) || sectionPage(page) === page;

// ---- the separate records and the one page made of them ------------------------------------------------------------
// The data the app shows (data.colleges and the rest) holds the joined colleges. The records they were made of stay behind
// it, so a change of section, or fresh data from the server, puts the page together again from the originals.

const behind = new WeakMap<object, { raw: unknown[]; n: number }>();
const madeFrom = new WeakMap<object, object>();
const records = new Map<number, College>();

/** The separate records behind a list that is shown. */
export function recordsIn<T extends object>(list: T[]): T[] {
  const b = behind.get(list) as { raw: T[]; n: number } | undefined, own = (x: T) => (madeFrom.get(x) as T | undefined) ?? x;
  if (b && list.length >= b.n) return list.length === b.n ? b.raw : [...b.raw, ...list.slice(b.n).map(own)];
  return list.some((x) => madeFrom.has(x)) ? list.map(own) : list;
}
function shown<T extends object>(out: T[], of: T[]): T[] {
  if (out.length === of.length && out.every((x, i) => x === of[i])) return of;
  behind.set(out, { raw: of, n: out.length });
  return out;
}
const made = <T extends object>(x: T, of: T): T => { madeFrom.set(x, of); return x; };

const bare = ({ feeConf: _a, feeYears: _b, feeSrc: _c, feeNote: _d, tuitionYear: _e, ...c }: College): College => ({ ...c, fee4yLakh: null, salaryLpa: null, placementPct: null, nirf: null, nirfBand: null });
/** The one college: named and placed as the page that stays, with the figures of the student's own section. */
function oneCollege(h: number): College {
  const all = pagesOf(h).map((id) => records.get(id)).filter((c): c is College => !!c), keep = records.get(h) ?? all[0];
  // A section whose own record isn't on the phone has no figures yet: never another section's in their place.
  const mine = records.get(sectionPage(h)) ?? (mySection(h) ? bare(keep) : keep);
  const first = <K extends keyof College>(k: K) => [keep, ...all].find((c) => c[k] != null && c[k] !== '')?.[k] ?? keep[k];
  const called = NAMES[String(h)], town = records.get(PLACES[String(h)])?.city;
  const name = typeof called === 'string' ? called : records.get(called)?.name ?? keep.name, kind = [keep, ...all].find((c) => c.kind && c.kind !== 'Other')?.kind ?? keep.kind;
  const c: College = { ...mine, id: h, name, city: town || first('city'), state: first('state'), ownership: first('ownership'), kind };
  const own = first('own');
  if (own) c.own = own;
  return made(c, keep);
}
export function collegesShown(list: College[]): College[] {
  const of = recordsIn(list), done = new Set<number>(), out: College[] = [];
  for (const c of of) if (homeOf.has(c.id)) records.set(c.id, c);
  const here = new Set(of.map((c) => c.id));
  for (const c of of) {
    const h = homeOf.get(c.id);
    if (h == null) { out.push(c); continue; }
    // In the student's own section's place in the list, so lists of colleges with no rank keep their order.
    if (done.has(h) || (here.has(sectionPage(h)) && sectionPage(h) !== c.id)) continue;
    done.add(h); out.push(oneCollege(h));
  }
  return shown(out, of);
}
/** Cutoffs and courses on the one page: the student's own section's. A B.Com student is never shown the B.Tech ones. */
export function rowsShown<T extends { c: number }>(list: T[]): T[] {
  const of = recordsIn(list);
  return shown(of.flatMap((x) => { const h = homeOf.get(x.c); return h == null ? [x] : !counts(x.c) ? [] : h === x.c ? [x] : [made({ ...x, c: h }, x)]; }), of);
}

/** The scholarship shown for one that is stored twice. */
export const schemeId = (id: number): number => schemes[String(id)] ?? id;
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const ENGINEERING = /\bb\.?\s?tech\b|\bJEE\b|\bPCM\b|engineering|\bCSE\b|\bECE\b/i;
/** Read on the engineering record alone, a level that names B.Tech branches or PCM marks is not for a student of another section. */
function forMine(s: Scholarship, page: number): Scholarship | null {
  const g = groups.get(homeId(page));
  if (!g || !mySection(page) || now === 'Engineering' || g.Engineering !== page || sectionPage(page) === page) return s;
  const all = /\bb\.?\s?tech\b/i.test(s.name);
  const tiers = all ? [] : s.tiers.filter((t) => !ENGINEERING.test([t.label, ...t.conds.filter((c) => c[0] === 'course' || c[0] === 'class12_pcm_pct').map((c) => `${c[0] === 'course' ? c[4] ?? '' : 'PCM'}`)].join(' ')));
  return tiers.length === s.tiers.length ? s : tiers.length ? made({ ...s, tiers }, s) : null;
}
/** Each college's own scholarships once, whichever of its records they were read on. */
export function schemesShown(list: Scholarship[]): Scholarship[] {
  const of = recordsIn(list), ids = new Set(of.map((s) => s.id)), best = new Map<string, number>();
  const key = (s: Scholarship) => { const h = s.level === 'college' && s.college_ids?.length === 1 ? homeOf.get(s.college_ids[0]) : undefined; return h == null ? null : `${h}|${squash(s.name)}`; };
  const at = new Set(of.map((s) => `${s.college_ids?.[0]}|${key(s)}`)), second = (s: Scholarship) => schemeId(s.id) !== s.id && ids.has(schemeId(s.id));
  // The first one stored stays, so a saved scholarship keeps its place when the same one is read again on another record.
  for (const s of of) { const k = key(s); if (k && !second(s) && (best.get(k) ?? Infinity) > s.id) best.set(k, s.id); }
  const out = of.flatMap((s) => {
    const k = key(s);
    if (!k) return [s];
    if (second(s) || best.get(k) !== s.id) return [];
    const page = s.college_ids![0], h = homeId(page);
    // Read on the student's own record too: then it is theirs as it stands.
    const mine = at.has(`${sectionPage(page)}|${k}`) ? s : forMine(s, page);
    return !mine ? [] : h === page ? [mine] : [made({ ...mine, college_ids: [h] }, s)];
  });
  return shown(out, of);
}

/** The name the server knows the student's own section by (alerts, links): its records are still one per section. */
export const nameOnServer = (c: Pick<College, 'id' | 'name'>): string => records.get(sectionPage(c.id))?.name ?? c.name;
/** Every name the college's records go by, for search and links. */
export const namesOf = (id: number): string[] => (homeOf.has(id) ? [...new Set(pagesOf(id).map((x) => records.get(x)?.name).filter((n): n is string => !!n))] : []);
