import { WomenSign } from './WomenSign';
import { nirfOf } from '../lib/nirf';
import { streamOf } from '../lib/streams';
import { feeChip } from '../lib/fees';
import { Heart, MapPin, TrendingUp } from 'lucide-react';
import { shortlistToast } from '../lib/follow';
import { fmtNum, placeOf } from '../lib/format';
import type { Prediction } from '../lib/predict';
import { useStore } from '../lib/store';
import { chanceCourse, topReasons } from '../lib/why';
import { ChanceBadge, ReasonList, useNav } from './ui';
import { fullName, shortName } from '../lib/names';
import { StateSeatsTag } from './StateSeats';
import { ApplicationPill } from './ApplicationSheet';

/** other: the course within reach when only a branch the student didn't pick is; the card is marked in purple.
 *  compact: the short card for a sideways row (Colleges tab groups, Home's best fits): one reason, the same facts. */
export function MatchCard({ pred, reasons = 3, other, compact }: { pred: Prediction; reasons?: number; other?: string | null; compact?: boolean }) {
  const nav = useNav();
  const profile = useStore((x) => x.profile)!;
  const listed = useStore((x) => x.shortlist.includes(pred.college.id));
  const c = pred.college;
  const nirf = nirfOf(c.id, streamOf(profile));
  const open = () => nav.push({ name: 'college', id: c.id });
  // The course the chance is for, so a card never leaves the student asking "which course?" (tester, 21 Dec).
  const cc = other ? null : chanceCourse(profile, pred);
  const via = pred.exam ? ` · through ${pred.exam}` : '';
  const courseLine = cc && (
    <>
      <small className="match-course">{cc.course}{via}</small>
      {cc.note && <small className="match-course-note">{cc.note}</small>}
    </>
  );
  const otherLine = other && (
    <small className="other-line"><span className="tag-other">Other branch</span>{other === 'another branch' ? 'Your branch is out of reach here, but another branch is within reach' : `Your branch is out of reach here. Within reach: ${other}`}</small>
  );
  const heart = (
    <button
      className={`heart ${listed ? 'on' : ''}`}
      aria-label={listed ? 'Remove from shortlist' : 'Add to shortlist'}
      onClick={(e) => { e.stopPropagation(); nav.toast(shortlistToast(c.id)); }}
    >
      <Heart size={compact ? 18 : 20} fill={listed ? 'currentColor' : 'none'} />
    </button>
  );
  const stats = (
    <div className="match-stats">
      {nirf && <span className="stat"><TrendingUp size={13} /> {nirf.badge}</span>}
      {c.fee4yLakh != null && <span className="stat">{feeChip(c)}</span>}
      {c.salaryLpa != null && <span className="stat">{fmtNum(c.salaryLpa)} LPA{compact ? '' : ' median'}</span>}
    </div>
  );
  const cls = `card match${compact ? ' match-compact' : ''}${other ? ' match-other' : ''}`;

  if (compact) {
    return (
      <div className={cls} role="button" tabIndex={0} onClick={open} onKeyDown={(e) => e.key === 'Enter' && open()}>
        <div className="mc-top">
          <ChanceBadge chance={pred.chance} estimated={!!pred.estimated} />
          <ApplicationPill cid={c.id} />
          <span className="mc-gap" />
          {heart}
        </div>
        <div className="match-title">
          <strong className="mc-name">{shortName(c)}<WomenSign c={c} /></strong>
          {shortName(c) !== fullName(c) && <small className="full-name mc-full">{fullName(c)}</small>}
          <small className="muted mc-place"><MapPin size={12} /> {placeOf(c)}</small>
          {courseLine}
          {otherLine}
          <StateSeatsTag collegeId={c.id} />
        </div>
        {reasons > 0 && <ReasonList reasons={topReasons(profile, pred, 1)} compact />}
        {stats}
      </div>
    );
  }

  return (
    <div className={cls} role="button" tabIndex={0} onClick={open} onKeyDown={(e) => e.key === 'Enter' && open()}>
      <div className="match-head">
        <div className="match-title">
          <ChanceBadge chance={pred.chance} estimated={!!pred.estimated} />
          <ApplicationPill cid={c.id} />
          <strong>{shortName(c)}<WomenSign c={c} /></strong>
          {shortName(c) !== fullName(c) && <small className="full-name">{fullName(c)}</small>}
          <small className="muted"><MapPin size={12} /> {placeOf(c)}</small>
          {courseLine}
          <StateSeatsTag collegeId={c.id} />
          {otherLine}
        </div>
        {heart}
      </div>
      {reasons > 0 && <ReasonList reasons={topReasons(profile, pred, reasons)} compact />}
      {stats}
    </div>
  );
}
