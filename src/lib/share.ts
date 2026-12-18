// Share a college or a shortlist on WhatsApp, say from a parent to their child. The link opens a page on the
// college-finder website that shows what was shared, with a banner to get the app. Everything the page shows is
// carried in the link itself, so nothing about the student is stored anywhere, and no phone number goes in it.
import { nirfOf } from './nirf';
import { canUse } from './plan';
import { entryLine, placementsMatter } from './clusters';
import { collegeFacts } from './info';
import { fmtNum } from './format';
import { fullName, shortName } from './names';
import { predictCollege } from './predict';
import { streamOf } from './streams';
import { CHANCE_LABEL } from './why';
import type { AppState, College } from './types';

export const SHARE_PAGE = 'https://college-finder-eosin.vercel.app/share.html';

export interface SharedCollege { n: string; f?: string; p: string; k?: string; fee?: number; e?: string; s?: string; c?: string }
export interface SharePayload { v: 1; t: 'college' | 'list'; st: string; items: SharedCollege[]; ex?: string[] }

function item(c: College, s: AppState): SharedCollege {
  const p = s.profile!;
  const stream = streamOf(p);
  const facts = collegeFacts(c.id, stream);
  const stats: string[] = [];
  const nirf = nirfOf(c.id, stream);
  if (nirf) stats.push(nirf.label);
  if (placementsMatter(stream) && c.salaryLpa != null) stats.push(`${fmtNum(c.salaryLpa)} LPA median`);
  if (facts?.intake) stats.push(`${fmtNum(facts.intake)} seats a year`);
  const pred = canUse(s, 'predictor') ? predictCollege(p, c.id) : null;
  const short = shortName(c);
  return {
    n: short,
    ...(short !== fullName(c) ? { f: fullName(c) } : {}),
    p: `${c.city}, ${c.state}`,
    ...(c.kind !== 'Other' ? { k: c.kind } : {}),
    // An estimated fee stays in the app, where it is marked as one; a shared page shows only quoted fees.
    ...(c.fee4yLakh != null && c.feeConf !== 'estimate' ? { fee: c.fee4yLakh } : {}),
    ...(entryLine(c, p) ? { e: entryLine(c, p)! } : {}),
    ...(stats.length ? { s: stats.join(' · ') } : {}),
    ...(pred ? { c: `${CHANCE_LABEL[pred.chance]}${pred.expected ? ' (expected score)' : ''}` } : {}),
  };
}

export function payloadFor(s: AppState, what: { college: College } | { list: College[]; exams: string[] }): SharePayload {
  const st = streamOf(s.profile);
  if ('college' in what) return { v: 1, t: 'college', st, items: [item(what.college, s)] };
  return { v: 1, t: 'list', st, items: what.list.slice(0, 15).map((c) => item(c, s)), ...(what.exams.length ? { ex: what.exams.slice(0, 12) } : {}) };
}

/** Base64url of the payload's UTF-8 JSON. */
export function encodePayload(x: SharePayload): string {
  const bytes = new TextEncoder().encode(JSON.stringify(x));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePayload(d: string): SharePayload {
  const bin = atob(d.replace(/-/g, '+').replace(/_/g, '/'));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
}

export const shareUrl = (x: SharePayload) => `${SHARE_PAGE}?d=${encodePayload(x)}`;

export function shareText(x: SharePayload): string {
  const head = x.t === 'college'
    ? `Have a look at ${x.items[0].n} (${x.items[0].p}).`
    : `Here's our college shortlist: ${x.items.slice(0, 4).map((i) => i.n).join(', ')}${x.items.length > 4 ? ` and ${x.items.length - 4} more` : ''}.`;
  return `${head}\n${shareUrl(x)}`;
}

/** Opens WhatsApp with the message filled in. On the phone, a wa.me link opens the WhatsApp app; the person picks who gets it, or it opens the chat with `to` (digits with country code). */
export function openWhatsApp(text: string, to?: string) {
  const url = `https://wa.me/${to ? to.replace(/\D/g, '') : ''}?text=${encodeURIComponent(text)}`;
  if (typeof window === 'undefined') return url;
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  return url;
}
