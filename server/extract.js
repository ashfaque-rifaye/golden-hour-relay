// Fact extraction from panicked witness speech / 112 call transcripts.
// Two engines with the SAME output schema:
//   1. rules  - offline multilingual lexicon (always available, deterministic, ~1 ms)
//   2. llm    - Claude via the official Anthropic SDK, only if ANTHROPIC_API_KEY is set (optional dependency)
// The LLM result is validated; on any error / timeout / refusal we fall back to the rules result.
import { performance } from 'node:perf_hooks';
import { CONFIG } from './env.js';
import * as LX from './lexicon.js';
import { gemini, geminiReady, GEMINI_MODEL } from './googleai.js';

export const FACT_KEYS = ['injured_count', 'consciousness', 'breathing', 'heavy_bleeding', 'trapped', 'head_injury', 'chest_injury',
  'abdominal_injury', 'limb_fracture', 'burns', 'vomiting', 'fire_risk', 'child_or_elderly', 'helmet', 'vehicles', 'mechanism', 'no_injury', 'minor_injury'];

const any = (pats, t) => pats.some(p => p.test(t));
const hits = (pats, t) => pats.filter(p => p.test(t)).map(p => (t.match(p) || [''])[0]);

export function detectLang(text) {
  const counts = {};
  for (const ch of text) for (const [lang, re] of LX.SCRIPTS) if (re.test(ch)) { counts[lang] = (counts[lang] || 0) + 1; break; }
  let best = null, n = 0;
  for (const [k, v] of Object.entries(counts)) if (v > n) { best = k; n = v; }
  if (best && n >= 3) return best;
  if (/\b(hai|nahi|raha|rahi|gaya|bhai|bhaiya|jaldi|aadmi|khoon|hosh|log)\b/i.test(text)) return 'hi-Latn';
  return 'en';
}

function normDigits(t) { return t.replace(/[०-९୦-୯০-৯]/g, d => LX.DIGIT_MAP[d]); }

function extractCount(t) {
  const text = normDigits(t);
  // tokens: digits or number words; check that a person/injured word follows within the next few chars
  const tokenRe = /(\d+)(?:\s*(?:-|to|se|or|ya)\s*(\d+))?|([^\s,.।!?]+)/giu;
  let m; const found = [];
  while ((m = tokenRe.exec(text))) {
    let val = null;
    if (m[1]) val = Math.max(+m[1], m[2] ? +m[2] : 0);          // "8-10 log" -> 10 (plan for the worst case)
    else if (m[3]) {
      const w = m[3].toLowerCase();
      if (LX.NUMBER_WORDS[w] !== undefined) val = LX.NUMBER_WORDS[w];
      else { for (const [k, v] of Object.entries(LX.NUMBER_WORDS)) if (k.length > 1 && /[^\x00-\x7F]/.test(k) && w.startsWith(k) && w.length <= k.length + 3) { val = v; break; } }
    }
    if (val === null || val > 200) continue;
    const after = text.slice(tokenRe.lastIndex, tokenRe.lastIndex + 24);
    const own = m[0];
    if (LX.PERSON_WORDS.test(after) || /[^\x00-\x7F]/.test(own) && /(ଜଣ|জন|பேர்|మంది)$/u.test(own)) found.push(val);
  }
  if (found.length) return { value: Math.max(...found), how: 'number' };
  if (any(LX.SINGLE_VICTIM, t)) return { value: 1, how: 'single-victim phrase' };
  return null;
}

export function extractRules(text) {
  const t0 = performance.now();
  const t = (text || '').trim();
  const lang = detectLang(t);
  const evidence = {};
  const f = {
    injured_count: null, consciousness: 'unknown', breathing: 'unknown', heavy_bleeding: null, trapped: null, head_injury: null,
    chest_injury: null, abdominal_injury: null, limb_fracture: null, burns: null, vomiting: null, fire_risk: null,
    child_or_elderly: null, helmet: 'unknown', vehicles: [], mechanism: 'unknown', no_injury: false, minor_injury: null, landmark: null,
  };
  if (!t) return { facts: f, lang, engine: 'rules', ms: 0, coverage: 0, evidence, unsupported_script: false };

  const supportedScript = !['kn', 'ml', 'gu', 'pa', 'sat'].includes(lang);
  f.no_injury = any(LX.NO_INJURY, t);

  for (const level of ['unresponsive', 'altered', 'alert']) {
    const h = hits(LX.CONSCIOUS[level], t);
    if (h.length) { f.consciousness = level; evidence.consciousness = h; break; }  // worst state wins
  }
  for (const level of ['not_breathing', 'difficult']) {
    const h = hits(LX.BREATHING[level], t);
    if (h.length) { f.breathing = level; evidence.breathing = h; break; }
  }
  for (const [k, pats] of Object.entries(LX.FLAGS)) {
    const h = hits(pats, t);
    if (h.length) { f[k] = true; evidence[k] = h; }
  }
  if (any(LX.MINOR, t)) { f.minor_injury = true; evidence.minor_injury = hits(LX.MINOR, t); }
  if (any(LX.FIRE.no, t)) f.fire_risk = false;
  else if (any(LX.FIRE.yes, t)) { f.fire_risk = true; evidence.fire_risk = hits(LX.FIRE.yes, t); }
  if (f.burns && f.fire_risk === null) f.fire_risk = true;
  if (any(LX.HELMET.no, t)) f.helmet = 'no'; else if (any(LX.HELMET.yes, t)) f.helmet = 'yes';
  for (const [v, pats] of Object.entries(LX.VEHICLES)) if (any(pats, t)) f.vehicles.push(v);
  for (const [mech, pats] of LX.MECHANISM) {
    if (any(pats, t)) {
      if (mech === 'pedestrian_struck' && !f.vehicles.includes('pedestrian') && !f.child_or_elderly) { if (f.mechanism === 'unknown') f.mechanism = 'collision'; continue; }
      f.mechanism = mech; break;
    }
  }
  if (f.mechanism === 'unknown' && f.vehicles.includes('pedestrian')) f.mechanism = 'pedestrian_struck';
  if (f.mechanism === 'unknown' && f.vehicles.length >= 2) f.mechanism = 'collision';

  const c = extractCount(t);
  if (c) { f.injured_count = c.value; evidence.injured_count = [c.how]; }
  const injuryMentioned = f.consciousness !== 'unknown' || f.breathing !== 'unknown' || f.heavy_bleeding || f.head_injury || f.limb_fracture || f.chest_injury || f.minor_injury || any(LX.INJURY_GENERIC, t);
  if (f.no_injury && !f.heavy_bleeding && f.consciousness !== 'unresponsive') { f.injured_count = 0; }
  else if (f.injured_count === null && injuryMentioned) { f.injured_count = 1; evidence.injured_count = ['assumed 1 (injury described, no count)']; }
  else f.no_injury = false;

  for (const lm of LX.LANDMARKS) if (t.toLowerCase().includes(lm.toLowerCase())) { f.landmark = lm; break; }

  const known = ['consciousness', 'breathing'].filter(k => f[k] !== 'unknown').length
    + ['heavy_bleeding', 'trapped', 'head_injury'].filter(k => f[k] !== null).length + (f.injured_count !== null ? 1 : 0) + (f.vehicles.length ? 1 : 0);
  return {
    facts: f, lang, engine: 'rules', ms: +(performance.now() - t0).toFixed(2),
    coverage: +(known / 7).toFixed(2), evidence, unsupported_script: !supportedScript,
  };
}

// ---------------- Gemini engine ----------------
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['language', 'english_translation', 'responder_summary', 'injured_count', 'consciousness', 'breathing', 'heavy_bleeding', 'trapped', 'head_injury',
    'chest_injury', 'abdominal_injury', 'limb_fracture', 'burns', 'vomiting', 'fire_risk', 'child_or_elderly', 'helmet', 'vehicles', 'mechanism', 'no_injury', 'minor_injury', 'landmark'],
  properties: {
    language: { type: 'string', description: 'ISO 639-1 code of the main language spoken, e.g. hi, or, bn, ta, te, en' },
    english_translation: { type: 'string' },
    responder_summary: { type: 'string', description: 'one line, max 25 words, for the 108 desk and the hospital: who is hurt and how, from the transcript only. No advice.' },
    injured_count: { type: ['integer', 'null'] },
    consciousness: { type: 'string', enum: ['alert', 'altered', 'unresponsive', 'unknown'] },
    breathing: { type: 'string', enum: ['normal', 'difficult', 'not_breathing', 'unknown'] },
    heavy_bleeding: { type: ['boolean', 'null'] }, trapped: { type: ['boolean', 'null'] }, head_injury: { type: ['boolean', 'null'] },
    chest_injury: { type: ['boolean', 'null'] }, abdominal_injury: { type: ['boolean', 'null'] }, limb_fracture: { type: ['boolean', 'null'] },
    burns: { type: ['boolean', 'null'] }, vomiting: { type: ['boolean', 'null'] }, fire_risk: { type: ['boolean', 'null'] },
    child_or_elderly: { type: ['boolean', 'null'] },
    helmet: { type: 'string', enum: ['yes', 'no', 'unknown'] },
    vehicles: { type: 'array', items: { type: 'string', enum: ['two_wheeler', 'car', 'truck', 'bus', 'auto', 'pedestrian', 'bicycle'] } },
    mechanism: { type: 'string', enum: ['head_on', 'rollover', 'pedestrian_struck', 'rear_end', 'skid', 'collision', 'unknown'] },
    no_injury: { type: 'boolean' },
    minor_injury: { type: ['boolean', 'null'], description: 'true only if the speaker says the injuries are minor (scratches, abrasions, small cuts)' },
    landmark: { type: ['string', 'null'] },
  },
};

const SYSTEM = `You extract facts from a bystander's report of a road crash in India. The text is a speech-recognition transcript, often panicked, noisy and code-mixed (Hindi, Odia, Bengali, Tamil, Telugu, English or a mix).
Rules:
- Report only what the speaker says. If a fact is not stated, use null / "unknown". Never infer injuries that were not described.
- If several victims are described, report the WORST state for consciousness and breathing, and true for any injury that applies to anyone.
- heavy_bleeding is true when active bleeding is described (flowing, a lot of blood); scratches or minor cuts are false.
- injured_count: the number of hurt people stated; for a range like "8-10" use the upper number; 0 only if the speaker says nobody is hurt.
- english_translation: a faithful, plain English translation of the whole transcript.
- responder_summary: one plain line for the 108 desk and the hospital. Facts only. Never give medical or first-aid advice.`;

export const AI_ENGINE = GEMINI_MODEL;
export function llmAvailable() { return geminiReady(); }

export async function extractLLM(text, { timeoutMs = 8000 } = {}) {
  const r = await gemini({ system: SYSTEM, user: `Transcript:\n"""${text}"""`, schema: SCHEMA, maxTokens: 1200, timeoutMs });
  const out = r.json || {};
  const { language, english_translation, responder_summary, ...facts } = out;
  if (!Array.isArray(facts.vehicles)) facts.vehicles = [];
  for (const k of FACT_KEYS) if (!(k in facts)) facts[k] = null;
  return { facts, lang: language, translation_en: english_translation || null, summary_en: responder_summary || null, engine: r.model, ms: r.ms };
}

const RANK = { consciousness: { unknown: 0, alert: 1, altered: 2, unresponsive: 3 }, breathing: { unknown: 0, normal: 1, difficult: 2, not_breathing: 3 } };
const FLAG_KEYS = ['heavy_bleeding', 'trapped', 'head_injury', 'chest_injury', 'abdominal_injury', 'limb_fracture', 'burns', 'vomiting', 'fire_risk', 'child_or_elderly'];

/**
 * Merge Gemini facts into the rules facts conservatively: Gemini can ADD danger signs and fill unknowns,
 * but never lowers severity on its own word. Returns { facts, source } where source[key] = engine that set it.
 */
export function mergeConservative(rules, ai, engine) {
  const f = { ...rules, vehicles: [...(rules.vehicles || [])] };
  const source = {};
  for (const k of Object.keys(f)) source[k] = 'rules';
  for (const k of ['consciousness', 'breathing']) {
    const R = RANK[k];
    if (ai[k] in R && R[ai[k]] > R[f[k]] ) { f[k] = ai[k]; source[k] = engine; }
  }
  for (const k of FLAG_KEYS) if (ai[k] === true && f[k] !== true) { f[k] = true; source[k] = engine; }
  if (Number.isInteger(ai.injured_count) && ai.injured_count > 0 && ai.injured_count <= 200 && (f.injured_count === null || ai.injured_count > f.injured_count)) {
    f.injured_count = ai.injured_count; source.injured_count = engine;
    if (f.no_injury) f.no_injury = false;
  }
  if (f.helmet === 'unknown' && ['yes', 'no'].includes(ai.helmet)) { f.helmet = ai.helmet; source.helmet = engine; }
  const extra = (ai.vehicles || []).filter(v => !f.vehicles.includes(v));
  if (extra.length) { f.vehicles.push(...extra); source.vehicles = engine; }
  if (f.mechanism === 'unknown' && ai.mechanism && ai.mechanism !== 'unknown') { f.mechanism = ai.mechanism; source.mechanism = engine; }
  if (!f.landmark && ai.landmark) { f.landmark = String(ai.landmark).slice(0, 80); source.landmark = engine; }
  // minor_injury / no_injury from Gemini alone would LOWER severity: ignored on purpose.
  return { facts: f, source };
}

/** Main entry: rules always run (instant); Gemini refines when available. */
export async function extract(text, { preferLLM = true } = {}) {
  const rules = extractRules(text);
  if (!preferLLM || !llmAvailable()) return { ...rules, fallback_reason: 'AI offline: rules engine' };
  try {
    const ai = await extractLLM(text);
    const m = mergeConservative(rules.facts, ai.facts, ai.engine);
    return { ...rules, facts: m.facts, factSource: m.source, ai_facts: ai.facts, rules_facts: rules.facts, lang: ai.lang || rules.lang,
      translation_en: ai.translation_en, summary_en: ai.summary_en, engine: ai.engine, ms: ai.ms, rules_ms: rules.ms };
  } catch (e) {
    return { ...rules, fallback_reason: `Gemini failed (${String(e.message || e).slice(0, 120)}); used rules` };
  }
}
