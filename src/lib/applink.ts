import type { Screen } from '../components/ui';
import { data } from './data';
import { namesOf } from './sections';

/**
 * Links in WhatsApp messages look like https://<site>/app/<screen>[/<name>], where <name> is the exam or college
 * name (or a scholarship's id) in base64url (the server's lib/app-links.mjs). Android opens them in the app; this turns one into the
 * screens to show, with the tab first so Back goes somewhere sensible. Anything unknown opens Home.
 */
const ROOT_TABS = new Set(['home', 'exams', 'scholarships', 'alerts', 'chat', 'shortlist', 'choices']);

function fromBase64Url(s: string): string {
  try {
    const b = s.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))).trim();
  } catch { return ''; }
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** The screens a link opens, or null when it isn't one of our app links. */
export function screensForLink(url: string, prepShown = false): Screen[] | null {
  let path: string;
  try { path = new URL(url).pathname; } catch { return null; }
  const m = /^\/app(?:\/([a-z]+))?(?:\/([A-Za-z0-9_-]+))?\/?$/.exec(path);
  if (!m) return null;
  const screen = m[1] ?? '';
  const name = m[2] ? fromBase64Url(m[2]) : '';
  if (screen === 'exam') {
    const e = name && data.exams.find((x) => norm(x.name) === norm(name));
    return e ? [{ name: 'exams' }, { name: 'exam', exam: e.name }] : [{ name: 'exams' }];
  }
  if (screen === 'college') {
    const c = name && (data.colleges.find((x) => norm(x.name) === norm(name)) ?? data.colleges.find((x) => namesOf(x.id).some((n) => norm(n) === norm(name))));
    return c ? [{ name: 'colleges', mode: 'foryou' }, { name: 'college', id: c.id }] : [{ name: 'colleges', mode: 'foryou' }];
  }
  if (screen === 'scholarship') { // by its id
    const id = Number(name), x = /^\d+$/.test(name) && data.scholarships.find((y) => y.id === id);
    return x ? [{ name: 'scholarships', scheme: x.id }] : [{ name: 'scholarships' }];
  }
  if (screen === 'colleges') return [{ name: 'colleges', mode: 'foryou' }];
  if (screen === 'domicile') return [{ name: 'home' }, { name: 'domicile' }];
  if (screen === 'prep') return prepShown ? [{ name: 'home' }, { name: 'prep', from: 'home' }] : [{ name: 'home' }];
  if (ROOT_TABS.has(screen)) return [{ name: screen } as Screen];
  return [{ name: 'home' }];
}
