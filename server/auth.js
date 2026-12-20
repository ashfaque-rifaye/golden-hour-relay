// Demo role sign-in: mobile number + one-time code (OTP). NOT production auth: in-memory sessions,
// fictional demo numbers from data/demo-accounts.json, and no SMS gateway.
// The witness never signs in: reporting a crash stays anonymous.
import crypto from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './env.js';

export const SIGNIN_ROLES = ['volunteer', 'desk', 'hospital', 'dm'];
const SESSION_MS = 12 * 60 * 60 * 1000;
const COOKIE = 'ghr_sid';

// OTP rules
export const OTP = {
  ttlMs: 5 * 60 * 1000,        // a code lives 5 minutes
  maxTries: 5,                 // 5 wrong tries and the code is dead
  resendS: 30,                 // UI waits 30 s before offering "Resend"
  maxRequests: 5,              // at most 5 codes per number ...
  windowMs: 10 * 60 * 1000,    // ... per 10 minutes
};
// DEMO ONLY: there is no SMS gateway, so the server returns the code to the page that asked for it.
// A real deployment sets OTP_DEMO_SHOW_CODE=0 and sends the code through an SMS provider instead.
export const OTP_DEMO_SHOW_CODE = process.env.OTP_DEMO_SHOW_CODE !== '0';

const SECRET = crypto.randomBytes(32);   // per process; codes are stored only as HMACs
const hmac = (phone, code) => crypto.createHmac('sha256', SECRET).update(`${phone}:${code}`).digest();

function loadAccounts() {
  const f = path.join(ROOT, 'data', 'demo-accounts.json');
  if (!existsSync(f)) return new Map();
  return new Map(JSON.parse(readFileSync(f, 'utf8')).accounts.map(a => [a.phone, a]));
}
const accounts = loadAccounts();
const sessions = new Map();   // token -> { username, name, roles, exp }
const codes = new Map();      // phone -> { mac, exp, tries }
const requests = new Map();   // phone -> [timestamps]

export function usernames() { return [...accounts.values()].map(a => a.username); }
export function demoNumbers() { return [...accounts.values()].map(a => ({ phone: a.phone, username: a.username, roles: a.roles })); }

/** '+91 99999-00002', '919999900002', '9999900002' -> '+919999900002'; anything else -> null. */
export function normalisePhone(raw) {
  const d = String(raw || '').replace(/[\s\-().]/g, '');
  let m = d.match(/^\+?91(\d{10})$/) || d.match(/^(\d{10})$/);
  return m && /^[6-9]/.test(m[1]) ? `+91${m[1]}` : null;
}

/** Ask for a code. Returns { code: http status, body }. */
export function requestOtp(rawPhone, now = Date.now()) {
  const phone = normalisePhone(rawPhone);
  if (!phone) return { code: 400, body: { error: 'Enter a 10-digit Indian mobile number' } };
  if (!accounts.has(phone)) return { code: 404, body: { error: 'No demo responder with this number' } };
  const recent = (requests.get(phone) || []).filter(t => now - t < OTP.windowMs);
  if (recent.length >= OTP.maxRequests) { requests.set(phone, recent); return { code: 429, body: { error: 'Too many codes asked for. Try again in a few minutes.' } }; }
  recent.push(now); requests.set(phone, recent);
  const otp = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  codes.set(phone, { mac: hmac(phone, otp), exp: now + OTP.ttlMs, tries: 0 });   // replaces any older code
  const body = { ok: true, phone, expiresIn: OTP.ttlMs / 1000, resendIn: OTP.resendS, demo: OTP_DEMO_SHOW_CODE };
  if (OTP_DEMO_SHOW_CODE) body.demoCode = otp;   // DEMO ONLY, see OTP_DEMO_SHOW_CODE above
  return { code: 200, body };
}

/** Check a code. On success returns { code: 200, token, session }. */
export function verifyOtp(rawPhone, rawCode, now = Date.now()) {
  const phone = normalisePhone(rawPhone);
  const c = phone && codes.get(phone);
  if (!c || c.exp < now || c.tries >= OTP.maxTries) { if (phone) codes.delete(phone); return { code: 410, body: { error: 'Code expired. Ask for a new one.' } }; }
  const got = hmac(phone, String(rawCode || '').trim());
  if (!crypto.timingSafeEqual(got, c.mac)) {
    c.tries++;
    const left = OTP.maxTries - c.tries;
    if (left <= 0) { codes.delete(phone); return { code: 410, body: { error: 'Code expired. Ask for a new one.' } }; }
    return { code: 401, body: { error: 'Wrong code', triesLeft: left } };
  }
  codes.delete(phone);   // single use
  const a = accounts.get(phone);
  const token = crypto.randomBytes(24).toString('base64url');
  const s = { username: a.username, name: a.name, roles: a.roles, exp: now + SESSION_MS };
  sessions.set(token, s);
  return { code: 200, token, session: s };
}

/** Test hook: forget OTP state and rate limits. */
export function _resetOtp() { codes.clear(); requests.clear(); }

export function cookieFor(token) { return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}`; }
export const clearCookie = `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;

export function tokenFrom(req) {
  const c = req.headers.cookie || '';
  const m = c.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? m[1] : null;
}

export function sessionFrom(req) {
  const t = tokenFrom(req);
  const s = t && sessions.get(t);
  if (!s) return null;
  if (s.exp < Date.now()) { sessions.delete(t); return null; }
  return s;
}

export function logout(req) { const t = tokenFrom(req); if (t) sessions.delete(t); }

/** null if allowed; otherwise { code, error } (403 for both "not signed in" and "wrong role"). */
export function need(req, role) {
  const s = sessionFrom(req);
  if (!s) return { code: 403, error: `sign in with a ${role} demo number first` };
  if (!s.roles.includes(role)) return { code: 403, error: `this account (${s.username}) does not have the ${role} role` };
  return null;
}
