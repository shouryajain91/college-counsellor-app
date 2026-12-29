import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { collegeFacts, officialSite, setLiveFacts } from '../lib/info';
import { fetchCollegeFacts } from '../lib/live';
import { setState } from '../lib/store';
import type { Profile } from '../lib/types';
import { CollegeDetail } from '../screens/CollegeDetail';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const p: Profile = { name: 'A', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: ['Computer Science'] };
const page = (id: number) => renderToString(<NavContext.Provider value={nav}><CollegeDetail id={id} /></NavContext.Provider>);

describe('official site on the college page', () => {
  beforeEach(() => { setState((s) => ({ ...s, profile: p })); setLiveFacts(3, {}); });

  it('shows nothing until a checked address has been read', () => {
    expect(officialSite(3)).toBeNull();
    expect(page(3)).not.toContain('Official site');
  });
  it('shows the address and says it opens in the browser', () => {
    setLiveFacts(3, { site: { url: 'https://home.iitd.ac.in' } });
    const html = page(3);
    expect(html).toContain('Official site');
    expect(html).toContain('home.iitd.ac.in');
    expect(html).toContain('opens in your browser');
  });
  it("names the university's site as the university's", () => {
    setLiveFacts(3, { site: { url: 'https://www.annauniv.edu', of: 'university' } });
    expect(officialSite(3)).toEqual({ url: 'https://www.annauniv.edu', host: 'annauniv.edu', label: "University's official site" });
  });
  it('goes away when the live copy no longer has it', () => {
    setLiveFacts(3, { site: { url: 'https://home.iitd.ac.in' } });
    setLiveFacts(3, { usp: ['x'] });
    expect(officialSite(3)).toBeNull();
    expect(collegeFacts(3, 'Engineering')?.standsOut).toEqual(['x']);
  });
  it('never opens anything but a web address', () => {
    setLiveFacts(3, { site: { url: 'javascript:alert(1)' } });
    expect(officialSite(3)).toBeNull();
  });
  it('reads the address with the other facts, and copes without it', async () => {
    const f = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;
    expect((await fetchCollegeFacts(3, f({ parts: {}, site: { url: 'https://a.ac.in', of: 'college' } }))).site?.url).toBe('https://a.ac.in');
    expect(await fetchCollegeFacts(3, f({ parts: {}, usp: ['x'] }))).toEqual({ usp: ['x'] });
  });
});
