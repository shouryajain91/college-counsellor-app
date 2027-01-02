// Short names and the everyday names students search by: DTU, IIT Delhi or IITD, BITS Pilani, SRCC.
import { data } from './data';
import { namesOf } from './sections';
import type { College } from './types';

const STOP = new Set(['of', 'and', 'for', 'the', 'in', 'at', '&', 'to', 'a']);

/** Patterns for families of colleges: the long prefix and the short form used before the place. */
const FAMILIES: [RegExp, string][] = [
  [/^Indian Institute of Technology\s*\(Banaras Hindu University\).*/i, 'IIT BHU'],
  [/^Indian Institute of Technology\s*\(Indian School of Mines\).*/i, 'IIT (ISM) Dhanbad'],
  [/^Indian Institute of Technology,?\s+(?!and\b|&)/i, 'IIT '],
  [/^National Institute of Technology,?\s+(?!and\b|&)/i, 'NIT '],
  [/^Indian Institute of Information Technology,?\s+(Design (and|&) Manufacturing,?\s+)?/i, 'IIIT '],
  [/^International Institute of Information Technology,?\s+/i, 'IIIT '],
  [/^Indian Institute of Science Education (and|&) Research,?\s+/i, 'IISER '],
  [/^National Institute of Fashion Technology,?\s+/i, 'NIFT '],
  [/^National Institute of Design,?\s+/i, 'NID '],
  [/^Indian Institute of Management,?\s+(?!and\b|&)/i, 'IIM '],
  [/^(AIIMS|All India Institute of Medical Sciences),?\s+/i, 'AIIMS '],
];

/** Hand-picked short names and nicknames, matched on the full name. */
const KNOWN: [RegExp, string, string[]][] = [
  [/^Delhi Technological University/i, 'DTU', ['DCE', 'Delhi College of Engineering']],
  [/^Netaji Subhas University of Technology/i, 'NSUT', ['NSIT']],
  [/^Indraprastha Institute of Information Technology/i, 'IIIT Delhi', ['IIITD']],
  [/^Indira Gandhi Delhi Technical University/i, 'IGDTUW', []],
  [/^The LNM Institute of Information Technology/i, 'LNMIIT Jaipur', ['LNMIIT', 'LNM']],
  [/^Dhirubhai Ambani Institute of Information/i, 'DAIICT Gandhinagar', ['DAIICT', 'DA-IICT', 'DAU', 'Dhirubhai Ambani University']],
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
  // CAPFIMS is its own institute with its own seats and cutoffs; AIIMS New Delhi mentors it. Never show it as AIIMS New Delhi.
  [/^Central Armed Police Forces Institute of Medical Sciences/i, 'AIIMS CAPFIMS, New Delhi', ['CAPFIMS', 'AIIMS CAPFIMS']],
  // Hope Foundation's I²IT Pune is not one of the IIITs.
  [/^International Institute of Information Technology\s*\(I.IT\)/i, 'I²IT Pune', ['I2IT', 'ISquareIT']],
];

/** Any of them, in one look: nearly every name matches none, and the app goes through thousands as it opens. */
const ANY_KNOWN = new RegExp(KNOWN.map(([re]) => `(?:${re.source})`).join('|'), 'i');

/**
 * Colleges with more than one campus, by the short name above: other campuses get their own short name, and a
 * college whose name and city match no campus is not this college (Shri Ram College of Commerce, Jabalpur is not SRCC).
 */
const CAMPUSES: Record<string, { home: RegExp; others?: [RegExp, string][] }> = {
  'VIT Vellore': { home: /vellore/i, others: [[/chennai|kelambakkam/i, 'VIT Chennai']] },
  'MIT Manipal': { home: /manipal/i, others: [[/bengaluru|bangalore/i, 'MIT Bengaluru']] },
  'BITS Pilani': { home: /pilani/i, others: [[/\bgoa\b/i, 'BITS Goa'], [/hyderabad/i, 'BITS Hyderabad'], [/dubai/i, 'BITS Dubai']] },
  'BIT Mesra': { home: /mesra|ranchi/i, others: [[/jaipur/i, 'BIT Mesra Jaipur'], [/noida/i, 'BIT Mesra Noida'], [/kolkata/i, 'BIT Mesra Kolkata'], [/patna/i, 'BIT Mesra Patna'], [/deoghar/i, 'BIT Mesra Deoghar'], [/lalpur/i, 'BIT Mesra Lalpur']] },
  AMU: { home: /aligarh/i, others: [[/murshidabad/i, 'AMU Murshidabad Centre'], [/malappuram/i, 'AMU Malappuram Centre'], [/kishanganj/i, 'AMU Kishanganj Centre']] },
  GITAM: { home: /visakhapatnam|vizag/i, others: [[/bengaluru|bangalore/i, 'GITAM Bengaluru'], [/hyderabad/i, 'GITAM Hyderabad'], [/bhubaneswar/i, 'GITAM Bhubaneswar']] },
  GNLU: { home: /gandhinagar/i, others: [[/silvassa/i, 'GNLU Silvassa']] },
  NIFTEM: { home: /sonipat|sonepat|kundli/i, others: [[/thanjavur/i, 'NIFTEM Thanjavur']] },
  'Thapar (TIET)': { home: /patiala/i },
  SRCC: { home: /delhi/i }, LSR: { home: /delhi/i }, "St. Stephen's College": { home: /delhi/i },
  'SSCBS (DU)': { home: /delhi/i }, 'SGGSCC (DU)': { home: /delhi/i }, 'Jamia Millia Islamia': { home: /delhi/i },
  DTU: { home: /delhi/i }, NSUT: { home: /delhi/i }, IGDTUW: { home: /delhi/i }, 'IIIT Delhi': { home: /delhi/i }, GGSIPU: { home: /delhi/i },
  'PEC Chandigarh': { home: /chandigarh/i }, 'VJTI Mumbai': { home: /mumbai/i }, 'COEP Pune': { home: /pune/i },
  'IISc Bangalore': { home: /bangalore|bengaluru/i },
};

/** Words in brackets that are a status, a seat type or part of an address, never a college's own abbreviation. */
const NOT_ABBR = new Set(['AUTONOMOUS', 'SFI', 'GIA', 'PO', 'UP', 'MP', 'NEAR', 'SOUTH', 'NORTH', 'EAST', 'WEST', 'CAMPUS', 'COLLEGE',
  'DEPARTMENT', 'ESTD', 'DOS', 'NH', 'BH', 'BK', 'IPM', 'BMS', 'UG', 'BBA', 'PPP', 'NRI', 'DU', 'AICTE', 'UGC', 'GOVT', 'PVT']);

/**
 * Whether an abbreviation in brackets is the college's own: its letters come from the starts of the name's words, in
 * order. "VJTI" is Veermata Jijabai Technological Institute's; "AIIMS" inside CAPFIMS's name is another institute's.
 */
export function ownAbbreviation(abbr: string, name: string): boolean {
  const a = abbr.toUpperCase().replace(/[^A-Z]/g, '');
  if (a.length < 2 || NOT_ABBR.has(a)) return false;
  const words = name.replace(/\(.*?\)/g, ' ').toUpperCase().split(/[^A-Z]+/).filter(Boolean);
  const go = (i: number, from: number): boolean => {
    if (i === a.length) return true;
    for (let k = from; k < words.length; k++) {
      const w = words[k];
      for (let n = 1; n <= w.length && i + n <= a.length && w[n - 1] === a[i + n - 1]; n++) if (go(i + n, k + 1)) return true;
    }
    return false;
  };
  return go(0, 0);
}

/** What students call a college when its name doesn't give it away, by college id (Shourya, 2 Jan 2027: "why are colleges
 *  like LNMIIT not showing": a search for the short name found nothing). For search only. */
const CALLED: Record<number, string[]> = {
  145: ['BVCOE', 'BVCOE Delhi'], 149: ['ADGITM', 'ADGIPS'], 157: ['HMRITM'], 226: ['GLBITM'], 370: ['JSSATE', 'JSSATE Noida'], 937: ['JSSATE', 'JSSATE Bangalore'],
  608: ['DJ Sanghvi', 'DJSCE'], 609: ['FAMT'], 621: ['SPIT', 'SPIT Mumbai'], 655: ['GCOEN'], 777: ['PCCOE'], 801: ['PICT', 'PICT Pune'], 2279: ['RCOEM'], 2397: ['MIT WPU', 'MITWPU'],
  899: ['BMSCE'], 901: ['RVCE'], 905: ['PESU'], 982: ['RNSIT'], 2382: ['NMAMIT'], 66: ['IIITDMJ'], 2289: ['IIIT Naya Raipur', 'IIITNR'],
  1186: ['CEG', 'CEG Guindy', 'College of Engineering Guindy'], 1189: ['MIT Chennai', 'Madras Institute of Technology'], 2238: ['LDCE', 'LD College'], 2241: ['MSU Baroda'],
  2291: ['SOA', 'ITER'], 2341: ['PDPU', 'PDEU'], 5066: ['SNIOE', 'SNU'], 6474: ['JKLU'],
};

/** Names the counselling lists printed wrongly (letters jumbled, typos, misspelt places), by college id. Display only:
 * the raw name stays the key the server knows the college by. */
const NAME_FIX: Record<number, string> = {
  1700: 'MARRI LAXMAN REDDY INST OF TECHNOLOGY AND MANAGEMENT (AUTONOMOUS)',
  1737: 'STANLEY COLLEGE OF ENGG AND TECHNOLOGY FOR WOMEN (AUTONOMOUS)',
  1004: 'Cambridge Institute of Technology, K.R.Puram, Bangalore (AUTONOMOUS)',
  8011: 'AIIMS, Bibinagar, Hyderabad',
  8012: 'AIIMS, Deoghar',
  8020: 'AIIMS, Raebareli',
};

/** A college's full name to show: fixes from NAME_FIX, and apostrophes and ² that came through as "?". */
export function fullName(c: Pick<College, 'id' | 'name'>): string {
  return NAME_FIX[c.id] ?? c.name.replace(/(\w)\?s\b/g, '$1\u2019s').replace(/\bI\?IT\b/g, 'I\u00B2IT');
}

/** The full name without what isn't part of it: "(AUTONOMOUS)", the founding year, counselling codes and a postal address. */
export function cleanName(name: string): string {
  let s = name.replace(/^\(\s*autonomous\s*\)\s*/i, '');
  // A listing that repeats itself: "JIMS Rohini (JIMS Rohini) - JaganNath Institute of Management Sciences, Rohini".
  const halves = s.split(' - ');
  if (halves.length === 2 && squash(halves[1]).startsWith(squash(halves[0].replace(/\(.*?\)/g, '')).slice(0, 12))) s = halves[0];
  s = s.replace(/\s*\(autonomous\)\s+\S.*$/i, '') // Karnataka lists: the address follows "(AUTONOMOUS)"
    .replace(/\s*\(autonomous\)/gi, '')
    .replace(/\s*\((?:19|20)\d\d\)/g, '')
    .replace(/\s*\(CC-[^)]*\)+/g, '')
    // Karnataka lists: "Name, Place" then the street address in capitals.
    .replace(/^(.*?,\s*[A-Z][a-z]+(?:[\s-][A-Z][a-z]+)*)\s+[A-Z0-9#][A-Z0-9#.,:;()&\/'\s-]{7,}$/, '$1');
  if (/\b\d{3}\s?\d{3}\b|\bPIN\b/i.test(s)) {
    const head = s.split(',')[0].trim();
    if (head.length >= 12 && (head.match(/\(/g) ?? []).length === (head.match(/\)/g) ?? []).length) s = head;
  }
  return s
    .replace(/[\s,.\-]+$/, '')
    .replace(/[\s,-]*\b\d{3}\s?\d{3}$/, '') // a PIN code at the end
    .replace(/\s+(?:\(\d{2,4}\)|\d{3}|#\d+)$/, '') // a counselling code at the end: "Ahmedabad 028", "(751)"
    .replace(/[\s,.\-]+$/, '')
    .trim();
}

/** Initials students use for the best-known institutes; generic initials would clash (IIT Bombay, Bhilai, Bhubaneswar). */
const FAMOUS: Record<string, string[]> = {
  'IIT Bombay': ['IITB'], 'IIT Delhi': ['IITD'], 'IIT Madras': ['IITM', 'IIT Chennai'], 'IIT Kanpur': ['IITK'],
  'IIT Kharagpur': ['IITKGP', 'KGP'], 'IIT Roorkee': ['IITR'], 'IIT Guwahati': ['IITG'], 'IIT Hyderabad': ['IITH'],
  'IIT BHU': ['IIT Varanasi', 'BHU'], 'IIT (ISM) Dhanbad': ['ISM', 'IIT Dhanbad', 'IITISM'],
  'NIT Tiruchirappalli': ['NITT', 'NIT Trichy', 'Trichy'], 'NIT Warangal': ['NITW'], 'NIT Rourkela': ['NITR'], 'NIT Calicut': ['NITC'],
  'IIIT Hyderabad': ['IIITH'], 'IIIT Bangalore': ['IIITB'], 'IIIT Allahabad': ['IIITA'], 'IISc Bangalore': ['IISc Bengaluru'],
  'AIIMS New Delhi': ['AIIMS Delhi'],
};

const cache = new Map<string, { short: string; aliases: string[] }>();

/** Initials of the main words: Delhi Technological University gives DTU. */
export function acronym(name: string): string {
  const main = name.replace(/\(.*?\)/g, ' ').split(/,| - /)[0];
  return main.split(/[\s\-]+/).filter((w) => w && !STOP.has(w.toLowerCase()) && /^[A-Za-z]/.test(w)).map((w) => w[0].toUpperCase()).join('');
}

/** The short name from the name alone, before telling apart colleges that end up with the same one. */
function build(c: College): { short: string; aliases: string[]; fixed: boolean } {
  const aliases = new Set<string>();
  const name = cleanName(fullName(c));
  let short = '';
  let known = false;
  for (const [re, s, more] of ANY_KNOWN.test(name) ? KNOWN : []) {
    if (!re.test(name)) continue;
    const campus = CAMPUSES[s];
    const where = `${name} ${c.city}`;
    const other = campus?.others?.find(([at]) => at.test(where));
    if (campus && !other && !campus.home.test(where)) break; // same words, another college
    short = other ? other[1] : s;
    known = true;
    more.forEach((m) => aliases.add(m));
    break;
  }
  if (!short) {
    for (const [re, prefix] of FAMILIES) {
      if (!re.test(name)) continue;
      if (!prefix.endsWith(' ')) { short = prefix; break; }
      // The place after the family name; when the name has none (IIIT (IIIT), Sri City), the next part or the city.
      const parts = name.replace(re, '').replace(/\s*\(.*?\)\s*/g, ' ').split(',').map((x) => x.trim()).filter(Boolean);
      short = (prefix + (parts[0] ?? c.city ?? '')).trim();
      break;
    }
  }
  // A college's own abbreviation in brackets: "(VJTI, Mumbai)", "(NSUT)", "(HITS)". Not "(AUTONOMOUS)", "(UP)" or
  // another institute's name inside this one's ("(AIIMS CAPFIMS)").
  const br = name.match(/\(([A-Z][A-Za-z&-]{1,9})\b[^)]*\)/);
  const abbr = br && /[A-Z]{2,}/.test(br[1]) && ownAbbreviation(br[1], name) ? br[1] : null;
  if (abbr) aliases.add(abbr);
  const fixed = !!short;
  if (!short) {
    // Delhi University colleges: drop ", University of Delhi" and say DU.
    const du = name.match(/^(.*?),?\s*\(?University of Delhi\)?$/i);
    if (du && du[1].trim()) short = `${du[1].trim()} (DU)`;
    else if (/National (Law )?University|University of Law|Law University/i.test(name) && name.length > 30 && acronym(name).length >= 3) short = `${acronym(name)} ${c.city}`;
    else if (name.length > 42 && abbr) short = `${abbr} ${c.city}`.trim();
    else short = name.replace(/\s*\(Deemed[^)]*\)/i, '');
  }
  const family = short.match(/^(IIT|NIT|IIIT|IISER|NIFT|NID|IIM|AIIMS)\b/);
  if (family) aliases.add(family[1]);
  else if (!known) {
    const ac = acronym(name);
    if (ac.length >= 3) aliases.add(ac);
  }
  (FAMOUS[short] ?? []).forEach((a) => aliases.add(a));
  (CALLED[c.id] ?? []).forEach((a) => aliases.add(a));
  aliases.add(short);
  return { short, aliases: [...aliases], fixed };
}

const titleCase = (s: string) => (/[a-z]/.test(s) ? s : s.toLowerCase().replace(/\b[a-z]/g, (m) => m.toUpperCase()));

/** Short names that two colleges in different places share ("Amity University" in Noida and in Kolkata), rebuilt when the list changes. */
let shared: { size: number; places: Map<string, Set<string>> } | null = null;
function placesOf(short: string): Set<string> | undefined {
  if (!shared || shared.size !== data.colleges.length) {
    const places = new Map<string, Set<string>>();
    for (const x of data.colleges) {
      const b = base(x);
      if (b.fixed) continue;
      const k = squash(b.short);
      (places.get(k) ?? places.set(k, new Set()).get(k)!).add(squash(x.city ?? ''));
    }
    shared = { size: data.colleges.length, places };
  }
  return shared.places.get(squash(short));
}

const bases = new Map<number, { name: string; city: string; b: ReturnType<typeof build> }>();
function base(c: College) {
  const x = bases.get(c.id);
  if (x && x.name === c.name && x.city === c.city) return x.b;
  const b = build(c);
  if (bases.size > 20000) bases.clear();
  bases.set(c.id, { name: c.name, city: c.city, b });
  return b;
}

/** The college's town: its city, or when the city is missing or junk ("KARNATAKA -PIN"), the word after the name in its full name. */
function placeOf(c: College): string {
  const city = (c.city ?? '').trim();
  if (city && city.length > 3 && city.length <= 25 && !/\d|\bpin\b|district|taluk/i.test(city) && squash(city) !== squash(c.state ?? '')) return titleCase(city);
  const after = fullName(c).split(',')[1]?.trim().match(/^[A-Za-z]{3,}/)?.[0];
  return after ? titleCase(after.toUpperCase() === after ? after : after) : '';
}

function make(c: College): { short: string; aliases: string[] } {
  const b = base(c);
  let short = b.short;
  // The same name in two places: say which place, so two colleges never read the same.
  if (!b.fixed && (placesOf(short)?.size ?? 0) > 1) {
    const place = placeOf(c);
    if (place && !squash(short).includes(squash(place))) short = `${short}, ${place}`;
  }
  return { short, aliases: short === b.short ? b.aliases : [...b.aliases, short] };
}

function info(c: College) {
  const k = `${c.id}|${c.name}|${c.city}|${data.colleges.length}`;
  let x = cache.get(k);
  if (!x) { if (cache.size > 20000) cache.clear(); x = make(c); cache.set(k, x); }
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
  const text = `${[c.name, ...namesOf(c.id)].join(' ')} ${c.city} ${c.state} ${aliasesOf(c).join(' ')}`.toLowerCase();
  // Each word has to start a word of the name, so IITB doesn't find IIITB.
  const starts = (w: string) => text.startsWith(w) || text.includes(` ${w}`) || text.includes(`(${w}`) || text.includes(`-${w}`);
  if (needle.split(/\s+/).every(starts)) return true;
  const sq = squash(needle);
  // Typing the start of an abbreviation (NSU for NSUT) finds it too.
  return sq.length >= 2 && aliasesOf(c).some((a) => !/\s/.test(a) && squash(a).startsWith(sq));
}

/** One letter missing, extra, wrong or swapped with the next. */
function slip(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
/** A search with a small spelling slip ("LNIIT japiur"). Each word of it is a word of the name, short name or town, give or take a letter. */
function nearly(c: College, words: string[]): boolean {
  const has = new Set([...`${c.name} ${c.city}`.split(/[^A-Za-z0-9]+/), ...aliasesOf(c)].map(squash).filter((w) => w.length > 2));
  return words.every((w) => [...has].some((h) => (w.length > 3 ? slip(w, h) : w === h)));
}
/** The colleges a search finds. When nothing is spelled that way, the ones that nearly are. */
export function findColleges(list: College[], query: string): { found: College[]; /** Nothing matched as typed. */ near: boolean } {
  const found = list.filter((c) => matchesCollege(c, query)), words = query.trim().toLowerCase().split(/\s+/).map(squash).filter(Boolean);
  if (found.length || !words.some((w) => w.length > 3)) return { found, near: false };
  const close = list.filter((c) => nearly(c, words));
  return { found: close, near: close.length > 0 };
}
