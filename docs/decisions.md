# Build decisions (owner said "resolve"; these are Claude's defaults, change any of them)

Recorded 2026-11-27. Each one answers a question raised before phase 1.

1. **Flagged stress tools stay usable.** `paced_breathing`, `sleep_checkin` and `stress_checkin` carry `needs_source`. The tool itself (timer, check-in form) is shown; the entry's evidence text is hidden until the flag is cleared.
2. **Flagged shampoo profiles.** `oily_flat` and `dry_damaged` stay hidden per the spec. A user matched to a hidden profile sees the `balanced` profile with a "more guidance coming" note. No caution-line exception was granted.
3. **Sex question.** A skippable "Sex" question (female / male / prefer not to say) is added to onboarding beside the hair profile, stored locally. Finasteride is listed only when the answer is male; "prefer not to say" and skipped both hide it.
4. **Breathing presets.** No timings exist in the database. The player ships with custom timings only and a `TODO(content)` for presets.
5. **Prose rules become structured fields.** Where the spec needs machine-readable rules (hair profile effects, scalp oil gate, doctor-trigger thresholds, treatment schedules and checkpoints), a `rules` block is added to the database next to the prose it was derived from, with numbers copied from that prose only. Each addition is listed for owner review before the phase that uses it ships.
6. **Ingredient checker terms.** A matchable name list is added to the database under the same review process as 5; until reviewed it is flagged `needs_source`.
7. **Missing content** (generic preset copy, finasteride side-effect card, four-mechanisms explainer, region rotation order, lengths-only rosemary variant, per-fact label sources) is `TODO(content)` and the feature that needs it is hidden.
8. **Fixed interface strings** (notices, consent, dermatologist card, banners) are drafted by Claude in `src/i18n/en.json` as non-health wording, all marked for owner and lawyer review.
9. **Dose definition.** A dose is an instruction to the user about how much to take or apply. Study strengths inside evidence text ("5% minoxidil") are allowed. Massage force and rpm numbers are never shown.
10. **Copy lint** matches banned phrases as whole words, case-insensitive. Strings under the `disclaimer.` key prefix in `en.json` are exempt, so "does not diagnose" is allowed there only.
11. **Minoxidil and the screener.** Card only, not a block: show the label fact and the dermatologist card before setup; the user can continue.
12. **Prescribed 2% ketoconazole** is free-form (doctor's directions). The 3-4 day gap and 8-week course apply to 1% only.
13. **Interventions as habits.** Only interventions with `requires_clinician` false are offered as plain habits. Clinician-only ones are reachable through treatment presets.
14. **Prose-only review markers** (`mix.dilution_basis`, `patch_test.basis`) are treated as active `needs_clinical_review` flags.
15. **Stack.** Drizzle 0.45 (stable), i18next, Zustand, zod for content validation. Routes live in `src/app/` (the SDK 58 template default).
16. **Storage.** Everything is stored locally on-device in SQLite (`expo-sqlite` + Drizzle ORM via `src/data/sqliteRepository.ts`), with the evidence database bundled directly in the app. No cloud backend is integrated for now.
17. **No clinician review (owner, 2026-12-25).** A dermatologist or nutritionist review is not available. Content is checked against published sources instead (`docs/content-research.md`) and the app must never claim or imply that a clinician reviewed it. The homemade rosemary mix strength stays flagged so its pharmacist caution keeps showing.
18. **Full backup.** One encrypted file (AES-256-GCM) with all data and photos, made and restored in Profile (`src/features/privacy/fullBackup.ts`). The key comes from a random recovery code made on the phone, not a chosen password. We cannot recover a lost code. It is free on every plan. Restoring replaces all data but never the plan, app lock or wearable connection.
19. **Reminder buttons.** Taken, Done and Snooze (30 minutes) open the app, because a background-only tap is lost when the app is not running. Habits that stand for a guided activity get Snooze only.
20. **Screen rules.** Today opens with the day's plan. Long content is folded (`Disclosure`), on/off settings use `SwitchRow`, and ratings and the hairline check start with nothing chosen so the app never suggests an answer. Amber `CautionCard` is for safety only, never for paid features. Dates and times use `useFormat`. Removing a habit archives it, so its history stays.
