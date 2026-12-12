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
      {!loaded && (
        <div className="server-admin-wait">
          <p className="muted small">Opening the admin panel…</p>
          <button className="btn btn-ghost btn-block" onClick={() => openExternal(ADMIN_PANEL_URL)}>Open in browser instead</button>
        </div>
      )}
      <iframe className="server-admin" title="Admin panel" src={ADMIN_PANEL_URL} onLoad={() => setLoaded(true)} />
    </>
  );
}
