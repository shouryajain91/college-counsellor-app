import { useEffect, useRef, useState } from 'react';
import { ChevronRight, GraduationCap, SendHorizontal, Sparkles } from 'lucide-react';
import { ChanceBadge, LockCard, TopBar, useNav } from '../components/ui';
import { collegeById } from '../lib/data';
import { reply, starters } from '../lib/chat';
import { aiAsk, aiClear, aiReady, aiSignUp } from '../lib/ai';
import { fmtNum, uid } from '../lib/format';
import { canUse, consume, planStatus } from '../lib/plan';
import { predictCollege } from '../lib/predict';
import { getState, setState, useStore } from '../lib/store';
import type { ChatMsg, Profile } from '../lib/types';


export function Chat({ prompt }: { prompt?: string }) {
  const nav = useNav();
  const s = useStore((x) => x);
  const st = planStatus(s);
  const [text, setText] = useState(prompt ?? '');
  const [pending, setPending] = useState<Partial<Profile> | null>(null);
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mobile, setMobile] = useState(s.profile?.phone ?? '');
  const [signing, setSigning] = useState(false);
  const [signErr, setSignErr] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const allowed = canUse(s, 'chat');
  const showChances = canUse(s, 'predictor');
  const STARTERS = starters(s.profile);

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [s.chat.length, busy]);
  useEffect(() => { let on = true; aiReady().then((r) => on && setAi(r)); return () => { on = false; }; }, []);
  const acct = typeof s.ai === 'object' ? s.ai : null;
  const offerAi = ai && !s.ai && !!s.profile;

  const signUp = async () => {
    setSigning(true); setSignErr('');
    const r = await aiSignUp(s.profile?.name ?? '', mobile);
    setSigning(false);
    if (typeof r === 'string') { setSignErr(r); return; }
    setState((x) => ({ ...x, ai: r, profile: x.profile ? { ...x.profile, phone: r.phone } : x.profile }));
    nav.toast('AI answers are on');
  };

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
    if (!canUse(getState(), 'chat') || busy) return;
    const local = (): ChatMsg => {
      const r = reply(msg, getState().profile, { shown: getState().chat.slice(-12).flatMap((m) => m.colleges ?? []) });
      if (r.learned && Object.keys(r.learned).length) setPending(r.learned);
      return { id: uid(), from: 'bot', text: r.text, colleges: r.colleges, chips: r.chips };
    };
    const add = (bot: ChatMsg[]) => setState((x) => ({ ...x, chat: [...x.chat, ...bot].slice(-60) }));
    setState((x) => ({ ...consume(x, 'chats'), chat: [...x.chat, { id: uid(), from: 'me' as const, text: msg }].slice(-60) }));
    setText('');
    if (!(ai && acct)) { add([local()]); return; }
    // AI answer from the college-finder server; the app's own answer when AI is off, over a limit or unreachable
    setBusy(true);
    aiAsk(acct, msg, getState().profile).then((a) => {
      setBusy(false);
      if (a.kind === 'ok') add([{ id: uid(), from: 'bot', text: a.text, chips: a.chips.length ? a.chips : undefined }]);
      else if (a.kind === 'limited') { add([{ id: uid(), from: 'bot', text: a.text }, local()]); setAi(false); }
      else { if (a.kind === 'signup') setState((x) => ({ ...x, ai: undefined })); add([local()]); }
    });
  };

  const last = s.chat[s.chat.length - 1];
  return (
    <>
      <TopBar title="Counsellor" sub={ai && acct ? 'AI answers from last year\'s data' : "Answers from last year's data"} right={s.chat.length ? <button className="link" onClick={() => { if (acct) aiClear(acct); setState((x) => ({ ...x, chat: [] })); }}>Clear</button> : null} />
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
        {offerAi && (
          <div className="card ai-offer">
            <strong>Get AI answers</strong>
            <p className="muted">Your counsellor can answer in its own words. To turn this on, add your mobile number. Your name, mobile, profile and questions then go to the College Finder server, which uses Claude to answer.</p>
            <input className="big-input" inputMode="tel" placeholder="10-digit mobile number" value={mobile} onChange={(e) => setMobile(e.target.value)} />
            {signErr && <p className="err">{signErr}</p>}
            <div className="row-btns">
              <button className="btn btn-primary" disabled={signing} onClick={signUp}>{signing ? 'Turning on…' : 'Turn on'}</button>
              <button className="btn btn-ghost" onClick={() => setState((x) => ({ ...x, ai: 'skip' }))}>Not now</button>
            </div>
          </div>
        )}
        {busy && <div className="msg bot"><span className="bot-av"><GraduationCap size={16} /></span><div className="bubble bot"><span className="muted">Thinking…</span></div></div>}
        {!busy && (last?.chips ?? (s.chat.length === 0 ? STARTERS : [])).length > 0 && (
          <div className="chips suggest">{(last?.chips ?? STARTERS).map((c) => <button key={c} className="chip" onClick={() => send(c)}><Sparkles size={13} />{c}</button>)}</div>
        )}
        {!allowed && <LockCard title="That's today's free chats" body={`The free plan includes ${s.settings.freeChatsPerDay} questions a day. Premium gives unlimited chat.`} reason="chat" />}
        <div ref={end} />
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={allowed ? 'Ask about colleges, exams or scholarships' : 'Free chats used up for today'} disabled={!allowed} />
        <button className="send" aria-label="Send" disabled={!allowed || busy || !text.trim()}><SendHorizontal size={20} /></button>
      </form>
      {st.tier === 'free' && allowed && <p className="composer-note">{st.chatsLeft} free {st.chatsLeft === 1 ? 'question' : 'questions'} left today</p>}
    </>
  );
}
