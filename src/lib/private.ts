// Scholarship answers that stay on this phone (types.ts PhoneOnly). Every place that sends a profile anywhere goes through
// shareable(), so community, family and the other phone-only answers are never in what the server or the AI gets.
import type { Profile } from './types';

/** The profile as it may be sent: without the phone-only answers. */
export function shareable<T extends Profile | null | undefined>(p: T): T {
  if (!p || !('local' in p)) return p;
  const { local: _local, ...rest } = p;
  return rest as T;
}

/** A profile that came back from the server, with this phone's own answers put back. */
export function withLocal(incoming: Profile, here: Profile | null | undefined): Profile {
  const rest = shareable(incoming);
  return here?.local ? { ...rest, local: here.local } : rest;
}
