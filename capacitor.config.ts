import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.manishg.interestcalculator',
  appName: 'Interest Calculator',
  webDir: 'dist/interest-calculator',
  server: {
    androidScheme: 'https'
  }
};

export default config;
