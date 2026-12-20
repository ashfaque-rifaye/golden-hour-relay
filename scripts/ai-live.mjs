// Opt-in LIVE check of the Google AI path: `npm run ai:live`. Needs .env (GOOGLE_CLOUD_PROJECT, GOOGLE_CLOUD_API_KEY)
// and Google credentials (gcloud application-default login, or a service account). Prints engine, ms and fields only:
// never keys or tokens. Not part of `npm test`, which stays offline.
import { readFileSync } from 'node:fs';
import path from 'node:path';
const { ROOT } = await import('../server/env.js');
const G = await import('../server/googleai.js');
const X = await import('../server/extract.js');
const { triage } = await import('../server/triage.js');

const SCEN = JSON.parse(readFileSync(path.join(ROOT, 'data', 'scenarios.json'), 'utf8')).scenarios;
console.log(`Gemini configured: ${G.geminiReady()} (model ${G.GEMINI_MODEL}) | Chirp 3 configured: ${G.voiceReady()}`);
let failed = 0;
for (const id of ['S01', 'S02', 'S07']) {
  const s = SCEN.find(x => x.id === id);
  const ex = await X.extract(s.transcript);
  const f = ex.facts;
  const added = Object.entries(ex.factSource || {}).filter(([, v]) => v !== 'rules').map(([k]) => k);
  if (ex.engine === 'rules') failed++;
  console.log(`\n${id} (${s.lang})  engine=${ex.engine}  ms=${ex.ms}${ex.fallback_reason ? `  fallback: ${ex.fallback_reason}` : ''}`);
  console.log(`  injured=${f.injured_count} conscious=${f.consciousness} breathing=${f.breathing} bleeding=${f.heavy_bleeding} trapped=${f.trapped} head=${f.head_injury} helmet=${f.helmet} vehicles=${(f.vehicles || []).join('+')} landmark=${f.landmark}`);
  console.log(`  triage=${triage(f).label}  Gemini added: ${added.join(', ') || 'nothing (agreed with rules)'}`);
  if (ex.translation_en) console.log(`  english: ${ex.translation_en}`);
  if (ex.summary_en) console.log(`  summary: ${ex.summary_en}`);
}
try {
  const t0 = Date.now();
  const mp3 = await G.chirpSpeak('Help is on the way. Keep the person still.', 'hi');
  console.log(`\nChirp 3 HD hi-IN: ${mp3.length} bytes of MP3 in ${Date.now() - t0} ms`);
} catch (e) { failed++; console.log(`\nChirp 3 failed: ${String(e.message).slice(0, 120)}`); }
console.log(failed ? `\n${failed} live check(s) fell back.` : '\nAll live checks used Gemini and Chirp 3.');
process.exit(failed ? 1 : 0);
