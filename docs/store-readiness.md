# Store Readiness & Compliance Checklist

> Engineering guidance only — requires review by a Philippine privacy lawyer before public release. Health content is source-checked, not clinician-reviewed (decision 17); do not claim otherwise in the app or store listing.

## 1. Local-Only Storage Architecture

All user data is stored **strictly locally on-device** with no cloud backend:
- On-device SQLite via `expo-sqlite` + Drizzle ORM (`src/db/schema.ts`, `src/data/sqliteRepository.ts`)
- Private on-device photo storage seam (`src/features/photos/photoLogic.ts`), kept out of the system photo gallery
- Bundled versioned evidence database (`data/evidence-database.json`, validated via `src/content/loader.ts`)
- Zero Analytics or advertising SDKs

## 2. Apple App Store Checklist (Guidelines 1.4.1 & 5.1.3)

- [x] No diagnosis, treatment, or prediction language (`npm run lint:copy` enforces `banned_copy`).
- [x] No automated photo scoring, density estimates, or AI assessment in v1.
- [x] No dose fields or dosing instructions anywhere (`__tests__/db/schema.test.ts` + `copy-lint`).
- [x] Persistent "Not medical advice" disclaimer on Learn, Treatments, Care, Photos, Progress, Onboarding, and Profile.
- [x] No advertising SDKs; health data never shared for marketing/data mining.
- [x] Exclude local SQLite DB & private photo folder from iCloud backup (`NSURLIsExcludedFromBackupKey`) and disable Android Auto Backup (`android:allowBackup="false"`) via `plugins/withPrivacyBackupExclusion.js` and `app.json`.
- [x] Add `NSHealthShareUsageDescription` and `NSCameraUsageDescription` strings in `app.json` (and via `expo-camera` / `plugins/withPrivacyBackupExclusion.js`).

## 3. Google Play Checklist

- [ ] Complete the **Health apps declaration** in Play Console (Wellness & habit tracking + Health Connect read-only categories).
- [x] In-app privacy & consent management screen with per-purpose withdrawal, JSON export, encrypted full backup with photos, and full data deletion (`src/app/profile.tsx`).
- [x] No legacy Fitbit Web API usage (shut down 2 Nov 2026); uses Health Connect (Android) and Apple HealthKit (iOS) first, with Google Health API (`health.googleapis.com/v4`) as optional cloud fallback.

## 4. Accessibility & Localization Readiness

- [x] Grade badges use distinct shapes + fill style + letter (never color alone).
- [x] Minimum 48dp touch targets (`theme.minTouchTarget`) and contrast ratios verified in `__tests__/ui/theme.test.ts`.
- [x] All UI strings externalized in `src/i18n/en.json` ready for Filipino (`fil.json`) localization.
