# Breach-Response Runbook (Philippine Data Privacy Act — RA 10173)

**Scope:** Personal and sensitive personal information processed by `[APP_NAME]` (hair profile, routine logs, check-ins, treatment schedules, side-effect notes, progress photos, daily wearable summaries, and consent records).

> Engineering guidance only — must be reviewed by a Philippine privacy lawyer and Data Protection Officer (DPO) before public launch.

## 1. Notification Timeline (72-Hour NPC Rule)

Under RA 10173 and NPC Circular 16-03, when a personal data breach meets the mandatory notification threshold (sensitive personal information acquired by an unauthorized person and likely to give rise to a real risk of serious harm):

| Window | Owner | Action |
|---|---|---|
| **0 – 4 hours** | On-call Engineer / DPO | Detect, confirm scope, contain access (revoke tokens/keys, rotate secrets, isolate affected backend/storage). |
| **4 – 24 hours** | Security & DPO | Determine affected data categories, approximate user count, whether data was encrypted at rest (device SQLCipher / E2EE photo blobs), and root cause. |
| **24 – 48 hours** | DPO & Legal Counsel | Draft National Privacy Commission (NPC) DBNMS notification and affected-user notices (nature of breach, sensitive data involved, mitigation taken, steps users can take, DPO contact details). |
| **Within 72 hours** | DPO | Submit formal notification to the NPC and notify affected data subjects. |
| **Within 5 days** | DPO & Engineering | Submit full post-incident report to NPC if initial 72-hour filing was preliminary; publish corrective controls. |

## 2. Local-First Risk Reduction

- Users without optional cloud backup keep all health records and encrypted photos **strictly on-device**. A server compromise does not expose local-only users.
- Health data is never sent to analytics or advertising SDKs (none are included).
- No personal health information is stored in iCloud.

## 3. Incident Containment Checklist

1. Freeze affected API credentials, database roles, and storage buckets.
2. Preserve immutable audit logs (do not overwrite forensic evidence).
3. Verify whether exposed blobs were end-to-end encrypted and whether user keys remained strictly on-device.
4. Prepare in-app and email/push notices in plain English (and Filipino when localized).
5. Record all actions with UTC timestamps for the NPC compliance file.
