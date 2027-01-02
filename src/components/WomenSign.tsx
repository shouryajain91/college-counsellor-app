// The gender sign beside a college that admits only women (Shourya, 2 Jan 2027). Drawn here, so no phone turns it into an emoji.
import { womenOnly } from '../lib/women';
import type { College } from '../lib/types';

const Venus = () => <svg viewBox="0 0 12 16" width="9" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="6" cy="5" r="3.9" /><path d="M6 9v6M3.4 12.2h5.2" /></svg>;
/** The sign alone in lists, and with its meaning in words on the college's own page. */
export function WomenSign({ c, words }: { c: Pick<College, 'id' | 'name'>; words?: boolean }) {
  if (!womenOnly(c)) return null;
  return words
    ? <span className="women-sign ws-words"><Venus /> Only for women</span>
    : <span className="women-sign" role="img" aria-label="Only for women" title="Only for women"><Venus /></span>;
}
