// The top card on Home for a student with no score: their own edge, or a date that shuts before their first result, or
// whatever Home showed before (lib/edge.ts). One card, one main button.
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { bySchool, earlyClose, edgesFor } from '../lib/edge';
import { fmtNum, fmtShort, sureTag } from '../lib/format';
import { useLiveStatus } from '../lib/live';
import { shortName } from '../lib/names';
import { jeeMainPercentile } from '../lib/scores';
import type { Profile } from '../lib/types';
import { useNav } from './ui';

export function YourEdge({ p, fallback }: { p: Profile; fallback: ReactNode }) {
  const nav = useNav(), { version } = useLiveStatus(), [n, setN] = useState(0);
  const list = useMemo(() => edgesFor(p), [p, version]), early = useMemo(() => (list.length ? null : earlyClose(p)), [p, version, list]); // eslint-disable-line react-hooks/exhaustive-deps
  if (early) {
    return (
      <section className="edge edge-date" aria-label="A date to know">
        <small>Before you wait for your result</small>
        <h2>The next {early.exam} form closes before your first result comes</h2>
        <dl><div><dt>Form closes</dt><dd>{fmtShort(early.close)}{sureTag(early.closeConf)}</dd></div><div><dt>First result</dt><dd>{fmtShort(early.result)}{sureTag(early.resultConf)}</dd></div></dl>
        <p>Fill it without waiting, and you keep your second try.</p>
        <button className="btn edge-go" onClick={() => nav.push({ name: 'exam', exam: early.exam })}>See {early.exam} dates <ArrowRight size={17} /></button>
      </section>
    );
  }
  if (!list.length) return <>{fallback}</>;
  const e = list[n % list.length], cat = p.category === 'OPEN' ? '' : `${p.category} `, own = cat && e.route.startsWith('JoSAA') ? `${cat}rank` : 'Rank'; // JoSAA ranks each category apart
  const you = `${cat}${e.girls ? 'girls' : 'students'} from ${e.c.state}`, aim = p.category === 'OPEN' && e.exam === 'JEE Main' ? jeeMainPercentile(e.mine) : null;
  return (
    <section className="edge" aria-label="Your edge">
      <small>Your edge</small>
      <h2>{shortName(e.c)} is easier for you to get into than for most</h2>
      <p className="edge-what">{own} of the last {e.branch} seat in {e.year}</p>
      <dl>
        <div className="edge-you"><dt>{you[0].toUpperCase() + you.slice(1)}, like you</dt><dd>{fmtNum(e.mine)}</dd><i style={{ width: '100%' }} /></div>
        <div><dt>{e.girls ? 'Seats open to all, for other states' : 'Students from other states'}</dt><dd>{fmtNum(e.others)}</dd><i style={{ width: `${Math.max(6, Math.round((e.others / e.mine) * 100))}%` }} /></div>
      </dl>
      <p>{bySchool(e.route) ? `Some seats are only for ${e.girls ? 'girls' : 'students'} who pass Class 12 in ${e.c.state}.` : `Some seats are only for ${e.girls ? 'girls' : 'students'} of ${e.c.state}.`}{aim ? ` ${fmtNum(e.mine)} is about ${aim.toFixed(1)} percentile in JEE Main.` : ` You get in through ${e.exam}.`}</p>
      <button className="btn edge-go" onClick={() => nav.push({ name: 'college', id: e.c.id })}>See how to get in <ArrowRight size={17} /></button>
      {list.length > 1 && <button className="link edge-more" onClick={() => setN(n + 1)}>Show another</button>}
    </section>
  );
}
