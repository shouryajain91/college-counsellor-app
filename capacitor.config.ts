import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'in.collegecounsellor.app',
  appName: 'College Counsellor',
  webDir: 'dist',
  plugins: {
    LocalNotifications: { iconColor: '#4f46e5' },
  },
};

export default config;
