// NIRF ranks per list. NIRF ranks a college separately in each of its lists (Engineering, Law,
// Medical, College, Overall and so on), so IIT Delhi can be #2 for engineering and #4 overall.
// The app shows the rank of the list that fits the stream being viewed, named with the list and year.
// Bundled copy: src/data/nirf.json (pulled from the nirf_ranks table); live copy replaces it when fetched.
import bundled from '../data/nirf.json';
import { pagesOf } from './sections';
import type { Stream } from './streams';

export type NirfList = 'Engineering' | 'Medical' | 'Dental' | 'Law' | 'Management' | 'College' | 'University'
  | 'Research' | 'Overall' | 'Architecture' | 'Pharmacy';

type Entry = [NirfList, number | string];
type Data = { year: number; ranks: Record<string, Entry[]> };

/** Lists to try for each stream, best fit first. NIRF has no design list, so Design borrows the nearest ones. */
export const NIRF_ORDER: Record<Stream, NirfList[]> = {
  Engineering: ['Engineering'],
  Medical: ['Medical', 'Dental'],
  Law: ['Law'],
  Sciences: ['College', 'Research', 'University', 'Overall'],
  Commerce: ['College', 'Management', 'University', 'Overall'],
  Design: ['Architecture', 'Overall', 'University', 'Research'],
};

const LISTS = new Set<string>(['Engineering', 'Medical', 'Dental', 'Law', 'Management', 'College', 'University', 'Research', 'Overall', 'Architecture', 'Pharmacy']);

let data: Data = bundled as unknown as Data;

/** Back to the bundled ranks. */
export const resetNirf = () => { data = bundled as unknown as Data; };

export interface NirfRow { college_id: number; list: string; year: number; rank: number | null; band: string | null }

/** Replace the bundled ranks with rows from the server (nirf_ranks). Empty input keeps the bundled copy. */
export function setLiveNirf(rows: NirfRow[] | null | undefined) {
  if (!rows?.length) return;
  const year = Math.max(...rows.map((r) => r.year));
  const ranks: Record<string, Entry[]> = {};
  for (const r of rows) {
    if (r.year !== year) continue;
    const v = r.rank ?? r.band;
    if (v == null || v === '' || !LISTS.has(r.list)) continue;
    (ranks[String(r.college_id)] ??= []).push([r.list as NirfList, v]);
  }
  data = { year, ranks };
}

export interface NirfRank {
  list: NirfList;
  year: number;
  /** The exact rank, or null when NIRF only gives a band. */
  rank: number | null;
  /** The band, like "101-150", when there is no exact rank. */
  band: string | null;
  /** Full label, like "NIRF Engineering 2025 #2" or "NIRF College 2025 101-150". */
  label: string;
  /** Short badge, like "NIRF Overall #4". */
  badge: string;
  /** True when this is not the stream's own list (Design always, or a fallback list). */
  otherList: boolean;
  /** A line to show under the rank when it needs explaining. */
  note: string | null;
}

const LIST_WORD: Record<NirfList, string> = {
  Engineering: 'Engineering', Medical: 'Medical', Dental: 'Dental', Law: 'Law', Management: 'Management',
  College: 'College', University: 'University', Research: 'Research', Overall: 'Overall',
  Architecture: 'Architecture and Planning', Pharmacy: 'Pharmacy',
};

/** The NIRF rank to show for a college in a stream, or null when NIRF doesn't rank it in any fitting list. */
export function nirfOf(id: number, stream: Stream): NirfRank | null {
  // NIRF ranks the institution, so a rank kept with any of its sections is its rank.
  const entries = pagesOf(id).flatMap((x) => data.ranks[String(x)] ?? []);
  if (!entries.length) return null;
  const order = NIRF_ORDER[stream] ?? [];
  for (const list of order) {
    const hit = entries.find((e) => e[0] === list);
    if (!hit) continue;
    const v = hit[1];
    const rank = typeof v === 'number' ? v : /^\d+$/.test(String(v)) ? Number(v) : null;
    const band = rank == null ? String(v) : null;
    const word = LIST_WORD[list];
    const shown = rank != null ? `#${rank}` : band!;
    const otherList = stream === 'Design' || list !== order[0];
    const note = stream === 'Design'
      ? `NIRF has no design list, so this is the ${word.toLowerCase()} list.`
      : otherList ? `Not in the NIRF ${LIST_WORD[order[0]].toLowerCase()} list, so this is the ${word.toLowerCase()} list.` : null;
    return { list, year: data.year, rank, band, label: `NIRF ${word} ${data.year} ${shown}`, badge: `NIRF ${list === 'Architecture' ? 'Architecture' : word} ${shown}`, otherList, note };
  }
  return null;
}

/** Sort key for "best NIRF first" in a stream: the rank, or the start of the band, or 999 when unranked. */
export function nirfSortKey(id: number, stream: Stream): number {
  const r = nirfOf(id, stream);
  if (!r) return 999;
  if (r.rank != null) return r.rank;
  const m = /(\d+)/.exec(r.band ?? '');
  return m ? Number(m[1]) + 0.5 : 998;
}
