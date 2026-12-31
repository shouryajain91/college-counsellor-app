import { Card, Section, TopBar } from '../components/ui';
import { openExternal } from '../lib/sources';

/** The web copy of this page (college-finder/privacy.html), for the Play Store listing and for parents. */
export const PRIVACY_URL = 'https://college-finder-eosin.vercel.app/privacy.html';
export const PRIVACY_UPDATED = '31 December 2026';
/** Who runs the app and how to reach them (kept in step with college-finder/privacy.html). */
export const PRIVACY_CONTACT = 'College Counsellor is run by Test User. Contact: testuser@example.com, or message us on our WhatsApp number.';

/** One line for the bottom of My profile. */
export const PRIVACY_SHORT =
  'Without a mobile number, your details stay on this phone. Once you add one, your name, number, profile and chats are kept on our server, and your chat questions and profile go to Claude, the AI from Anthropic, to write answers. WhatsApp messages go through our WhatsApp provider. Deleting here clears this phone only.';

/** Where each detail goes, in the order a student meets it. Keep in step with college-finder/privacy.html. */
export const PRIVACY_SECTIONS: { title: string; lines: string[] }[] = [
  {
    title: 'Before you add a mobile number',
    lines: [
      'Your name, profile, saved colleges, scholarships, lists, ticks, practice answers and reminders stay on this phone.',
      'If you told an older version of the app your community or state list, family situation, sports level, awards, school board or Class 10 marks, those answers stay on this phone until you save them again.',
      'To show cutoffs and college facts, the app reads our college database (Supabase). Those requests carry your category and the exams you picked, but never your name or number.',
      'App updates download from our page on GitHub, which sees only the phone’s internet address.',
    ],
  },
  {
    title: 'Once you add your mobile number',
    lines: [
      'Our server (College Finder, run on Vercel, with data stored in Supabase) keeps your name, number and profile: class, stream, exams with your rank, score or the range you expect, home state, category, gender, class 12 marks, family income, budget and branches, and any scholarship answers you give (government school, hostel, defence or police family, disability, class 12 PCM marks, ration card, community or state list, family situation, sports level, awards, school board, Class 10 marks), and anything you choose to write about yourself under \u201cTell me more\u201d.',
      'It also keeps your counsellor chat (the last 200 messages), the exams, colleges and scholarships you follow, your alerts, and a copy of your saved colleges and scholarships, lists, choices, test prep settings and practice answers, so you can move to a new phone.',
    ],
  },
  {
    title: 'Advice and lists made for you',
    lines: [
      'To decide what to advise, which colleges and exams to show first, and what to ask you, the app uses your answers to the counsellor\u2019s questions (such as a rough range of fees or which states you are open to), the preferences you add, any concern you share about a college (such as its fees or how far it is), and your home state, category and exams. It also looks at the colleges you save, follow, compare, add to your choice list or apply to, the latest state, kind and sorting you pick on Explore, your budget and plans after college, and the places, kinds of college, fees and branches you ask the counsellor about. WhatsApp and website chats count only once your number is linked to the app. Your category, family income, marks and scholarship answers are never used to guess what you like. They are used to check your chances and scholarships, and your marks also to suggest a score range.',
      'For each preference the app keeps what it understood and how sure it is, so it can stop asking once it is sure. It does not keep a record of the pages you open, your searches or what you tap. Your last screen, search and filters stay on this phone, so you can carry on where you were.',
      'Your answers, the preferences you add, your concerns, the latest filters and what the app understood from them are saved with your profile. What you write under \u201cTell me more\u201d is read on this phone, and only what you tick is used for your lists and scholarships. Long numbers, email addresses and passwords are taken out before it is saved. If your words suggest you may be in danger, the app shows a helpline and does not save them. See them, change them or turn this off in My profile, under \u201cWhat I know about you\u201d.',
    ],
  },
  {
    title: 'The AI counsellor',
    lines: [
      'When you chat, your question, your recent chat and your profile, family income, category and what you wrote under \u201cTell me more\u201d included, go to Anthropic, the company that makes the Claude AI, so it can write the answer. Your name and number are not sent, and neither are your community or state list, family situation, sports level, awards, school board and Class 10 marks.',
      'To make answers better, our team uses Claude to read recent chats, with numbers and email addresses removed.',
    ],
  },
  {
    title: 'WhatsApp',
    lines: [
      'If you turn on WhatsApp alerts, link your WhatsApp chat, or ask for a code to move phones, your number, your first name and those messages go through Vyapar One, our WhatsApp service provider, and WhatsApp (Meta).',
      'Reply STOP on WhatsApp any time to stop alerts.',
    ],
  },
  {
    title: 'Who sees it and what we never do',
    lines: [
      'Only our own team can open student records, through a password-protected admin app.',
      'Your answers, family income included, are used only to suggest colleges and scholarships for you, and for our own analytics: our team counts them together, for example how many students fall in each income range, to improve the app.',
      'We never sell your details or give them to colleges or advertisers. The app has no ads and no tracking or analytics tools from other companies.',
    ],
  },
  {
    title: 'How long we keep it and how to delete it',
    lines: [
      'We keep your account until you ask us to delete it. Chats keep the last 200 messages.',
      '“Delete my data on this phone” in My profile clears this phone only. To delete what is on our server, message us on our WhatsApp number and we will delete your account.',
      'If you are under 18, please use the app with your parent’s or guardian’s OK.',
    ],
  },
];

export function Privacy() {
  return (
    <>
      <TopBar title="Privacy" back sub={`Updated ${PRIVACY_UPDATED}`} />
      <div className="page">
        <Card><p>This page says where each detail you give the app goes, and who gets it.</p><p className="muted small">{PRIVACY_CONTACT}</p></Card>
        {PRIVACY_SECTIONS.map((s) => (
          <Section key={s.title} title={s.title}>
            {s.lines.map((l) => <p key={l} className="muted small">{l}</p>)}
          </Section>
        ))}
        <button className="btn btn-soft btn-block" onClick={() => openExternal(PRIVACY_URL)}>Open this page on the web</button>
      </div>
    </>
  );
}
