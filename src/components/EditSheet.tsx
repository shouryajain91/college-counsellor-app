import { useState } from 'react';
import { setState, useStore } from '../lib/store';
import type { Profile } from '../lib/types';
import { whatYouGet, type Question } from '../screens/questions';
import { Sheet, WhyGet } from './ui';

/** Edits one question in a sheet over the screen it was opened from. Saving updates the profile and calls onSaved. */
export function EditSheet({ q, onClose, onSaved, stay }: { q: Question | null; onClose: () => void; onSaved?: () => void; /** The next question follows, so saving doesn't close it. */ stay?: boolean }) {
  const profile = useStore((x) => x.profile)!;
  const [draft, setDraft] = useState<Profile>(profile);
  const [qid, setQid] = useState<string | null>(null);
  if (q && q.id !== qid) { setQid(q.id); setDraft(q.start?.(profile) ?? profile); }
  if (!q) return null;
  return (
    <Sheet open onClose={onClose} title={q.title(draft)} footer={
      <button className="btn btn-primary btn-block btn-lg" disabled={!q.valid(draft)} onClick={() => {
        const done = q.onSave ? q.onSave(draft) : draft;
        setState((x) => ({ ...x, profile: { ...done, name: done.name.trim() } }));
        if (!stay) onClose();
        onSaved?.();
      }}>{q.save ?? 'Save'}</button>
    }>
      <WhyGet why={q.why(draft)} get={whatYouGet(q, draft)} />
      <div className="q-input">{q.render(draft, setDraft)}</div>
    </Sheet>
  );
}
