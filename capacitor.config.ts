import type { CapacitorConfig } from '@capacitor/cli';

// The black and gold test app: light status bar icons, and black before the first screen is drawn.
const black = process.env.BLACK === '1';

const config: CapacitorConfig = {
  appId: 'in.collegecounsellor.app',
  appName: 'College Counsellor',
  webDir: 'dist',
  ...(black ? { backgroundColor: '#08090c' } : {}),
  plugins: {
    LocalNotifications: { iconColor: '#4f46e5' },
    // Updates come from this app's own GitHub release (see src/lib/updates.ts), never from Capgo's servers,
    // and nothing about the phone or its use is reported anywhere.
    CapacitorUpdater: { autoUpdate: false, statsUrl: '', appReadyTimeout: 15000 },
    ...(black ? { SystemBars: { style: 'DARK' } } : {}),
  },
};

export default config;
