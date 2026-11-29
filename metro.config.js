const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// node_modules içindeki gereksiz şeyleri izleme
config.watchFolders = [];

// macOS ve harici disk (AppleDouble ._* dosyaları) için watcher/resolver engellemesi
const existingBlockList = Array.isArray(config.resolver.blockList)
  ? config.resolver.blockList
  : config.resolver.blockList
  ? [config.resolver.blockList]
  : [];

config.resolver.blockList = [
  ...existingBlockList,
  /.*\/node_modules\/.*\/\.git\/.*/,
  /(^|[\\/])\._[^\\/]+$/,
];

module.exports = config;
