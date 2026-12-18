import { describe, it, expect, beforeAll } from 'vitest';
import { setState } from '../lib/store';
import type { Profile } from '../lib/types';
import { renderToString } from 'react-dom/server';
import { collegeById, cutoffsByCollege } from '../lib/data';
import { stateSeatsOf } from '../lib/stateSeats';
import { StateSeatsTag } from '../components/StateSeats';

function find(pred: (id: number) => boolean) {
  for (const [id] of collegeById) if (pred(id)) return id;
  return null;
}

describe('state seat quota', () => {
  beforeAll(() => {
    const profile: Profile = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: [] };
    setState((x) => ({ ...x, profile }));
  });
  it('finds a home state quota from cutoff rows', () => {
    const id = find((i) => (cutoffsByCollege.get(i) ?? []).some((x) => x.q === 'H') && !!collegeById.get(i)?.state);
    expect(id).not.toBeNull();
    const s = stateSeatsOf(id!);
    expect(s?.state).toBe(collegeById.get(id!)!.state);
    expect(s!.routes.length).toBeGreaterThan(0);
  });
  it('shows nothing when a college has no state seats', () => {
    const id = find((i) => (cutoffsByCollege.get(i) ?? []).length > 0 && stateSeatsOf(i) === null);
    if (id !== null) expect(renderToString(<StateSeatsTag collegeId={id} />)).toBe('');
  });
  it('renders the tag with the state name', () => {
    const id = find((i) => stateSeatsOf(i) !== null)!;
    const html = renderToString(<StateSeatsTag collegeId={id} />);
    expect(html).toContain(`${collegeById.get(id)!.state} quota`);
  });
});
