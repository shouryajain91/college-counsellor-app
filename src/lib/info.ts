// What a college offers beyond cutoffs and placements: its programmes, seats a year, course length, student rating,
// what its fees cover, its placement record as reported, and what stands out. Read from college-finder's records.
import raw from '../data/college-info.json';
import type { Stream } from './streams';

interface Part { progs?: string[]; intake?: number; yrs?: number; nirf?: number; rating?: string; feeyr?: string; feeinc?: string; plc?: string; med?: number; hs?: string | number; exams?: string[] }
interface Entry { medical?: Part; law?: Part; design?: Part; science?: Part; commerce?: Part; usp?: string[]; feeinc?: string; feeyear?: string }

const all = raw as unknown as Record<string, Entry>;
const KEY: Partial<Record<Stream, keyof Entry>> = { Medical: 'medical', Law: 'law', Design: 'design', Sciences: 'science', Commerce: 'commerce' };

export interface CollegeFacts {
  progs: string[]; intake: number | null; yrs: number | null; /** The college's NIRF rank in its stream's own list (law or medical). */
  streamRank: number | null; rating: string | null;
  feeYear: string | null; feeCovers: string | null; placements: string | null; higherStudies: string | null; standsOut: string[];
}

const year = (s?: string) => (s && /\d{4}/.test(s) ? s : null);

export function collegeFacts(id: number, stream: Stream): CollegeFacts | null {
  const e = all[String(id)];
  if (!e) return null;
  const k = KEY[stream];
  const part = (k ? (e[k] as Part | undefined) : undefined) ?? {};
  const facts: CollegeFacts = {
    progs: part.progs ?? [],
    intake: part.intake ?? null,
    yrs: part.yrs ?? null,
    streamRank: stream === 'Law' || stream === 'Medical' ? part.nirf ?? null : null,
    rating: part.rating ?? null,
    feeYear: year(part.feeyr) ?? year(e.feeyear),
    feeCovers: part.feeinc ?? e.feeinc ?? null,
    placements: part.plc ?? null,
    higherStudies: part.hs != null ? String(part.hs) : null,
    standsOut: e.usp ?? [],
  };
  const any = facts.progs.length || facts.intake || facts.yrs || facts.streamRank || facts.rating || facts.feeCovers || facts.placements || facts.higherStudies || facts.standsOut.length;
  return any ? facts : null;
}
