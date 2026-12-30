// What a student's own words in the counsellor chat (app, or WhatsApp and the website once their number is confirmed) say
// about the colleges they want: places, kinds of college, money, placements, branches, and colleges by name.
// Plain word matching on the phone, no AI. "Not Bangalore" counts against a place, and "I'm from Bihar" says where the
// student lives, not where they want to study, so it counts for nothing.
import { data, dataVersion, stateName } from './data';
import { ENGINEERING_GROUPS, inBranch } from './courses';
import { aliasesOf, shortName } from './names';
import { noteSearch } from './signals';
import { streamInfo, type Stream } from './streams';

export interface Said { want: string[]; not: string[]; colleges: number[] }

/** Cities and old names students write, and the state they are in. */
const CITY: Record<string, string> = {
  bangalore: 'Karnataka', bengaluru: 'Karnataka', blr: 'Karnataka', mysore: 'Karnataka', mysuru: 'Karnataka', mangalore: 'Karnataka',
  mumbai: 'Maharashtra', bombay: 'Maharashtra', pune: 'Maharashtra', nagpur: 'Maharashtra', nashik: 'Maharashtra',
  chennai: 'Tamil Nadu', madras: 'Tamil Nadu', coimbatore: 'Tamil Nadu', trichy: 'Tamil Nadu', madurai: 'Tamil Nadu', vellore: 'Tamil Nadu',
  hyderabad: 'Telangana', warangal: 'Telangana', vizag: 'Andhra Pradesh', visakhapatnam: 'Andhra Pradesh', vijayawada: 'Andhra Pradesh',
  kolkata: 'West Bengal', calcutta: 'West Bengal', durgapur: 'West Bengal', kochi: 'Kerala', cochin: 'Kerala', trivandrum: 'Kerala', calicut: 'Kerala',
  noida: 'Uttar Pradesh', ghaziabad: 'Uttar Pradesh', lucknow: 'Uttar Pradesh', kanpur: 'Uttar Pradesh', varanasi: 'Uttar Pradesh', prayagraj: 'Uttar Pradesh', allahabad: 'Uttar Pradesh',
  gurgaon: 'Haryana', gurugram: 'Haryana', faridabad: 'Haryana', jaipur: 'Rajasthan', kota: 'Rajasthan', jodhpur: 'Rajasthan', udaipur: 'Rajasthan',
  ahmedabad: 'Gujarat', surat: 'Gujarat', vadodara: 'Gujarat', gandhinagar: 'Gujarat', bhopal: 'Madhya Pradesh', indore: 'Madhya Pradesh', gwalior: 'Madhya Pradesh',
  patna: 'Bihar', ranchi: 'Jharkhand', jamshedpur: 'Jharkhand', bhubaneswar: 'Odisha', rourkela: 'Odisha', dehradun: 'Uttarakhand', roorkee: 'Uttarakhand', guwahati: 'Assam', raipur: 'Chhattisgarh',
};
const SHORT_STATE: Record<string, string> = { up: 'Uttar Pradesh', 'tamilnadu': 'Tamil Nadu', orissa: 'Odisha', 'new delhi': 'Delhi', ncr: 'Delhi' };
const KINDS: [RegExp, string][] = [
  [/\bnits?\b/, 'kind:NIT'], [/\biits?\b/, 'kind:IIT'], [/\biiits?\b/, 'kind:IIIT'], [/\bnlus?\b/, 'kind:NLU'], [/\baiims\b/, 'kind:AIIMS'],
  [/\bnift\b/, 'kind:NIFT'], [/\bnids?\b/, 'kind:NID'], [/\biisers?\b/, 'kind:IISER'],
  [/\b(government|govt|sarkari)\b/, 'run:govt'], [/\bprivate\b/, 'run:private'],
  [/\b(low|lower|lowest|less|cheap|cheaper|cheapest|affordable|kam|sasta|saste)\b[^.?!]{0,20}\b(fees?|cost|college|colleges)\b|\b(afford|within (my )?budget|fees? (is |are )?(too )?(high|much|zyada))\b/, 'fee:low'],
  [/\b(placements?|packages?|salary|lpa|highest paid|jobs?)\b/, 'jobs:high'],
];
/** Words for a branch that a course-name match would miss. */
const BRANCH_WORD: [RegExp, string][] = [[/\bcse\b|computer|\bcs\b/, 'Computer Science'], [/\bece\b|electronics/, 'Electronics'], [/\beee\b|\bee\b|electrical/, 'Electrical'],
  [/\bmech(anical)?\b/, 'Mechanical'], [/\bcivil\b/, 'Civil'], [/chemical/, 'Chemical'], [/\bai\b|\baiml\b|machine learning/, 'AI'], [/data science/, 'Data Science'], [/bio ?tech/, 'Biotech'], [/aero/, 'Aerospace']];

const NEG = /\b(not|don'?t|dont|do not|no|never|avoid|except|excluding|other than|apart from|besides|without|nahi|nahin|mat|too far)\b/;
/** Where the student lives or belongs, which is not where they want to study. */
const LIVES = /\b(i'?m|i am|we are|we'?re|belong|live|living|stay|staying|domicile|resident|home state|native|class (10|11|12|10th|12th)|school)\b[^.?!,;]{0,30}$|\bfrom\s*$/;

let names: { v: number; map: Map<string, number> } | null = null;
/** Every short name and nickname that belongs to one college only. */
function nameIndex(): Map<string, number> {
  if (names?.v === dataVersion) return names.map;
  const map = new Map<string, number>(), twice = new Set<string>();
  for (const c of data.colleges) for (const a of new Set([shortName(c), ...aliasesOf(c)].map(words))) {
    if (a.length < 3 || CITY[a]) continue;
    if (map.has(a) && map.get(a) !== c.id) twice.add(a); else map.set(a, c.id);
  }
  twice.forEach((a) => map.delete(a));
  names = { v: dataVersion, map };
  return map;
}
const words = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9&]+/g, ' ').trim();
/** One-word names that are also ordinary words, so they count only when written in capitals. */
const PLAIN = /^(met|pec|bit|mit|sit|set|git|cit|kit|nit|iit|iiit|nift|nid|aiims|iiser|nlu|iim|vit|lit|rit|pit|fit|hit|aim|sage|page|star|global|galaxy|excel|vision|unique|pioneer|modern|central|national|sri|the)$/;

export function readMessage(text: string, stream: Stream): Said {
  const want = new Set<string>(), not = new Set<string>(), colleges = new Set<number>();
  const index = nameIndex();
  for (const raw of text.slice(0, 1200).split(/[.?!;\n]+|,|\bbut\b|\blekin\b/i)) {
    if (!raw.trim()) continue;
    // Colleges by name first: the longest run of words that is one college's own name. Its words are then taken out, so
    // "NIT Trichy" doesn't also ask for Tamil Nadu or for NITs in general.
    const neg = NEG.test(` ${raw.toLowerCase().replace(/’/g, "'")} `);
    const w = words(raw).split(' '), plain = raw.replace(/[’']/g, '').replace(/[^A-Za-z0-9&]+/g, ' ').trim().split(' '), gone = new Set<number>();
    for (let i = 0; i < w.length; i++) for (let n = Math.min(6, w.length - i); n > 0; n--) {
      const k = w.slice(i, i + n).join(' '), id = index.get(k);
      if (id == null || (n === 1 && (PLAIN.test(k) || (k.length < 5 && plain[i] !== plain[i]?.toUpperCase() && !/^(dtu|nsut|vjti|coep|bits|srcc|nlsiu|igdtuw)$/.test(k))))) continue;
      if (!neg) colleges.add(id);
      for (let j = i; j < i + n; j++) gone.add(j);
      i += n - 1;
      break;
    }
    const t = gone.size ? ` ${w.filter((_, i) => !gone.has(i)).join(' ')} ` : ` ${raw.toLowerCase().replace(/’/g, "'")} `;
    const put = (k: string) => (neg ? not : want).add(k);
    const place = (word: string, state: string) => {
      const m = new RegExp(`\\b${word}\\b`).exec(t);
      if (!m) return;
      if (LIVES.test(t.slice(0, m.index))) return;
      put(`state:${stateName(state)}`);
    };
    for (const s of statesNow()) place(s.toLowerCase(), s);
    for (const [w, s] of Object.entries(CITY)) if (t.includes(w)) place(w, s);
    for (const [w, s] of Object.entries(SHORT_STATE)) if (t.includes(w)) place(w, s);
    for (const [re, k] of KINDS) if (re.test(t)) put(k);
    if (stream === 'Engineering') {
      for (const [re, k] of BRANCH_WORD) if (re.test(t) && (streamHas(stream, k) || (ENGINEERING_GROUPS as readonly string[]).includes(k))) put(`branch:${k}`);
    } else for (const x of streamInfo(stream).specialisations) if (x.key !== 'Any' && inBranch(raw, stream, x.key)) put(`branch:${x.key}`);
  }
  for (const k of not) want.delete(k);
  return { want: [...want], not: [...not], colleges: [...colleges] };
}
/** A search box or filter, kept (when the student allows it) only as the places, kinds, branches or college it names. */
export function noteWords(q: string, stream: Stream, extra: string[] = []) {
  const r = q.trim() ? readMessage(q, stream) : { want: [], colleges: [] };
  if (r.colleges.length) noteSearch({ c: r.colleges[0] });
  noteSearch({ t: [...new Set([...r.want, ...extra])] });
}
const streamHas = (s: Stream, k: string) => streamInfo(s).specialisations.some((x) => x.key === k);
let states: { v: number; list: string[] } | null = null;
function statesNow() {
  if (states?.v !== dataVersion) states = { v: dataVersion, list: [...new Set(data.colleges.map((c) => c.state).filter((s) => s && s.length > 3))] };
  return states.list;
}
