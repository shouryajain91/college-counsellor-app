// Who runs a college, in words. The government's own college list says it for most (College.own); for the rest, what the
// app's older data says, or nothing.
import type { College, Owner } from './types';

const WORDS: Record<Owner, string> = { C: 'Central government', G: 'State government', S: 'Government or aided', A: 'Government-aided', P: 'Private', U: 'Private university' };
export const ownerWords = (c: College): string | null => (c.own ? WORDS[c.own] : c.ownership);
/** Run by the government. An aided college is run by a trust, so it isn't one. */
export const runByGovt = (c: College): boolean => (c.own ? 'CG'.includes(c.own) : c.ownership === 'Public/Government');
export const runPrivately = (c: College): boolean => (c.own ? 'PU'.includes(c.own) : c.ownership === 'Private' || c.kind === 'Private');
