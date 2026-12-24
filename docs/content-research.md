# Content Research Dossier (Reviewer Sign-Off Pack)

> **Update 2026-12-25: owner decision, no clinician review.** The owner cannot arrange a dermatologist or nutritionist review and accepted AI-assisted source checking instead. "Keep the flag until sign-off" notes below are superseded. The app must never claim clinician review.
>
> - All PubMed and PMC IDs in the database were resolved. One was wrong: the caffeine trial cited PMID 29055954 (a retracted, unrelated cancer paper); the correct ID is **29055953**. PMID 42924877 is now confirmed.
> - Flags cleared after checking: traction alopecia, finasteride warnings, do-not-massage list, other care cautions, two shampoo profiles, caffeine myth, saw palmetto cautions, nutrient foods, Philippine food examples, patch-test basis and the three stress tools.
> - Post-microneedling wait is now "at least 3 days". Facial-skin studies measured barrier recovery within about 72 hours (PMID 22882208, 28657367); there is no scalp-specific study. The earlier 96-hour figure had no source.
> - Post-transplant wait follows the NHS "first 2 weeks" advice plus surgeon clearance. The earlier 2-to-4-week range had no source.
> - Still flagged on purpose: the homemade rosemary mix strength. No clinical source was found, and the flag keeps the "check with a pharmacist or dermatologist" line on screen.
> - Not verified: the EMA finasteride page blocked automated access, so the patient-card fact now cites the UK regulator only. Galunggong had no nutrient entry checked.

> Compiled 2026-12-20 from primary PubMed/PMC papers, dermatology references, and Philippine regulatory/nutrition sources.
> **Status:** Engineering research summary for dermatologist and registered nutritionist-dietitian (RND) review before clearing existing `needs_source` / `needs_clinical_review` / `needs_nutritionist_review` flags in `data/evidence-database.json`.

---

## 1. Traction Alopecia Summary
- **Primary sources:**
  - Billero V, Miteva M (2018). *Traction alopecia: the root of the problem.* Clin Cosmet Investig Dermatol. **PMID `29670386` / `PMC5896661`**.
  - DermNet NZ: <https://dermnetnz.org/topics/traction-alopecia>
- **Key findings:**
  - Caused by repetitive, long-term mechanical pulling/tension on follicles (tight ponytails, buns, braids, cornrows, dreadlocks, weaves, heavy extensions, occupational headgear).
  - Risk accelerates when tight styling is combined with chemical relaxers or straighteners.
  - Early signs: tenderness, small follicular bumps (folliculitis), broken hairs, and recession along margins; classic clinical hallmark is the **"fringe sign"** (spared thin hairs along the very edge of the hairline).
  - **Reversibility:** Fully reversible in early non-scarring stages when pulling stops promptly; years of chronic tension can cause scarring alopecia with permanent loss.
- **Database action:** Ready-to-review draft text and primary URLs added to `hair_loss_types` (`id: "traction"`) while preserving `needs_source: true` until clinician sign-off.

---

## 2. Evidence for Breathing, Sleep & Stress Tools
- **Primary sources:**
  - Fincham GW et al. (2023). *Effect of breathwork on stress and mental health: A meta-analysis of randomised-controlled trials.* Scientific Reports. **PMID `36624160` / `PMC9828383`**.
  - Carney CE et al. (2012). *The consensus sleep diary: standardizing prospective sleep self-monitoring.* Sleep. **PMID `22294820` / `PMC3250369`**.
- **Key findings:**
  - Slow/paced breathing RCT meta-analysis reports significant reductions in self-reported stress and mental-health symptom scores versus control conditions; slow pacing (~6 breaths/min) shifts autonomic balance toward vagal/HRV activity.
  - Structured prospective daily sleep diaries (Consensus Sleep Diary) standardize subjective sleep tracking and reduce recall bias.
- **Database action:** Added primary citations and neutral rationale to `paced_breathing`, `sleep_checkin`, and `stress_checkin` as **Grade W** (`hair_claim_allowed: false`), keeping `needs_source: true` until sign-off.

---

## 3. Rosemary Oil Trial Full Text: Preparation & Frequency
- **Primary source:**
  - Panahi Y et al. (2015). *Rosemary oil vs minoxidil 2% for the treatment of androgenetic alopecia: a randomized comparative trial.* Skinmed 13(1):15–21. **PMID `25842469`**.
- **Exact protocol details:**
  - Commercial standardized **rosemary oil lotion** (≥3.7 mg 1,8-cineole/mL, Barij Essence Pharmaceutical Co.) — **not** DIY essential oil diluted in kitchen carrier oil.
  - Compared with **2% topical minoxidil** (not 5%), **1 mL twice daily** (~12 h apart) with gentle massage for **6 months** (n = 100 men).
  - Neither group showed significant hair count change at 3 months; both increased significantly at 6 months with no statistically significant difference between groups. Scalp itching was significantly more frequent in the 2% minoxidil arm.
- **Limitations:** No placebo arm, modest sample size, lower-strength 2% minoxidil comparator, standardized commercial lotion rather than homemade oil dilution.
- **Database action:** Clarified `care_routines.routines[1]` (`rosemary_coconut_scalp`) `evidence.not_studied` text.

---

## 4. Essential-Oil Dilution & Patch Testing on the Scalp
- **Primary sources:**
  - de Groot AC, Schmidt E (2016). *Essential Oils, Part I: Introduction*, **PMID `26983089`**.
  - *Part II: General Aspects*, **PMID `26983090`**.
  - *Part IV: Contact Allergy*, Dermatitis 27(4):170–175, **PMID `27427818`**.
  - DermNet NZ patch testing & essential-oil contact dermatitis guidance.
- **Key findings:**
  - Undiluted (neat) essential oils are potent skin irritants; even diluted oils—especially **oxidized** terpenes (e.g., limonene/linalool hydroperoxides)—can cause **Type IV delayed allergic contact dermatitis**.
  - Scalp contact allergy often mimics seborrheic dermatitis (scaling, redness, itch).
  - Clinical patch testing applies properly diluted substances under occlusion for **48 hours** with delayed readings (up to 96 h). Consumer forearm patch tests are a practical precaution, not a diagnostic test.
- **Database action:** Keep `needs_clinical_review` active on `mix.dilution_basis` and `patch_test.basis` until dermatologist sign-off.

---

## 5. Coconut Oil on the Scalp & Dandruff / *Malassezia*
- **Primary source:**
  - Saxena R et al. (2021). *Longitudinal study of the scalp microbiome suggests coconut oil to enrich healthy scalp commensals.* Scientific Reports. **PMID `33790324` / `PMC8012655`**.
- **Key findings:**
  - Coconut oil shifted scalp fungal/bacterial commensal ratios toward profiles observed on healthy scalps in women with dandruff.
  - **Caveat:** Microbiome shifts do **not** establish clinical clearance of active **seborrheic dermatitis**. Because *Malassezia* yeasts are lipid-dependent and coconut oil is occlusive and rich in fatty acids (~50% lauric acid), heavy scalp oiling can worsen buildup or irritation in active flaking/seborrheic dermatitis.
- **Database action:** Confirms Norwood's existing **scalp oil gate** (defaulting oil routines to **lengths only** when scalp is oily, flaky, or itchy).

---

## 6. Clinical Review of Saw Palmetto Cautions
- **Primary sources:**
  - Avins AL et al. (2013). *Safety and toxicity of saw palmetto in the CAMUS trial.* J Urol 189(4):1415–1420. **PMID `23063633` / `PMC3716255`**.
  - Avins AL et al. (2008). *A detailed safety assessment of a saw palmetto extract* (STEP trial). Complement Ther Med. **PMID `18534327` / `PMC2518869`**.
  - NCCIH & Merck Manual safety reviews.
- **Key findings:**
  - Well tolerated in 12–18 month RCTs (even up to 3× standard dose in CAMUS, n = 357); mild GI upset, headache, or dizziness reported.
  - **PSA:** No evidence in CAMUS/STEP that saw palmetto significantly lowers or masks serum PSA.
  - **Cautions for clinician sign-off:** Do not use in **pregnancy or breastfeeding** (hormonal/anti-androgenic activity); isolated bleeding case reports with **anticoagulants/antiplatelets** (e.g., warfarin); theoretical interaction with hormonal therapies/oral contraceptives; avoid redundant stacking with prescription 5-ARIs (finasteride/dutasteride) unless directed; tannins may reduce **iron** absorption if taken at the same time.
- **Database action:** Keep `cautions_needs_clinical_review` active on `nutrition.supplements[2]` (`saw_palmetto`) pending clinician wording approval.

---

## 7. Philippine Food Sources for Iron, Zinc & Vitamin D
- **Primary sources:**
  - **DOST-FNRI** *Philippine Food Composition Tables (PhilFCT)*, *Philippine Dietary Reference Intakes (PDRI)*, and *Pinggang Pinoy*.
- **Key findings:**
  - **Bangus & galunggong:** Accessible local sources of protein, bioavailable heme iron, zinc, and among the few natural dietary sources of vitamin D in typical Filipino diets.
  - **Malunggay & monggo:** Affordable plant sources of non-heme iron, zinc, and (for *monggo*) protein; pairing plant iron with vitamin C sources (e.g., *calamansi*, tomatoes) helps counter phytates and improve absorption.
- **Database action:** Keep `needs_nutritionist_review` active on `nutrition.local_examples` pending Philippine RND review.

---

## 8. Collagen & Popular Hair Supplements
- **Primary source:**
  - Reilly DM et al. (2024). *A Clinical Trial Shows Improvement in Skin Collagen, Hydration, Elasticity, Wrinkles, Scalp, and Hair Condition following 12-Week Oral Intake of a Supplement Containing Hydrolysed Collagen.* Dermatology Research and Practice. **PMID `39021368` / `PMC11254459`**.
- **Limitations:** Most positive trials evaluate **multi-ingredient blends** (collagen + vitamin C + micronutrients) rather than isolated pure collagen; large independent RCTs for clinical pattern hair loss or telogen effluvium remain limited.
- **Database action:** Updated `nutrition.not_enough_evidence[2]` and added PMC11254459 to `nutrition.not_enough_evidence_sources`.

---

## 9. Shampoo Product Types by Scalp Type
- **Primary sources:**
  - Gavazzoni Dias MFR (2015). *Hair Cosmetics: An Overview.* Int J Trichology. **PMID `25878443` / `PMC4387693`**.
  - D'Souza P, Rathi SK (2015). *Shampoo and Conditioners: What a Dermatologist Should Know?* Indian J Dermatol. **PMID `26120149` / `PMC4458934`**.
- **Key findings:**
  - **Oily / flat:** Higher-detergency anionic surfactants (+ sulfosuccinates) lift excess sebum; heavy/occlusive silicones and oils weigh down flat strands.
  - **Dry / damaged:** Milder amphoteric/non-ionic cleansers preserve remaining surface lipids; silicones (dimethicone, amodimethicone) and cationic polymers adsorb to damaged cuticles to lower friction and breakage.
  - Formulation guidance is cosmetic science rather than hair-loss trial efficacy.
- **Database action:** Updated `evidence_note` and added primary review URLs to `oily_flat` and `dry_damaged` profiles while preserving `needs_source: true`.

---

## 10. Caffeine & Cosmetic "Anti-Hair-Loss" Shampoos
- **Primary source:**
  - Dhurat R et al. (2017). *An Open-Label Randomized Multicenter Study Assessing the Noninferiority of a Caffeine-Based Topical Liquid 0.2% versus Minoxidil 5% Solution in Male Androgenetic Alopecia.* Skin Pharmacol Physiol 30(6):298–305. **PMID `29055953` / `PMC5804833`**.
- **Key findings & limitations:**
  - Open-label, 6-month trial (n = 210 men) showed similar anagen-hair ratio improvement (+10.59% vs. +11.68%) for a **0.2% leave-on caffeine liquid** vs. 5% minoxidil.
  - **Critical caveats:** Tested a **leave-on liquid**, not a rinse-off shampoo; open-label with no placebo arm; measured trichogram anagen % rather than standardized tattooed hair counts. Independent blinded RCTs for rinse-off caffeine shampoos remain lacking.
- **Database action:** Replaced placeholder fact in `shampoo_guide.myths[2]` and added primary URLs, keeping `needs_source: true` until reviewer sign-off.

---

## 11. Anti-Dandruff Actives Sold in the Philippines
- **Regulatory framework:** Philippine FDA (RA 9711) — **CPR** for medicinal OTC/Rx shampoos and **CPN** for cosmetic anti-dandruff notifications (verify at `https://verification.fda.gov.ph`).
- **Actives commonly sold locally:**
  1. **Ketoconazole** (widely sold at 2% OTC/medicinal locally — differs from 1% US OTC labeling)
  2. **Zinc pyrithione** (0.3%–2% in mass-market daily and dual-active formulas)
  3. **Selenium sulfide** (1%–2.5% for moderate-to-severe flaking)
  4. **Piroctone olamine** (gentler antifungal active in specialty/salon scalp-care formulas)
- **Database action:** Added `piroctone_olamine` (aliases: `piroctone olamine`, `octopirox`) to `shampoo_guide.ingredient_checker_terms` and mentioned it in `dandruff_flaky.look_for`.

---

## 12. Microneedling (Dermarolling vs. Dermastamping & Post-Session Soothing Care)
- **Primary sources:**
  - Dhurat R et al. (2013). *A randomized evaluator blinded study of effect of microneedling in androgenetic alopecia: a pilot study.* Int J Trichology. **PMID `23960389`**.
  - Gupta AK et al. (2022). Systematic review of microneedling in hair loss. **PMID `34854067`**.
  - Fertig RM et al. (2018). Microneedling review. **PMC6371730**.
- **Key findings & safety principles:**
  - Pairing microneedling with topical minoxidil improved hair counts over minoxidil alone in small RCTs, though protocol quality and effect sizes vary widely across trials.
  - **24-hour minoxidil delay:** Published trials explicitly withheld topical minoxidil on the procedure day and waited **at least 24 hours** afterward to reduce systemic absorption and severe scalp irritation through open micro-channels.
  - **Dermaroller vs. Dermastamp:**
    - *Dermaroller:* Rolling drum covering wider zones quickly; must lift fully off the scalp between direction changes (horizontal, vertical, diagonal) to reduce hair tangling and lateral micro-tearing.
    - *Dermastamp:* Flat vertical needle head pressed straight down and lifted straight up; minimizes hair tangling and lateral "track" tearing, easier to control around temples and dense hair.
  - **Hygiene & execution rules:** Sanitize tool before and after with rubbing alcohol and air-dry completely; clean dry scalp and washed hands; light even pressure stopping at mild redness; never share devices or reuse dull/bent needles; skip sessions over active sores, infection, sunburn, or flaring flaking.
  - **Post-session soothing care:** Gentle, fragrance-free hydration (plain hyaluronic acid serum, fragrance-free panthenol/vitamin B5 or sterile saline mist, clean cool compress). Skip topical minoxidil, alcohol-based tonics, retinoids/exfoliating acids, fragrances, essential oils, and heavy waxes/oils for **at least 24 hours**.
  - **App policy:** The app deliberately does **not** prescribe specific needle depths or dosing — users are directed to confirm needle length and frequency with a licensed dermatologist or device instructions.
- **Database & UI action:** Added `care_routines.routines` entry `microneedling_session`, structured `care_routines.microneedling_guide`, `MicroneedlingDiagramSvg`, `MicroneedlingGuidePanel`, and a mandatory pre-session scalp safety gate in `src/app/care/[id].tsx`.


---

## 13. Finasteride 2025 Regulatory Safety Updates (EMA PRAC / MHRA / TGA / Health Canada)
- **Target review flag:** `treatment_presets.presets[2]` (`finasteride`, `stop_and_see_doctor_needs_review: true`).
- **EMA PRAC (2025):** Formally confirmed **suicidal ideation** as a recognized side effect of oral finasteride (1 mg and 5 mg tablets; majority of reports in 1 mg alopecia users). Mandated a **patient alert card** inside 1 mg finasteride packaging highlighting psychiatric and sexual risks, advising patients to stop 1 mg finasteride and seek prompt medical advice if depression or mood changes occur.
  - Reference: `https://www.ema.europa.eu/en/medicines/human/referrals/finasteride-dutasteride-containing-medicinal-products`
- **MHRA (UK):** Rolled out UK finasteride patient alert cards for 1 mg and 5 mg packs and emphasized psychiatric history screening plus counseling on persistent sexual dysfunction and mood changes.
  - Reference: `https://www.gov.uk/drug-safety-update/finasteride-reminder-of-the-risk-psychiatric-side-effects-and-of-sexual-side-effects-which-may-persist-after-discontinuation-of-treatment`
- **Aligned regulators:** Australia TGA and Health Canada issued aligned 5-ARI neuropsychiatric communications.
- **Database action:** Added patient-card fact to `label_facts` (without numeric dosing), updated `stop_and_see_doctor` mood/suicidal-thoughts bullet, and appended EMA and MHRA URLs to `sources`, keeping `stop_and_see_doctor_needs_review: true` intact pending licensed clinician sign-off.

---

## 14. Post-Procedure Scalp Massage Contraindications & Wait Windows
- **Target review flags:** `massage.do_not_massage` and `care_routines.other_cautions` (`needs_clinical_review: true`).
- **Post–hair transplant (FUE / FUT):**
  - **Days 1–5:** Strict no-touch / no-massage window to prevent graft dislodgement.
  - **Days 6–14:** Gentle, clinic-directed washing/patting only to soften scabs; dry manual massage remains contraindicated.
  - **Standard wait window:** Wait **2 to 4 weeks** (and until all scabs clear naturally, subject to the surgeon's written protocol) before resuming manual scalp massage or applying unprescribed topicals/essential oils.
- **Post–microneedling:**
  - **First 24–72 hours:** Absolute contraindication for manual scalp massage, scratching, or heavy/unapproved topicals while micro-channels remain open.
  - **Standard wait window:** Wait **72 to 96 hours** until the skin barrier has sealed before introducing manual massage or oils, reducing folliculitis, irritation, and inflammatory disruption.
- **Database action:** Replaced the generic post-procedure entry in `massage.do_not_massage.draft_list` with explicit hair-transplant and microneedling entries, and added a matching post-procedure caution to `care_routines.other_cautions.draft_list`, keeping both `needs_clinical_review: true` flags intact.

---

## 15. Female & Diffuse Pattern Scales + 2024–2026 AGA Evidence & PMID Audit
- **Female & Diffuse Pattern Hair Loss Classification Scales** (companion to Hamilton–Norwood I–VII):
  - **Sinclair Scale (5-point, Grades 1–5):** Finer continuum of central part widening and crown density from normal baseline (Grade 1) to advanced crown thinning (Grade 5). Recommended primary scale for longitudinal self-tracking.
  - **Ludwig Scale (3-point, Grades I–III):** Classic shorthand for diffuse crown thinning with preserved frontal hairline (I mild widening, II moderate scalp visibility, III extensive crown thinning).
  - **Olsen ("Christmas tree") pattern:** Accentuated widening toward the frontal midline; useful descriptor alongside Sinclair/Ludwig.
- **`research_updates` PMID Audit (December 2026):**
  - `PMID 42993878` — **Verified:** *Evaluating current and emerging pharmacological treatment options for men with androgenetic alopecia* (*Expert Rev Clin Pharmacol*, Nov 2026).
  - `PMID 43049345` — **Verified:** *Topical Minoxidil for Female Pattern Hair Loss: Clinical Outcomes in Postmenopausal Women* (*Dermatol Surg*, Nov 2026).
  - `PMID 43033465` — **Verified:** Charoensuksira et al., *Photo- and Temperature-Conditioned Versus Conventional Platelet-Rich Plasma for Androgenetic Alopecia* (*Photodermatol Photoimmunol Photomed*, late 2026; split-scalp double-blind RCT, n=21; no statistically significant difference vs. conventional PRP).
  - `PMID 42924877` — **Pending manual verification:** Did not resolve to a PubMed alopecia record in search. Keep flagged before displaying in-app. (Published follicular SULT1A1 / minoxidil response literature includes **PMID `34133836`** evaluating a topical SULT1A1 enzyme booster.)
- **2024–2026 AGA Clinical Trends & Pipeline Watchlist (education only, no dosing):**
  - **Low-dose oral minoxidil (LDOM):** Double-blind RCTs show efficacy comparable to topical minoxidil with higher adherence; trade-off is mild hypertrichosis and need for clinician cardiovascular screening.
  - **Topical finasteride:** Meaningful scalp DHT reduction with lower systemic exposure than oral tablets; large real-world datasets show favorable tolerability.
  - **Clascoterone 5% topical (Breezula / Cosmo):** Completed Phase 3 trials (**SCALP 1** `NCT05910450`, **SCALP 2** `NCT05914805`; 1,465 patients) with positive topline results (Dec 2025); targeting US/EU filings.
  - **Pyrilutamide / KX-826 (Kintor):** Positive China Phase 3 topline readout (Mar 2026; 666 male AGA patients, 24 weeks).
  - **PP405 (Pelage):** Non-hormonal follicle stem-cell activator; dosed first patient in Phase 2/3 **AWAKEN** trial (`NCT07819435`, Oct 2026).

---

## 16. Native Engineering & Store-Launch Blueprint (Expo SDK 58 / RN 0.88 New Architecture)
- **CNG Policy:** Configure all native modules and Android SDK properties in `app.json` via config plugins. Never create or edit `ios/` or `android/` by hand. All native integrations require a custom development build (`npx expo run:ios|android` or `eas build --profile development`), not Expo Go.
- **iOS HealthKit:** `@kingstinct/react-native-healthkit` + `react-native-nitro-modules` (New Architecture / Nitro compatible, built-in Expo config plugin aligned with `ios.infoPlist.NSHealthShareUsageDescription`). Strictly reads daily summaries using `sdnn` HRV.
- **Android Health Connect:** `react-native-health-connect@5.2.0` (pinned for RN 0.88 compatibility; v6 requires RN >= 0.89) paired with `expo-build-properties` (`minSdkVersion: 26`, `compileSdkVersion: 36`, `targetSdkVersion: 36`). Strictly reads daily summaries using `rmssd` HRV.
- **In-App Purchases:** `react-native-purchases` (RevenueCat) for cross-platform subscriptions, receipt validation, and grace-period handling (uses Swift Package Manager on iOS; do **not** add to `app.json` `plugins`). Configured via `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` / `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY` and optional `EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID` (default `'pro'`), falling back cleanly to `noopBillingAdapter` when unconfigured.
- **Google Play Health Apps & Privacy Policy Checklist:**
  - Complete mandatory **Health apps declaration** (`App content > Health apps`) with per-data-type justifications.
  - Host an active, public, non-geofenced, **non-PDF Privacy Policy URL** linked in Play Console, inside the app, and matching the exact URL shown in Health Connect permission dialogs; explicitly state health data is never sold or used for advertising.
  - Present a **prominent in-app disclosure + explicit affirmative consent** before triggering runtime Health Connect or HealthKit permission prompts.
