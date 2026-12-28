// The Alerts inbox keeps every alert the student got, wherever it went (Shourya, 18 Dec 2026):
// - date and news alerts the server sent on WhatsApp or as a website notification, and chat follow-ups
//   (server table student_inbox, read through /api/app-chat actions "alerts" and "alerts_read");
// - the phone reminders this app showed, at 9 AM the day before and on the day of each followed date
//   (syncReminders logs what it sets; once a reminder's time has passed it moves into the inbox);
// - counsellor announcements (lib/sync.ts fetchAnnouncements), as before.
// Newest first. Opening the inbox marks everything read, on this phone and on the server.
import type { Screen } from '../components/ui';
import { aiAlerts, aiAlertsRead, type AiAccount, type ServerAlert } from './ai';
import { screensForLink } from './applink';
import { getState, setState } from './store';
import type { AppState, InboxItem, ReminderLogItem } from './types';

/** The most messages the inbox keeps on the phone. */
export const INBOX_MAX = 300;

const byNewest = (a: InboxItem, b: InboxItem) => Date.parse(b.at) - Date.parse(a.at);

/** The inbox with these server alerts joined in: new ones added, read state taken from either side. Pure. */
export function mergeServerAlerts(inbox: InboxItem[], alerts: ServerAlert[], acct: string): InboxItem[] {
  const out = new Map(inbox.map((i) => [i.id, i]));
  for (const a of alerts) {
    const id = `srv-${a.id}`, had = out.get(id);
    if (had) { if (a.read && !had.read) out.set(id, { ...had, read: true }); continue; }
    out.set(id, {
      id, at: a.at, title: a.title, body: a.body, from: a.kind === 'followup' ? 'followup' : 'alert', read: a.read,
      ...(a.link ? { link: a.link } : {}), ...(a.app ? { app: a.app } : {}), via: a.via, srv: a.id, acct,
    });
  }
  return [...out.values()].sort(byNewest).slice(0, INBOX_MAX);
}

/** The accounts this phone holds: the alerts account and the chat account, without repeats. */
export function accountsOf(s: AppState): AiAccount[] {
  const out: AiAccount[] = [];
  for (const a of [s.account, s.ai]) if (a && typeof a === 'object' && a.id && a.token && !out.some((x) => x.id === a.id)) out.push(a);
  return out;
}

/** Brings the server's alerts into the inbox. Returns how many were new. No phone notification: they already arrived. */
export async function fetchServerAlerts(get: typeof aiAlerts = aiAlerts): Promise<number> {
  let added = 0;
  for (const acct of accountsOf(getState())) {
    const alerts = await get(acct);
    if (!alerts) continue;
    setState((x) => {
      const before = new Set(x.inbox.map((i) => i.id));
      const inbox = mergeServerAlerts(x.inbox, alerts, acct.id);
      added += inbox.filter((i) => !before.has(i.id)).length;
      return { ...x, inbox };
    });
  }
  return added;
}

/** Marks every inbox message read, and tells the server about its alerts so other phones show them read too. */
export async function markInboxRead(send: typeof aiAlertsRead = aiAlertsRead): Promise<void> {
  const s = getState();
  const unread = s.inbox.filter((i) => !i.read);
  if (!unread.length) return;
  setState((x) => ({ ...x, inbox: x.inbox.map((i) => (i.read ? i : { ...i, read: true })) }));
  for (const acct of accountsOf(s)) {
    const ids = unread.filter((i) => i.srv && i.acct === acct.id).map((i) => i.srv!);
    if (ids.length) await send(acct, ids).catch(() => false);
  }
}

/** Phone reminders whose time has passed move from the log into the inbox. Pure; returns the new state. */
export function harvestReminders(s: AppState, now = new Date()): AppState {
  const log = s.reminderLog ?? [];
  const shown = log.filter((r) => Date.parse(r.at) <= now.getTime());
  if (!shown.length) return s;
  const have = new Set(s.inbox.map((i) => i.id));
  const add: InboxItem[] = shown
    .map((r): InboxItem => ({
      id: `rem-${r.id}-${r.at.slice(0, 10)}`, at: r.at, title: r.title, body: r.body, from: 'reminder', via: ['app'], read: false,
      ...(r.url ? { link: r.url } : {}), ...(r.app ? { app: r.app } : {}),
    }))
    .filter((i) => !have.has(i.id));
  return { ...s, reminderLog: log.filter((r) => Date.parse(r.at) > now.getTime()), inbox: [...add, ...s.inbox].sort(byNewest).slice(0, INBOX_MAX) };
}

/** Records the reminders just set, after moving any that already showed into the inbox. */
export function logReminders(list: { id: number; title: string; body: string; at: Date; url?: string; exam?: string; scholarship?: number }[], now = new Date()) {
  setState((x) => {
    const h = harvestReminders(x, now);
    const log: ReminderLogItem[] = list.map((r) => ({
      id: r.id, title: r.title, body: r.body, at: r.at.toISOString(), ...(r.url ? { url: r.url } : {}), ...(r.exam ? { app: examPath(r.exam) } : r.scholarship ? { app: `scholarship/${b64(String(r.scholarship))}` } : {}),
    }));
    return { ...h, reminderLog: log };
  });
}

/** Moves reminders that have shown into the inbox (on launch and when the app comes back). */
export function harvestNow(now = new Date()) {
  const s = getState();
  if (!(s.reminderLog ?? []).some((r) => Date.parse(r.at) <= now.getTime())) return;
  setState((x) => harvestReminders(x, now));
}

/** The app path for an exam, as the server writes it: exam/<name in base64url>. */
export const examPath = (name: string): string => `exam/${b64(name.trim().slice(0, 160))}`;
function b64(text: string): string {
  let bin = '';
  new TextEncoder().encode(text).forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The screen an inbox message opens, marked as opened from the inbox so Back (or acting there) returns to it. */
export function screenFor(item: Pick<InboxItem, 'app'>): Screen | null {
  if (!item.app) return null;
  const stack = screensForLink(`https://app.invalid/app/${item.app}`);
  const last = stack?.[stack.length - 1];
  if (!last) return null;
  if (last.name === 'exam' || last.name === 'college') return { ...last, from: 'alerts' };
  if (last.name === 'scholarships' && last.scheme) return { ...last, from: 'alerts' };
  if (last.name === 'chat') return { name: 'chat', from: 'alerts' };
  return null; // Home, a list, or the Alerts screen itself: nothing more to open
}

/** The button's words for the screen a message opens. */
export function screenLabel(s: Screen): string {
  if (s.name === 'exam') return `See ${s.exam} in the app`;
  if (s.name === 'college') return 'See this college in the app';
  if (s.name === 'scholarships') return 'See this scholarship in the app';
  if (s.name === 'chat') return 'Open the chat';
  return 'Open in the app';
}

/** The tags under a message: where it was sent. */
export function viaTags(item: InboxItem): string[] {
  if (item.from === 'admin') return ['Counsellor'];
  if (item.from === 'reminder') return ['Phone reminder'];
  const names: Record<string, string> = { whatsapp: 'WhatsApp', website: 'Website', app: 'App' };
  return (item.via ?? []).map((v) => names[v]).filter(Boolean);
}
