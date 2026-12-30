// One chat history in the Counsellor chat (Dec 2026, Shourya: "App chat should have and show all chat history (app or
// whatsapp or web) of conversation between user and us.. it should be in chronological order and whatsapp & web chat
// marked with tags or background color").
// The phone keeps its own app chat (with college cards and buttons); the server keeps every channel. mergeChat puts
// the two together: the phone's messages as they are, the server's WhatsApp and website messages, and server app
// messages the phone doesn't have (written on another phone), all oldest first.
import type { ChatMsg } from './types';

export interface ServerMsg { role: 'user' | 'assistant'; text: string; via: 'app' | 'whatsapp' | 'web'; at: string; est?: boolean }

const t = (x?: string) => (x ? Date.parse(x) : NaN);

/** Server messages -> chat messages, checked, so a bad value never breaks the chat. */
export function fromServer(list: unknown): ChatMsg[] {
  if (!Array.isArray(list)) return [];
  return list.filter((m): m is ServerMsg => !!m && typeof m === 'object' && ((m as ServerMsg).role === 'user' || (m as ServerMsg).role === 'assistant')
    && typeof (m as ServerMsg).text === 'string' && typeof (m as ServerMsg).at === 'string' && !Number.isNaN(t((m as ServerMsg).at)))
    .slice(-1000)
    .map((m, i) => ({
      id: `s${i}-${t(m.at)}`, from: m.role === 'user' ? 'me' as const : 'bot' as const, text: m.text, at: m.at,
      ...(m.via === 'whatsapp' || m.via === 'web' ? { via: m.via } : {}), ...(m.est ? { est: true } : {}),
    }));
}

/** The chat to show: phone + server, oldest first, without what Clear hid. */
export function mergeChat(phone: ChatMsg[], server: ChatMsg[] = [], clearedAt?: string): ChatMsg[] {
  const key = (m: ChatMsg) => `${m.from}\u0000${m.text.trim()}`;
  // server app messages by text, in order, to find the phone's copies (and their times)
  const pool = new Map<string, ChatMsg[]>();
  for (const m of server) if (!m.via) { const k = key(m); pool.set(k, [...(pool.get(k) ?? []), m]); }
  const used = new Set<ChatMsg>();
  const mine = phone.map((m) => {
    const hit = m.at ? undefined : (pool.get(key(m)) ?? []).find((x) => !used.has(x));
    if (m.at) { const same = (pool.get(key(m)) ?? []).find((x) => !used.has(x) && Math.abs(t(x.at) - t(m.at)) < 120e3); if (same) used.add(same); }
    if (hit) used.add(hit);
    return { ...m, at: m.at ?? hit?.at };
  });
  // phone messages with no time: just after the one before them; none before: at the end (the newest)
  const lastServer = Math.max(0, ...server.map((m) => t(m.at)).filter(Number.isFinite));
  let prev = NaN;
  const firstKnown = mine.findIndex((m) => m.at);
  const placed = mine.map((m, i) => {
    let at = t(m.at);
    if (Number.isNaN(at)) at = Number.isFinite(prev) ? prev + 1 : firstKnown > i ? t(mine[firstKnown].at) - (firstKnown - i) : lastServer + 1 + i;
    prev = at;
    return { m, at, side: 0, i };
  });
  const others = server.filter((m) => !used.has(m)).map((m, i) => ({ m, at: t(m.at), side: 1, i }));
  const cut = clearedAt ? t(clearedAt) : NaN;
  return [...others, ...placed]
    .filter((x) => !(x.at <= cut))
    .sort((a, b) => a.at - b.at || a.side - b.side || a.i - b.i)
    .map((x) => x.m);
}

/** A short day line for the chat ("Today", "Yesterday", "16 Dec"), or null when it is the same day as the message before. */
export function dayLine(at: string | undefined, before: string | undefined, now = new Date()): string | null {
  if (!at) return null;
  const d = new Date(at), p = before ? new Date(before) : null;
  const day = (x: Date) => x.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
  if (p && day(p) === day(d)) return null;
  if (day(d) === day(now)) return 'Today';
  if (day(d) === day(new Date(now.getTime() - 864e5))) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}
