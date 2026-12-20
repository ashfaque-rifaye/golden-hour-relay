// Minimal .env loader (no dependency). Values already in process.env win.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const envPath = path.join(ROOT, '.env');
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined && v !== '') process.env[m[1]] = v;
  }
}

const num = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? Number(process.env[k]) : d);

export const CONFIG = {
  port: num('PORT', 5310),
  offline: process.env.OFFLINE === '1',              // never call OSRM / LLM / Bhashini
  osrmUrl: process.env.OSRM_URL || 'https://router.project-osrm.org',
  osrmTimeoutMs: num('OSRM_TIMEOUT_MS', 2500),
  anthropicKey: process.env.ANTHROPIC_API_KEY || '',
  // LLM path on if a key is set, or LLM=1 to use the credentials from `ant auth login` (the SDK finds them itself)
  llmEnabled: process.env.LLM === '1' || (process.env.LLM !== '0' && Boolean(process.env.ANTHROPIC_API_KEY)),
  anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-opus-5-5',
  llmTimeoutMs: num('LLM_TIMEOUT_MS', 12000),
  bhashiniUserId: process.env.BHASHINI_USER_ID || '',
  bhashiniApiKey: process.env.BHASHINI_API_KEY || '',
  bhashiniPipelineId: process.env.BHASHINI_PIPELINE_ID || '64392f96daac500b55c543cd',
  simSpeed: num('SIM_SPEED', 20),                    // simulated clock: 20 = 1 real second shows 20 simulated seconds
  // Golden-hour model assumptions (all configurable, all stated in the README)
  pickupMin: num('PICKUP_MIN', 15),                  // crash -> victim leaves scene (ambulance arrival + loading, or private vehicle)
  didoMin: num('DIDO_MIN', 45),                      // door-in-door-out at a hospital that must refer onward (assumption)
  alertRadiusM: num('ALERT_RADIUS_M', 3000),
  vaultKeyHex: process.env.VAULT_KEY || '',
};
