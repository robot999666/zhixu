const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withLocalHttp(config) {
  return withAndroidManifest(config, (next) => {
    const application = next.modResults.manifest.application?.[0];
    if (!application) throw new Error('Android application manifest entry is missing');
    application.$['android:usesCleartextTraffic'] = 'true';
    return next;
  });
};
