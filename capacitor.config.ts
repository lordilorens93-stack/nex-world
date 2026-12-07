import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.nexworld.messenger',
  appName: 'NEX WORLD',
  webDir: 'public',
  server: {
    url: 'https://nex-world-alpha.vercel.app',
    cleartext: false
  }
};

export default config;
