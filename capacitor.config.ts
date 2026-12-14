import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.bestnotes.mobile',
  appName: 'BestNotes',
  webDir: 'dist',
  backgroundColor: '#F5F5F7',
  android: {
    allowMixedContent: false,
    backgroundColor: '#F5F5F7',
  },
  ios: {
    scheme: 'BestNotes',
    contentInset: 'never',
    backgroundColor: '#F5F5F7',
    preferredContentMode: 'mobile',
    limitsNavigationsToAppBoundDomains: false,
  },
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  plugins: {
    Keyboard: {
      resize: 'body',
      style: 'default',
    },
    StatusBar: {
      overlaysWebView: false,
    },
  },
};

export default config;
