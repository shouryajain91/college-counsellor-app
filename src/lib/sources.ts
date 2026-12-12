// Where each exam date comes from, so every alert and date in the app can link to its source.
import type { CalEvent, Exam } from './types';

export const isUrl = (u: unknown): u is string => typeof u === 'string' && /^https?:\/\/\S+$/.test(u.trim());

export function hostOf(u: string): string {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; }
}

/** Official pages for exams whose dates have no single source page (same list the server's watcher reads). */
export const OFFICIAL: Record<string, string> = {
  'JEE Main': 'https://jeemain.nta.nic.in/',
  'JEE Advanced': 'https://jeeadv.ac.in/',
  'MHT CET': 'https://cetcell.mahacet.org/',
  'MAH B.Design CET': 'https://cetcell.mahacet.org/',
  'MH CET Law': 'https://cetcell.mahacet.org/',
  'MAH BBA CET': 'https://cetcell.mahacet.org/',
  KCET: 'https://cetonline.karnataka.gov.in/kea/',
  COMEDK: 'https://www.comedk.org/',
  'TG EAPCET': 'https://eapcet.tgche.ac.in/',
  'AP EAPCET': 'https://cets.apsche.ap.gov.in/EAPCET/',
  KEAM: 'https://cee.kerala.gov.in/',
  KLEE: 'https://cee.kerala.gov.in/',
  WBJEE: 'https://wbjeeb.nic.in/',
  BITSAT: 'https://www.bitsadmission.com/',
  VITEEE: 'https://viteee.vit.ac.in/',
  MET: 'https://manipal.edu/mu/admission.html',
  AEEE: 'https://www.amrita.edu/btech/',
  SRMJEEE: 'https://www.srmist.edu.in/admission-india/',
  GUJCET: 'https://gujcet.gseb.org/',
  NIFT: 'https://exams.nta.ac.in/NIFT/',
  'NID DAT': 'https://admissions.nid.edu/',
  UCEED: 'https://www.uceed.iitb.ac.in/',
  CLAT: 'https://consortiumofnlus.ac.in/',
  'CUET UG': 'https://cuet.nta.nic.in/',
  'IISER IAT': 'https://www.iiseradmission.in/',
  NEST: 'https://www.nestexam.in/',
};

/** The page an exam's own dates come from: its recorded source, else its official page. */
export function examSource(e: Pick<Exam, 'name' | 'source'> | undefined, name?: string): string | undefined {
  if (e && isUrl(e.source)) return e.source.trim();
  const n = e?.name ?? name;
  return n ? OFFICIAL[n] : undefined;
}

/** The page a calendar event comes from: its own source, else that of its first exam that has one. */
export function eventSource(ev: Pick<CalEvent, 'source' | 'exams'>, examByName: Map<string, Exam>): string | undefined {
  if (isUrl(ev.source)) return ev.source.trim();
  for (const n of ev.exams) { const u = examSource(examByName.get(n), n); if (u) return u; }
  return undefined;
}

/** Opens a page in the phone's browser (the app's web view hands outside links to it). */
export function openExternal(url: string) {
  if (!isUrl(url) || typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
