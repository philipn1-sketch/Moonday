// Android has no home screen widget, Watch or Siri yet: expo-widgets is iPhone only, and loading the
// widget files there crashes the app at launch (as it did in Nuzzle). Same stand ins as the web preview.
export * from './glance.web';
