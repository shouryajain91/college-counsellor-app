import { useEffect, useRef, useState } from 'react';
import { ChevronRight, GraduationCap, SendHorizontal, Sparkles } from 'lucide-react';
import { ChanceBadge, LockCard, TopBar, useNav } from '../components/ui';
import { collegeById } from '../lib/data';
import { reply } from '../lib/chat';
import { fmtNum, uid } from '../lib/format';
import { canUse, consume, planStatus } from '../lib/plan';
import { predictCollege } from '../lib/predict';
import { getState, setState, useStore } from '../lib/store';
import type { Profile } from '../lib/types';

const STARTERS = ['Suggest colleges for me', 'Scholarships for me', 'Upcoming deadlines', 'JEE Main rank 20000, OBC, CSE under 15 lakh'];

export function Chat({ prompt }: { prompt?: string }) {
  const nav = useNav();
  const s = useStore((x) => x);
  const st = planStatus(s);
  const [text, setText] = useState(prompt ?? '');
  const [pending, setPending] = useState<Partial<Profile> | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const allowed = canUse(s, 'chat');
  const showChances = canUse(s, 'predictor');

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [s.chat.length]);

  const send = (raw: string) => {
    const msg = raw.trim();
    if (!msg) return;
    if (msg === 'Save these details' && pending) {
      setState((x) => ({ ...x, profile: { ...x.profile!, ...pending } }));
      setPending(null);
      nav.toast('Saved to your profile');
      return;
    }
    if (msg === 'Open my profile') { nav.push({ name: 'profile' }); return; }
    if (msg === 'See all scholarships') { nav.tab({ name: 'scholarships' }); return; }
    const alertFor = msg.match(/^Alert me for (.+)$/);
    if (alertFor) { nav.push({ name: 'exam', exam: alertFor[1] }); return; }
    if (!canUse(getState(), 'chat')) return;
    const r = reply(msg, getState().profile);
    if (r.learned && Object.keys(r.learned).length) setPending(r.learned);
    setState((x) => ({
      ...consume(x, 'chats'),
      chat: [...x.chat, { id: uid(), from: 'me' as const, text: msg }, { id: uid(), from: 'bot' as const, text: r.text, colleges: r.colleges, chips: r.chips }].slice(-60),
    }));
    setText('');
  };

  const last = s.chat[s.chat.length - 1];
  return (
    <>
      <TopBar title="Counsellor" sub="Answers from last year's data" right={s.chat.length ? <button className="link" onClick={() => setState((x) => ({ ...x, chat: [] }))}>Clear</button> : null} />
      <div className="page chat">
        {s.chat.length === 0 && (
          <div className="chat-intro">
            <div className="hero-badge"><GraduationCap size={28} /></div>
            <h2>Hi {s.profile?.name.split(' ')[0]}, I'm your counsellor</h2>
            <p className="muted">Tell me your exam, rank and what you want, and I'll suggest colleges. I can also find scholarships and exam dates.</p>
          </div>
        )}
        {s.chat.map((m) => (
          <div key={m.id} className={`msg ${m.from}`}>
            {m.from === 'bot' && <span className="bot-av"><GraduationCap size={16} /></span>}
            <div className={`bubble ${m.from}`}>
            <span className="pre">{m.text}</span>
            {m.colleges?.map((id) => {
              const c = collegeById.get(id);
              const p = s.profile ? predictCollege(s.profile, id) : null;
              return c ? (
                <button key={id} className="mini-college" onClick={() => nav.push({ name: 'college', id })}>
                  <span><strong>{c.name}</strong><small>{c.city}{c.fee4yLakh != null ? ` · ₹${fmtNum(c.fee4yLakh)}L` : ''}</small></span>
                  {showChances && p ? <ChanceBadge chance={p.chance} /> : <ChevronRight size={16} />}
                </button>
              ) : null;
            })}
            </div>
          </div>
        ))}
        {(last?.chips ?? (s.chat.length === 0 ? STARTERS : [])).length > 0 && (
          <div className="chips suggest">{(last?.chips ?? STARTERS).map((c) => <button key={c} className="chip" onClick={() => send(c)}><Sparkles size={13} />{c}</button>)}</div>
        )}
        {!allowed && <LockCard title="That's today's free chats" body={`The free plan includes ${s.settings.freeChatsPerDay} questions a day. Premium gives unlimited chat.`} reason="chat" />}
        <div ref={end} />
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={allowed ? 'Ask about colleges, exams or scholarships' : 'Free chats used up for today'} disabled={!allowed} />
        <button className="send" aria-label="Send" disabled={!allowed || !text.trim()}><SendHorizontal size={20} /></button>
      </form>
      {st.tier === 'free' && allowed && <p className="composer-note">{st.chatsLeft} free {st.chatsLeft === 1 ? 'question' : 'questions'} left today</p>}
    </>
  );
}
