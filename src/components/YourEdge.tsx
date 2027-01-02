// The student's own edge, drawn: how late the last seat went to them, against students from other states (lib/edge.ts).
// It sits in the advice at the top of Home (components/Guide.tsx). One college gets its two bars; several with the same edge
// share one card, a line each, because the reason is the same for all of them (Shourya, 1 Jan 2027).
import { WomenSign } from './WomenSign';
import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { groupOf, rankWord, seatsWord, type Edge } from '../lib/edge';
import { fmtNum } from '../lib/format';
import { shortName } from '../lib/names';
import { jeeMainPercentile } from '../lib/scores';
import type { Profile } from '../lib/types';
import { useNav } from './ui';

const up = (t: string) => t[0].toUpperCase() + t.slice(1);
/** Four fit at a glance; with more, the first three and a tap for the rest. */
const shown = (n: number) => (n > 4 ? 3 : n);
export function YourEdge({ g, p }: { g: Edge[]; p: Profile }) {
  const nav = useNav(), [all, setAll] = useState(false), e = g[0], pct = p.category === 'OPEN' && e.exam === 'JEE Main' ? jeeMainPercentile(e.mine) : null;
  const how = `${seatsWord(g)}${g.length === 1 && pct ? ` ${fmtNum(e.mine)} is about ${pct.toFixed(1)} percentile in JEE Main.` : ` You get in through ${e.exam}.`}`;
  if (g.length > 1) {
    const sameYear = g.every((x) => x.year === e.year), words = new Set(g.map((x) => rankWord(x, p)));
    return (
      <div className="edge edge-many">
        <p>{how}</p>
        <div className="edge-cols" aria-hidden><span>{up(words.size === 1 ? rankWord(e, p) : 'rank')} of the last {e.branch} seat{sameYear ? `, ${e.year}` : ''}</span><b>You</b><span>Others</span></div>
        {(all ? g : g.slice(0, shown(g.length))).map((x) => (
          <button key={x.c.id} className="edge-row" onClick={() => nav.push({ name: 'college', id: x.c.id })} aria-label={`${shortName(x.c)}: ${rankWord(x, p)} ${fmtNum(x.mine)} for you, ${fmtNum(x.others)} for others. Open it`}>
            <span>{shortName(x.c)}<WomenSign c={x.c} /><ChevronRight size={14} />{(words.size > 1 || !sameYear) && <small>{[words.size > 1 ? up(rankWord(x, p)) : '', sameYear ? '' : x.year].filter(Boolean).join(', ')}</small>}</span><b>{fmtNum(x.mine)}</b><span>{fmtNum(x.others)}</span>
          </button>
        ))}
        {!all && g.length > shown(g.length) && <button className="gd-more" onClick={() => setAll(true)}>Show {g.length - shown(g.length)} more</button>}
      </div>
    );
  }
  return (
    <div className="edge">
      <p className="edge-what">{up(rankWord(e, p))} of the last {e.branch} seat in {e.year}</p>
      <dl>
        <div className="edge-you"><dt>{up(groupOf(e, p))}, like you</dt><dd>{fmtNum(e.mine)}</dd><i style={{ width: '100%' }} /></div>
        <div><dt>{e.girls ? 'Seats open to all, for other states' : 'Students from other states'}</dt><dd>{fmtNum(e.others)}</dd><i style={{ width: `${Math.max(6, Math.round((e.others / e.mine) * 100))}%` }} /></div>
      </dl>
      <p>{how}</p>
    </div>
  );
}
