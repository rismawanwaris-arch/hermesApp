import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.hermeshub.app',
  appName: 'Hermes Hub',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
