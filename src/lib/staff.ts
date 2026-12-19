// Staff tools (the admin screen, alert review, the server admin panel and the question bank loader) are built only
// into a staff copy of the app (STAFF_BUILD=1). The app students download has none of that code, so there is no
// admin screen, PIN or admin link to find in it. Staff use the CC Admin app instead. Tests run with staff tools on.
declare const __STAFF__: boolean;
export const STAFF: boolean = typeof __STAFF__ !== 'undefined' && __STAFF__;

import { getUi } from './ui';
/** Staff tools are on: a staff copy of the app where admin was opened on this phone. Always false for students. */
export const adminOn = (): boolean => STAFF && !!getUi().adminUnlocked;
