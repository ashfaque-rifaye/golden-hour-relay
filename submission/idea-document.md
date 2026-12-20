# Raahat: idea document

*Help on the way, in the first hour.* (Formerly Golden Hour Relay.)

**IIT Madras CoERS Road Safety Hackathon 2027**

**Theme:** Theme 3, Emergency care that saves crash victims.
Team: **Stormbreakers** (solo entry) · Stage: **working app, live online** (https://golden-hour-relay.vercel.app; six live screens, 121 tests and a benchmark in the repo). Demo video and pitch deck: `submission/` in the repo, https://github.com/ashfaque-rifaye/golden-hour-relay

---

## 1. Problem (2–3 sentences)

After a highway crash in India, the first 10–20 minutes are lost. Nobody trained arrives early, the people present can't pass on the facts that matter (how many hurt, conscious, bleeding, trapped) through panic and language barriers, and the victim is taken to the *nearest* hospital rather than one that can treat the injury. Meanwhile the bystander who helps fears the police and almost never gets the government's Good Samaritan reward: 217 Rah-Veer awards in four years nationally, 0 in Odisha (RTI, Dec 2025).

## 2. Road users and place

- **Who:** victims of serious crashes on national highways, above all two-wheeler riders and pedestrians, plus the bystanders, dhaba owners, drivers and villagers who find them.
- **Where:** national-highway corridors through peri-urban and rural districts. National highways carry 36.6% of road deaths on about 2% of road length (MoRTH). The PoC uses **NH-16 Khordha – Bhubaneswar – Cuttack (Odisha)**, which has a mix of tertiary (AIIMS, SCB), private and district hospitals.
- **When:** at all hours, with night as the hardest case: fewer witnesses, less information, longer response.

## 3. Proposed solution

**Help can start in two ways:**

- **The rider's own phone or watch.** Raahat notices when you are travelling and switches itself on. If the phone or a watch feels a hard crash or fall, it asks "Are you okay?" with a 15-second countdown. With no answer, it sends the alert itself: location, speed before impact, impact force, live heart rate from the watch, battery, blood group, allergies and family contacts. It keeps sending heart rate and location every few seconds.
  - **No signal?** It saves the alert and sends it the moment any signal returns. It sends an SMS to 112 and the family, because SMS often works when data doesn't. In the phone app it also passes the alert over Bluetooth to nearby phones running Raahat, which forward it when they reach a network. (The web demo shows how that would look; a browser can't use Bluetooth this way.)
- **A bystander.** No account and no forms: speak or type in your own language, add up to 3 photos (resized on the phone, location data stripped), and the location is tagged automatically.

**Either way, four things happen at once:**

1. **Trained volunteers within 3 km are alerted.** NSS/NCC cadets, Aapda Mitras, nurses, pharmacists and dhaba owners get the location, a real-road route and ETA, what to bring, and first-aid cards in their own language.
2. **Facts in any language.** The witness's voice note (Hindi, Odia, Bengali, Tamil, Telugu, English or Hinglish) becomes clear facts: injured count, consciousness, breathing, bleeding, trapped, head or chest injury, vehicles. Every screen (volunteer, 108/112, hospital) sees those facts in its own language.
3. **Right hospital first.** A D-Call-Net-*style* severity score turns the facts into needed capabilities (CT, neurosurgery, ICU, blood bank, emergency surgery, trauma-centre level). The relay picks the fastest hospital on real roads that has *all* of them inside the golden hour, prefers PM-JAY / PM-RAHAT cashless hospitals, and sends that hospital a heads-up with the facts, photos and live vitals. The hospital taps **Send ambulance**, and the rider's phone shows the arrival time.
4. **The helper is protected and rewarded.** The helper's name is encrypted and held by the District Magistrate's office. Police and 112 see only a helper number. A record that can't be quietly changed (report time, GPS, volunteer arrival, handover, hospital admission) fills in the ₹25,000 Rah-Veer reward form. The name is shown only to the district committee that approves the reward, and every look is recorded.

**AI and voice (live in the prototype):**
- **Rules first.** A rules engine extracts the facts and sends the alerts in milliseconds, offline if needed.
- **Then Gemini.** **Gemini 3 Flash on Google Vertex AI** re-reads the witness's words in about 2.5 s. It translates them, writes the responder summary and adds facts the rules missed. It may raise severity but never lower it, and it never writes first-aid instructions.
- **Voice.** **Google Chirp 3 HD voices** read the steps aloud to volunteers and witnesses.
- **Sign-in.** Responders sign in with a mobile number and a one-time code; witnesses never sign in.
- **Full design:** `docs/ARCHITECTURE.md`.

## 4. Novelty: what is new compared with today

- **Help that starts itself and survives no signal.** Phones and watches already detect crashes, but they call a number; they don't pick the hospital that can treat the injury, send live vitals, or pass the alert phone to phone when there is no network.
- Each piece exists somewhere: volunteer responders for cardiac arrest (HeartRunner, GoodSAM), EMS translation (Japan's Kyukyu VoiceTra), severity-based dispatch (Japan's D-Call Net), confidential informant codes (India's Income Tax informant scheme). **Nobody links them into one automatic chain triggered by a crash or a single bystander report, and nobody in India or abroad adds the confidential-reward layer.**
- It is **not an SOS app**. "Crash alert + nearest hospital" already won the CoERS BIMSTEC hackathon (RoadSoS). Our differences are *which* hospital (the right one, with the minutes justified on real roads), *who* arrives first (trained volunteers with first aid in their language), and *why people help* (protection and a pre-filled reward).
- It **fixes a policy contradiction rather than ignoring it**: the law says helpers cannot be compelled to identify themselves, but Rah-Veer pays only if they do. A confidential code that only the appraisal committee can open satisfies both.
- It is **honest by design**: the claim is fact extraction and routing, not "AI saves lives". The evidence for AI call triage is mixed (Copenhagen RCT).

## 5. Road-safety impact: target and how we measure it

Pathway to fewer deaths: earlier first aid (bleeding control, airway, not moving the spine), fewer secondary transfers for severe injuries, faster definitive care, and more bystanders willing to help.

| Outcome (pilot corridor) | Target direction | How measured |
|---|---|---|
| Severe-injury victims admitted **directly** to a capable hospital (no secondary transfer) | ↑ (baseline: 57% of patients at one Level-2 centre arrived as referrals) | Hospital admission records vs relay decisions, iRAD linkage |
| Crash report → first trained person on scene | ↓ vs 108 arrival | Evidence-chain timestamps (GPS geofence arrival) |
| Report → definitive-care hospital arrival | ↓ | Pre-alert ETA vs admission time |
| Rah-Veer claims filed / paid in the district | ↑ from 0 | DM office records |
| Extraction accuracy on real reports (with consent) | report it, publish the failures | Blind labelling of a sample by 108 staff |
| False or duplicate alerts reaching hospitals | ↓ | Provisional vs confirmed pre-alerts, corroboration rate |

We will not quote a lives-saved number before a pilot measures these.

## 6. Evidence

- 217 Rah-Veer awards in 4 years against ~1.77 lakh deaths a year; Odisha 0 (RTI via The Wire, Dec 2025).
- 74% of bystanders unlikely to help, 88% of them citing police or legal hassle (SaveLIFE 2013, NGO survey). 84% unaware of Good Samaritan protection (SaveLIFE 2018).
- 57% of patients at a Level-2 trauma centre arrived as referrals; delay raised 24-h mortality, OR 2.7–3.3 (peer-reviewed, single centre).
- Arrival by ambulance: Kerala 10.3%, AIIMS Delhi about 4% (single-centre studies). Odisha 112 response 22.6 min (press, citing MHA).
- Odisha has 3 Level-I, 4 Level-II and 26 Level-III trauma centres (Lok Sabha reply, Dec 2025), so "nearest" and "capable" often differ.
- *Unverified:* D-Call Net's 38 → 21 min to treatment is the developer's claim. Volunteer-responder survival gains come from cardiac-arrest studies, not trauma.

**From our PoC** (12 scripted scenarios on real NH-16 points, real OSRM road times): in 7 of 12, the nearest hospital lacked something the injury needed. The extra drive to the right hospital was 0.6–15.8 min. Going there first removes a second hospital stop and a transfer, which works out to 20–35 min saved if door-in-door-out is 20 min and 45–60 min if it is 45 min. That assumption must be measured. Trigger to volunteer alert and hospital pre-alert took about 3 ms offline and a median of about 0.34 s with live routing.

## 7. Feasibility: who deploys it, rough cost

**Who deploys:**
- **State 112 (ERSS) / 108 operator** hosts Raahat as an extra alert source. MHA's ERSS 2.0 guidelines (Jan 2026) describe a Push API for external signals; whether third parties can use it is unverified.
- **District Magistrate / District Road Safety Committee** holds the key to helpers' names and runs the Rah-Veer appraisal.
- **State health department / PM-JAY SHA** keeps the list of what each hospital can treat up to date.
- **NSS, NCC, NDMA Aapda Mitra, nursing and pharmacy colleges** supply checked, first-aid-trained volunteers.

**Rough cost for one 60-km corridor pilot, 6 months** (author estimates, to be firmed up with the deploying agency):

| Item | Estimate |
|---|---|
| Cloud server, maps, routing (self-hosted OSRM + tiles) | ₹10,000–20,000 / month |
| Push / SMS alerts | small; volume-dependent |
| Volunteer first-aid training + kits (200 volunteers) | ₹4–6 lakh |
| Hospital capability verification visits | staff time |
| Rah-Veer awards | already funded by MoRTH (₹25,000 per award) |
| LLM / Bhashini translation | optional; Bhashini is a government service; the offline rules engine costs nothing |

Software is open source (MIT). The PoC needs no paid key to run.

**Risks we know about:** volunteer liability and verification at scale, state ownership of 112/108, language coverage (Bhashini voice ~12–13 languages; our offline lexicon covers 6), hand-set triage weights that need recalibration on iRAD / hospital outcomes, and false reports (handled by corroboration, provisional pre-alerts and 112 call-back).
