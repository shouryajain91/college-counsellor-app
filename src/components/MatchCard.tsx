import { nirfOf } from '../lib/nirf';
import { streamOf } from '../lib/streams';
import { feeChip } from '../lib/fees';
import { Heart, MapPin, TrendingUp } from 'lucide-react';
import { shortlistToast } from '../lib/follow';
import { fmtNum, placeOf } from '../lib/format';
import type { Prediction } from '../lib/predict';
import { useStore } from '../lib/store';
import { topReasons } from '../lib/why';
import { ChanceBadge, ReasonList, useNav } from './ui';
import { fullName, shortName } from '../lib/names';
import { StateSeatsTag } from './StateSeats';
import { ApplicationPill } from './ApplicationSheet';

/** other: the course within reach when only a branch the student didn't pick is; the card is marked in purple. */
export function MatchCard({ pred, reasons = 3, other }: { pred: Prediction; reasons?: number; other?: string | null }) {
  const nav = useNav();
  const profile = useStore((x) => x.profile)!;
  const listed = useStore((x) => x.shortlist.includes(pred.college.id));
  const c = pred.college;
  const nirf = nirfOf(c.id, streamOf(profile));
  // The course the chance is for, so a card never leaves the student asking "which course?" (tester, 21 Dec).
  const course = other ? null : pred.someCourse ? pred.anyName : pred.cseName ?? pred.anyName;
  return (
    <div className={`card match${other ? ' match-other' : ''}`} role="button" tabIndex={0} onClick={() => nav.push({ name: 'college', id: c.id })} onKeyDown={(e) => e.key === 'Enter' && nav.push({ name: 'college', id: c.id })}>
      <div className="match-head">
        <div className="match-title">
          <ChanceBadge chance={pred.chance} estimated={!!pred.estimated} />
          <ApplicationPill cid={c.id} />
          <strong>{shortName(c)}</strong>
          {shortName(c) !== fullName(c) && <small className="full-name">{fullName(c)}</small>}
          <small className="muted"><MapPin size={12} /> {placeOf(c)}</small>
          {course && <small className="match-course">{course} · through {pred.exam}</small>}
          <StateSeatsTag collegeId={c.id} />
          {other && <small className="other-line"><span className="tag-other">Other branch</span>{other === 'another branch' ? 'Your branch is out of reach here, but another branch is within reach' : `Your branch is out of reach here. Within reach: ${other}`}</small>}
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
        {nirf && <span className="stat"><TrendingUp size={13} /> {nirf.badge}</span>}
        {c.fee4yLakh != null && <span className="stat">{feeChip(c)}</span>}
        {c.salaryLpa != null && <span className="stat">{fmtNum(c.salaryLpa)} LPA median</span>}
      </div>
    </div>
  );
}
