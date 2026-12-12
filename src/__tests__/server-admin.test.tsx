import { describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { NavContext, type Nav } from '../components/ui';
import { ADMIN_PANEL_URL, ServerAdmin } from '../screens/ServerAdmin';

const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };

describe('the server admin panel inside the app', () => {
  test('shows college-finder admin.html in the app, with a way out to the browser', () => {
    const html = renderToString(createElement(NavContext.Provider, { value: nav }, createElement(ServerAdmin)));
    expect(ADMIN_PANEL_URL).toBe('https://college-finder-eosin.vercel.app/admin.html');
    expect(html).toContain(`<iframe class="server-admin" title="Admin panel" src="${ADMIN_PANEL_URL}"`);
    expect(html).toContain('aria-label="Open in browser"');
  });
});

describe('opening the admin panel from the Admin screen', () => {
  test('the main button opens it in the browser, with the in-app view as a second choice', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../screens/Admin.tsx', import.meta.url), 'utf8');
    expect(src).toContain('onClick={() => openExternal(ADMIN_PANEL_URL)}>Open admin panel</button>');
    expect(src).toContain("nav.push({ name: 'serverAdmin' })}>Open it inside the app</button>");
  });
});
