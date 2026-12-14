import { cutoffsByCollege, data, EXAM_INPUTS } from './data';
import { fmtNum } from './format';
import { hasNumber } from './scores';
import { examsOf, routeInStream, streamOf } from './streams';
import type { College, Profile } from './types';

export const NOUN: Record<string, string> = { Engineering: 'engineering', Medical: 'medical', Design: 'design', Law: 'law', Sciences: 'science', Commerce: 'commerce' };

/** Colleges with at least one cutoff in this stream. */
export function streamPool(stream: string): College[] {
  return data.colleges.filter((c) => (cutoffsByCollege.get(c.id) ?? []).some((k) => routeInStream(k.r, stream as never)));
}

/** The stream's colleges, best NIRF first. */
export const streamTop = (stream: string) => streamPool(stream).sort((a, b) => (a.nirf ?? 999) - (b.nirf ?? 999));

/** Why a score matched no college: how far last year's seats went, and which exams could open more. */
export function noMatchReason(p: Profile): string {
  const stream = streamOf(p);
  const parts: string[] = [];
  const missing: string[] = [];
  for (const x of EXAM_INPUTS) {
    if (!examsOf(stream).includes(x.exam)) continue;
    const sc = p.scores[x.exam];
    if (!sc) continue;
    if (!hasNumber(sc)) { missing.push(x.exam); continue; }
    const rows = data.cutoffs.filter((k) => x.routes.includes(k.r) && routeInStream(k.r, stream) && k.q === 'A' && (k.k === p.category || k.k === 'OPEN'));
    if (!rows.length) continue;
    if (x.kind === 'rank') parts.push(`${x.exam} seats closed by rank ${fmtNum(Math.max(...rows.map((k) => k.a)))} last year`);
    else parts.push(`${x.exam} seats needed at least ${fmtNum(Math.min(...rows.map((k) => k.a)))} last year`);
  }
  const first = parts.length ? `${parts.join('; ')}.` : 'No college in our data fits this score yet.';
  const more = missing.length ? ` Add your ${missing.join(' or ')} ${missing.length > 1 ? 'ranks' : 'rank'} to see more options.` : '';
  return first + more;
}
