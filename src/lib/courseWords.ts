// The courses a scholarship works for, on a line of their own (Shourya, 29 Dec 2026: "which courses the scholarship works for is
// a separate line than the amount").
import type { Cond, Scholarship, Tier } from './types';

const FIELDS = new Set(['course', 'course_type', 'course_detail', 'local_course', 'branch', 'branch_rule']);
export const isCourse = (c: Cond) => FIELDS.has(c[0]);
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** "BE/BTech, engineering; MBBS, BDS; LLB, law" -> "Engineering, MBBS, BDS, law". */
export function plainCourses(x: string): string {
  const y = x.replace(/\bB\.? ?Tech\b/g, 'BTech').replace(/\bBE\/BTech(\/BArch)?, (?:other )?engineering\b/g, (_, a) => (a ? 'engineering, BArch' : 'engineering')).replace(/\bBE\/BTech\b(?! (?:in|agri))/g, 'engineering')
    .replace(/\b(?:five-year )?LLB, law\b/g, 'law').replace(/^undergraduate programmes$/i, 'any degree').replace(/ branches? only\b/g, '').replace(/ (?:courses?|degree)? ?only$/g, '').replace(/; /g, ', ').trim();
  return cap(y.split(', ').filter((w, i, all) => all.indexOf(w) === i).join(', '));
}
/** The first few of a long list, for one line. */
export function fewCourses(x: string, most = 34): string {
  if (x.length <= most) return x;
  const parts = x.split(/, |; /);
  let y = parts[0];
  for (const w of parts.slice(1)) { if (y.length + w.length > most) break; y += `, ${w}`; }
  return `${y} and more`;
}
/** What a level's own rules say of the course. */
export const levelCourses = (t: Tier): string => [...new Set(t.conds.filter((c) => isCourse(c) && !/^(local_course|branch_rule)$/.test(c[0]) && c[4]).map((c) => plainCourses(c[4]!)))].join('; ');

/** The courses of the whole scholarship, and those of this amount where other amounts are for other courses. */
export function coursesOf(s: Scholarship, mine: Tier): { main: string; amount: string | null } {
  const own = levelCourses(mine);
  if (!s.about?.courses) return { main: own || 'No course limit is given', amount: null };
  return { main: s.about.courses, amount: own && s.tiers.some((t) => levelCourses(t) !== own) ? own : null };
}

const words = (x: string) => (x.toLowerCase().match(/[a-z]{2,}/g) ?? []).map((w) => w.replace(/s$/, ''));
const LOOSE = new Set(words('and or of the in an a any all other another degree degrees course courses branch branches group core ordinary general professional technical similar approved with by engineering btech be law llb mbbs medical medicine design architecture arts science commerce ba bsc bcom bba dental pharmacy ayush nursing'));
/** A level's name without the courses its rules already name: "PCM 85% or more: CSE, AI&DS" -> "PCM 85% or more". */
export function withoutCourses(name: string, t: Tier): string {
  const own = t.conds.filter((c) => isCourse(c) && c[4]).map((c) => c[4]!).join(' ');
  if (!own) return name;
  const have = new Set([...LOOSE, ...words(own)]);
  const parts = name.split(/([:,] )(?![^(]*\))/), keep: string[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const x = parts[i], bare = x.replace(/\((?:group \d|[^)]*seats?)\)/i, '').replace(/^group \d$/i, '');
    if (words(x).length && !/\d/.test(bare) && words(bare).every((w) => have.has(w))) continue;
    keep.push(keep.length ? parts[i - 1] : '', x);
  }
  return cap(keep.join(''));
}
