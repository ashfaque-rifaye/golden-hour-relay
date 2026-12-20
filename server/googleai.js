// Google Cloud AI for the server: Gemini on Vertex AI, and Chirp 3 HD text-to-speech.
// No packages: Node's built-in fetch and crypto. Credentials come only from the environment (.env, never committed):
//   GOOGLE_CLOUD_PROJECT            Vertex project id
//   GOOGLE_CLOUD_API_KEY            key for Cloud Text-to-Speech (Chirp 3 HD)
//   GOOGLE_SERVICE_ACCOUNT_JSON     (host) a service-account key as JSON, or
//   GOOGLE_APPLICATION_CREDENTIALS  (host) a path to one, or
//   the gcloud application-default login on a developer machine (`gcloud auth application-default login`).
// Every call has a timeout. Callers keep a rules-based fallback, so the app still works with no network.
import crypto from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
export const GEMINI_BACKUP = process.env.GEMINI_BACKUP_MODEL || 'gemini-3.8-flash';
const PROJECT = () => process.env.GOOGLE_CLOUD_PROJECT || '';
const TTS_KEY = () => process.env.GOOGLE_CLOUD_API_KEY || '';
const OFF = () => process.env.AI_OFFLINE === '1';

function credentials() {
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const candidates = [
    process.env.GOOGLE_APPLICATION_CREDENTIALS,
    process.env.APPDATA && path.join(process.env.APPDATA, 'gcloud', 'application_default_credentials.json'),
    path.join(os.homedir(), '.config', 'gcloud', 'application_default_credentials.json'),
  ].filter(Boolean);
  for (const f of candidates) if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  return null;
}

let tok = null;   // { value, exp }
async function accessToken() {
  if (tok && tok.exp - 60_000 > Date.now()) return tok.value;
  const c = credentials();
  if (!c && onGoogleCloud()) {
    // Cloud Run / GCE: the service account's token comes from the metadata server (no key files).
    const r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(5_000) });
    const j = await r.json();
    tok = { value: j.access_token, exp: Date.now() + (j.expires_in || 3000) * 1000 };
    return tok.value;
  }
  if (!c) throw new Error('no Google credentials');
  let body;
  if (c.type === 'service_account') {
    const now = Math.floor(Date.now() / 1000);
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const unsigned = `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc({ iss: c.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
    const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(c.private_key).toString('base64url');
    body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` });
  } else if (c.type === 'authorized_user') {
    body = new URLSearchParams({ grant_type: 'refresh_token', client_id: c.client_id, client_secret: c.client_secret, refresh_token: c.refresh_token });
  } else throw new Error(`unsupported credential type ${c.type}`);
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body, signal: AbortSignal.timeout(10_000) });
  const j = await r.json();
  if (!j.access_token) throw new Error(`token: ${j.error || r.status}`);
  tok = { value: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return tok.value;
}

const onGoogleCloud = () => Boolean(process.env.K_SERVICE);   // set by Cloud Run
const hasAuth = () => onGoogleCloud() || credentials() !== null;
export const geminiReady = () => !OFF() && Boolean(PROJECT()) && hasAuth();
export const voiceReady = () => !OFF() && (Boolean(TTS_KEY()) || (Boolean(PROJECT()) && hasAuth()));

/** Headers for Google Maps Platform / Cloud REST calls: the API key if set, else OAuth (Cloud Run service account). */
export async function googleHeaders() {
  if (TTS_KEY()) return { 'X-Goog-Api-Key': TTS_KEY() };
  return { Authorization: `Bearer ${await accessToken()}`, 'x-goog-user-project': PROJECT() };
}
export const googleReady = () => !OFF() && (Boolean(TTS_KEY()) || (Boolean(PROJECT()) && hasAuth()));

const stats = { calls: 0, ok: 0, failed: 0, lastMs: null, lastModel: null, lastError: null };
export const aiStats = () => ({ ...stats, gemini: geminiReady(), chirp: voiceReady(), model: GEMINI_MODEL, project: PROJECT() ? 'set' : 'missing' });

/**
 * Ask Gemini. Returns { text, json, model, ms }. With `schema`, Gemini must answer JSON that matches it.
 * Throws on failure: callers fall back to their rules engine.
 */
export async function gemini({ system, user, schema, maxTokens = 1024, timeoutMs = 12_000, temperature = 0.2 }) {
  if (!geminiReady()) throw new Error('Gemini not configured');
  const started = Date.now();
  stats.calls++;
  const token = await accessToken();
  const ask = async (model) => {
    const r = await fetch(`https://aiplatform.googleapis.com/v1/projects/${PROJECT()}/locations/global/publishers/google/models/${model}:generateContent`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'x-goog-user-project': PROJECT(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { maxOutputTokens: maxTokens, temperature, thinkingConfig: { thinkingLevel: 'LOW' }, ...(schema ? { responseMimeType: 'application/json', responseJsonSchema: schema } : {}) },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message || `HTTP ${r.status}`);
    const text = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought && p.text).map(p => p.text).join('');
    if (!text) throw new Error('empty answer');
    return { text, model };
  };
  try {
    const r = await ask(GEMINI_MODEL).catch(() => ask(GEMINI_BACKUP));
    const ms = Date.now() - started;
    Object.assign(stats, { ok: stats.ok + 1, lastMs: ms, lastModel: r.model, lastError: null });
    return { text: r.text, json: schema ? JSON.parse(r.text) : null, model: r.model, ms };
  } catch (e) {
    Object.assign(stats, { failed: stats.failed + 1, lastError: String(e.message || e) });
    throw e;
  }
}

// Chirp 3 HD voices. https://cloud.google.com/text-to-speech/docs/chirp3-hd
const LOCALES = { en: 'en-IN', hi: 'hi-IN', ta: 'ta-IN', te: 'te-IN', mr: 'mr-IN', bn: 'bn-IN', gu: 'gu-IN', kn: 'kn-IN', ml: 'ml-IN', or: 'en-IN' };
export const VOICES = ['Kore', 'Aoede', 'Leda', 'Charon', 'Puck', 'Orus'];
const audioCache = new Map();

/** Text to speech with a Chirp 3 HD voice. Returns an MP3 Buffer. */
export async function chirpSpeak(text, lang = 'en', voice = 'Kore') {
  if (!voiceReady()) throw new Error('Chirp 3 not configured');
  const locale = LOCALES[lang] || 'en-IN';
  const name = `${locale}-Chirp3-HD-${VOICES.includes(voice) ? voice : 'Kore'}`;
  const id = crypto.createHash('sha1').update(`${name}|${text}`).digest('hex');
  if (audioCache.has(id)) return audioCache.get(id);
  const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(await googleHeaders()) },
    body: JSON.stringify({ input: { text: String(text).slice(0, 1500) }, voice: { languageCode: locale, name }, audioConfig: { audioEncoding: 'MP3', speakingRate: 1.0 } }),
    signal: AbortSignal.timeout(15_000),
  });
  const j = await r.json();
  if (!j.audioContent) throw new Error(`Chirp 3: ${j.error?.message || r.status}`);
  const buf = Buffer.from(j.audioContent, 'base64');
  if (audioCache.size > 200) audioCache.delete(audioCache.keys().next().value);
  audioCache.set(id, buf);
  return buf;
}

/** Load KEY=VALUE lines from a .env file into process.env (existing values win). */
export function loadEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
