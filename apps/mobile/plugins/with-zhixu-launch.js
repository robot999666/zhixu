const { withFinalizedMod, XML } = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');
const { paper, paths } = require('../assets/knot.json');

// Expo generates the splash theme during prebuild. Apply our resources last, including on clean builds.
module.exports = (config) =>
  withFinalizedMod(config, [
    'android',
    async (project) => {
      const res = path.join(project.modRequest.platformProjectRoot, 'app/src/main/res');
      const styles = path.join(res, 'values/styles.xml');
      const xml = await XML.readXMLAsync({ path: styles });
      for (const name of ['AppTheme', 'Theme.App.SplashScreen']) {
        const style = xml.resources.style.find((s) => s.$.name === name);
        if (!style) throw new Error(`Missing Android theme ${name}`);
        for (const [key, value] of Object.entries({
          'android:windowBackground': '@drawable/zhixu_launch',
          'android:windowLightStatusBar': 'true',
        })) {
          style.item = (style.item || []).filter((i) => i.$.name !== key);
          style.item.push({ $: { name: key }, _: value });
        }
      }
      await XML.writeXMLAsync({ path: styles, xml });
      await fs.mkdir(path.join(res, 'values-v31'), { recursive: true });
      await fs.mkdir(path.join(res, 'drawable'), { recursive: true });
      const save = (file, body) => fs.writeFile(path.join(res, file), body);
      await save(
        'drawable/zhixu_knot.xml',
        `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="288dp" android:height="288dp" android:viewportWidth="480" android:viewportHeight="480">
    <group android:translateX="24" android:translateY="24">
      ${paths.map(([fill, d]) => `<path android:fillColor="${fill}" android:pathData="${d}"/>`).join('\n      ')}
    </group>
  </vector>`,
      );
      await save(
        'drawable/zhixu_launch.xml',
        `<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item><shape android:shape="rectangle"><solid android:color="${paper}"/></shape></item>
    <item android:gravity="center" android:width="288dp" android:height="288dp" android:drawable="@drawable/zhixu_knot"/>
  </layer-list>`,
      );
      await save(
        'values-v31/zhixu_launch.xml',
        `<resources>
    <style name="Theme.App.SplashScreen" parent="AppTheme">
      <item name="android:windowSplashScreenBackground">${paper}</item>
      <item name="android:windowSplashScreenAnimatedIcon">@drawable/zhixu_knot</item>
    </style>
  </resources>`,
      );
      return project;
    },
  ]);
