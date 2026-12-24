/**
 * @jest-environment node
 */
import fs from 'node:fs';
import path from 'node:path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../../plugins/withPrivacyBackupExclusion');

const ROOT = path.resolve(__dirname, '../..');

describe('withPrivacyBackupExclusion config plugin', () => {
  it('disables Android Auto Backup and strips fullBackupContent/dataExtractionRules', () => {
    const manifest = {
      manifest: {
        application: [
          {
            $: {
              'android:name': '.MainApplication',
              'android:allowBackup': 'true',
              'android:fullBackupContent': '@xml/secure_store_backup_rules',
              'android:dataExtractionRules': '@xml/secure_store_data_extraction_rules',
            },
          },
        ],
      },
    };

    const result = plugin.applyAndroidNoBackup(manifest);
    const appAttrs = result.manifest.application[0].$;
    expect(appAttrs['android:allowBackup']).toBe('false');
    expect(appAttrs['android:fullBackupContent']).toBeUndefined();
    expect(appAttrs['android:dataExtractionRules']).toBeUndefined();
  });

  it('injects iOS backup exclusion into Swift AppDelegate idempotently', () => {
    const swiftSource = `import Expo
import UIKit

@UIApplicationMain
public class AppDelegate: ExpoAppDelegate {
  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}
`;

    const once = plugin.injectIosBackupExclusion(swiftSource, 'swift');
    expect(once).toContain('excludeSensitiveDirectoriesFromBackup()');
    expect(once).toContain('"SQLite", "private_photos"');
    expect(once).toContain('isExcludedFromBackup = true');

    const twice = plugin.injectIosBackupExclusion(once, 'swift');
    expect(twice).toBe(once);
  });

  it('injects iOS backup exclusion into Objective-C AppDelegate idempotently', () => {
    const objcSource = `@implementation AppDelegate
- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)launchOptions {
  return YES;
}
@end
`;

    const once = plugin.injectIosBackupExclusion(objcSource, 'objc');
    expect(once).toContain('[self excludeSensitiveDirectoriesFromBackup];');
    expect(once).toContain('NSURLIsExcludedFromBackupKey');
    const twice = plugin.injectIosBackupExclusion(once, 'objc');
    expect(twice).toBe(once);
  });
});

describe('app.json privacy and security configuration', () => {
  it('enables SQLCipher, disables Android SecureStore backup, sets HealthKit copy, and registers plugin', () => {
    const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')) as {
      expo: {
        ios?: { infoPlist?: Record<string, string> };
        plugins?: (string | [string, Record<string, unknown>])[];
      };
    };

    const plugins = appJson.expo.plugins ?? [];
    const sqlitePlugin = plugins.find(
      (entry): entry is [string, Record<string, unknown>] =>
        Array.isArray(entry) && entry[0] === 'expo-sqlite'
    );
    const secureStorePlugin = plugins.find(
      (entry): entry is [string, Record<string, unknown>] =>
        Array.isArray(entry) && entry[0] === 'expo-secure-store'
    );

    expect(sqlitePlugin?.[1]).toMatchObject({ useSQLCipher: true });
    expect(secureStorePlugin?.[1]).toMatchObject({ configureAndroidBackup: false });
    expect(appJson.expo.ios?.infoPlist?.NSHealthShareUsageDescription).toBeTruthy();
    expect(plugins).toContain('./plugins/withPrivacyBackupExclusion');
  });
});
