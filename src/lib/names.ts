// Short names and the everyday names students search by: DTU, IIT Delhi or IITD, BITS Pilani, SRCC.
import type { College } from './types';

const STOP = new Set(['of', 'and', 'for', 'the', 'in', 'at', '&', 'to', 'a']);

/** Patterns for families of colleges: the long prefix and the short form used before the place. */
const FAMILIES: [RegExp, string][] = [
  [/^Indian Institute of Technology\s*\(Banaras Hindu University\).*/i, 'IIT BHU'],
  [/^Indian Institute of Technology\s*\(Indian School of Mines\).*/i, 'IIT (ISM) Dhanbad'],
  [/^Indian Institute of Technology,?\s+/i, 'IIT '],
  [/^National Institute of Technology,?\s+/i, 'NIT '],
  [/^Indian Institute of Information Technology,?\s+(Design (and|&) Manufacturing,?\s+)?/i, 'IIIT '],
  [/^International Institute of Information Technology,?\s+/i, 'IIIT '],
  [/^Indian Institute of Science Education (and|&) Research,?\s+/i, 'IISER '],
  [/^National Institute of Fashion Technology,?\s+/i, 'NIFT '],
  [/^National Institute of Design,?\s+/i, 'NID '],
  [/^Indian Institute of Management,?\s+/i, 'IIM '],
];

/** Hand-picked short names and nicknames, matched on the full name. */
const KNOWN: [RegExp, string, string[]][] = [
  [/^Delhi Technological University/i, 'DTU', ['DCE', 'Delhi College of Engineering']],
  [/^Netaji Subhas University of Technology/i, 'NSUT', ['NSIT']],
  [/^Indraprastha Institute of Information Technology/i, 'IIIT Delhi', ['IIITD']],
  [/^Indira Gandhi Delhi Technical University/i, 'IGDTUW', []],
  [/^Birla Institute of Technology (and|&) Science/i, 'BITS Pilani', ['BITS']],
  [/^Birla Institute of Technology,?\s*Mesra/i, 'BIT Mesra', []],
  [/^Vellore Institute of Technology/i, 'VIT Vellore', ['VIT']],
  [/^Manipal Institute of Technology/i, 'MIT Manipal', ['Manipal']],
  [/^Thapar Institute/i, 'Thapar (TIET)', ['TIET', 'Thapar']],
  [/^Punjab Engineering College/i, 'PEC Chandigarh', ['PEC']],
  [/^Veermata Jijabai Technological Institute/i, 'VJTI Mumbai', ['VJTI']],
  [/^COEP Technological University/i, 'COEP Pune', ['COEP', 'College of Engineering Pune']],
  [/^Guru Gobind Singh Indraprastha University/i, 'GGSIPU', ['IPU', 'IP University']],
  [/^Jamia Millia Islamia/i, 'Jamia Millia Islamia', ['JMI', 'Jamia']],
  [/^Aligarh Muslim University/i, 'AMU', []],
  [/^Indian Institute of Science,?\s*Bangalore/i, 'IISc Bangalore', ['IISc']],
  [/^Indian Institute of Engineering Science (and|&) Technology/i, 'IIEST Shibpur', ['IIEST', 'BESU']],
  [/^National Institute of Technology Karnataka/i, 'NIT Surathkal', ['NITK', 'Surathkal']],
  [/^Motilal Nehru National Institute of Technology/i, 'MNNIT Allahabad', ['MNNIT']],
  [/^Maulana Azad National Institute of Technology/i, 'MANIT Bhopal', ['MANIT']],
  [/^Visvesvaraya National Institute of Technology/i, 'VNIT Nagpur', ['VNIT']],
  [/^Sardar Vallabhbhai National Institute of Technology/i, 'SVNIT Surat', ['SVNIT']],
  [/^Malaviya National Institute of Technology/i, 'MNIT Jaipur', ['MNIT']],
  [/^Dr\.? B\.? ?R\.? Ambedkar National Institute of Technology/i, 'NIT Jalandhar', ['NITJ']],
  [/^Atal Bihari Vajpayee Indian Institute of Information Technology/i, 'IIITM Gwalior', ['ABV-IIITM', 'IIITM']],
  [/^Pandit Dwarka Prasad Mishra Indian Institute of Information Technology/i, 'IIITDM Jabalpur', ['IIITDM']],
  [/^Indian Institute of Information Technology,?\s*Design (and|&) Manufacturing,?\s*Kancheepuram/i, 'IIITDM Kancheepuram', ['IIITDM']],
  [/^Shri Ram College of Commerce/i, 'SRCC', ['Shri Ram']],
  [/^Lady Shri Ram College/i, 'LSR', ['Lady Shri Ram']],
  [/^St\.? Stephen'?s College/i, "St. Stephen's College", ['Stephens', 'Stephen']],
  [/^National Law School of India University/i, 'NLSIU Bangalore', ['NLS', 'NLSIU']],
  [/^NALSAR/i, 'NALSAR Hyderabad', ['NALSAR']],
  [/^The West Bengal National University of Juridical Sciences/i, 'NUJS Kolkata', ['NUJS', 'WBNUJS']],
  [/^National Law University,?\s*Delhi/i, 'NLU Delhi', ['NLUD']],
  [/^Gujarat National Law University/i, 'GNLU', []],
  [/^Rajiv Gandhi National University of Law/i, 'RGNUL Patiala', ['RGNUL']],
  [/^Dr\.? Ram Manohar Lohiya National Law University/i, 'RMLNLU Lucknow', ['RMLNLU']],
  [/^National University of Advanced Legal Studies/i, 'NUALS Kochi', ['NUALS']],
  [/^Shaheed Sukhdev College/i, 'SSCBS (DU)', ['SSCBS']],
  [/^Sri Guru Gobind Singh College of Commerce/i, 'SGGSCC (DU)', ['SGGSCC']],
  [/^National Institute of Food Technology/i, 'NIFTEM', ['NIFTEM']],
  [/^Bansilal Ramnath Agarwal Charitable Trust/i, 'VIT Pune', ['BRACT']],
  [/^Vallurupalli Nageswara Rao Vignana Jyothi/i, 'VNR VJIET', ['VNRVJIET']],
  [/^Koneru Lakshmaiah/i, 'KL University', ['KLU', 'KL']],
  [/^Vel Tech Rangarajan/i, 'Vel Tech', []],
  [/^SVKM.?s Narsee Monjee/i, 'NMIMS', ['Narsee Monjee']],
  [/^Gandhi Institute of Technology And Management/i, 'GITAM', ['GITAM']],
  [/^Shanmugha Arts Science Technology/i, 'SASTRA', ['SASTRA']],
  [/^Sri Sivasubramaniya Nadar/i, 'SSN College of Engineering', ['SSN']],
  [/^Rajiv Gandhi Institute of Petroleum Technology/i, 'RGIPT', ['RGIPT']],
  [/^Indian Institute of Space Science/i, 'IIST', ['IIST']],
];

/** Initials students use for the best-known institutes; generic initials would clash (IIT Bombay, Bhilai, Bhubaneswar). */
const FAMOUS: Record<string, string[]> = {
  'IIT Bombay': ['IITB'], 'IIT Delhi': ['IITD'], 'IIT Madras': ['IITM', 'IIT Chennai'], 'IIT Kanpur': ['IITK'],
  'IIT Kharagpur': ['IITKGP', 'KGP'], 'IIT Roorkee': ['IITR'], 'IIT Guwahati': ['IITG'], 'IIT Hyderabad': ['IITH'],
  'IIT BHU': ['IIT Varanasi', 'BHU'], 'IIT (ISM) Dhanbad': ['ISM', 'IIT Dhanbad', 'IITISM'],
  'NIT Tiruchirappalli': ['NITT', 'NIT Trichy', 'Trichy'], 'NIT Warangal': ['NITW'], 'NIT Rourkela': ['NITR'], 'NIT Calicut': ['NITC'],
  'IIIT Hyderabad': ['IIITH'], 'IIIT Bangalore': ['IIITB'], 'IIIT Allahabad': ['IIITA'], 'IISc Bangalore': ['IISc Bengaluru'],
};

const cache = new Map<number, { short: string; aliases: string[] }>();

/** Initials of the main words: Delhi Technological University gives DTU. */
export function acronym(name: string): string {
  const main = name.replace(/\(.*?\)/g, ' ').split(/,| - /)[0];
  return main.split(/[\s\-]+/).filter((w) => w && !STOP.has(w.toLowerCase()) && /^[A-Za-z]/.test(w)).map((w) => w[0].toUpperCase()).join('');
}

function build(c: College): { short: string; aliases: string[] } {
  const aliases = new Set<string>();
  let short = '';
  let known = false;
  for (const [re, s, more] of KNOWN) {
    if (re.test(c.name)) { short = s; known = true; more.forEach((m) => aliases.add(m)); break; }
  }
  if (!short) {
    for (const [re, prefix] of FAMILIES) {
      if (!re.test(c.name)) continue;
      const rest = prefix.endsWith(' ') ? c.name.replace(re, '').replace(/\s*\(.*?\)\s*/g, ' ').split(',')[0].trim() : '';
      short = (prefix + rest).trim();
      break;
    }
  }
  // A college's own abbreviation in brackets: "(VJTI, Mumbai)", "(NSUT)", "(HITS)".
  const inBrackets = c.name.match(/\(([A-Z][A-Za-z&-]{1,9})\b[^)]*\)/);
  if (inBrackets && /[A-Z]{2,}/.test(inBrackets[1])) aliases.add(inBrackets[1]);
  if (!short) {
    // Delhi University colleges: drop ", University of Delhi" and say DU.
    const du = c.name.match(/^(.*?),?\s*\(?University of Delhi\)?$/i);
    if (du) short = `${du[1].trim()} (DU)`;
    else if (/National (Law )?University|University of Law|Law University/i.test(c.name) && c.name.length > 30 && acronym(c.name).length >= 3) short = `${acronym(c.name)} ${c.city}`;
    else if (c.name.length > 42 && inBrackets && /^[A-Z]{2,}/.test(inBrackets[1])) short = `${inBrackets[1]} ${c.city}`.trim();
    else short = c.name.replace(/\s*\(Deemed[^)]*\)/i, '');
  }
  const family = short.match(/^(IIT|NIT|IIIT|IISER|NIFT|NID|IIM)\b/);
  if (family) aliases.add(family[1]);
  else if (!known) {
    const ac = acronym(c.name);
    if (ac.length >= 3) aliases.add(ac);
  }
  (FAMOUS[short] ?? []).forEach((a) => aliases.add(a));
  aliases.add(short);
  return { short, aliases: [...aliases] };
}

function info(c: College) {
  let x = cache.get(c.id);
  if (!x || cache.size > 5000) { x = build(c); cache.set(c.id, x); }
  return x;
}

/** The name to show where space is short: IIT Delhi, DTU, NIT Trichy. */
export const shortName = (c: College): string => info(c).short;
/** Other names students use for a college, for search. */
export const aliasesOf = (c: College): string[] => info(c).aliases;

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Whether a search matches a college by its name, short name, nickname, city or state. */
export function matchesCollege(c: College, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const text = `${c.name} ${c.city} ${c.state} ${aliasesOf(c).join(' ')}`.toLowerCase();
  // Each word has to start a word of the name, so IITB doesn't find IIITB.
  const starts = (w: string) => text.startsWith(w) || text.includes(` ${w}`) || text.includes(`(${w}`) || text.includes(`-${w}`);
  if (needle.split(/\s+/).every(starts)) return true;
  const sq = squash(needle);
  // Typing the start of an abbreviation (NSU for NSUT) finds it too.
  return sq.length >= 2 && aliasesOf(c).some((a) => !/\s/.test(a) && squash(a).startsWith(sq));
}
