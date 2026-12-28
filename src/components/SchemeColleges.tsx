// The colleges a scholarship works at, on its sheet: a count for the student's state and stream, a few by name with the
// student's own first, and the whole list to search.
import { useMemo, useState } from 'react';
import { Check, ChevronRight, CircleHelp, School, Search, X } from 'lucide-react';
import { givenAt, type CoveredCollege, type CoverSummary } from '../lib/covers';
import { placeOf } from '../lib/format';
import { matchesCollege, shortName } from '../lib/names';
import type { College, Scholarship } from '../lib/types';
import { Empty, Sheet } from './ui';

const FIT = { yes: 'Covered', no: 'Not covered', ask: 'Ask the college' } as const;
const TAG = { list: 'On your list', reach: 'Within your reach' } as const;

function Row({ x, onCollege }: { x: CoveredCollege; onCollege?: (id: number) => void }) {
  const body = (
    <>
      <span className={`sg-ic f-${x.fit}`}>{x.fit === 'yes' ? <Check size={14} strokeWidth={3} /> : x.fit === 'no' ? <X size={14} strokeWidth={3} /> : <CircleHelp size={14} />}</span>
      <span className="sg-name"><strong>{shortName(x.c)}</strong><small>{[x.tag ? TAG[x.tag] : null, placeOf(x.c)].filter(Boolean).join(' · ')}</small></span>
      <em className={`sg-fit f-${x.fit}`}>{FIT[x.fit]}</em>
      {onCollege && <ChevronRight size={16} className="sg-go" />}
    </>
  );
  return onCollege ? <button type="button" className="sg-row" onClick={() => onCollege(x.c.id)}>{body}</button> : <div className="sg-row">{body}</div>;
}

/** The count, what to check, and up to six colleges by name. */
export function CoverList({ v, onAll, onCollege }: { v: CoverSummary; onAll: () => void; onCollege?: (id: number) => void }) {
  return (
    <div className="sg">
      <div className="sg-head"><School size={18} /><strong>{v.head}</strong></div>
      {v.more.length > 0 && <p className="sg-more">{v.more.join(' ')}</p>}
      {v.examples.map((x) => <Row key={x.c.id} x={x} onCollege={onCollege} />)}
      {v.all.length > v.examples.length && <button type="button" className="btn btn-soft btn-block" onClick={onAll}>See all {v.all.length.toLocaleString('en-IN')} colleges</button>}
    </div>
  );
}

/** A college's own scholarship: the college it is given at. */
export function GivenAt({ s, onCollege }: { s: Scholarship; onCollege?: (id: number) => void }) {
  const at = givenAt(s);
  if (!at.length) return null;
  return <><h3 className="aid-sheet-h">Which college gives it</h3><div className="sg">{at.slice(0, 6).map((c: College) => <Row key={c.id} x={{ c, fit: 'yes' }} onCollege={onCollege} />)}</div></>;
}

const PAGE = 30;
/** Every college it covers in the student's stream, over the scholarship's own sheet, and closing back to it. */
export function CoverSheet({ s, v, onClose, onCollege }: { s: Scholarship; v: CoverSummary; onClose: () => void; onCollege?: (id: number) => void }) {
  const [q, setQ] = useState('');
  const [n, setN] = useState(PAGE);
  const rows = useMemo(() => (q.trim().length < 2 ? v.all : v.all.filter((x) => matchesCollege(x.c, q) || x.c.state.toLowerCase().startsWith(q.trim().toLowerCase()))), [q, v]);
  return (
    <Sheet open onClose={onClose} title="Colleges it covers" footer={<button className="btn btn-primary btn-block" onClick={onClose}>Back to the scholarship</button>}>
      <div className="search-box"><Search size={18} /><input value={q} placeholder="A college, city or state" aria-label="Find a college it covers" onChange={(e) => { setQ(e.target.value); setN(PAGE); }} /></div>
      <p className="sg-more">{s.name.replace(/ \(company\/trust\)$/, '')}. {rows.length.toLocaleString('en-IN')} college{rows.length === 1 ? '' : 's'}{v.here && v.here < v.all.length && !q ? ', your state first' : ''}.</p>
      <div className="sg">
        {rows.slice(0, n).map((x) => <Row key={x.c.id} x={x} onCollege={onCollege} />)}
        {rows.length > n && <button type="button" className="btn btn-soft btn-block" onClick={() => setN(n + PAGE * 2)}>Show more</button>}
        {!rows.length && <Empty icon={<Search size={28} />}>No college it covers matches "{q}".</Empty>}
      </div>
    </Sheet>
  );
}
