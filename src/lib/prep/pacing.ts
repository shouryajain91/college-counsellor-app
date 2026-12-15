// Teaching calendars: the month by which a typical school or coaching batch has finished each class 11 and 12 chapter.
// These are estimates of a typical school or batch, not any one student's, and the app always says so.
// Months are calendar months (1 = January). A chapter listed for a month counts as finished at the end of that month.
// Chapter names match the question bank's (NCERT) chapter names exactly.
//
// Sources (checked 15 Dec 2026):
// - CBSE school: DPS Paradip month-wise split-up syllabus, class 11 and class 12 science, 2025-26
//   (dpsparadip.edu.in/wp-content/uploads/2025/09/CLASS-11-SCI.pdf and CLASS-12-SCI.pdf).
// - JEE coaching, class 11: Allen JEE Main Nurture test schedule 2026-27, checked against Vidyamandir Classes'
//   tentative lecture planner class XI 2026-27. A chapter counts as taught about two weeks before its test.
// - NEET coaching, class 11: Allen NEET UG Nurture test schedule 2026-27, same two-week rule.
// - JEE coaching, class 12: Aakash Ranker Package class XII JEE schedule 2025-26, dates moved on one year. Its tests pair
//   class 12 chapters with class 11 revision; only the class 12 part is used.
// - NEET coaching, class 12: Aakash Joint Package class XII NEET schedule 2025-26, dates moved on one year.
// - State boards: no month-wise sheets found yet, so the CBSE order is used one month later, at low confidence.

export type Board = 'cbse' | 'icse' | 'state';
export type Coaching = 'none' | 'jee' | 'neet' | 'other';
export type CalendarId = 'school' | 'jee' | 'neet';
type Rows = Record<string, [chapter: string, month: number][]>;
export type Calendar = Record<'11' | '12', Rows>;

const SCHOOL: Calendar = {
  '11': {
    Physics: [
      ['Units and Measurements', 6], ['Motion in a Straight Line', 6], ['Motion in a Plane', 6], ['Laws of Motion', 8],
      ['Work, Energy and Power', 8], ['System of Particles and Rotational Motion', 9], ['Gravitation', 10],
      ['Mechanical Properties of Solids', 10], ['Mechanical Properties of Fluids', 11], ['Thermal Properties of Matter', 12],
      ['Thermodynamics', 12], ['Kinetic Theory', 12], ['Oscillations', 1], ['Waves', 1],
    ],
    Chemistry: [
      ['Some Basic Concepts of Chemistry', 6], ['Structure of Atom', 7], ['Classification of Elements and Periodicity in Properties', 8],
      ['Chemical Bonding and Molecular Structure', 9], ['Thermodynamics', 10], ['Equilibrium', 11], ['Redox Reactions', 12],
      ['Organic Chemistry: Some Basic Principles and Techniques', 1], ['Hydrocarbons', 2],
    ],
    Mathematics: [
      ['Complex Numbers and Quadratic Equations', 4], ['Sets', 6], ['Relations and Functions', 7], ['Trigonometric Functions', 7],
      ['Linear Inequalities', 8], ['Permutations and Combinations', 9], ['Binomial Theorem', 9], ['Sequences and Series', 10],
      ['Straight Lines', 10], ['Conic Sections', 11], ['Introduction to Three Dimensional Geometry', 11],
      ['Limits and Derivatives', 12], ['Statistics', 1], ['Probability', 1],
    ],
    Biology: [
      ['The Living World', 4], ['Biological Classification', 5], ['Plant Kingdom', 5], ['Animal Kingdom', 5],
      ['Morphology of Flowering Plants', 6], ['Anatomy of Flowering Plants', 6], ['Structural Organisation in Animals', 7],
      ['Cell: The Unit of Life', 8], ['Biomolecules', 8], ['Cell Cycle and Cell Division', 8], ['Photosynthesis in Higher Plants', 9],
      ['Respiration in Plants', 10], ['Plant Growth and Development', 10], ['Breathing and Exchange of Gases', 11],
      ['Body Fluids and Circulation', 11], ['Excretory Products and their Elimination', 12], ['Locomotion and Movement', 1],
      ['Neural Control and Coordination', 1], ['Chemical Coordination and Integration', 2],
    ],
  },
  '12': {
    Physics: [
      ['Electric Charges and Fields', 5], ['Electrostatic Potential and Capacitance', 6], ['Current Electricity', 6],
      ['Moving Charges and Magnetism', 7], ['Magnetism and Matter', 8], ['Electromagnetic Induction', 8], ['Alternating Current', 8],
      ['Electromagnetic Waves', 9], ['Ray Optics and Optical Instruments', 9], ['Wave Optics', 10], ['Dual Nature of Radiation and Matter', 10],
      ['Atoms', 10], ['Nuclei', 11], ['Semiconductor Electronics: Materials, Devices and Simple Circuits', 11],
    ],
    Chemistry: [
      ['Coordination Compounds', 4], ['Solutions', 5], ['Electrochemistry', 6], ['The d- and f-Block Elements', 7], ['Chemical Kinetics', 8],
      ['Haloalkanes and Haloarenes', 9], ['Alcohols, Phenols and Ethers', 10], ['Aldehydes, Ketones and Carboxylic Acids', 11],
      ['Amines', 12], ['Biomolecules', 12],
    ],
    Mathematics: [
      ['Relations and Functions', 4], ['Matrices', 4], ['Determinants', 4], ['Inverse Trigonometric Functions', 5],
      ['Continuity and Differentiability', 6], ['Integrals', 7], ['Application of Integrals', 7], ['Application of Derivatives', 8],
      ['Differential Equations', 8], ['Vector Algebra', 9], ['Linear Programming', 9], ['Three Dimensional Geometry', 10], ['Probability', 11],
    ],
    Biology: [
      ['Sexual Reproduction in Flowering Plants', 4], ['Human Reproduction', 5], ['Reproductive Health', 5],
      ['Principles of Inheritance and Variation', 6], ['Molecular Basis of Inheritance', 7], ['Evolution', 8], ['Human Health and Disease', 9],
      ['Microbes in Human Welfare', 9], ['Biotechnology: Principles and Processes', 10], ['Biotechnology and its Applications', 10],
      ['Organisms and Populations', 11], ['Ecosystem', 12], ['Biodiversity and Conservation', 12],
    ],
  },
};

const JEE: Calendar = {
  '11': {
    Physics: [
      ['Units and Measurements', 6], ['Motion in a Straight Line', 7], ['Motion in a Plane', 8], ['Laws of Motion', 7],
      ['Work, Energy and Power', 8], ['System of Particles and Rotational Motion', 10], ['Gravitation', 10],
      ['Mechanical Properties of Solids', 10], ['Thermal Properties of Matter', 10], ['Thermodynamics', 11], ['Kinetic Theory', 11],
      ['Mechanical Properties of Fluids', 12], ['Oscillations', 12], ['Waves', 12],
    ],
    Chemistry: [
      ['Some Basic Concepts of Chemistry', 6], ['Classification of Elements and Periodicity in Properties', 7],
      ['Chemical Bonding and Molecular Structure', 7], ['Redox Reactions', 8], ['Thermodynamics', 8], ['Structure of Atom', 10],
      ['Equilibrium', 11], ['Organic Chemistry: Some Basic Principles and Techniques', 12], ['Hydrocarbons', 1],
    ],
    Mathematics: [
      ['Sets', 6], ['Linear Inequalities', 6], ['Sequences and Series', 7], ['Trigonometric Functions', 8], ['Straight Lines', 8],
      ['Conic Sections', 10], ['Permutations and Combinations', 10], ['Binomial Theorem', 10], ['Complex Numbers and Quadratic Equations', 11],
      ['Relations and Functions', 12], ['Statistics', 12], ['Limits and Derivatives', 12], ['Introduction to Three Dimensional Geometry', 12],
      ['Probability', 12],
    ],
  },
  '12': {
    Physics: [
      ['Electric Charges and Fields', 5], ['Electrostatic Potential and Capacitance', 5], ['Current Electricity', 7],
      ['Moving Charges and Magnetism', 7], ['Magnetism and Matter', 7], ['Electromagnetic Induction', 7], ['Alternating Current', 9],
      ['Electromagnetic Waves', 9], ['Ray Optics and Optical Instruments', 9], ['Wave Optics', 10], ['Dual Nature of Radiation and Matter', 10],
      ['Atoms', 10], ['Nuclei', 11], ['Semiconductor Electronics: Materials, Devices and Simple Circuits', 11],
    ],
    Chemistry: [
      ['Solutions', 5], ['Electrochemistry', 5], ['Chemical Kinetics', 7], ['The d- and f-Block Elements', 7], ['Coordination Compounds', 7],
      ['Haloalkanes and Haloarenes', 7], ['Alcohols, Phenols and Ethers', 9], ['Aldehydes, Ketones and Carboxylic Acids', 9],
      ['Amines', 10], ['Biomolecules', 10],
    ],
    Mathematics: [
      ['Relations and Functions', 5], ['Inverse Trigonometric Functions', 5], ['Matrices', 7], ['Determinants', 7],
      ['Continuity and Differentiability', 7], ['Application of Derivatives', 7], ['Integrals', 9], ['Application of Integrals', 10],
      ['Differential Equations', 10], ['Vector Algebra', 10], ['Three Dimensional Geometry', 11], ['Probability', 11],
    ],
  },
};

const NEET: Calendar = {
  '11': {
    Physics: [
      ['Units and Measurements', 6], ['Motion in a Straight Line', 7], ['Motion in a Plane', 9], ['Laws of Motion', 7],
      ['Work, Energy and Power', 8], ['System of Particles and Rotational Motion', 10], ['Gravitation', 10],
      ['Mechanical Properties of Solids', 10], ['Mechanical Properties of Fluids', 10], ['Thermal Properties of Matter', 11],
      ['Thermodynamics', 11], ['Kinetic Theory', 11], ['Oscillations', 12], ['Waves', 12],
    ],
    Chemistry: [
      ['Some Basic Concepts of Chemistry', 6], ['Classification of Elements and Periodicity in Properties', 7], ['Structure of Atom', 7],
      ['Chemical Bonding and Molecular Structure', 7], ['Equilibrium', 8], ['Redox Reactions', 9], ['Thermodynamics', 9],
      ['Organic Chemistry: Some Basic Principles and Techniques', 12], ['Hydrocarbons', 12],
    ],
    Biology: [
      ['The Living World', 6], ['Biological Classification', 6], ['Plant Kingdom', 7], ['Animal Kingdom', 7],
      ['Morphology of Flowering Plants', 7], ['Anatomy of Flowering Plants', 7], ['Cell: The Unit of Life', 8], ['Cell Cycle and Cell Division', 8],
      ['Biomolecules', 8], ['Photosynthesis in Higher Plants', 8], ['Respiration in Plants', 9], ['Plant Growth and Development', 9],
      ['Structural Organisation in Animals', 10], ['Breathing and Exchange of Gases', 10], ['Body Fluids and Circulation', 10],
      ['Excretory Products and their Elimination', 10], ['Locomotion and Movement', 10], ['Neural Control and Coordination', 10],
      ['Chemical Coordination and Integration', 10],
    ],
  },
  '12': {
    Physics: [
      ['Electric Charges and Fields', 5], ['Electrostatic Potential and Capacitance', 5], ['Current Electricity', 6],
      ['Moving Charges and Magnetism', 6], ['Magnetism and Matter', 7], ['Electromagnetic Induction', 7], ['Alternating Current', 7],
      ['Electromagnetic Waves', 10], ['Ray Optics and Optical Instruments', 10], ['Wave Optics', 11], ['Dual Nature of Radiation and Matter', 11],
      ['Atoms', 11], ['Nuclei', 11], ['Semiconductor Electronics: Materials, Devices and Simple Circuits', 11],
    ],
    Chemistry: [
      ['Solutions', 5], ['Electrochemistry', 6], ['Chemical Kinetics', 6], ['The d- and f-Block Elements', 7], ['Coordination Compounds', 7],
      ['Haloalkanes and Haloarenes', 10], ['Alcohols, Phenols and Ethers', 10], ['Aldehydes, Ketones and Carboxylic Acids', 11],
      ['Amines', 11], ['Biomolecules', 11],
    ],
    Biology: [
      ['Sexual Reproduction in Flowering Plants', 5], ['Human Reproduction', 5], ['Principles of Inheritance and Variation', 6],
      ['Molecular Basis of Inheritance', 6], ['Reproductive Health', 6], ['Microbes in Human Welfare', 7], ['Organisms and Populations', 7],
      ['Human Health and Disease', 7], ['Evolution', 7], ['Biotechnology: Principles and Processes', 10],
      ['Biotechnology and its Applications', 10], ['Ecosystem', 10], ['Biodiversity and Conservation', 10],
    ],
  },
};

export const CALENDARS: Record<CalendarId, Calendar> = { school: SCHOOL, jee: JEE, neet: NEET };

/** Months since the school year began in April: April 0, December 8, March 11. */
export const termMonth = (month: number) => (month + 8) % 12;

/** The month (1-12) a calendar has the chapter finished by, or undefined when it doesn't teach it. */
export function finishMonth(cal: CalendarId, cls: '11' | '12', subject: string, chapter: string): number | undefined {
  return CALENDARS[cal][cls][subject]?.find(([c]) => c === chapter)?.[1];
}

/** Boards by home state, to guess before the student says. Most science students outside these states are in CBSE schools. */
const STATE_BOARD_STATES = ['Maharashtra', 'Karnataka', 'Tamil Nadu', 'Kerala', 'Telangana', 'Andhra Pradesh', 'West Bengal', 'Gujarat'];
export const guessBoard = (homeState: string | undefined): Board => (homeState && STATE_BOARD_STATES.includes(homeState) ? 'state' : 'cbse');

export const BOARD_LABEL: Record<Board, string> = { cbse: 'CBSE', icse: 'ICSE / ISC', state: 'State board' };
export const COACHING_LABEL: Record<Coaching, string> = { none: 'No coaching', jee: 'JEE coaching', neet: 'NEET coaching', other: 'Other coaching' };
export const MONTH_NAME = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
