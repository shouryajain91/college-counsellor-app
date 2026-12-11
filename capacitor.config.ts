import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'in.collegecounsellor.app',
  appName: 'College Counsellor',
  webDir: 'dist',
  plugins: {
    LocalNotifications: { iconColor: '#4f46e5' },
    // Updates come from this app's own GitHub release (see src/lib/updates.ts), never from Capgo's servers,
    // and nothing about the phone or its use is reported anywhere.
    CapacitorUpdater: { autoUpdate: false, statsUrl: '', appReadyTimeout: 15000 },
  },
};

export default config;
