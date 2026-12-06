/** @type {import('@bacons/apple-targets/app.plugin').Config} */
// The watch face complication and Smart Stack widget, embedded in the Watch app. Free, like the phone's
// lock screen basics: it shows the summary the Watch app last got from the iPhone.
module.exports = {
  type: 'watch-widget',
  name: 'MoondayWatchWidget',
  displayName: 'Moonday',
  bundleIdentifier: '.watch.widget',
  deploymentTarget: '10.0',
  entitlements: {
    'com.apple.security.application-groups': ['group.com.quickquotegroup.moonday'],
  },
  colors: {
    $accent: { color: '#6B4FD8', darkColor: '#B9A6FF' },
  },
};
