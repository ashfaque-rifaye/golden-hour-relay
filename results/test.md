# Test results

`node scripts/test.mjs` on 2026-12-20T16:16:51.497Z (offline, rules engine, cached routes).

**121 passed, 0 failed, 2 known limitations reproduced.**


## extraction (scripted scenarios)

| Result | Case | Detail |
|---|---|---|
| pass | S01 hi |  |
| pass | S02 or |  |
| pass | S03 hi-Latn |  |
| pass | S04 en |  |
| pass | S05 hi |  |
| pass | S06 or |  |
| pass | S07 bn |  |
| pass | S08 hi |  |
| pass | S09 ta |  |
| pass | S10 hi-Latn |  |
| pass | S11 en |  |
| pass | S12 or |  |

## extraction robustness

| Result | Case | Detail |
|---|---|---|
| pass | hi-Latn noisy ASR: "bhai jaldi aao highway pe accident hua hai ek aa..." |  |
| pass | Hinglish code-mixed: "do log injured hain, ek ka leg toot gaya, dusra ..." |  |
| pass | en panicked: "oh god a car flipped over, I think three people ..." |  |
| pass | hi range: "5-6 लोग घायल हैं, बस पलट गई" |  |
| pass | or: "ଦୁଇ ଜଣ ଆହତ, ଜଣେ ଚେତା ନାହିଁ" |  |
| pass | bn: "একজন অজ্ঞান, মাথা থেকে রক্ত পড়ছে" |  |
| pass | ta: "இரண்டு பேர் காயம், ஒருவர் மூச்சு விட சிரமப்படுகி..." |  |
| pass | te: "ఒకరు స్పృహ లేదు, చాలా రక్తం పోతోంది" |  |
| pass | en minor: "scooter slipped, the girl has some scratches on ..." |  |
| pass | en no injury: "small bump between two cars, nobody is hurt, eve..." |  |
| pass | tap only (no words): "" | no information: safe default is SERIOUS, pre-alert provisional |
| pass | kn (unsupported script): "ಒಬ್ಬರು ಪ್ರಜ್ಞೆ ಇಲ್ಲ, ತುಂಬಾ ರಕ್ತ" | Kannada not in the offline lexicon: flagged, falls back to SERIOUS (provisional); needs LLM/Bhashini |
| pass | ml (unsupported script): "ഒരാൾക്ക് ബോധമില്ല, ധാരാളം രക്തം" |  |
| KNOWN LIMIT | en negation: "he is not bleeding, he is conscious and talking" | heavy_bleeding: got true, want null / negation is not handled: "not bleeding" still sets bleeding (over-triage, the safe direction) |
| pass | hi negation: "खून नहीं निकल रहा, होश में है" | passes only because नहीं sits between खून and निकल; there is no general negation handling |
| KNOWN LIMIT | ur (Arabic script): "ایک آدمی بے ہوش ہے، بہت خون بہہ رہا ہے" | consciousness: got "unknown", want "unresponsive" / Urdu script not in the offline lexicon (and not flagged as unsupported) |
| pass | prank / false report: "just testing the app lol" | by design: text alone cannot detect a false report; treated as low-information SERIOUS. Mitigation: corroboration, device reputation, 112 call-back |

## triage

| Result | Case | Detail |
|---|---|---|
| pass | S01 unconscious rider, head bleed -> critical + neurosurgery |  |
| pass | S05 minor scrapes, helmet worn -> not bypassed | MINOR |
| pass | S08 almost no information -> serious, provisional | SERIOUS (low information) |
| pass | S10 8-10 hurt -> mass-casualty plan |  |
| pass | S11 nobody hurt -> no hospital |  |
| pass | more red flags never lower p (monotonic) |  |

## privacy

| Result | Case | Detail |
|---|---|---|
| pass | desk screen: no witness name/phone, no volunteer phone (4 messages) |  |
| pass | hospital screen: no witness name/phone, no volunteer phone (3 messages) |  |
| pass | witness screen: no witness name/phone, no volunteer phone (3 messages) |  |
| pass | volunteer screen: no witness name/phone, no volunteer phone (9 messages) |  |
| pass | dm screen: no witness name/phone, no volunteer phone (3 messages) |  |
| pass | police copy: no names, only "verified Good Samaritan" codes |  |
| pass | witness gets a GS code | GS-5LU5-5V |
| pass | vault stores ciphertext only (no plaintext name) |  |

## vault

| Result | Case | Detail |
|---|---|---|
| pass | unseal without a real reason is refused |  |
| pass | unseal with reason returns the identity |  |
| pass | unseal is written to the audit log and the evidence chain |  |
| pass | unknown code is refused |  |

## chain

| Result | Case | Detail |
|---|---|---|
| pass | evidence chain verifies |  |
| pass | editing an old entry is detected | {"ok":false,"brokenAt":0} |
| pass | chain verifies again after restoring |  |

## corroboration

| Result | Case | Detail |
|---|---|---|
| pass | second report within 400 m joins the same incident |  |
| pass | two independent devices confirm the pre-alert | confirmed |
| pass | a report 30+ km away is a new incident |  |
| pass | tap with no words -> provisional pre-alert | provisional |

## routing

| Result | Case | Detail |
|---|---|---|
| pass | point not in cache -> labelled straight-line estimate |  |
| pass | scenario point -> cached OSRM route | estimate |

## offline

| Result | Case | Detail |
|---|---|---|
| pass | no network calls were made in offline mode | 0 calls |

## live channel

| Result | Case | Detail |
|---|---|---|
| pass | 10 concurrent SSE clients connect (HTTP 200) | 10 streams open |
| pass | a normal request is answered while 10 streams are open |  |
| pass | every one of 10 clients receives a broadcast update | 10/10 |
| pass | a desk-only update reaches desk, control and the multiplexed presenter stream only | role=desk / role=control / roles=witness,volunteer,desk,hospital,dm / role=desk |
| pass | one multiplexed stream counts once per role (presence) but is a single connection |  |
| pass | closed streams are removed | 6 left |
| pass | every page route answers 200 (/, /demo and its /stage and /control aliases, five role screens) | / 200, /demo 200, /stage 200, /control 200, /witness 200, /volunteer 200, /desk 200, /hospital 200, /dm 200 |
| pass | the presenter view opens ONE multiplexed stream for its five panes (hub before the iframes) |  |

## characters

| Result | Case | Detail |
|---|---|---|
| pass | landing page mounts the story scene, labelled as an illustration with simulated responders |  |
| pass | the witness REPORTING screen has no characters or animation (illustrations only after sending) |  |
| pass | every illustration and character honours prefers-reduced-motion |  |
| pass | presenter strip is labelled as a demo in plain words and moved only by incident events |  |

## raahat

| Result | Case | Detail |
|---|---|---|
| pass | every page I own is titled Raahat and none says "Golden Hour Relay" | 200,200,200,200,200,200 |
| pass | headers use the new mark, not ghr-mark.svg |  |
| pass | landing has the two entry buttons: "I saw a crash" -> /witness, "I'm riding: turn on Raahat" -> /ride |  |
| pass | every page sets the theme before paint (no flash) |  |
| pass | witness keeps the recorder ids and adds the photo and location controls |  |
| pass | witness reporting screen has no jargon ("sealed", "simulated", "PII", "verified") |  |

## photos

| Result | Case | Detail |
|---|---|---|
| pass | checkPhotos: a small JPEG data URL is accepted |  |
| pass | checkPhotos: an oversized photo -> 413, a non-image -> 400, more than 3 -> 400, a non-list -> 400 |  |
| pass | POST /api/trigger with 2 small photos -> 200, stored on incident.photos | HTTP 200 |
| pass | desk, hospital and volunteer views carry the photos; the witness view only a count |  |
| pass | POST /api/trigger rejects an oversized photo (413), a non-image (400) and 4 photos (400) | 413/400/400 |

## place

| Result | Case | Detail |
|---|---|---|
| pass | /api/place names a GPS point offline (NH-16 place or nearest hospital) and refuses bad input | Jaydev Vihar Flyover, NH-16 |

## offline

| Result | Case | Detail |
|---|---|---|
| pass | no network calls from the photo and place tests | 0 calls |

## sign-in

| Result | Case | Detail |
|---|---|---|
| pass | demo data holds numbers only: no passwords, hashes or codes, and the password file is gone |  |
| pass | password sign-in is gone (/api/login -> 404) | HTTP 404 |
| pass | OTP: bad number format -> 400, unknown number -> 404 | 400/404 |
| pass | OTP: known number (any format) gets a 6-digit demo code, 5 min expiry |  |
| pass | OTP: wrong codes -> 401 counting down, no cookie; the 5th wrong try kills the code (410) | 401,401,401,401,410 |
| pass | OTP: after too many tries even the right code is refused (410) |  |
| pass | OTP: an expired code is refused (410) |  |
| pass | OTP: right code -> 200 + session cookie, /api/me shows the role; the code cannot be reused (410) |  |
| pass | OTP: at most 5 codes per number per 10 minutes (6th -> 429) | 200,200,200,200,200,429 |
| pass | sign-in panel asks only for a mobile number and a one-time code |  |
| pass | the witness reports with no account (anonymous trigger -> 200) |  |
| pass | unseal with no session -> 403, identity not returned | HTTP 403 |
| pass | unseal signed in WITHOUT the DM role (desk) -> 403 | login 200, unseal 403 |
| pass | unseal signed in WITH the DM role -> 200 and the identity | login 200, unseal 200 |
| pass | the unseal audit entry names the signed-in demo account | District office (demo account dm.khordha) |
| pass | volunteer, hospital and claim actions refuse the wrong role (403) | 403/403/403 |
| pass | hospital account can answer a pre-alert (200) | HTTP 200 |
| pass | /api/me reports the session; logout ends it |  |
| pass | session cookie is HttpOnly and SameSite=Strict |  |

## characters

| Result | Case | Detail |
|---|---|---|
| pass | desk and volunteer views carry acceptedAt once a volunteer accepts (drives the animation) | 1797783411293 |

## AI (offline)

| Result | Case | Detail |
|---|---|---|
| pass | with AI_OFFLINE=1 extraction falls back to the rules engine | rules: AI offline: rules engine |
| pass | incident records which engine produced the facts (ai.engine = rules) | {"engine":"rules","ms":0.47,"pending":false,"model":null} |
| pass | Gemini merge never lowers severity (keeps unresponsive, bleeding, count 2) but adds new danger signs | {"injured_count":"rules","consciousness":"rules","breathing":"rules","heavy_bleeding":"rules","trapped":"gemini-test","head_injury":"rules","chest_injury":"rules","abdominal_injury":"rules","limb_fracture":"rules","burns":"rules","vomiting":"rules","fire_risk":"rules","child_or_elderly":"rules","helmet":"gemini-test","vehicles":"gemini-test","mechanism":"rules","no_injury":"rules","minor_injury":"rules","landmark":"rules"} |
| pass | /api/ai/status reports offline (rules engine) | AI offline · rules engine |
| pass | /api/ai/status holds no secret values |  |
| pass | /api/tts refuses text over 400 characters (413) | HTTP 413 |
| pass | /api/tts without a configured voice answers 503 so the page uses the browser voice | HTTP 503 |
| pass | /api/tts is rate-limited to 30 a minute per IP (429) | 2 refused |

## offline

| Result | Case | Detail |
|---|---|---|
| pass | still no network calls after the AI tests | 0 calls |

## ride crash alerts

| Result | Case | Detail |
|---|---|---|
| pass | POST /api/crash works without sign-in and creates an incident through the normal pipeline | HTTP 200 GHR-0005 |
| pass | a no-response crash is triaged at least SERIOUS and goes to a hospital | CRITICAL -> SCB Cuttack |
| pass | the pipeline text is written from the signals | Automatic crash alert from Raahat: impact 6.1 g at 58 km/h on a motorbike, the rider is not responding to the phone after 15 s, heart rate 128. |
| pass | live vitals are appended with the rider token; a wrong token is refused (403) | HTTP 200/403 |
| pass | "Send ambulance" needs a hospital sign-in (403 without) | HTTP 403 |
| pass | hospital confirms the ambulance; the ride screen gets the ETA over the live channel | HTTP 200, flash,crash,crash,crash:ambulance |
| pass | hospital sees blood group, allergies and family numbers; desk sees names only; nobody sees the token |  |
| pass | "I'm okay" cancels the alert (rider token, no sign-in) | HTTP 200 |
| pass | POST /api/crash is rate-limited to 10 a minute per IP (429) | 400,400,400,400,400,400,400,400,400,400,429 |
| pass | /ride page answers 200 and has the demo controls the video uses | HTTP 200 |
| pass | ride and hospital copy avoid jargon (sealed, verified, simulated, PII, evidence chain) |  |

## offline

| Result | Case | Detail |
|---|---|---|
| pass | still no network calls after the ride tests | 0 calls |

All robustness utterances were written by the PoC author; non-English ones need native-speaker review.
