// What a college offers beyond cutoffs and placements: its programmes, seats a year, course length, student rating,
// its fees and what they cover, hostel and mess costs, its NIRF standing, its placement record as reported, and what
// stands out. Bundled from college-finder's records, then refreshed live when a college page opens.
import { nirfOf } from './nirf';
import raw from '../data/college-info.json';
import { hostOf, isUrl } from './sources';
import type { Stream } from './streams';
import { pagesOf, sectionPage } from './sections';

export interface Part {
  progs?: string[]; intake?: number; yrs?: number; rating?: string; feeyr?: string; feeinc?: string; plc?: string; med?: number;
  hs?: string | number; exams?: string[];
  /** NIRF rank in the stream's own list (law, medical); commerce keeps its NIRF College rank or band here too. */
  nirf?: number | string; nirfr?: number; nirfs?: number;
  /** NIRF College rank or band, for sciences. */
  nirfc?: number | string;
  /** Total fees in lakh over feeyrs years (fee4: four years, for sciences). */
  fee?: number; fee4?: number; feeyrs?: number; tui?: number; hostel?: number; mess?: number; feesrc?: string;
  type?: string; kind?: string; short?: string; sal?: number; plcpct?: number;
  /** Where the seat count comes from, like "official: NMC list of MBBS colleges, AY 2026-27". */
  intakesrc?: string;
  /** The service bond after the course, in words, and where it was read. */
  bond?: string; bondsrc?: string;
  /** MBBS internship stipend a month in rupees as the college told NMC, the state rate where it differs, and whether DA is added. */
  stipend?: number; stipendstate?: number; stipendda?: boolean; stipendsrc?: string;
}
/** The official website, only when we have opened it and it is this college's. of: 'university' when it is the site of the
 *  university this college is part of. Read live only: an address can be taken over, so none is bundled in the app. */
export interface Site { url: string; of?: 'college' | 'university' }
export interface Entry { medical?: Part; law?: Part; design?: Part; science?: Part; commerce?: Part; usp?: string[]; site?: Site; feeinc?: string; feeyear?: string }

const all = raw as unknown as Record<string, Entry>;
/** Facts read live this session, which win over the bundled copy. */
const live = new Map<number, Entry>();
const KEY: Partial<Record<Stream, keyof Entry>> = { Medical: 'medical', Law: 'law', Design: 'design', Sciences: 'science', Commerce: 'commerce' };

/** Puts one college's live facts in use. Bundled fields the live copy lacks stay. */
export function setLiveFacts(id: number, e: Entry) {
  const base = all[String(id)] ?? {};
  const merged: Entry = { ...base };
  for (const k of ['medical', 'law', 'design', 'science', 'commerce'] as const) {
    if (e[k]) merged[k] = { ...(base[k] ?? {}), ...e[k] };
  }
  if (e.usp?.length) merged.usp = e.usp;
  if (e.site) merged.site = e.site; else delete merged.site;
  live.set(id, merged);
}

/** The college's official site, or null when we have none we trust. */
export function officialSite(id: number): { url: string; host: string; label: string } | null {
  const s = pagesOf(id).map((x) => live.get(x)?.site).find((x) => x && isUrl(x.url));
  if (!s || !isUrl(s.url)) return null;
  const host = hostOf(s.url);
  return host ? { url: s.url.trim(), host, label: s.of === 'university' ? "University's official site" : 'Official site' } : null;
}

export interface CollegeFacts {
  progs: string[]; intake: number | null; yrs: number | null; /** The college's NIRF rank in its stream's own list (law or medical). */
  streamRank: number | null; rating: string | null;
  feeYear: string | null; feeCovers: string | null; placements: string | null; higherStudies: string | null; standsOut: string[];
  /** Total fees in lakh, and the years they cover. */
  fee: number | null; feeYears: number | null;
  /** Tuition, hostel rent and mess, each in rupees a year. */
  tuition: number | null; hostel: number | null; mess: number | null;
  /** Where the fee comes from: the college itself, or a listing site. */
  feeSource: 'official' | 'listed' | null;
  /** NIRF standing in words, like "NIRF Law #3" or "NIRF College 101-150". */
  nirfLabel: string | null;
  /** National Law University, Institute of National Importance and the like. */
  tags: string[];
  /** Where the seat count comes from: the regulator's own list, or a listing site. */
  intakeSource: 'official' | 'listed' | null;
  /** The service bond after the course, in words (medical), and whether it is the official rule or as listed. */
  bond: string | null; bondSource: 'official' | 'listed' | null;
  /** MBBS internship stipend a month in rupees, as the college reported it to NMC (medical). */
  stipend: { amount: number; stateRate: number | null; da: boolean } | null;
}

const srcKind = (s?: string): 'official' | 'listed' | null => (!s ? null : /^official/i.test(s) ? 'official' : 'listed');
const year = (s?: string) => (s && /\d{4}/.test(s) ? s : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

function tagsOf(part: Part): string[] {
  const t: string[] = [];
  if (part.type === 'NLU') t.push('National Law University');
  if (/\bINI\b/.test(part.type ?? '')) t.push('Institute of National Importance');
  return t;
}

export function collegeFacts(id: number, stream: Stream): CollegeFacts | null {
  const page = sectionPage(id), e = live.get(page) ?? all[String(page)];
  if (!e) return null;
  const k = KEY[stream];
  const part = (k ? (e[k] as Part | undefined) : undefined) ?? {};
  const fee = num(part.fee);
  const src = part.feesrc ?? '';
  const nirf = nirfOf(id, stream);
  const streamRank = nirf && !nirf.otherList ? nirf.rank : null;
  const facts: CollegeFacts = {
    progs: part.progs ?? [],
    intake: num(part.intake),
    yrs: num(part.yrs),
    streamRank: streamRank ?? null,
    rating: part.rating ?? null,
    feeYear: year(part.feeyr) ?? year(e.feeyear),
    feeCovers: part.feeinc ?? e.feeinc ?? null,
    placements: part.plc ?? null,
    higherStudies: part.hs != null ? String(part.hs) : null,
    standsOut: e.usp ?? [],
    fee,
    feeYears: num(part.feeyrs) ?? num(part.yrs),
    tuition: num(part.tui),
    hostel: num(part.hostel),
    mess: num(part.mess),
    feeSource: fee == null || !src ? null : /^official/i.test(src) ? 'official' : 'listed',
    nirfLabel: nirf?.label ?? null,
    tags: tagsOf(part),
    intakeSource: num(part.intake) ? srcKind(part.intakesrc) : null,
    bond: part.bond?.trim() || null,
    bondSource: part.bond?.trim() ? srcKind(part.bondsrc) : null,
    stipend: num(part.stipend) ? { amount: num(part.stipend)!, stateRate: num(part.stipendstate) ?? null, da: part.stipendda === true } : null,
  };
  const any = facts.progs.length || facts.intake || facts.yrs || facts.streamRank || facts.rating || facts.feeCovers || facts.placements
    || facts.higherStudies || facts.standsOut.length || facts.fee || facts.hostel || facts.nirfLabel || facts.bond || facts.stipend;
  return any ? facts : null;
}
