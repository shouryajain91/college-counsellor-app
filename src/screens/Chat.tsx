import { feeChip } from '../lib/fees';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, GraduationCap, Info, SendHorizontal, Sparkles } from 'lucide-react';
import { ChanceBadge, LockCard, TopBar, useNav } from '../components/ui';
import { collegeById, examByName } from '../lib/data';
import { reply, starters } from '../lib/chat';
import { aiAskLive, aiClear, aiRegister, aiStatus, FALLBACK_TEXT, type AiAccount, type AiAnswer, type FallbackWhy } from '../lib/ai';
import { ensureColleges } from '../lib/live';
import { validPhone } from './questions';
import { uid } from '../lib/format';
import { canUse, consume, planStatus } from '../lib/plan';
import { predictCollege } from '../lib/predict';
import { getState, setState, useStore } from '../lib/store';
import type { ChatMsg, ChatOpen, Profile } from '../lib/types';
import { shortName } from '../lib/names';
import { TYPING_TICK_MS, typingPieces, typingStep } from '../lib/typing';

/** Shows a counsellor reply word by word, as if it is being typed. */
function Typed({ text, onStep, onDone }: { text: string; onStep: () => void; onDone: () => void }) {
  const pieces = useMemo(() => typingPieces(text), [text]);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= pieces.length) { onDone(); return; }
    const t = setTimeout(() => { setN(Math.min(pieces.length, n + typingStep(pieces.length))); onStep(); }, TYPING_TICK_MS);
    return () => clearTimeout(t);
  }, [n, pieces, onStep, onDone]);
  return <span className="pre">{pieces.slice(0, n).join('')}<span className="caret" aria-hidden /></span>;
}



/** A message from the online counsellor, with the college cards and screen buttons it offers. */
function botFromServer(a: Extract<AiAnswer, { kind: 'ok' }>): ChatMsg {
  const ids = (a.colleges ?? []).map((c) => c.id);
  return {
    id: uid(), from: 'bot', text: a.text, chips: a.chips.length ? a.chips : undefined,
    ...(ids.length ? { colleges: ids, collegeNames: Object.fromEntries((a.colleges ?? []).map((c) => [c.id, c.name])) } : {}),
    ...(a.open?.length ? { open: a.open } : {}),
  };
}

export function Chat({ prompt }: { prompt?: string }) {
  const nav = useNav();
  const s = useStore((x) => x);
  const st = planStatus(s);
  const [text, setText] = useState(prompt ?? '');
  const [pending, setPending] = useState<Partial<Profile> | null>(null);
  const [server, setServer] = useState<'on' | 'off' | 'offline' | 'checking'>('checking');
  const [busy, setBusy] = useState(false);
  // The reply being typed out right now. Not saved, so a reopened chat shows every reply in full.
  const [typing, setTyping] = useState<string | null>(null);
  // The online counsellor's words so far, while it is still writing its answer.
  const [liveText, setLiveText] = useState<string | null>(null);
  const toEnd = useRef(() => end.current?.scrollIntoView({ block: 'end' })).current;
  const doneTyping = useRef(() => setTyping(null)).current;
  const end = useRef<HTMLDivElement>(null);
  const allowed = canUse(s, 'chat');
  const showChances = canUse(s, 'predictor');
  const STARTERS = starters(s.profile);

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [s.chat.length, busy, liveText]);
  useEffect(() => { let on = true; aiStatus().then((r) => on && setServer(r)); return () => { on = false; }; }, []);
  // The online counsellor (the same one as on WhatsApp and the website) uses the student's record on the server.
  const acct: AiAccount | null = typeof s.ai === 'object' ? s.ai : s.account ?? null;
  const hasPhone = validPhone(s.profile?.phone);
  // Why answers would come from the app's own data right now, shown pinned at the top of the chat.
  const lastBot = [...s.chat].reverse().find((m) => m.from === 'bot');
  const why: FallbackWhy | null = !acct && !hasPhone ? 'nophone' : server === 'off' || server === 'offline' ? server : lastBot?.fallback ?? null;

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
    setTyping(null);
    const local = (fallback: FallbackWhy): ChatMsg => {
      const r = reply(msg, getState().profile, { shown: getState().chat.slice(-12).flatMap((m) => m.colleges ?? []) });
      if (r.learned && Object.keys(r.learned).length) setPending(r.learned);
      return { id: uid(), from: 'bot', text: r.text, colleges: r.colleges, chips: r.chips, fallback };
    };
    const add = (bot: ChatMsg[], typed = true) => {
      setState((x) => ({ ...x, chat: [...x.chat, ...bot].slice(-60) }));
      const lastNew = bot[bot.length - 1];
      if (typed && lastNew?.text) setTyping(lastNew.id);
    };
    setState((x) => ({ ...consume(x, 'chats'), chat: [...x.chat, { id: uid(), from: 'me' as const, text: msg }].slice(-60) }));
    setText('');
    setBusy(true);
    let streamed = false;
    void askServer(msg, (t) => { streamed = true; setLiveText(t); }).then(async (a) => {
      // the colleges the answer talked about open from cards under it, so their data has to be on the phone
      if (a.kind === 'ok' && a.colleges?.length) await ensureColleges(a.colleges.map((c) => c.id));
      setBusy(false);
      setLiveText(null);
      // words already shown as they were written aren't typed out a second time
      if (a.kind === 'ok') { setServer('on'); add([botFromServer(a)], !streamed); }
      else if (a.kind === 'limited') add([{ id: uid(), from: 'bot', text: a.text }, local('limited')]);
      else { if (a.why === 'off' || a.why === 'offline') setServer(a.why); add([local(a.why)]); }
    });
  };

  /** Asks the online counsellor, signing the student up first with their profile's number. Re-signs up once if the server lost the record. */
  const askServer = async (msg: string, onWords: (t: string) => void): Promise<{ kind: 'ok'; text: string; chips: string[] } | { kind: 'limited'; text: string } | { kind: 'fail'; why: FallbackWhy }> => {
    const now = getState();
    let a: AiAccount | null = typeof now.ai === 'object' ? now.ai : now.account ?? null;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!a) {
        const r = await aiRegister(now.profile?.name ?? '', now.profile?.phone ?? '');
        if (typeof r === 'string') return { kind: 'fail', why: r };
        a = r;
        const acctNew = r;
        setState((x) => ({ ...x, ai: acctNew }));
      }
      const ans = await aiAskLive(a, msg, getState().profile, onWords);
      if (ans.kind !== 'signup') return ans;
      a = null;
      setState((x) => ({ ...x, ai: undefined, account: undefined, alertsSynced: undefined }));
    }
    return { kind: 'fail', why: 'error' };
  };

  /** Opens a screen the answer offered; Back, or the action there, brings the student back to this chat. */
  const openScreen = (o: ChatOpen) => {
    if (o.kind === 'exam') nav.push(o.name && examByName.has(o.name) ? { name: 'exam', exam: o.name, from: 'chat' } : { name: 'exams' });
    else if (o.kind === 'colleges') nav.push({ name: 'colleges', mode: 'foryou', from: 'chat' });
    else nav.push({ name: 'scholarships', from: 'chat' });
  };
  const openCollege = async (id: number) => {
    if (!collegeById.has(id)) await ensureColleges([id]);
    if (collegeById.has(id)) nav.push({ name: 'college', id, from: 'chat' });
    else nav.toast("That college's page needs the internet. Try again when you're online.");
  };

  const last = s.chat[s.chat.length - 1];
  return (
    <>
      <TopBar title="Counsellor" sub={why ? "Simple answers from the app's own data" : 'Same counsellor as WhatsApp and the website'} right={s.chat.length ? <button className="link" onClick={() => { if (acct) aiClear(acct); setState((x) => ({ ...x, chat: [] })); }}>Clear</button> : null} />
      <div className="page chat">
        {why && (
          <div className="chat-fallback" role="status">
            <Info size={16} />
            <span>{FALLBACK_TEXT[why]}</span>
            {why === 'nophone' && <button className="btn btn-soft btn-sm" onClick={() => nav.push({ name: 'profile', why: 'Add your mobile number so the counsellor can answer you. You come back to the chat once it is saved.' })}>Add number</button>}
          </div>
        )}
        {s.chat.length === 0 && (
          <div className="chat-intro">
            <div className="hero-badge"><GraduationCap size={28} /></div>
            <h2>Hi {s.profile?.name.split(' ')[0]}, I'm your counsellor</h2>
            <p className="muted">Tell me your exam, rank and what you want, and I'll suggest colleges. I can also find scholarships and exam dates.</p>
          </div>
        )}
        {s.chat.map((m) => {
          const isTyping = m.id === typing;
          return (
          <div key={m.id} className={`msg ${m.from}`}>
            {m.from === 'bot' && <span className="bot-av"><GraduationCap size={16} /></span>}
            <div className={`bubble ${m.from}`} onClick={isTyping ? doneTyping : undefined}>
            {isTyping ? <Typed text={m.text} onStep={toEnd} onDone={doneTyping} /> : <span className="pre">{m.text}</span>}
            {!isTyping && m.fallback && m.fallback !== 'nophone' && <span className="fallback-note">From the app's own data. {FALLBACK_TEXT[m.fallback].split('. ')[0].replace(/, so .*/, '')}.</span>}
            {!isTyping && m.colleges?.map((id) => {
              const c = collegeById.get(id);
              const p = s.profile ? predictCollege(s.profile, id) : null;
              return c ? (
                <button key={id} className="mini-college" onClick={() => nav.push({ name: 'college', id, from: 'chat' })}>
                  <span><strong>{shortName(c)}</strong><small>{c.city}{c.fee4yLakh != null ? ` · ${feeChip(c)}` : ''}</small></span>
                  {showChances && p ? <ChanceBadge chance={p.chance} estimated={!!p.estimated} /> : <ChevronRight size={16} />}
                </button>
              ) : m.collegeNames?.[id] ? (
                <button key={id} className="mini-college" onClick={() => void openCollege(id)}>
                  <span><strong>{m.collegeNames[id]}</strong><small>Open its page</small></span><ChevronRight size={16} />
                </button>
              ) : null;
            })}
            {!isTyping && m.open?.map((o) => (
              <button key={o.kind + (o.name ?? '')} className="mini-college chat-open" onClick={() => openScreen(o)}>
                <span><strong>{o.label}</strong></span><ChevronRight size={16} />
              </button>
            ))}
            </div>
          </div>
          );
        })}
        {busy && <div className="msg bot"><span className="bot-av"><GraduationCap size={16} /></span><div className="bubble bot">{liveText ? <span className="pre">{liveText}<span className="caret" aria-hidden /></span> : <span className="typing-dots" aria-label="Typing"><i /><i /><i /></span>}</div></div>}
        {!busy && !typing && (last?.chips ?? (s.chat.length === 0 ? STARTERS : [])).length > 0 && (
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
