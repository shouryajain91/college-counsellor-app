// A college's standing in plain words: how hard its General seats were to get last year (closing rank as a share of
// everyone who sat the exam), where it ranks among colleges filled through the same counselling, and labels like
// National Law University. Worked out from cutoffs already in the app, so it needs nothing new from the server.
import { cutoffsByCollege, data, dataVersion, examByName, ROUTE_EXAM, routeByName } from './data';
import { routeInStream, type Stream } from './streams';
import type { Cutoff, Unit } from './types';
import type { CollegeFacts } from './info';
import { nirfOf } from './nirf';

export interface Standing {
  /** e.g. "Top 0.3% of CLAT takers", with what it rests on. */
  hardness: { line: string; detail: string } | null;
  /** e.g. "2nd hardest of 26 colleges through CLAT". */
  peers: { line: string; detail: string; place: number; total: number; exam: string } | null;
  /** Last year's General closing the standing rests on, for a top tile. */
  closing: { value: number; unit: Unit; course: string | null } | null;
  nirf: string | null;
  /** Why this NIRF list is shown, when it isn't the stream's own (Design has none). */
  nirfNote: string | null;
  tags: string[];
}

const QUOTA_ORDER: Cutoff['q'][] = ['A', 'H', 'O'];
const QUOTA_WORD: Record<Cutoff['q'], string> = { A: 'All India', H: 'home state', O: 'other state' };
const closing = (r: Cutoff) => r.s ?? r.a;
/** True when a lower closing number is harder to get. */
const lowerIsHarder = (u: Unit) => u === 'rank';

/** The General-seat row the standing rests on: the stream's own route, All India seats first. */
function headRow(id: number, stream: Stream): Cutoff | null {
  // Published rows only: an estimated cutoff (lib/estimate.ts) never stands in for how hard a college is to get into.
  const rows = (cutoffsByCollege.get(id) ?? []).filter((r) => !r.e && r.k === 'OPEN' && routeInStream(r.r, stream) && closing(r) != null);
  for (const q of QUOTA_ORDER) {
    const hit = rows.filter((r) => r.q === q);
    if (hit.length) return hit.sort((a, b) => (lowerIsHarder(routeByName.get(a.r)?.unit ?? 'rank') ? closing(a) - closing(b) : closing(b) - closing(a)))[0];
  }
  return null;
}

export const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

export function pctLine(share: number): string {
  if (share < 0.01) return '0.01%';
  if (share < 0.1) return `${(Math.round(share * 100) / 100).toFixed(2)}%`;
  if (share < 1) return `${(Math.round(share * 10) / 10).toFixed(1)}%`;
  return `${Math.round(share)}%`;
}

// Peers on the same route, quota and category, built once per data version.
let peerVersion = -1;
let peerMap = new Map<string, number[]>();
function peerList(r: Cutoff): number[] {
  if (peerVersion !== dataVersion) {
    peerVersion = dataVersion;
    const m = new Map<string, Map<number, number>>();
    for (const x of data.cutoffs) {
      if (x.k !== 'OPEN') continue;
      const v = closing(x);
      if (v == null) continue;
      const key = `${x.r}|${x.q}`;
      const byCollege = m.get(key) ?? new Map<number, number>();
      const unit = routeByName.get(x.r)?.unit ?? 'rank';
      const prev = byCollege.get(x.c);
      // One number per college: its hardest headline closing.
      if (prev == null || (lowerIsHarder(unit) ? v < prev : v > prev)) byCollege.set(x.c, v);
      m.set(key, byCollege);
    }
    peerMap = new Map([...m].map(([k, v]) => [k, [...v.values()]]));
  }
  return peerMap.get(`${r.r}|${r.q}`) ?? [];
}

export function collegeStanding(id: number, stream: Stream, facts: CollegeFacts | null, kind?: string): Standing {
  const row = headRow(id, stream);
  let hardness: Standing['hardness'] = null;
  let peers: Standing['peers'] = null;
  let closingTile: Standing['closing'] = null;
  if (row) {
    const unit = routeByName.get(row.r)?.unit ?? 'rank';
    const exam = ROUTE_EXAM.get(row.r) ?? row.r;
    const year = row.y ?? routeByName.get(row.r)?.year;
    const course = row.s != null ? row.sn : row.an;
    const v = closing(row);
    const pool = examByName.get(exam)?.pool ?? null;
    const seats = `${QUOTA_WORD[row.q]} General seats`;
    closingTile = { value: v, unit, course: course ?? null };
    const about = pool && pool > 10000 ? Math.round(pool / 1000) * 1000 : pool;
    if (unit === 'rank' && pool && v > 0 && v <= pool) {
      hardness = {
        line: `Top ${pctLine((v / pool) * 100)} of ${exam} takers`,
        detail: `${year ?? 'Last year'} closing rank ${v.toLocaleString('en-IN')}${course ? ` for ${course}` : ''} on ${seats}, out of about ${(about ?? pool).toLocaleString('en-IN')} who sat the exam.`,
      };
    } else if (unit === 'pct' && v > 0 && v < 100) {
      hardness = {
        line: `Top ${pctLine(100 - v)} of ${exam} takers`,
        detail: `${year ?? 'Last year'} closing percentile ${v}${course ? ` for ${course}` : ''} on ${seats}.`,
      };
    }
    const list = peerList(row);
    if (list.length >= 3) {
      const harder = list.filter((x) => (lowerIsHarder(unit) ? x < v : x > v)).length;
      const place = harder + 1;
      peers = {
        line: place === 1 ? `Hardest of ${list.length} colleges through ${row.r}` : `${ordinal(place)} hardest of ${list.length} colleges through ${row.r}`,
        detail: `Ranked by last year's General closing on ${QUOTA_WORD[row.q]} seats, among colleges in this app.`,
        place, total: list.length, exam,
      };
    }
  }
  const tags = [...(facts?.tags ?? [])];
  if (!tags.includes('Institute of National Importance') && ['IIT', 'NIT', 'AIIMS', 'IISER', 'NID'].includes(kind ?? '')) tags.push('Institute of National Importance');
  if (!tags.includes('National Law University') && kind === 'NLU') tags.push('National Law University');
  const nr = nirfOf(id, stream);
  return { hardness, peers, closing: closingTile, nirf: nr?.label ?? null, nirfNote: nr?.note ?? null, tags };
}

export const hasStanding = (s: Standing) => !!(s.hardness || s.peers || s.nirf || s.tags.length);
