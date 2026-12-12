import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { TopBar } from '../components/ui';
import { SERVER } from '../lib/alerts';
import { openExternal } from '../lib/sources';

/** The college-finder admin panel (alerts to approve, WhatsApp templates, API credits, chat model, students),
 *  shown inside the app. It asks for the server's admin password itself; the app's PIN only opens this screen. */
export const ADMIN_PANEL_URL = `${SERVER}/admin.html`;

export function ServerAdmin() {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      <TopBar title="Admin panel" back right={
        <button className="icon-btn" aria-label="Open in browser" onClick={() => openExternal(ADMIN_PANEL_URL)}><ExternalLink size={20} /></button>
      } />
      {!loaded && <p className="muted small server-admin-wait">Opening the admin panel…</p>}
      <iframe className="server-admin" title="Admin panel" src={ADMIN_PANEL_URL} onLoad={() => setLoaded(true)} />
    </>
  );
}
