// The "new look" test version (Shourya, 19 Dec 2026): a stories-first Home, a centre Ask button and short story
// summaries on college and exam pages. Built only when NEW_UX=1 (the test app on branch new-ux); the live app is
// built without it and looks as before.
declare const __NEW_UX__: boolean;

export const NEW_UX: boolean = typeof __NEW_UX__ !== 'undefined' && __NEW_UX__ === true;

/** A full-screen layer that the Android back button should close before it leaves the screen (the story viewer). */
export const overlay: { close: (() => void) | null } = { close: null };
