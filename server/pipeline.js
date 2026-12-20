// The automatic relay: ONE trigger -> extraction -> triage -> right hospital pre-alert + volunteer alerts
// + 108 dispatch + sealed helper identity + evidence chain -> pre-filled Rah-Veer claim.
// Everything after the trigger is automatic. Simulated parts (volunteers' responses, 108 movement, hospital
// acceptance) run on a simulated clock (CONFIG.simSpeed) and are labelled SIMULATED on every screen.
import { performance } from 'node:perf_hooks';
import { CONFIG } from './env.js';
import { publish } from './bus.js';
import { extract, extractRules, llmAvailable, AI_ENGINE } from './extract.js';
import { triage, CAP_LABEL } from './triage.js';
import { rankHospitals, byId } from './hospitals.js';
import { findVolunteers, nearestAmbulance, whatToBring } from './volunteers.js';
import { route, haversineM } from './routing.js';
import { seal, appendEvidence, verifyChain, getChain, hashDevice } from './vault.js';
import { factLabels, firstAidCards, translate, PB } from './translate.js';

// Presentation only: the same facts / first-aid cards rendered in every phrasebook language, so a phone can
// switch language on the spot (English is the default on every screen).
const LANGS = Object.keys(PB.langs);
const byLang = (fn) => Object.fromEntries(LANGS.map(l => [l, fn(l)]));

export const incidents = new Map();
let counter = 0;
const timers = new Set();
const later = (simSeconds, fn) => { const h = setTimeout(() => { timers.delete(h); fn(); }, (simSeconds * 1000) / CONFIG.simSpeed); timers.add(h); return h; };
const realLater = (ms, fn) => { const h = setTimeout(() => { timers.delete(h); fn(); }, ms); timers.add(h); return h; };
const r1 = (x) => Math.round(x * 10) / 10;
const pending = new Map(); // key -> timeout handle (kept OUT of serialised objects)
const setPending = (key, h) => { clearPending(key); pending.set(key, h); };
const clearPending = (key) => { const h = pending.get(key); if (h) { clearTimeout(h); timers.delete(h); pending.delete(key); } };

// ------------------------------------------------------------------ witness photos
// Up to 3 photos per report, sent by the phone as data URLs (already resized and re-encoded there, which strips EXIF).
export const PHOTO_MAX = 3, PHOTO_MAX_BYTES = 400 * 1024;
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
/** Returns { photos } or { code, error }. Bytes are counted from the base64 payload. */
export function checkPhotos(list) {
  if (list == null) return { photos: [] };
  if (!Array.isArray(list)) return { code: 400, error: 'photos must be a list' };
  if (list.length > PHOTO_MAX) return { code: 400, error: `at most ${PHOTO_MAX} photos` };
  const out = [];
  for (const p of list) {
    const m = typeof p === 'string' ? PHOTO_RE.exec(p) : null;
    if (!m) return { code: 400, error: 'photos must be JPEG, PNG or WebP images' };
    const bytes = Math.floor(m[2].length * 3 / 4) - (m[2].endsWith('==') ? 2 : m[2].endsWith('=') ? 1 : 0);
    if (bytes > PHOTO_MAX_BYTES) return { code: 413, error: `each photo must be under ${PHOTO_MAX_BYTES / 1024} KB` };
    out.push({ src: p, type: 'image/' + m[1], bytes, t: Date.now() });
  }
  return { photos: out };
}
const photosOut = (inc) => (inc.photos || []).map(p => ({ src: p.src, bytes: p.bytes, t: p.t }));

export function resetAll() { for (const h of timers) clearTimeout(h); timers.clear(); pending.clear(); incidents.clear(); }

// ------------------------------------------------------------------ views (role-safe payloads)
const firstName = (n) => n.split(' ')[0].replace(/^Dr\.$/, n.split(' ').slice(0, 2).join(' '));
function volPublic(v) { return { id: v.id, first: firstName(v.name), role: v.role, lang: v.lang, lat: v.lat, lon: v.lon, etaMin: r1(v.etaS / 60), mode: v.mode, crowM: v.crowM, roadM: v.roadM, status: v.status, acceptedAt: v.acceptedAt || null, code: v.code, kit: v.kit, skills: v.skills }; }

function summaryEn(inc) {
  const f = inc.facts, t = inc.triage;
  const parts = factLabels(f, 'en');
  return `${t.label} (p=${t.p}). ${parts.join(', ')}. ${f.vehicles?.length ? 'Vehicles: ' + f.vehicles.join(', ').replaceAll('_', '-') + '. ' : ''}${f.mechanism && f.mechanism !== 'unknown' ? 'Mechanism: ' + f.mechanism.replace('_', ' ') + '. ' : ''}`;
}

export function viewDesk(inc) {
  return {
    id: inc.id, createdAt: inc.createdAt, scene: inc.scene, place: inc.place, scenarioId: inc.scenarioId,
    sources: inc.sources.map(s => ({ channel: s.channel, lang: s.lang, text: s.text, translation: s.translation, device: s.deviceHash, t: s.t, helperCode: s.helperCode })),
    extraction: inc.extraction && { engine: inc.extraction.engine, ms: inc.extraction.ms, lang: inc.extraction.lang, coverage: inc.extraction.coverage, evidence: inc.extraction.evidence, fallback_reason: inc.extraction.fallback_reason, unsupported_script: inc.extraction.unsupported_script, translation_en: inc.extraction.translation_en, summary_en: inc.extraction.summary_en || null, factSource: inc.extraction.factSource || null },
    ai: inc.ai,
    facts: inc.facts, factsEn: factLabels(inc.facts, 'en'), triage: inc.triage, needsLabels: inc.triage.needs.map(c => CAP_LABEL[c]),
    hospital: inc.hospital, routeToHospital: inc.routeToHospital, routeToNearest: inc.routeToNearest,
    volunteers: inc.volunteers.map(volPublic), volunteerSource: inc.volunteerSource,
    ambulance: inc.ambulance, preAlert: inc.preAlert, timeline: inc.timeline, metrics: inc.metrics, status: inc.status,
    corroboration: inc.sources.length, helperCodes: inc.helpers.map(h => ({ code: h.code, role: h.role })),
    police: viewPolice(inc), summaryEn: summaryEn(inc), photos: photosOut(inc), located: inc.located || null,
  };
}

/** What the police copy contains: corroborated incident, NO reporter identity, only Good Samaritan codes. */
export function viewPolice(inc) {
  return {
    incident: inc.id, location: inc.place, scene: inc.scene, time: new Date(inc.createdAt).toISOString(), severity: inc.triage.label,
    independent_sources: new Set(inc.sources.map(s => s.deviceHash)).size, hospital: inc.hospital.chosen?.short || null,
    good_samaritans: inc.helpers.map(h => `verified Good Samaritan ${h.code}`),
    note: 'Under MV Act s.134A and the Good Samaritan rules, helpers cannot be compelled to disclose identity or be detained as witnesses.',
  };
}

export function viewHospital(inc) {
  const h = inc.hospital.chosen;
  const lang = h ? byId[h.id].lang : 'en';
  return {
    id: inc.id, hospitalId: h?.id, hospitalName: h?.name, short: h?.short, place: inc.place, scene: inc.scene,
    severity: inc.triage.label, category: inc.triage.category, p: inc.triage.p, needs: inc.triage.needs.map(c => CAP_LABEL[c]),
    facts: factLabels(inc.facts, 'en'), factsLocal: lang !== 'en' ? factLabels(inc.facts, lang) : null, localLang: lang,
    summaryEn: summaryEn(inc), injured: inc.facts.injured_count, mci: inc.triage.mci, mciPlan: inc.hospital.mciPlan,
    etaMin: inc.ambulance ? r1((inc.ambulance.toSceneS + inc.ambulance.sceneS + inc.ambulance.toHospitalS) / 60) : null,
    transportEtaMin: h?.etaMin, ambulanceStatus: inc.ambulance?.status, preAlert: inc.preAlert,
    corroboration: new Set(inc.sources.map(s => s.deviceHash)).size, reason: inc.hospital.reason, comparison: inc.hospital.comparison,
    createdAt: inc.createdAt, transcriptEn: inc.extraction?.translation_en || null, firstSourceLang: inc.sources[0].lang,
    aiSummary: inc.extraction?.summary_en || null, ai: inc.ai, photos: photosOut(inc),
  };
}

function viewWitness(inc) {
  const lang = inc.sources[0].uiLang || 'hi';
  const w = inc.helpers.find(h => h.role === 'witness');
  return {
    id: inc.id, lang, code: w?.code, facts: factLabels(inc.facts, lang), cards: firstAidCards(inc.facts, lang),
    factsBy: byLang(l => factLabels(inc.facts, l)), cardsBy: byLang(l => firstAidCards(inc.facts, l)),
    witnessText: inc.sources[0].text, witnessLang: inc.sources[0].lang, severity: inc.triage.label, category: inc.triage.category,
    volunteers: inc.volunteers.map(v => ({ first: firstName(v.name), role: v.role, etaMin: r1(v.etaS / 60), status: v.status, lat: v.lat, lon: v.lon })),
    ambulance: inc.ambulance && { etaMin: r1(inc.ambulance.toSceneS / 60), status: inc.ambulance.status },
    hospital: inc.hospital.chosen && { short: inc.hospital.chosen.short, accepted: inc.preAlert?.status }, status: inc.status, scene: inc.scene,
    claimReady: Boolean(inc.claim), ai: inc.ai, photoCount: (inc.photos || []).length, place: inc.place, located: inc.located || null,
  };
}

function viewVolunteer(inc, v) {
  return {
    id: inc.id, vid: v.id, me: volPublic(v), lang: v.lang, scene: inc.scene, place: inc.place,
    facts: factLabels(inc.facts, v.lang), factsEn: factLabels(inc.facts, 'en'), cards: firstAidCards(inc.facts, v.lang), cardsEn: firstAidCards(inc.facts, 'en'),
    factsBy: byLang(l => factLabels(inc.facts, l)), cardsBy: byLang(l => firstAidCards(inc.facts, l)),
    bring: whatToBring(inc.facts), route: v.route, severity: inc.triage.label, category: inc.triage.category,
    hospital: inc.hospital.chosen && { short: inc.hospital.chosen.short, etaMin: inc.hospital.chosen.etaMin },
    ambulanceEtaMin: inc.ambulance ? r1(inc.ambulance.toSceneS / 60) : null, witnessText: inc.sources[0].text, witnessLang: inc.sources[0].lang,
    ai: inc.ai, aiSummary: inc.extraction?.summary_en || null,
    photos: photosOut(inc),
    others: inc.volunteers.filter(o => o.id !== v.id).map(o => ({ first: firstName(o.name), etaMin: r1(o.etaS / 60), status: o.status })),
  };
}

export function viewDM(inc) {
  return {
    id: inc.id, place: inc.place, createdAt: inc.createdAt, severity: inc.triage.label,
    helpers: inc.helpers.map(h => ({ code: h.code, role: h.role, action: h.action, unsealed: Boolean(h.unsealed) })),
    chain: getChain(inc.id).map(e => ({ i: e.i, t: e.t, type: e.type, data: e.data, hash: e.hash.slice(0, 16), prev: e.prev.slice(0, 16) })),
    chainCheck: verifyChain(inc.id), claim: inc.claim, hospital: inc.hospital.chosen?.short, status: inc.status,
  };
}

function broadcast(inc, kinds = ['desk', 'hospital', 'witness', 'volunteer', 'dm']) {
  if (kinds.includes('desk')) publish('incident', viewDesk(inc), { to: ['desk'] });
  if (kinds.includes('hospital') && inc.hospital.chosen) publish('prealert', viewHospital(inc), { to: ['hospital'] });
  if (kinds.includes('witness')) publish('witness', viewWitness(inc), { to: ['witness'] });
  if (kinds.includes('volunteer')) for (const v of inc.volunteers) publish('volunteer', viewVolunteer(inc, v), { to: ['volunteer'] });
  if (kinds.includes('dm')) publish('dmcase', viewDM(inc), { to: ['dm'] });
}

function mark(inc, label, extra = {}) {
  const ms = +(performance.now() - inc.t0).toFixed(1);
  inc.timeline.push({ t: Date.now(), ms, label, ...extra });
  return ms;
}

// ------------------------------------------------------------------ main entry
export async function trigger({ channel = 'tap', text = '', lat, lon, place = null, lang = null, uiLang = null, scenarioId = null, witness = null, device = null, allowLive = true, simulate = true, photos = [], located = null }) {
  const tStart = performance.now();
  const scene = [Number(lat), Number(lon)];
  const deviceHash = hashDevice(device || `${channel}:${Math.random()}`);

  // De-duplicate / corroborate: same crash reported again within 400 m and 20 min
  for (const inc of incidents.values()) {
    if (inc.status !== 'closed' && haversineM(inc.scene, scene) < 400 && Date.now() - inc.createdAt < 20 * 60000) {
      return corroborate(inc, { channel, text, lang, uiLang, deviceHash, witness, allowLive, photos });
    }
  }

  const id = `GHR-${String(++counter).padStart(4, '0')}`;
  const inc = {
    id, t0: tStart, createdAt: Date.now(), scene, place: place || 'NH-16 corridor', scenarioId, sources: [], helpers: [], volunteers: [],
    timeline: [], metrics: {}, status: 'open', preAlert: null, ambulance: null, claim: null,
    photos: (photos || []).slice(0, PHOTO_MAX), located: located && typeof located === 'object' ? { accuracyM: Number(located.accuracyM) || null, at: Number(located.at) || Date.now(), source: String(located.source || 'gps').slice(0, 20) } : null,
  };
  incidents.set(id, inc);
  mark(inc, `Trigger received (${channel})`);

  // 1. extraction (offline rules: instant; LLM refines afterwards if configured)
  const ex = extractRules(text);
  inc.extraction = { ...ex, fallback_reason: llmAvailable() ? 'rules first; Gemini refining' : 'AI offline: rules engine' };
  inc.ai = { engine: 'rules', ms: ex.ms, pending: llmAvailable() && Boolean(text), model: llmAvailable() ? AI_ENGINE : null };
  inc.facts = ex.facts;
  inc.sources.push({ channel, text, lang: lang || ex.lang, uiLang: uiLang || (ex.lang || 'hi').split('-')[0], deviceHash, t: Date.now(), translation: null });
  inc.metrics.extractMs = mark(inc, `Facts extracted (${ex.engine}, ${ex.ms} ms)`);

  // 2. triage
  inc.triage = triage(inc.facts);
  inc.metrics.triageMs = mark(inc, `Triage: ${inc.triage.label} p=${inc.triage.p}`);

  // 3. seal witness identity (if given) -> Good Samaritan code
  if (witness && (witness.name || witness.phone)) {
    const code = seal({ ...witness, channel }, { incidentId: id, role: 'witness' });
    inc.helpers.push({ code, role: 'witness', action: 'reported the crash' });
    inc.sources[0].helperCode = code;
  }
  appendEvidence(id, 'trigger', { channel, scene, device: deviceHash, lang: inc.sources[0].lang, helper: inc.helpers[0]?.code || null });

  // 4. hospital, volunteers, ambulance in parallel (real routing: OSRM live -> cache -> estimate)
  const [hosp, vols, amb] = await Promise.all([
    rankHospitals(scene, inc.triage, { allowLive }),
    inc.triage.category === 'none' ? Promise.resolve({ alerted: [], source: 'skipped (no injury)' }) : findVolunteers(scene, { allowLive }),
    inc.triage.category === 'none' ? Promise.resolve(null) : nearestAmbulance(scene, { allowLive }),
  ]);
  inc.hospital = hosp;
  inc.metrics.rankMs = mark(inc, hosp.chosen ? `Right hospital: ${hosp.chosen.short} (${hosp.chosen.etaMin} min, routing ${hosp.source})` : 'No hospital needed');

  // volunteers: seal each identity too (they are Good Samaritans as well)
  inc.volunteers = vols.alerted.map(v => ({ ...v, status: 'alerted', code: null }));
  inc.volunteerSource = vols.source;
  for (const v of inc.volunteers) v.code = seal({ name: v.name, phone: v.phone, volunteerId: v.id }, { incidentId: id, role: 'volunteer' });

  if (amb) {
    inc.ambulance = { base: amb.best.name, baseId: amb.best.id, from: [amb.best.lat, amb.best.lon], toSceneS: amb.best.etaS, sceneS: 8 * 60, toHospitalS: hosp.chosen ? hosp.chosen.etaS : 0, status: 'dispatching', source: amb.source };
  }

  // 5. publish: pre-alert + volunteer alerts go out in the same tick
  if (hosp.chosen) inc.preAlert = { status: inc.triage.uncertain ? 'provisional' : 'sent', to: hosp.chosen.id, sentAt: Date.now() };
  if (inc.volunteers.length) inc.metrics.volunteersAlertedMs = mark(inc, `${inc.volunteers.length} verified volunteers alerted within ${CONFIG.alertRadiusM / 1000} km`);
  else if (inc.triage.category !== 'none') mark(inc, 'No volunteer within radius: 108 only');
  if (hosp.chosen) inc.metrics.preAlertMs = mark(inc, `Pre-alert sent to ${hosp.chosen.short}${inc.preAlert.status === 'provisional' ? ' (provisional: low information)' : ''}`);
  inc.metrics.totalMs = +(performance.now() - tStart).toFixed(1);
  broadcast(inc);
  publish('flash', { id, kind: 'new', place: inc.place, severity: inc.triage.label });

  // 6. async enrichment: route geometry for maps, LLM refinement, translation
  enrich(inc, { allowLive, text });
  if (simulate) simulate_(inc);
  return inc;
}

async function enrich(inc, { allowLive, text }) {
  try {
    const jobs = [];
    if (inc.hospital.chosen) jobs.push(route(inc.scene, [inc.hospital.chosen.lat, inc.hospital.chosen.lon], { allowLive }).then(r => { inc.routeToHospital = r; }));
    const n = inc.hospital.nearest;
    if (n && inc.hospital.chosen && n.id !== inc.hospital.chosen.id) jobs.push(route(inc.scene, [n.lat, n.lon], { allowLive }).then(r => { inc.routeToNearest = r; }));
    for (const v of inc.volunteers) jobs.push(route([v.lat, v.lon], inc.scene, { allowLive }).then(r => { v.route = r; }));
    if (inc.ambulance) jobs.push(route(inc.ambulance.from, inc.scene, { allowLive }).then(r => { inc.ambulance.route = r.geometry; }));
    await Promise.all(jobs);
    mark(inc, 'Route geometry ready');
    broadcast(inc);
  } catch (e) { console.warn('[enrich] routes', e.message); }

  if (llmAvailable() && text) {
    const ex = await extract(text);
    if (!ex.fallback_reason) {
      const SEV = { none: 0, minor: 1, moderate: 2, serious: 3, critical: 4 };
      const before = inc.triage, beforeHosp = inc.hospital.chosen?.id;
      inc.extraction = { ...ex, lang: inc.extraction.lang };
      inc.facts = ex.facts;
      const next = triage(inc.facts);
      // conservative: Gemini may raise severity, never lower it on its own word
      inc.triage = (SEV[next.category] ?? 0) >= (SEV[before.category] ?? 0) ? next : before;
      inc.sources[0].translation = ex.translation_en; inc.sources[0].translationEngine = ex.engine;
      const added = Object.entries(ex.factSource || {}).filter(([, v]) => v !== 'rules').map(([k]) => k);
      inc.ai = { engine: ex.engine, ms: ex.ms, rulesMs: ex.rules_ms, pending: false, model: ex.engine, factSource: ex.factSource, added };
      inc.metrics.aiMs = mark(inc, `Gemini refined facts (${ex.engine}, ${ex.ms} ms${added.length ? '; added ' + added.join(', ') : '; agreed with rules'})`);
      appendEvidence(inc.id, 'ai_refined', { engine: ex.engine, ms: ex.ms, added });
      if (inc.triage.category !== before.category) {
        inc.hospital = await rankHospitals(inc.scene, inc.triage, { allowLive });
        if (inc.hospital.chosen && inc.hospital.chosen.id !== beforeHosp) {
          inc.preAlert = { status: 'sent', to: inc.hospital.chosen.id, sentAt: Date.now(), reroutedFrom: beforeHosp };
          mark(inc, `Re-triaged ${before.category} -> ${inc.triage.category}; pre-alert moved to ${inc.hospital.chosen.short}`);
          inc.routeToHospital = await route(inc.scene, [inc.hospital.chosen.lat, inc.hospital.chosen.lon], { allowLive });
        }
      }
      broadcast(inc);
      publish('incident:update', { id: inc.id, ai: inc.ai, summary: ex.summary_en, translation: ex.translation_en, severity: inc.triage.label }, { to: ['desk', 'hospital', 'volunteer'] });
    } else {
      inc.ai = { engine: 'rules', ms: inc.extraction.ms, pending: false, model: null, error: ex.fallback_reason };
      inc.extraction.fallback_reason = ex.fallback_reason;
      mark(inc, `Gemini unavailable: ${ex.fallback_reason}`); broadcast(inc);
    }
  } else if (inc.sources[0].lang !== 'en' && text) {
    const tr = await translate(text, inc.sources[0].lang, 'en');
    inc.sources[0].translation = tr.text; inc.sources[0].translationEngine = tr.engine;
    broadcast(inc, ['desk']);
  }
}

async function corroborate(inc, { channel, text, lang, uiLang, deviceHash, witness, allowLive, photos = [] }) {
  if (photos?.length) inc.photos = [...(inc.photos || []), ...photos].slice(-6);
  const ex = extractRules(text);
  const src = { channel, text, lang: lang || ex.lang, uiLang, deviceHash, t: Date.now(), translation: null };
  if (witness && (witness.name || witness.phone)) {
    src.helperCode = seal({ ...witness, channel }, { incidentId: inc.id, role: 'witness' });
    inc.helpers.push({ code: src.helperCode, role: 'witness', action: `also reported (${channel})` });
  }
  inc.sources.push(src);
  // merge: worst case wins, unknowns filled in
  const f = inc.facts, g = ex.facts;
  const order = { unknown: 0, alert: 1, altered: 2, unresponsive: 3 };
  if (order[g.consciousness] > order[f.consciousness]) f.consciousness = g.consciousness;
  const bo = { unknown: 0, normal: 1, difficult: 2, not_breathing: 3 };
  if (bo[g.breathing] > bo[f.breathing]) f.breathing = g.breathing;
  for (const k of ['heavy_bleeding', 'trapped', 'head_injury', 'chest_injury', 'abdominal_injury', 'limb_fracture', 'burns', 'vomiting', 'fire_risk', 'child_or_elderly']) if (g[k]) f[k] = true;
  if (g.injured_count && (!f.injured_count || g.injured_count > f.injured_count)) f.injured_count = g.injured_count;
  f.vehicles = [...new Set([...(f.vehicles || []), ...(g.vehicles || [])])];
  if (g.helmet !== 'unknown') f.helmet = g.helmet;
  const indep = new Set(inc.sources.map(s => s.deviceHash)).size;
  appendEvidence(inc.id, 'corroboration', { channel, device: deviceHash, independent_sources: indep });
  const before = inc.triage.category;
  inc.triage = triage(f);
  if (inc.preAlert) inc.preAlert.status = indep >= 2 ? 'confirmed' : inc.preAlert.status;
  mark(inc, `Second source merged (${channel}); ${indep} independent sources${inc.triage.category !== before ? `; triage ${before} -> ${inc.triage.category}` : ''}`);
  if (inc.triage.category !== before) {
    inc.hospital = await rankHospitals(inc.scene, inc.triage, { allowLive });
    if (inc.hospital.chosen) { inc.preAlert = { status: 'confirmed', to: inc.hospital.chosen.id, sentAt: Date.now() }; inc.routeToHospital = await route(inc.scene, [inc.hospital.chosen.lat, inc.hospital.chosen.lon], { allowLive }); }
  }
  broadcast(inc);
  publish('flash', { id: inc.id, kind: 'corroborated', sources: indep });
  return inc;
}

// ------------------------------------------------------------------ simulation (clearly labelled)
function simulate_(inc) {
  if (inc.triage.category === 'none') { realLater(1500, () => { inc.status = 'closed'; mark(inc, 'Closed: no injury (police/highway patrol informed for traffic)'); broadcast(inc, ['desk']); }); return; }
  // hospital acceptance (SIMULATED): auto-accept after 6 s unless someone clicks on the ED board
  if (inc.preAlert) setPending(inc.id + ':pre', realLater(6000, () => respondPreAlert(inc.id, 'accept', 'auto (simulated)')));
  // other volunteers respond (SIMULATED); the first volunteer is the one on the "volunteer phone" screen
  inc.volunteers.forEach((v, i) => {
    if (i === 0) { setPending(inc.id + ':' + v.id, realLater(9000, () => volunteerAction(inc.id, v.id, 'accept', 'auto (simulated)'))); return; }
    later(20 + 25 * i, () => volunteerAction(inc.id, v.id, i % 3 === 2 ? 'decline' : 'accept', 'simulated'));
  });
  // 108 ambulance (SIMULATED dispatch; real road ETA)
  if (inc.ambulance) {
    later(45, () => { inc.ambulance.status = 'en route to scene'; inc.ambulance.departedAt = Date.now(); mark(inc, `108 dispatched from ${inc.ambulance.base} (simulated)`); broadcast(inc); });
    later(45 + inc.ambulance.toSceneS, () => {
      inc.ambulance.status = 'at scene'; mark(inc, '108 at scene (simulated)');
      appendEvidence(inc.id, 'ambulance_at_scene', { base: inc.ambulance.baseId });
      for (const v of inc.volunteers) if (v.status === 'arrived') { v.status = 'handed over'; appendEvidence(inc.id, 'handover', { helper: v.code }); }
      broadcast(inc);
    });
    later(45 + inc.ambulance.toSceneS + inc.ambulance.sceneS, () => { inc.ambulance.status = 'transporting'; mark(inc, `Transporting to ${inc.hospital.chosen?.short}`); broadcast(inc); });
    later(45 + inc.ambulance.toSceneS + inc.ambulance.sceneS + inc.ambulance.toHospitalS, () => admit(inc));
  }
}

export function volunteerAction(id, vid, action, by = 'volunteer') {
  const inc = incidents.get(id); if (!inc) return null;
  const v = inc.volunteers.find(x => x.id === vid); if (!v) return null;
  clearPending(id + ':' + vid);
  if (action === 'accept' && v.status === 'alerted') {
    v.status = 'en route'; v.acceptedAt = Date.now();
    mark(inc, `Volunteer ${firstName(v.name)} accepted, ETA ${r1(v.etaS / 60)} min (${by})`);
    later(v.etaS, () => volunteerAction(id, vid, 'arrive', 'simulated GPS geofence'));
  } else if (action === 'decline' && v.status === 'alerted') {
    v.status = 'declined'; mark(inc, `Volunteer ${firstName(v.name)} declined (${by})`);
  } else if (action === 'arrive' && v.status === 'en route') {
    v.status = 'arrived'; v.arrivedAt = Date.now();
    const vsEms = inc.ambulance && inc.ambulance.status !== 'at scene' ? ' (before 108)' : '';
    mark(inc, `Volunteer ${firstName(v.name)} on scene${vsEms}`);
    inc.helpers.push({ code: v.code, role: 'volunteer', action: `first aid on scene${vsEms}` });
    appendEvidence(id, 'volunteer_arrived', { helper: v.code, geofence: 'within 50 m of scene (simulated GPS)', beforeEms: Boolean(vsEms) });
  } else return inc;
  broadcast(inc);
  return inc;
}

export async function respondPreAlert(id, action, by = 'ED') {
  const inc = incidents.get(id); if (!inc || !inc.preAlert) return null;
  clearPending(id + ':pre');
  if (action === 'accept') {
    if (inc.preAlert.status === 'accepted') return inc;
    inc.preAlert.status = 'accepted'; inc.preAlert.acceptedAt = Date.now();
    inc.metrics.preAlertAcceptedMs = mark(inc, `${inc.hospital.chosen.short} accepted: trauma team on standby (${by})`);
    appendEvidence(id, 'hospital_accepted', { hospital: inc.hospital.chosen.id });
  } else if (action === 'divert') {
    const from = inc.hospital.chosen.id;
    const excluded = [...(inc.preAlert.excluded || []), from];
    mark(inc, `${inc.hospital.chosen.short} diverted (${by}): re-routing`);
    inc.hospital = await rankHospitals(inc.scene, inc.triage, { exclude: excluded });
    inc.preAlert = { status: 'sent', to: inc.hospital.chosen.id, sentAt: Date.now(), reroutedFrom: from, excluded };
    if (inc.ambulance) inc.ambulance.toHospitalS = inc.hospital.chosen.etaS;
    inc.routeToHospital = await route(inc.scene, [inc.hospital.chosen.lat, inc.hospital.chosen.lon]);
    mark(inc, `New pre-alert: ${inc.hospital.chosen.short} (${inc.hospital.chosen.etaMin} min)`);
    setPending(id + ':pre', realLater(6000, () => respondPreAlert(id, 'accept', 'auto (simulated)')));
  }
  broadcast(inc);
  return inc;
}

function admit(inc) {
  inc.ambulance.status = 'arrived at hospital'; inc.status = 'admitted';
  const crashToDoor = (Date.now() - inc.createdAt) / 1000 * CONFIG.simSpeed / 60;
  mark(inc, `Admitted at ${inc.hospital.chosen.short} (simulated), ${r1(crashToDoor)} simulated min after report`);
  appendEvidence(inc.id, 'hospital_admission', { hospital: inc.hospital.chosen.id, simulatedMinutesAfterReport: r1(crashToDoor), injury: inc.triage.label });
  buildClaim(inc, crashToDoor);
  broadcast(inc);
  publish('flash', { id: inc.id, kind: 'claim', helpers: inc.helpers.length });
}

function buildClaim(inc, crashToDoor) {
  const chain = verifyChain(inc.id);
  inc.claim = {
    scheme: 'Rah-Veer (Good Samaritan) award, MoRTH guidelines 21 Apr 2025: ₹25,000 per incident',
    status: 'pre-filled, awaiting District Level Appraisal Committee',
    prefilled: {
      incident_id: inc.id, date_time: new Date(inc.createdAt).toISOString(), location: inc.place, gps: inc.scene.map(x => x.toFixed(5)).join(', '),
      victim_hospital: inc.hospital.chosen.name, admission: `hospital_admission evidence #${getChain(inc.id).length - 1}`,
      injury_category: inc.triage.label, within_golden_hour: crashToDoor <= 60,
      helpers: inc.helpers.map(h => ({ code: h.code, role: h.role, action: h.action })),
      evidence_chain_head: chain.head, evidence_entries: chain.length,
    },
    to_be_completed_by_committee: ['Confirm eligibility (nature of injury, hospitalisation) against the scheme rules', 'Unseal identity for payout (logged)', 'Bank / UPI verification'],
    proposal_note: 'PoC proposal: the hash-chained hospital admission and GPS evidence replace a police certificate, so the helper never has to visit a police station. This needs a rule change by MoRTH / the state.',
  };
  appendEvidence(inc.id, 'claim_prefilled', { helpers: inc.helpers.map(h => h.code) });
}

export async function postMessage({ id, from, lang, text, vid }) {
  const inc = incidents.get(id); if (!inc) return null;
  const targets = from === 'witness' ? [...new Set(inc.volunteers.map(v => v.lang)), 'en'] : [inc.sources[0].uiLang || 'hi', 'en'];
  const out = {};
  for (const tl of targets) out[tl] = await translate(text, lang, tl);
  const msg = { id, from, vid, lang, text, translations: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.text])), engine: Object.values(out)[0]?.engine, t: Date.now() };
  mark(inc, `Message from ${from} (${lang}) translated via ${msg.engine}`);
  publish('message', msg, { to: ['witness', 'volunteer', 'desk'] });
  return msg;
}
