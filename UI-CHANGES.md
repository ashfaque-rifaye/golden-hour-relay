# UI changes: Raahat rename, witness photos + location, plain words, light and dark themes (20 Dec 2026, 21:28 to 21:45 IST)

Status: **done, and the app works.** `npm test`: **121 passed, 0 failed** (includes the other builder's new tests). Checked with headless Playwright at 390x844 and 1440x900 in both themes.

- **Rename:** Golden Hour Relay is now **Raahat** ("relief"; "raah" is road). Tagline: "Help on the way, in the first hour." Every page I own uses `/img/brand/raahat-mark.svg` and an Apple touch icon. Landing wordmark: "Raahat" in Space Grotesk 700 with "राहत". README and package.json updated. Incident ids stay `GHR-0001` (internal).
- **Witness photos:** "Add photos" (up to 3; `#photoIn` file input with `capture="environment"`, big tile `#addPhoto`, previews in `#photoList` with remove buttons, count in `#photoCount`). Resized on the phone to 1024 px JPEG at 0.7 (re-encoding drops EXIF). Shown again in the review sheet (`#rvPhotos`) and after sending.
- **Witness location:** asks for GPS on load (not inside /demo iframes). Pin card `#locPin` with place name `#locName` and "Location tagged at HH:MM · within N m" in `#locAcc`. `#realGps` = "Use my location". If denied: plain message, a landmark box `#landmark`, and the demo NH-16 place picker `#loc` (kept for the presenter view).
- **Server:** `POST /api/trigger` accepts `photos` (max 3, `data:image/jpeg|png|webp` only, under 400 KB each; otherwise 400 or 413) and `located` (accuracy, time). Stored as `incident.photos`; sent in the desk, hospital and volunteer views (witness view gets only a count). New `GET /api/place?lat=&lon=` (`server/place.js`): Google Geocoding when configured, else the nearest NH-16 place, named NH-16 stretch or OSM hospital; never blocks a report.
- **Desk and volunteer** show the scene photos; the desk also says when the location came from phone GPS.
- **Plain words:** "sealed", "simulated", "verified", "evidence chain", "pre-alert", "PROOF OF CONCEPT" and similar are replaced across landing, witness, desk, demo, volunteer and district office. One short demo note per screen: "This is a demo. No real ambulance or hospital is contacted."
- **Landing story:** five steps (crash; riding with Raahat; bystander report; hospital heads-up; helpers protected and rewarded) beside the 3D logo (swaps by theme), with "I saw a crash" -> /witness and "I'm riding: turn on Raahat" -> /ride.
- **Themes:** tokens at the top of the "RAAHAT" section at the end of `redesign.css` (`--bg --surface --surface-2 --fg --fg-muted --border --accent --accent-strong --on-accent --gold --ok --warn --link`). `--text` was already the font stack, so text colour is `--fg`. Inline head script sets `data-theme` before paint; `initTheme()` in `common.js` wires the sun/moon `#themeBtn` and syncs open tabs and iframes. The toggle is hidden inside /demo iframes.

# UI changes: redesign (Direction B) + road journey, 20 Dec 2026 (19:36 to 20:10 IST)

Status: **done, and the app works.** `npm test`: **96 passed, 0 failed**. Backups of every changed file: `_backup-redesign/`.

- **New stylesheet `public/css/redesign.css`**, loaded last on every page. Fonts are self-hosted (`/fonts/fonts.css`): Space Grotesk display, Inter UI, JetBrains Mono for IDs and times. Google Fonts links are removed.
- **Landing:** dark hero with large type, the 3D orbit clip in a tilt card (falls back to the bystander photo if the clip is missing) and as a faint motion background, an idle road-journey loop ("Illustration · simulated responders"), the 3D renders, restyled story, role cards and architecture SVG.
- **Witness:** stark ink/white/#D9042B; the report button is at least 32% of the screen height; no animation and no AI marks before sending; all element ids unchanged.
- **108 desk:** dark three columns (queue, map, detail); a golden-hour countdown ring per incident (60 min from the report, updated each second, colour steps only).
- **Presenter:** dark five-pane grid with numbered pane labels and one red accent.
- **Hospital:** ticket-style pre-alert with a perforated edge and a tickable readiness checklist.
- **Volunteer:** full-bleed map with the route card as a bottom sheet and an ETA chip.
- **District office:** warm paper with an always-visible audit ledger of the evidence chain.
- **Gemini marks:** violet 4-point sparkle, a faint star cluster and a violet hairline.
- **Road journey** (`mountRelayStrip` in `public/js/characters.js`): road with five stops (witness reports, volunteer rides, 108 on the way, hospital ready, admitted); rider, ambulance (siren glow) and hospital (pulsing cross) move only on incident events; self-drawing dashed trails; travelling ETA chips; a one-off "Gemini read the report" sparkle; a one-line caption. On /demo (bigger, dark), /desk (compact, hidden inside the presenter pane), /hospital (ambulance approaching with ETA), /volunteer (your own rider), /witness after sending only, and the landing page (scripted loop). Reduced motion: static positions, no timers.
- **Hear it:** long text is split into sentence chunks under 380 characters and played in order (`ttsChunks` in common.js).
- **Server:** `.jpg`, `.webp` and `.mp4` now get proper MIME types.
- Map containers (`#map` on the desk, `#mini` on the volunteer) are unchanged for the Google Maps swap.

# UI changes: full rebuild, 20 Dec 2026 (16:50 to 17:15 IST)

Status: **done, and the app works.**
- `npm test`: **74 passed, 0 failed**. That is the 55 existing tests plus 19 new ones; the 2 known limitations are unchanged.
- The server runs with `PORT=5320 npm start`.
- Every page was checked in the in-app browser.

The design follows `design-canvas/project/` (Main, GHR-Witness, GHR-Volunteer, GHR-Desk, Picks): "one job per screen, one thumb".
- Colours: paper #FAF9F6, ink #16181A, report red #C8102E (used only for the report action and the CRITICAL badge), caution #B86E00, done green #1F7A4D, info blue #0B5CAD.
- Type: Atkinson Hyperlegible for text, Inter for numbers, Noto Sans for Indic scripts. Fonts load from a Google Fonts `<link>` with system fallbacks.
- No gradient glows, glass, emoji icons or KPI-tile grids. Icons are inline SVG.

**Backup** of the pre-rebuild code: `_backup-rebuild/` (public, server, scripts, README, UI-CHANGES, .claude). To revert, copy it back. The older `public.bak-20dec/` and `server.bak-20dec/` are untouched.


## Google AI: Gemini 3 Flash + Chirp 3 voice (20 Dec, 19:25 to 19:45 IST)

Status: **done, and the app works.** `npm test`: **96 passed, 0 failed** (87 before, plus 9 AI tests). Backups of every changed file: `_backup-ai/`.

- **Gemini in the pipeline.**
  - The rules engine still runs first, so alerts go out in milliseconds.
  - Then Gemini 3 Flash on Vertex AI re-reads the words. It returns JSON facts, an English translation and a one-line responder summary.
  - The merge is conservative: Gemini can add danger signs, never lower severity.
  - Each incident records `ai: { engine, ms, added }` and which engine set each fact.
  - The screens update over the same SSE bus (`incident:update`).
  - Message translation also uses Gemini now (Bhashini first if configured). Claude is no longer called.
- **Chirp 3 voice.**
  - `POST /api/tts {text, lang}` returns `audio/mpeg`. It caps text at 400 characters and allows 30 requests a minute per IP.
  - Every "Hear it" uses it: volunteer steps, witness after-sending steps, and a new "Hear pre-alert" on the hospital card.
  - If the voice is not configured, the browser voice is used.
  - Odia has no Chirp 3 voice: the English step is read in en-IN, and the button and a note say so.
- **AI stars.**
  - A 4-point star with "Gemini", "Gemini translation", "Gemini summary" or "Voice: Chirp 3" marks every AI-produced element on the desk, hospital, volunteer and witness (after sending) screens.
  - "Gemini checking…" shows while it runs.
  - Header pill on `/demo`, `/desk` and the landing page: "AI live · Gemini 3 Flash · Chirp 3", or grey "AI offline · rules engine" (from `GET /api/ai/status`).
  - Stars twinkle on responder screens only. The witness reporting screen has no AI marks and no animation; after sending, its stars are static.
  - `prefers-reduced-motion` stops the twinkle.
- **Removed** the "Illustration (AI-generated)" caption on the landing hero. The alt text stays. SIMULATED and DEMO labels are unchanged.
- **Architecture:**
  - `docs/ARCHITECTURE.md` has a Mermaid diagram, components with file paths, per-step timings, the AI calls with their timeouts and fallbacks, auth, the vault, real vs simulated, and the Cloud Run production target.
  - The landing page has the same boxes as an SVG ("How it is built").
- **Tests and checks:**
  - `npm test` sets `AI_OFFLINE=1`. New offline tests:
    - the rules fallback is used;
    - Gemini merge never lowers severity;
    - `/api/ai/status` says offline and holds no secrets;
    - `/api/tts` gives 413 over 400 characters, 503 with no voice, and 429 after 30 a minute.
  - `npm run ai:live` is the opt-in live check. Last run: S01, S02 and S07 were all read by Gemini in 2.6 to 5.5 s, with correct facts, translation and summary. Chirp 3 hi-IN made 13.5 KB of MP3 in 0.7 s.
- **Browser check (port 5345):**
  - On `/demo`, S01: the desk showed "Gemini checking…", then after about 2.6 s the Gemini, translation and summary stars.
  - On `/volunteer`, "Hear it" made a POST to `/api/tts`, which returned 200 `audio/mpeg`.
  - On `/witness`, before sending there were no AI marks and no running animations.
  - No console errors.

## Sign-in: mobile + OTP (20 Dec, 19:30 IST)

Password sign-in is gone; responders now sign in with a mobile number and a one-time code. The details below replace the password notes further down.

- **Server:**
  - `POST /api/otp/request {phone}` sends a code. In demo mode it returns `demoCode`, because there is no SMS gateway.
  - `POST /api/otp/verify {phone, code}` sets the same HttpOnly SameSite=Strict session cookie as before.
  - `/api/login` now returns 404.
  - Rules: a code lasts 5 min and works once; 5 wrong tries kill it; 5 codes per number per 10 min; stored as HMAC-SHA256; compared with `timingSafeEqual`; `OTP_DEMO_SHOW_CODE=0` hides the code.
- **Data:**
  - `data/demo-accounts.json` holds number, name and roles only.
  - `data/demo-numbers.md` is the list for judges.
  - `demo-passwords.json` and `demo-accounts.seed.json` are deleted.
- **UI:**
  - **Step 1:** a `+91` mobile field with demo-number chips, then "Send OTP".
  - **Step 2:** a one-time-code field that auto-submits at 6 digits, with a "Demo: no SMS is sent. Your code is …" banner, "Resend in 30 s" and "Change number".
  - The `/demo` "Sign in as presenter" button sends the presenter code straight away.
- **Unchanged:** the witness stays account-free, and role checks are as before.
- **Tests:** 87 passed, 0 failed.
  - 9 new OTP cases: format 400, unknown 404, wrong-code countdown, 5th wrong try 410, expiry 410, success and cookie, single use, rate limit 429, `/api/login` 404, and the data has no secrets.
- **Backups:** `_backup-otp/`.

## What was rebuilt

1. **Connection stall fixed (Codex lead #3).** Each page holds at most ONE live stream.
   - The server accepts `/events?roles=a,b,c`: one connection carries several role feeds. `?role=x` still works.
   - `/demo` creates one hub (`public/js/hub.js`, loaded before the iframes). Its five panes subscribe to the hub instead of opening their own stream (`connect()` in `common.js`).
   - Verified in the browser: `/api/streams` reports **1 stream** for the whole presenter view, even with 4 extra embedded witness panes added. A separate `/witness` tab opened next to it loaded in 32 ms (DOMContentLoaded).
   - New tests: 10 concurrent SSE clients all receive a broadcast; a desk-only update reaches only desk, control and the multiplexed stream; normal requests are still answered while the streams are open; closed streams are removed; the presenter page creates its hub before the iframes.
2. **Witness `/witness`: no account, ever.**
   - One huge red mic button. "Type instead" and "Tap only" are secondary.
   - Sending needs a **slide or a 1.2 s hold** (Enter or Space on the thumb also works). A 3-second countdown with a big **Cancel** follows. The presenter's demo voice note goes straight to the countdown.
   - After sending: "Thank you. Your report is in." and a six-step Swiggy-style timeline (report sent, understood, volunteer, 108, hospital told, patient at hospital). Real steps have a solid dot. Simulated steps have a dashed dot and say "Simulated…", for example "Simulated 108 desk, not a real dispatch".
   - Then NHS-style first-aid cards: one step per card, "Hear it", "Next step", the NOT CLINICALLY REVIEWED tag and "Not yet reviewed by a clinician".
   - Also: the Good Samaritan code card; "What you said" and "Message the volunteer" behind disclosures; "Call 112 from your phone".
3. **Landing `/`**: a clean role chooser.
   - "I saw a crash" (the only red), Volunteer, 108 desk, Hospital, District office, and "Watch the demo", which opens `/demo`.
   - The honesty labels REAL DATA, SIMULATED and NOT CLINICALLY REVIEWED are explained.
   - The hero is `public/img/hero-bystander.jpg` with a visible caption, **"Illustration (AI-generated)"**. On phones it is cropped to the left side.
   - **The old control room moved to `/demo`**, with aliases `/stage` and `/control`. All `?embed=1`, `?lang=`, `?vid=` and `?h=` parameters still work.
4. **Volunteer `/volunteer`**: dark screen per the mock-up.
   - Severity pill, "Crash 1.0 km from you", the injury in one sentence, a route map with "N min by two-wheeler", and 108 / Others / Bring.
   - **Equal-size "Can't go" and "I'm going"** buttons (64 px), then "I've arrived", the GS code, and the first-aid cards.
   - DEMO ALERT label.
5. **108 desk `/desk`**:
   - A demo-mode strip at the top.
   - Queue on the left, with severity and a live age.
   - The incident in the centre: headline, Hurt / Breathing / Helmet / Bleeding, the **witness's words in the original language next to "What we understood"**, actions, the map. Timeline and measured latency, the severity breakdown and the police copy are behind "Details".
   - **"Right hospital, not nearest"** on the right: the chosen hospital against the nearest, minutes saved, the MCI split, and "Who has responded".
6. **Hospital `/hospital`**: a Pulsara-style pre-alert card.
   - Summary, local-language facts, needs, a large ETA, and equal **Accept / Can't take** buttons.
   - "Get ready" checklist and capability tags behind disclosures.
7. **District office `/dm`**:
   - The calm totals are one sentence, for example "3 cases · 9 sealed helpers · 1 claim ready · every evidence chain verifies".
   - The sealed-identity desk: lock per GS code, the pre-filled Rah-Veer claim, unseal with a reason, approve or return. The evidence chain is behind a disclosure.
8. **Demo role sign-in, enforced on the server (Codex lead #2).**
   - `server/auth.js` uses scrypt from `node:crypto` (N=16384), a per-account salt, timing-safe compare, and in-memory sessions in an HttpOnly, SameSite=Strict cookie.
   - The seed file `data/demo-accounts.seed.json` holds hashes only.
   - The server checks the role on `/api/volunteer` (volunteer), `/api/prealert` (hospital), `/api/message` from desk or volunteer, and `/api/unseal`, `/api/claim` and `/api/audit` (dm). Without the role it answers **403**. The unseal audit entry records which demo account opened it.
   - Every role screen shows "DEMO SIGN-IN, NOT PRODUCTION AUTH". `/demo` has a "Sign in as presenter" bar and reloads its panes after sign-in.
   - The witness and `/api/trigger` stay anonymous.
   - New tests: wrong password → 401; anonymous trigger → 200; unseal with no session → 403; unseal as desk → 403; unseal as DM → 200 with the identity; the audit entry names the account; wrong-role volunteer, hospital and claim actions → 403; a hospital account can accept → 200; `/api/me` and logout work; cookie flags; the seed file has no plaintext passwords.

### Demo accounts
- Usernames: `volunteer.ravi`, `desk.khurda`, `hospital.scb`, `dm.khordha`, and `presenter`. The presenter account holds all four roles and is the one to use for `/demo`.
- **Passwords are in `data/demo-passwords.json`.** They are demo-only and are not repeated here.
- After editing that file, run `node scripts/seed-accounts.mjs` to rebuild the hashes.

## What was checked in the browser (in-app browser, port 5320)
- **S01** (Hindi, rider unconscious):
  - Run from the witness's demo voice notes at 375 px: countdown, then the timeline and first-aid cards.
  - Run again from `/demo` at 1366×768: all five panes updated, 1 stream.
  - The district office then had a ready claim. "Unseal (logged)" as presenter revealed the demo identity, and `/api/audit` returned 200.
- **S08** (almost no information) from `/demo` at 1024×576: SERIOUS, "No details given", and the volunteer was alerted.
- **S10** (bus overturned, 10 hurt) from `/demo` at 1024×576: CRITICAL; the desk shows "Mass casualty: split across Apollo, Capital Hosp., SCB Cuttack"; the hospital card shows 10 patients and the Odia facts.
- **Slide-to-send and Cancel** on `/witness`: a real drag started the countdown, Cancel stopped it, and the incident count was unchanged.
- **375 px**: `/`, `/witness`, `/volunteer`, `/desk`, `/hospital` and `/dm`, with no horizontal overflow (scrollWidth = 375).
- **1366×768**: `/demo`, `/desk`, `/hospital`, `/dm` and `/`.
- **1024×576**: `/demo`, where the toolbar was tightened.
- `?lang=hi` on `/volunteer` shows the Hindi first-aid card.
- **Console**: two "used before initialization" errors were found and fixed. The hub now replays buffered messages asynchronously. After the fix, no new errors appeared.

## Not done (stated plainly)
- **The live feed itself is not role-gated.** `/events` still streams each role's view to anyone who asks. Only actions and the identity unseal are checked on the server. The views were already privacy-filtered (tested), but a pilot must authenticate the stream too.
- **Sessions are in memory.** A server restart signs everyone out. There is no rate limit on `/api/login`, no password change and no lockout. This is demo auth only.
- **A volunteer account can act for any simulated volunteer.** The account is not bound to one volunteer id.
- **No cross-tab sharing.** Separate tabs each hold their own stream, so 6 or more separate tabs of this host can still hit the browser limit. A BroadcastChannel or SharedWorker leader was not built. Each tab, and the whole presenter view, uses one stream.
- **At 1024×576 the presenter view scrolls.** The panes stack two per row. At 1366×768 all five fit, but the desk and hospital panes are short, so the desk scrolls inside its pane.
- **The desk's "Message witness" uses the browser `prompt()`**, not an in-page composer. "Send ambulance" is a disabled status button, because the simulated 108 is dispatched automatically.
- **No PWA.** There is no manifest and no service worker (unchanged from before).
- **Not fully localised.** New English strings (the timeline titles, "Hear it" and others) are not in the phrasebook. Non-English screens mix phrasebook text with English chrome.
- **The old stylesheets are still on disk.** `public/css/app.css` and `phone.css` are no longer linked by any page.
- **Video script:** `submission/video-script.md` still says the control room is at `http://localhost:5310/`. Use **`/demo`** instead. The button text changed from "▶ Play voice note on witness phone" to "Play voice note". The DM button text "Unseal (logged)" is unchanged. Before recording, sign in once on `/demo` with the presenter account.
- **Not checked:** Safari, a real Android phone, real speech recognition, and offline mode (`OFFLINE=1`) in the browser.

## Characters and animation (20 Dec 2026, 17:35 to 17:55 IST)

Hand-built SVG characters with CSS and a little JS. No npm installs, no external assets, no copied characters. They are original, respectful Indian characters. No injuries or blood are drawn: the injured rider sits calmly with the helmet on.

**Files**
- New: `public/js/characters.js` (all characters and the four uses below) and `public/css/characters.css` (animations).
- Changed: `public/index.html`, `public/demo.html`, `public/js/control.js`, `public/volunteer.html`, `public/js/volunteer.js`, `public/witness.html`, `public/js/witness.js`.
- Server: `volPublic()` in `server/pipeline.js` now also sends `acceptedAt` (when a volunteer accepted). It is a timestamp only, no personal data.
- Backup of every changed file: `_backup-chars/`. To revert, copy it back and delete the two new files.

**Cast**: a witness (teal kurta, mustard dupatta) who taps her phone while signal rings pulse out; a volunteer on a blue scooter (green vest with a reflective band, white helmet) whose wheels spin while moving; a 108 ambulance with a flashing red and blue light bar; a trauma centre whose windows light up and which shows a "Pre-alert received" badge; the injured rider, sitting calmly.

1. **Landing (`/`): "How one report travels".** A side-scrolling road scene below the "I saw a crash" button. Four steps: witness reports, volunteer rides in, 108 on the way, hospital ready. It plays once when it scrolls into view. Then the steps 1 to 4 and "Play again" can be clicked. Labelled "Illustration · simulated responders". The hero image and its "Illustration (AI-generated)" caption are unchanged.
   - On screens narrower than 740 px the scene shows half the road, and a camera pans to follow each step, side-scroller style.
   - `/?play=auto` is for filming. It scrolls the scene into view and plays it once at a fixed pace: step 1 at 1.0 s, step 2 at 4.6 s, step 3 at 8.2 s, step 4 at 11.8 s. It sets `data-story-done="1"` on `<html>` at about 14 s.
2. **Presenter view (`/demo`): a strip of live characters** between the "what just happened" row and the five panes. The stations are volunteer start, crash scene, 108 base and the chosen hospital. Positions come only from the incident events on the page's single hub stream, with no fake timeline:
   - The witness's rings pulse when a new report arrives. A small witness avatar in the witness pane's label also taps her phone.
   - The rider starts moving when a volunteer's status becomes "en route". It moves at the simulated ETA and the sim speed, the same numbers the server uses for its timers. It reaches the scene only on the real "arrived" event, and stops at 97% until then. It follows the volunteer who will arrive first.
   - The ambulance moves on the real 108 status changes: dispatching, en route to scene (from `departedAt`), at scene, transporting, arrived at hospital. Its lights flash until it reaches the hospital.
   - The hospital lights up when the pre-alert exists. Its badge reads "Pre-alert received", then "Trauma team ready" on accept, then "Patient admitted".
   - The strip carries a dashed "SIMULATED RESPONDERS" chip and the note "Moved by live relay events".
   - Reset clears it. It still uses one live stream (`/api/streams` is unchanged).
3. **Volunteer (`/volunteer`).** Once the volunteer is going, a rider rides along a small route bar under the map. When the server says "arrived", a short celebration plays: a green tick, rings and "You're on scene. Thank you." It lasts about 2.5 s and then removes itself.
4. **Witness (`/witness`), only after sending.** Each first-aid card has a small looping illustration:
   - scene safety: a car parked off the road with hazards blinking, and a warning triangle;
   - spine, trapped or fracture: a raised hand meaning "don't move them";
   - helmet: the helmet stays on, with a "KEEP ON" tick;
   - bleeding or CPR: hands pressing steadily (no blood);
   - airway: a person lying on their side, breathing;
   - comfort or chest: sitting beside the person;
   - anything else: a phone calling for help.
   The NOT CLINICALLY REVIEWED label stays.
   - **Safety rule: the reporting part of `/witness` (before sending) has no characters and no animation.** A panicked witness needs that screen to stay minimal. The illustrations are added only in `renderActive()`, and a test enforces this.

**Rules kept**
- `prefers-reduced-motion`: every animation and transition is switched off. The landing scene shows its final frame and does not autoplay. The arrival celebration is skipped.
- Only transforms and opacity are animated. Moving characters use `requestAnimationFrame`, with a 1 s timer as a fallback because background tabs pause rAF.
- No horizontal overflow at 375 px or 1920 px, and the scene has a fixed aspect ratio, so there is no layout shift.
- All routes, the API, sign-in, the role checks, the SSE multiplexing and all honesty labels are unchanged.

**Tests**: `npm test` gives **79 passed, 0 failed** (74 before, plus 5 new "characters" tests). The new tests check that:
- the story scene is mounted and labelled;
- there are no characters on the reporting screen;
- reduced motion is honoured;
- the strip is labelled and driven by `strip.update(inc)`;
- `acceptedAt` is sent once a volunteer accepts.

**Not done**
- The fire card uses the "phone calling" fallback picture.
- Reduced motion was checked in code, not with an emulated media query in the browser.
