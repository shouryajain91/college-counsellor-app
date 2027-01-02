// Estimated cutoffs for colleges and seats that have no published closing number (task: "estimated cutoff where actual
// cutoff not available"). Two kinds, both marked on the row with `e` so every screen can say "Estimated":
//
//  - 'quota': a college has home-state seats on a route but no other-state seats (or the other way round). The missing
//    side is this college's own closing on the other side, times how the two sides usually differ on that route.
//  - 'model': a college has no cutoff at all, but it lists a state exam the app tracks. Its closing is worked out from
//    colleges on that route with similar placements, fees, NIRF rank and ownership (a small ridge regression, fitted
//    here from the data the app already has, so it follows the data when it changes).
//
// The tier label and score are left out on purpose: for colleges with cutoffs they already carry the cutoff, so a
// fit on them looks far better than it is for a college without one.
//
// Checked on 15 Dec 2026 against the full data (each college left out of its own fit):
//  - quota: UPTAC general seats typically within x1.13 of the real closing rank; JoSAA general x1.4, reserved x1.6 to x1.9.
//  - model: rank routes typically within x1.35 (KEAM) to x1.7 (COMEDK); Maharashtra CAP about 12 percentile; TNEA about 13 marks.
//    WBJEE (x2.6) and routes with too few colleges are left out.
import collegeExams from '../data/college-exams.json';
import { sectionPage } from './sections';
import type { College, Cutoff, Route, Unit } from './types';

export type EstimateKind = NonNullable<Cutoff['e']>;

/** State exams a college may list, and the app route whose cutoffs they set. */
export const EXAM_ROUTE: Record<string, string> = {
  'AP EAPCET': 'AP EAPCET', 'TG EAPCET': 'TG EAPCET', KCET: 'KCET (KEA)', COMEDK: 'COMEDK', 'MHT CET': 'Maharashtra CAP',
  KEAM: 'KEAM', TNEA: 'TNEA',
};

/** How far off an estimate typically was in the check, per route, said in the route's own unit. */
export const MODEL_ERROR: Record<string, string> = {
  'AP EAPCET': 'about 1.6 times the real closing rank either way',
  'TG EAPCET': 'about 1.4 times the real closing rank either way',
  'KCET (KEA)': 'about 1.6 times the real closing rank either way',
  COMEDK: 'about 1.7 times the real closing rank either way',
  KEAM: 'about 1.4 times the real closing rank either way',
  'Maharashtra CAP': 'about 12 percentile either way',
  TNEA: 'about 13 marks either way',
};
const QUOTA_ROUTES = ['UPTAC', 'JoSAA (NIT/IIIT/GFTI)'];
const MIN_FIT = 20;
const MIN_PAIRS = 8;

/** Closing -> a log "difficulty" where smaller is harder, so ratios and differences behave alike across units. */
function tx(unit: Unit, v: number): number | null {
  if (unit === 'rank') return v > 0 ? Math.log(v) : null;
  if (unit === 'pct') return v < 100.0001 ? Math.log(100.0001 - v) : null;
  if (unit === 'mark') return v < 200.5 ? Math.log(200.5 - v) : null;
  return null;
}
function itx(unit: Unit, t: number): number {
  if (unit === 'rank') return Math.max(1, Math.round(Math.exp(t)));
  if (unit === 'pct') return Math.round((100.0001 - Math.exp(t)) * 100) / 100;
  return Math.round((200.5 - Math.exp(t)) * 10) / 10;
}

const GOVT = /\bGovt\.?\b|Government|\bGEC\b|National Institute|University College|\bState\b|Indian Institute/i;
function features(c: College): number[] {
  const s = c.salaryLpa, p = c.placementPct, n = c.nirf, f = c.fee4yLakh;
  const govt = ['IIT', 'NIT', 'IIIT', 'Government', 'AIIMS'].includes(c.kind) || /gov|public|central|state/i.test(c.ownership ?? '') || GOVT.test(c.name);
  return [
    s && s > 0 ? Math.log(s) : 0, s && s > 0 ? 0 : 1,
    p != null ? p / 100 : 0, p != null ? 0 : 1,
    n && n > 0 ? -Math.log(n) : 0, n && n > 0 ? 0 : 1,
    f && f > 0 ? Math.log(f) : 0, f && f > 0 ? 0 : 1,
    govt ? 1 : 0,
  ];
}

/** Solves (A'A + P) b = A'y by Gaussian elimination; P is the ridge penalty per column. */
function ridge(X: number[][], y: number[], penalty: number[]): number[] {
  const k = penalty.length;
  const M = Array.from({ length: k }, (_, i) => Array.from({ length: k + 1 }, (_, j) => (j === i ? penalty[i] : 0)));
  X.forEach((row, n) => {
    for (let i = 0; i < k; i++) {
      if (!row[i]) continue;
      for (let j = 0; j < k; j++) M[i][j] += row[i] * row[j];
      M[i][k] += row[i] * y[n];
    }
  });
  for (let i = 0; i < k; i++) {
    let p = i;
    for (let r = i + 1; r < k; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    const d = M[i][i] || 1e-9;
    for (let r = 0; r < k; r++) {
      if (r === i) continue;
      const f = M[r][i] / d;
      if (f) for (let j = i; j <= k; j++) M[r][j] -= f * M[i][j];
    }
  }
  return M.map((row, i) => row[k] / (row[i] || 1e-9));
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};

/** Other-state seats from home-state seats at the same college (and back), on routes that have both. */
export function estimateQuotas(cutoffs: Cutoff[], routes: Map<string, Route>): Cutoff[] {
  const out: Cutoff[] = [];
  for (const route of QUOTA_ROUTES) {
    const unit = routes.get(route)?.unit;
    if (!unit) continue;
    const byCollege = new Map<number, Cutoff[]>();
    for (const r of cutoffs) if (r.r === route && !r.e) byCollege.set(r.c, [...(byCollege.get(r.c) ?? []), r]);
    // log(O) - log(H) per category, over colleges that publish both
    const diffs = new Map<string, number[]>();
    for (const rows of byCollege.values()) {
      for (const h of rows) {
        if (h.q !== 'H') continue;
        const o = rows.find((x) => x.q === 'O' && x.k === h.k);
        const th = tx(unit, h.m), to = o && tx(unit, o.m);
        if (th != null && to != null) diffs.set(h.k, [...(diffs.get(h.k) ?? []), to - th]);
      }
    }
    const shift = new Map([...diffs].filter(([, d]) => d.length >= MIN_PAIRS).map(([k, d]) => [k, median(d)]));
    for (const rows of byCollege.values()) {
      const quotas = new Set(rows.map((x) => x.q));
      if (quotas.has('A') || quotas.has('H') === quotas.has('O')) continue;
      const to: 'H' | 'O' = quotas.has('H') ? 'O' : 'H';
      for (const row of rows) {
        const d = shift.get(row.k);
        if (d == null) continue;
        const move = (v: number | null) => {
          const t = v == null ? null : tx(unit, v);
          return t == null ? null : itx(unit, t + (to === 'O' ? d : -d));
        };
        const a = move(row.a), m = move(row.m);
        if (a == null || m == null) continue;
        out.push({ c: row.c, r: route, k: row.k, q: to, a, m, s: move(row.s), y: row.y, e: 'quota' });
      }
    }
  }
  return out;
}

/** A general-seat cutoff for colleges with none, on the state routes they list. */
export function estimateMissing(colleges: College[], cutoffs: Cutoff[], routes: Map<string, Route>, examsOf: Record<string, string[]>): Cutoff[] {
  const routeNames = Object.values(EXAM_ROUTE).filter((r) => routes.has(r) && MODEL_ERROR[r]);
  const idx = new Map(routeNames.map((r, i) => [r, i]));
  const byId = new Map(colleges.map((c) => [c.id, c]));
  const withRows = new Set(cutoffs.map((r) => r.c));
  // Training: each college's general-seat typical closing on each route (home > all-India > other quota).
  const pick = new Map<string, Cutoff>();
  const rank = { H: 0, A: 1, O: 2 } as const;
  const quotaCount = new Map<string, Map<string, number>>();
  for (const r of cutoffs) {
    if (r.e || r.k !== 'OPEN' || !idx.has(r.r)) continue;
    const qc = quotaCount.get(r.r) ?? new Map<string, number>();
    qc.set(r.q, (qc.get(r.q) ?? 0) + 1);
    quotaCount.set(r.r, qc);
    const key = `${r.c}|${r.r}`;
    const had = pick.get(key);
    if (!had || rank[r.q] < rank[had.q]) pick.set(key, r);
  }
  const X: number[][] = [], y: number[] = [], perRoute = new Map<string, number>();
  for (const r of pick.values()) {
    const c = byId.get(r.c);
    const t = tx(routes.get(r.r)!.unit, r.m);
    if (!c || t == null) continue;
    const x = new Array(routeNames.length).fill(0);
    x[idx.get(r.r)!] = 1;
    X.push([...x, ...features(c)]);
    y.push(t);
    perRoute.set(r.r, (perRoute.get(r.r) ?? 0) + 1);
  }
  if (!X.length) return [];
  const nf = X[0].length - routeNames.length;
  const b = ridge(X, y, [...new Array(routeNames.length).fill(0.01), ...new Array(nf).fill(1)]);
  const out: Cutoff[] = [];
  for (const [id, exams] of Object.entries(examsOf)) {
    const c = byId.get(Number(id));
    if (!c || withRows.has(c.id)) continue;
    for (const route of new Set(exams.map((e) => EXAM_ROUTE[e]).filter(Boolean))) {
      if (!idx.has(route) || (perRoute.get(route) ?? 0) < MIN_FIT) continue;
      const qc = [...(quotaCount.get(route) ?? new Map()).entries()].sort((p, q) => q[1] - p[1]);
      const q = (qc[0]?.[0] ?? 'A') as Cutoff['q'];
      const f = features(c);
      const t = b[idx.get(route)!] + f.reduce((s, v, i) => s + v * b[routeNames.length + i], 0);
      const v = itx(routes.get(route)!.unit, t);
      out.push({ c: c.id, r: route, k: 'OPEN', q, a: v, m: v, s: null, y: routes.get(route)!.year, e: 'model' });
    }
  }
  return out;
}

export function estimateAll(colleges: College[], cutoffs: Cutoff[], routes: Map<string, Route>, examsOf: Record<string, string[]>): Cutoff[] {
  const real = cutoffs.filter((r) => !r.e);
  return [...estimateQuotas(real, routes), ...estimateMissing(colleges, real, routes, examsOf)];
}

/** One line on how an estimated row was worked out, for the college page. */
export function estimateNote(row: Pick<Cutoff, 'e' | 'q' | 'r'>): string {
  if (row.e === 'quota') {
    const from = row.q === 'O' ? 'home-state' : 'other-state';
    return `Estimated from this college's ${from} seats on ${row.r} and how the two usually differ there.`;
  }
  if (row.e === 'model') {
    return `Estimated: this college publishes no ${row.r} closing, so it is worked out from ${row.r} colleges with similar placements, fees and NIRF rank. Such estimates were typically off by ${MODEL_ERROR[row.r] ?? 'a fair amount'}.`;
  }
  return '';
}

const listOf = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** What the college page says when it has no cutoff to show, published or estimated, so the gap never looks like a bug.
 *  appExams: exams the app links to the college; hasOther: it has cutoffs, just none for this student's category, quota or stream. */
export function noCutoffNote(id: number, appExams: string[], hasOther = false): string {
  if (hasOther) return 'This college has cutoffs, but only for seats that are not open to you, such as another category or another state\'s home-state seats.';
  const listed = (collegeExams as Record<string, string[]>)[String(sectionPage(id))];
  if (listed) {
    const real = listed.filter((e) => e !== 'Class 12');
    if (!real.length) {
      return listed.includes('Class 12')
        ? 'No cutoff is published here. This college admits on class 12 marks, so there is no entrance rank to compare.'
        : 'No cutoff is published for this college, and it does not say which entrance exam it admits through, so we do not guess one.';
    }
    return `No cutoff is published for this college. It admits through ${listOf(real)}. We only estimate a cutoff where we could check the estimates against real ones, and we could not for ${real.length > 1 ? 'these exams' : 'this exam'} here, so we leave it blank rather than guess.`;
  }
  if (appExams.length) return `No cutoff is published for this college yet. Admission is through ${listOf(appExams)}.`;
  return 'No cutoff is published for this college. Colleges like this often admit on class 12 marks or their own test, so check its admission page before you rely on it.';
}
