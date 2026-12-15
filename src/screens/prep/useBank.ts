import { useEffect, useState } from 'react';
import { loadBank, peekBank, visiblePacks, type Bank } from '../../lib/prep/bank';
import { usePrep } from '../../lib/prep/store';

/** The questions of the packs this phone may show, loaded once prep opens. */
export function useBank(): { bank: Bank | null; error: boolean } {
  const imported = usePrep((s) => s.imported);
  const [bank, setBank] = useState<Bank | null>(() => peekBank());
  const [error, setError] = useState(false);
  const key = visiblePacks().map((p) => `${p.id}@${p.made}`).join('|');
  useEffect(() => {
    let live = true;
    loadBank().then((b) => { if (live) setBank(b); }, () => { if (live) setError(true); });
    return () => { live = false; };
  }, [key, imported]);
  return { bank, error };
}

export const pct = (x: number | null | undefined) => (x == null ? '–' : `${Math.round(x * 100)}%`);
