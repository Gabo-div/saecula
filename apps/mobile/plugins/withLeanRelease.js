const { withGradleProperties, withSettingsGradle } = require('expo/config-plugins');

// The developer menu brings Compose, a camera and a barcode reader, for every build.
// expo-image only draws the opening written in JavaScript, which an Android release does
// not have: see src/components/opening/index.tsx.
const DEV_ONLY = ['expo-dev-client', 'expo-dev-launcher', 'expo-dev-menu', 'expo-dev-menu-interface', 'expo-image'];

// expoAutolinking.exclude writes its whole list as one name, so the flags go in the
// only setting that reaches the command untouched.
const EXCLUDE = `if (gradle.startParameter.taskNames.any { it.toLowerCase().contains('release') }) {
  expoAutolinking.searchPaths = [${DEV_ONLY.map((name) => `'--exclude', '${name}'`).join(', ')}]
}
`;

// Release builds go through R8 and leave out what only a developer uses.
module.exports = function withLeanRelease(config) {
  config = withGradleProperties(config, (mod) => {
    for (const key of ['android.enableMinifyInReleaseBuilds', 'android.enableShrinkResourcesInReleaseBuilds']) {
      mod.modResults = mod.modResults.filter((item) => item.key !== key);
      mod.modResults.push({ type: 'property', key, value: 'true' });
    }
    return mod;
  });
  return withSettingsGradle(config, (mod) => {
    if (!mod.modResults.contents.includes(EXCLUDE)) {
      mod.modResults.contents = mod.modResults.contents.replace('expoAutolinking.useExpoModules()', (use) => EXCLUDE + use);
    }
    return mod;
  });
};
