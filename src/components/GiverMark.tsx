// Who gives a scholarship, told by its icon alone, so each one has to say it without a word (Shourya, 28 Dec: "icons have to be
// explicit"): a government building flying the Indian flag, a company's office tower, a hand giving a heart for a trust or
// charity, and a graduation cap for a college. The scholarship's own page has the words.
import { GraduationCap, HandHeart } from 'lucide-react';
import { isTrust } from '../lib/scholarships';
import type { Scholarship } from '../lib/types';

export type Giver = 'govt' | 'company' | 'trust' | 'college';
/** Those given by a trust, charity or family foundation. The rest of the "(company/trust)" ones are a company's, its own foundation included. */
const TRUSTS = new Set([212, 943, 1232, 1241, 1242, 1252, 1292, 1293, 1294, 1307, 1308, 1329, 1335, 1857]);
/** For ones added later, by the name. */
const TRUST_NAME = /\b(trust|charitable|memorial|society|mission)\b/i;
export const giverOf = (s: Scholarship): Giver => (s.level === 'college' ? 'college' : !isTrust(s) ? 'govt'
  : TRUSTS.has(s.id) || (s.id > 1857 && TRUST_NAME.test(s.name.replace(/\(company\/trust\)$/, ''))) ? 'trust' : 'company');
export const GIVER_WORD: Record<Giver, string> = { govt: 'Government', company: 'Company', trust: 'Trust or charity', college: 'College' };

const Parliament = () => (
  <svg viewBox="0 0 32 32" width="31" height="31" fill="currentColor" aria-hidden="true">
    <rect x="14.9" y="1" width="1.3" height="9.5" />
    <rect x="15.8" y="1" width="10.6" height="7.2" rx=".5" />
    <rect x="16.4" y="1.5" width="9.5" height="2.1" fill="#ff8a1f" />
    <circle cx="21.1" cy="4.6" r=".85" fill="#1c3f94" />
    <rect x="16.4" y="5.6" width="9.5" height="2.1" fill="#128a2c" />
    <path d="M9.2 15.4a6.8 6.3 0 0 1 13.6 0z" />
    <rect x="5.4" y="16.3" width="21.2" height="2.2" rx=".5" />
    <path d="M7 19.4h2.4v5.6H7zM11.9 19.4h2.4v5.6h-2.4zM17.7 19.4h2.4v5.6h-2.4zM22.6 19.4H25v5.6h-2.4z" />
    <rect x="4.6" y="25.9" width="22.8" height="1.9" rx=".4" /><rect x="3" y="28.6" width="26" height="2" rx=".5" />
  </svg>
);
const Office = () => (
  <svg viewBox="0 0 32 32" width="30" height="30" fill="currentColor" aria-hidden="true">
    <path fillRule="evenodd" d="M6 4.2C6 3.5 6.5 3 7.2 3h11.6c.7 0 1.2.5 1.2 1.2V29H6zM8.6 6.4v2.8h2.6V6.4zm6.2 0v2.8h2.6V6.4zM8.6 11.6v2.8h2.6v-2.8zm6.2 0v2.8h2.6v-2.8zM8.6 16.8v2.8h2.6v-2.8zm6.2 0v2.8h2.6v-2.8zM11 23.4V29h4v-5.6z" />
    <path fillRule="evenodd" opacity=".86" d="M21.2 12h5.6c.7 0 1.2.5 1.2 1.2V29h-6.8zM23.4 15v2.4h2.4V15zm0 5v2.4h2.4V20z" />
    <rect x="3.6" y="28.4" width="24.8" height="1.6" rx=".6" />
  </svg>
);

export function GiverMark({ g }: { g: Giver }) {
  return (
    <span className={`sch-ic gv gv-${g}`} role="img" aria-label={GIVER_WORD[g]}>
      {g === 'govt' ? <Parliament /> : g === 'company' ? <Office /> : g === 'trust' ? <HandHeart size={26} strokeWidth={2.1} aria-hidden="true" /> : <GraduationCap size={28} strokeWidth={2.1} aria-hidden="true" />}
    </span>
  );
}
