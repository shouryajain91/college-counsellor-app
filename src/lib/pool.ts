import { nirfSortKey } from './nirf';
import alsoRaw from '../data/college-also.json';
import listedRaw from '../data/college-streams.json';
import { cutoffsByCollege, data, EXAM_INPUTS } from './data';
import { fmtNum } from './format';
import { hasNumber } from './scores';
import { examsOf, routeInStream, streamOf, type Stream } from './streams';
import type { College, Cutoff, Profile } from './types';
import { hasSection } from './sections';

export const NOUN: Record<string, string> = { Engineering: 'engineering', Medical: 'medical', Design: 'design', Law: 'law', Sciences: 'science', Commerce: 'commerce' };

/** Every college in college-finder, by id: the stream it belongs to (built from data/raw/college-streams.json). */
const listed = listedRaw as Record<string, string>;

/** Other streams a college teaches too: set when its pages in two streams were joined into one (src/data/college-also.json). */
const also = alsoRaw as Record<string, string[]>;
const isListed = (id: number, stream: string) => listed[id] === stream || hasSection(id, stream) || (also[id] ?? []).includes(stream);

/** The stream college-finder puts a college in, if any. */
export const listedStream = (id: number): string | undefined => listed[id];
/** The section a student sees a college in: their own when it teaches it, else the one it is listed in. */
export const sectionFor = (id: number, stream: string): string | undefined => (hasSection(id, stream) ? stream : listed[id]);

/** A college's cutoffs for the student: on one page for several sections, only their own section's count, so a B.Com student
 *  is told there is no cutoff rather than shown that B.Tech has one. */
export function cutsFor(id: number, stream: Stream): Cutoff[] {
  const all = cutoffsByCollege.get(id) ?? [];
  return hasSection(id, stream) ? all.filter((k) => routeInStream(k.r, stream)) : all;
}

/** True when the college has a cutoff (published or estimated) on one of this stream's routes. */
export const hasStreamCutoff = (c: College, stream: string) => (cutoffsByCollege.get(c.id) ?? []).some((k) => routeInStream(k.r, stream as never));

/** True when the college is in this stream but no cutoff is known for it yet, so lists can say so. */
export const noCutoffYet = (c: College, stream: string) => isListed(c.id, stream) && !hasStreamCutoff(c, stream);

/** Colleges in this stream: those with at least one cutoff on its routes, and every college college-finder puts in it. */
export function streamPool(stream: string): College[] {
  return data.colleges.filter((c) => hasStreamCutoff(c, stream) || isListed(c.id, stream));
}

/** The stream's colleges, best NIRF first. */
export const streamTop = (stream: string) => streamPool(stream).sort((a, b) => nirfSortKey(a.id, stream as Stream) - nirfSortKey(b.id, stream as Stream));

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
