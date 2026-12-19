// Kestrel Pro's other app icons: one more icon set in the asset catalog per icon, named in the build setting that
// tells Xcode to include them as alternate icons (Xcode then writes CFBundleAlternateIcons itself).
// src/app-icon.ts switches between them; scripts/make-icon.swift draws them.
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withXcodeProject } = require('expo/config-plugins');

const ICONS = { 'AppIcon-Night': 'icon-night.png', 'AppIcon-Forest': 'icon-forest.png', 'AppIcon-Daylight': 'icon-daylight.png', 'AppIcon-Mono': 'icon-mono.png' };

module.exports = (config) => {
  config = withDangerousMod(config, [
    'ios',
    (c) => {
      const catalog = path.join(c.modRequest.platformProjectRoot, c.modRequest.projectName, 'Images.xcassets');
      for (const [name, file] of Object.entries(ICONS)) {
        const dir = path.join(catalog, `${name}.appiconset`);
        fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(path.join(c.modRequest.projectRoot, 'assets/images', file), path.join(dir, 'icon.png'));
        const images = [{ filename: 'icon.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }];
        fs.writeFileSync(path.join(dir, 'Contents.json'), JSON.stringify({ images, info: { version: 1, author: 'expo' } }, null, 2));
      }
      return c;
    },
  ]);

  return withXcodeProject(config, (c) => {
    const configs = c.modResults.pbxXCBuildConfigurationSection();
    for (const key of Object.keys(configs)) {
      const settings = configs[key].buildSettings;
      // Only the app target (it's the one with the app icon set), not the widget, watch or notification targets.
      if (settings?.ASSETCATALOG_COMPILER_APPICON_NAME === 'AppIcon' && settings.PRODUCT_NAME?.replace(/"/g, '') === c.modRequest.projectName)
        settings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = `"${Object.keys(ICONS).join(' ')}"`;
    }
    return c;
  });
};
