# Master prompt: hair, scalp and stress app (v1.0, consolidated)

This file replaces every earlier master prompt and follow-up prompt. Use it at the root of a fresh repo, with `evidence-database.json` (v1.0.0) saved at `data/evidence-database.json`. `[APP_NAME]` is a placeholder until the name is chosen.

---

## 1. What we are building

A mobile app for iOS and Android, built with Expo, that helps people look after their hair and scalp and manage stress through consistent routines, honest progress tracking and plain-language evidence. It will be sold to the public, starting in the Philippines.

**Positioning: a wellness and habit-tracking app, not a medical app.** It does not diagnose, treat or predict hair loss. This is both a product rule and a store-approval rule (section 9), and it shapes every feature.

The pillars, in priority order:

1. **Routines and reminders** - daily habits, guided massage, care routines and treatment reminders.
2. **Photo progress tracking** - matched monthly photos compared side by side.
3. **Stress tools** - breathing sessions and sleep and stress check-ins, enriched by wearable data.
4. **Learn** - evidence guide, shampoo guide, food and supplements, all rendered from the database.

## 2. Working rules for you (Claude Code)

- Build in the phases in section 11. Finish and demo one phase before starting the next.
- Before installing anything, check current docs. Use the latest stable Expo SDK (SDK 58 was released 15 October 2026) and the versions `npx expo install` selects. Do not rely on remembered package names or APIs, especially for health-data libraries.
- **`data/evidence-database.json` is the only source of health content.** Never write a health claim, routine step, timing, label fact, ingredient, statistic or tip into code or copy that is not in that file. If content is missing, add `TODO(content)` and tell me.
- **Review flags.** Any entry carrying `needs_source`, `needs_clinical_review`, `needs_nutritionist_review`, `cautions_needs_clinical_review` or `stop_and_see_doctor_needs_review` is built but hidden behind a remote content flag until I clear it, unless this prompt says to show it with a caution line.
- **Copy lint in CI.** Fail the build if any string in `banned_copy` appears in user-facing text. Also enforce each section's `allowed_claims` and `app_rules`.
- **No doses.** No dose field or dose suggestion anywhere. The only amounts that may appear are those inside `label_facts` and `mix`, shown with their source.
- **No brands, rankings, shop or affiliate links.**
- TypeScript strict mode. Tests for the data layer, streaks, reminder scheduling, gates and insights calculations.
- Ask me before adding any third-party SDK that sends data off the device. No advertising SDKs at all.

## 3. Users and core loop

- **Primary user:** an adult who has noticed thinning, shedding or scalp problems, is anxious about it and wants a clear plan.
- **Core loop:** morning check-in (10 seconds) -> today's timeline of routines and reminders -> evening stress check-in -> monthly photo session -> monthly review.
- **Tone:** calm and factual. Hair loss is emotionally loaded; never use fear, countdowns, shaming or before/after promises.

## 4. Onboarding

In this order:

1. **Age gate:** 18 and over only.
2. **Not-a-medical-device notice**, acknowledged.
3. **Consent screens** (section 9), one purpose per screen, each separately accepted.
4. **Goals:** any of hair, scalp, stress, sleep.
5. **Hair profile** (4.1).
6. **Safety screener** built from `see_a_doctor_triggers`. Any tick shows a "worth seeing a dermatologist" card with the reason. The user can still continue.
7. **Current treatments:** "Are you already using any of these?" listing the treatment presets (5.5). Selected ones are set up after onboarding.
8. **Routine template** from `routine_templates`, then edit.
9. **Optional:** connect a wearable, schedule the first photo session.

### 4.1 Hair profile
Source: `hair_profile`.

- First screen: the `quick_picks` as large cards, including "Straight, flat, gets oily fast, low volume", plus "Set it up myself". A quick pick prefills its `sets` values and goes to a review screen where every answer is editable.
- Then one question per screen from `questions`. Skippable.
- Closing summary card, "Your hair profile".
- **Never ask about ethnicity or race, and never infer traits** from name, language or location. Quick-pick `note` text is background for us, not user-facing.
- Stored locally with other health data. Editable under Profile > My hair.
- Apply `hair_profile.effects`: preselect the shampoo profile; oily scalp sets oil routines to lengths only; flaky or itchy scalp triggers the scalp oil gate; flat plus oily hides heavy leave-in suggestions.
- Wherever a default was changed by the profile, show "Based on your hair profile" with an edit link.
- Render `hair_profile.background` as a Learn article, keeping `why_it_matters` marked as our interpretation.

## 5. Routines

All routine types appear on one **Today timeline**, ordered by time. On wash days the suggested layout is: massage or oil routine, shampoo, dry, topical treatment. Label it "a common sequence" and let users reorder. The app never comments on combinations.

### 5.1 Habits and reminders
- Habits come from the database (`interventions` where `trackable_as_habit` is true, `stress_and_recovery_tools`, `system_habits`, `nutrition.optional_habits`) or are user-defined with a name, schedule and optional timer.
- Local notifications per habit, quiet hours and a single daily digest option.
- Streaks with a forgiving rule: one missed day per week does not break a streak.

### 5.2 Guided massage
Source: `massage`. Nothing hard-coded.

- **Routine picker** showing the four routines with length, frequency, goal, the study each is based on and its `fidelity` note in plain view.
- **Guided player:** top-down head map with the active zone highlighted, technique name and one-line instruction, an illustration slot, step timer and overall progress. A pulse every 1-2 seconds cues the hold-and-move rhythm for press, pinch and stretch. Haptics and optional voice cues on step changes. Works offline, keeps the screen awake, resumes after interruption.
- **Region rotation:** press-pinch-stretch routines pick the region of the day automatically.
- **Device mode:** `daily_4` offers a plain 4-minute timer.
- **Before each session:** the `pre_session_check`. "Yes" skips the session and shows the dermatologist card.
- **First session only:** `shedding_notice` and `technique_rules`, acknowledged.
- **Pressure wording** only from `pressure_guidance_for_app`. Never show study force numbers or the redness target.
- **Tracking** per `tracking.copy_rule`: sessions this week, streak, total hours as a neutral stat with no target.
- `wind_down` uses the same before-and-after stress rating as the breathing player.
- Each routine has an "About the evidence" sheet built from `massage.studies`.

### 5.3 Care routines (oils and pre-shower)
Source: `care_routines`.

- **Multi-step player:** each step shows its label; timed steps count down in the background and send a local notification when done (for example the 10-minute leave-on before a shower). A step with `massage_routine` launches the massage player inline.
- **Shipped routines:** pre-shower coconut oil, rosemary and coconut scalp treatment, wash-day stack.
- **Evidence in view:** every card shows grade plus the `supported` and `not_studied` lines.
- **Scalp oil gate:** evaluate `scalp_oil_gate.block_scalp_oil_when` before any routine that puts oil on the scalp. When blocked, offer lengths-only with the explanation.
- **Patch test flow:** required once before `rosemary_coconut_scalp`, with 24- and 48-hour check-in notifications. Any reaction blocks the routine.
- **"Something feels wrong" button** on every step applies `stop_rules`.
- **Mix card:** show `mix.dilution`, its `rule` and the ready-made alternative, with a "check with a pharmacist or dermatologist" line until `dilution_basis` is cleared.
- **Custom routines:** users can build their own steps and timers. These always carry the fixed "not reviewed" label and never show a grade.

### 5.4 Stress tools
- **Paced breathing player:** presets and custom inhale, hold and exhale timings, 2-10 minutes, animation plus haptics, offline.
- Before and after stress rating around each session.
- If a wearable is connected, show that day's sleep and resting heart rate beside the check-in.
- No hair claim on any stress tool (`hair_claim_allowed: false`).

### 5.5 Treatment presets
Source: `treatment_presets`. Entry points: onboarding step 7 and Today > Add > Treatment.

**Every preset**
- Runs its `gate` first.
- Opens with the fixed line: follow your own product label or your doctor's instructions.
- Three tabs: **Routine** (`steps`), **What the label says** (`label_facts` with sources), **Evidence** (the linked intervention).
- "Something feels wrong" button listing `stop_and_see_doctor`, opening the side-effect log and the dermatologist or prescriber card.
- Feeds the doctor export: schedule, adherence, logged side effects.
- No dose field.

**Minoxidil (topical)**
- Variant picker (solution or foam) and schedule picker (once or twice daily) with the `default_schedule` helper text.
- Step-through routine with an optional drying timer.
- Twice-daily schedules: if the second application is logged under 8 hours after the first, show "Labels suggest spacing doses about 12 hours apart."
- Checkpoints at 2 and 4 months quoting the label timeline and prompting a photo session. No judgement about whether it is working.
- If the screener shows sudden or patchy loss, show the matching label fact and the dermatologist card before setup.

**Ketoconazole shampoo**
- Strength picker: 1% over-the-counter, or 2% prescribed (gate).
- Weekday picker enforcing a 3-4 day gap.
- Course counter ("Week 3 of 8"). At 8 weeks show `after_course` and pause reminders until the user chooses.
- At week 4 ask whether flaking has improved; if not, show the see-a-doctor label fact.
- Fills the shampoo slot of the wash-day stack on its days.
- States plainly: labelled for dandruff; hair-loss use is off-label with grade C evidence.

**Finasteride**
- Gate: "A doctor prescribed this for me." Not shown to users who selected female or are under 18.
- One daily reminder, one-tap "Taken".
- Checkpoints at 3 and 12 months quoting the label timeline and prompting photos.
- Persistent side-effect log shortcut and the neutral side-effect card from the evidence entry.
- "Before a blood test" tip from the PSA label fact.

**Other prescription:** name, schedule, reminder, side-effect log. No label facts.

**Generic presets** remain for anything else: daily tablet, twice-daily topical, shampoo on set weekdays, every-N-days procedure.

**Side-effect log:** free text plus date, optional link to a treatment. The app records and never interprets.

## 6. Tracking

### 6.1 Photo progress
- Guided capture for the five `photo_protocol.views`, with a semi-transparent ghost overlay of the previous photo and a lighting check.
- Side-by-side and slider comparison between any two dates per view.
- Private journal note per session.
- **No automated scoring, density estimates or AI assessment of photos in v1.**
- Photos live in the app's private storage, encrypted, excluded from the system gallery. Cloud backup is off by default and opt-in.

### 6.2 Check-ins and logs
- Morning: sleep quality 1-5, prefilled with wearable sleep duration if connected.
- Evening: stress 1-5 with optional tags.
- Weekly scalp check-in: itch, flaking, oiliness, tenderness (0-3 each), shedding versus usual, and whether the user thinks it is shedding or breakage.
- Event log: illness, major stressor, diet change, new medicine. Shown as markers on every trend chart.
- If scalp symptoms or "more shedding" persist past the thresholds in `see_a_doctor_triggers`, show the dermatologist card.

### 6.3 Insights
- Monthly review: adherence per routine, check-in trends, photo pairs, events.
- Personal patterns only, phrased as observations, with at least 4 weeks of data and the sample size shown.
- Never state or imply that a pattern explains or predicts the user's hair loss.

### 6.4 Doctor export
A PDF with dated photo pairs, hair profile, active treatments and adherence, routine adherence, supplement log, side-effect log and event log.

## 7. Learn

All rendered from the database. A persistent "Not medical advice" footer.

### 7.1 Evidence guide
- Hair-loss types and interventions, each with grade badge, what studies found, limitations and tappable sources. Grade legend from `meta.grade_scale` on list screens.
- `requires_clinician: true` items show a fixed "talk to a doctor first" banner. Honor each `app_note`.
- "What's new in research" from `research_updates`.
- A "four mechanisms" explainer showing how the main options work differently, using our grades.
- Explainers for "is it working?" expectations and shedding versus breakage: build, but keep hidden until the matching `content_gaps` are filled.
- `community_guides` and `community_insights` are background for us. Never show their text in the app; honor `excluded_from_app`.

### 7.2 Shampoo and washing
Source: `shampoo_guide`. Follow its `app_rules`.

- `honest_summary` at the top.
- "Your match": the profile preselected from the hair profile, with a switcher.
- Each profile shows: who it is for, **Look for**, **Go easy on** (or **Ingredients to check** for the sensitive profile), **How often to wash**, **See a doctor if**, and the `evidence_note`, always visible.
- Wash frequency card showing the finding and its funding limitation together.
- Myths list; hide entries marked `needs_source`.
- **Ingredient checker:** the user pastes or types an ingredient list; the app highlights matches against `ingredients_to_check` and the anti-dandruff actives. Normalized, case-insensitive string matching. Output wording: "Contains 2 ingredients some sensitive scalps react to", never "bad" or "unsafe". No scoring, barcode scanning or product database.
- Optional "Wash day" habit with a neutral weekly count.

### 7.3 Food and supplements
Source: `nutrition`. Follow `nutrition.app_rules`.

- `honest_summary` at the top.
- Supplement cards: verdict line, grade, what studies found, cautions, tip, sources.
- "Foods to favor" and "Go easy on", each tip with its evidence line and `strength` label visible.
- "Not enough evidence" list at the bottom.
- `local_examples` hidden until its review flag is cleared.
- Optional habits from `optional_habits`, off by default, following each `copy_rule`. The sugary-drink counter is neutral: no warnings, shaming or streak penalties.
- Supplement log: name and schedule only, included in the doctor export. If biotin is logged, apply `in_app_reminder`.
- No calorie or weight features, meal plans or food scoring. Wording uses "limit" and "go easy on".

### 7.4 Content delivery
Content is versioned. Ship it bundled and fetch updates from our backend so corrections do not need an app release. Review flags are remotely controllable.

## 8. Wearable and health data

**The legacy Fitbit Web API no longer exists.** Google turned it off on 2 November 2026; requests return HTTP 410. Do not use any Fitbit Web API tutorial, SDK or OAuth flow.

Build a `HealthDataProvider` interface with three implementations, in this order:

| Provider | Covers | Notes |
|---|---|---|
| Apple HealthKit (iOS, on device) | Apple Watch and anything that writes to Apple Health | No backend needed. Needs a development build, not Expo Go. |
| Health Connect (Android, on device) | Any wearable whose app syncs to Health Connect (confirm which do) | No backend needed. Needs the Play Console health declaration. |
| Google Health API (cloud) | Fitbit devices and Pixel Watch directly | Successor to the Fitbit Web API. REST at `health.googleapis.com/v4`, Google OAuth 2.0. All scopes are Restricted, so Google requires a privacy and security review. Users must have set up the Google Health app first; handle the "account not linked" error with a clear prompt. |

- Start with the two on-device providers. Add the Google Health API only if coverage proves insufficient; if we do, start Google's verification early.
- Read-only. Wanted: sleep duration and stages, resting heart rate, heart rate variability, steps or activity. Confirm each type exists in each provider's current docs before designing around it, and degrade gracefully.
- Minimum permissions, explained before each system prompt. Users can disconnect and delete imported data at any time.
- Store daily summaries only.

## 9. Compliance (build in, do not bolt on)

Engineering guidance, not legal advice. A Philippine privacy lawyer and a dermatologist need to review before public launch.

**App Store (Apple)**
- Guideline 1.4.1: apps that could give inaccurate health information or be used for diagnosis or treatment get extra scrutiny, and accuracy claims about health measurements need disclosed methodology. Hence no photo scoring, no diagnostic language, no doses.
- Guideline 5.1.3: health data may not be used for advertising, marketing or data mining, or sold. Personal health information may not be stored in iCloud.

**Google Play**
- Complete the Health apps declaration in Play Console.
- In-app privacy policy link and a clear not-a-medical-device disclaimer.
- No health claims that contradict medical consensus.

**Philippines Data Privacy Act (RA 10173)**
- Health information is sensitive personal information; processing is generally prohibited without a lawful basis such as consent.
- Consent must be freely given, specific, informed, recorded, separate per purpose and withdrawable.
- Build: per-purpose consent records, in-app data export, in-app account and data deletion, and a breach-response runbook supporting notification within 72 hours.

**Product rules that follow**
- No ads, no selling or sharing user data, no affiliate links.
- Analytics, if any, are opt-in and never include health fields or photos.
- Never host recipes, sourcing or dosing for self-mixed or experimental compounds.

## 10. Architecture and design

- **Local-first.** Fully usable with no account. SQLite on device (Drizzle or similar) is the source of truth; photos in encrypted app storage.
- **Optional account** for backup and sync, required for subscription restore. Propose a backend (for example Supabase or Firebase) with a short comparison covering Philippine data-residency options, row-level security and cost, and wait for my choice.
- End-to-end encrypted sync for photos and check-ins if feasible; tell me the trade-offs first.
- **Navigation:** Expo Router with tabs Today, Progress, Calm, Learn, Profile.
- **State:** keep it simple (Zustand or React Query over the local database).
- **Subscriptions** through store in-app purchases, behind an `Entitlements` interface. Draft split for me to confirm. Free: habits, massage, care routines, treatment reminders, check-ins, breathing, all of Learn. Paid: unlimited photo history, wearable insights, doctor export, cloud backup.
- **Data model, first pass:** `hair_profile`, `habit`, `habit_schedule`, `habit_log`, `routine_run`, `routine_step_log`, `treatment`, `treatment_log`, `side_effect`, `patch_test`, `supplement`, `checkin_morning`, `checkin_evening`, `scalp_checkin`, `life_event`, `photo_session`, `photo`, `breathing_session`, `health_daily_summary`, `consent_record`, `content_version`. Every table has `id`, `created_at`, `updated_at`, `deleted_at`.
- **Design:** clean, calm, data-forward; dark and light themes; one accent color; grade badges use shape and letter, not color alone; large touch targets, system font scaling, VoiceOver and TalkBack labels.
- English first; structure all strings for Filipino localization.

## 11. Build phases

1. **Foundation** - project setup, navigation, theme, local database, content loader with review flags, copy lint.
2. **Onboarding** - age gate, notice, consent, goals, hair profile, safety screener.
3. **Habits and Today** - habits, schedules, reminders, streaks, Today timeline.
4. **Guided massage** - player, routines, safety checks, tracking.
5. **Care routines** - multi-step player, scalp oil gate, patch test, custom routines.
6. **Treatments** - presets, gates, label tabs, side-effect log.
7. **Check-ins and Calm** - check-ins, event log, breathing player.
8. **Photos** - guided capture, encrypted storage, comparison.
9. **Learn** - evidence guide, shampoo guide with ingredient checker, food and supplements.
10. **Health data** - provider interface, HealthKit, Health Connect, daily summaries.
11. **Insights and export** - monthly review, observations, doctor PDF.
12. **Accounts and paid tier** - backend, sync, subscriptions, deletion and export.
13. **Store readiness** - privacy screens, store declarations, accessibility pass, test builds.

## 12. Tests that must exist

- Gates: finasteride preset cannot be created without confirmation and is not listed for excluded users; scalp oil gate blocks correctly; patch test blocks on reaction.
- No screen renders a numeric dose outside `label_facts` and `mix`.
- Ketoconazole weekday picker rejects gaps under 3 days; course counter pauses at 8 weeks.
- Hair profile effects apply and are reversible when the profile changes.
- Massage step timings sum to each routine's stated minutes; region rotation cycles.
- Ingredient checker is case-insensitive and ignores punctuation.
- Entries with review flags are hidden when the flag is on.
- Copy lint passes on all strings.

## 13. First reply

Start with phase 1. Before writing code, reply with: the exact Expo SDK and key package versions you will use after checking current docs, the folder structure, a list of every database entry currently hidden by a review flag, and any questions about this spec.

## 14. Open decisions for the owner

- App name and brand.
- Backend choice, and whether accounts launch in v1.
- Free versus paid split and price.
- iOS and Android together, or one first.
- Who does the dermatologist, pharmacist, nutritionist and privacy reviews.
- Illustrations for massage techniques and minoxidil application.
- Whether to add the Google Health API after launch.
