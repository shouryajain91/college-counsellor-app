// "Affiliated colleges" on a university's page (Shourya, 29 Dec: for universities like GTU, show the affiliated
// colleges and their data). Each row opens that college's page; Back returns to the university.
import { WomenSign } from './WomenSign';
import { closedToViewer } from '../lib/women';
import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { loadAffiliates, type Affiliate } from '../lib/live';
import { Card, Section, useNav } from './ui';
import { useKept } from '../lib/visit';

const FIRST = 8;

export function Affiliates({ id, name }: { id: number; name: string }) {
  const [list, setList] = useState<Affiliate[] | null>(null);
  const [all, setAll] = useKept('affiliates-all', false);
  const nav = useNav();
  useEffect(() => {
    let live = true;
    setList(null);
    setAll(false);
    void loadAffiliates(id).then((l) => { if (live) setList(l.filter((a) => !closedToViewer({ id: a.id, name: a.n }))); });
    return () => { live = false; };
  }, [id]);
  if (!list?.length) return null;
  const gov = list.filter((a) => a.own && a.own !== 'Private').length;
  const shown = all ? list : list.slice(0, FIRST);
  return (
    <Section title={`Affiliated colleges (${list.length})`}>
      <p className="fine">{name} awards the degree at these colleges{gov ? `, ${gov} of them government or aided` : ''}. Tap one to see its courses, seats and fees.</p>
      <Card className="facts-card">
        {shown.map((a) => (
          <button key={a.id} className="fact-row affil-row" onClick={() => nav.push({ name: 'college', id: a.id })}>
            <span>{a.n}<WomenSign c={{ id: a.id, name: a.n }} />{a.city ? <small className="muted"> · {a.city}</small> : null}</span>
            <small className="muted">
              {[a.own && a.own !== 'Private' ? 'Government or aided' : 'Private',
                a.k ? `${a.k} course${a.k === 1 ? '' : 's'}` : null,
                a.s ? `${a.s.toLocaleString('en-IN')} seats` : null,
                a.f ? `from ₹${a.f.toLocaleString('en-IN')} a year` : null].filter(Boolean).join(' · ')}
            </small>
            <ChevronRight size={16} className="affil-go" />
          </button>
        ))}
        {list.length > FIRST && (
          <button className="btn btn-soft btn-block" onClick={() => setAll(!all)}>{all ? 'Show fewer colleges' : `Show all ${list.length} colleges`}</button>
        )}
      </Card>
    </Section>
  );
}
