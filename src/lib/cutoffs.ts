// What a cutoff row means in courses: which exact course its headline number is about, which course is
// the easiest way in, and every course behind it. Falls back to the row's own numbers (no names) when the
// app has no course-level data for that route.
import { coursesByRow, dataVersion, routeByName, rowKey } from './data';
import { branchHeadline, courseLabel, easiestCourse } from './courses';
import { routeStream, streamInfo, type Stream } from './streams';
import type { Course, Cutoff, Profile, Unit } from './types';

export interface RowView {
  unit: Unit;
  /** Every course behind the row, as published. Empty when only the summary numbers are known. */
  courses: Course[];
  /** The stream's headline course (Computer Science and Engineering for engineering). */
  s: number | null;
  sn: string | null;
  /** The easiest course to get. */
  a: number;
  an: string | null;
}

const memo = new WeakMap<Cutoff, { v: number; view: RowView }>();

export function rowView(row: Cutoff): RowView {
  const hit = memo.get(row);
  if (hit && hit.v === dataVersion) return hit.view;
  const unit = routeByName.get(row.r)?.unit ?? 'rank';
  const courses = coursesByRow.get(rowKey(row)) ?? [];
  let view: RowView = { unit, courses, s: row.s, sn: row.sn ?? null, a: row.a, an: row.an ?? null };
  if (courses.length) {
    const stream = routeStream(row.r);
    const head = branchHeadline(courses, unit, stream, streamInfo(stream).headline.key);
    const easy = easiestCourse(courses, unit);
    view = { unit, courses, s: head?.v ?? null, sn: head ? courseLabel(head.n) : null, a: easy?.v ?? row.a, an: easy ? courseLabel(easy.n) : null };
  }
  memo.set(row, { v: dataVersion, view });
  return view;
}

/** The branch the student cares about at this row: their first picked branch the college has, with its exact course. */
export function preferredCourse(row: Cutoff, profile: Profile): { key: string; course: Course } | null {
  const { courses, unit } = rowView(row);
  if (!courses.length) return null;
  const stream: Stream = routeStream(row.r);
  for (const key of profile.branches.filter((b) => b !== 'Any')) {
    const course = branchHeadline(courses, unit, stream, key);
    if (course) return { key, course };
  }
  return null;
}
