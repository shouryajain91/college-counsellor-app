// How a college's fee is written for students: the amount, and how sure we are of it.
import type { College } from './types';

/** ₹1,628 under a lakh (AIIMS charges almost nothing), else ₹4.6L. */
export function feeAmount(lakh: number): string {
  if (lakh < 1) return `₹${Math.round(lakh * 100000).toLocaleString('en-IN')}`;
  return `₹${lakh.toLocaleString('en-IN', { maximumFractionDigits: 2 })}L`;
}

export const isEstimate = (c: Pick<College, 'feeConf'>) => c.feeConf === 'estimate';

/** The fee as a short chip: "₹4.6L fees", or "About ₹4.6L fees" when it is an estimate. Null when there is no fee. */
export function feeChip(c: Pick<College, 'fee4yLakh' | 'feeConf'>): string | null {
  if (c.fee4yLakh == null) return null;
  return `${isEstimate(c) ? 'About ' : ''}${feeAmount(c.fee4yLakh)} fees`;
}

/** Plain words for how sure the fee is, as students see them. */
export const FEE_CONF_LABEL = { official: 'Official', listed: 'Listed online', estimate: 'Estimate' } as const;

/** One line under the fee on a college page: where it comes from, or how the estimate was made. */
export function feeSourceLine(c: Pick<College, 'feeConf' | 'feeSrc' | 'feeNote'>): string | null {
  if (!c.feeConf) return null;
  if (c.feeConf === 'estimate') return c.feeNote ?? 'Estimated from similar colleges nearby. Check with the college.';
  const label = FEE_CONF_LABEL[c.feeConf];
  return c.feeSrc ? `${label}: ${c.feeSrc}` : label;
}

/** The fee in words for a sentence: "₹4.6 lakh", or "₹1,628" under a lakh. */
export function feeWords(lakh: number): string {
  if (lakh < 1) return feeAmount(lakh);
  return `₹${lakh.toLocaleString('en-IN', { maximumFractionDigits: 2 })} lakh`;
}

/** 4, 4.5, 5.5: course lengths as written. */
export const fmtYears = (y: number) => y.toLocaleString('en-IN', { maximumFractionDigits: 1 });
