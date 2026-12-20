# Golden Hour Relay: pitch deck outline (10 slides)

Markdown outline to build into PPT/PDF (≤10 slides, ≤50 MB). Screenshots come from the running app (`npm start`, http://localhost:5310/), so every image is reproducible from the repo.

---

### Slide 1: Title + the one sentence
- **Golden Hour Relay**
- "One crash report, in any Indian language, automatically alerts volunteers nearby, translates the facts, pre-alerts the hospital that can actually treat the injury, and protects the helper while pre-filling their reward."
- Theme 3 · Emergency care · IIT Madras CoERS Road Safety Hackathon 2027 · Team *(names)*
- Visual: the control-room screenshot with all 5 screens.

### Slide 2: What's new (novelty first)
- Not an SOS app (RoadSoS already won with "alert + nearest hospital").
- **The first automatic chain** linking: verified volunteers → distress translation + fact extraction → right-hospital-first routing → **confidential Good Samaritan reward**.
- Each piece has precedent abroad (HeartRunner, VoiceTra, D-Call Net, informant codes). Nobody combines them, and nobody has the reward layer.
- It resolves a legal contradiction: helpers cannot be compelled to identify themselves, but Rah-Veer requires identity. Our answer is a sealed code opened only by the District Appraisal Committee.

### Slide 3: The problem, with evidence
- The first 10–20 minutes are lost: no trained responder, facts lost in panic and language, wrong hospital, scared helpers.
- 57% of patients at a Level-2 trauma centre arrived as referrals (delay → 24-h mortality OR 2.7–3.3).
- 217 Rah-Veer awards in 4 years nationally; **Odisha: 0**. 88% of reluctant bystanders cite police hassle.
- National highways: 36.6% of deaths on about 2% of road length.
- Visual: NH-16 map from the desk screen with the trauma centres marked.

### Slide 4: How it works (one trigger, four automatic actions)
- Diagram: witness → pipeline (extract → triage → seal → rank hospitals / volunteers / 108) → 5 role screens over SSE.
- Rules engine first (about 1 ms, offline); Claude can refine if configured, but nothing waits for it.
- Real: OSRM roads, OSM hospitals, browser speech, vault cryptography. Simulated (labelled): volunteers, 108 movement, hospital acceptance.

### Slide 5: Demo walk-through (current stage: working PoC)
- Four screenshots from scenario S01 (Hindi voice note, rider unconscious near Phulnakhara):
  1. Witness: steps and first-aid cards in Hindi, GS code.
  2. Volunteer: alert in Odia, 4.5 min away, route, what to bring.
  3. Desk: CRITICAL 0.99 → SCB Cuttack 9.4 min instead of Rudra Hosp. 1.7 min (no CT, neuro, ICU, blood, trauma).
  4. DM desk: hash-chain verified, Rah-Veer ₹25,000 claim pre-filled, audited unseal.

### Slide 6: Results (measured, honest)
- Trigger → volunteers alerted and hospital pre-alerted: about 3 ms offline; median ≈0.34 s with live routing; all 5 screens within about 1.3 s in the browser.
- 12 scripted scenarios in 6 languages: 7 of 12 had a nearest hospital lacking a needed capability. Extra drive to the right one: 0.6–15.8 min.
- Minutes saved = one avoided hospital stop + transfer: 20–35 min (door-in-door-out 20) or 45–60 min (door-in-door-out 45). **This depends on the assumption, which a pilot must measure.**
- 55 tests pass (privacy: no names on any police, desk or hospital screen; chain tamper detected). Known limits: negation, Urdu script, prank detection.

### Slide 7: Road-safety impact: target and measurement
- Pathway: earlier first aid, fewer secondary transfers, faster definitive care, more helpers.
- Pilot metrics: % of severe injuries admitted directly to a capable hospital; report → first trained responder; report → definitive care; Rah-Veer claims filed and paid; extraction accuracy on real reports; false pre-alert rate.
- No lives-saved claim until the pilot measures these.

### Slide 8: Feasibility, adoption and cost
- Deployers: State 112 / 108 (ERSS 2.0 Push API path, unverified), District Magistrate (vault key, appraisal), health department / PM-JAY SHA (hospital registry), NSS / NCC / Aapda Mitra (volunteers).
- Pilot: NH-16 Khordha–Cuttack, about 60 km, 6 months. Rough cost: ₹10–20k/month hosting; ₹4–6 lakh volunteer training and kits; awards already funded by MoRTH.
- Open source, runs with no paid keys, works offline from cache.

### Slide 9: Scalability
- Per-corridor data only: OSM hospitals and roads, a capability registry, volunteer rosters. Scripts fetch OSM and build the route cache for any bounding box.
- Languages: add to the lexicon and phrasebook, or switch on Bhashini / LLM for the long tail.
- National path: one relay per state 112, with the vault per district (DM office key).
- Limits: hospital capability data must be kept current; triage weights must be recalibrated per state on iRAD / hospital outcomes.

### Slide 10: Team, roadmap, support needed
- Team: *(names, roles)*
- Roadmap: (1) native-speaker and clinician review of the phrasebook and first-aid cards → (2) verified capability registry for the 21 corridor hospitals → (3) real-audio evaluation with 108 staff → (4) 6-month corridor pilot with Khordha / Cuttack DM offices → (5) Rah-Veer rule clarification for confidential codes.
- Support needed: a state 112 / 108 sponsor, DM-office partnership, hospital data access, an NSS / NCC volunteer cohort, and iRAD outcome data for calibration.
