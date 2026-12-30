import { Card, Section, TopBar } from '../components/ui';
import { opensOffered } from '../lib/signals';
import { openExternal } from '../lib/sources';

/** The web copy of this page (college-finder/privacy.html), for the Play Store listing and for parents. */
export const PRIVACY_URL = 'https://college-finder-eosin.vercel.app/privacy.html';
export const PRIVACY_UPDATED = '30 December 2026';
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
      'Your name, profile, saved colleges, lists, ticks, practice answers and reminders stay on this phone.',
      'If you told an older version of the app your community or state list, family situation, sports level, awards, school board or Class 10 marks, those answers stay on this phone until you save them again.',
      'To show cutoffs and college facts, the app reads our college database (Supabase). Those requests carry your category and the exams you picked, but never your name or number.',
      'App updates download from our page on GitHub, which sees only the phone’s internet address.',
    ],
  },
  {
    title: 'Once you add your mobile number',
    lines: [
      'Our server (College Finder, run on Vercel, with data stored in Supabase) keeps your name, number and profile: class, stream, exams and ranks, home state, category, gender, class 12 marks, family income, budget and branches, and any scholarship answers you give (government school, hostel, defence or police family, disability, class 12 PCM marks, ration card, community or state list, family situation, sports level, awards, school board, Class 10 marks).',
      'It also keeps your counsellor chat (the last 200 messages), the exams, colleges and scholarships you follow, your alerts, and a copy of your saved colleges, lists, choices, test prep settings and practice answers, so you can move to a new phone.',
    ],
  },
  {
    title: 'Lists sorted for you',
    lines: [
      'To decide which colleges to show first, the app looks at the colleges you save, follow, compare, add to your choice list or apply to, and at your budget and plans after college, and at the places, kinds of college and branches you ask the counsellor about. WhatsApp and website chats count only after you confirm your number. Your category, family income, marks and scholarship answers are never used to guess what you like.',
      ...(opensOffered() ? ['If you say yes when the app asks, it also counts the places, kinds of college, branches and colleges you search for, the filters you pick, the college and exam pages you open, and what you tap on them: fees, scholarships, cutoffs, steps, the official site, sharing and full lists. We never keep the words you type or which scholarship you opened. It is kept on this phone for 90 days, and turning it off clears it.'] : []),
      'This is worked out on your phone and stays there. We don’t receive it, and neither does the AI. See it, correct it or turn it off in My profile, under “What we’ve noticed you like”.',
    ],
  },
  {
    title: 'The AI counsellor',
    lines: [
      'When you chat, your question, your recent chat and your profile, family income and category included, go to Anthropic, the company that makes the Claude AI, so it can write the answer. Your name and number are not sent, and neither are your community or state list, family situation, sports level, awards, school board and Class 10 marks.',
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
