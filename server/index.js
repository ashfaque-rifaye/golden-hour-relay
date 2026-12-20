// Golden Hour Relay - local server. Zero required dependencies: `npm start` (or `node server/index.js`).
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { CONFIG, ROOT } from './env.js';
import * as bus from './bus.js';
import { incidents, trigger, volunteerAction, respondPreAlert, postMessage, viewDM, resetAll, checkPhotos } from './pipeline.js';
import { placeName } from './place.js';
import { HOSPITALS } from './hospitals.js';
import { VOLUNTEERS, AMBULANCES } from './volunteers.js';
import { routeStats, cacheInfo } from './routing.js';
import { unseal, auditLog } from './vault.js';
import { llmAvailable } from './extract.js';
import { aiStats, chirpSpeak, voiceReady, GEMINI_MODEL } from './googleai.js';
import { translatorAvailable, PB } from './translate.js';
import { WEIGHTS, THRESHOLDS } from './triage.js';
import * as auth from './auth.js';
import { crashRoute } from './crash.js';   // Raahat ride mode: automatic crash / fall alerts
import { fileURLToPath } from 'node:url';

const PUB = path.join(ROOT, 'public');
const data = (f) => JSON.parse(readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const SCENARIOS = data('scenarios.json').scenarios;
const OSM = data('osm-hospitals.json');
const NH16 = data('nh16.json');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
const ROLES = ['witness', 'volunteer', 'desk', 'hospital', 'dm', 'control', 'ride'];

// Chirp 3 voice: at most 400 characters, 30 requests a minute per IP, so /api/tts is not an open TTS proxy.
const TTS_MAX = 400, TTS_PER_MIN = 30;
const ttsHits = new Map();   // ip -> [timestamps]
function ttsLimited(ip) {
  const now = Date.now(), arr = (ttsHits.get(ip) || []).filter(t => now - t < 60_000);
  arr.push(now); ttsHits.set(ip, arr);
  if (ttsHits.size > 5000) ttsHits.delete(ttsHits.keys().next().value);
  return arr.length > TTS_PER_MIN;
}
async function tts(req, res, text, lang) {
  text = String(text || '').trim();
  if (!text) return send(res, 400, { error: 'text required' });
  if (text.length > TTS_MAX) return send(res, 413, { error: `text longer than ${TTS_MAX} characters` });
  if (ttsLimited(req.socket.remoteAddress || 'x')) return send(res, 429, { error: 'too many voice requests; try again in a minute' }, { 'Retry-After': '60' });
  if (!voiceReady()) return send(res, 503, { error: 'voice not configured', fallback: 'browser speechSynthesis' });
  const l = String(lang || 'en').split('-')[0];
  const audio = await chirpSpeak(text, l).catch(e => { console.warn('[tts]', e.message); return null; });
  if (!audio) return send(res, 502, { error: 'Chirp 3 failed', fallback: 'browser speechSynthesis' });
  res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, max-age=3600', 'X-Voice': `Chirp 3 HD ${CHIRP_LOCALES[l] ? CHIRP_LOCALES[l] : 'en-IN (fallback)'}` });
  res.end(audio);
}
const CHIRP_LOCALES = { en: 'en-IN', hi: 'hi-IN', ta: 'ta-IN', te: 'te-IN', bn: 'bn-IN', mr: 'mr-IN', kn: 'kn-IN', ml: 'ml-IN' };
export function aiStatus() {
  const s = aiStats();
  return { gemini: s.gemini, chirp: s.chirp, live: s.gemini || s.chirp, model: s.model, voice: 'Chirp 3 HD', voiceLocales: CHIRP_LOCALES, odia: 'no Chirp 3 Odia voice: falls back to en-IN',
    calls: s.calls, ok: s.ok, failed: s.failed, lastMs: s.lastMs, lastModel: s.lastModel, lastError: s.lastError ? 'last call failed' : null,
    label: s.gemini ? `AI live · Gemini 3 Flash${s.chirp ? ' · Chirp 3' : ''}` : 'AI offline · rules engine' };
}

function send(res, code, obj, extra = {}) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }); res.end(JSON.stringify(obj)); }
// Pretty routes. "/" is now the role chooser; the multi-pane presenter view moved to /demo (aliases /stage, /control).
const PAGES = { '/': '/index.html', '/demo': '/demo.html', '/stage': '/demo.html', '/control': '/demo.html' };
/** Server-side role check for an action. Returns true if the response was already sent (refused). */
function refuse(req, res, role) { const r = auth.need(req, role); if (r) { send(res, r.code, { error: r.error, needRole: role }); return true; } return false; }
async function body(req) { let s = ''; for await (const c of req) s += c; try { return s ? JSON.parse(s) : {}; } catch { return {}; } }

function config() {
  return {
    corridor: { name: 'NH-16 Khordha - Bhubaneswar - Cuttack, Odisha', center: [20.33, 85.80], zoom: 11 },
    scenarios: SCENARIOS.map(({ truth, ...s }) => s),
    hospitals: HOSPITALS, osmHospitalCount: OSM.count,
    volunteers: VOLUNTEERS.map(v => ({ id: v.id, first: v.name.split(' ')[0], role: v.role, lat: v.lat, lon: v.lon, lang: v.lang })),
    ambulances: AMBULANCES,
    engines: {
      extraction: llmAvailable() ? `Gemini (${GEMINI_MODEL}, Vertex AI) after an instant offline rules pass` : 'offline multilingual rules (AI offline)',
      translation: { bhashini: 'Bhashini', gemini: `Gemini (${GEMINI_MODEL})`, none: 'offline phrasebook only (no key)', offline: 'offline phrasebook only (OFFLINE=1)' }[translatorAvailable()],
      routing: CONFIG.offline ? 'cached OSRM (OFFLINE=1)' : `OSRM live (${CONFIG.osrmUrl}) with cache fallback`, speech: voiceReady() ? 'Chirp 3 HD (Google Cloud TTS), browser voice fallback' : 'browser Web Speech API',
    },
    simSpeed: CONFIG.simSpeed, pickupMin: CONFIG.pickupMin, didoMin: CONFIG.didoMin, alertRadiusM: CONFIG.alertRadiusM,
    langs: PB.langs, ui: PB.ui, triage: { WEIGHTS, THRESHOLDS },
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/events') {
      // One stream per page. ?roles=a,b,c multiplexes several role feeds on ONE connection (presenter view);
      // ?role=x is kept for old links. Browsers allow only 6 HTTP/1.1 connections per host, so never one per pane.
      const asked = (url.searchParams.get('roles') || url.searchParams.get('role') || '').split(',').map(x => x.trim()).filter(x => ROLES.includes(x));
      return bus.addClient(req, res, asked.length ? [...new Set(asked)] : ['control']);
    }
    if (p.startsWith('/api/')) {
      if (req.method === 'GET') {
        if (p === '/api/config') return send(res, 200, config());
        // Google Maps browser key: public by design, restricted by HTTP referrer in the Cloud console. Empty = OSM tiles.
        if (p === '/api/maps') return send(res, 200, { key: process.env.GOOGLE_MAPS_BROWSER_KEY || '' });
        if (p === '/api/osm-hospitals') return send(res, 200, OSM);
        if (p === '/api/nh16') return send(res, 200, NH16);
        if (p === '/api/metrics') return send(res, 200, { routeStats, cache: cacheInfo(), roles: bus.rolesOnline(), messages: bus.messagesSent(), incidents: [...incidents.values()].map(i => ({ id: i.id, metrics: i.metrics })) });
        if (p === '/api/incidents') return send(res, 200, [...incidents.values()].map(i => ({ id: i.id, place: i.place, status: i.status, severity: i.triage?.label })));
        if (p === '/api/audit') { if (refuse(req, res, 'dm')) return; return send(res, 200, auditLog); }
        if (p === '/api/me') { const se = auth.sessionFrom(req); return send(res, 200, se ? { signedIn: true, username: se.username, name: se.name, roles: se.roles } : { signedIn: false, roles: [] }); }
        if (p === '/api/ai/status') return send(res, 200, aiStatus());
        if (p === '/api/tts') return tts(req, res, url.searchParams.get('text'), url.searchParams.get('lang'));
        if (p === '/api/streams') return send(res, 200, { streams: bus.clientCount(), roles: bus.rolesOnline() });
        if (p.startsWith('/api/crash/') && await crashRoute(req, res, p, {}, send, refuse)) return;   // Raahat ride mode (rider token)
        if (p === '/api/place') { const pl = await placeName(url.searchParams.get('lat'), url.searchParams.get('lon')); return send(res, pl ? 200 : 400, pl || { error: 'lat and lon required' }); }
      }
      if (req.method === 'POST') {
        const b = await body(req);
        if (p.startsWith('/api/crash') && await crashRoute(req, res, p, b, send, refuse)) return;   // Raahat ride mode: no sign-in (the rider is the patient), rate-limited
        if (p === '/api/tts') return tts(req, res, b.text, b.lang);
        if (p === '/api/otp/request') { const r = auth.requestOtp(b.phone); return send(res, r.code, r.body); }
        if (p === '/api/otp/verify') {
          const r = auth.verifyOtp(b.phone, b.code);
          if (r.code !== 200) return send(res, r.code, r.body);
          return send(res, 200, { ok: true, username: r.session.username, name: r.session.name, roles: r.session.roles }, { 'Set-Cookie': auth.cookieFor(r.token) });
        }
        if (p === '/api/logout') { auth.logout(req); return send(res, 200, { ok: true }, { 'Set-Cookie': auth.clearCookie }); }
        if (p === '/api/trigger') {
          let { lat, lon } = b;
          const sc = b.scenarioId ? SCENARIOS.find(s => s.id === b.scenarioId) : null;
          if (sc && (lat == null || lon == null)) { lat = sc.lat; lon = sc.lon; }
          if (lat == null || lon == null) return send(res, 400, { error: 'lat/lon or scenarioId required' });
          const ph = checkPhotos(b.photos);
          if (ph.error) return send(res, ph.code, { error: ph.error });
          const inc = await trigger({ ...b, lat, lon, place: b.place || sc?.place, photos: ph.photos });
          return send(res, 200, { id: inc.id, metrics: inc.metrics, triage: inc.triage.label, hospital: inc.hospital?.chosen?.short || null });
        }
        if (p === '/api/volunteer') { if (refuse(req, res, 'volunteer')) return; const inc = volunteerAction(b.incidentId, b.vid, b.action, 'volunteer phone'); return send(res, inc ? 200 : 404, { ok: Boolean(inc) }); }
        if (p === '/api/prealert') { if (refuse(req, res, 'hospital')) return; const inc = await respondPreAlert(b.incidentId, b.action, 'ED charge nurse'); return send(res, inc ? 200 : 404, { ok: Boolean(inc) }); }
        if (p === '/api/message') { if (b.from === 'desk' && refuse(req, res, 'desk')) return; if (b.from === 'volunteer' && refuse(req, res, 'volunteer')) return; const m = await postMessage(b); return send(res, m ? 200 : 404, m || { error: 'no incident' }); }
        if (p === '/api/unseal') {
          if (refuse(req, res, 'dm')) return;   // server-side role check (Codex lead #2): only a DM session may unseal
          try {
            const r = unseal(b.code, { by: `District office (demo account ${auth.sessionFrom(req).username})`, reason: b.reason });
            const inc = incidents.get(r.audit.incidentId);
            const h = inc?.helpers.find(x => x.code === b.code); if (h) h.unsealed = true;
            if (inc) bus.publish('dmcase', viewDM(inc), { to: ['dm'] });
            return send(res, 200, r);   // identity goes ONLY to the DM screen that asked (in a pilot: authenticated DM officer)
          } catch (e) { return send(res, 400, { error: e.message }); }
        }
        if (p === '/api/claim') { if (refuse(req, res, 'dm')) return;
          const inc = incidents.get(b.incidentId);
          if (!inc?.claim) return send(res, 404, { error: 'no claim' });
          inc.claim.status = b.action === 'approve' ? 'approved by District Level Appraisal Committee (demo)' : 'returned for clarification (demo)';
          bus.publish('dmcase', viewDM(inc), { to: ['dm'] });
          return send(res, 200, { ok: true });
        }
        if (p === '/api/ack') {
          const a = bus.ack(b.seq, b.role);
          if (a && a.incidentId) {
            const inc = incidents.get(a.incidentId);
            if (inc && inc.metrics && !(inc.metrics.screens || {})[b.role] && ['incident', 'prealert', 'witness', 'volunteer', 'dmcase'].includes(a.type)) {
              inc.metrics.screens = { ...(inc.metrics.screens || {}), [b.role]: +(performance.now() - inc.t0).toFixed(1) };
              bus.publish('metrics', { id: inc.id, metrics: inc.metrics }, { to: ['desk', 'control'], record: false });
            }
          }
          return send(res, 200, { ok: true });
        }
        if (p === '/api/sim') { if (b.speed > 0 && b.speed <= 120) CONFIG.simSpeed = Number(b.speed); return send(res, 200, { simSpeed: CONFIG.simSpeed }); }
        if (p === '/api/reset') { resetAll(); bus.clearHistory(); bus.publish('reset', {}, { record: false }); return send(res, 200, { ok: true }); }
      }
      return send(res, 404, { error: 'not found' });
    }
    // static files; pretty routes: /witness -> witness.html
    let file = PAGES[p] || p;
    if (!path.extname(file)) file += '.html';
    const fp = path.normalize(path.join(PUB, file));
    if (!fp.startsWith(PUB)) return send(res, 403, { error: 'forbidden' });
    const st = await stat(fp).catch(() => null);
    if (!st || !st.isFile()) return send(res, 404, { error: 'not found' });
    const headers = { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream', 'Cache-Control': 'no-cache' };
    if (file === '/sw.js') headers['Service-Worker-Allowed'] = '/';   // the service worker controls the whole origin
    res.writeHead(200, headers);
    res.end(await readFile(fp));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, { error: e.message });
  }
});

export { server };
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) server.listen(CONFIG.port, () => {
  const c = config();
  console.log(`\n  Raahat (demo) - http://localhost:${CONFIG.port}`);
  console.log(`  Role chooser: http://localhost:${CONFIG.port}/   Presenter view (all 5 screens): http://localhost:${CONFIG.port}/demo`);
  console.log(`  Demo sign-in (not production auth): mobile + OTP. Numbers: ${auth.demoNumbers().map(a => `${a.phone} ${a.username}`).join(', ')}. ${auth.OTP_DEMO_SHOW_CODE ? 'No SMS is sent; the code is shown on screen.' : 'OTP_DEMO_SHOW_CODE=0: codes are not shown.'}`);
  console.log(`  Screens: /witness  /volunteer  /desk  /hospital  /dm`);
  console.log(`  Extraction : ${c.engines.extraction}`);
  console.log(`  Translation: ${c.engines.translation}`);
  console.log(`  AI         : ${aiStatus().label}`);
  console.log(`  Routing    : ${c.engines.routing} | cache: ${cacheInfo().tables} tables, ${cacheInfo().routes} routes`);
  console.log(`  Simulated  : volunteers, 108 link & movement, hospital acceptance (sim speed x${CONFIG.simSpeed})\n`);
});
