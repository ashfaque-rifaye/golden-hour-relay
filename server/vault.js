// Good Samaritan identity vault + tamper-evident evidence chain.
// - The helper's identity (name, phone, payout details) is encrypted with AES-256-GCM using a key that,
//   in a real deployment, is held only by the District Magistrate's office (HSM / KMS). Here it is generated
//   at start-up or read from VAULT_KEY.
// - Every other screen (112 desk, police copy, hospital) only ever sees a code such as "GS-7F3K-29".
// - Evidence (trigger time, GPS, volunteer arrival, hospital admission) is appended to a SHA-256 hash chain,
//   so the District Appraisal Committee can check nothing was edited after the fact.
// - Unsealing requires a stated reason and is itself written to the audit chain.
import crypto from 'node:crypto';
import { CONFIG } from './env.js';

const KEY = CONFIG.vaultKeyHex && /^[0-9a-f]{64}$/i.test(CONFIG.vaultKeyHex) ? Buffer.from(CONFIG.vaultKeyHex, 'hex') : crypto.randomBytes(32);
const sealed = new Map();      // code -> { iv, tag, ct, createdAt, incidentId, role }
const chains = new Map();      // incidentId -> [{ i, t, type, data, prev, hash }]
export const auditLog = [];    // unseal events

const ALPH = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
function newCode() {
  let s = 'GS-';
  const b = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) { s += ALPH[b[i] % ALPH.length]; if (i === 3) s += '-'; }
  return sealed.has(s) ? newCode() : s;
}

export function seal(identity, { incidentId, role }) {
  const code = newCode();
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  c.setAAD(Buffer.from(code));
  const ct = Buffer.concat([c.update(JSON.stringify(identity), 'utf8'), c.final()]);
  sealed.set(code, { iv, tag: c.getAuthTag(), ct, createdAt: Date.now(), incidentId, role });
  return code;
}

export function unseal(code, { by, reason }) {
  const s = sealed.get(code);
  if (!s) throw new Error('unknown code');
  if (!reason || reason.length < 8) throw new Error('a reason is required to unseal');
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, s.iv);
  d.setAAD(Buffer.from(code));
  d.setAuthTag(s.tag);
  const identity = JSON.parse(Buffer.concat([d.update(s.ct), d.final()]).toString('utf8'));
  const entry = { t: Date.now(), code, by, reason, incidentId: s.incidentId };
  auditLog.push(entry);
  appendEvidence(s.incidentId, 'identity_unsealed', { code, by, reason });
  return { identity, audit: entry };
}

/** For tests / demo transparency: what a non-DM screen could see if it inspected the vault. */
export function sealedPreview(code) {
  const s = sealed.get(code);
  return s ? { code, role: s.role, ciphertextB64: s.ct.toString('base64').slice(0, 32) + '...', bytes: s.ct.length } : null;
}

export function appendEvidence(incidentId, type, data) {
  const chain = chains.get(incidentId) || [];
  const prev = chain.length ? chain[chain.length - 1].hash : '0'.repeat(64);
  const entry = { i: chain.length, t: Date.now(), type, data, prev };
  entry.hash = crypto.createHash('sha256').update(JSON.stringify({ i: entry.i, t: entry.t, type, data, prev })).digest('hex');
  chain.push(entry);
  chains.set(incidentId, chain);
  return entry;
}

export function getChain(incidentId) { return chains.get(incidentId) || []; }

export function verifyChain(incidentId) {
  const chain = getChain(incidentId);
  let prev = '0'.repeat(64);
  for (const e of chain) {
    const h = crypto.createHash('sha256').update(JSON.stringify({ i: e.i, t: e.t, type: e.type, data: e.data, prev: e.prev })).digest('hex');
    if (e.prev !== prev || h !== e.hash) return { ok: false, brokenAt: e.i };
    prev = e.hash;
  }
  return { ok: true, length: chain.length, head: prev };
}

export function hashDevice(id) { return crypto.createHash('sha256').update('device:' + id).digest('hex').slice(0, 12); }
