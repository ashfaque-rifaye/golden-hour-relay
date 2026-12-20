// Distress translator.
// Layer 1 (always, offline): facts are language-independent codes rendered per screen from data/phrasebook.json.
// Layer 2 (free text, optional): Bhashini (MeitY ULCA pipeline) if BHASHINI_* keys are set, else Claude if
//   ANTHROPIC_API_KEY is set, else no free-text translation (the original text is shown, clearly labelled).
// Speech-to-text and text-to-speech run in the browser (Web Speech API) on the witness and volunteer phones.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { CONFIG, ROOT } from './env.js';
import { gemini, geminiReady, GEMINI_MODEL } from './googleai.js';

export const PB = JSON.parse(readFileSync(path.join(ROOT, 'data', 'phrasebook.json'), 'utf8'));
const base = (l) => (l || 'en').split('-')[0];

export function pb(group, key, lang, vars = {}) {
  const e = PB[group]?.[key];
  if (!e) return key;
  let s = e[base(lang)] || e.en;
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}

/** Facts -> short list of labels in the requested language. */
export function factLabels(f, lang) {
  const out = [];
  if (f.no_injury || f.injured_count === 0) return [pb('facts', 'no_injury', lang)];
  if (f.injured_count) out.push(pb('facts', 'injured', lang, { n: f.injured_count }));
  if (f.breathing === 'not_breathing' || f.breathing === 'difficult') out.push(pb('facts', f.breathing, lang));
  if (['unresponsive', 'altered', 'alert'].includes(f.consciousness)) out.push(pb('facts', f.consciousness, lang));
  for (const k of ['heavy_bleeding', 'trapped', 'head_injury', 'chest_injury', 'abdominal_injury', 'limb_fracture', 'burns', 'fire_risk', 'child_or_elderly']) if (f[k]) out.push(pb('facts', k, lang));
  if (f.helmet === 'no') out.push(pb('facts', 'no_helmet', lang));
  if (f.minor_injury && out.length <= 2) out.push(pb('facts', 'minor_injury', lang));
  return out;
}

/** Fixed, reviewable first-aid card library selected by rules (deliberately NOT free-text AI advice). */
export function firstAidCards(f, lang) {
  const keys = ['scene'];
  if (f.breathing === 'not_breathing') keys.push('cpr');
  if (f.heavy_bleeding) keys.push('bleeding');
  if (f.consciousness === 'unresponsive' && f.breathing !== 'not_breathing') keys.push('airway');
  if (f.head_injury || f.consciousness === 'unresponsive' || ['rollover', 'head_on'].includes(f.mechanism) || (f.vehicles || []).includes('two_wheeler')) keys.push('spine');
  if ((f.vehicles || []).includes('two_wheeler') && (f.head_injury || f.consciousness !== 'alert')) keys.push('helmet');
  if (f.trapped) keys.push('trapped');
  if (f.chest_injury || f.breathing === 'difficult') keys.push('chest');
  if (f.limb_fracture) keys.push('fracture');
  if (f.fire_risk || f.burns) keys.push('fire');
  keys.push('comfort');
  return [...new Set(keys)].map(k => ({ key: k, icon: PB.cards[k].icon, text: pb('cards', k, lang) }));
}

// ---------- free-text translation ----------
let bhashiniCfg = null;
async function bhashini(text, from, to) {
  if (!bhashiniCfg) {
    const r = await fetch('https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline', {
      method: 'POST', headers: { 'Content-Type': 'application/json', userID: CONFIG.bhashiniUserId, ulcaApiKey: CONFIG.bhashiniApiKey },
      body: JSON.stringify({ pipelineTasks: [{ taskType: 'translation', config: { language: { sourceLanguage: from, targetLanguage: to } } }], pipelineRequestConfig: { pipelineId: CONFIG.bhashiniPipelineId } }),
    });
    if (!r.ok) throw new Error('bhashini config ' + r.status);
    const j = await r.json();
    bhashiniCfg = { url: j.pipelineInferenceAPIEndPoint.callbackUrl, key: j.pipelineInferenceAPIEndPoint.inferenceApiKey, serviceId: j.pipelineResponseConfig?.[0]?.config?.[0]?.serviceId };
  }
  const r = await fetch(bhashiniCfg.url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', [bhashiniCfg.key.name]: bhashiniCfg.key.value },
    body: JSON.stringify({ pipelineTasks: [{ taskType: 'translation', config: { language: { sourceLanguage: from, targetLanguage: to }, serviceId: bhashiniCfg.serviceId } }], inputData: { input: [{ source: text }] } }),
  });
  if (!r.ok) { bhashiniCfg = null; throw new Error('bhashini compute ' + r.status); }
  const j = await r.json();
  return j.pipelineResponse[0].output[0].target;
}

async function geminiTranslate(text, from, to) {
  const r = await gemini({
    system: "You translate short emergency messages between Indian languages and English for a road-crash response team. Output only the translation, no notes. Keep numbers, names and place names exactly.",
    user: `Translate from ${PB.langs[base(from)] || from} to ${PB.langs[base(to)] || to}:\n${text}`, maxTokens: 600, timeoutMs: 8000,
  });
  return r.text.trim();
}

export function translatorAvailable() {
  if (CONFIG.offline) return 'offline';
  if (CONFIG.bhashiniUserId && CONFIG.bhashiniApiKey) return 'bhashini';
  if (geminiReady()) return 'gemini';
  return 'none';
}

export async function translate(text, from, to) {
  from = base(from); to = base(to);
  if (!text || from === to) return { text, engine: 'none-needed' };
  const eng = translatorAvailable();
  try {
    if (eng === 'bhashini') return { text: await bhashini(text, from, to), engine: 'bhashini' };
    if (eng === 'gemini') return { text: await geminiTranslate(text, from, to), engine: `gemini:${GEMINI_MODEL}` };
  } catch (e) {
    if (eng === 'bhashini' && geminiReady()) { try { return { text: await geminiTranslate(text, from, to), engine: 'gemini (bhashini failed)' }; } catch {} }
    return { text: null, engine: 'failed', error: e.message };
  }
  return { text: null, engine: 'unavailable', error: 'No translation key configured: showing original text plus structured facts.' };
}
