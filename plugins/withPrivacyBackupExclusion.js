/**
 * Expo config plugin for local-only health data backup hardening:
 * - Android: sets `android:allowBackup="false"` and removes Auto Backup /
 *   data-extraction rules so SQLite databases and encrypted photos are never
 *   backed up to cloud storage automatically.
 * - iOS: ensures `NSHealthShareUsageDescription` is present in Info.plist and
 *   injects an idempotent AppDelegate helper that marks `Documents/SQLite` and
 *   `Documents/private_photos` with `NSURLIsExcludedFromBackupKey = true`.
 */
const {
  AndroidConfig,
  createRunOncePlugin,
  withAndroidManifest,
  withAppDelegate,
  withInfoPlist,
} = require('expo/config-plugins');

const HEALTH_SHARE_DESCRIPTION =
  'Allow $(PRODUCT_NAME) to read daily sleep, resting heart rate, HRV, and step summaries for your personal wellness trends.';

const SENTINEL = '// [withPrivacyBackupExclusion]';

const SWIFT_HELPER = `${SENTINEL}
  private func excludeSensitiveDirectoriesFromBackup() {
    let fileManager = FileManager.default
    guard let documentsUrl = fileManager.urls(for: .documentDirectory, in: .userDomainMask).first else {
      return
    }
    for folder in ["SQLite", "private_photos"] {
      var dirUrl = documentsUrl.appendingPathComponent(folder, isDirectory: true)
      if !fileManager.fileExists(atPath: dirUrl.path) {
        try? fileManager.createDirectory(at: dirUrl, withIntermediateDirectories: true)
      }
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? dirUrl.setResourceValues(values)
    }
  }
`;

const OBJC_HELPER = `${SENTINEL}
- (void)excludeSensitiveDirectoriesFromBackup {
  NSFileManager *fileManager = [NSFileManager defaultManager];
  NSURL *documentsUrl = [[fileManager URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask] firstObject];
  if (!documentsUrl) {
    return;
  }
  for (NSString *folder in @[@"SQLite", @"private_photos"]) {
    NSURL *dirUrl = [documentsUrl URLByAppendingPathComponent:folder isDirectory:YES];
    if (![fileManager fileExistsAtPath:dirUrl.path]) {
      [fileManager createDirectoryAtURL:dirUrl withIntermediateDirectories:YES attributes:nil error:nil];
    }
    [dirUrl setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:nil];
  }
}
`;

function applyAndroidNoBackup(androidManifest) {
  const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(androidManifest);
  mainApplication.$['android:allowBackup'] = 'false';
  delete mainApplication.$['android:fullBackupContent'];
  delete mainApplication.$['android:dataExtractionRules'];
  return androidManifest;
}

function injectIosBackupExclusion(contents, language) {
  if (typeof contents !== 'string' || contents.includes(SENTINEL)) {
    return contents;
  }

  if (language === 'swift') {
    let next = contents;
    const launchCall = '    excludeSensitiveDirectoriesFromBackup()\n';
    const launchRegex =
      /(didFinishLaunchingWithOptions[\s\S]*?\{[^\S\r\n]*\r?\n)/;
    if (launchRegex.test(next)) {
      next = next.replace(launchRegex, `$1${launchCall}`);
    }
    const lastBrace = next.lastIndexOf('}');
    if (lastBrace !== -1) {
      next = `${next.slice(0, lastBrace)}\n${SWIFT_HELPER}\n${next.slice(lastBrace)}`;
    } else {
      next = `${next}\n${SWIFT_HELPER}`;
    }
    return next;
  }

  // Objective-C / Objective-C++ fallback
  let next = contents;
  const launchCall = '  [self excludeSensitiveDirectoriesFromBackup];\n';
  const launchRegex =
    /(didFinishLaunchingWithOptions[\s\S]*?\{[^\S\r\n]*\r?\n)/;
  if (launchRegex.test(next)) {
    next = next.replace(launchRegex, `$1${launchCall}`);
  }
  const endIndex = next.lastIndexOf('@end');
  if (endIndex !== -1) {
    next = `${next.slice(0, endIndex)}\n${OBJC_HELPER}\n${next.slice(endIndex)}`;
  } else {
    next = `${next}\n${OBJC_HELPER}`;
  }
  return next;
}

const withPrivacyBackupExclusion = (config) => {
  config = withAndroidManifest(config, (modConfig) => {
    modConfig.modResults = applyAndroidNoBackup(modConfig.modResults);
    return modConfig;
  });

  config = withInfoPlist(config, (modConfig) => {
    if (!modConfig.modResults.NSHealthShareUsageDescription) {
      modConfig.modResults.NSHealthShareUsageDescription = HEALTH_SHARE_DESCRIPTION;
    }
    return modConfig;
  });

  config = withAppDelegate(config, (modConfig) => {
    modConfig.modResults.contents = injectIosBackupExclusion(
      modConfig.modResults.contents,
      modConfig.modResults.language
    );
    return modConfig;
  });

  return config;
};

const plugin = createRunOncePlugin(
  withPrivacyBackupExclusion,
  'with-privacy-backup-exclusion',
  '1.0.0'
);

plugin.applyAndroidNoBackup = applyAndroidNoBackup;
plugin.injectIosBackupExclusion = injectIosBackupExclusion;
plugin.HEALTH_SHARE_DESCRIPTION = HEALTH_SHARE_DESCRIPTION;

module.exports = plugin;
