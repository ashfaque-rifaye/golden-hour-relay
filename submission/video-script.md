# Golden Hour Relay: 2-minute video script

> **Recorded version (20 Dec, 6 PM):** `project/video/out/*.mp4` was made automatically from the live app by `project/video/{sk,ghr}_video.py`. The exact narration lines are in that script. This file is the original plan.


Organiser storyboard: **0:00–0:20 problem · 0:20–1:30 product working · 1:30–2:00 impact and next steps.** Every shot below is a screen recording of the repo running locally. There are no slides in the demo section and no mock-ups.

**Setup before recording**
```powershell
cd golden-hour-relay
npm start
```
- Browser at **http://localhost:5310/demo** (the control room; `/` is now the role chooser), 1920×1080, full screen (F11). Chrome or Edge.
- Sign in once on /demo: press "Sign in as presenter". It sends a code to the fictional presenter number `+91 99999 00000` and shows the code on screen (demo mode, no SMS).
- Press **↺ Reset** first. Leave sim speed at **20**.
- Optional: a second take with the internet off and `$env:OFFLINE = "1"` to show it still runs (cached routes).
- Voice-over: your own voice, or a TTS read of the lines below. On-screen captions say the same.

---

## 0:00–0:20 · Problem (20 s)

| Time | Shot (all from the app) | Voice-over / caption |
|---|---|---|
| 0:00–0:08 | Open **/desk** alone, zoomed on the dark NH-16 map between Khordha and Cuttack. Hospitals are visible as markers (real OpenStreetMap data). | "11:40 pm on NH-16 in Odisha. A rider is hit by a truck. The nearest clinic is two minutes away, but it has no CT scanner and no neurosurgeon." |
| 0:08–0:20 | Slow pan across the markers to AIIMS and SCB Cuttack. Caption overlay: *57% of patients at one Level-2 trauma centre arrived as referrals · Rah-Veer: 217 awards in 4 years, 0 in Odisha* | "Bystanders don't know what to say, victims go to the wrong hospital first, and helpers fear the police. Rah-Veer paid out 217 times in four years, and never in Odisha." |

## 0:20–1:30 · The product working (70 s)

| Time | Shot | Voice-over / caption |
|---|---|---|
| 0:20–0:27 | Control room **/demo** with all 5 screens. Scenario **S01**. Click **Play voice note**. The Hindi transcript types out on the witness phone. | "One witness. One Hindi voice note. Nothing else." |
| 0:27–0:37 | All five screens light up together. Zoom on the **desk**: facts chips (1 injured, unresponsive, active bleeding, head injury, no helmet), then the trigger→screen latency grid labelled MEASURED. | "In about a second, the relay extracts the facts, scores severity, and every screen updates at once." |
| 0:37–0:50 | Zoom on the desk banner and map: **SCB Cuttack 9.4 min instead of nearest Rudra Hosp. 1.7 min**, teal route vs red-dashed route. Hover the triage contribution bars. | "It doesn't pick the nearest hospital. It picks one that can treat a head injury: CT, neurosurgery, ICU, blood bank, on real roads, inside the golden hour." |
| 0:50–1:00 | Zoom on the **volunteer phone**: red alert in Odia, 4.5 min away, route mini-map. Wait for "accepted", then the route animating. | "Verified volunteers within three kilometres get the route, what to bring, and first-aid steps in their own language." |
| 1:00–1:10 | Zoom on the **witness phone**: numbered steps and first-aid cards in Hindi, press 🔊, then the green **Good Samaritan GS-…** card. | "The witness gets clear instructions, and a code instead of a name. Police only ever see 'verified Good Samaritan'." |
| 1:10–1:18 | Zoom on the **hospital board**: CRITICAL pre-alert, needs chips, prep checklist, ETA counting down, "accepted". | "The trauma team is pre-alerted with an ETA before the ambulance even reaches the scene." |
| 1:18–1:30 | Admission happens (sim clock). Open **/dm**: chain verified, Rah-Veer ₹25,000 claim pre-filled with AUTO fields. Type a reason, click **Unseal (logged)**, and the identity appears with the audit entry in the chain. | "When the victim is admitted, the reward claim fills itself in from tamper-proof evidence. Only the District Appraisal Committee can open the helper's identity, and that is logged too." |

*Optional cut-in if time allows (replace 0:50–1:00):* scenario **S08** (almost no information) shows "SERIOUS (low information)" and a provisional pre-alert: "When it knows little, it plays safe."

## 1:30–2:00 · Impact and what's next (30 s)

| Time | Shot | Voice-over / caption |
|---|---|---|
| 1:30–1:45 | Open `results/bench.md` (rendered in the editor or browser), scroll to the right-vs-nearest table and the door-in-door-out table. | "In seven of our twelve test crashes, the nearest hospital couldn't treat the injury. Going right first avoids a second hospital stop: 20 to 60 minutes, depending on referral delay, which a pilot has to measure. Everything runs offline, with no paid keys." |
| 1:45–2:00 | Back to the control room on the "chain verified" state. Caption: *Pilot ask: NH-16 Khordha–Cuttack, 6 months · State 112/108 · DM offices · NSS/NCC volunteers* | "Next: verify hospital capabilities, test with real 108 audio, and pilot on sixty kilometres of NH-16 with the district magistrates. Golden Hour Relay." |

---

**Honesty checklist for the edit**
- Keep the SIMULATED labels visible. Do not crop them out.
- Do not claim "AI saves lives". Claim fact extraction and routing.
- Do not show a "minutes saved" number without saying it depends on door-in-door-out.
- The witness name in the vault ("Ramesh Behera (demo)") is fictional. Say so if you show it.
