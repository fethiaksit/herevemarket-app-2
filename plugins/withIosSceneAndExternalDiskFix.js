const fs = require("fs");
const path = require("path");
const {
  withXcodeProject,
  withPodfile,
  withInfoPlist,
} = require("expo/config-plugins");

function patchExpoModulesJsiForExternalDisk(projectRoot) {
  const scriptPath = path.join(
    projectRoot,
    "node_modules",
    "expo-modules-jsi",
    "apple",
    "scripts",
    "build-xcframework.sh"
  );
  if (!fs.existsSync(scriptPath)) return;

  let script = fs.readFileSync(scriptPath, "utf8");
  if (!script.includes("export COPYFILE_DISABLE=1")) {
    script = script.replace(
      "set -euo pipefail",
      "set -euo pipefail\nexport COPYFILE_DISABLE=1\nexport LC_ALL=C"
    );
  }
  script = script.replace(
    'find "$dir" -type f\n',
    'find "$dir" -type f ! -name \'._*\'\n'
  );
  script = script.replace(
    "find \"${modules_dir}/${PACKAGE_NAME}.swiftmodule\" -type f \\\n    \\( -name '*.private.swiftinterface' -o -name '*.package.swiftinterface' \\) -delete",
    "find \"${modules_dir}/${PACKAGE_NAME}.swiftmodule\" -type f -name '._*' -exec rm -f {} + 2>/dev/null || true\n  find \"${modules_dir}/${PACKAGE_NAME}.swiftmodule\" -type f ! -name '._*' \\\n    \\( -name '*.private.swiftinterface' -o -name '*.package.swiftinterface' \\) -exec rm -f {} +"
  );
  script = script.replace(
    "done < <(find \"${modules_dir}/${PACKAGE_NAME}.swiftmodule\" -name '*.swiftinterface')",
    "done < <(find \"${modules_dir}/${PACKAGE_NAME}.swiftmodule\" -name '*.swiftinterface' ! -name '._*')"
  );
  script = script.replace(
    "done < <(find \"$public_cxx_dir\" -maxdepth 1 -name '*.h' -print0)",
    "done < <(find \"$public_cxx_dir\" -maxdepth 1 -name '*.h' ! -name '._*' -print0)"
  );
  fs.writeFileSync(scriptPath, script, "utf8");
}

/**
 * Ensures native iOS settings survive `npx expo prebuild --clean`:
 * 1. Preserves Apple Development Team ID (B55H3ZMAH2) for automatic code signing on physical devices.
 * 2. Ensures UIApplicationSceneManifest is always present in Info.plist for iOS 27 UIScene lifecycle.
 * 3. Cleans macOS AppleDouble (._*) metadata files on external drives (e.g. /Volumes/KIOXIA)
 *    before CocoaPods autolinking runs and enforces iOS 16.4 minimum deployment target.
 */
function withIosSceneAndExternalDiskFix(config, props = {}) {
  const appleTeamId = props.appleTeamId || "B55H3ZMAH2";
  const minDeploymentTarget = props.deploymentTarget || "16.4";

  config = withInfoPlist(config, (modConfig) => {
    patchExpoModulesJsiForExternalDisk(modConfig.modRequest.projectRoot);
    if (!modConfig.modResults.UIApplicationSceneManifest) {
      modConfig.modResults.UIApplicationSceneManifest = {
        UIApplicationSupportsMultipleScenes: false,
        UISceneConfigurations: {
          UIWindowSceneSessionRoleApplication: [
            {
              UISceneConfigurationName: "Default Configuration",
              UISceneDelegateClassName: "$(PRODUCT_MODULE_NAME).SceneDelegate",
            },
          ],
        },
      };
    }
    return modConfig;
  });

  config = withXcodeProject(config, (modConfig) => {
    const project = modConfig.modResults;
    const configurations = project.pbxXCBuildConfigurationSection();
    for (const key in configurations) {
      const buildConfig = configurations[key];
      if (buildConfig && buildConfig.buildSettings) {
        if (buildConfig.buildSettings.PRODUCT_BUNDLE_IDENTIFIER) {
          buildConfig.buildSettings.DEVELOPMENT_TEAM = appleTeamId;
          buildConfig.buildSettings.CODE_SIGN_STYLE = "Automatic";
        }
        if (buildConfig.buildSettings.IPHONEOS_DEPLOYMENT_TARGET) {
          buildConfig.buildSettings.IPHONEOS_DEPLOYMENT_TARGET = minDeploymentTarget;
        }
      }
    }
    return modConfig;
  });

  config = withPodfile(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    const dotCleanSnippet = [
      "# Clean macOS AppleDouble (._*) files on external drives before autolinking",
      "system('dot_clean', '-m', File.expand_path('..', __dir__)) if File.exist?('/usr/sbin/dot_clean')",
      "",
    ].join("\n");

    if (!contents.includes("dot_clean")) {
      contents = `${dotCleanSnippet}${contents}`;
    }

    const postInstallTargetSnippet = `    react_native_post_install(
      installer,
      config[:reactNativePath],
      :mac_catalyst_enabled => false,
      :ccache_enabled => ccache_enabled?(podfile_properties),
    )

    # Ensure minimum iOS deployment target for Xcode 27 / SDK 58 across all Pod targets
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_config|
        version = build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if version && version.match?(/\\A\\d+(\\.\\d+)*\\z/) &&
           Gem::Version.new(version) < Gem::Version.new('${minDeploymentTarget}')
          build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${minDeploymentTarget}'
        end
      end
    end`;

    contents = contents.replace(
      / {4}react_native_post_install\(\n {6}installer,\n {6}config\[:reactNativePath\],\n {6}:mac_catalyst_enabled => false,\n {6}:ccache_enabled => ccache_enabled\?\(podfile_properties\),\n {4}\)/,
      postInstallTargetSnippet
    );

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  return config;
}

module.exports = withIosSceneAndExternalDiskFix;
