/**
 * Babel configuration for Expo.
 * Tells Metro bundler how to transform React Native and Reanimated code.
 */
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
  };
};

