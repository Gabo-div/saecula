// Unit tests cover logic (stores, API client, helpers). Screens are covered by
// the Maestro flows, see test:e2e.
// Behind UTC, so a date computed in UTC shows up as the wrong day.
process.env.TZ = 'America/Caracas';

module.exports = {
  preset: 'jest-expo',
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
  // jest-expo's default transformIgnorePatterns assumes a flat node_modules
  // layout; bun nests real packages under node_modules/.bun/<pkg>@<ver>/...,
  // so ".bun" needs to be an allowed path segment too or nothing under it
  // (e.g. @react-native/jest-preset) gets transformed from ESM.
  transformIgnorePatterns: [
    'node_modules/(?!(\\.bun|\\.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|standard-navigation))',
    '/node_modules/react-native-reanimated/plugin/',
    '/node_modules/@react-native/babel-preset/',
  ],
  // packages/shared is outside this folder and has no @babel/runtime of its own.
  modulePaths: ['<rootDir>/node_modules'],
  // notifications.ts transitively imports the real AsyncStorage native module
  // (via @/api/client -> authStore) which throws outside a real app; swap in
  // the package's own jest mock instead of the native binding.
  moduleNameMapper: {
    '^@react-native-async-storage/async-storage$':
      '@react-native-async-storage/async-storage/jest/async-storage-mock',
  },
};
