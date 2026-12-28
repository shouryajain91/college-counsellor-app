// The family income question, the same card wherever it is asked: a range to tap, or the exact amount to type. Either one
// is the whole answer, so it is never asked twice (Shourya's notes, 28 Dec).
import { useLayoutEffect, useRef, useState } from 'react';
import { clearIncome, INCOME_MIN, INCOMES, incomeBand, incomeDigits, incomeTyped, moneyWords, pickIncome, typeIncome, withCommas } from '../lib/income';
import type { Profile } from '../lib/types';

/** Where the answer goes, said under it. Keep in step with screens/Privacy.tsx. */
export const INCOME_USE = 'Used only to suggest scholarships and colleges for you, and for our own analytics. Never sold, and never given to colleges or advertisers. The AI counsellor reads it when you chat.';

/** `set` follows every tap and keystroke, for a sheet with its own Save. `onDone` gets the finished answer: a tap on a
 *  range, or the typed amount with its button. */
export function IncomeInput({ p, set, onDone }: { p: Profile; set?: (p: Profile) => void; onDone?: (p: Profile) => void }) {
  const [digits, setDigits] = useState(() => (incomeTyped(p) ? String(p.incomeInr) : ''));
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const v = Number(digits), ok = v >= INCOME_MIN;
  // The commas move as digits are added, so the cursor is put back after the same digit.
  useLayoutEffect(() => {
    const el = input.current, n = caret.current;
    caret.current = null;
    if (!el || n == null) return;
    let at = 0;
    for (let seen = 0; at < el.value.length && seen < n; at++) if (/\d/.test(el.value[at])) seen++;
    el.setSelectionRange(at, at);
  });
  const type = (text: string, pos: number | null) => {
    const d = incomeDigits(text);
    caret.current = pos == null || pos >= text.length ? null : incomeDigits(text.slice(0, pos)).length;
    setDigits(d);
    set?.(Number(d) >= INCOME_MIN ? typeIncome(p, Number(d)) : clearIncome(p));
  };
  const pick = (band: number) => { setDigits(''); (onDone ?? set)?.(pickIncome(p, band)); };
  const band = digits ? (ok ? incomeBand(typeIncome(p, v)) : undefined) : incomeTyped(p) ? undefined : incomeBand(p);
  return (
    <form className="sc-income" onSubmit={(e) => { e.preventDefault(); if (ok) onDone?.(typeIncome(p, v)); }}>
      <div className="sc-opts">
        {INCOMES.map(([b, label]) => <button key={b} type="button" className={`sc-opt${band?.[0] === b ? ' on' : ''}`} aria-pressed={band?.[0] === b} onClick={() => pick(b)}><strong>{label}</strong></button>)}
      </div>
      <label className="sc-inc-type"><small>Or type the exact amount for a year</small>
        <span className="sc-inc-row">
          <span className="sc-inc-box"><em>₹</em><input ref={input} inputMode="numeric" autoComplete="off" value={withCommas(digits)} placeholder="1,80,000" aria-label="Family income in a year, in rupees" onChange={(e) => type(e.target.value, e.target.selectionStart)} /></span>
          {onDone && <button type="submit" className="btn btn-primary pg-sheen" disabled={!ok}>Save</button>}
        </span>
      </label>
      {digits && <strong className="sc-inc-words" role="status">{moneyWords(v)} a year</strong>}
      <small className="sc-inc-use">{INCOME_USE}</small>
    </form>
  );
}
