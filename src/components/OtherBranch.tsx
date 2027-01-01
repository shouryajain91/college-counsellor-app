// The prompt and the note about options in branches the student didn't pick, shared by the choice list and the colleges list.
import { BLACK } from '../lib/look';
import type { Profile } from '../lib/types';

export function OtherBranchNote({ count, branch, setting, busy, what, onSet }: {
  count: number; branch: string; setting: Profile['otherBranches']; busy?: boolean;
  /** 'option' in the choice list, 'college' in the colleges list. */
  what: 'option' | 'college';
  onSet: (v: 'keep' | 'hide') => void;
}) {
  const n = (k: number) => `${k} ${what}${k === 1 ? '' : 's'}`;
  if (setting === 'hide') {
    return <p className="other-note">{what === 'option' ? 'Options' : 'Colleges'} where only another branch is within reach are left out. <button className="link" disabled={busy} onClick={() => onSet('keep')}>Show them</button></p>;
  }
  if (!count) return null;
  if (setting === 'keep') {
    return <p className="other-note"><span className="other-dot" /> {n(count)} in other branches, not {branch}. <button className="link" disabled={busy} onClick={() => onSet('hide')}>Leave them out</button></p>;
  }
  return (
    <div className="card other-prompt" role="alert">
      <strong>{n(count)} {count === 1 ? 'is' : 'are'} in other branches</strong>
      <p>At {count === 1 ? 'this college' : 'these colleges'} your rank or score is unlikely to get {branch}, but it can get a seat in another branch. They're marked in {BLACK ? 'blue' : 'purple'}.</p>
      <div className="row-btns">
        <button className="btn btn-soft" disabled={busy} onClick={() => onSet('keep')}>Keep them</button>
        <button className="btn btn-primary" disabled={busy} onClick={() => onSet('hide')}>Leave them out</button>
      </div>
    </div>
  );
}
