# Raahat

*Help on the way, in the first hour.* (Formerly Golden Hour Relay.)

**Help after a road crash, in the first hour.** If you crash while riding, your phone or watch notices, asks if you're okay, and calls the right hospital by itself, even with no signal. If you see a crash, you can report it in your own language, with photos and the location, without an account. The hospital that can treat the injury gets a heads-up and confirms the ambulance; trained volunteers nearby are alerted; and the helper's name stays private while their ₹25,000 Rah-Veer reward form is filled in.

Built for the IIT Madras CoERS Road Safety Hackathon 2027, **Theme 3: Emergency care that saves crash victims**. Demo corridor: NH-16, Khordha – Bhubaneswar – Cuttack, Odisha.

> This is a demo. No real ambulance, hospital or SMS is contacted unless you send the SMS yourself. Hospital capabilities are assumed (not yet checked with hospitals), volunteers and the 108/112 link are pretend, and the triage weights are set by hand.

## Ride mode (`/ride`)

- Notices when you are travelling (motion and GPS speed) and switches itself on. A "Pretend I'm riding" toggle runs a demo trip on NH-16.
- A hit harder than about 4 g followed by stillness (or the watch's fall detection) opens **"Are you okay?"** with a 15-second countdown. No answer: the alert goes out with location, speed, impact force, live heart rate, battery, blood group, allergies and family contacts, then keeps streaming vitals.
- **No signal:** the alert is saved on the phone and sent when signal returns; an SMS goes to 112 and the family; and in the phone app nearby Raahat phones relay it over Bluetooth (the web demo shows this as an animation, since browsers can't).
- The hospital sees live vitals and taps **Send ambulance**; the rider's phone shows the arrival time. Server: `server/crash.js` (`POST /api/crash`, `/vitals`, `/cancel`, `/ambulance`).

---


## Live demo

- **App:** https://golden-hour-relay.vercel.app
  - Ride mode: `/ride`. Presenter view, all screens: `/demo`.
  - Witness: `/witness`. No account needed.
  - Responders sign in with a fictional demo number and a one-time code shown on screen; no SMS is sent. Numbers: `data/demo-numbers.md`.
- **Hosting:** the relay server keeps live state and streams events (SSE), so it runs on Google Cloud Run (`asia-south1`): https://golden-hour-relay-upm6wwty7q-el.a.run.app. The Vercel project is a thin proxy in front of it (`deploy/vercel/`).
- **Google stack:**
  - **Gemini 3 Flash on Vertex AI:** refines facts, translates and summarises. It runs after the rules engine, can raise severity but never lower it, and never writes first aid.
  - **Chirp 3 HD:** voices.
  - **Google Routes API:** traffic-aware drive times, for the hospital and volunteer ranking and the route lines.
  - **Google Maps (Map Tiles API):** the base maps.
  - **Cloud Run:** hosts the server.
- **Fallbacks:** OSRM, then cached routes, then a straight-line estimate; OpenStreetMap tiles; the browser voice. All are offline-safe.

## 1. Theme and problem

After a highway crash the first 10–20 minutes are usually lost:

- **No trained person arrives early.** Few victims reach hospital by ambulance (Kerala 10.3%, AIIMS Delhi about 4%; single-centre studies). Odisha's reported 112 response time is 22.6 min (press, citing MHA).
- **The people present can't communicate** the facts that matter (how many hurt, conscious, bleeding, trapped), because of panic, language, and relaying by hand. NHAI's 1033 helpline relays calls by hand to the toll-plaza incident manager, which takes about 6–8 min (NHAI ATMS training deck).
- **The victim goes to the nearest hospital, not the right one.** At one Level-2 trauma centre, 57% of patients arrived as referrals from another hospital. They arrived sicker and later, and delay raised 24-hour mortality (OR 2.7–3.3; peer-reviewed, single centre).
- **The helper fears the police and gets nothing.** 88% of bystanders who would not help cited legal or police hassle (SaveLIFE 2013, NGO survey). Rah-Veer paid **217 awards in 4 years** (RTI, Dec 2025; Odisha: 0), partly because it requires the helper's name, mobile and bank details, while the law says helpers cannot be compelled to identify themselves (SC 2016 guidelines, MV Act s.134A).

Road users served: crash victims on national highways (36.6% of deaths on about 2% of road length; MoRTH), especially two-wheeler riders and pedestrians, plus the bystanders who find them.

## 2. Solution overview

**This is not an SOS app.** A plain "crash alert + nearest hospital" app already won the CoERS BIMSTEC hackathon (RoadSoS, 2026). The value here is the **automatic chain after a single trigger**, and the parts nobody in India links together:

| # | Piece | What happens automatically |
|---|---|---|
| 1 | **Verified volunteers within 3 km** | The nearest on-duty volunteers (NSS/NCC, Aapda Mitra, nurses, pharmacists, dhaba owners: *simulated*) get the crash on their phone, with a real-road route and ETA, what to bring, and first-aid cards in their own language. |
| 2 | **Distress translator + fact extraction** | A voice note (Web Speech API) or typed text in Hindi, Odia, Bengali, Tamil, Telugu, English or Hinglish becomes structured facts: number hurt, conscious, breathing, bleeding, trapped, head/chest injury, vehicles. Every screen shows those facts in its own language. |
| 3 | **Right hospital first** | A D-Call-Net-*style* severity score decides which capabilities the injury needs (CT, neurosurgery, ICU, blood bank, surgery, trauma level). It picks the fastest hospital on real roads that has all of them inside the golden hour, prefers PM-JAY / PM-RAHAT cashless hospitals within +5 min, and pre-alerts it with ETA and a summary. |
| 4 | **Confidential helper protection + reward** | Witness and volunteer identities are sealed in an AES-256-GCM vault. Police and the 112 desk only see "verified Good Samaritan GS-XXXX-XX". A SHA-256 hash-chained evidence log (trigger, GPS, volunteer arrival, handover, admission) pre-fills the Rah-Veer ₹25,000 claim. Identity is released only to the District Appraisal Committee, with a stated reason, and the release is itself logged. |

What we claim: **fact extraction and routing**, not "AI saves lives". The evidence for AI call triage is mixed: a Copenhagen RCT found no improvement in dispatcher recognition of cardiac arrest.

## 3. How it works

```
Witness phone (voice / text / tap)  ──POST /api/trigger──►  pipeline (server/pipeline.js)
                                                             │ 1 extract facts   rules (offline, ~1 ms) → Gemini 3 Flash refines if configured
                                                             │ 2 triage          logistic score → category + needed capabilities
                                                             │ 3 seal identity   AES-256-GCM vault → GS code
                                                             │ 4 in parallel     rank hospitals | volunteers in 3 km | nearest 108 base
                                                             │                   (OSRM live → OSRM cache → labelled estimate)
                                                             │ 5 publish         role-safe views over SSE, same tick
             ┌──────────────┬──────────────┬─────────────────┼──────────────┐
          Witness       Volunteer      112/108 desk       Hospital ED     DM reward desk
        next steps,    alert, route,   facts, triage,     pre-alert,      GS codes, hash
        first aid,     bring list,     right vs nearest,  needs, ETA,     chain, pre-filled
        GS code        first aid       police copy        accept/divert   Rah-Veer claim
```

- **Realtime channel:** Server-Sent Events (server → screens) plus HTTP POST (screens → server). There are no dependencies. Every message has a sequence number, and each screen acknowledges it, so the desk shows *measured* trigger→screen latency for each role.
- **Role-safe views:** each role gets its own payload builder (`viewDesk`, `viewHospital`, `viewPolice`, `viewWitness`, `viewVolunteer`, `viewDM`). A test checks that no witness name or phone and no volunteer phone reaches any screen (section 6).
- **Fact extraction** (`server/extract.js`, `server/lexicon.js`): a multilingual rules engine (script detection, number words, ranges take the upper number, worst-case-wins). When Google credentials are set, Gemini 3 Flash on Vertex AI (`server/googleai.js`, JSON-schema output) refines the facts in the background, translates the words into English and writes a one-line summary for responders. The pipeline never waits for it. Gemini can only add danger signs, never lower severity, and any error or timeout (8 s) falls back to the rules result.
- **Triage** (`server/triage.js`): `p = sigmoid(-3.2 + Σ weights)`, with critical ≥ 0.5, serious ≥ 0.2, moderate ≥ 0.05. Serious and above bypass to a trauma-capable hospital. If almost nothing is known, the category is raised to SERIOUS and the pre-alert is marked *provisional*, because under-triage is the dangerous error. With 6+ injured, a mass-casualty split across up to 3 capable hospitals is proposed.
- **Right hospital** (`server/hospitals.js`): the fastest hospital with every needed capability whose road ETA fits `60 − PICKUP_MIN` minutes. It is compared with *nearest-first*: drive to the nearest hospital, plus `DIDO_MIN` door-in-door-out if that hospital lacks a needed capability, plus the transfer drive.
- **Volunteers** (`server/volunteers.js`): a 3 km straight-line geofence, ranked by real road ETA (or walking if within 800 m, because divided highways force long U-turns by road).
- **Vault and evidence** (`server/vault.js`): AES-256-GCM with the code as additional authenticated data, and a SHA-256 hash chain. Unsealing needs a reason of 8+ characters and is appended to the chain.
- **Translation** (`server/translate.js`): facts are language-independent codes, rendered on every screen from a reviewed phrasebook (works offline). First-aid advice is a **fixed card library selected by rules**, deliberately not free-text AI advice. Free-text chat translation uses Bhashini (ULCA pipeline) if configured, otherwise Gemini, otherwise it is shown untranslated. Voice read-outs use Google Chirp 3 HD through `/api/tts` (400 characters, 30 a minute per IP), with the browser voice as fallback.

## 4. Setup and run

Requirements: **Node.js 18.17+** (tested on Node 22.17). No paid keys and no build step.

```powershell
cd golden-hour-relay
npm start
```

Open **http://localhost:5310/** for the role chooser, or **http://localhost:5310/demo** (aliases `/stage`, `/control`) for the presenter view with all five screens side by side. Pick a scenario and press **Play voice note**. Single screens: `/witness`, `/volunteer`, `/desk`, `/hospital`, `/dm`.

**Demo sign-in (not production auth): mobile number + one-time code (OTP).** There are no passwords.
- **The witness never signs in.**
- **Responders sign in with a mobile number.** The volunteer, 108 desk, hospital and district-office screens all ask for one, then for a 6-digit code.
- **Every action is checked on the server.** Unseal and claim decisions need the `dm` role; without it the server answers 403.
- **Demo numbers are fictional.** They are listed in `data/demo-numbers.md`; `+91 99999 00000` is the presenter number and opens all four roles, for `/demo`.
- **No SMS is sent,** so in demo mode the code is shown on screen. Set `OTP_DEMO_SHOW_CODE=0` to hide it; a real deployment plugs in an SMS provider.
- **Code rules:**
  - a code lasts 5 minutes and works once;
  - 5 wrong tries kill it;
  - at most 5 codes per number per 10 minutes;
  - codes are stored only as HMACs.

**One live stream per page.** Each standalone screen holds one Server-Sent Events stream. The presenter view opens a single multiplexed stream (`/events?roles=witness,volunteer,desk,hospital,dm`) and its five panes share it, so it never uses up the browser's six connections per host.

To run fully offline (cached routes, rules engine, phrasebook):

```powershell
$env:OFFLINE = "1"; npm start
```

**Google AI (Gemini 3 Flash + Chirp 3 voice).** The app works without it; with it, Gemini re-reads each report and the phones speak with Chirp 3 HD.
1. Copy `.env.example` to `.env` and fill in `GOOGLE_CLOUD_PROJECT` (a Vertex AI project) and `GOOGLE_CLOUD_API_KEY` (a key allowed to call Cloud Text-to-Speech). Never commit `.env`.
2. Sign in once so the server can get Vertex tokens: `gcloud auth application-default login`. On a server, use a service account instead (`GOOGLE_SERVICE_ACCOUNT_JSON` or `GOOGLE_APPLICATION_CREDENTIALS`).
3. `npm start`. The start-up log and the pill on `/demo` and `/desk` say "AI live · Gemini 3 Flash · Chirp 3", or "AI offline · rules engine".
4. Check it: `npm run ai:live` runs Gemini on 3 scenario transcripts and Chirp 3 once, and prints engine, ms and fields.
5. `AI_OFFLINE=1` turns both off. `npm test` always runs with it.

The rules engine still answers first, so alerts never wait for AI. Gemini can add danger signs but never lowers severity, and it never writes first-aid advice. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

Optional extras (copy `.env.example` to `.env`; never commit it):

| Setting | Effect |
|---|---|
| `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_API_KEY` (+ gcloud login) | Gemini 3 Flash refines extraction, translates and summarises; Chirp 3 HD reads steps aloud. See above. |
| `GEMINI_MODEL`, `GEMINI_BACKUP_MODEL`, `AI_OFFLINE=1` | Model choice; `AI_OFFLINE=1` forces the rules engine and the browser voice. |
| `BHASHINI_USER_ID`, `BHASHINI_API_KEY` | Bhashini translation for chat messages (written to the ULCA API, **untested**: we had no key). |
| `SIM_SPEED=20` | Simulated clock for volunteer / 108 movement (1 real s = 20 sim s). |
| `PICKUP_MIN=15`, `DIDO_MIN=45`, `ALERT_RADIUS_M=3000` | Golden-hour assumptions used by the routing decision. |
| `VAULT_KEY` | 64 hex chars. Otherwise a random key is made on each start. |

Other commands:

```powershell
npm test               # 96 offline tests (AI_OFFLINE=1): extraction, triage, privacy, vault, OTP, AI fallback, /api/tts limits
```
```powershell
npm run ai:live        # opt-in live check of Gemini 3 Flash and Chirp 3 (needs .env + gcloud login)
```
```powershell
npm run bench          # offline benchmark -> results/bench.md
```
```powershell
node scripts/bench.mjs --live --runs 3                   # live OSRM -> results/bench-live.md
```
```powershell
node scripts/bench.mjs --e2e http://localhost:5310       # adds SSE-over-HTTP timing against a running server
```
```powershell
npm run fetch:osm      # re-download hospitals + NH-16 geometry from Overpass
```
```powershell
npm run build:routes   # rebuild the OSRM route cache (needs internet)
```

Speech recognition uses the browser's Web Speech API (best in Chrome or Edge). In Chrome it is processed online by the browser vendor and needs network. Without it, type the report, use the tap-only button, or play a scripted voice note.

## 5. What is real and what is demo

| Part | Status |
|---|---|
| Road routing and ETAs | **Real**: OSRM (public demo server, car profile, free-flow speeds) with a cached copy of every route the scenarios use. Elsewhere it falls back to a straight-line estimate (×1.4, 30 km/h), labelled `estimate`. |
| Hospital list | **Real**: 237 named hospitals in the corridor from OpenStreetMap (Overpass, ODbL). 21 are curated with OSM ids for routing. |
| Hospital capabilities (trauma level, CT, neuro, blood bank, ICU, cashless) | **Assumed** by the author from public information. Every record says `verified: false`. A pilot must confirm them with the hospitals and the PM-JAY / Odisha health department lists. |
| NH-16 geometry | **Real** (OSM, 324 ways). Scenario points are snapped to it. |
| Speech to text | **Real** in the browser (Web Speech API). The demo voice notes are scripted text played into the same pipeline. |
| Fact extraction | **Real**: offline rules engine, plus Gemini 3 Flash if configured. |
| Translation of facts and first-aid cards | **Real but author-written** phrasebook (6 languages). Needs native-speaker and clinician review. |
| Free-text translation | **Real** if Bhashini or Gemini is configured, otherwise off. |
| Voice read-out | **Real**: Chirp 3 HD if configured (Odia falls back to English en-IN), otherwise the browser voice. |
| Triage weights | **Hand-set** from field-triage criteria. Not trained on Indian outcome data. |
| Volunteers (26) and ambulance bases (5) | **Simulated**: fictional people, fake phone numbers, author-placed positions. |
| Volunteer accept / arrive, 108 dispatch and movement, hospital acceptance | **Simulated** on a sped-up clock (auto-accept after a few seconds if nobody clicks). Labelled on every screen. |
| 112/108 integration | **Simulated**. A real path would be the ERSS 2.0 Push API for external signals (MHA guidelines, Jan 2026; whether it accepts third-party systems is unverified). |
| Vault, GS codes, hash chain, unseal audit | **Real** cryptography (Node `crypto`), in memory. A deployment would keep the key in the DM office's HSM/KMS. |
| Witness identity in the demo | Fictional ("Ramesh Behera (demo)", +91 90000 99999). |

## 6. Results

All numbers come from `scripts/bench.mjs` and `scripts/test.mjs` on an AMD Ryzen 7 7435HS laptop (Windows 11, Node 22.17), 18 Dec 2026. Full tables are in [`results/bench.md`](results/bench.md) (offline), [`results/bench-live.md`](results/bench-live.md) (live OSRM) and [`results/test.md`](results/test.md). Scenarios are **12 scripted reports written by the author** (`data/scenarios.json`) in Hindi, Odia, Hinglish, English, Bengali and Tamil, at real points on NH-16.

### 6.1 Latency: trigger → volunteer alert and hospital pre-alert

| Condition | Trigger → volunteers alerted + pre-alert sent | Trigger → message on all 5 role channels |
|---|---|---|
| Offline (cached routes), 5 × 12 runs | median **≈3 ms**, p95 ≈13 ms | median ≈4 ms, p95 ≈10 ms (in-process SSE) |
| Live OSRM, 3 × 12 runs | median **≈335 ms**, p95 ≈1.1 s | same, plus under 2 ms |
| Running server, SSE over HTTP on localhost, live OSRM, 11 scenarios | – | 270 ms – 1.06 s (median ≈540 ms) |
| One observed browser run (S01, live OSRM), acknowledgement from each screen | – | 1.16 – 1.34 s across the 5 screens |

Extraction and triage take about 1 ms. The time is all routing calls to the public OSRM server, run in parallel, and the cache fallback keeps the pipeline working when OSRM is slow or down. These are machine timings. They are not response times for a real 112 call.

### 6.2 Triage decisions and right hospital vs nearest

| # | Report (language) | Triage | Right hospital (drive) | Nearest (drive) | Nearest lacks |
|---|---|---|---|---|---|
| S01 | Rider unconscious, head bleed, no helmet (hi) | CRITICAL 0.99 | SCB Cuttack (9.4 min) | Rudra Hosp. (1.7) | CT, neuro, ICU, blood, surgery, trauma |
| S02 | Head-on, one trapped, bleeding (or) | CRITICAL 0.80 | SCB Cuttack (14.7) | Govt Hosp. N-BBSR (4.6) | blood, surgery, trauma, CT |
| S03 | Pedestrian, conscious, leg fracture (Hinglish) | MODERATE 0.20 | Khurdha DHH (4.4) | same | – |
| S04 | Rollover, one unresponsive (en) | CRITICAL 0.73 | AIIMS BBSR (15.2) | Khurdha DHH (8.8) | ICU, trauma |
| S05 | Scooter skid, scratches, helmet (hi) | MINOR 0.02 | Hi-Tech MCH (1.5) | same | – |
| S06 | Bus vs auto, 5 hurt, one bleeding (or) | SERIOUS 0.31 | AIIMS BBSR (6.8) | same | – |
| S07 | Chest injury, breathing difficulty (bn) | CRITICAL 0.77 | SCB Cuttack (7.5) | Sreeram Hosp. (6.9) | surgery, CT, ICU, blood, trauma |
| S08 | Night, almost no information (hi) | SERIOUS (low information), provisional | SCB Cuttack (15.6) | Sreeram Hosp. (10.3) | CT, trauma |
| S09 | Child, head injury, vomiting, drowsy (ta) | CRITICAL 0.92 | AIIMS BBSR (9.2) | Manipal (7.5) | nothing: cashless preferred, +1.7 min |
| S10 | Bus overturned, 8–10 hurt, one not breathing (Hinglish) | CRITICAL 0.97, mass casualty | Capital Hosp. (14.8), split with Apollo, SCB | Hi-Tech MCH (5.6) | trauma |
| S11 | Fender-bender, nobody hurt (en) | NO INJURY | none (police only) | – | – |
| S12 | Remote stretch, unconscious rider (or) | CRITICAL 0.96 | AIIMS BBSR (22.3) | Khurdha DHH (6.5) | neuro, ICU, trauma |

The extra drive to the right hospital is between 0.6 and 15.8 min. In the 7 bypass cases where the nearest hospital lacks a needed capability, nearest-first costs a second hospital stop plus a transfer. **How many minutes that is depends mostly on the door-in-door-out assumption**, which we have not measured for Odisha:

| Door-in-door-out at the first hospital | Minutes saved by going right first (range over the 7 cases) |
|---|---|
| 20 min | 20 – 35 |
| 45 min (default) | 45 – 60 |
| 90 min | 90 – 105 |

So the defensible claim is: *going right first removes one hospital stop and one transfer. The routed part of that saving (transfer drive minus extra drive) is 0–15 min. The rest is whatever the referral delay really is.* The 57% referral figure suggests the stop is common. Its length must be measured in a pilot.

Every chosen hospital is reached inside the golden hour under the 15-min pickup assumption, with free-flow speeds (no traffic, see 6.5).

### 6.3 Extraction accuracy

- On the 12 scripted scenarios, the offline rules engine gets **44 / 44 labelled fields** right (count, consciousness, breathing, bleeding, trapped, head injury) with **0 false positives**. The transcripts and labels are the author's own, and the rules were developed alongside them, so treat this as a regression check, not an accuracy estimate.
- On a **robustness set written for the tests** (17 utterances: noisy ASR without punctuation, code-mixed Hinglish, ranges, Odia, Bengali, Tamil, Telugu, unsupported scripts, negation, a prank), 15 behave as expected and **2 known limitations reproduce**:
  - **Negation:** "he is not bleeding" still sets bleeding. This over-triages, which is the safe direction.
  - **Urdu (Arabic script):** the lexicon does not cover it, and the report is *not* flagged as unsupported.

### 6.4 Privacy and integrity tests (all pass)

- No witness name or phone, and no volunteer phone, appears in any message sent to the desk, hospital, witness, volunteer or DM screens. The police copy contains only "verified Good Samaritan GS-…" codes.
- The vault stores ciphertext only. Unsealing without a real reason is refused, an unknown code is refused, and every unseal is written to the audit log and the evidence chain.
- Editing an old evidence entry (moving the crash location) is detected by the hash chain.
- A second report within 400 m joins the same incident and confirms the pre-alert. A report 30 km away does not.
- Offline mode makes zero network calls.

### 6.5 Where it fails (honest limits)

| Condition | What happens | Mitigation / what a pilot needs |
|---|---|---|
| **No network at the scene** | The witness phone cannot reach the server, and Chrome's speech recognition needs network. | SMS / USSD fallback to 112 with GPS (Android ELS already sends location), tap-only reports. In offline mode the server still works from cached routes, but only for the 12 scenario points. Elsewhere it uses labelled straight-line estimates. |
| **Noisy audio, panic, wind, traffic** | The browser speech recogniser mis-hears, and the rules miss facts. | The witness can edit the transcript and tap the facts. Low information becomes SERIOUS (provisional), never minor. The 112 desk can call back. Real-audio evaluation is not done yet. |
| **Languages Bhashini or our lexicon don't cover** | Kannada and Malayalam are flagged unsupported and fall back to SERIOUS (provisional). Urdu script and Santali are not detected. Bhashini voice covers only about 12–13 languages. Our offline lexicon has 6 languages plus Hinglish. | Configure Gemini for free-text extraction, extend the lexicon, and get native-speaker review of every phrase. |
| **False or prank reports** | Text alone cannot detect them. A single unverified tap gets a provisional pre-alert. | Corroboration (2+ independent devices confirm), device reputation, a 112 call-back before a hospital stands up a team. Indian 112 junk-call rates are high (Delhi 97%, CAG 2020). |
| **Night** | OSRM ignores time of day. Fewer volunteers are awake (the simulated ones are always on duty). Seeing injuries is harder, so reports carry less information. | Duty rosters and shift-aware volunteer availability. The low-information rule matters most here (S08). |
| **Rain and flooding** | OSRM uses free-flow speeds and knows nothing about waterlogging, so ETAs are optimistic. Two-wheeler volunteers are slower or unsafe. | Live traffic or speed data, and an ETA safety margin in the golden-hour budget. |
| **Rural roads** | OSM road and hospital coverage is thinner, and capability data goes stale. A 3 km radius may contain no volunteer (S08 and S12 have only one). Divided highways create long U-turns. | Recruit along the corridor (dhabas, toll plazas, PHCs), widen the radius when there are fewer than 2 volunteers, and keep a verified hospital capability registry. |
| **Triage weights** | Hand-set, not validated. S03 (pedestrian struck, conscious, leg fracture) sits at p = 0.198, just under the serious threshold. | Recalibrate against iRAD / hospital outcome data before any live use. |
| **Volunteer liability and verification** | Not addressed by code. | NSS/NCC/Aapda Mitra rosters with first-aid certification, insurance, and Good Samaritan rule protection. |

## 7. Data, components, credits and licences

| Component | Use | Licence / terms |
|---|---|---|
| OpenStreetMap data (Overpass API) | Hospitals, NH-16 geometry (`data/osm-hospitals.json`, `data/nh16.json`) | © OpenStreetMap contributors, **ODbL 1.0** |
| OpenStreetMap tiles | Map background | OSM tile usage policy: light demo use only. A deployment needs its own tile server. |
| OSRM (Project OSRM demo server) | Road routing, tables, route geometry; cached in `data/routes-cache.json` | OSRM software BSD-2-Clause. Demo server is fair-use. Routes are derived from OSM data (ODbL). |
| Leaflet 1.9.4 | Maps (vendored in `public/vendor/leaflet`) | BSD-2-Clause |
| Web Speech API | Speech to text and text to speech in the browser | Browser-provided |
| Google Vertex AI Gemini + Cloud Text-to-Speech Chirp 3 HD (optional) | Fact refinement, translation, summary, voice | Google Cloud terms. Off unless configured. |
| Bhashini / ULCA (optional) | Indian-language translation | MeitY Bhashini terms. Off unless configured, and untested. |
| `data/hospitals.curated.json`, `data/volunteers.sim.json`, `data/scenarios.json`, `data/phrasebook.json` | Curated / simulated / scripted data | Written for this PoC (MIT, like the code). Capabilities assumed, people fictional, phrases need review. |

Evidence sources cited above (see `IDEAS.md` at the project root for the full list): Rah-Veer RTI ([The Wire](https://thewire.in/government/rti-reveals-government-rewarded-only-217-good-samaritans-in-four-years)); SaveLIFE surveys ([Business Standard](https://www.business-standard.com/article/pti-stories/84-pc-people-unaware-of-good-samaritan-law-ngo-survey-finds-119020800620_1.html)); referral study ([PMC5124107](https://pmc.ncbi.nlm.nih.gov/articles/PMC5124107)); Kerala transport mode ([PMC11563236](https://pmc.ncbi.nlm.nih.gov/articles/PMC11563236)); AI call-triage RCT ([PMC7788469](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7788469/)); CAG Delhi 112 ([report](https://cag.gov.in/webroot/uploads/download_audit_report/2020/5.%20Police%20Control%20Room-05f911198e0b933.33262776.pdf)); ERSS 2.0 guidelines ([MHA](https://www.mha.gov.in/files/inline-documents/GuidelinesERSS20_03112026.pdf)); D-Call Net ([Honda](https://global.honda/jp/news/2015/c151130.html)); cashless treatment scheme ([PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=2228172)). **Unverified:** D-Call Net's 38 → 21 min time-to-treatment is the developer's own claim, with no independent evaluation. Volunteer-responder survival evidence (e.g. Victoria, HeartRunner) comes from cardiac arrest, not trauma.

## 8. Design choices (made without asking, so they are noted here)

- **SSE + POST, not WebSockets:** no dependency, auto-reconnect, and history replay for screens opened mid-incident.
- **Rules first, LLM second:** volunteer alerts and the pre-alert never wait for a model or the network. The LLM can only refine.
- **Fixed first-aid card library,** chosen by rules from the extracted facts. We never show AI-generated medical advice.
- **Low information → SERIOUS (provisional),** and corroboration merges reports worst-case. Over-triage costs a bed; under-triage costs a life.
- **Cashless preference within +5 min only,** so cost never outweighs a clearly faster capable hospital.
- **Geofence by straight line, rank by road ETA,** with a walking option, because divided highways make road distance misleading.
- **Simulated parts auto-advance** (hospital accepts after 6 s, the first volunteer after 9 s) so the demo runs hands-free. Clicking on any screen overrides this.
- **Port 5310** to avoid common dev ports. Simulated clock ×20.
- Map tiles are Google Maps (Map Tiles API, dark style) where the browser key allows it, otherwise OpenStreetMap's standard tiles with a CSS dark filter.

## 9. Demo and pitch

- **Demo video (1:58):** [`submission/Raahat-demo.mp4`](submission/Raahat-demo.mp4). Also on Google Drive: *Drive link added at submission*.
- **Pitch deck (10 slides, PDF):** [`submission/Raahat-pitch-deck.pdf`](submission/Raahat-pitch-deck.pdf)
- **Idea document (PDF):** [`submission/Raahat-idea.pdf`](submission/Raahat-idea.pdf). Source: [`submission/idea-document.md`](submission/idea-document.md)
- **Try it live:** https://golden-hour-relay.vercel.app (ride mode: `/ride`, all screens: `/demo`)

## 10. Team

**Team Stormbreakers** (solo entry). One person built all of it:

- **Product and research:** problem evidence, NH-16 corridor data, hospital capability list, the Rah-Veer reward design.
- **Software:** the Node server (triage rules, hospital ranking, crash alerts, the private name store, live updates), the six screens, ride mode, and the 121 tests and benchmark.
- **Google stack:** Gemini 3 Flash on Vertex AI, Chirp 3 voices, Google Maps and Routes, Cloud Run and Vercel hosting.
- **Design:** the Raahat logo (also built in 3D in Blender), light and dark themes, the demo film and the deck.

AI coding assistants helped write code and documents. Every number comes from the repo or a cited source.

## Project layout

```
server/      index.js (HTTP + SSE), pipeline.js, extract.js, lexicon.js, triage.js, hospitals.js,
             volunteers.js, routing.js, vault.js, translate.js, bus.js, env.js
public/      index.html (role chooser), demo.html (presenter view), witness / volunteer / desk / hospital / dm pages, css/ghr.css, js/ (hub.js = shared stream), img/, vendor/leaflet
data/        OSM hospitals + NH-16, curated hospitals, simulated volunteers, scenarios, phrasebook, route cache
scripts/     test.mjs, bench.mjs, fetch-osm.mjs, build-route-cache.mjs
results/     bench.md, bench-live.md, test.md (+ JSON)
submission/  idea document, pitch deck outline, 2-minute video script
```
