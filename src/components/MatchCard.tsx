import { Heart, IndianRupee, MapPin, TrendingUp } from 'lucide-react';
import { shortlistToast } from '../lib/follow';
import { fmtNum } from '../lib/format';
import type { Prediction } from '../lib/predict';
import { useStore } from '../lib/store';
import { topReasons } from '../lib/why';
import { ChanceBadge, ReasonList, useNav } from './ui';
import { fullName, shortName } from '../lib/names';

/** other: the course within reach when only a branch the student didn't pick is; the card is marked in purple. */
export function MatchCard({ pred, reasons = 3, other }: { pred: Prediction; reasons?: number; other?: string | null }) {
  const nav = useNav();
  const profile = useStore((x) => x.profile)!;
  const listed = useStore((x) => x.shortlist.includes(pred.college.id));
  const c = pred.college;
  return (
    <div className={`card match${other ? ' match-other' : ''}`} role="button" tabIndex={0} onClick={() => nav.push({ name: 'college', id: c.id })} onKeyDown={(e) => e.key === 'Enter' && nav.push({ name: 'college', id: c.id })}>
      <div className="match-head">
        <div className="match-title">
          <ChanceBadge chance={pred.chance} estimated={!!pred.estimated} />
          <strong>{shortName(c)}</strong>
          {shortName(c) !== fullName(c) && <small className="full-name">{fullName(c)}</small>}
          <small className="muted"><MapPin size={12} /> {c.city}, {c.state}</small>
          {other && <small className="other-line"><span className="tag-other">Other branch</span>{other === 'another branch' ? 'A seat in another branch is within reach' : `Within reach: ${other}`}</small>}
        </div>
        <button
          className={`heart ${listed ? 'on' : ''}`}
          aria-label={listed ? 'Remove from shortlist' : 'Add to shortlist'}
          onClick={(e) => { e.stopPropagation(); nav.toast(shortlistToast(c.id)); }}
        >
          <Heart size={20} fill={listed ? 'currentColor' : 'none'} />
        </button>
      </div>
      {reasons > 0 && <ReasonList reasons={topReasons(profile, pred, reasons)} compact />}
      <div className="match-stats">
        {c.nirf != null && <span className="stat"><TrendingUp size={13} /> NIRF {c.nirfBand ?? `#${c.nirf}`}</span>}
        {c.fee4yLakh != null && <span className="stat"><IndianRupee size={13} /> {fmtNum(c.fee4yLakh)}L fees</span>}
        {c.salaryLpa != null && <span className="stat">{fmtNum(c.salaryLpa)} LPA median</span>}
      </div>
    </div>
  );
}
