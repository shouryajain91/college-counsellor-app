// The student's own edge, drawn: how late the last seat went to them, against students from other states (lib/edge.ts).
// It sits in the advice at the top of Home (components/Guide.tsx), which says the college's name.
import { bySchool, groupOf, rankWord, type Edge } from '../lib/edge';
import { fmtNum } from '../lib/format';
import { jeeMainPercentile } from '../lib/scores';
import type { Profile } from '../lib/types';

const up = (t: string) => t[0].toUpperCase() + t.slice(1);
export function YourEdge({ e, p }: { e: Edge; p: Profile }) {
  const who = e.girls ? 'girls' : 'students', pct = p.category === 'OPEN' && e.exam === 'JEE Main' ? jeeMainPercentile(e.mine) : null;
  return (
    <div className="edge">
      <p className="edge-what">{up(rankWord(e, p))} of the last {e.branch} seat in {e.year}</p>
      <dl>
        <div className="edge-you"><dt>{up(groupOf(e, p))}, like you</dt><dd>{fmtNum(e.mine)}</dd><i style={{ width: '100%' }} /></div>
        <div><dt>{e.girls ? 'Seats open to all, for other states' : 'Students from other states'}</dt><dd>{fmtNum(e.others)}</dd><i style={{ width: `${Math.max(6, Math.round((e.others / e.mine) * 100))}%` }} /></div>
      </dl>
      <p>{bySchool(e.route) ? `Some seats are only for ${who} who pass Class 12 in ${e.c.state}.` : `Some seats are only for ${who} of ${e.c.state}.`}{pct ? ` ${fmtNum(e.mine)} is about ${pct.toFixed(1)} percentile in JEE Main.` : ` You get in through ${e.exam}.`}</p>
    </div>
  );
}
