// Plain words for scholarship rules (Shourya, 26 Dec: "if using acronym they should be qualified and option to view
// details of them"). Every short form a scheme card shows is spelled out here, with a line on what it means for the
// student, and every rule field the data uses has a plain name.

export interface Term { full: string; what: string }

/** Short forms that appear in scheme names, levels and rules. Keys are matched as whole words, case as written. */
export const GLOSSARY: Record<string, Term> = {
  NFSA: { full: 'National Food Security Act', what: 'Families under this Act get a ration card marked Priority Household (PHH) or Antyodaya (AAY). Schemes that name NFSA want that ration card.' },
  BPL: { full: 'Below Poverty Line', what: 'A card or certificate the state gives to low-income families. Many states now use the NFSA ration card in its place.' },
  AAY: { full: 'Antyodaya Anna Yojana', what: 'The ration card for the poorest families under the National Food Security Act.' },
  EWS: { full: 'Economically Weaker Section', what: 'General-category families with income under Rs 8 lakh a year. You need an EWS certificate from your tehsil or district office.' },
  EBC: { full: 'Economically Backward Class', what: 'Families outside the reserved categories with low income, as each state defines it.' },
  SC: { full: 'Scheduled Castes', what: 'Castes listed by the government for reservation. You need a caste certificate.' },
  ST: { full: 'Scheduled Tribes', what: 'Tribes listed by the government for reservation. You need a tribe certificate.' },
  OBC: { full: 'Other Backward Classes', what: 'Communities listed by the central or state government. Most schemes want the non-creamy-layer (NCL) certificate.' },
  NCL: { full: 'Non-Creamy Layer', what: 'An OBC certificate showing your family income is under the limit (Rs 8 lakh for central schemes).' },
  DNT: { full: 'Denotified, Nomadic and Semi-Nomadic Tribes', what: 'Communities listed for their own welfare schemes.' },
  SEBC: { full: 'Socially and Educationally Backward Classes', what: 'Maharashtra and Gujarat name their state backward-class list this way.' },
  VJNT: { full: 'Vimukta Jati and Nomadic Tribes', what: 'A Maharashtra category for denotified and nomadic communities.' },
  SBC: { full: 'Special Backward Class', what: 'A Maharashtra category with its own scholarships.' },
  SCA: { full: 'Scheduled Caste (Arunthathiyar)', what: 'The sub-quota for Arunthathiyars within the Scheduled Castes in Tamil Nadu.' },
  PwD: { full: 'Persons with Disabilities', what: 'Students with a certified disability, usually 40% or more.' },
  PwBD: { full: 'Persons with Benchmark Disabilities', what: 'A disability of 40% or more, shown on a disability certificate or UDID card.' },
  UDID: { full: 'Unique Disability ID', what: 'The national disability card. Many disability scholarships ask for it.' },
  AICTE: { full: 'All India Council for Technical Education', what: 'The national body that approves engineering, management and other technical courses. IITs, NITs and IIITs are not under it.' },
  UGC: { full: 'University Grants Commission', what: 'The national body that recognises universities and colleges.' },
  NAAC: { full: 'National Assessment and Accreditation Council', what: 'Grades colleges from A++ to C after an inspection. The college shows its grade on its website.' },
  NBA: { full: 'National Board of Accreditation', what: 'Accredits individual engineering and technical courses.' },
  NIRF: { full: 'National Institutional Ranking Framework', what: 'The government\'s yearly ranking of colleges.' },
  AISHE: { full: 'All India Survey on Higher Education', what: 'The government\'s register of colleges. A college with an AISHE code is on it.' },
  NSP: { full: 'National Scholarship Portal', what: 'The government site where most central scholarships are applied for: scholarships.gov.in.' },
  DBT: { full: 'Direct Benefit Transfer', what: 'The money goes straight to your bank account.' },
  TFW: { full: 'Tuition Fee Waiver', what: 'AICTE\'s scheme: up to 5% extra seats in each course with no tuition, for families earning under Rs 8 lakh. You get it through state counselling.' },
  CAP: { full: 'Centralised Admission Process', what: 'Maharashtra\'s state counselling rounds. Seats the college fills itself are not CAP seats.' },
  TNEA: { full: 'Tamil Nadu Engineering Admissions', what: 'Tamil Nadu\'s state counselling for engineering.' },
  KEA: { full: 'Karnataka Examinations Authority', what: 'Runs KCET and Karnataka\'s state counselling.' },
  KCET: { full: 'Karnataka Common Entrance Test', what: 'Karnataka\'s state entrance exam for engineering.' },
  KEAM: { full: 'Kerala Engineering Architecture Medical', what: 'Kerala\'s state entrance exam and counselling.' },
  CEE: { full: 'Commissioner for Entrance Examinations', what: 'Runs KEAM and Kerala\'s counselling.' },
  COMEDK: { full: 'Consortium of Medical, Engineering and Dental Colleges of Karnataka', what: 'A separate entrance test for private colleges in Karnataka.' },
  MahaDBT: { full: 'Maharashtra Direct Benefit Transfer portal', what: 'Maharashtra\'s site for applying to state scholarships.' },
  ePASS: { full: 'Telangana\'s scholarship portal', what: 'Where Telangana students apply for fee reimbursement.' },
  RTF: { full: 'Reimbursement of Tuition Fee', what: 'The state pays back the tuition fee.' },
  MTF: { full: 'Maintenance Fee', what: 'Money toward hostel and mess.' },
  JEE: { full: 'Joint Entrance Examination', what: 'The national engineering entrance exam (JEE Main, and JEE Advanced for IITs).' },
  NEET: { full: 'National Eligibility cum Entrance Test', what: 'The national entrance exam for MBBS and BDS.' },
  CUET: { full: 'Common University Entrance Test', what: 'The national entrance test for central and many other universities.' },
  CLAT: { full: 'Common Law Admission Test', what: 'The entrance test for National Law Universities.' },
  PCM: { full: 'Physics, Chemistry and Maths', what: 'Your average in these three Class 12 subjects.' },
  PCB: { full: 'Physics, Chemistry and Biology', what: 'Your average in these three Class 12 subjects.' },
  CGPA: { full: 'Cumulative Grade Point Average', what: 'Your average grade across semesters, usually out of 10. Many schemes need a minimum to continue each year.' },
  SGPA: { full: 'Semester Grade Point Average', what: 'Your grade for one semester, usually out of 10.' },
  CBSE: { full: 'Central Board of Secondary Education', what: 'The national school board.' },
  ICSE: { full: 'Indian Certificate of Secondary Education', what: 'A national school board (CISCE).' },
  RBSE: { full: 'Rajasthan Board of Secondary Education', what: 'Rajasthan\'s state school board.' },
  HS: { full: 'Higher Secondary', what: 'Class 12, as West Bengal names it.' },
  NRI: { full: 'Non-Resident Indian', what: 'NRI-quota seats usually don\'t get government scholarships.' },
  SNQ: { full: 'Supernumerary Quota', what: 'Extra seats Karnataka keeps for low-income students at a lower fee.' },
  LIG: { full: 'Lower Income Group', what: 'Seats some colleges keep at a lower fee for low-income families.' },
  IIT: { full: 'Indian Institute of Technology', what: 'Central engineering institutes, admitted through JEE Advanced.' },
  NIT: { full: 'National Institute of Technology', what: 'Central engineering institutes, admitted through JEE Main.' },
  IIIT: { full: 'Indian Institute of Information Technology', what: 'Central IT institutes, admitted through JEE Main.' },
  IIM: { full: 'Indian Institute of Management', what: 'Central management institutes.' },
  AIIMS: { full: 'All India Institute of Medical Sciences', what: 'Central medical colleges.' },
  NLU: { full: 'National Law University', what: 'Law universities admitted through CLAT.' },
  NIFT: { full: 'National Institute of Fashion Technology', what: 'Central fashion and design institutes.' },
  NID: { full: 'National Institute of Design', what: 'Central design institutes.' },
  IISER: { full: 'Indian Institute of Science Education and Research', what: 'Central science institutes.' },
  INI: { full: 'Institute of National Importance', what: 'A college made so by an Act of Parliament, such as the IITs, NITs and AIIMS.' },
  GGSIPU: { full: 'Guru Gobind Singh Indraprastha University', what: 'A Delhi state university with many affiliated colleges.' },
  DTU: { full: 'Delhi Technological University', what: 'A Delhi state university.' },
  NSUT: { full: 'Netaji Subhas University of Technology', what: 'A Delhi state university.' },
  IGDTUW: { full: 'Indira Gandhi Delhi Technical University for Women', what: 'A Delhi state university.' },
  DPSRU: { full: 'Delhi Pharmaceutical Sciences and Research University', what: 'A Delhi state university.' },
  DSEU: { full: 'Delhi Skill and Entrepreneurship University', what: 'A Delhi state university.' },
  PMSSS: { full: "Prime Minister's Special Scholarship Scheme", what: 'For students from Jammu and Kashmir and Ladakh, through AICTE counselling.' },
  CSSS: { full: 'Central Sector Scheme of Scholarships', what: 'The central merit scholarship for students in the top 20% of their Class 12 board.' },
  'PM-USP': { full: 'PM Uchchatar Shiksha Protsahan', what: 'The umbrella name for the central higher-education scholarships.' },
  PMS: { full: 'Post Matric Scholarship', what: 'A scholarship for study after Class 10, run by the states with central money.' },
  YASASVI: { full: 'Young Achievers Scholarship Award Scheme for Vibrant India', what: 'The central scheme for OBC, EBC and DNT students.' },
  MYSY: { full: 'Mukhyamantri Yuva Swavalamban Yojana', what: 'Gujarat\'s merit-cum-means scholarship.' },
  CMSS: { full: 'Chief Minister Scholarship Scheme', what: 'A Gujarat state scholarship.' },
  BCK: { full: 'Backward Class Kalyan', what: 'The scheme number Gujarat\'s welfare department uses, such as BCK-6.1.' },
  SVMCM: { full: 'Swami Vivekananda Merit-cum-Means', what: 'West Bengal\'s merit scholarship.' },
  MMVY: { full: 'Mukhyamantri Medhavi Vidyarthi Yojana', what: 'Madhya Pradesh\'s scheme for meritorious students.' },
  KSB: { full: 'Kendriya Sainik Board', what: 'Runs welfare schemes for ex-servicemen\'s families.' },
  PMSS: { full: "Prime Minister's Scholarship Scheme", what: 'For children of ex-servicemen, run by the Kendriya Sainik Board.' },
  DST: { full: 'Department of Science and Technology', what: 'Runs the INSPIRE scholarships.' },
  SHE: { full: 'Scholarship for Higher Education', what: 'The INSPIRE scholarship for science degrees.' },
  FFE: { full: 'Foundation for Excellence', what: 'A charity that funds engineering, medicine and law students from low-income families.' },
  MBBS: { full: 'Bachelor of Medicine and Bachelor of Surgery', what: 'The medical degree.' },
  BDS: { full: 'Bachelor of Dental Surgery', what: 'The dental degree.' },
  MCM: { full: 'Merit-cum-Means', what: 'Given on both marks and family income.' },
  FRA: { full: 'Fee Regulating Authority', what: 'The state body that fixes fees at private colleges.' },
  GR: { full: 'Government Resolution', what: 'A state government order.' },
  GO: { full: 'Government Order', what: 'A state government order.' },
};

const KEYS = Object.keys(GLOSSARY).sort((a, b) => b.length - a.length);
const esc = (k: string) => k.replace(/[-]/g, '\\-');
// A short form counts as a whole word, plural too ("IITs"), never inside a longer word ("SCOPE").
const TERM_RE = new RegExp(`(^|[^A-Za-z])(${KEYS.map(esc).join('|')})(s?)(?![A-Za-z])`, 'g');

/** The short forms in a text, in the order they first appear. */
export function termsIn(...texts: (string | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const t of texts) {
    if (!t) continue;
    for (const m of t.matchAll(TERM_RE)) if (!out.includes(m[2])) out.push(m[2]);
  }
  return out;
}

/** Splits a text into plain parts and short forms, so a screen can make each short form tappable. */
export function splitTerms(text: string): { text: string; term?: string }[] {
  const parts: { text: string; term?: string }[] = [];
  let last = 0;
  for (const m of text.matchAll(TERM_RE)) {
    const start = (m.index ?? 0) + m[1].length;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: m[2] + m[3], term: m[2] });
    last = start + m[2].length + m[3].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** A plain name for each rule the data uses: a noun phrase that fits "To check: …" and "You meet this: …". */
export const FIELD_WORDS: Record<string, string> = {
  income_inr: 'your family income', class12_pct: 'your Class 12 marks', class12_board_percentile: 'your Class 12 board percentile',
  class12_percentile: 'your Class 12 percentile', prev_exam_pct: 'your marks in the last exam', class10_pct: 'your Class 10 marks',
  class12_pcm_pct: 'your Class 12 marks in Physics, Chemistry and Maths', diploma_pct: 'your diploma marks', graduation_pct: 'your degree marks',
  graduation_cgpa: 'your degree grade', cbse_icse_gpa: 'your CBSE or ICSE grade', exam_score_pct: 'your entrance exam score',
  disability_pct: 'a disability certificate', disability: 'a disability certificate', institution_type: 'the kind of college',
  admission_route: 'how you get your seat', year_of_study: 'your year of study', course: 'your course', quota: 'your admission quota',
  govt_school: 'whether you studied in a government school', first_graduate: 'whether you are the first in your family at college',
  hosteller: 'whether you stay in the college hostel', rank_order_in_college: 'your merit position at the college',
  domicile_state: 'your home state', city_domicile: 'a domicile certificate for the city', local_area: 'whether you are from the local area',
  bpl_card: 'a Below Poverty Line (BPL) card', nfsa_card: 'a ration card under the National Food Security Act (NFSA)',
  income_certificate: 'an income certificate', need_based: 'your family\'s finances, judged by the scheme',
  sports: 'a sports record', activities: 'achievements outside class', academic_competition: 'a competition or olympiad result',
  board: 'your school board', board_topper: 'a top position in your board exams', school_topper: 'topping your school',
  diploma_topper: 'topping your diploma college', defence_ward: 'a parent in the armed forces or police',
  cgpa_continuing: 'the grade you need each year to keep it', attendance_pct: 'your attendance', no_arrears: 'clearing every exam on time',
  sibling_enrolled: 'a brother or sister studying there', single_girl_child: 'being the only girl child', single_parent: 'having a single parent',
  orphan: 'having lost a parent', parent_loss: 'losing an earning parent during the course', teacher_ward: 'a parent on the staff',
  employee_ward: 'a parent working for the company', ksrei_ward: 'a parent on the staff', alumni: 'a previous degree from there',
  children_limit: 'how many children in your family claim it', age: 'your age', religion: 'your religion',
  exam_taken: 'the entrance exam you take', exam_category: 'your seat category in the exam', class_rank_top_pct: 'your place in your class',
  class_rank_top_n: 'your place on the merit list', merit_rank_in_dept: 'your rank in your department', rank_order_in_branch_pct: 'your rank in your branch',
  rank_note: 'your entrance exam rank', mitsucet_rank: 'your MITSUCET rank', ecet_rank: 'your ECET rank', school_type: 'the school you studied at',
  school: 'the school you studied at', school_recommendation: 'a letter from your school', community_recommendation: 'a letter from a community body',
  entrance_and_interview: 'a test or interview by the college', admission_window: 'when you apply', campus: 'which campus you study at',
};
