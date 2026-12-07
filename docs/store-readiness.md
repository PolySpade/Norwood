# Store Readiness, Backend Comparison & Compliance Checklist

> Engineering guidance only — requires review by a Philippine privacy lawyer and a licensed dermatologist before public release.

## 1. Backend Architecture — Firebase (Selected)

The app remains **local-first** (SQLite + encrypted local photo storage). **Firebase** (Auth, Firestore, Storage via Firebase JS SDK, recommended region `asia-southeast1` Singapore, **zero Analytics SDKs**) powers:
- Optional email/password accounts for opt-in cloud backup and subscription restore (`src/firebase/auth.ts`)
- Client-side **AES-256-GCM + PBKDF2-SHA256** end-to-end encrypted backups in Firestore (`users/{uid}/backups/latest`) and encrypted photo blobs in Storage (`users/{uid}/photos/{sessionId}/{viewId}.enc`) (`src/firebase/crypto.ts`, `src/firebase/sync.ts`)
- Owner-isolated security rules (`firestore.rules`, `storage.rules`, `firebase.json`)
- Remote versioned evidence database updates and review-flag overrides (`content/latest`, `content/review_flags` via `src/firebase/contentDelivery.ts`)

Configure `EXPO_PUBLIC_FIREBASE_*` in `.env` (see `.env.example`) and deploy rules with `firebase deploy --only firestore:rules,storage`.

### End-to-End Encrypted (E2EE) Sync Trade-offs
- **Pros:** Zero-knowledge server for progress photos and check-ins; dramatically lowers RA 10173 breach impact.
- **Cons:** User-held recovery key/passphrase cannot be reset by support if lost; server cannot run server-side analytics or render PDFs; slightly larger encrypted payload sizes and client crypto overhead.

## 2. Apple App Store Checklist (Guidelines 1.4.1 & 5.1.3)

- [x] No diagnosis, treatment, or prediction language (`npm run lint:copy` enforces `banned_copy`).
- [x] No automated photo scoring, density estimates, or AI assessment in v1.
- [x] No dose fields or dosing instructions anywhere (`__tests__/db/schema.test.ts` + `copy-lint`).
- [x] Persistent "Not medical advice" disclaimer on Learn, Treatments, Care, Photos, Progress, Onboarding, and Profile.
- [x] No advertising SDKs; health data never shared for marketing/data mining.
- [ ] Exclude local SQLite DB & private photo folder from iCloud backup (`NSURLIsExcludedFromBackupKey`) in native dev build.
- [ ] Add `NSHealthShareUsageDescription`, `NSCameraUsageDescription` strings in `app.json` before EAS production build.

## 3. Google Play Checklist

- [ ] Complete the **Health apps declaration** in Play Console (Wellness & habit tracking + Health Connect read-only categories).
- [x] In-app privacy & consent management screen with per-purpose withdrawal, JSON export, and full data deletion (`src/app/profile.tsx`).
- [x] No legacy Fitbit Web API usage (shut down 2 Nov 2026); uses Health Connect (Android) and Apple HealthKit (iOS) first, with Google Health API (`health.googleapis.com/v4`) as optional cloud fallback.

## 4. Accessibility & Localization Readiness

- [x] Grade badges use distinct shapes + fill style + letter (never color alone).
- [x] Minimum 48dp touch targets (`theme.minTouchTarget`) and contrast ratios verified in `__tests__/ui/theme.test.ts`.
- [x] All UI strings externalized in `src/i18n/en.json` ready for Filipino (`fil.json`) localization.
