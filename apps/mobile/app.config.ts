import type { ExpoConfig } from 'expo/config';

const configuredEndpoint = process.env.EXPO_PUBLIC_API_BASE_URL;
if (!configuredEndpoint) {
  throw new Error('EXPO_PUBLIC_API_BASE_URL is required for public builds.');
}
const endpoint = new URL(configuredEndpoint);

if (endpoint.protocol !== 'https:'
  || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) {
  throw new Error('EXPO_PUBLIC_API_BASE_URL must be an HTTPS server origin.');
}

const config: ExpoConfig = {
  name: '织叙',
  slug: 'zhixu',
  version: '1.3.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  android: { package: 'org.midnightarchive.playtest', versionCode: 10, softwareKeyboardLayoutMode: 'resize' },
  plugins: ['expo-secure-store', './plugins/with-zhixu-launch.js', './plugins/with-ime.js'],
  extra: { apiBaseUrl: endpoint.origin },
};

export default config;
