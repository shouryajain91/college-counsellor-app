// Two or three colleges side by side: chance, closing, fees, salary, rank, seats and place, with the best in each row marked.
import { WomenSign } from '../components/WomenSign';
import { placeOf } from '../lib/format';
import { Check, Columns3, Lock, Plus, Search, X } from 'lucide-react';
import { Empty, Section, TopBar, useNav } from '../components/ui';
import { collegeById } from '../lib/data';
import { compareColleges, MAX_COMPARE } from '../lib/compare';
import { CollegeDifficulty } from '../components/ExamDifficulty';
import { toggleCompare } from '../lib/follow';
import { matchesCollege, shortName } from '../lib/names';
import { canUse } from '../lib/plan';
import { useStore } from '../lib/store';
import { streamPool } from './Colleges';
import { streamOf } from '../lib/streams';
import { useKept } from '../lib/visit';

export function Compare() {
  const nav = useNav();
  const s = useStore((x) => x);
  const p = s.profile!;
  const [q, setQ] = useKept('q', '');
  const picked = (s.compare ?? []).filter((id) => collegeById.has(id));
  const cols = picked.map((id) => collegeById.get(id)!);
  const predictorOn = canUse(s, 'predictor');
  const rows = cols.length >= 2 ? compareColleges(p, picked, predictorOn) : [];
  const full = picked.length >= MAX_COMPARE;
  const saved = s.shortlist.filter((id) => !picked.includes(id)).map((id) => collegeById.get(id)).filter((c) => c != null);
  const pool = q.trim().length >= 2 ? streamPool(streamOf(p)).filter((c) => !picked.includes(c.id) && matchesCollege(c, q)).slice(0, 6) : [];
  const add = (id: number) => { if (toggleCompare(id) === 'full') nav.toast('You can compare up to 3 colleges. Remove one first.'); };

  return (
    <>
      <TopBar title="Compare colleges" sub={cols.length ? `${cols.length} of ${MAX_COMPARE} picked` : 'Pick 2 or 3'} back />
      <div className="page">
        {cols.length > 0 && (
          <div className="chips">
            {cols.map((c) => (
              <button key={c.id} className="chip chip-on" aria-label={`Remove ${shortName(c)}`} onClick={() => toggleCompare(c.id)}>{shortName(c)} <X size={13} /></button>
            ))}
          </div>
        )}

        {cols.length < 2 && <Empty icon={<Columns3 size={28} />}>Pick {cols.length ? 'one or two more colleges' : 'two or three colleges'} from your shortlist or a search. You can also tap Compare on any college page.</Empty>}

        {cols.length >= 2 && <CollegeDifficulty profile={p} ids={cols.map((c) => c.id)} />}
        {rows.length > 0 && (
          <div className="table cmp-table" style={{ ['--cols' as string]: cols.length }}>
            <div className="tr th"><span /> {cols.map((c) => <span key={c.id}><button className="link" onClick={() => nav.push({ name: 'college', id: c.id })}>{shortName(c)}<WomenSign c={c} /></button></span>)}</div>
            {rows.map((r) => (
              <div className="tr" key={r.key}>
                <span><small>{r.label}</small></span>
                {r.cells.map((cell, i) => (
                  <span key={i} className={r.best.includes(i) ? 'cmp-best' : ''}>
                    {r.note === 'locked'
                      ? <button className="link small" onClick={() => nav.push({ name: 'paywall', reason: 'predictor' })}><Lock size={12} /> Premium</button>
                      : <>{cell}{r.best.includes(i) && <Check size={13} aria-label="Best" />}</>}
                  </span>
                ))}
              </div>
            ))}
          </div>
        )}
        {rows.length > 0 && <p className="fine">A tick marks the best in each row: the easiest closing, lowest fees, highest salary, best NIRF rank, most seats and nearest to you. Closing is last year's, for your category and branch.</p>}

        {!full && (
          <Section title="Add a college">
            {saved.length > 0 && (
              <div className="chips">{saved.map((c) => <button key={c.id} className="chip" onClick={() => add(c.id)}><Plus size={13} /> {shortName(c)}</button>)}</div>
            )}
            <div className="search-box"><Search size={16} /><input type="search" value={q} placeholder="Search a college" onChange={(e) => setQ(e.target.value)} /></div>
            {pool.map((c) => (
              <button key={c.id} className="card card-btn row-card" onClick={() => { add(c.id); setQ(''); }}>
                <div className="college-top"><strong>{shortName(c)}<WomenSign c={c} /></strong><Plus size={16} /></div>
                <small className="muted">{placeOf(c)}</small>
              </button>
            ))}
            {q.trim().length >= 2 && pool.length === 0 && <p className="muted small">No college in your stream matches "{q}".</p>}
          </Section>
        )}
      </div>
    </>
  );
}
