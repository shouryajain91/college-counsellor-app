import { beforeEach, describe, expect, it, vi } from 'vitest';

const manifest = { build: 99999, native: '1.1', url: 'https://github.com/shouryajain91/college-counsellor-app/releases/download/latest/web-99999.zip' };
const http = { get: vi.fn() };
const updater = { current: vi.fn(async () => ({ native: '1.1' })), download: vi.fn(async () => ({ id: 'b99999' })), next: vi.fn(async () => undefined), set: vi.fn(async () => undefined), notifyAppReady: vi.fn(async () => undefined) };
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true }, CapacitorHttp: http }));
vi.mock('@capgo/capacitor-updater', () => ({ CapacitorUpdater: updater }));

describe('updates on the phone', () => {
  beforeEach(() => { vi.resetModules(); vi.clearAllMocks(); });

  it('downloads a newer build once, even when two checks run together, then installs it on demand', async () => {
    http.get.mockResolvedValue({ status: 200, data: manifest });
    const u = await import('../lib/updates');
    const [a, b] = await Promise.all([u.checkForUpdate(), u.checkForUpdate()]);
    expect([a, b]).toEqual(['queued', 'queued']);
    expect(updater.download).toHaveBeenCalledTimes(1);
    expect(u.getUpdateStatus()).toMatchObject({ result: 'queued', nextBuild: 99999, bundleId: 'b99999' });
    expect(await u.checkForUpdate()).toBe('queued');
    expect(updater.download).toHaveBeenCalledTimes(1);
    expect(await u.applyUpdateNow()).toBe(true);
    expect(updater.set).toHaveBeenCalledWith({ id: 'b99999' });
  });

  it('points to the new app when the newest build needs one', async () => {
    http.get.mockResolvedValue({ status: 200, data: { ...manifest, native: '1.2' } });
    const u = await import('../lib/updates');
    expect(await u.checkForUpdate()).toBe('apk');
    expect(updater.download).not.toHaveBeenCalled();
    expect(u.getUpdateStatus().nextBuild).toBe(99999);
  });

  it('reports a failed check and has nothing to install', async () => {
    http.get.mockResolvedValue({ status: 500, data: '' });
    const u = await import('../lib/updates');
    expect(await u.checkForUpdate()).toBe('failed');
    expect(await u.applyUpdateNow()).toBe(false);
  });
});
