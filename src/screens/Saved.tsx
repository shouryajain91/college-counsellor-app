// Your saved colleges and your exams in one place, with add and remove.
import { useState } from 'react';
import { BellRing, Columns3, Heart, ListOrdered, Plus, Search, Share2, X } from 'lucide-react';
import { openWhatsApp, payloadFor, shareText } from '../lib/share';
import { ChanceBadge, Chip, Empty, Section, TopBar, useNav } from '../components/ui';
import { collegeById } from '../lib/data';
import { toggleShortlist } from '../lib/follow';
import { shortName } from '../lib/names';
import { predictCollege } from '../lib/predict';
import { defaultStatus } from '../lib/scores';
import { setState, useStore } from '../lib/store';
import { streamInfo, streamOf } from '../lib/streams';

export function Saved() {
  const nav = useNav();
  const s = useStore((x) => x);
  const p = s.profile!;
  const [adding, setAdding] = useState(false);
  const colleges = s.shortlist.map((id) => collegeById.get(id)).filter((c) => c != null);
  const exams = Object.keys(p.scores);
  const info = streamInfo(streamOf(p));
  const removeExam = (e: string) => {
    setState((x) => {
      const scores = { ...x.profile!.scores };
      delete scores[e];
      return { ...x, profile: { ...x.profile!, scores } };
    });
    nav.toast(`Removed ${e}. Your matches are updated.`);
  };
  const addExam = (e: string) => {
    setState((x) => ({ ...x, profile: { ...x.profile!, scores: { ...x.profile!.scores, [e]: { status: defaultStatus(e) } } } }));
    nav.toast(`Added ${e}`);
  };

  return (
    <>
      <TopBar title="My colleges and exams" back />
      <div className="page">
        <Section title={`Shortlisted colleges (${colleges.length})`} action={<button className="link" onClick={() => nav.tab({ name: 'colleges', mode: 'explore' })}><Search size={14} /> Find more</button>}>
          {colleges.length === 0 && <Empty icon={<Heart size={28} />}>Tap the heart on any college to keep it here.</Empty>}
          {colleges.map((c) => {
            const pred = predictCollege(p, c.id);
            return (
              <div className="card saved-row" key={c.id}>
                <button className="saved-main" onClick={() => nav.push({ name: 'college', id: c.id })}>
                  <strong>{shortName(c)}</strong>
                  <small className="muted">{c.city}, {c.state}</small>
                </button>
                {pred && <ChanceBadge chance={pred.chance} />}
                <button className="icon-btn" aria-label={`Remove ${shortName(c)}`} onClick={() => { toggleShortlist(c.id); nav.toast(`Removed ${shortName(c)}`); }}><X size={18} /></button>
              </div>
            );
          })}
          {colleges.length > 0 && (
            <button className="btn btn-soft btn-block share-btn" onClick={() => openWhatsApp(shareText(payloadFor(s, { list: colleges, exams })))}><Share2 size={17} /> Share this list on WhatsApp</button>
          )}
          <div className="row-btns share-btn">
            <button className="btn btn-soft" onClick={() => nav.push({ name: 'compare' })}><Columns3 size={17} /> Compare</button>
            <button className="btn btn-soft" onClick={() => nav.push({ name: 'choices' })}><ListOrdered size={17} /> Choice list</button>
          </div>
        </Section>

        <Section title={`Your exams (${exams.length})`} action={<button className="link" onClick={() => setAdding(!adding)}><Plus size={14} /> {adding ? 'Done' : 'Add'}</button>}>
          {exams.map((e) => (
            <div className="card saved-row" key={e}>
              <button className="saved-main" onClick={() => nav.push({ name: 'exam', exam: e })}>
                <strong>{e}</strong>
                <small className="muted">{s.follows.exams.includes(e) ? <><BellRing size={12} /> Getting alerts</> : 'No alerts'}</small>
              </button>
              <button className="icon-btn" aria-label={`Remove ${e}`} onClick={() => removeExam(e)}><X size={18} /></button>
            </div>
          ))}
          {adding && info.groups.map(([g, list]) => {
            const rest = list.filter((e) => !exams.includes(e));
            if (!rest.length) return null;
            return (
              <div key={g}>
                <h3 className="group-label">{g}</h3>
                <div className="chips">{rest.map((e) => <Chip key={e} label={e} onClick={() => addExam(e)} />)}</div>
              </div>
            );
          })}
        </Section>
      </div>
    </>
  );
}
