// Shared client helpers: realtime channel (SSE + ack), config, DOM helpers, Leaflet map factory.
export const qs = new URLSearchParams(location.search);
if (qs.get('embed')) document.documentElement.classList.add('embed');

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(r => r.json());
export const get = (url) => fetch(url).then(r => r.json());
export const fmtTime = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
export const sevClass = (cat) => ({ critical: 'crit', serious: 'ser', moderate: 'mod', minor: 'ok', none: '' }[cat] || '');

let configPromise = null;
export const config = () => (configPromise ||= get('/api/config'));

/** Connect to the local realtime channel. handlers: { type: fn(data, msg) }. Every live message is acknowledged
 *  so the server can measure trigger -> screen delivery latency.
 *  At most ONE stream per page: inside the presenter view (/demo) the pane subscribes to the parent page's hub
 *  (one multiplexed stream for all panes); a standalone page opens one stream of its own. */
export function connect(role, handlers) {
  const deliver = (msg) => {
    if (!msg.replay && msg.seq && msg.type !== 'presence' && msg.type !== 'metrics') post('/api/ack', { seq: msg.seq, role }).catch(() => {});
    const fn = handlers[msg.type] || handlers['*'];
    if (fn) try { fn(msg.data, msg); } catch (e) { console.error(e); }
  };
  const hub = parentHub();
  if (hub) return hub.subscribe(role, deliver, setConn);
  const es = new EventSource(`/events?role=${role}`);
  es.onmessage = (ev) => { let msg; try { msg = JSON.parse(ev.data); } catch { return; } deliver(msg); };
  es.onerror = () => setConn(false);
  es.onopen = () => setConn(true);
  return () => es.close();
}
function parentHub() { try { if (window.parent !== window && window.parent.__ghrHub) return window.parent.__ghrHub; } catch {} return null; }
function setConn(ok) { const el = document.getElementById('conn'); if (el) { el.className = ok ? 'conn on' : 'conn'; el.title = ok ? 'Live channel connected' : 'Disconnected: retrying'; el.setAttribute('aria-label', el.title); } }

// ------------------------------------------------------------------ demo role sign-in (server-enforced; not production auth)
export const ROLE_LABEL = { volunteer: 'Volunteer', desk: '108 desk', hospital: 'Hospital', dm: 'District office' };
export const me = () => fetch('/api/me', { cache: 'no-store' }).then(r => r.json()).catch(() => ({ signedIn: false, roles: [] }));

/** Demo numbers (fictional, no SMS is sent). The presenter number opens every role screen. */
export const DEMO_NUMBERS = [
  { phone: '9999900000', label: 'Presenter (all roles)', roles: ['volunteer', 'desk', 'hospital', 'dm'] },
  { phone: '9999900001', label: 'Volunteer demo', roles: ['volunteer'] },
  { phone: '9999900002', label: '108 desk demo', roles: ['desk'] },
  { phone: '9999900003', label: 'Hospital demo', roles: ['hospital'] },
  { phone: '9999900004', label: 'District office demo', roles: ['dm'] },
];
const pretty = (d) => `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
const postJSON = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async r => ({ status: r.status, ok: r.ok, j: await r.json().catch(() => ({})) }));

/** Resolve with the session once this page's role (or every role in an array) is signed in.
 *  Sign-in is mobile number + one-time code. Shows the sign-in panel until then.
 *  opts.prefill: a 10-digit demo number to fill and send at once (presenter bar). */
export async function signInGate(role, opts = {}) {
  const need = Array.isArray(role) ? role : [role];
  const label = need.length > 1 ? 'presenter view' : (ROLE_LABEL[need[0]] || need[0]);
  const ok = (x) => need.every(r => (x.roles || []).includes(r));
  const s = await me();
  if (s.signedIn && ok(s)) { paintWho(s); return s; }
  document.querySelector('.gate')?.remove();
  const chips = DEMO_NUMBERS.filter(n => need.every(r => n.roles.includes(r)));
  return new Promise((resolve) => {
    const box = h('div', { class: 'gate', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gateTitle' });
    box.innerHTML = `<div class="gate-card">
      <div class="eyebrow">${esc(label)} · sign in</div>
      <h1 id="gateTitle">Sign in to the ${esc(label)}</h1>
      <span class="tag sim">DEMO SIGN-IN, NOT PRODUCTION AUTH</span>
      <form class="otp-step" id="stepPhone" autocomplete="on">
        <label for="otpPhone">Mobile number</label>
        <div class="otp-phone"><span class="otp-cc">+91</span><input id="otpPhone" name="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="14" placeholder="98765 43210" required></div>
        <div class="otp-chips" aria-label="Demo numbers">${chips.map(n => `<button type="button" class="chip" data-phone="${n.phone}">${esc(n.label)}</button>`).join('')}</div>
        <div class="gate-err" role="alert"></div>
        <button class="btn primary big" id="otpSend" type="submit">Send OTP</button>
      </form>
      <form class="otp-step hidden" id="stepCode" autocomplete="on">
        <div class="otp-demo" role="status"></div>
        <label for="otpCode" id="codeLabel">Enter the 6-digit code</label>
        <input id="otpCode" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="••••••" required>
        <div class="gate-err" role="alert"></div>
        <button class="btn primary big" id="otpVerify" type="submit">Verify</button>
        <div class="otp-links"><button type="button" class="linkbtn" id="otpResend" disabled>Resend in 30 s</button><button type="button" class="linkbtn" id="otpChange">Change number</button></div>
      </form>
      <p class="fine">Fictional demo numbers: no SMS is sent, so the code is shown here. Witnesses never sign in.</p>
      ${need.length > 1 ? '' : '<a class="fine" href="/">Back to the role chooser</a>'}
    </div>`;
    document.body.append(box);
    const $b = (sel) => box.querySelector(sel);
    const fp = $b('#stepPhone'), fc = $b('#stepCode'), phoneIn = $b('#otpPhone'), codeIn = $b('#otpCode'), resend = $b('#otpResend');
    let phone = '', timer = 0;
    const err = (form, msg) => { form.querySelector('.gate-err').textContent = msg || ''; };
    const countdown = (n) => {
      clearInterval(timer); resend.disabled = true; resend.textContent = `Resend in ${n} s`;
      timer = setInterval(() => { n--; if (n <= 0) { clearInterval(timer); resend.disabled = false; resend.textContent = 'Resend OTP'; } else resend.textContent = `Resend in ${n} s`; }, 1000);
    };
    const send = async () => {
      const digits = phoneIn.value.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
      if (!/^[6-9]\d{9}$/.test(digits)) { err(fp, 'Enter a 10-digit mobile number.'); phoneIn.focus(); return; }
      $b('#otpSend').disabled = true;
      const r = await postJSON('/api/otp/request', { phone: digits });
      $b('#otpSend').disabled = false;
      if (!r.ok) { err(fp, r.j.error || 'Could not send the code.'); if (!fc.classList.contains('hidden')) err(fc, r.j.error); return; }
      phone = digits; err(fp); err(fc);
      fp.classList.add('hidden'); fc.classList.remove('hidden');
      $b('#codeLabel').textContent = `Enter the 6-digit code sent to ${pretty(digits)}`;
      $b('.otp-demo').innerHTML = r.j.demoCode
        ? `<b>Demo: no SMS is sent.</b> Your code is <span class="otp-code">${esc(r.j.demoCode)}</span>`
        : 'We sent a code by SMS.';
      codeIn.value = ''; codeIn.focus(); countdown(r.j.resendIn || 30);
    };
    const verify = async () => {
      const code = codeIn.value.replace(/\D/g, '');
      if (code.length !== 6) { err(fc, 'The code has 6 digits.'); return; }
      $b('#otpVerify').disabled = true;
      const r = await postJSON('/api/otp/verify', { phone, code });
      $b('#otpVerify').disabled = false;
      if (r.status === 401) { err(fc, `Wrong code. ${r.j.triesLeft} ${r.j.triesLeft === 1 ? 'try' : 'tries'} left.`); codeIn.select(); return; }
      if (!r.ok) { err(fc, r.j.error || 'Sign-in failed.'); return; }
      if (!ok(r.j)) { err(fc, `${pretty(phone)} cannot open the ${label}.`); return; }
      clearInterval(timer); box.remove(); paintWho(r.j); resolve(r.j);
    };
    fp.onsubmit = (e) => { e.preventDefault(); send(); };
    fc.onsubmit = (e) => { e.preventDefault(); verify(); };
    codeIn.oninput = () => { codeIn.value = codeIn.value.replace(/\D/g, '').slice(0, 6); if (codeIn.value.length === 6) verify(); };
    resend.onclick = () => send();
    $b('#otpChange').onclick = () => { clearInterval(timer); fc.classList.add('hidden'); fp.classList.remove('hidden'); phoneIn.focus(); };
    box.querySelectorAll('.chip[data-phone]').forEach(c => c.onclick = () => { phoneIn.value = pretty(c.dataset.phone).slice(4); err(fp); phoneIn.focus(); });
    if (opts.prefill) { phoneIn.value = pretty(opts.prefill).slice(4); send(); } else phoneIn.focus();
  });
}
function paintWho(s) { const el = document.getElementById('who'); if (el) el.textContent = `Signed in as ${s.username} (demo)`; }
export async function signOut() { await post('/api/logout'); location.reload(); }
/** POST an action that needs a role. On 403 the sign-in panel comes back. */
export async function act(role, url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 403) { await signInGate(role); return act(role, url, body); }
  return j;
}

// ------------------------------------------------------------------ small inline SVG icons (no emoji)
const P = {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  speaker: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  send: '<path d="M4 12l16-8-6 16-2-6-8-2z"/>',
  play: '<path d="M7 5l12 7-12 7V5z"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11V4.5a1.5 1.5 0 0 1 3 0V12M14 11.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5A6.5 6.5 0 0 1 4 15.5l-1-3a1.5 1.5 0 0 1 2.6-1.4L8 14"/>',
};
export const svg = (name, size = 20, stroke = 'currentColor', w = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

export function startClock(el) { const tick = () => { el.textContent = new Date().toLocaleTimeString('en-IN', { hour12: false }); }; tick(); setInterval(tick, 1000); }

// ------------------------------------------------------------------ map
// Base map: Google Maps (Map Tiles API, 2D roadmap tiles, styled per theme) when the server has a browser key and
// Google accepts this origin; otherwise standard OpenStreetMap tiles (light, attributed use; dark look is a CSS filter).
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const G_DARK = [
  { stylers: [{ saturation: -55 }] },
  { elementType: 'geometry', stylers: [{ color: '#111821' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9aa6b2' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0c1117' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2a3644' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#45566a' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a2a3d' }] },
  { featureType: 'poi.medical', elementType: 'geometry', stylers: [{ color: '#4a1f28' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];
const gSessions = {};
function googleTiles(theme) {
  return (gSessions[theme] ||= (async () => {
    const { key } = await get('/api/maps');
    if (!key) return null;
    const r = await fetch(`https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(key)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mapType: 'roadmap', language: 'en-IN', region: 'IN', scale: 'scaleFactor2x', highDpi: true, styles: theme === 'dark' ? G_DARK : [] }),
    });
    const j = await r.json();
    if (!r.ok || !j.session) throw new Error(j?.error?.message || 'no session');
    return `https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${j.session}&key=${encodeURIComponent(key)}`;
  })().catch(e => { console.info('Google map tiles unavailable on this origin, using OpenStreetMap:', e.message); return null; }));
}
let nhCache = null;
export async function makeMap(el, { theme = 'dark', center = [20.33, 85.8], zoom = 11, nh16 = true, zoomControl = true } = {}) {
  const map = L.map(el, { zoomControl, attributionControl: true, preferCanvas: false }).setView(center, zoom);
  const gUrl = await googleTiles(theme);
  if (gUrl) {
    L.tileLayer(gUrl, { maxZoom: 20, tileSize: 256, className: 'tiles-google', attribution: 'Map data &copy;2026 Google' }).addTo(map);
    el.classList.add('gmap');
  } else {
    L.tileLayer(TILE_URL, { maxZoom: 19, className: theme === 'dark' ? 'tiles-dark' : 'tiles-light', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
  }
  if (nh16) {
    nhCache ||= get('/api/nh16');
    const nh = await nhCache;
    // drawn from real OSM geometry, so the road is visible even when map tiles cannot load (offline)
    const g = L.layerGroup().addTo(map);
    for (const w of nh.ways) L.polyline(w.geom, { color: theme === 'dark' ? '#f59e0b' : '#d97706', weight: 2.2, opacity: gUrl ? .35 : .55, interactive: false }).addTo(g);
  }
  return map;
}
export const icon = (html, cls = '', size = [22, 22]) => L.divIcon({ html, className: cls, iconSize: size, iconAnchor: [size[0] / 2, size[1] / 2] });

export function hospitalMarker(hosp, { chosen = false } = {}) {
  const lvl = hosp.trauma || 'none';
  const label = lvl === 'none' ? '+' : lvl.replace('L', '');
  return L.marker([hosp.lat, hosp.lon], { icon: icon(`<div class="hmark ${lvl}${chosen ? ' chosen' : ''}">${label}</div>`, '', lvl === 'none' ? [16, 16] : [22, 22]), zIndexOffset: chosen ? 900 : 100 })
    .bindTooltip(`${hosp.short || hosp.name} · ${lvl === 'none' ? 'clinic / nursing home' : 'Trauma ' + lvl} (assumed)`, { className: 'gh', direction: 'top', offset: [0, -10] });
}

/** Animate a marker along a polyline over durationMs. */
export function animateAlong(marker, coords, durationMs) {
  if (!coords || coords.length < 2) return;
  const segs = []; let total = 0;
  for (let i = 1; i < coords.length; i++) { const d = Math.hypot(coords[i][0] - coords[i - 1][0], coords[i][1] - coords[i - 1][1]); segs.push(d); total += d; }
  const t0 = performance.now();
  const step = (now) => {
    const f = Math.min(1, (now - t0) / durationMs);
    let target = f * total, i = 0;
    while (i < segs.length && target > segs[i]) { target -= segs[i]; i++; }
    if (i >= segs.length) { marker.setLatLng(coords[coords.length - 1]); return; }
    const a = coords[i], b = coords[i + 1], r = segs[i] ? target / segs[i] : 0;
    marker.setLatLng([a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r]);
    if (f < 1) marker._anim = requestAnimationFrame(step);
  };
  cancelAnimationFrame(marker._anim);
  marker._anim = requestAnimationFrame(step);
}

// ------------------------------------------------------------------ AI marks: Gemini / Chirp 3 status and the 4-point star
let aiPromise = null, aiKnown = null;
/** GET /api/ai/status once per page: { gemini, chirp, label, model, ... } */
export const aiStatus = () => (aiPromise ||= get('/api/ai/status').catch(() => ({ gemini: false, chirp: false, label: 'AI offline · rules engine' })).then(s => (aiKnown = s)));
export const aiStar = (size = 13) => `<svg class="ai-star" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5c.6 5.6 4.9 9.9 10.5 10.5-5.6.6-9.9 4.9-10.5 10.5C11.4 16.9 7.1 12.6 1.5 12 7.1 11.4 11.4 7.1 12 1.5z"/></svg>`;
/** Small "star + label" chip for an AI-produced element. twinkle only on responder screens (never the witness pre-send screen). */
export const aiTag = (label = 'Gemini', { twinkle = false, title = '' } = {}) => `<span class="ai-tag${twinkle ? ' twinkle' : ''}"${title ? ` title="${esc(title)}"` : ''}>${aiStar(12)}${esc(label)}</span>`;
/** Header pill: "AI live · Gemini 3 Flash · Chirp 3", grey "AI offline · rules engine" when unavailable. */
export async function mountAiPill(el, { twinkle = true } = {}) {
  if (!el) return;
  const s = await aiStatus();
  el.className = `ai-pill${s.gemini ? '' : ' off'}${s.gemini && twinkle ? ' twinkle' : ''}`;
  el.innerHTML = `${aiStar(14)}${esc(s.label)}`;
  el.title = s.gemini ? `Facts, translation and summaries: ${s.model} on Vertex AI. Voice: Google Chirp 3 HD. The rules engine answers first and stays the fallback.` : 'Gemini is not configured or AI_OFFLINE=1: the offline rules engine and browser voice are used.';
}

// ------------------------------------------------------------------ speech: Chirp 3 HD via /api/tts, browser Web Speech API as fallback
export const LOCALE = { hi: 'hi-IN', or: 'or-IN', bn: 'bn-IN', ta: 'ta-IN', te: 'te-IN', en: 'en-IN' };
/** Languages with a Chirp 3 HD voice. Odia has none: Chirp reads the English text in en-IN instead. */
export const CHIRP_LANGS = ['en', 'hi', 'ta', 'te', 'bn', 'mr', 'kn', 'ml'];
let chirpAudio = null;
let chirpRun = 0;
/** Split text into sentence chunks under max characters (the server cap is 400). Long sentences split at commas, then spaces. */
export function ttsChunks(text, max = 380) {
  const out = [];
  const push = (part) => {
    part = part.trim(); if (!part) return;
    if (part.length <= max) { out.push(part); return; }
    const sub = part.split(/(?<=[,;:\u0964])\s+/);
    if (sub.length > 1) { let buf = ''; for (const p of sub) { if ((buf + ' ' + p).trim().length > max) { if (buf) push(buf); buf = p; } else buf = (buf + ' ' + p).trim(); } if (buf) push(buf); return; }
    let i = part.lastIndexOf(' ', max); if (i < max / 2) i = max;
    out.push(part.slice(0, i).trim()); push(part.slice(i));
  };
  const sentences = String(text || '').match(/[^.!?\u0964]+[.!?\u0964]*\s*/g) || [String(text || '')];
  let buf = '';
  for (const s of sentences) {
    if ((buf + s).trim().length > max) { if (buf) push(buf); buf = s; } else buf += s;
  }
  push(buf);
  return out.length ? out : [''];
}
/**
 * Speak text. Uses Google Chirp 3 HD through the server when it is configured, otherwise the browser voice.
 * opts.en: English text to read when the language has no Chirp voice (Odia). opts.onNote(msg): UI note callback.
 * Returns true if something will be spoken.
 */
export function speak(text, lang, opts = {}) {
  const base = String(lang || 'en').split('-')[0];
  const chirpLang = CHIRP_LANGS.includes(base) ? base : (opts.en ? 'en' : null);
  const chirpText = CHIRP_LANGS.includes(base) ? text : opts.en;
  if (aiPromise && (!aiKnown || aiKnown.chirp) && chirpLang && chirpText) {
    stopSpeaking();
    const fallback = () => browserSpeak(text, lang);
    aiStatus().then(async (s) => {
      if (!s.chirp) return fallback();
      // /api/tts caps text at 400 characters, so long text is read as sentence chunks under 380, one after another.
      const run = ++chirpRun;
      const fetchChunk = (t) => fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: t, lang: chirpLang }) })
        .then(async (r) => (r.ok && (r.headers.get('content-type') || '').startsWith('audio/')) ? URL.createObjectURL(await r.blob()) : null);
      try {
        const chunks = ttsChunks(chirpText);
        let next = fetchChunk(chunks[0]);
        for (let i = 0; i < chunks.length; i++) {
          const url = await next;
          if (run !== chirpRun) { if (url) URL.revokeObjectURL(url); return; }
          if (!url) { if (i === 0) fallback(); return; }
          next = i + 1 < chunks.length ? fetchChunk(chunks[i + 1]) : null;
          chirpAudio = new Audio(url);
          const done = new Promise((res) => { chirpAudio.onended = res; chirpAudio.onerror = res; chirpAudio.onpause = res; });
          await chirpAudio.play();
          if (i === 0 && chirpLang !== base && opts.onNote) opts.onNote('No Chirp 3 voice for Odia yet: reading the English text in an Indian-English voice (en-IN).');
          await done;
          URL.revokeObjectURL(url);
          if (run !== chirpRun) return;
        }
      } catch { if (run === chirpRun) fallback(); }
    });
    return true;
  }
  return browserSpeak(text, lang);
}
function browserSpeak(text, lang) {
  if (!('speechSynthesis' in window)) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LOCALE[lang] || 'en-IN';
  const v = speechSynthesis.getVoices().find(v => v.lang === u.lang) || speechSynthesis.getVoices().find(v => v.lang.startsWith(u.lang.slice(0, 2)));
  if (v) u.voice = v;
  u.rate = 0.95;
  speechSynthesis.speak(u);
  return Boolean(v) || u.lang === 'en-IN';
}
export function recognizer(lang) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  const r = new SR();
  r.lang = LOCALE[lang] || 'hi-IN'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
  return r;
}

// ------------------------------------------------------------------ preferences, language and voice (phone screens)
// English is the default everywhere. Each phone screen remembers its own language and voice choice in localStorage.
export const LANG_NAMES_EN = { en: 'English', hi: 'Hindi', or: 'Odia', bn: 'Bengali', ta: 'Tamil', te: 'Telugu' };
export const langName = (code) => LANG_NAMES_EN[String(code || '').split('-')[0]] || code;
/** Human label for a source-language code such as "hi-Latn" (Hindi written in Latin script). */
export const srcLangLabel = (code) => { const c = String(code || ''); return c.endsWith('-Latn') ? `${langName(c)} (Latin script)` : langName(c); };
export function pref(key, fallback) { try { const v = localStorage.getItem('ghr.' + key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; } }
export function setPref(key, value) { try { localStorage.setItem('ghr.' + key, JSON.stringify(value)); } catch {} }

/** Fill a <select> with English + every phrasebook language. Option text shows the English name and the native name. */
export function fillLangSelect(sel, langs, value) {
  sel.innerHTML = '';
  for (const [k, native] of Object.entries(langs)) {
    const o = document.createElement('option');
    o.value = k; o.textContent = k === 'en' ? 'English' : `${LANG_NAMES_EN[k] || k} · ${native}`; o.selected = k === value;
    sel.append(o);
  }
}

/** Is a speech voice installed for this language? (voices load asynchronously in Chrome) */
export function hasVoice(lang) {
  if (!('speechSynthesis' in window)) return false;
  const want = LOCALE[lang] || 'en-IN';
  const vs = speechSynthesis.getVoices();
  return vs.some(v => v.lang === want || v.lang.replace('_', '-').startsWith(want.slice(0, 2)));
}
export function stopSpeaking() { chirpRun++; if (chirpAudio) { try { chirpAudio.pause(); } catch {} chirpAudio = null; } if ('speechSynthesis' in window) speechSynthesis.cancel(); }

// ------------------------------------------------------------------ installable app (PWA)
export function registerSW() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(e => console.warn('[sw] not registered:', e.message));
}
// registerSW() is not called yet: public/sw.js and the manifest icons are not built (see UI-CHANGES.md).


// ------------------------------------------------------------------ light / dark theme (Raahat)
// Each page's <head> sets data-theme before paint (saved choice, else prefers-color-scheme). initTheme() wires the
// sun/moon button: pass the button (or nothing to use #themeBtn). Choice saved in localStorage 'raahat.theme'.
export function currentTheme() { return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'; }
export function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('raahat.theme', t); } catch {}
  document.dispatchEvent(new CustomEvent('raahat:theme', { detail: t }));
  for (const b of document.querySelectorAll('.theme-btn')) paintThemeBtn(b);
}
function paintThemeBtn(b) {
  const t = currentTheme();
  b.innerHTML = svg(t === 'dark' ? 'sun' : 'moon', 20);
  b.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  b.title = b.getAttribute('aria-label');
}
export function initTheme(btn = document.getElementById('themeBtn')) {
  if (!document.documentElement.dataset.theme) {
    let t = null; try { t = localStorage.getItem('raahat.theme'); } catch {}
    document.documentElement.dataset.theme = t || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  }
  if (!window.__raahatThemeSync) { window.__raahatThemeSync = true; addEventListener('storage', (e) => { if (e.key === 'raahat.theme' && e.newValue) { document.documentElement.dataset.theme = e.newValue; for (const b of document.querySelectorAll('.theme-btn')) paintThemeBtn(b); document.dispatchEvent(new CustomEvent('raahat:theme', { detail: e.newValue })); } }); }
  if (btn) { btn.classList.add('theme-btn'); paintThemeBtn(btn); btn.onclick = () => setTheme(currentTheme() === 'dark' ? 'light' : 'dark'); }
  return currentTheme();
}
