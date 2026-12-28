// The family's yearly income: the ranges to tap, a typed figure in Indian commas, and both in words.
import { incomeRange } from './personalRules';
import type { Profile } from './types';

/** The saved figure for each range, and its name. */
export const INCOMES = [[100000, 'Under ₹1 lakh'], [250000, '₹1 to 2.5 lakh'], [450000, '₹2.5 to 4.5 lakh'], [800000, '₹4.5 to 8 lakh'], [1500000, 'Above ₹8 lakh']] as const;
/** The least a typed yearly figure can be, so a half-typed one is never saved. */
export const INCOME_MIN = 1000;
const MAX_DIGITS = 9;

export const incomeDigits = (text: string): string => text.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS);
/** "180000" as "1,80,000". */
export const withCommas = (digits: string): string => (digits ? Number(digits).toLocaleString('en-IN') : '');

/** Rupees in words: "₹90 thousand", "₹1.8 lakh", "₹1.25 crore". Says "about" where the words round it. */
export function moneyWords(n: number): string {
  const [unit, word] = n >= 1e7 ? [1e7, 'crore'] : n >= 1e5 ? [1e5, 'lakh'] : n >= 1000 ? [1000, 'thousand'] : [1, ''];
  const x = Math.round((n / unit) * 100) / 100;
  return `${Math.abs(x * unit - n) > 0.5 ? 'about ' : ''}₹${x.toLocaleString('en-IN', { maximumFractionDigits: 2 })}${word ? ` ${word}` : ''}`;
}

/** Whether the saved income is the family's own figure rather than a range. */
export const incomeTyped = (p: Profile): boolean => { const r = incomeRange(p); return !!r && r[0] === r[1]; };

/** The range the income falls in, picked or typed. */
export function incomeBand(p: Profile): (typeof INCOMES)[number] | undefined {
  if (p.incomeInr == null) return undefined;
  if (!incomeTyped(p)) return INCOMES.find(([v]) => v === p.incomeInr);
  const n = p.incomeInr;
  return n < 100000 ? INCOMES[0] : INCOMES.slice(1).find(([v]) => n <= v) ?? INCOMES[4];
}

/** The income as the student gave it: "₹1.8 lakh a year", "₹2.5 to 4.5 lakh". Null until given. */
export const incomeSaid = (p: Profile): string | null => (p.incomeInr == null ? null : incomeTyped(p) ? `${moneyWords(p.incomeInr)} a year` : incomeBand(p)?.[1] ?? null);

const exact = (p: Profile, v: boolean): Profile => (v || p.local?.incomeExact ? { ...p, local: { ...p.local, incomeExact: v || undefined } } : p);
export const pickIncome = (p: Profile, band: number): Profile => ({ ...exact(p, false), incomeInr: band });
export const typeIncome = (p: Profile, rupees: number): Profile => ({ ...exact(p, true), incomeInr: rupees });
export const clearIncome = (p: Profile): Profile => ({ ...exact(p, false), incomeInr: undefined });
