// "Right hospital first": pick the hospital that can actually treat THIS injury inside the golden hour,
// and quantify the difference against the habit of going to the nearest hospital.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { CONFIG, ROOT } from './env.js';
import { table } from './routing.js';
import { hospitalHas, CAP_LABEL } from './triage.js';

export const HOSPITALS = JSON.parse(readFileSync(path.join(ROOT, 'data', 'hospitals.curated.json'), 'utf8')).hospitals;
export const byId = Object.fromEntries(HOSPITALS.map(h => [h.id, h]));
const pt = (h) => [h.lat, h.lon];
const min = (s) => +(s / 60).toFixed(1);

export async function rankHospitals(scene, tri, { exclude = [], allowLive = true, didoMin = CONFIG.didoMin, pickupMin = CONFIG.pickupMin } = {}) {
  const hs = HOSPITALS;
  const t = await table(scene, hs.map(pt), { allowLive });
  const rows = hs.map((h, i) => ({
    id: h.id, name: h.name, short: h.short, trauma: h.trauma, cashless: h.cashless, kind: h.kind, lat: h.lat, lon: h.lon,
    etaS: t.durations[i], distM: t.distances[i], etaMin: min(t.durations[i]),
    missing: tri.needs.filter(c => !hospitalHas(h, c)),
    excluded: exclude.includes(h.id),
  })).sort((a, b) => a.etaS - b.etaS);
  const avail = rows.filter(r => !r.excluded);
  const nearest = avail[0];
  const budgetMin = 60 - pickupMin;           // minutes of transport left inside the golden hour
  let chosen, reason;

  if (tri.category === 'none') {
    chosen = null; reason = 'No injury reported: no hospital pre-alert. Police / highway patrol informed for traffic only.';
  } else if (!tri.bypass) {
    chosen = avail.find(r => r.missing.length === 0) || nearest;
    reason = chosen.id === nearest.id ? 'Not severe: the nearest hospital can manage it.'
      : `Not severe, but the nearest hospital lacks ${nearest.missing.map(c => CAP_LABEL[c]).join(', ')}: nearest hospital that has it.`;
  } else {
    const capable = avail.filter(r => r.missing.length === 0);
    const inBudget = capable.filter(r => r.etaMin <= budgetMin);
    if (inBudget.length) {
      chosen = inBudget[0];
      const cashlessAlt = inBudget.find(r => r.cashless);
      if (!chosen.cashless && cashlessAlt && cashlessAlt.etaMin - chosen.etaMin <= 5) {
        chosen = cashlessAlt; reason = `Fastest hospital with every capability needed, preferring a cashless (PM-JAY / PM-RAHAT) hospital that is at most 5 min further.`;
      } else reason = 'Fastest hospital with every capability this injury needs, inside the golden hour.';
    } else if (capable.length) {
      chosen = capable[0]; reason = `No fully capable hospital inside the golden hour (${budgetMin} min transport budget). Sending to the fastest capable one; 108 should consider stabilising en route.`;
    } else {
      chosen = [...avail].sort((a, b) => a.missing.length - b.missing.length || a.etaS - b.etaS)[0];
      reason = `No hospital on the corridor meets every need; best partial match (missing ${chosen.missing.map(c => CAP_LABEL[c]).join(', ')}).`;
    }
  }

  // Compare with "nearest hospital first" (what bystanders and many ambulances do today)
  let comparison = null;
  if (chosen && nearest) {
    if (chosen.id === nearest.id) comparison = { sameHospital: true, savedMin: 0 };
    else {
      const nearestOk = nearest.missing.length === 0;
      let transferMin = null, nearestFirstMin = null;
      if (!nearestOk) {
        const tt = await table(pt(byId[nearest.id]), [pt(byId[chosen.id])], { allowLive });
        transferMin = min(tt.durations[0]);
        nearestFirstMin = +(nearest.etaMin + didoMin + transferMin).toFixed(1);
      }
      comparison = {
        sameHospital: false, nearestCapable: nearestOk, nearestMissing: nearest.missing,
        nearestEtaMin: nearest.etaMin, rightEtaMin: chosen.etaMin, transferMin, didoMin,
        nearestFirstMin, rightFirstMin: chosen.etaMin,
        savedMin: nearestFirstMin === null ? null : +(nearestFirstMin - chosen.etaMin).toFixed(1),
        extraDriveMin: +(chosen.etaMin - nearest.etaMin).toFixed(1),
      };
    }
  }
  const mciPlan = tri.mci ? avail.filter(r => r.missing.length === 0 && r.etaMin <= budgetMin).slice(0, 3).map(r => ({ id: r.id, short: r.short, etaMin: r.etaMin })) : null;
  return {
    source: t.source, chosen, nearest, reason, comparison, mciPlan, budgetMin, pickupMin,
    arrivalAfterCrashMin: chosen ? +(pickupMin + chosen.etaMin).toFixed(1) : null,
    withinGoldenHour: chosen ? pickupMin + chosen.etaMin <= 60 : null,
    candidates: rows.slice(0, 8),
  };
}
