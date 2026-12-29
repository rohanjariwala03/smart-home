/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'watch',
  name: 'SmartHomeWatch',
  displayName: 'Kestrel',
  icon: '../../assets/images/icon.png',
  deploymentTarget: '11.0',
  // Shares the one-tap scene with the watch face complication (targets/watch-complication).
  entitlements: { 'keychain-access-groups': config.ios.entitlements['keychain-access-groups'] },
});
