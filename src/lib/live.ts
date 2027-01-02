// Live data from the college-finder database (Supabase), read-only.
// The publishable key is meant to ship inside apps: the database's access rules only let it read
// public reference columns of colleges, cutoffs, exams and scholarships, and nothing about students.
import type { KindRule, Owner } from './types';
import type { AcceptedExam } from './accepted';
import { parseRoutes, type AdmissionRoute } from './howIn';
import { resetNirf, setLiveNirf, type NirfRow } from './nirf';
import { useSyncExternalStore } from 'react';
import { bundled, collegeById, data, EXAM_INPUTS, reindex, setCollegeCourses, stateName } from './data';
import { headlinePattern, routeInStream, setListedStreams, streamOf } from './streams';
import type { About, Awards, CalEvent, Category, College, Coverage, FeeConf, Cond, Course, Cutoff, Exam, HowTo, Profile, Round, Route, Scholarship, Tier, Unit } from './types';
import { isUrl } from './sources';
import { setLiveFacts, type Entry } from './info';
import { collegesShown, cutoffPages, homeId, pagesOf, recordsIn, rowsShown, sectionPage } from './sections';
import { routesOfExam, setLiveOverview, type ExamOverview, type OverviewCollege } from './examInfo';

export const LIVE_URL = 'https://usubowynpmomnllpubok.supabase.co/rest/v1';
export const LIVE_KEY = 'sb_publishable_clPCm08CwBXEgfj-mO3xBg_J-T2us8f';
// v6 (26 Dec): a copy saved before build 91 had no scheme links, and a copy before this build no college coverage.
// v8 (29 Dec): a copy saved before the scholarship dates, steps, counts and plain lines went live has none of them.
const CACHE_KEY = 'cc-live-v10';
const MAX_AGE_MS = 24 * 3600 * 1000;
const PAGE = 1000;
const CATS: Category[] = ['OPEN', 'OBC', 'SC', 'ST', 'EWS'];

export interface LivePayload {
  routesKey: string;
  colleges: College[];
  routes: Route[];
  cutoffs: Cutoff[];
  /** Each course's own closing, so the app can name the exact course behind every number. */
  courses?: Course[];
  /** Seats kept for girls (lib/edge.ts), read only for a girl. */
  girls?: Course[];
  exams: Exam[];
  scholarships: Scholarship[];
  events?: CalEvent[];
  /** NIRF ranks per list (nirf_ranks). Optional: an older saved copy, or a server without the table, keeps the bundled ranks. */
  nirf?: NirfRow[];
}
interface Cached { at: string; payload: LivePayload }

type Fetch = typeof fetch;

// ---- status that screens can show -------------------------------------------------------------

/**
 * version: the whole data set changed (the app redraws the screen). courses: one college's course list arrived; only the
 * screens that read it redraw, because redrawing the whole screen would make the college page ask again, for ever.
 */
export interface LiveStatus { source: 'live' | 'sample'; at: string | null; loading: boolean; version: number; courses: number }
let status: LiveStatus = { source: 'sample', at: null, loading: false, version: 0, courses: 0 };
/** Which saved course lists are already in the app's data, by when they were read. Cleared when new live data replaces it. */
const coursesApplied = new Map<string, string>();
const listeners = new Set<() => void>();
function setStatus(s: Partial<LiveStatus>) {
  status = { ...status, ...s };
  listeners.forEach((l) => l());
}
export const getLiveStatus = () => status;
export function useLiveStatus(): LiveStatus {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getLiveStatus, getLiveStatus);
}

// ---- small helpers ----------------------------------------------------------------------------

/** Counselling routes that the student's exams feed, within their stream. */
export function routesFor(profile: Profile | null): string[] {
  if (!profile) return [];
  const stream = streamOf(profile);
  const out = new Set<string>();
  for (const e of EXAM_INPUTS) if (profile.scores[e.exam]) e.routes.filter((r) => routeInStream(r, stream)).forEach((r) => out.add(r));
  return [...out].sort();
}
export const routesKeyFor = (profile: Profile | null) => `${routesFor(profile).join(';')}#${profile?.category ?? 'OPEN'}${profile?.gender === 'female' ? '#girls' : ''}`;

function unitOf(u: string): Unit | null {
  if (u === 'rank' || u === 'pct' || u === 'mark') return u;
  if (u === 'score390' || u === 'score:390') return 'score390';
  if (u === 'score250' || u === 'score:250') return 'score250';
  if (u === 'score400' || u === 'score:400') return 'score400';
  return null;
}

export function kindOf(name: string): string {
  if (/All India Institute of Medical Sciences|^AIIMS\b/i.test(name)) return 'AIIMS';
  if (/Medical|Dental|Health Sciences/i.test(name) && /\bGovernment\b|\bGovt\.?\b|^GMC\b/i.test(name)) return 'Government';
  if (/National Institute of Design/i.test(name)) return 'NID';
  if (/National Institute of Fashion Technology|^NIFT\b/i.test(name)) return 'NIFT';
  if (/National Law (University|School)|NALSAR|Law University|University of Law/i.test(name)) return 'NLU';
  if (/Indian Institute of Science Education/i.test(name)) return 'IISER';
  if (/^Indian Institute of Science\b/i.test(name)) return 'IISc';
  if (/Indian Institute of Technology/.test(name)) return 'IIT';
  if (/National Institute of Technology/.test(name)) return 'NIT';
  if (/Indian Institute of Information Technology|Information Technology Design/.test(name)) return 'IIIT';
  if (/University|Institute|College/.test(name) && /Deemed|Private|Vidyapeeth|Amity|Manipal|Symbiosis/.test(name)) return 'Private';
  return 'Other';
}

const round2 = (n: number) => Math.round(n * 100) / 100;
function median(v: number[]) {
  const s = [...v].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : round2((s[mid - 1] + s[mid]) / 2);
}

async function getJson<T>(f: Fetch, path: string, signal?: AbortSignal): Promise<T> {
  const res = await f(`${LIVE_URL}/${path}`, { headers: { apikey: LIVE_KEY, Accept: 'application/json' }, signal });
  if (!res.ok) throw new Error(`college-finder answered ${res.status}`);
  return (await res.json()) as T;
}
async function getAll<T>(f: Fetch, path: string, signal?: AbortSignal): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await getJson<T[]>(f, `${path}&limit=${PAGE}&offset=${offset}`, signal);
    out.push(...page);
    if (page.length < PAGE) return out;
    if (offset > 200 * PAGE) throw new Error('too many rows');
  }
}
const q = (s: string) => encodeURIComponent(s);
const inList = (vals: (string | number)[]) => `in.(${vals.map((v) => (typeof v === 'number' ? v : `"${String(v).replace(/"/g, '')}"`)).join(',')})`;

// ---- shaping rows into the app's format -------------------------------------------------------

export interface CutoffRow { route: string; college_id: number; program: string | null; quota: string | null; category: string; closing: number | string | null; unit: string; /** Set only on rows older than the route's latest year. */ year?: number }

/** Rolls up program-level rows into one row per college, route, category and quota.
 *  The headline closing (s) is the stream's headline programme: Computer Science, BA LLB, B.Com (Hons)… */
export function aggregateCutoffs(rows: CutoffRow[]): Cutoff[] {
  const groups = new Map<string, { c: number; r: string; k: Category; q: 'A' | 'H' | 'O'; unit: Unit; all: number[]; cse: number[]; y?: number }>();
  for (const row of rows) {
    const unit = unitOf(row.unit);
    const k = row.category.split('|')[0] as Category;
    const quota = (row.quota ?? 'A') as 'A' | 'H' | 'O';
    const v = Number(row.closing);
    if (!unit || !CATS.includes(k) || !['A', 'H', 'O'].includes(quota) || !Number.isFinite(v) || v <= 0) continue;
    const key = `${row.college_id}|${row.route}|${k}|${quota}`;
    let g = groups.get(key);
    if (!g) { g = { c: row.college_id, r: row.route, k, q: quota, unit, all: [], cse: [], ...(row.year ? { y: row.year } : {}) }; groups.set(key, g); }
    g.all.push(v);
    if (headlinePattern(row.route)?.test(row.program ?? '')) g.cse.push(v);
  }
  return [...groups.values()].map((g) => {
    // For ranks a bigger closing is easier to get; for percentiles, marks and scores a smaller one is.
    const lenient = g.unit === 'rank' ? Math.max : Math.min;
    // a rank is a whole number: the median of two branches can end in .5 ("13,41,655.5", 26 Dec 2026)
    const mid = median(g.all);
    return { c: g.c, r: g.r, k: g.k, q: g.q, a: lenient(...g.all), m: g.unit === 'rank' ? Math.round(mid) : mid, s: g.cse.length ? lenient(...g.cse) : null, ...(g.y ? { y: g.y } : {}) };
  });
}

/** Keeps each route's latest year for each quota: a quota missing from the newest year falls back to its own latest. */
export function latestPerQuota<T extends { route: string; quota: string | null; year: number }>(rows: T[]): T[] {
  const key = (r: T) => `${r.route}|${r.quota ?? 'A'}`;
  const latest = new Map<string, number>();
  for (const r of rows) latest.set(key(r), Math.max(latest.get(key(r)) ?? 0, r.year));
  return rows.filter((r) => r.year === latest.get(key(r)));
}

/** Program-level rows as courses (category and quota tidied the same way as the roll-up). */
export function toCourses(rows: CutoffRow[]): Course[] {
  const out: Course[] = [];
  const seen = new Map<string, Course>();
  for (const row of rows) {
    const unit = unitOf(row.unit);
    const k = row.category.split('|')[0] as Category;
    const quota = (row.quota ?? 'A') as 'A' | 'H' | 'O';
    const v = Number(row.closing);
    if (!unit || !row.program || !CATS.includes(k) || !['A', 'H', 'O'].includes(quota) || !Number.isFinite(v) || v <= 0) continue;
    const key = `${row.college_id}|${row.route}|${k}|${quota}|${row.program}`;
    const prev = seen.get(key);
    // The same course listed twice (sub-quotas): keep the easier closing, as the roll-up does.
    if (prev) { prev.v = unit === 'rank' ? Math.max(prev.v, v) : Math.min(prev.v, v); continue; }
    const c: Course = { c: row.college_id, r: row.route, k, q: quota, n: row.program.trim(), v };
    seen.set(key, c);
    out.push(c);
  }
  return out;
}

interface CollegeRow {
  id: number; name: string; city: string | null; state: string | null; tier: string | null; nirf: string | null; nirf_rank: number | null;
  median_salary_lpa: number | string | null; placement_pct: number | string | null; fee_4yr_lakh: number | string | null;
}
// The server does not share ownership; keep what the bundled list knows (government medical colleges, design and law schools).
const ownershipOf = new Map(bundled.colleges.filter((c) => c.ownership).map((c) => [c.id, c.ownership]));
const bundledById = new Map(bundled.colleges.map((c) => [c.id, c]));
const n = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
export function toCollege(r: CollegeRow): College {
  const name = (r.name ?? '').replace(/\s+/g, ' ').replace(/`/g, "'").trim();
  const band = /(\d+)\s*-\s*(\d+)/.exec(r.nirf ?? '');
  const pl = n(r.placement_pct);
  return {
    id: r.id, name, city: r.city ?? '', state: stateName(r.state ?? ''), tier: r.tier ?? '',
    nirf: n(r.nirf_rank), nirfBand: band ? `${band[1]}-${band[2]}` : null,
    salaryLpa: n(r.median_salary_lpa), placementPct: pl == null ? null : Math.min(100, pl),
    fee4yLakh: n(r.fee_4yr_lakh), ownership: ownershipOf.get(r.id) ?? null, kind: kindOf(name),
  };
}

interface OwnRow { own: string; tech: boolean | null; ids: number[] }
/** Who runs each college (College.own), kept on the server as one row for each kind with its colleges. */
export function applyOwn(colleges: College[], rows: OwnRow[]): void {
  const byId = new Map(colleges.map((c) => [c.id, c]));
  for (const r of rows) {
    if (!/^[CGSAPU]$/.test(r.own ?? '') || !Array.isArray(r.ids)) continue;
    for (const id of r.ids) { const c = byId.get(id); if (c) { c.own = r.own as Owner; if (r.tech) c.tech = true; } }
  }
}
/** The quality tests each college meets (College.q), one row for each test with its colleges. */
export function applyQuality(colleges: College[], rows: { q: string; ids: number[] }[]): void {
  const byId = new Map(colleges.map((c) => [c.id, c]));
  for (const r of rows) {
    if (!/^[a-z]$/.test(r.q ?? '') || !Array.isArray(r.ids)) continue;
    for (const id of r.ids) { const c = byId.get(id); if (c && !c.q?.includes(r.q)) c.q = (c.q ?? '') + r.q; }
  }
}
/** Optional: without it, a scheme that asks for a NAAC grade says to check. */
export async function addQuality(f: Fetch, colleges: College[], signal?: AbortSignal) {
  try {
    applyQuality(colleges, await getAll<{ q: string; ids: number[] }>(f, 'college_quality_groups?select=q,ids&order=q', signal));
  } catch (err) {
    if (signal?.aborted) throw err;
    for (const c of colleges) { const b = bundledById.get(c.id); if (b?.q) c.q = b.q; }
  }
}
/** Optional: without it, colleges keep the kind the bundled list gives them. */
export async function addOwn(f: Fetch, colleges: College[], signal?: AbortSignal) {
  try {
    applyOwn(colleges, await getAll<OwnRow>(f, 'college_own_groups?select=own,tech,ids&order=own,tech', signal));
  } catch (err) {
    if (signal?.aborted) throw err;
    for (const c of colleges) { const b = bundledById.get(c.id); if (b?.own) c.own = b.own; if (b?.tech) c.tech = true; }
  }
}

/** Fee labels kept beside each college: how sure the fee is, the years it covers, where it comes from, and, for
 *  colleges with no published fee, an estimate from similar colleges (kept apart so it is never shown as a fact). */
export interface FeeRow {
  id: number; fee_est_lakh?: number | string | null; fee_conf?: string | null; fee_years?: number | string | null;
  fee_source?: string | null; fee_note?: string | null; tuition_per_year?: number | string | null;
}
const FEE_CONF: Record<string, FeeConf> = { official: 'official', 'proxy-high': 'listed', 'proxy-low': 'estimate' };
const plain = (s: string | null | undefined, max: number) => {
  const t = (s ?? '').replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim();
  return t ? (t.length > max ? `${t.slice(0, max - 1).trim()}…` : t) : undefined;
};
/** Adds fee labels to colleges in place. An estimate fills in only where the college has no fee of its own. */
export function applyFees(colleges: College[], rows: FeeRow[]): void {
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const c of colleges) {
    const r = byId.get(c.id);
    if (!r) continue;
    const est = n(r.fee_est_lakh);
    let conf: FeeConf | undefined = r.fee_conf ? FEE_CONF[r.fee_conf] : undefined;
    if (c.fee4yLakh == null) {
      if (est == null || est <= 0) continue;
      c.fee4yLakh = est;
      conf = 'estimate';
    } else if (conf === 'estimate') conf = 'listed'; // a stored fee is never shown as an estimate
    if (conf) c.feeConf = conf;
    const yrs = n(r.fee_years);
    if (yrs != null && yrs > 0 && yrs <= 7) c.feeYears = yrs;
    const src = plain(r.fee_source, 60);
    if (src) c.feeSrc = src;
    const note = plain(r.fee_note, 140);
    if (note) c.feeNote = note;
    const tui = n(r.tuition_per_year);
    if (tui != null && tui > 0) c.tuitionYear = tui;
  }
}
export const FEE_SELECT = 'id,fee_est_lakh,fee_conf,fee_years,fee_source,fee_note,tuition_per_year';
/** Fee labels for these colleges. Optional: if the server does not share them yet, fees show as before. */
async function addFees(f: Fetch, colleges: College[], signal?: AbortSignal) {
  try {
    const ids = colleges.map((c) => c.id);
    const rows: FeeRow[] = [];
    for (let i = 0; i < ids.length; i += 150) {
      rows.push(...(await getJson<FeeRow[]>(f, `colleges?select=${FEE_SELECT}&id=${q(inList(ids.slice(i, i + 150)))}`, signal)));
    }
    applyFees(colleges, rows);
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
  }
}

interface ExamRow { name: string; apply: unknown; exam_date: string | null; result_date: string | null; conf: string | null; note: string | null; pool: number | null; source?: string | null; streams?: unknown }
const CONFS = new Set(['exact', 'tentative', 'estimated']);
/** exams.date_confs, checked: unknown words are dropped so the exam's own conf is used for that date. */
export function toDateConfs(v: unknown): Exam['dateConfs'] | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const ok = (x: unknown) => (typeof x === 'string' && CONFS.has(x) ? x : undefined);
  const out: NonNullable<Exam['dateConfs']> = {};
  if (Array.isArray(o.apply)) out.apply = o.apply.map((p) => (Array.isArray(p) ? [ok(p[0]) ?? '', ok(p[1]) ?? ''] as [string, string] : ['', ''] as [string, string]));
  if (ok(o.exam)) out.exam = ok(o.exam);
  if (ok(o.result)) out.result = ok(o.result);
  return Object.keys(out).length ? out : undefined;
}

export function toExam(r: ExamRow): Exam {
  const apply = Array.isArray(r.apply)
    ? (r.apply as unknown[]).filter((x): x is [string, string] => Array.isArray(x) && x.length >= 2).map((x) => [String(x[0]), String(x[1])] as [string, string])
    : [];
  const e: Exam = { name: r.name, apply, examDate: r.exam_date, resultDate: r.result_date, conf: r.conf ?? 'tentative', pool: n(r.pool), note: r.note ?? '' };
  if (isUrl(r.source)) e.source = r.source.trim();
  if (Array.isArray(r.streams)) {
    const st = (r.streams as unknown[]).filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim());
    if (st.length) e.streams = st;
  }
  return e;
}

interface CondRow { field?: string; exam?: string | null; min?: number | null; max?: number | null; text?: string | null }
interface TierRow { label?: string; type?: string; value?: number | null; period?: string; cap?: number | null; conds?: CondRow[]; applies?: unknown }
interface ScholarshipRow { id: number; name: string; level: string; state: string | null; college_id: number | null; tiers: TierRow[] | null; url?: string | null }
export function toScholarship(r: ScholarshipRow): Scholarship | null {
  if (r.level !== 'central' && r.level !== 'state' && r.level !== 'college') return null;
  const tiers: Tier[] = (r.tiers ?? []).map((t) => {
    const conds: Cond[] = (t.conds ?? []).filter((c) => c && c.field).map((c) => [c.field!, c.exam ?? null, c.min ?? null, c.max ?? null, c.text ?? null]);
    const tier: Tier = { label: t.label ?? '', type: t.type ?? 'unknown', value: t.value ?? null, period: t.period ?? 'year', conds };
    if (t.cap != null) tier.cap = t.cap;
    if (Array.isArray(t.applies) && t.applies.length) tier.applies = t.applies.map(String);
    return tier;
  });
  const s: Scholarship = { id: r.id, name: r.name, level: r.level, tiers };
  if (r.state) s.state = stateName(r.state);
  if (r.college_id != null) s.college_ids = [r.college_id];
  if (isUrl(r.url)) s.url = r.url.trim();
  return s;
}

interface CoverageRow {
  scheme_id: number; scope: string; who: string | null; not_who: string | null; study: string | null; apply: string | null; note: string | null;
  outside: boolean | null; kinds?: unknown; quality_kinds?: unknown; yes_ids: number[] | null; no_ids: number[] | null; ask_ids: number[] | null;
  url: string | null; url_official: boolean | null; list_url: string | null; relax: unknown; checked_on: string | null;
}
/** A line with a test this version doesn't know is dropped: read without it, it would fit too many colleges. */
const RULE_KEYS = new Set(['fit', 'o', 't', 's', 'nirf', 'q', 'name', 'at']);
const toKinds = (x: unknown): KindRule[] => (Array.isArray(x) ? x : []).filter((r): r is KindRule => !!r && typeof r === 'object' && Object.keys(r).every((k) => RULE_KEYS.has(k)) && (r.fit === 'yes' || r.fit === 'no')
  && (r.o == null || typeof r.o === 'string') && (r.q == null || typeof r.q === 'string') && (r.s == null || Array.isArray(r.s)) && (r.name == null || typeof r.name === 'string'));
const ids = (x: unknown): number[] => (Array.isArray(x) ? x.filter((n): n is number => typeof n === 'number') : []);
export function toCoverage(r: CoverageRow): Coverage | null {
  if (!['any', 'kind', 'list', 'closed'].includes(r.scope) || !r.who) return null;
  const c: Coverage = { scope: r.scope as Coverage['scope'], who: r.who, yes: ids(r.yes_ids), no: ids(r.no_ids), ask: ids(r.ask_ids) };
  if (r.not_who) c.notWho = r.not_who;
  if (r.study) c.study = r.study;
  if (r.apply) c.apply = r.apply;
  if (r.note) c.note = r.note;
  if (r.outside) c.outside = true;
  const kinds = [...toKinds(r.kinds), ...toKinds(r.quality_kinds)];
  if (kinds.length) c.kinds = kinds;
  if (isUrl(r.url)) { c.url = r.url.trim(); c.urlOfficial = r.url_official !== false; }
  if (isUrl(r.list_url)) c.listUrl = r.list_url.trim();
  if (Array.isArray(r.relax)) c.relax = r.relax.filter((x): x is { field: string; category: string; min: number } => !!x && typeof x.field === 'string' && typeof x.category === 'string' && typeof x.min === 'number');
  if (r.checked_on) c.checkedOn = r.checked_on;
  return c;
}

/** Which colleges each government scheme covers. A separate, optional read: if the server has no such table yet, the
 *  schemes show as before. */
export async function addCoverage(f: Fetch, scholarships: Scholarship[], signal?: AbortSignal) {
  try {
    const rows = await getAll<CoverageRow>(f, 'scholarship_coverage?select=scheme_id,scope,who,not_who,study,apply,note,outside,kinds,quality_kinds,yes_ids,no_ids,ask_ids,url,url_official,list_url,relax,checked_on&order=scheme_id', signal);
    const byId = new Map(rows.map((r) => [r.scheme_id, toCoverage(r)]));
    for (const s of scholarships) { const c = byId.get(s.id); if (c) s.cover = c; }
  } catch (err) {
    if (signal?.aborted) throw err;
  }
}

interface RoundRow { scheme_id: number; year: string; state: string; opens_on: string | null; last_on: string | null; basis: string | null; sources: number | null; label: string | null; note: string | null; checked_on: string | null }
const ROUND_STATES = ['dated', 'closed', 'open', 'all_year', 'admission', 'not_out', 'varies', 'own', 'unknown'];
export function toRound(r: RoundRow): Round | null {
  const day = (x: string | null) => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : undefined);
  if (!ROUND_STATES.includes(r.state) || !/^20\d\d-\d\d$/.test(r.year ?? '') || (r.state === 'dated' && !day(r.last_on))) return null;
  const o: Round = { year: r.year, state: r.state as Round['state'] };
  if (day(r.opens_on)) o.opens = r.opens_on!;
  if (day(r.last_on)) o.last = r.last_on!;
  if (r.basis === 'official' || r.basis === 'news') o.basis = r.basis;
  if (r.sources) o.sources = r.sources;
  if (r.label) o.label = r.label;
  if (r.note) o.note = r.note;
  if (day(r.checked_on)) o.checkedOn = r.checked_on!;
  return o;
}
/** Every readable round on its scheme, and how many there were. */
export function putRounds(rows: RoundRow[], scholarships: Scholarship[]): number {
  const byId = new Map<number, Round[]>();
  for (const x of rows) { const r = toRound(x); if (r) byId.set(x.scheme_id, [...(byId.get(x.scheme_id) ?? []), r]); }
  let n = 0;
  for (const s of scholarships) { const r = byId.get(s.id); if (r) { s.rounds = r; n += r.length; } }
  return n;
}
/** Each scheme's application dates, a row for each year. Optional, like the coverage: without the table the dates written in a
 *  scheme's own text are read as before. */
export async function addRounds(f: Fetch, scholarships: Scholarship[], signal?: AbortSignal) {
  try {
    const rows = await getAll<RoundRow>(f, 'scholarship_rounds?select=scheme_id,year,state,opens_on,last_on,basis,sources,label,note,checked_on&order=scheme_id,year', signal);
    putRounds(rows, scholarships);
  } catch (err) {
    if (signal?.aborted) throw err;
  }
}

interface HowToRow { scheme_id: number; steps: unknown; docs: unknown; fee: string | null; apply_name: string | null; apply_url: string | null; tip: string | null; official: boolean | null; by_state: unknown; checked_on: string | null }
const words = (x: unknown): string[] => (Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string' && t.trim() !== '') : []);
export function toHowTo(r: HowToRow): HowTo | null {
  const h: HowTo = { steps: words(r.steps), official: r.official !== false };
  if (!h.steps.length) return null;
  if (words(r.docs).length) h.docs = words(r.docs);
  if (r.fee) h.fee = r.fee;
  if (r.apply_name) h.name = r.apply_name;
  if (isUrl(r.apply_url)) h.url = r.apply_url.trim();
  if (r.tip) h.tip = r.tip;
  if (r.checked_on) h.checkedOn = r.checked_on;
  const by = (Array.isArray(r.by_state) ? r.by_state as { state?: string; name?: string; steps?: unknown; url?: string; official?: boolean }[] : [])
    .filter((b) => b && b.state && words(b.steps).length)
    .map((b) => ({ state: stateName(b.state!), steps: words(b.steps), official: b.official !== false, ...(b.name ? { name: b.name } : {}), ...(isUrl(b.url) ? { url: b.url!.trim() } : {}) }));
  if (by.length) h.byState = by;
  return h;
}
/** How to apply for each scheme. Optional: without the table the scheme's one-line answer shows as before. */
export async function addHowTo(f: Fetch, scholarships: Scholarship[], signal?: AbortSignal) {
  try {
    const rows = await getAll<HowToRow>(f, 'scholarship_howto?select=scheme_id,steps,docs,fee,apply_name,apply_url,tip,official,by_state,checked_on&order=scheme_id', signal);
    const byId = new Map(rows.map((r) => [r.scheme_id, toHowTo(r)]));
    for (const s of scholarships) { const h = byId.get(s.id); if (h) s.howto = h; }
  } catch (err) {
    if (signal?.aborted) throw err;
  }
}

interface AboutRow { scheme_id: number; courses: string | null; years: string | null; know: unknown }
export function toAbout(r: AboutRow): About | null {
  if (!r.courses) return null;
  const a: About = { courses: r.courses };
  if (r.years) a.years = r.years;
  if (words(r.know).length) a.know = words(r.know);
  return a;
}
/** Courses, years and notes in plain lines. Optional: without the table the coverage's own texts show as before. */
export async function addAbout(f: Fetch, scholarships: Scholarship[], signal?: AbortSignal) {
  try {
    const rows = await getAll<AboutRow>(f, 'scholarship_about?select=scheme_id,courses,years,know&order=scheme_id', signal);
    const byId = new Map(rows.map((r) => [r.scheme_id, toAbout(r)]));
    for (const s of scholarships) { const a = byId.get(s.id); if (a) s.about = a; }
  } catch (err) {
    if (signal?.aborted) throw err;
  }
}

interface AwardsRow { scheme_id: number; seats: number | null; seats_note: string | null; got: number | null; got_year: string | null; got_note: string | null; basis: string | null; url: string | null; after: unknown }
/** How many students get it, and the dates after applying. A count with no year it belongs to is left out. */
export function toAwards(r: AwardsRow): Awards | null {
  const count = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x > 0 ? x : undefined);
  const a: Awards = {}, seats = count(r.seats), got = r.got_year ? count(r.got) : undefined;
  if (seats) { a.seats = seats; if (r.seats_note) a.seatsNote = r.seats_note; }
  if (got) { a.got = got; a.gotYear = r.got_year!; if (r.got_note) a.gotNote = r.got_note; }
  if (seats || got) { if (r.basis === 'official' || r.basis === 'news') a.basis = r.basis; if (isUrl(r.url)) a.url = r.url.trim(); }
  const after = (Array.isArray(r.after) ? r.after as { what?: unknown; date?: unknown; basis?: unknown }[] : [])
    .filter((x) => x && typeof x.what === 'string' && typeof x.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date))
    .map((x) => ({ what: x.what as string, date: x.date as string, basis: x.basis === 'official' ? 'official' as const : 'news' as const }));
  if (after.length) a.after = after;
  return Object.keys(a).length ? a : null;
}
/** Optional, like the steps: without the table the sheet says no count was found. */
export async function addAwards(f: Fetch, scholarships: Scholarship[], signal?: AbortSignal) {
  try {
    const rows = await getAll<AwardsRow>(f, 'scholarship_awards?select=scheme_id,seats,seats_note,got,got_year,got_note,basis,url,after&order=scheme_id', signal);
    const byId = new Map(rows.map((r) => [r.scheme_id, toAwards(r)]));
    for (const s of scholarships) { const a = byId.get(s.id); if (a) s.awards = a; }
  } catch (err) {
    if (signal?.aborted) throw err;
  }
}

interface EventRow { id: number; kind: string; date: string; conf: string | null; label: string | null; exams: string[] | null; source?: string | null }
export function toEvent(r: EventRow): CalEvent | null {
  if (!r.date || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !r.kind) return null;
  const ev: CalEvent = { id: r.id, kind: r.kind, date: r.date, conf: r.conf ?? 'estimated', label: r.label ?? '', exams: Array.isArray(r.exams) ? r.exams.map(String) : [] };
  if (isUrl(r.source)) ev.source = r.source.trim();
  return ev;
}

// ---- fetching ---------------------------------------------------------------------------------

/** Reads everything the app needs for this student from college-finder. */
export async function fetchLive(profile: Profile | null, f: Fetch = fetch, signal?: AbortSignal): Promise<LivePayload> {
  const exams = (await getAll<ExamRow>(f, 'exams?select=name,apply,exam_date,result_date,conf,note,pool,streams&order=name', signal)).map(toExam);
  // Each date's own conf, read on its own so a server without the column (before db 034) changes nothing.
  try {
    const confs = await getAll<{ name: string; date_confs: unknown }>(f, 'exams?select=name,date_confs&order=name', signal);
    const byName = new Map(confs.map((r) => [r.name, toDateConfs(r.date_confs)]));
    for (const e of exams) { const c = byName.get(e.name); if (c) e.dateConfs = c; }
  } catch (err) {
    if (signal?.aborted) throw err;
  }
  const scholarships = (await getAll<ScholarshipRow>(f, 'scholarships?select=id,name,level,state,college_id,tiers,url&order=id', signal))
    .map(toScholarship).filter((s): s is Scholarship => s != null);
  await addCoverage(f, scholarships, signal);
  await addRounds(f, scholarships, signal);
  await addHowTo(f, scholarships, signal);
  await addAwards(f, scholarships, signal);
  await addAbout(f, scholarships, signal);

  const events = (await getAll<EventRow>(f, 'calendar_events?select=id,kind,date,conf,label,exams&order=date,id', signal))
    .map(toEvent).filter((e): e is CalEvent => e != null);
  await addSources(f, exams, events, signal);

  const wanted = [...new Set<Category>(['OPEN', profile?.category ?? 'OPEN'])];
  const catFilter = inList(wanted.flatMap((k) => [k, `${k}|H`, `${k}|O`, `${k}|S`]));
  const routes: Route[] = [];
  const rows: CutoffRow[] = [];
  for (const route of routesFor(profile)) {
    const latest = await getJson<{ year: number; unit: string }[]>(f, `cutoffs?select=year,unit&route=eq.${q(route)}&order=year.desc&limit=1`, signal);
    if (!latest.length) continue;
    const unit = unitOf(latest[0].unit);
    if (!unit) continue;
    const year = latest[0].year;
    const got = await getAll<CutoffRow>(
      f,
      `cutoffs?select=route,college_id,program,quota,category,closing,unit&route=eq.${q(route)}&year=eq.${year}&female=not.is.true&category=${q(catFilter)}&order=college_id,program`,
      signal,
    );
    rows.push(...got);
    // A quota missing from the latest year (UPTAC's all-India seats were last published for 2025) keeps its own latest
    // year, so students outside the home state still get options. Those rows carry their year.
    const have = new Set(got.map((r) => r.quota ?? 'A'));
    for (let tries = 0; tries < 3; tries++) {
      const missing = ['A', 'H', 'O'].filter((x) => !have.has(x));
      if (!missing.length) break;
      const older = await getJson<{ year: number; quota: string }[]>(
        f, `cutoffs?select=year,quota&route=eq.${q(route)}&year=lt.${year}&year=gte.${year - 2}&quota=${q(inList(missing))}&order=year.desc&limit=1`, signal,
      ).catch(() => []);
      const { year: y, quota } = older[0] ?? {};
      if (typeof y !== 'number' || y >= year || !missing.includes(quota)) break;
      have.add(quota);
      const back = await getAll<CutoffRow>(
        f,
        `cutoffs?select=route,college_id,program,quota,category,closing,unit&route=eq.${q(route)}&year=eq.${y}&quota=eq.${q(quota)}&female=not.is.true&category=${q(catFilter)}&order=college_id,program`,
        signal,
      );
      rows.push(...back.map((r) => ({ ...r, year: y })));
    }
    routes.push({ name: route, unit, year });
  }
  const cutoffs = aggregateCutoffs(rows);
  const courses = toCourses(rows);
  const girls = await fetchGirls(f, profile, routes, signal);

  // Colleges: those the cutoffs point to, plus those with their own scholarships.
  const ids = [...new Set([...cutoffs.map((c) => c.c), ...scholarships.flatMap((s) => s.college_ids ?? [])])];
  const colleges: College[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    const got = await getJson<CollegeRow[]>(
      f,
      `colleges?select=id,name,city,state,tier,nirf,nirf_rank,median_salary_lpa,placement_pct,fee_4yr_lakh&id=${q(inList(chunk))}`,
      signal,
    );
    colleges.push(...got.map(toCollege).filter((c) => c.name));
  }
  await addFees(f, colleges, signal);
  await addOwn(f, colleges, signal);
  await addQuality(f, colleges, signal);
  const known = new Set(colleges.map((c) => c.id));
  const nirf = await fetchNirf(f, signal);
  return {
    routesKey: routesKeyFor(profile),
    colleges,
    routes,
    cutoffs: cutoffs.filter((c) => known.has(c.c)),
    courses: courses.filter((c) => known.has(c.c)),
    ...(girls.length ? { girls: girls.filter((c) => known.has(c.c)) } : {}),
    exams,
    scholarships,
    events,
    ...(nirf ? { nirf } : {}),
  };
}

/** Routes with seats kept for girls that a girl can use besides the open ones. */
const GIRLS_ROUTES = ['JoSAA (NIT/IIIT/GFTI)', 'JAC Delhi', 'HBTU', 'MMMUT', 'UPTAC', 'MP DTE'];
/** The state's own seats kept for girls, on the student's routes. Optional: without it the card goes by the seats open to all. */
async function fetchGirls(f: Fetch, profile: Profile | null, routes: Route[], signal?: AbortSignal): Promise<Course[]> {
  if (profile?.gender !== 'female') return [];
  const out: Course[] = [];
  for (const r of routes.filter((x) => GIRLS_ROUTES.includes(x.name))) {
    try {
      out.push(...toCourses(await getAll<CutoffRow>(f, `cutoffs?select=route,college_id,program,quota,category,closing,unit&route=eq.${q(r.name)}&year=eq.${r.year}&female=is.true&quota=eq.H&category=eq.${q(profile.category)}&order=college_id,program`, signal)));
    } catch { /* this route's girls' seats stay out */ }
  }
  return out;
}

/** NIRF ranks per list. A separate, optional read: if it fails, the bundled ranks stay. */
async function fetchNirf(f: Fetch, signal?: AbortSignal): Promise<NirfRow[] | null> {
  try {
    const rows = await getAll<NirfRow>(f, 'nirf_ranks?select=college_id,list,year,rank,band&order=college_id', signal);
    const ok = Array.isArray(rows) ? rows.filter((r) => r && typeof r.college_id === 'number' && typeof r.list === 'string' && typeof r.year === 'number') : [];
    return ok.length ? ok : null;
  } catch {
    return null;
  }
}

/** Source links for exam and event dates. A separate, optional read: if the server does not share them,
 *  the bundled links fill in (see withSources) and nothing else is held up. */
async function addSources(f: Fetch, exams: Exam[], events: CalEvent[], signal?: AbortSignal) {
  try {
    const ex = await getAll<{ name: string; source: string | null }>(f, 'exams?select=name,source', signal);
    const byName = new Map(ex.filter((r) => isUrl(r.source)).map((r) => [r.name, r.source!.trim()]));
    for (const e of exams) if (!e.source && byName.has(e.name)) e.source = byName.get(e.name);
    const ev = await getAll<{ id: number; source: string | null }>(f, 'calendar_events?select=id,source', signal);
    const byId = new Map(ev.filter((r) => isUrl(r.source)).map((r) => [r.id, r.source!.trim()]));
    for (const e of events) if (!e.source && byId.has(e.id)) e.source = byId.get(e.id);
  } catch {
    // not shared yet: bundled links are used
  }
}

/** Gives live exams and events the bundled source link when they have none of their own. */
export function withSources(exams: Exam[], events: CalEvent[]): { exams: Exam[]; events: CalEvent[] } {
  const exSrc = new Map(bundled.exams.filter((e) => e.source).map((e) => [e.name, e.source!]));
  const evSrc = new Map(bundled.events.filter((e) => e.source).map((e) => [e.id, e.source!]));
  return {
    exams: exams.map((e) => (e.source || !exSrc.has(e.name) ? e : { ...e, source: exSrc.get(e.name) })),
    events: events.map((e) => (e.source || !evSrc.has(e.id) ? e : { ...e, source: evSrc.get(e.id) })),
  };
}

// ---- merging into the app's data --------------------------------------------------------------

/** Puts live data in place of the bundled sample. */
export function applyLive(p: LivePayload) {
  if (!p.exams.length || !p.scholarships.length) throw new Error('live data looks empty');
  coursesApplied.clear();
  setListedStreams(p.exams);
  const liveRoutes = new Set(p.routes.map((r) => r.name));
  const colleges = new Map(bundled.colleges.map((c) => [c.id, c]));
  for (const c of p.colleges) colleges.set(c.id, c);
  for (const c of fetchedForChat.values()) if (!colleges.has(c.id)) colleges.set(c.id, c);
  data.colleges = [...colleges.values()];
  data.routes = [...bundled.routes.filter((r) => !liveRoutes.has(r.name)), ...p.routes];
  data.cutoffs = [...bundled.cutoffs.filter((c) => !liveRoutes.has(c.r)), ...p.cutoffs];
  // Keep course lists read for single college pages on other routes; the payload's own replace the rest.
  data.courses = [...recordsIn(data.courses ?? []).filter((c) => !liveRoutes.has(c.r)), ...(p.courses ?? [])];
  data.girls = p.girls ?? [];
  data.scholarships = p.scholarships;
  // An older saved copy may have no dates; then the bundled dates stay.
  const dated = withSources(p.exams, p.events?.length ? p.events : bundled.events);
  data.exams = dated.exams;
  data.events = dated.events;
  setLiveNirf(p.nirf);
  reindex();
}

/** Goes back to the bundled sample. */
export function applyBundled() {
  Object.assign(data, bundled);
  resetNirf();
  reindex();
}

function readCache(): Cached | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Cached) : null;
  } catch {
    return null;
  }
}

/** At start-up: use the last live copy saved on the phone, if there is one. Runs before the first screen draws. */
export function loadCachedLive() {
  try {
    // Copies saved by older builds only take up the phone's storage.
    for (const k of Object.keys(localStorage)) if (/^cc-live-v\d+$/.test(k) && k !== CACHE_KEY) localStorage.removeItem(k);
  } catch {
    // No storage to clean.
  }
  const c = readCache();
  if (!c) return;
  try {
    applyLive(c.payload);
    setStatus({ source: 'live', at: c.at });
  } catch {
    applyBundled();
  }
}

let inflight: Promise<void> | null = null;

/** Fetches fresh live data when the saved copy is over a day old or the student's exams changed. Never throws. */
export function refreshLive(profile: Profile | null, opts: { force?: boolean; f?: Fetch; now?: Date } = {}): Promise<void> {
  const now = opts.now ?? new Date();
  const cached = readCache();
  const key = routesKeyFor(profile);
  const fresh = cached && cached.payload.routesKey === key && now.getTime() - new Date(cached.at).getTime() < MAX_AGE_MS;
  if (fresh && !opts.force) return Promise.resolve();
  if (inflight) return inflight;
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctl ? setTimeout(() => ctl.abort(), 30000) : undefined;
  setStatus({ loading: true });
  inflight = fetchLive(profile, opts.f ?? fetch, ctl?.signal)
    .then((payload) => {
      applyLive(payload);
      const at = now.toISOString();
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ at, payload } satisfies Cached));
      } catch {
        // Phone storage full: the live data still works until the app closes.
      }
      setStatus({ source: 'live', at, version: status.version + 1 });
    })
    .catch(() => {
      // Offline or the server is unreachable: keep whatever is in use (the saved live copy or the sample).
    })
    .finally(() => {
      if (timer) clearTimeout(timer);
      inflight = null;
      setStatus({ loading: false });
    });
  return inflight;
}

// ---- one college's courses, read when its page opens ------------------------------------------

const COURSES_KEY = 'cc-courses-v1';
type CourseCache = Record<string, { at: string; courses: Course[] }>;
function readCourseCache(): CourseCache {
  try { return JSON.parse(localStorage.getItem(COURSES_KEY) ?? '{}') as CourseCache; } catch { return {}; }
}
const courseKey = (collegeId: number, profile: Profile | null) => `${collegeId}#${profile?.category ?? 'OPEN'}`;
const coursesInflight = new Map<string, Promise<void>>();

/** Every course's closing at one college, latest year of each route, for General seats and the student's category. */
export async function fetchCollegeCourses(collegeId: number, profile: Profile | null, f: Fetch = fetch, signal?: AbortSignal): Promise<Course[]> {
  const wanted = [...new Set<Category>(['OPEN', profile?.category ?? 'OPEN'])];
  const catFilter = inList(wanted.flatMap((k) => [k, `${k}|H`, `${k}|O`, `${k}|S`]));
  const minYear = new Date().getFullYear() - 2;
  const rows = await getAll<CutoffRow & { year: number }>(
    f,
    `cutoffs?select=route,college_id,program,quota,category,closing,unit,year&college_id=eq.${collegeId}&year=gte.${minYear}&female=not.is.true&category=${q(catFilter)}&order=route,year.desc,program`,
    signal,
  );
  // Each route's latest year for each quota, as the summary numbers use.
  return toCourses(latestPerQuota(rows));
}

/** Makes sure a college page can name each course. Uses a copy saved in the last day; never throws. */
export function loadCollegeCourses(collegeId: number, profile: Profile | null, opts: { f?: Fetch; now?: Date } = {}): Promise<void> {
  // A college with several sections: the student's own section's courses.
  const pages = cutoffPages(collegeId);
  return pages.length > 1 ? Promise.all(pages.map((x) => loadRecordCourses(x, profile, opts))).then(() => undefined) : loadRecordCourses(pages[0], profile, opts);
}
function loadRecordCourses(collegeId: number, profile: Profile | null, opts: { f?: Fetch; now?: Date }): Promise<void> {
  const now = opts.now ?? new Date();
  const key = courseKey(collegeId, profile);
  const cached = readCourseCache()[key];
  if (cached && now.getTime() - new Date(cached.at).getTime() < MAX_AGE_MS) {
    // Already in use: nothing changes, so nothing redraws.
    if (coursesApplied.get(key) === cached.at) return Promise.resolve();
    setCollegeCourses(collegeId, cached.courses);
    coursesApplied.set(key, cached.at);
    setStatus({ courses: status.courses + 1 });
    return Promise.resolve();
  }
  const running = coursesInflight.get(key);
  if (running) return running;
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctl ? setTimeout(() => ctl.abort(), 20000) : undefined;
  const p = fetchCollegeCourses(collegeId, profile, opts.f ?? fetch, ctl?.signal)
    .then((courses) => {
      if (!courses.length) return;
      setCollegeCourses(collegeId, courses);
      coursesApplied.set(key, now.toISOString());
      setStatus({ courses: status.courses + 1 });
      try {
        // Keep the last 30 colleges opened.
        const all = readCourseCache();
        all[key] = { at: now.toISOString(), courses };
        const keys = Object.keys(all).sort((a, b) => all[b].at.localeCompare(all[a].at));
        for (const k of keys.slice(30)) delete all[k];
        localStorage.setItem(COURSES_KEY, JSON.stringify(all));
      } catch {
        // Storage full: the names still show until the app closes.
      }
    })
    .catch(() => {
      // Offline: the page shows the summary numbers without course names.
    })
    .finally(() => {
      if (timer) clearTimeout(timer);
      coursesInflight.delete(key);
    });
  coursesInflight.set(key, p);
  return p;
}

// ---- one college's facts (fees, hostel, NIRF, seats), read when its page opens -----------------

const FACTS_KEY = 'cc-facts-v1';
type FactsCache = Record<string, { at: string; facts: Entry }>;
function readFactsCache(): FactsCache {
  try { return JSON.parse(localStorage.getItem(FACTS_KEY) ?? '{}') as FactsCache; } catch { return {}; }
}
const factsInflight = new Map<number, Promise<void>>();
const factsApplied = new Map<number, string>();

/** The college's stored facts, through a read-only function that leaves out internal notes and every link but the checked official site. */
export async function fetchCollegeFacts(collegeId: number, f: Fetch = fetch, signal?: AbortSignal): Promise<Entry> {
  const r = await getJson<{ parts?: Entry; usp?: string[]; site?: Entry['site'] } | null>(f, `rpc/college_facts?cid=${collegeId}`, signal);
  return { ...(r?.parts ?? {}), ...(r?.usp?.length ? { usp: r.usp } : {}), ...(r?.site ? { site: r.site } : {}) };
}

/** NAAC, NBA and fees with their sources (lib/trust.ts reads the answer). Fails until the server has the function. */
export const readTrust = (collegeId: number, f: Fetch = fetch) => getJson<unknown>(f, `rpc/college_trust?cid=${collegeId}`);

/** Colleges read one by one because the counsellor chat named them (kept when live data is applied again). */
const fetchedForChat = new Map<number, College>();
/**
 * Makes sure these colleges are in the data, so their pages open from the counsellor chat: the chat can name any
 * college, while the app holds only those on the student's routes. Reads the missing ones; never throws.
 */
export async function ensureColleges(ids: number[], f: Fetch = fetch): Promise<void> {
  const missing = [...new Set(ids.filter((id) => !collegeById.has(homeId(id))).flatMap(pagesOf))].filter((id) => Number.isInteger(id)).slice(0, 10);
  if (!missing.length) return;
  try {
    const rows = await getJson<CollegeRow[]>(f, `colleges?select=id,name,city,state,tier,nirf,nirf_rank,median_salary_lpa,placement_pct,fee_4yr_lakh&id=${q(inList(missing))}`);
    const got = rows.map(toCollege).filter((c) => c.name);
    await addFees(f, got);
    await addOwn(f, got);
    await addQuality(f, got);
    for (const c of got) fetchedForChat.set(c.id, c);
    data.colleges = collegesShown([...recordsIn(data.colleges), ...got]);
    for (const c of data.colleges) collegeById.set(c.id, c);
  } catch { /* offline: the chat shows the name without the page */ }
}

/** Makes sure a college page shows the latest fees, hostel costs and NIRF standing. Uses a copy saved in the last day; never throws. */
export function loadCollegeFacts(collegeId: number, opts: { f?: Fetch; now?: Date } = {}): Promise<void> {
  // A college with several sections: each one's facts, and the official site from whichever holds it.
  const pages = pagesOf(collegeId);
  return pages.length > 1 ? Promise.all(pages.map((x) => loadRecordFacts(x, opts))).then(() => undefined) : loadRecordFacts(pages[0], opts);
}
function loadRecordFacts(collegeId: number, opts: { f?: Fetch; now?: Date }): Promise<void> {
  const now = opts.now ?? new Date();
  const cached = readFactsCache()[String(collegeId)];
  if (cached && now.getTime() - new Date(cached.at).getTime() < MAX_AGE_MS) {
    if (factsApplied.get(collegeId) === cached.at) return Promise.resolve();
    setLiveFacts(collegeId, cached.facts);
    factsApplied.set(collegeId, cached.at);
    setStatus({ courses: status.courses + 1 });
    return Promise.resolve();
  }
  const running = factsInflight.get(collegeId);
  if (running) return running;
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctl ? setTimeout(() => ctl.abort(), 20000) : undefined;
  const p = fetchCollegeFacts(collegeId, opts.f ?? fetch, ctl?.signal)
    .then((facts) => {
      if (!Object.keys(facts).length) return;
      setLiveFacts(collegeId, facts);
      factsApplied.set(collegeId, now.toISOString());
      setStatus({ courses: status.courses + 1 });
      try {
        // Keep the last 30 colleges opened.
        const all = readFactsCache();
        all[String(collegeId)] = { at: now.toISOString(), facts };
        const keys = Object.keys(all).sort((a, b) => all[b].at.localeCompare(all[a].at));
        for (const k of keys.slice(30)) delete all[k];
        localStorage.setItem(FACTS_KEY, JSON.stringify(all));
      } catch {
        // Storage full: the facts still show until the app closes.
      }
    })
    .catch(() => {
      // Offline or an older server: the page keeps the bundled facts.
    })
    .finally(() => {
      if (timer) clearTimeout(timer);
      factsInflight.delete(collegeId);
    });
  factsInflight.set(collegeId, p);
  return p;
}

/** One line saying where the numbers come from, for the fine print. */
export function dataSourceLine(s: LiveStatus): string {
  if (s.source === 'live' && s.at) {
    const d = new Date(s.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return `Live data from college-finder, updated ${d}.`;
  }
  return `Sample data from college-finder, ${data.snapshot}${s.loading ? '. Getting live data' : ''}.`;
}

// ---- one route's courses at every college, for "colleges with a similar cutoff" -----------------

const routeCoursesMemo = new Map<string, { at: number; courses: Course[] }>();
const routeInflight = new Map<string, Promise<Course[]>>();

/** Every course's closing through one route for one category, at every college, latest year only. */
export async function fetchRouteCourses(route: string, category: Category, f: Fetch = fetch, signal?: AbortSignal): Promise<Course[]> {
  const catFilter = inList([category, `${category}|H`, `${category}|O`, `${category}|S`]);
  const minYear = new Date().getFullYear() - 2;
  const rows = await getAll<CutoffRow & { year: number }>(
    f,
    `cutoffs?select=route,college_id,program,quota,category,closing,unit,year&route=eq.${q(route)}&year=gte.${minYear}&female=not.is.true&category=${q(catFilter)}&order=year.desc,college_id,program`,
    signal,
  );
  return toCourses(latestPerQuota(rows)).filter((c) => c.k === category);
}

/** The same, kept for a day in memory. Never throws: an empty list means it could not be read. */
export function loadRouteCourses(route: string, category: Category, opts: { f?: Fetch; now?: number } = {}): Promise<Course[]> {
  const now = opts.now ?? Date.now();
  const key = `${route}#${category}`;
  const hit = routeCoursesMemo.get(key);
  if (hit && now - hit.at < MAX_AGE_MS) return Promise.resolve(rowsShown(hit.courses));
  const running = routeInflight.get(key);
  if (running) return running.then(rowsShown);
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctl ? setTimeout(() => ctl.abort(), 20000) : undefined;
  const p = fetchRouteCourses(route, category, opts.f ?? fetch, ctl?.signal)
    .then((courses) => {
      if (courses.length) routeCoursesMemo.set(key, { at: now, courses });
      return courses;
    })
    .catch(() => [] as Course[])
    .finally(() => {
      if (timer) clearTimeout(timer);
      routeInflight.delete(key);
    });
  routeInflight.set(key, p);
  return p.then(rowsShown);
}

// ---- every course a college runs, with seats and fees, read when its page opens ----------------

/** One course from the college's course list: d degree, n name, y years, s seats, f fee a year, ft whole-course fee in lakh. */
export interface OfferedCourse {
  d: string | null; n: string; y: number | null;
  s: number | null; sy: string | null; sc: 'official' | 'listed' | null; ss: string | null;
  f: number | null; ft: number | null; fy: string | null; fv: string | null; fc: 'official' | 'listed' | null; fs: string | null;
}
const OFFERED_KEY = 'cc-offered-v1';
type OfferedCache = Record<string, { at: string; list: OfferedCourse[] }>;
function readOfferedCache(): OfferedCache {
  try { return JSON.parse(localStorage.getItem(OFFERED_KEY) ?? '{}') as OfferedCache; } catch { return {}; }
}

/** The college's courses through a read-only function that leaves out links and internal notes. */
export async function fetchOfferedCourses(collegeId: number, f: Fetch = fetch, signal?: AbortSignal): Promise<OfferedCourse[]> {
  const r = await getJson<OfferedCourse[] | null>(f, `rpc/college_course_list?cid=${collegeId}`, signal);
  return Array.isArray(r) ? r : [];
}

/** The course list: a copy saved in the last day, else read live. Never throws; empty when offline with no copy. */
export async function loadOfferedCourses(collegeId: number, opts: { f?: Fetch; now?: Date } = {}): Promise<OfferedCourse[]> {
  const pages = pagesOf(collegeId);
  return pages.length > 1 ? oneList(await Promise.all(pages.map((x) => loadRecordOffered(x, opts)))) : loadRecordOffered(pages[0], opts);
}
/** One course list from each section's: a course listed in two comes once. The official figure wins, and what one lacks comes
 *  from the other. */
export function oneList(lists: OfferedCourse[][]): OfferedCourse[] {
  const plain = (s: string | null) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''), out = new Map<string, OfferedCourse>();
  for (const c of lists.flat()) {
    const k = `${plain(c.d)}|${plain(c.n)}`, had = out.get(k);
    if (!had) { out.set(k, c); continue; }
    const o = { ...had };
    if (had.s == null || (c.s != null && had.sc !== 'official' && c.sc === 'official')) Object.assign(o, { s: c.s, sy: c.sy, sc: c.sc, ss: c.ss });
    const none = had.f == null && had.ft == null, has = c.f != null || c.ft != null;
    if (none || (has && had.fc !== 'official' && c.fc === 'official')) Object.assign(o, { f: c.f, ft: c.ft, fy: c.fy, fv: c.fv, fc: c.fc, fs: c.fs });
    out.set(k, o);
  }
  return [...out.values()];
}
async function loadRecordOffered(collegeId: number, opts: { f?: Fetch; now?: Date }): Promise<OfferedCourse[]> {
  const now = opts.now ?? new Date();
  const cached = readOfferedCache()[String(collegeId)];
  if (cached && now.getTime() - new Date(cached.at).getTime() < MAX_AGE_MS) return cached.list;
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctl ? setTimeout(() => ctl.abort(), 20000) : undefined;
  try {
    const list = await fetchOfferedCourses(collegeId, opts.f ?? fetch, ctl?.signal);
    try {
      // Keep the last 30 colleges opened.
      const all = readOfferedCache();
      all[String(collegeId)] = { at: now.toISOString(), list };
      const keys = Object.keys(all).sort((a, b) => all[b].at.localeCompare(all[a].at));
      for (const k of keys.slice(30)) delete all[k];
      localStorage.setItem(OFFERED_KEY, JSON.stringify(all));
    } catch { /* storage full: the list still shows this time */ }
    return list;
  } catch {
    return cached?.list ?? [];
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ---- every exam a college accepts, from its admission pages as well as its cutoff lists ------------

const ACCEPTED_KEY = 'cc-accepted-v1';
type AcceptedCache = Record<string, { at: string; list: AcceptedExam[] }>;
function readAcceptedCache(): AcceptedCache {
  try { return JSON.parse(localStorage.getItem(ACCEPTED_KEY) ?? '{}') as AcceptedCache; } catch { return {}; }
}

/** The college's accepted exams through a read-only function that returns only names and two flags. */
export async function fetchAcceptedExams(collegeId: number, f: Fetch = fetch, signal?: AbortSignal): Promise<AcceptedExam[]> {
  const r = await getJson<AcceptedExam[] | null>(f, `rpc/college_exam_list?cid=${collegeId}`, signal);
  return Array.isArray(r) ? r.filter((x) => x && typeof x.e === 'string') : [];
}

/** The accepted exams: a copy saved in the last day, else read live. Never throws; empty when offline with no copy. */
export async function loadAcceptedExams(collegeId: number, opts: { f?: Fetch; now?: Date } = {}): Promise<AcceptedExam[]> {
  collegeId = sectionPage(collegeId); // each section has its own
  const now = opts.now ?? new Date();
  const cached = readAcceptedCache()[String(collegeId)];
  if (cached && now.getTime() - new Date(cached.at).getTime() < MAX_AGE_MS) return cached.list;
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctl ? setTimeout(() => ctl.abort(), 20000) : undefined;
  try {
    const list = await fetchAcceptedExams(collegeId, opts.f ?? fetch, ctl?.signal);
    try {
      // Keep the last 30 colleges opened.
      const all = readAcceptedCache();
      all[String(collegeId)] = { at: now.toISOString(), list };
      const keys = Object.keys(all).sort((a, b) => all[b].at.localeCompare(all[a].at));
      for (const k of keys.slice(30)) delete all[k];
      localStorage.setItem(ACCEPTED_KEY, JSON.stringify(all));
    } catch { /* storage full: the list still shows this time */ }
    return list;
  } catch {
    return cached?.list ?? [];
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ---- every admission route a college has, with its steps ("How to get in") ------------------------------

const ROUTES_KEY = 'cc-adm-routes-v2';
const APPLY_KEY = 'cc-apply-dates-v1';
type RoutesCache = Record<string, { at: string; list: AdmissionRoute[] }>;
function readRoutesCache(): RoutesCache {
  try { return JSON.parse(localStorage.getItem(ROUTES_KEY) ?? '{}') as RoutesCache; } catch { return {}; }
}

/** The college's admission routes through a read-only function that returns route steps and rules, no links. */
export async function fetchAdmissionRoutes(collegeId: number, f: Fetch = fetch, signal?: AbortSignal): Promise<AdmissionRoute[]> {
  const r = await getJson<unknown>(f, `rpc/college_admission_routes?cid=${collegeId}`, signal);
  return parseRoutes(r);
}

/** The routes: a copy saved in the last day, else read live. Never throws; empty when offline with no copy. */
export async function loadAdmissionRoutes(collegeId: number, opts: { f?: Fetch; now?: Date } = {}): Promise<AdmissionRoute[]> {
  collegeId = sectionPage(collegeId); // each section has its own
  const now = opts.now ?? new Date();
  const cached = readRoutesCache()[String(collegeId)];
  if (cached && now.getTime() - new Date(cached.at).getTime() < MAX_AGE_MS) return cached.list;
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctl ? setTimeout(() => ctl.abort(), 20000) : undefined;
  try {
    const list = await fetchAdmissionRoutes(collegeId, opts.f ?? fetch, ctl?.signal);
    try {
      // Keep the last 20 colleges opened (routes carry their steps, so they are bigger than the exam list).
      const all = readRoutesCache();
      all[String(collegeId)] = { at: now.toISOString(), list };
      const keys = Object.keys(all).sort((a, b) => all[b].at.localeCompare(all[a].at));
      for (const k of keys.slice(20)) delete all[k];
      localStorage.setItem(ROUTES_KEY, JSON.stringify(all));
    } catch { /* storage full: the routes still show this time */ }
    return list;
  } catch {
    return cached?.list ?? [];
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ---- a college's own application windows ("How to get in" timeline) -------------------------------------

export interface ApplyWindow { courses: string | null; round: string | null; exam: string | null; cycle: number; conf: string; note: string | null; w: string | null; from: string | null; to: string | null }

export function parseApplyWindows(raw: unknown): ApplyWindow[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is ApplyWindow => !!x && typeof x === 'object' && typeof (x as ApplyWindow).cycle === 'number');
}

/** The windows: a copy saved in the last day, else read live through a read-only function (no links). Never throws. */
export async function loadApplyWindows(collegeId: number, opts: { f?: Fetch; now?: Date } = {}): Promise<ApplyWindow[]> {
  collegeId = sectionPage(collegeId); // each section has its own
  const now = opts.now ?? new Date();
  let all: Record<string, { at: string; list: ApplyWindow[] }> = {};
  try { all = JSON.parse(localStorage.getItem(APPLY_KEY) ?? '{}'); } catch { /* none saved */ }
  const cached = all[String(collegeId)];
  if (cached && now.getTime() - new Date(cached.at).getTime() < MAX_AGE_MS) return cached.list;
  try {
    const list = parseApplyWindows(await getJson<unknown>(opts.f ?? fetch, `rpc/college_application_dates?cid=${collegeId}`));
    try {
      all[String(collegeId)] = { at: now.toISOString(), list };
      const keys = Object.keys(all).sort((a, b) => all[b].at.localeCompare(all[a].at));
      for (const k of keys.slice(40)) delete all[k];
      localStorage.setItem(APPLY_KEY, JSON.stringify(all));
    } catch { /* storage full */ }
    return list;
  } catch {
    return cached?.list ?? [];
  }
}

// ---- what an exam opens up (exam page: how many colleges take it, examples, how hard) --------------------------

const OVERVIEW_KEY = 'cc-exam-overview-v1';
/** Set once the server says it has no exam_overview yet, so the app stops asking until next start. */
let overviewMissing = false;

/** Checks a server answer has the shape the app reads, and drops anything else. */
export function parseOverview(raw: unknown): ExamOverview | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.n !== 'number' || !Number.isFinite(r.n) || r.n < 0) return null;
  const o: ExamOverview = { n: Math.round(r.n) };
  if (Array.isArray(r.top)) {
    o.top = r.top.filter((x): x is OverviewCollege => !!x && typeof x === 'object' && Number.isInteger((x as OverviewCollege).id) && typeof (x as OverviewCollege).name === 'string')
      .map((x) => ({ id: x.id, name: x.name, city: typeof x.city === 'string' ? x.city : '', state: typeof x.state === 'string' ? stateName(x.state) : '', ...(x.k ? { k: 1 } : {}) }));
  }
  if (Array.isArray(r.also)) o.also = r.also.filter((x): x is { e: string; n: number } => !!x && typeof x.e === 'string' && typeof x.n === 'number');
  const h = r.hard as ExamOverview['hard'] | undefined;
  if (h && typeof h.median === 'number' && typeof h.colleges === 'number' && typeof h.year === 'number') o.hard = { route: String(h.route ?? ''), year: h.year, colleges: h.colleges, median: h.median, ...(h.home ? { home: 1 } : {}) };
  return o;
}

/** Postgres array literal for a GET call: {"JoSAA (NIT/IIIT/GFTI)","Maharashtra CAP (AI, JEE Main)"}. */
const pgArray = (vals: string[]) => `{${vals.map((v) => `"${v.replace(/["\\]/g, '')}"`).join(',')}}`;

/** The exam's overview through a read-only function that returns counts, names and ranks only, no links. */
export async function fetchExamOverview(exam: string, f: Fetch = fetch, signal?: AbortSignal): Promise<ExamOverview | null> {
  return parseOverview(await getJson<unknown>(f, `rpc/exam_overview?ex=${q(exam)}&rts=${q(pgArray(routesOfExam(exam)))}`, signal));
}

/**
 * Fresh numbers for the exam page: a copy saved in the last day, else read live. Until the server has the function
 * (or when offline) the page keeps the bundled copy. Never throws; true when something new was applied.
 */
export async function loadExamOverview(exam: string, opts: { f?: Fetch; now?: Date } = {}): Promise<boolean> {
  const now = opts.now ?? new Date();
  let all: Record<string, { at: string; o: ExamOverview }> = {};
  try { all = JSON.parse(localStorage.getItem(OVERVIEW_KEY) ?? '{}'); } catch { /* none saved */ }
  const cached = all[exam];
  if (cached && now.getTime() - new Date(cached.at).getTime() < MAX_AGE_MS) { setLiveOverview(exam, cached.o); return true; }
  if (overviewMissing) { if (cached) setLiveOverview(exam, cached.o); return !!cached; }
  try {
    const o = await fetchExamOverview(exam, opts.f ?? fetch);
    if (!o) return false;
    setLiveOverview(exam, o);
    try {
      all[exam] = { at: now.toISOString(), o };
      const keys = Object.keys(all).sort((a, b) => all[b].at.localeCompare(all[a].at));
      for (const k of keys.slice(40)) delete all[k];
      localStorage.setItem(OVERVIEW_KEY, JSON.stringify(all));
    } catch { /* storage full: it still shows this time */ }
    return true;
  } catch (e) {
    if (/ 404$/.test(String((e as Error)?.message))) overviewMissing = true;
    if (cached) setLiveOverview(exam, cached.o);
    return !!cached;
  }
}
/** Tests only. */
export const resetOverviewMissing = () => { overviewMissing = false; };

// ---- colleges affiliated to a university (GTU first, 29 Dec), read when the university's page opens -----------

/** One affiliated college: k courses, s seats where official or listed, f lowest yearly fee. */
export interface Affiliate { id: number; n: string; city: string | null; own: string | null; k: number; s: number | null; f: number | null }

/** The university's affiliated colleges through a read-only function. Never throws; empty when offline or none. */
export async function loadAffiliates(collegeId: number, f: Fetch = fetch): Promise<Affiliate[]> {
  const out = new Map<number, Affiliate>(), at = homeId(collegeId);
  for (const a of (await Promise.all(pagesOf(collegeId).map((x) => loadRecordAffiliates(x, f)))).flat()) {
    const id = homeId(a.id), had = out.get(id);
    if (id !== at && (!had || a.k > had.k)) out.set(id, a.id === id ? a : { ...a, id });
  }
  return [...out.values()];
}
async function loadRecordAffiliates(collegeId: number, f: Fetch): Promise<Affiliate[]> {
  const key = `cc-affil-v1-${collegeId}`;
  try {
    const c = JSON.parse(localStorage.getItem(key) ?? 'null') as { at: string; list: Affiliate[] } | null;
    if (c && Date.now() - new Date(c.at).getTime() < MAX_AGE_MS) return c.list;
  } catch { /* no copy */ }
  try {
    const r = await getJson<Affiliate[] | null>(f, `rpc/college_affiliates?cid=${collegeId}`);
    const list = Array.isArray(r) ? r : [];
    try { localStorage.setItem(key, JSON.stringify({ at: new Date().toISOString(), list })); } catch { /* storage full */ }
    return list;
  } catch {
    return [];
  }
}
