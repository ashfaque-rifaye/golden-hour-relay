// Raahat ride mode: automatic crash / hard-fall alerts from the rider's own phone or watch.
// The rider is the patient, so these endpoints need no sign-in. Instead:
//   - creating an alert is rate-limited per IP (10 a minute);
//   - the create call returns a random token, and only that token can send live vitals or cancel.
// The alert goes through the normal pipeline (trigger()), so it shows on the desk, hospital and volunteer screens
// like any report. Ride-specific data (signals, live vitals, health notes, contacts, ambulance confirmation)
// travels on its own 'crash*' events to the hospital, desk and ride screens.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { trigger, incidents, respondPreAlert } from './pipeline.js';
import { publish } from './bus.js';


export const CRASH_PER_MIN = 10, VITALS_PER_MIN = 90;
// Demo clock for the ambulance countdown: 1 real second shows 4 seconds, so "about 9 minutes" plays out in ~2 min.
export const ETA_CLOCK = 4;
const AUTO_CONFIRM_MS = 45_000;   // if no hospital screen answers, the demo confirms on its own so the story finishes

const hitsCreate = new Map(), hitsVitals = new Map();
function limited(map, ip, max, now = Date.now()) {
  const arr = (map.get(ip) || []).filter(t => now - t < 60_000);
  arr.push(now); map.set(ip, arr);
  if (map.size > 5000) map.delete(map.keys().next().value);
  return arr.length > max;
}
export function _resetCrashLimits() { hitsCreate.clear(); hitsVitals.clear(); }

const timers = new Map();   // incidentId -> [handles]
function addTimer(id, h) { const a = timers.get(id) || []; a.push(h); timers.set(id, a); }
function clearTimers(id) { for (const h of timers.get(id) || []) { clearTimeout(h); clearInterval(h); } timers.delete(id); }

const num = (x, lo, hi) => { const n = Number(x); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const str = (x, max) => String(x ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const r1 = (x) => Math.round(x * 10) / 10;

/** The words the pipeline reads. Written from the signals; the rules engine picks up "not responding" and the vehicle. */
export function crashText(kind, s, noResponse) {
  const who = kind === 'fall' ? 'the person' : (s.vehicle === 'car' ? 'the driver' : 'the rider');
  const veh = kind === 'fall' ? '' : (s.vehicle === 'car' ? ' in a car' : ' on a motorbike');
  const what = kind === 'fall' ? 'Automatic fall alert from Raahat: the watch felt a hard fall' : `Automatic crash alert from Raahat: impact ${s.impactG ?? '?'} g${s.speedKmh != null ? ` at ${s.speedKmh} km/h` : ''}${veh}`;
  const resp = noResponse ? `, ${who} is not responding to the phone after ${s.waitedS || 15} s` : `, ${who} asked for help`;
  return `${what}${resp}${s.heartRate ? `, heart rate ${s.heartRate}` : ''}.`;
}

function cleanSignals(b) {
  const s = b.signals || {};
  return {
    impactG: num(s.impactG, 0, 60) != null ? r1(Number(s.impactG)) : null,
    speedKmh: num(s.speedKmh, 0, 300) != null ? Math.round(Number(s.speedKmh)) : null,
    heartRate: num(s.heartRate, 20, 250), battery: num(s.battery, 0, 100),
    accuracyM: num(s.accuracyM, 0, 50_000), waitedS: num(s.waitedS, 0, 600) ?? 15,
    vehicle: ['car', 'two_wheeler'].includes(s.vehicle) ? s.vehicle : 'two_wheeler',
    device: ['watch', 'phone'].includes(s.device) ? s.device : 'phone',
    lastKnown: s.lastKnown && num(s.lastKnown.lat, -90, 90) != null && num(s.lastKnown.lon, -180, 180) != null
      ? { lat: Number(s.lastKnown.lat), lon: Number(s.lastKnown.lon), ageS: num(s.lastKnown.ageS, 0, 86_400) } : null,
  };
}

/** What the hospital and the desk see. Contacts go to the hospital only (so the ED can call family). */
export function viewCrash(inc, { forHospital = true } = {}) {
  const c = inc.crash, h = inc.hospital?.chosen;
  return {
    id: inc.id, kind: c.kind, source: 'auto-crash', place: inc.place, scene: inc.scene, createdAt: inc.createdAt,
    signals: c.signals, health: c.health, noResponse: c.noResponse, status: c.status,
    contacts: forHospital ? c.contacts : c.contacts.map(x => ({ name: x.name })),
    vitals: c.vitals.slice(-20), latest: c.vitals[c.vitals.length - 1] || null,
    offline: c.offline, ambulance: c.ambulance, severity: inc.triage?.label, category: inc.triage?.category,
    hospital: h ? { id: h.id, short: h.short, name: h.name, etaMin: h.etaMin } : null,
    ambulanceEtaMin: inc.ambulance ? r1(inc.ambulance.toSceneS / 60) : null,
    photos: Array.isArray(inc.photos) ? inc.photos.slice(0, 3).map(x => (typeof x === 'string' ? x : x?.src)).filter(Boolean) : [],
    log: c.log,
  };
}
function riderView(inc) { const v = viewCrash(inc, { forHospital: false }); delete v.vitals; return v; }

function push(inc, type = 'crash') {
  publish(type, viewCrash(inc), { to: ['hospital'] });
  publish(type, viewCrash(inc, { forHospital: false }), { to: ['desk'] });
  publish(type, riderView(inc), { to: ['ride'] });
}
function log(inc, text) { inc.crash.log.push({ t: Date.now(), text }); if (inc.crash.log.length > 40) inc.crash.log.shift(); }

export async function createCrash(b) {
  const signals = cleanSignals(b);
  let lat = num(b.lat, -90, 90), lon = num(b.lon, -180, 180);
  if ((lat == null || lon == null) && signals.lastKnown) { lat = signals.lastKnown.lat; lon = signals.lastKnown.lon; }
  if (lat == null || lon == null) return { code: 400, body: { error: 'location (lat/lon or signals.lastKnown) required' } };
  const kind = b.kind === 'fall' ? 'fall' : 'crash';
  const noResponse = b.noResponse !== false;
  const text = crashText(kind, signals, noResponse);
  const inc = await trigger({ channel: 'auto-crash', text, lat, lon, place: str(b.place, 80) || (kind === 'fall' ? 'Fall alert, NH-16' : 'Crash alert, NH-16'), lang: 'en', uiLang: 'en', device: 'raahat:' + randomBytes(6).toString('hex'), allowLive: b.allowLive !== false, simulate: b.simulate !== false,
    located: { accuracyM: signals.accuracyM, at: Date.now(), source: signals.lastKnown && (b.lat == null) ? 'last known' : 'gps' } });
  // The rules engine reads "not responding"; if it ever misses, a no-response crash is still at least SERIOUS.
  if (noResponse && !['serious', 'critical'].includes(inc.triage.category)) {
    inc.triage = { ...inc.triage, category: 'serious', label: 'SERIOUS', bypass: true, needs: [...new Set([...(inc.triage.needs || []), 'trauma', 'ct'])] };
  }
  const token = randomBytes(18).toString('base64url');
  // Same crash reported by a second Raahat phone (pipeline merged it): that phone gets its own token on the same alert.
  const prev = inc.crash;
  if (prev && prev.status === 'sent' && prev.ambulance?.status !== 'arrived') {
    prev.tokens.push(token); log(inc, 'Another Raahat phone at the same place called for help'); push(inc);
    return { code: 200, body: { id: inc.id, token, severity: inc.triage.label, hospital: inc.hospital?.chosen ? { short: inc.hospital.chosen.short, name: inc.hospital.chosen.name, etaMin: inc.hospital.chosen.etaMin } : null, text, view: riderView(inc) } };
  }
  if (prev) clearTimers(inc.id);
  const contacts = (Array.isArray(b.contacts) ? b.contacts : []).slice(0, 3).map(x => ({ name: str(x.name, 40), phone: str(x.phone, 20) })).filter(x => x.name || x.phone);
  const queuedS = num(b.queuedS, 0, 86_400);
  inc.crash = {
    kind, tokens: [token], noResponse, signals, contacts, status: 'sent', ambulance: null, vitals: [], log: [], text,
    health: { bloodGroup: str(b.health?.bloodGroup, 8), allergies: str(b.health?.allergies, 120), notes: str(b.health?.notes, 160) },
    offline: queuedS ? { queuedS, via: Array.isArray(b.via) ? b.via.slice(0, 3).map(x => str(x, 24)) : [] } : null,
  };
  inc.source = 'auto-crash';
  if (signals.heartRate) inc.crash.vitals.push({ t: Date.now(), hr: signals.heartRate, battery: signals.battery, lat, lon, acc: signals.accuracyM });
  const h = inc.hospital?.chosen;
  log(inc, queuedS ? `Alert held for ${Math.round(queuedS)} s with no signal, then sent` : 'Alert sent');
  if (h) log(inc, `Sent to ${h.short} (${h.etaMin} min away)`);
  if (contacts.length) log(inc, `${contacts.map(x => x.name || 'contact').join(' and ')} got an SMS with the location`);
  push(inc);
  // Demo fallback: if nobody presses "Send ambulance", confirm after 45 s so the rider's screen still finishes.
  const hAuto = setTimeout(() => { if (incidents.get(inc.id) === inc && !inc.crash.ambulance && inc.crash.status === 'sent') confirmAmbulance(inc.id, 'send', 'auto (demo)'); }, AUTO_CONFIRM_MS);
  addTimer(inc.id, hAuto);
  return { code: 200, body: { id: inc.id, token, severity: inc.triage.label, hospital: h ? { short: h.short, name: h.name, etaMin: h.etaMin } : null, text, view: riderView(inc) } };
}

function okToken(inc, token) {
  const b = Buffer.from(String(token || ''));
  return (inc?.crash?.tokens || []).some(t => { const a = Buffer.from(t); return a.length === b.length && timingSafeEqual(a, b); });
}

export function addVitals(id, b) {
  const inc = incidents.get(id);
  if (!inc?.crash) return { code: 404, body: { error: 'no such alert' } };
  if (!okToken(inc, b.token)) return { code: 403, body: { error: 'wrong token' } };
  const v = { t: Date.now(), hr: num(b.hr, 20, 250), battery: num(b.battery, 0, 100), lat: num(b.lat, -90, 90), lon: num(b.lon, -180, 180), acc: num(b.acc, 0, 50_000), moving: Boolean(b.moving) };
  inc.crash.vitals.push(v); if (inc.crash.vitals.length > 240) inc.crash.vitals.shift();
  publish('crash:vitals', { id, v }, { to: ['hospital', 'desk'], record: false });
  return { code: 200, body: { ok: true, n: inc.crash.vitals.length } };
}

export function cancelCrash(id, b) {
  const inc = incidents.get(id);
  if (!inc?.crash) return { code: 404, body: { error: 'no such alert' } };
  if (!okToken(inc, b.token)) return { code: 403, body: { error: 'wrong token' } };
  if (inc.crash.status === 'cancelled') return { code: 200, body: { ok: true, already: true } };
  inc.crash.status = 'cancelled';
  if (inc.sources.length === 1) inc.status = 'closed';
  clearTimers(id);
  log(inc, 'The rider said they are okay');
  push(inc);
  return { code: 200, body: { ok: true } };
}

/** Hospital: "Send ambulance" (action send) or "We can't take this patient" (action decline). */
export async function confirmAmbulance(id, action, by = 'ED') {
  const inc = incidents.get(id);
  if (!inc?.crash) return { code: 404, body: { error: 'no such alert' } };
  if (inc.crash.status === 'cancelled') return { code: 409, body: { error: 'the rider cancelled this alert' } };
  if (action === 'decline') {
    const before = inc.hospital?.chosen?.short;
    await respondPreAlert(id, 'divert', by);
    log(inc, `${before} couldn't take the patient; we asked ${inc.hospital?.chosen?.short} instead`);
    push(inc);
    return { code: 200, body: { ok: true, hospital: inc.hospital?.chosen?.short } };
  }
  if (inc.crash.ambulance) return { code: 200, body: { ok: true, already: true, ambulance: inc.crash.ambulance } };
  await respondPreAlert(id, 'accept', by);
  // The hospital sends its own ambulance, so the ETA is the hospital's road time to the rider.
  const etaMin = Math.max(3, Math.round(inc.hospital?.chosen?.etaMin || (inc.ambulance ? inc.ambulance.toSceneS / 60 : 9)));
  inc.crash.ambulance = { status: 'on the way', etaMin, etaLeftMin: etaMin, confirmedAt: Date.now(), by, hospital: inc.hospital?.chosen?.short || null, clock: ETA_CLOCK };
  log(inc, `${inc.hospital?.chosen?.short || 'Hospital'} confirmed: ambulance on the way, about ${etaMin} minutes`);
  push(inc);
  publish('crash:ambulance', { id, ambulance: inc.crash.ambulance }, { to: ['ride', 'desk', 'hospital'] });
  // Live ETA: a small update every 5 s until it arrives.
  const tick = setInterval(() => {
    const a = inc.crash.ambulance;
    if (incidents.get(id) !== inc || !a || inc.crash.status === 'cancelled') { clearInterval(tick); return; }
    a.etaLeftMin = Math.max(0, Math.round((a.etaMin - (Date.now() - a.confirmedAt) / 1000 * ETA_CLOCK / 60) * 10) / 10);
    if (a.etaLeftMin <= 0) {
      a.status = 'arrived'; clearInterval(tick); log(inc, 'The ambulance has reached you');
      if (inc.sources.every(x => x.channel === 'auto-crash')) inc.status = 'closed';   // a new demo crash here starts a fresh alert
      push(inc);
    }
    publish('crash:eta', { id, ambulance: a }, { to: ['ride', 'desk', 'hospital'], record: false });
  }, 5000);
  addTimer(id, tick);
  return { code: 200, body: { ok: true, ambulance: inc.crash.ambulance } };
}

export function getRider(id, token) {
  const inc = incidents.get(id);
  if (!inc?.crash) return { code: 404, body: { error: 'no such alert' } };
  if (!okToken(inc, token)) return { code: 403, body: { error: 'wrong token' } };
  return { code: 200, body: riderView(inc) };
}

/** One entry point for index.js. Returns true if it answered. */
export async function crashRoute(req, res, p, b, send, refuse) {
  const ip = req.socket.remoteAddress || 'x';
  if (req.method === 'GET') {
    const m = p.match(/^\/api\/crash\/([A-Za-z0-9-]{1,20})$/);
    if (!m) return false;
    const r = getRider(m[1], req.headers['x-raahat-token']); send(res, r.code, r.body); return true;   // token in a header, never in the URL
  }
  if (p === '/api/crash') {
    if (limited(hitsCreate, ip, CRASH_PER_MIN)) { send(res, 429, { error: 'too many alerts from this device; try again in a minute, or call 112' }, { 'Retry-After': '60' }); return true; }
    const r = await createCrash(b); send(res, r.code, r.body); return true;
  }
  const m = p.match(/^\/api\/crash\/([A-Za-z0-9-]{1,20})\/(vitals|cancel|ambulance)$/);
  if (!m) return false;
  if (m[2] === 'vitals') {
    if (limited(hitsVitals, ip, VITALS_PER_MIN)) { send(res, 429, { error: 'slow down' }, { 'Retry-After': '10' }); return true; }
    const r = addVitals(m[1], b); send(res, r.code, r.body); return true;
  }
  if (m[2] === 'cancel') { const r = cancelCrash(m[1], b); send(res, r.code, r.body); return true; }
  if (m[2] === 'ambulance') {
    if (refuse(req, res, 'hospital')) return true;   // only a signed-in hospital confirms an ambulance
    const r = await confirmAmbulance(m[1], b.action === 'decline' ? 'decline' : 'send', 'ED charge nurse'); send(res, r.code, r.body); return true;
  }
  return false;
}

