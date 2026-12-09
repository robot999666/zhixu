import type { ExpoConfig } from 'expo/config';

const local = process.env.MOBILE_PROFILE === 'local';
const configuredEndpoint = process.env.EXPO_PUBLIC_API_BASE_URL ?? (local ? 'http://10.0.2.2:3000' : undefined);
if (!configuredEndpoint) {
  throw new Error('EXPO_PUBLIC_API_BASE_URL is required for public builds.');
}
const endpoint = new URL(configuredEndpoint);

if (!['https:', ...(local ? ['http:'] : [])].includes(endpoint.protocol)
  || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) {
  throw new Error('EXPO_PUBLIC_API_BASE_URL must be a server origin using HTTPS (HTTP is allowed for the local build).');
}

const config: ExpoConfig = {
  name: local ? '织叙 · 内测' : '织叙',
  slug: 'zhixu',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/zhixu-icon.png',
  android: { package: `org.midnightarchive.playtest${local ? '.local' : ''}`, versionCode: 5, softwareKeyboardLayoutMode: 'resize' },
  plugins: ['expo-secure-store', ...(local ? ['./plugins/with-local-http.cjs'] : [])],
  extra: { apiBaseUrl: endpoint.origin },
};

export default config;
