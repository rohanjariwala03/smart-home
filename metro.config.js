const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Mac app (Electron, web build): stand-ins for modules that have no web version.
const web = {
  'expo-secure-store': path.resolve(__dirname, 'src/web/secure-store.ts'),
  'expo-file-system': path.resolve(__dirname, 'src/web/file-system.ts'),
  'expo-glass-effect': path.resolve(__dirname, 'src/web/glass-effect.ts'),
};
const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (ctx, name, platform) =>
  platform === 'web' && web[name]
    ? { type: 'sourceFile', filePath: web[name] }
    : (resolve ?? ctx.resolveRequest)(ctx, name, platform);

module.exports = config;
