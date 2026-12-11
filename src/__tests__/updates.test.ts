import { describe, expect, it } from 'vitest';
import { APP_BUILD, checkForUpdate, shouldUpdate } from '../lib/updates';

const url = 'https://github.com/shouryajain91/college-counsellor-app/releases/download/latest/web-12.zip';
const ok = { build: 12, native: '1.1', url, checksum: 'a'.repeat(64) };

describe('over-the-air updates', () => {
  it('takes a newer build made for the same native app', () => {
    expect(shouldUpdate(ok, 11, '1.1')).toBe(true);
    expect(shouldUpdate({ ...ok, checksum: undefined }, 11, '1.1')).toBe(true);
  });
  it('ignores the same or an older build', () => {
    expect(shouldUpdate(ok, 12, '1.1')).toBe(false);
    expect(shouldUpdate(ok, 20, '1.1')).toBe(false);
  });
  it('ignores a build that needs a different native app', () => {
    expect(shouldUpdate({ ...ok, native: '1.2' }, 11, '1.1')).toBe(false);
  });
  it('downloads only from the app\'s own release', () => {
    expect(shouldUpdate({ ...ok, url: 'https://example.com/web-12.zip' }, 11, '1.1')).toBe(false);
    expect(shouldUpdate({ ...ok, url: `${url.replace('web-12.zip', '')}../../x.zip` }, 11, '1.1')).toBe(false);
    expect(shouldUpdate({ ...ok, checksum: 'nothex' }, 11, '1.1')).toBe(false);
    expect(shouldUpdate(null, 11, '1.1')).toBe(false);
    expect(shouldUpdate({ ...ok, build: '12' }, 11, '1.1')).toBe(false);
  });
  it('does nothing outside the Android app', async () => {
    expect(await checkForUpdate()).toBe('web');
    expect(Number.isInteger(APP_BUILD)).toBe(true);
  });
});
