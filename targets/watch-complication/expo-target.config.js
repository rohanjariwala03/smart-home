/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'watch-widget',
  name: 'KestrelComplication',
  displayName: 'Kestrel',
  bundleIdentifier: '.watch.complication',
  deploymentTarget: '11.0',
  // Reads the one-tap scene the watch app saves (same keychain group as the watch app).
  entitlements: { 'keychain-access-groups': config.ios.entitlements['keychain-access-groups'] },
});
