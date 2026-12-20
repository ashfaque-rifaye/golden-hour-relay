# Golden Hour Relay: architecture

One crash report starts everything. The server answers with a fast rules engine first, so alerts go out in milliseconds. Then Google Gemini re-reads the words and the screens update. Nothing waits for AI.

## Diagram

```mermaid
flowchart LR
  W["Witness phone<br/>public/witness.html<br/>voice · text · tap, no account"] -- "POST /api/trigger" --> P
  subgraph S["Node server · server/ (no npm packages)"]
    P["pipeline.js<br/>the relay"] --> R["extract.js<br/>rules engine ~1 ms"]
    R --> T["triage.js<br/>severity score"]
    T --> H["hospitals.js + routing.js<br/>right hospital, OSRM road times"]
    T --> V["volunteers.js<br/>nearest volunteers, 108 base"]
    P --> VA["vault.js<br/>AES-256-GCM identity vault<br/>SHA-256 evidence chain"]
    P --> B["bus.js<br/>SSE /events"]
    A["auth.js<br/>mobile + OTP, session cookie"]
    TR["translate.js<br/>Bhashini or Gemini"]
    I["index.js<br/>HTTP API, /api/tts, /api/ai/status"]
  end
  P -. "after alerts, async<br/>8 s timeout" .-> G["Gemini 3 Flash<br/>Vertex AI<br/>googleai.js"]
  I -. "15 s timeout" .-> C["Chirp 3 HD<br/>Cloud Text-to-Speech"]
  B --> VO["Volunteer /volunteer (simulated)"]
  B --> D["108 desk /desk (simulated)"]
  B --> HO["Hospital /hospital (simulated)"]
  B --> DM["District office /dm"]
```

The same boxes are drawn as an SVG on the landing page (`public/index.html`, "How it is built").

## Components

| Component | File | What it does |
|---|---|---|
| HTTP server | `server/index.js` | Static pages, JSON API, SSE endpoint, `/api/tts`, `/api/ai/status`. Plain `node:http`. |
| Relay | `server/pipeline.js` | Runs the steps below, keeps incidents in memory, sends role-safe views. |
| Rules engine | `server/extract.js`, `server/lexicon.js` | Offline multilingual fact extraction (hi, or, bn, ta, te, en, Hinglish). |
| Gemini client | `server/googleai.js` | Vertex AI `generateContent` and Cloud TTS, with Node's own `fetch` and `crypto`. |
| Triage | `server/triage.js` | Hand-set weights give p(severe) and a category. |
| Hospitals | `server/hospitals.js` | Ranks by capability first, then road time. |
| Routing | `server/routing.js` | OSRM live, then cached OSRM, then a straight-line estimate. |
| Volunteers, 108 | `server/volunteers.js` | Simulated volunteers and ambulance bases. |
| Vault | `server/vault.js` | Seals helper identities, hash-chains the evidence. |
| Auth | `server/auth.js` | Mobile + OTP sign-in, sessions, role checks. |
| Translation | `server/translate.js` | Message translation: Bhashini if set, else Gemini, else none. Fact labels come from `data/phrasebook.json`. |
| Live bus | `server/bus.js`, `public/js/hub.js` | One SSE stream per page; screens acknowledge, so delivery is measured. |
| Screens | `public/*.html`, `public/js/*.js` | Witness, volunteer, desk, hospital, district office, presenter view `/demo`. |

## Data flow per step

Rough times seen on a laptop in this demo (rules 2.5 ms, Gemini 2.6 to 5.5 s in `npm run ai:live`). `npm run bench` measures the rest. They are not production numbers.

1. **Report.** The witness taps, types or speaks. Speech-to-text runs in the browser. `POST /api/trigger` carries the text and GPS.
2. **Rules extraction:** about 1 to 3 ms. `extractRules()` sets the facts. `inc.ai = { engine: 'rules', ms }`.
3. **Triage:** under 1 ms.
4. **Hospital, volunteers, 108:** run in parallel. Cached routes are near-instant; live OSRM has a 2.5 s timeout, then the cache is used.
5. **Seal and publish:** the witness and volunteer identities are sealed. Pre-alert, volunteer alerts and the desk view go out over SSE in the same tick. Screens get them in tens of ms.
6. **Gemini refinement**, async, after step 5: about 2.5 to 5.5 s.
   - Gemini 3 Flash reads the transcript and returns JSON that matches a schema. The fields are injured count, conscious, breathing, bleeding, trapped, head injury, helmet, vehicles, mechanism, landmark, language, an English translation, and a one-line summary for responders.
   - **Merge is conservative** (`mergeConservative()` in `extract.js`).
     - Gemini can add danger signs, raise the injured count, and fill unknowns.
     - Gemini can never lower consciousness, breathing, bleeding or the count.
     - "Minor" and "no injury" from Gemini alone are ignored.
     - If the new triage is lower than before, the old triage stays.
   - Each fact records its engine in `inc.extraction.factSource`. `inc.ai = { engine: 'gemini-3-flash-preview', ms, added: [...] }`.
   - If severity rises, the hospital is re-ranked and the pre-alert can move.
   - All views are re-sent. An `incident:update` event (id, ai, summary, translation) goes to the desk, the hospital and the volunteers.
   - An `ai_refined` entry is added to the evidence chain.
7. **Simulated responses:** volunteers accept, 108 travels, and the hospital accepts on a simulated clock. Every screen labels this.
8. **Admission:** the Rah-Veer claim is pre-filled from the evidence chain.

## Where Google AI is called

| Call | Where | Timeout | If it fails |
|---|---|---|---|
| Gemini 3 Flash: facts, translation, summary | `extract.js` `extractLLM()`, called from `pipeline.js` `enrich()` | 8 s (backup model `GEMINI_BACKUP_MODEL` is tried once inside that) | Rules facts stay. The desk says "Gemini unavailable: rules used". |
| Gemini: message translation | `translate.js` `geminiTranslate()` | 8 s | The original text is shown, labelled. |
| Chirp 3 HD voice | `index.js` `/api/tts` → `googleai.js` `chirpSpeak()` | 15 s | 502 or 503: the page uses the browser `speechSynthesis`. |
| OAuth token for Vertex | `googleai.js` `accessToken()` | 10 s | Gemini counts as failed, and the rules are used. |

**Gemini never writes first-aid instructions.** The first-aid cards are fixed text in `data/phrasebook.json`, picked by rules, and marked NOT CLINICALLY REVIEWED.

### `/api/tts`
- `POST {text, lang}`, or `GET ?text=&lang=`. Returns `audio/mpeg`.
- Text is capped at 400 characters (413 above that).
- Rate limit: 30 requests a minute per IP (429).
- Answers 503 when no voice is configured; the page then uses the browser voice.
- Chirp 3 HD locales: en, hi, ta, te, bn, mr, kn, ml (all `-IN`). **Odia has no Chirp 3 voice.** The phone reads the English version of the step in en-IN and says so on screen.
- Audio is cached in memory (200 clips), so repeated steps cost nothing.

### `/api/ai/status`
Returns `{ gemini, chirp, model, label, calls, ok, failed, lastMs }`, never keys or tokens. `/demo`, `/desk` and the landing page show it as a pill: "AI live · Gemini 3 Flash · Chirp 3", or a grey "AI offline · rules engine".

### Switches
- `AI_OFFLINE=1` turns Gemini and Chirp off. `npm test` sets it, so tests are deterministic and make no network calls.
- `npm run ai:live` is the opt-in live check.

## Auth

- **Witness:** never signs in. Reporting is anonymous. `/api/trigger` is open.
- **Responders: mobile number + OTP** (`server/auth.js`).
  - `POST /api/otp/request {phone}` makes a 6-digit code.
    - It lives 5 minutes and works once.
    - 5 wrong tries kill it.
    - At most 5 codes per number per 10 minutes.
    - It is stored as HMAC-SHA256 and checked with `timingSafeEqual`.
    - In demo mode the response includes `demoCode`, because there is no SMS gateway.
  - `POST /api/otp/verify {phone, code}` sets the `ghr_sid` cookie: HttpOnly, SameSite=Strict, 12 h, held in memory.
- **Role checks on the server:**

  | Role | May call |
  |---|---|
  | volunteer | `/api/volunteer` |
  | hospital | `/api/prealert` |
  | desk or volunteer | `/api/message` |
  | dm | `/api/unseal`, `/api/claim`, `/api/audit` |

  Anything else answers 403.

## Identity vault

- **Codes only.** Each helper (witness or volunteer) gets a code such as `GS-7F3K-29`. Police, desk and hospital views carry only the code.
- **Encryption.** The name and phone are encrypted with AES-256-GCM. The key comes from `VAULT_KEY`, or is random at each start.
- **Unsealing.** Only a `dm` session may unseal, and it must give a reason. Each unseal is written to the audit log and the hash chain.
- **Evidence chain.** Trigger, volunteer arrival, AI refinement, hospital admission and claim are hash-chained with SHA-256. `verifyChain()` shows any edit.

## Real and simulated

| Real | Simulated |
|---|---|
| NH-16 roads and hospital locations (OpenStreetMap) | Volunteers, their accept/decline and movement |
| OSRM road times (live or cached) | 108 dispatch and ambulance movement |
| Rules extraction, triage, hospital ranking | Hospital accept, which auto-accepts after 6 s |
| Gemini 3 Flash on Vertex AI (when configured) | Hospital capability tags (assumed, not verified) |
| Chirp 3 HD voice (when configured) | Demo phone numbers; no SMS is sent |
| Measured delivery latency, vault, hash chain | The Rah-Veer committee decision |

## Production target

- **Cloud Run** (region `asia-south1`), with the app as a container. Keep `min-instances=1` so the first report is not slowed by a cold start.
- **Vertex AI** Gemini, called by a dedicated **service account** with only `roles/aiplatform.user`. Set `GOOGLE_SERVICE_ACCOUNT_JSON` from Secret Manager, or use the Cloud Run identity.
- **Cloud Text-to-Speech** Chirp 3 HD. Use the service account rather than an API key, or restrict the key to the TTS API.
- **OTP:**
  - set `OTP_DEMO_SHOW_CODE=0`;
  - send codes through an Indian SMS provider registered on DLT (for example MSG91, Gupshup or Exotel);
  - move sessions and OTP state to Memorystore (Redis).
- **Vault key** in Cloud KMS, held by the district office.
- **Live bus:** SSE behind Cloud Run (HTTP/2), or Pub/Sub fan-out when there are several instances.
- **Routing:** a self-hosted OSRM with Indian traffic profiles, instead of the public demo server.
- **Still to do:** clinical review of the first-aid cards, and a real 108/ERSS integration.
