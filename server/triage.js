// Severity triage in the STYLE of Japan's D-Call Net: a logistic model turns observations into a
// probability that at least one victim is severely injured, and that probability drives the decision
// to bypass the nearest facility for a trauma-capable one.
//
// HONESTY NOTE: D-Call Net is fitted on Japanese crash-telemetry data (delta-V, belt use, impact direction).
// We have no Indian outcome data, so the weights below are HAND-SET by the PoC author from the
// field-triage criteria used in pre-hospital care (e.g. altered consciousness, abnormal breathing, penetrating /
// torso injury, entrapment, rollover, pedestrian or two-wheeler struck, age extremes). They are NOT trained
// or validated. A pilot must recalibrate them against iRAD / hospital outcome data.

export const WEIGHTS = {
  intercept: -3.2,
  consciousness_unresponsive: 3.4, consciousness_altered: 1.9,
  breathing_not_breathing: 3.8, breathing_difficult: 2.1,
  heavy_bleeding: 1.6, trapped: 1.3, head_injury: 1.1, head_no_helmet: 0.5, vomiting_with_head: 0.8,
  chest_injury: 1.4, abdominal_injury: 1.2, limb_fracture: 0.6, burns: 1.2,
  mech_rollover: 0.8, mech_head_on: 0.9, mech_pedestrian_struck: 0.8,
  vulnerable_road_user: 0.4, heavy_vehicle: 0.5, child_or_elderly: 0.5, multiple_victims: 0.3,
  minor_only: -1.0,   // speaker says injuries are minor AND no red flag is present
};
export const THRESHOLDS = { critical: 0.5, serious: 0.2, moderate: 0.05 }; // 'serious' and above => trauma-capable bypass

const LABEL = { critical: 'CRITICAL', serious: 'SERIOUS', moderate: 'MODERATE', minor: 'MINOR', none: 'NO INJURY' };

export function triage(f) {
  const contrib = [];
  const add = (key, on, label) => { if (on) contrib.push({ key, w: WEIGHTS[key], label }); };
  if (f.no_injury || f.injured_count === 0) {
    return { p: 0.005, category: 'none', label: LABEL.none, contributions: [], needs: [], bypass: false, mci: false, uncertain: false, z: null };
  }
  add('consciousness_unresponsive', f.consciousness === 'unresponsive', 'unresponsive');
  add('consciousness_altered', f.consciousness === 'altered', 'altered consciousness');
  add('breathing_not_breathing', f.breathing === 'not_breathing', 'not breathing');
  add('breathing_difficult', f.breathing === 'difficult', 'difficulty breathing');
  add('heavy_bleeding', f.heavy_bleeding === true, 'active bleeding');
  add('trapped', f.trapped === true, 'trapped / entrapment');
  add('head_injury', f.head_injury === true, 'head injury');
  add('head_no_helmet', f.head_injury === true && f.helmet === 'no', 'no helmet');
  add('vomiting_with_head', f.head_injury === true && f.vomiting === true, 'vomiting after head injury');
  add('chest_injury', f.chest_injury === true, 'chest injury');
  add('abdominal_injury', f.abdominal_injury === true, 'abdominal injury');
  add('limb_fracture', f.limb_fracture === true, 'suspected fracture');
  add('burns', f.burns === true, 'burns');
  add('mech_rollover', f.mechanism === 'rollover', 'rollover');
  add('mech_head_on', f.mechanism === 'head_on', 'head-on collision');
  add('mech_pedestrian_struck', f.mechanism === 'pedestrian_struck', 'pedestrian struck');
  const v = f.vehicles || [];
  add('vulnerable_road_user', v.includes('two_wheeler') || v.includes('pedestrian') || v.includes('bicycle'), 'two-wheeler / pedestrian');
  add('heavy_vehicle', v.includes('truck') || v.includes('bus'), 'truck or bus involved');
  add('child_or_elderly', f.child_or_elderly === true, 'child or elderly');
  add('multiple_victims', (f.injured_count || 0) >= 3, `${f.injured_count} victims`);
  const redFlag = ['unresponsive', 'altered'].includes(f.consciousness) || ['not_breathing', 'difficult'].includes(f.breathing)
    || ['heavy_bleeding', 'trapped', 'head_injury', 'chest_injury', 'abdominal_injury', 'burns'].some(k => f[k] === true);
  add('minor_only', f.minor_injury === true && !redFlag, 'minor injuries only');

  const z = WEIGHTS.intercept + contrib.reduce((a, c) => a + c.w, 0);
  const p = 1 / (1 + Math.exp(-z));
  const category = p >= THRESHOLDS.critical ? 'critical' : p >= THRESHOLDS.serious ? 'serious' : p >= THRESHOLDS.moderate ? 'moderate' : 'minor';

  // Little information: under-triage is the dangerous error, so treat as serious until confirmed.
  const known = [f.consciousness !== 'unknown', f.breathing !== 'unknown', f.heavy_bleeding !== null, f.head_injury !== null, f.trapped !== null, f.minor_injury === true].filter(Boolean).length;
  const uncertain = known <= 1 && contrib.length <= 2;
  const finalCat = uncertain && (category === 'minor' || category === 'moderate') ? 'serious' : category;

  // Capabilities the receiving hospital must have
  const needs = new Set();
  const neuroSign = f.head_injury && (f.consciousness === 'unresponsive' || f.consciousness === 'altered' || f.vomiting);
  if (f.head_injury) needs.add('ct');
  if (neuroSign) { needs.add('neuro'); needs.add('icu'); }
  if (f.heavy_bleeding) { needs.add('blood'); needs.add('surgery'); }
  if (f.chest_injury || f.abdominal_injury) { needs.add('surgery'); needs.add('ct'); needs.add('icu'); needs.add('blood'); }
  if (f.breathing === 'difficult' || f.breathing === 'not_breathing' || f.consciousness === 'unresponsive') needs.add('icu');
  if (f.limb_fracture) needs.add('ortho');
  if (f.burns) needs.add('icu');
  if (finalCat === 'critical' || (finalCat === 'serious' && !uncertain)) needs.add('trauma');
  if (uncertain) { needs.add('ct'); needs.add('trauma'); }
  if (finalCat === 'critical') { needs.add('ct'); needs.add('blood'); }

  const mci = (f.injured_count || 0) >= 6;
  return {
    p: +p.toFixed(3), z: +z.toFixed(2), category: finalCat, label: LABEL[finalCat] + (finalCat !== category ? ' (low information)' : ''),
    contributions: contrib.sort((a, b) => b.w - a.w), needs: [...needs], bypass: ['critical', 'serious'].includes(finalCat), mci,
    uncertain: finalCat !== category, // true only when the low-information rule raised the category (pre-alert marked provisional)
  };
}

export const CAP_LABEL = { ct: 'CT 24x7', neuro: 'Neurosurgery', icu: 'ICU / ventilator', blood: 'Blood bank', surgery: 'Emergency surgery', ortho: 'Orthopaedics', trauma: 'Trauma centre (L1/L2)' };

export function hospitalHas(h, cap) {
  if (cap === 'trauma') return h.trauma === 'L1' || h.trauma === 'L2';
  return h[cap] === true;
}
