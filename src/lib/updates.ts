// Over-the-air updates for the app's screens and logic, without reinstalling the APK.
// Each GitHub build publishes the web app as a zip plus update.json on the repo's "latest" release.
// On launch the app reads update.json; if it describes a newer build made for this same native app,
// the zip is downloaded and switched in the next time the app goes to the background.
// A new phone permission or plugin still needs a new APK: such builds carry a new native version and
// older installs ignore them.
declare const __TEST_APP__: boolean;
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { NEW_UX } from './newUx';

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

/** A newer build that needs a fresh install of the Android app, because its native part changed. */
export function needsNewApp(m: unknown, build: number, native: string): boolean {
  if (!m || typeof m !== 'object') return false;
  const x = m as Partial<UpdateManifest>;
  return typeof x.build === 'number' && Number.isInteger(x.build) && x.build > build && typeof x.native === 'string' && x.native !== native;
}

/** The full Android app on the same release, for builds that can't arrive as an over-the-air update. */
/** The new app file, through our own site's link, so students never see the code host's account name. */
export const APK_URL = 'https://college-finder-eosin.vercel.app/get-app';

export type UpdateResult = 'web' | 'none' | 'queued' | 'apk' | 'failed';
export interface UpdateStatus {
  result: UpdateResult | 'checking' | null;
  build: number;
  nextBuild: number | null;
  native?: string;
  checkedAt?: number;
  bundleId?: string;
}
let status: UpdateStatus = { result: null, build: APP_BUILD, nextBuild: null };
const listeners = new Set<() => void>();
const setStatus = (s: UpdateStatus) => { status = s; listeners.forEach((f) => f()); };
export const getUpdateStatus = () => status;
export const subscribeUpdates = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

let inFlight: Promise<UpdateResult> | null = null;

/** Checks for a newer build and, if there is one, downloads it to use from the next app start. Never throws.
 *  A second call while one is running waits for that one, so a build is never downloaded twice. */
export function checkForUpdate(): Promise<UpdateResult> {
  // A test app (CC v2, or TEST_APP=1 like the exams-and-applications test) must never take the live app's screens.
  if (!Capacitor.isNativePlatform() || NEW_UX || (typeof __TEST_APP__ !== 'undefined' && __TEST_APP__)) {
    setStatus({ ...status, result: 'web', checkedAt: Date.now() });
    return Promise.resolve('web');
  }
  if (inFlight) return inFlight;
  inFlight = runCheck().finally(() => { inFlight = null; });
  return inFlight;
}

async function runCheck(): Promise<UpdateResult> {
  const before = status;
  setStatus({ ...status, result: 'checking' });
  const done = (result: UpdateResult, extra: Partial<UpdateStatus> = {}) => {
    setStatus({ ...status, ...extra, result, checkedAt: Date.now() });
    return result;
  };
  try {
    const { native } = await CapacitorUpdater.current();
    setStatus({ ...status, native });
    const res = await CapacitorHttp.get({ url: `${UPDATE_MANIFEST}?t=${Date.now()}`, connectTimeout: 15000, readTimeout: 15000 });
    if (res.status !== 200) throw new Error(`update check answered ${res.status}`);
    const m: unknown = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    if (needsNewApp(m, APP_BUILD, native)) return done('apk', { nextBuild: (m as UpdateManifest).build });
    // A build already downloaded and waiting counts as the newest unless the release has moved past it.
    const have = before.result === 'queued' && before.nextBuild ? before.nextBuild : APP_BUILD;
    if (!shouldUpdate(m, have, native)) return done(have > APP_BUILD ? 'queued' : 'none');
    const bundle = await CapacitorUpdater.download({ url: m.url, version: String(m.build), checksum: m.checksum });
    await CapacitorUpdater.next({ id: bundle.id });
    return done('queued', { nextBuild: m.build, bundleId: bundle.id });
  } catch {
    return done(before.result === 'queued' ? 'queued' : 'failed');
  }
}

/** Switches to the downloaded build straight away. The app reloads, so nothing after this runs. */
export async function applyUpdateNow(): Promise<boolean> {
  if (!status.bundleId) return false;
  try { await CapacitorUpdater.set({ id: status.bundleId }); return true; } catch { return false; }
}

/** At start-up: tell the updater these screens work (so it keeps them), then look for a newer build. */
export function startUpdates() {
  if (!Capacitor.isNativePlatform()) return;
  void CapacitorUpdater.notifyAppReady().catch(() => undefined);
  // The new-look test app never takes the live app's updates, which would swap its screens for the live ones.
  if (NEW_UX) return;
  void checkForUpdate();
}
