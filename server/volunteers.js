// SIMULATED verified-volunteer network and 108 ambulance bases.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { CONFIG, ROOT } from './env.js';
import { tableTo, haversineM } from './routing.js';

const raw = JSON.parse(readFileSync(path.join(ROOT, 'data', 'volunteers.sim.json'), 'utf8'));
export const VOLUNTEERS = raw.volunteers;
export const AMBULANCES = raw.ambulance_bases;
const pt = (x) => [x.lat, x.lon];

/** Volunteers within the alert radius (straight line, as a push-alert geofence), ranked by REAL road ETA.
 *  On divided highways the road distance can be 3-10x the straight line (U-turns), so we report road ETA honestly;
 *  a volunteer closer than 800 m may walk (5 km/h with a 1.3 detour factor) if that is faster. */
export async function findVolunteers(scene, { allowLive = true, radiusM = CONFIG.alertRadiusM, max = 5 } = {}) {
  const pre = VOLUNTEERS.map(v => ({ v, crow: haversineM(pt(v), scene) })).filter(x => x.crow <= radiusM);
  if (!pre.length) return { source: 'none', alerted: [], radiusM };
  const t = await tableTo(scene, pre.map(x => pt(x.v)), { allowLive });
  const list = pre.map((x, i) => {
    const walkS = x.crow <= 800 ? (x.crow * 1.3) / (5 / 3.6) : Infinity;
    const roadS = t.durations[i];
    return { ...x.v, crowM: Math.round(x.crow), roadM: Math.round(t.distances[i]), etaS: Math.min(roadS, walkS), mode: walkS < roadS ? 'walk' : 'two-wheeler' };
  }).sort((a, b) => a.etaS - b.etaS).slice(0, max);
  return { source: t.source, alerted: list, radiusM };
}

export async function nearestAmbulance(scene, { allowLive = true } = {}) {
  const t = await tableTo(scene, AMBULANCES.map(pt), { allowLive });
  const rows = AMBULANCES.map((a, i) => ({ ...a, etaS: t.durations[i] + 180, distM: t.distances[i] })).sort((a, b) => a.etaS - b.etaS); // +3 min chute time
  return { source: t.source, best: rows[0] };
}

/** First-aid "what to bring" depends on facts and the volunteer's kit. */
export function whatToBring(f) {
  const list = ['Gloves', 'Phone torch'];
  if (f.heavy_bleeding) list.push('Clean cloth / dressings for pressure');
  if (f.head_injury || f.consciousness === 'unresponsive') list.push('Cervical collar if you have one');
  if (f.trapped) list.push('Do not cut metal: wait for fire service; bring a torch');
  if (f.fire_risk) list.push('Fire extinguisher');
  list.push('Water', 'Reflective jacket / hazard warning');
  return [...new Set(list)];
}
