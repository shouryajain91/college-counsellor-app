import { useMemo, useState } from 'react';
import { BadgeIndianRupee, ChevronDown, ChevronRight, CircleCheck, CircleHelp, Landmark, School, Wallet } from 'lucide-react';
import { Badge, Card, Chip, Empty, LockCard, TopBar, useNav } from '../components/ui';
import { collegeById, data } from '../lib/data';
import { predictAll } from '../lib/predict';
import { canUse } from '../lib/plan';
import { describeTier, fitsStream, myScholarships, type Verdict } from '../lib/scholarships';
import { useStore } from '../lib/store';
import type { Scholarship } from '../lib/types';
import { EditSheet } from '../components/EditSheet';
import { extraQuestionsFor } from './Profile';
import { costAfterAid, QUESTION_FOR_FIELD, rupees } from '../lib/aid';
import { checkCond } from '../lib/scholarships';
import { shortName } from '../lib/names';
import { hostOf, openExternal } from '../lib/sources';
import type { Question } from './questions';

const TONE: Record<Verdict, 'green' | 'amber' | 'gray'> = { Eligible: 'green', Possibly: 'amber', 'Not eligible': 'gray' };
const LEVEL: Record<Scholarship['level'], string> = { central: 'Central', state: 'State', college: 'College' };
const LEVEL_IC = { central: <Landmark size={18} />, state: <BadgeIndianRupee size={18} />, college: <School size={18} /> };

const collegeOf = (x: Scholarship) => (x.level === 'college' && x.college_ids?.length ? collegeById.get(x.college_ids[0])?.name ?? null : null);

/** Which colleges a scheme covers and its official notice, labelled when the page isn't official. */
function SchemeLinks({ s }: { s: Scholarship }) {
  const url = s.cover?.url ?? s.url;
  const official = s.cover?.url ? s.cover.urlOfficial !== false : true;
  if (!url && !s.cover) return null;
  return (
    <>
      {s.cover && <small className="muted sch-cover">Which colleges: {s.cover.who}{s.cover.notWho ? ` Not covered: ${s.cover.notWho}` : ''}</small>}
      {url && <button className="link small" onClick={(e) => { e.stopPropagation(); openExternal(url); }}>{official ? `Open the official notice (${hostOf(url)})` : `Open ${hostOf(url)} (not the official notice)`}</button>}
    </>
  );
}

export function Scholarships({ from }: { from?: 'chat' } = {}) {
  const nav = useNav();
  const s = useStore((x) => x);
  const p = s.profile!;
  const [tab, setTab] = useState<'mine' | 'all'>('mine');
  const [level, setLevel] = useState<'all' | Scholarship['level']>('all');
  const [open, setOpen] = useState<number | null>(null);
  const unlocked = canUse(s, 'scholarshipPredictor');
  const fits = (x: Scholarship) => fitsStream(x, p);
  // A college's own scheme only counts for the student when that college is on their list or within reach.
  const mine = useMemo(() => myScholarships(p, s, predictAll(p).filter((x) => x.chance !== 'Unlikely').map((x) => x.college.id)), [p, s.shortlist, s.follows.colleges]);
  const [editing, setEditing] = useState<Question | null>(null);
  // Ask only what a "check a detail" scheme is waiting on, income and marks first.
  const waiting = new Set(mine.filter((r) => r.verdict === 'Possibly' && r.best).flatMap((r) => r.best!.tier.conds.filter((c) => checkCond(c, p).ok === null).map((c) => QUESTION_FOR_FIELD[c[0]]).filter(Boolean)));
  const asks = extraQuestionsFor(p).filter((q) => (q.id === 'income' && !p.incomeInr) || (q.id === 'marks' && p.class12Pct == null) || waiting.has(q.id)).slice(0, 3);
  // What each of the student's colleges costs once scholarships come off, cheapest first.
  const costs = useMemo(() => [...new Set([...s.shortlist, ...s.follows.colleges])]
    .map((id) => collegeById.get(id)).filter((c): c is NonNullable<typeof c> => !!c)
    .map((c) => ({ c, v: costAfterAid(c, p) }))
    .filter((x) => x.v.fee != null)
    .sort((a, b) => a.v.afterLikely! - b.v.afterLikely!), [p, s.shortlist, s.follows.colleges]);
  const eligible = mine.filter((r) => r.verdict === 'Eligible').length;

  return (
    <>
      <TopBar title="Scholarships" back={from === 'chat'} />
      <div className="page">
        <div className="seg">
          <button className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>For me</button>
          <button className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>Browse all</button>
        </div>

        {tab === 'mine' && (!unlocked ? (
          <LockCard title="Find scholarships you qualify for" body={`Premium checks all ${data.scholarships.length} schemes against your marks, income, category and state. You can still browse every scheme for free.`} reason="scholarshipPredictor" />
        ) : (
          <>
            <div className="hero-stat static">
              <div>
                <small>Scholarships for you</small>
                <strong>{eligible}</strong>
                <span>you qualify for, and {mine.length - eligible} more need a detail checked</span>
              </div>
              <Wallet size={26} />
            </div>
            {asks.map((q) => (
              <button key={q.id} className="ask-card" onClick={() => setEditing(q)}>
                <span className="ask-ic"><CircleHelp size={20} /></span>
                <span><strong>{q.title(p)}</strong><small>{q.why(p)}</small></span>
                <ChevronRight size={18} />
              </button>
            ))}
            {costs.length > 0 && (
              <div className="aid-list">
                <div className="aid-cost-head"><Wallet size={16} /> <strong>Your colleges, after scholarships</strong></div>
                {costs.slice(0, 6).map(({ c, v }) => (
                  <button key={c.id} className="aid-list-row" onClick={() => nav.push({ name: 'college', id: c.id })}>
                    <span><strong>{shortName(c)}</strong><small>{v.lines.filter((l) => l.counted && !l.replaced).map((l) => l.s.name.replace(/ \(company\/trust\)$/, '')).join(' + ') || 'No scholarship found for you yet'}</small></span>
                    <span className="aid-list-nums">{v.afterLikely! < v.fee! && <s>{rupees(v.fee!)}</s>}<strong>{rupees(v.afterLikely!)}</strong></span>
                    <ChevronRight size={16} />
                  </button>
                ))}
                <small className="muted">Course fee minus the scholarships that are sure or likely for you. Tap a college to see which.</small>
              </div>
            )}
            {mine.length === 0 && <Empty icon={<Wallet size={28} />}>No matches yet. The details above help us find more.</Empty>}
            {mine.map((r) => (
              <Card key={r.s.id} className="sch" onClick={() => setOpen(open === r.s.id ? null : r.s.id)}>
                <div className="sch-head">
                  <span className={`sch-ic l-${r.s.level}`}>{LEVEL_IC[r.s.level]}</span>
                  <div className="sch-text">
                    <strong>{r.s.name}</strong>
                    {r.best && <span className="sch-amount">{describeTier(r.best.tier)}</span>}
                    {collegeOf(r.s) && <small className="muted">At {collegeOf(r.s)}</small>}
                  </div>
                  <ChevronDown size={18} className={`caret ${open === r.s.id ? 'up' : ''}`} />
                </div>
                <div className="sch-foot">
                  <Badge tone={TONE[r.verdict]}>{r.verdict === 'Eligible' ? <><CircleCheck size={12} /> You qualify</> : 'Check a detail'}</Badge>
                  {r.best && r.best.unknowns.length > 0 && <small className="muted">To check: {r.best.unknowns.join("; ")}</small>}
                </div>
                {open === r.s.id && <SchemeLinks s={r.s} />}
                {open === r.s.id && r.tiers.map((t, i) => (
                  <div className="tier" key={i}>
                    <div className="college-top"><span>{t.tier.label}</span><Badge tone={TONE[t.verdict]}>{t.verdict}</Badge></div>
                    <small>{describeTier(t.tier)}</small>
                    {t.reasons.length > 0 && <small className="muted">{t.reasons.join('; ')}</small>}
                  </div>
                ))}
              </Card>
            ))}
          </>
        ))}

        {tab === 'all' && (
          <>
            <div className="chips scroll">
              {(['all', 'central', 'state', 'college'] as const).map((l) => <Chip key={l} label={l === 'all' ? 'All' : LEVEL[l]} active={level === l} onClick={() => setLevel(l)} />)}
            </div>
            {data.scholarships.filter(fits).filter((x) => level === 'all' || x.level === level).map((x) => (
              <Card key={x.id} className="sch" onClick={() => setOpen(open === x.id ? null : x.id)}>
                <div className="sch-head">
                  <span className={`sch-ic l-${x.level}`}>{LEVEL_IC[x.level]}</span>
                  <div className="sch-text">
                    <strong>{x.name.replace(/ \(company\/trust\)$/, '')}</strong>
                    <span className="sch-amount">{describeTier(x.tiers[0])}{x.tiers.length > 1 ? ` and ${x.tiers.length - 1} more levels` : ''}</span>
                    {collegeOf(x) && <small className="muted">At {collegeOf(x)}</small>}
                  </div>
                  <Badge>{x.state ?? (x.name.endsWith('(company/trust)') ? 'Company or trust' : LEVEL[x.level])}</Badge>
                </div>
                {open === x.id && <SchemeLinks s={x} />}
                {open === x.id && x.tiers.map((t, i) => (
                  <div className="tier" key={i}>
                    <span>{t.label}: {describeTier(t)}</span>
                    {t.conds.filter((c) => c[4]).map((c, j) => <small key={j} className="muted">• {c[4]}</small>)}
                  </div>
                ))}
              </Card>
            ))}
          </>
        )}
        <EditSheet q={editing} onClose={() => setEditing(null)} onSaved={() => nav.toast('Updated your scholarship matches')} />
        <p className="fine">Always check the official scheme page before applying. Amounts and rules can change each year.</p>
      </div>
    </>
  );
}
