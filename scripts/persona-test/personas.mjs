// The students the persona test plays. Each one goes through onboarding with these answers, then Home, Colleges, a
// college page and back, the counsellor chat from that college page, and Exams with one exam.
// Names are made up and end in "Test"; numbers are fake. Nothing reaches the live server: run.mjs stubs every call.
//
// Fields:
//   cls        'Class 11' | 'Class 12' | 'Finished Class 12' (the choice labels in onboarding)
//   stream     the stream's label, or 'Not sure yet'
//   exams      exams to have ticked at the end of the exams step (the main exam is ticked for you; it is unticked if
//              it isn't listed here)
//   scores     a number for an exam whose score question shows (only once its result is out)
//   branches   labels to tick on the branch / area step (optional)
//   budget     a budget label (optional)
//   courseHint the courses a college card should name for this student; a card naming something else is reported
//   exam       the exam opened on the Exams tab
//   demo       watch "See how it works" first

export const PERSONAS = [
  {
    id: 'jee-rajasthan-obc',
    about: 'Class 12, engineering, JEE Main, Rajasthan, OBC',
    name: 'Aarav Test', phone: '9000000101',
    cls: 'Class 12', stream: 'Engineering', state: 'Rajasthan', category: 'OBC (non-creamy layer)',
    exams: ['JEE Main'], scores: { 'JEE Main': 92.5 }, branches: ['Computer Science (CSE)'], budget: '₹5 to 10 lakh',
    courseHint: /B\.?\s?Tech|B\.?\s?E\b|Engineering|Computer|Electr|Mechan|Civil|Chemi|Informat|Data|\bAI\b|Artificial|Aero|Bio|Metal|Instrument|Production|Mining|Textile|Architect|Dual|Integrated/i,
    exam: 'JEE Main',
  },
  {
    id: 'cuet-delhi-bcom',
    about: 'Class 12, commerce, CUET UG, Delhi, General, wants B.Com',
    name: 'Diya Test', phone: '9000000102',
    cls: 'Class 12', stream: 'Commerce', state: 'Delhi', category: 'General',
    exams: ['CUET UG'], scores: {}, branches: ['B.Com'], budget: 'Under ₹5 lakh',
    courseHint: /B\.?\s?Com|Commerce|Accounting|Finance/i,
    exam: 'CUET UG',
  },
  {
    id: 'clat-bihar-sc',
    about: 'Finished Class 12, law, CLAT, Bihar, SC',
    name: 'Kabir Test', phone: '9000000103',
    cls: 'Finished Class 12', stream: 'Law', state: 'Bihar', category: 'SC',
    exams: ['CLAT'], scores: { CLAT: 2400 }, branches: ['BA LLB'],
    courseHint: /LL\.?\s?B|Law/i,
    exam: 'CLAT',
  },
  {
    id: 'design-maharashtra-ews',
    about: 'Class 12, design, UCEED and NID DAT (not NIFT), Maharashtra, EWS',
    name: 'Meera Test', phone: '9000000104',
    cls: 'Class 12', stream: 'Design', state: 'Maharashtra', category: 'EWS',
    exams: ['UCEED', 'NID DAT'], scores: {}, branches: ['Communication design'],
    courseHint: /B\.?\s?Des|Design|Communication|Product|Industrial|Fashion|Textile|Interior|Animation|Interaction|M\.?\s?Des/i,
    exam: 'UCEED',
  },
  {
    id: 'neet-tamilnadu-obc',
    about: 'Class 12, medical, NEET UG, Tamil Nadu, OBC',
    name: 'Ananya Test', phone: '9000000105',
    cls: 'Class 12', stream: 'Medical', state: 'Tamil Nadu', category: 'OBC (non-creamy layer)',
    exams: ['NEET UG'], scores: {}, branches: ['MBBS'],
    courseHint: /MBBS|BDS/i,
    exam: 'NEET UG',
  },
  {
    id: 'class11-unsure-kerala',
    about: 'Class 11, not sure of a stream (watches the demo first), Kerala, General',
    name: 'Rohan Test', phone: '9000000106',
    cls: 'Class 11', stream: 'Not sure yet', state: 'Kerala', category: 'General',
    exams: null, scores: {}, demo: true,
    courseHint: /B\.?\s?Tech|B\.?\s?E\b|Engineering|Computer|Electr|Mechan|Civil|Chemi|Informat|Data|\bAI\b|Artificial|Aero|Bio|Metal|Instrument|Production|Mining|Textile|Architect|Dual|Integrated/i,
    exam: 'JEE Main',
  },
  {
    id: 'ipmat-up-general',
    about: 'Finished Class 12, management, IPMAT Indore and Rohtak (no CUET), Uttar Pradesh, General',
    name: 'Ishaan Test', phone: '9000000107',
    cls: 'Finished Class 12', stream: 'Commerce', state: 'Uttar Pradesh', category: 'General',
    exams: ['IPMAT Indore', 'IPMAT Rohtak'], scores: {}, branches: ['Integrated management (IPM)'], budget: 'No fixed budget',
    courseHint: /IPM|Integrated|Management|BBA|MBA/i,
    exam: 'IPMAT Indore',
  },
];
