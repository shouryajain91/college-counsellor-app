// NAAC and NBA approvals, and fees part by part with where each figure was read (Shourya, 29 Dec 2026: NAAC and NBA go
// in with the college page restructure; fees need their source "also in system"). Read through one read-only function on
// the server, college_trust(cid). Until that function exists, or when it can't be reached, everything here is empty and
// the page leaves those parts out.
import { useEffect, useState } from 'react';
import { readTrust } from './live';
import type { College } from './types';
import type { Stream } from './streams';
import { mySection, pagesOf } from './sections';

export interface Naac { grade: string; cgpa: number | null; /** "2025-06-14" */ on: string | null; /** The grade is of the university this college is part of. */ part: boolean }
export interface Nba { program: string; level: string; /** "2028-06-30" */ till: string | null }
export interface FeeRow {
  courses: string; type: string; years: number | null; quota: string | null; year: string | null;
  first: number | null; total: number | null; tuition: number | null;
  parts: { name: string; amount: number; per: 'once' | 'semester' | null }[];
  source: string; official: boolean;
}
export interface HostelRow { room: string; who: string | null; total: number; mess: boolean; year: string | null; source: string; official: boolean }
export interface Trust { naac: Naac | null; nba: Nba[]; fees: FeeRow[]; hostel: HostelRow[] }
export const NO_TRUST: Trust = { naac: null, nba: [], fees: [], hostel: [] };

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

/** The server's answer, checked field by field: a row without its main figure or source is left out. */
export function parseTrust(raw: unknown): Trust {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return NO_TRUST;
  const o = raw as Record<string, unknown>, n = (o.naac ?? null) as Record<string, unknown> | null;
  const grade = n && str(n.grade);
  return {
    naac: grade ? { grade, cgpa: num(n!.cgpa), on: str(n!.on), part: n!.part === true } : null,
    nba: list(o.nba).flatMap((x) => { const program = str(x.program); return program ? [{ program, level: str(x.level) ?? 'UG', till: str(x.till) }] : []; }),
    fees: list(o.fees).flatMap((x) => {
      const source = str(x.source), courses = str(x.courses), first = num(x.first), total = num(x.total), tuition = num(x.tuition);
      if (!source || !courses || (first == null && total == null && tuition == null)) return [];
      return [{ courses, type: str(x.type) ?? '', years: num(x.years), quota: str(x.quota), year: str(x.year), first, total, tuition, source, official: x.official === true,
        parts: list(x.parts).flatMap((q) => { const name = str(q.name), amount = num(q.amount); return name && amount ? [{ name, amount, per: q.per === 'once' || q.per === 'semester' ? q.per : null }] : []; }) }];
    }),
    hostel: list(o.hostel).flatMap((x) => {
      const room = str(x.room), total = num(x.total), source = str(x.source);
      return room && total && source ? [{ room, who: str(x.who), total, mess: x.mess === true, year: str(x.year), source, official: x.official === true }] : [];
    }),
  };
}

const seen = new Map<number, Trust>();
/** Reads every college afresh next time. */
export const forgetTrust = () => seen.clear();
/** A college with several sections is approved as one: grades and approvals from any of its records. Fees and hostel stay the
 *  student's own section's, and come from the others only when theirs has none. */
export function oneTrust(all: Trust[], stream: string | null): Trust {
  const [mine] = all, by = new Map(all.flatMap((t) => t.nba).map((x) => [`${x.program.toLowerCase().replace(/[^a-z0-9]/g, '')}|${x.level}|${x.till}`, x]));
  const fees = !stream || feesFor(mine, stream as Stream).length ? mine.fees : all.flatMap((t) => t.fees);
  return { naac: (all.find((t) => t.naac && !t.naac.part) ?? all.find((t) => t.naac))?.naac ?? null, nba: [...by.values()], fees: fees.length ? fees : all.find((t) => t.fees.length)?.fees ?? [], hostel: all.find((t) => t.hostel.length)?.hostel ?? [] };
}
const known = (id: number): Trust => {
  const pages = pagesOf(id);
  return pages.length > 1 ? (pages.some((x) => seen.has(x)) ? oneTrust(pages.map((x) => seen.get(x) ?? NO_TRUST), mySection(id)) : NO_TRUST) : seen.get(id) ?? NO_TRUST;
};
export async function loadTrust(id: number, read: (id: number) => Promise<unknown> = readTrust): Promise<Trust> {
  const pages = pagesOf(id);
  return pages.length > 1 ? oneTrust(await Promise.all(pages.map((x) => loadRecord(x, read))), mySection(id)) : loadRecord(id, read);
}
async function loadRecord(id: number, read: (id: number) => Promise<unknown>): Promise<Trust> {
  const had = seen.get(id);
  if (had) return had;
  try { const t = parseTrust(await read(id)); seen.set(id, t); return t; } catch { return NO_TRUST; }
}
export function useTrust(id: number): Trust {
  const section = mySection(id), [t, set] = useState<Trust>(() => known(id));
  useEffect(() => { let on = true; set(known(id)); void loadTrust(id).then((x) => { if (on) set(x); }); return () => { on = false; }; }, [id, section]);
  return t;
}

const TYPE: Partial<Record<Stream, RegExp>> = {
  Engineering: /engineer|b\.?tech|b\.?e\b/i, Medical: /medic|mbbs|health/i, Law: /law/i, Design: /design/i, Commerce: /commerce|management|bba/i, Sciences: /scien/i,
};
const PG = /^\s*(?:M\.?\s?(?:Tech|Sc|A|Com|Des|Arch|Pharm|Plan|S|D|Ch|Phil)\b|MBA|MCA|MBBS? ?PG|LL\.?M|Ph\.?\s?D|PG|Post ?graduate|Diploma|Certificate|D\.? ?Pharm)/i;
/** Fees filed under the student's own stream. Another stream's fee is never shown as theirs. */
export function feesFor(t: Trust, stream: Stream): FeeRow[] {
  const re = TYPE[stream];
  // Filed under the stream first. Course names decide only for fees filed under no other stream: on a page that covers several
  // sections, "B.Tech Computer Science" is not a science fee and "BBA LLB" is not a commerce one.
  const typed = re ? t.fees.filter((f) => re.test(f.type)) : t.fees;
  const all = typed.length || !re ? typed : t.fees.filter((f) => re.test(f.courses) && !(stream !== 'Engineering' && /B\.?\s?Tech|\bB\.?E\b/i.test(f.courses)) && !(stream === 'Commerce' && /LL\.?\s?B/i.test(f.courses)));
  // bachelor's courses, when there are any: a master's or diploma fee must not stand for what a class 12 student pays
  const ug = all.filter((f) => !PG.test(f.courses)), some = ug.length ? ug : all;
  // at a medical college the fee that is asked about is MBBS, not nursing or lab courses beside it
  const mbbs = stream === 'Medical' ? some.filter((f) => /\bMBBS\b/i.test(f.courses)) : [], own = mbbs.length ? mbbs : some;
  // the newest year only, when the college has given more than one
  const y = (f: FeeRow) => Number(f.year?.slice(0, 4)) || 0, top = Math.max(0, ...own.map(y));
  return own.filter((f) => y(f) === top);
}
/** A fee an Indian student on an ordinary seat pays, whatever words the college used for that. */
const everyone = (f: FeeRow) => !f.quota || /^(?:all|any|general|ur|regular|regular seats|indian (?:students|nationals)|(?:all|general) \((?:resident )?indians?(?: students)?\)|general category|general \/ obc \/ ews(?: \/ sc \/ st)?|general and sc \/ st)$/i.test(f.quota.trim());
const abroad = (seat: string) => /nri|foreign|international|oci|pio|saarc|sponsored/i.test(seat) && !/non-sponsored/i.test(seat);
/** Course totals that differ by course, for every quota: "₹16.61 to 19.01 lakh". */
export function feeRange(t: Trust, stream: Stream): { low: FeeRow; high: FeeRow } | null {
  const own = feesFor(t, stream);
  if (own.length < 2 || !own.every((f) => everyone(f) && f.total != null)) return null;
  const by = [...own].sort((a, b) => a.total! - b.total!);
  if (by[0].total === by[by.length - 1].total) return null; // the same for every course: one fee
  return { low: by[0], high: by[by.length - 1] };
}
/** What each kind of seat pays (by quota, or by family income at an IIT), when one fee does not hold for everyone. */
export function feeBySeat(t: Trust, stream: Stream): { seat: string; total: number | null; first: number | null; years: number | null; from: boolean }[] {
  const own = feesFor(t, stream).filter((f) => f.total != null || f.first != null || f.tuition != null);
  if (own.length < 2 || own.every(everyone)) return [];
  const by = new Map<string, { seat: string; total: number | null; first: number | null; years: number | null; from: boolean }>();
  for (const f of own) {
    const k = everyone(f) ? 'General seats' : f.quota!.replace(/^management$/i, 'management seats').replace(/^government\b/i, 'government seats');
    const row = { seat: k.charAt(0).toUpperCase() + k.slice(1), total: f.total, first: f.first ?? f.tuition, years: f.years, from: false }, had = by.get(k);
    const pay = (x: { total: number | null; first: number | null }) => x.total ?? x.first ?? 0;
    // several fees for one kind of seat: show where they start
    if (!had) by.set(k, row); else if (pay(row) !== pay(had)) by.set(k, { ...(pay(row) < pay(had) ? row : had), from: true });
  }
  return [...by.values()].sort((a, b) => Number(b.seat === 'General seats') - Number(a.seat === 'General seats') || Number(abroad(a.seat)) - Number(abroad(b.seat)));
}
/** One fee that answers for the whole stream here: a single row, for every quota, with its course total. */
export function mainFee(t: Trust, stream: Stream): FeeRow | null {
  const own = feesFor(t, stream);
  return own.length && own.every((f) => f.total != null && f.total === own[0].total && everyone(f)) ? own[0] : null;
}

const month = (d: string) => { const x = new Date(`${d}T00:00:00`); return Number.isNaN(x.getTime()) ? null : x.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); };
/** NAAC grades run for five years (seven for a few), so an older one may have lapsed. */
export const naacOld = (n: Naac, today: Date) => !!n.on && today.getTime() - new Date(`${n.on}T00:00:00`).getTime() > 5 * 365.25 * 864e5;
export const naacWhen = (n: Naac) => (n.on ? month(n.on) : null);
/** NBA approvals still running, bachelor's courses first, those ending together on one line. */
export function nbaLines(t: Trust, today: Date): { courses: string; till: string }[] {
  const now = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`, by = new Map<string, string[]>();
  const live = t.nba.filter((x) => x.till && x.till >= now);
  const ug = live.filter((x) => /ug|bachelor/i.test(x.level));
  for (const x of [...(ug.length ? ug : live)].sort((a, b) => (b.till ?? '').localeCompare(a.till ?? ''))) {
    const k = month(x.till!); if (!k) continue;
    by.set(k, [...(by.get(k) ?? []), x.program]);
  }
  return [...by].map(([till, l]) => ({ till, courses: l.length > 3 ? `${l.slice(0, 2).join(', ')} and ${l.length - 2} more` : l.join(', ') }));
}

/** The college with that one fee as its fee, so every figure on the page starts from the same number. */
export function pricedWith(c: College, t: Trust, stream: Stream): College {
  const f = mainFee(t, stream) ?? feeRange(t, stream)?.high; // fees that differ by course: the higher one, so no one plans on too little
  return f ? { ...c, fee4yLakh: f.total! / 1e5, feeConf: f.official ? 'official' : 'listed', ...(f.years ? { feeYears: f.years } : {}), ...(f.tuition ? { tuitionYear: f.tuition } : {}) } : c;
}
