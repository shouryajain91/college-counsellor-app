// Over-the-air updates for the app's screens and logic, without reinstalling the APK.
// Each GitHub build publishes the web app as a zip plus update.json on the repo's "latest" release.
// On launch the app reads update.json; if it describes a newer build made for this same native app,
// the zip is downloaded and switched in the next time the app goes to the background.
// A new phone permission or plugin still needs a new APK: such builds carry a new native version and
// older installs ignore them.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

declare const __APP_BUILD__: string;

/** The GitHub build number this copy of the screens came from (0 on a developer's machine). */
export const APP_BUILD = Number(typeof __APP_BUILD__ !== 'undefined' ? __APP_BUILD__ : 0) || 0;

const RELEASE = 'https://github.com/shouryajain91/college-counsellor-app/releases/download/latest/';
export const UPDATE_MANIFEST = `${RELEASE}update.json`;

export interface UpdateManifest { build: number; native: string; url: string; checksum?: string }

/** Whether a manifest is a newer build for this native app, downloaded only from the app's own release. */
export function shouldUpdate(m: unknown, build: number, native: string): m is UpdateManifest {
  if (!m || typeof m !== 'object') return false;
  const x = m as Partial<UpdateManifest>;
  return (
    typeof x.build === 'number' && Number.isInteger(x.build) && x.build > build &&
    typeof x.native === 'string' && x.native === native &&
    typeof x.url === 'string' && x.url.startsWith(RELEASE) && !x.url.slice(RELEASE.length).includes('/') &&
    (x.checksum == null || /^[0-9a-f]{64}$/.test(x.checksum))
  );
}

export type UpdateResult = 'web' | 'none' | 'queued' | 'failed';
export interface UpdateStatus { result: UpdateResult | 'checking' | null; build: number; nextBuild: number | null }
let status: UpdateStatus = { result: null, build: APP_BUILD, nextBuild: null };
export const getUpdateStatus = () => status;

/** Checks for a newer build and, if there is one, downloads it to use from the next app start. Never throws. */
export async function checkForUpdate(): Promise<UpdateResult> {
  if (!Capacitor.isNativePlatform()) return (status = { ...status, result: 'web' }).result as UpdateResult;
  status = { ...status, result: 'checking' };
  try {
    const res = await CapacitorHttp.get({ url: `${UPDATE_MANIFEST}?t=${Date.now()}`, connectTimeout: 15000, readTimeout: 15000 });
    if (res.status !== 200) throw new Error(`update check answered ${res.status}`);
    const m: unknown = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    const { native } = await CapacitorUpdater.current();
    if (!shouldUpdate(m, APP_BUILD, native)) {
      status = { ...status, result: 'none' };
      return 'none';
    }
    const bundle = await CapacitorUpdater.download({ url: m.url, version: String(m.build), checksum: m.checksum });
    await CapacitorUpdater.next({ id: bundle.id });
    status = { ...status, result: 'queued', nextBuild: m.build };
    return 'queued';
  } catch {
    status = { ...status, result: 'failed' };
    return 'failed';
  }
}

/** At start-up: tell the updater these screens work (so it keeps them), then look for a newer build. */
export function startUpdates() {
  if (!Capacitor.isNativePlatform()) return;
  void CapacitorUpdater.notifyAppReady().catch(() => undefined);
  void checkForUpdate();
}
