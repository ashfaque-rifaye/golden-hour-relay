// Raahat ride mode. The rider's own phone (and watch) notices a crash or a hard fall, asks "Are you okay?",
// and if nobody answers, sends the location and live signals to the nearest hospital that can treat them.
// No network? The alert is saved on the phone, an SMS is ready, and nearby Raahat phones pass it on (shown as a demo).
// Everything the rider types stays in localStorage on this phone until an alert is actually sent.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('raahat.' + k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { if (v == null) localStorage.removeItem('raahat.' + k); else localStorage.setItem('raahat.' + k, JSON.stringify(v)); } catch {} },
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------------ theme
$('#themeBtn').onclick = () => {   // fallback until common.js initTheme() takes over the button
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next; try { localStorage.setItem('raahat.theme', next); } catch {}
};
import('/js/common.js').then(m => { if (typeof m.initTheme === 'function') { try { m.initTheme(document.getElementById('themeBtn')); } catch {} } }).catch(() => {});

function toast(text, ms = 3600) { const t = $('#toast'); t.textContent = text; t.classList.remove('hidden'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), ms); }

// ------------------------------------------------------------------ contacts and health notes
const DEMO_CONTACTS = [{ name: 'Maa', phone: '+91 99999 10001' }, { name: 'Rahul (brother)', phone: '+91 99999 10002' }];
let contacts = store.get('contacts', null);
if (!Array.isArray(contacts)) { contacts = DEMO_CONTACTS; store.set('contacts', contacts); }
let editing = -1;
function renderContacts() {
  $('#contacts').innerHTML = contacts.map((c, i) => `<li><span class="rr-av" aria-hidden="true">${esc((c.name || '?').trim()[0] || '?')}</span><div><b>${esc(c.name)}</b><span>${esc(c.phone)}</span></div>
    <button class="rr-link" type="button" data-edit="${i}" aria-label="Edit ${esc(c.name)}">Edit</button><button class="rr-link" type="button" data-del="${i}" aria-label="Remove ${esc(c.name)}">Remove</button></li>`).join('')
    || '<li class="rr-empty">Nobody yet. Add someone you would want to know.</li>';
  $('#addContact').classList.toggle('hidden', contacts.length >= 3 || !$('#contactForm').classList.contains('hidden'));
  for (const b of document.querySelectorAll('[data-del]')) b.onclick = () => { contacts.splice(+b.dataset.del, 1); store.set('contacts', contacts); renderContacts(); };
  for (const b of document.querySelectorAll('[data-edit]')) b.onclick = () => openForm(+b.dataset.edit);
}
function openForm(i = -1) {
  editing = i; const c = contacts[i] || { name: '', phone: '' };
  $('#cName').value = c.name; $('#cPhone').value = c.phone;
  $('#contactForm').classList.remove('hidden'); $('#addContact').classList.add('hidden'); $('#cName').focus();
}
$('#addContact').onclick = () => openForm(-1);
$('#cancelContact').onclick = () => { $('#contactForm').classList.add('hidden'); renderContacts(); };
$('#contactForm').onsubmit = (e) => {
  e.preventDefault();
  const c = { name: $('#cName').value.trim().slice(0, 40), phone: $('#cPhone').value.trim().slice(0, 20) };
  if (!c.name || !c.phone) return;
  if (editing >= 0) contacts[editing] = c; else if (contacts.length < 3) contacts.push(c);
  store.set('contacts', contacts); $('#contactForm').classList.add('hidden'); renderContacts();
};
renderContacts();
const health = store.get('health', { bloodGroup: 'B+', allergies: 'Penicillin' });
$('#blood').value = health.bloodGroup || ''; $('#allergies').value = health.allergies || '';
$('#blood').onchange = $('#allergies').oninput = () => store.set('health', { bloodGroup: $('#blood').value, allergies: $('#allergies').value.trim().slice(0, 120) });
store.set('health', { bloodGroup: $('#blood').value, allergies: $('#allergies').value.trim() });

// ------------------------------------------------------------------ the trip (real sensors or the demo trip)
// Demo trip: NH-16 north of Bhubaneswar (Patrapada to Phulnakhara), heading for Cuttack.
const TRIP = [[20.3790, 85.8860], [20.3890, 85.8835], [20.3990, 85.8805], [20.41021, 85.87997], [20.4210, 85.8840], [20.4330, 85.8870]];
const CRASH_SPOT = [20.41021, 85.87997];
const ride = { on: false, demo: false, real: false, speed: 0, dist: 0, t: 0, fix: store.get('lastFix', null), hr: null, battery: null, timer: null };
const path = $('#routePath'), pathLen = path.getTotalLength();
function hav(a, b) { const R = 6371, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r; const x = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
const SEG = TRIP.slice(1).map((p, i) => hav(TRIP[i], p)), TOTAL = SEG.reduce((a, b) => a + b, 0);
function pointAt(km) { let k = km % TOTAL; for (let i = 0; i < SEG.length; i++) { if (k <= SEG[i]) { const f = k / SEG[i], a = TRIP[i], b = TRIP[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; } k -= SEG[i]; } return TRIP[TRIP.length - 1]; }
function setFix(lat, lon, acc, source) { ride.fix = { lat, lon, acc, t: Date.now(), source }; store.set('lastFix', ride.fix); }

function paintRide() {
  $('#moveH').textContent = ride.on ? "You're on the move" : 'Not on the move';
  $('#rideState').textContent = ride.on ? 'Raahat is watching over this ride. If you crash and can\'t answer, we call for help.' : 'Raahat turns on by itself when you start travelling.';
  $('#moveCard').classList.toggle('on', ride.on);
  $('#speed').textContent = Math.round(ride.speed);
  $('#dist').textContent = ride.dist.toFixed(1);
  $('#hr').textContent = ride.hr ?? '--';
  const f = Math.min(1, (ride.dist % TOTAL) / TOTAL), pt = path.getPointAtLength(f * pathLen);
  $('#me').setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
}
function demoTick() {
  ride.t++;
  ride.speed = Math.max(0, 54 + 6 * Math.sin(ride.t / 5) + (Math.random() - .5) * 4);
  ride.dist += ride.speed / 3600 * 6;   // demo trip runs 6x faster than real time so the dot visibly moves
  const [lat, lon] = pointAt(ride.dist); setFix(lat, lon, 8, 'demo');
  ride.hr = Math.round(84 + 4 * Math.sin(ride.t / 7) + Math.random() * 3);
  paintRide();
}
$('#fakeRide').onchange = (e) => {
  ride.demo = e.target.checked; ride.on = ride.demo || ride.real;
  clearInterval(ride.timer); ride.timer = null;
  if (ride.demo) { ride.timer = setInterval(demoTick, 1000); demoTick(); toast('Trip started. Raahat noticed you are moving and turned on by itself.'); }
  else { ride.speed = 0; ride.hr = null; paintRide(); }
};
paintRide();

// Real sensors: geolocation speed turns ride mode on by itself; devicemotion watches for a crash.
let motionOn = false;
$('#sensorBtn').onclick = async () => {
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      const r = await DeviceMotionEvent.requestPermission(); if (r !== 'granted') { toast('Motion access was not allowed, so crash detection stays off.'); return; }
    }
  } catch {}
  if (!motionOn) { addEventListener('devicemotion', onMotion); motionOn = true; }
  if ('geolocation' in navigator) navigator.geolocation.watchPosition((p) => {
    const { latitude, longitude, accuracy, speed } = p.coords; setFix(latitude, longitude, Math.round(accuracy), 'gps');
    if (speed != null && !ride.demo) { ride.speed = speed * 3.6; ride.real = ride.speed > 12; ride.on = ride.real; paintRide(); }
  }, () => toast('Location is off. We will use the last place we knew.'), { enableHighAccuracy: true, maximumAge: 5000 });
  $('#sensorBtn').textContent = 'Motion and location are on';
  $('#sensorNote').textContent = 'Crash detection is on. A hit harder than about 4 g, followed by stillness, starts the check.';
};
// Spike > ~4 g, then about 2 s of near-stillness = possible crash.
const mags = []; let spikeAt = 0, peakG = 0;
function onMotion(e) {
  const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
  const g = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z) / 9.81, now = Date.now();
  mags.push({ g, t: now }); while (mags.length && now - mags[0].t > 3000) mags.shift();
  if (g > 4 && !okOpen) { spikeAt = now; peakG = Math.max(peakG, g); }
  if (spikeAt && now - spikeAt > 2000) {
    const after = mags.filter(m => m.t > spikeAt + 300);
    const still = after.length > 5 && after.every(m => Math.abs(m.g - 1) < 0.35);
    if (still) startCheck('crash', { impactG: +peakG.toFixed(1), real: true });
    spikeAt = 0; peakG = 0;
  }
}

// battery (where the browser offers it)
if (navigator.getBattery) navigator.getBattery().then(b => { const up = () => { ride.battery = Math.round(b.level * 100); }; up(); b.addEventListener('levelchange', up); }).catch(() => {});

// ------------------------------------------------------------------ signal state
let fakeNoSignal = store.get('noSignal', false);
$('#noSignalToggle').checked = fakeNoSignal;
const offline = () => fakeNoSignal || navigator.onLine === false;
function paintNet() { $('#netState').textContent = offline() ? 'No signal' : 'Online'; $('#netState').classList.toggle('off', offline()); }
$('#noSignalToggle').onchange = (e) => { fakeNoSignal = e.target.checked; store.set('noSignal', fakeNoSignal); paintNet(); if (!offline()) flushQueue(); };
addEventListener('online', () => { paintNet(); flushQueue(); });
addEventListener('offline', paintNet);
paintNet();

// ------------------------------------------------------------------ "Are you okay?"
let okOpen = false, okTimer = null, okKind = 'crash', okSignals = {}, audio = null;
const WAIT = 15;
function beep() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain(); o.type = 'sine'; o.frequency.value = 660;
    g.gain.setValueAtTime(0.0001, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.18, audio.currentTime + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.45);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.5);
  } catch {}
}
function startCheck(kind, extra = {}) {
  if (okOpen) return;
  okOpen = true; okKind = kind;
  const speedBefore = ride.on ? Math.round(ride.speed) : (kind === 'fall' ? 0 : 58);
  okSignals = { impactG: extra.impactG ?? (kind === 'fall' ? 3.4 : +(5.6 + Math.random()).toFixed(1)), speedKmh: speedBefore, device: kind === 'fall' ? 'watch' : 'phone', vehicle: 'two_wheeler' };
  // Demo buttons play the crash at one known spot on NH-16 near Phulnakhara; a real sensor trigger keeps the real fix.
  clearInterval(ride.timer); ride.timer = null;   // the bike has stopped: freeze the trip where it is
  if (!extra.real) setFix(CRASH_SPOT[0], CRASH_SPOT[1], 8, 'demo');
  ride.speed = 0; ride.hr = 118 + Math.round(Math.random() * 8); paintRide();
  $('#okWhy').textContent = kind === 'fall' ? 'Your watch felt a hard fall' : 'That looked like a hard crash';
  $('#okScreen').classList.remove('hidden'); document.body.classList.add('rr-locked');
  $('#imOk').focus();
  let left = WAIT; const fg = $('#ringFg'), C = 2 * Math.PI * 52; fg.style.strokeDasharray = C; fg.style.strokeDashoffset = 0;
  $('#countNum').textContent = left;
  if (navigator.vibrate) navigator.vibrate([120, 80, 120]);
  clearInterval(okTimer);
  okTimer = setInterval(() => {
    left--; $('#countNum').textContent = Math.max(0, left);
    fg.style.strokeDashoffset = (C * (WAIT - left) / WAIT).toFixed(1);
    if (navigator.vibrate) navigator.vibrate(left < 6 ? [200] : [80]);
    if (WAIT - left >= 5) beep();   // sound only after 5 s, so a small bump doesn't startle anyone
    if (left <= 0) { closeCheck(); sendAlert(true); }
  }, 1000);
}
function closeCheck() { okOpen = false; clearInterval(okTimer); $('#okScreen').classList.add('hidden'); document.body.classList.remove('rr-locked'); if (navigator.vibrate) navigator.vibrate(0); }
function resumeTrip() { if (ride.demo && !ride.timer) ride.timer = setInterval(demoTick, 1000); }
$('#imOk').onclick = () => { closeCheck(); ride.hr = 96; paintRide(); resumeTrip(); toast("Glad you're okay. Raahat is still watching over this ride."); };
$('#helpNow').onclick = () => { closeCheck(); sendAlert(false); };
addEventListener('keydown', (e) => { if (okOpen && e.key === 'Escape') $('#imOk').click(); });
$('#demoCrash').onclick = () => startCheck('crash');
$('#demoFall').onclick = () => startCheck('fall');

// ------------------------------------------------------------------ sending
let active = store.get('active', null);   // { id, token, sentAt }
let view = null, vitalsTimer = null, lastVitalAt = 0, nearbyTimer = null;
function payload(noResponse) {
  const f = ride.fix || { lat: TRIP[2][0], lon: TRIP[2][1], acc: 9, t: Date.now() };
  return {
    kind: okKind, noResponse, lat: f.lat, lon: f.lon, place: okKind === 'fall' ? 'NH-16 near Phulnakhara (fall alert)' : 'NH-16 near Phulnakhara',
    signals: { ...okSignals, heartRate: ride.hr, battery: ride.battery ?? 64, accuracyM: f.acc, waitedS: WAIT, lastKnown: { lat: f.lat, lon: f.lon, ageS: Math.round((Date.now() - (f.t || Date.now())) / 1000) } },
    contacts, health: store.get('health', {}), createdAt: Date.now(),
  };
}
function smsText(p) {
  return `Raahat alert: ${p.kind === 'fall' ? 'a hard fall' : 'a crash'} and no answer. Location ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)} https://maps.google.com/?q=${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
}
function showAfter() { $('#home').classList.add('hidden'); $('#after').classList.remove('hidden'); scrollTo(0, 0); }
function showHome() { $('#after').classList.add('hidden'); $('#home').classList.remove('hidden'); scrollTo(0, 0); }

async function sendAlert(noResponse) {
  const p = payload(noResponse);
  showAfter();
  resetAfter();
  addLine(noResponse ? `No answer for ${WAIT} seconds, so we called for help` : 'You asked for help', 'done');
  if (offline()) { store.set('queue', p); showOffline(p); return; }
  await post(p);
}
async function post(p, queuedS = 0, via = []) {
  try {
    const r = await fetch('/api/crash', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...p, queuedS: queuedS || undefined, via }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'failed');
    active = { id: j.id, token: j.token, sentAt: Date.now() }; store.set('active', active); store.set('queue', null);
    $('#sharedLine').textContent = SHARED;
    applyView(j.view);
    startVitals();
    return true;
  } catch (e) {
    store.set('queue', p); showOffline(p);
    return false;
  }
}

// ------------------------------------------------------------------ no signal: three channels
function setSt(li, state, text) { const s = $(`#${li} .rr-st`); s.dataset.st = state; s.textContent = text; }
function showOffline(p) {
  $('#offlineBox').classList.remove('hidden');
  $('#afterEyebrow').textContent = 'No signal yet';
  $('#afterTitle').textContent = 'Your alert is saved and ready';
  $('#calm').textContent = "Stay still if you can. The moment there's any signal, it goes out. Your family's SMS is ready too.";
  const nums = ['112', ...contacts.map(c => c.phone.replace(/\s+/g, ''))].join(',');
  $('#smsLink').href = `sms:${nums}?&body=${encodeURIComponent(smsText(p))}`;
  $('#smsLink').onclick = () => setTimeout(() => setSt('chSms', 'sent', 'SMS opened, press send'), 400);
  setSt('chQueue', 'queued', 'Waiting for signal'); setSt('chSms', 'queued', 'Ready to send');
  addLine('No signal here. Alert saved on this phone', 'now');
  $('#liveHr').textContent = ride.hr ?? '--'; $('#liveBatt').textContent = ride.battery ?? 64;
  $('#sharedLine').textContent = 'When the alert goes out, the hospital gets these too. Your location is shared only with the ambulance team and the hospital.';
  // nearby relay animation (demo)
  const phones = [...document.querySelectorAll('#relay .ph[data-n]')]; phones.forEach(x => x.classList.remove('got'));
  let n = 0; clearInterval(nearbyTimer);
  setSt('chNearby', 'queued', 'Looking for phones nearby');
  nearbyTimer = setInterval(() => {
    if (n < phones.length) { phones[n].classList.add('got'); n++; setSt('chNearby', 'busy', `Picked up by ${n} phone${n > 1 ? 's' : ''} nearby`); if (n === 2) addLine('2 Raahat phones nearby picked up your alert', 'done'); }
    else clearInterval(nearbyTimer);
  }, reduced ? 300 : 1600);
}
async function flushQueue() {
  const p = store.get('queue', null); if (!p || offline()) return;
  const queuedS = Math.max(1, Math.round((Date.now() - (p.createdAt || Date.now())) / 1000));
  setSt('chQueue', 'busy', 'Signal is back, sending now');
  const ok = await post(p, queuedS, ['saved', 'sms', 'nearby']);
  if (ok) {
    setSt('chQueue', 'sent', 'Sent'); setSt('chNearby', 'sent', 'A phone nearby found signal and sent it on');
    addLine(`Signal came back after ${queuedS} s. Alert sent`, 'done');
    toast('Signal is back. Your alert has gone out.');
  }
}

// ------------------------------------------------------------------ after sending: timeline, ETA, live signals
const lines = new Set();
const SHARED = "Your location is shared only with the ambulance team and the hospital. We keep sending small updates so they know how you're doing.";
function resetAfter() {
  lines.clear(); $('#timeline').innerHTML = ''; $('#sharedLine').textContent = SHARED; $('#offlineBox').classList.add('hidden');
  $('#afterEyebrow').textContent = 'Alert sent'; $('#afterTitle').textContent = 'Help is on the way';
  $('#calm').textContent = 'Stay still if you can. Help knows where you are.';
  $('#eta').textContent = 'waiting'; $('#etaUnit').textContent = 'for the hospital to confirm'; $('#etaBox').classList.remove('go', 'here');
  $('#cancelAlert').classList.remove('hidden'); $('#backToRide').classList.add('hidden');
}
function addLine(text, state = 'done') {
  if (lines.has(text)) return; lines.add(text);
  for (const li of document.querySelectorAll('#timeline li.now')) li.classList.replace('now', 'done');
  const li = document.createElement('li'); li.className = state + (reduced ? '' : ' rr-in');
  li.innerHTML = `<span class="dot" aria-hidden="true"></span><div><b>${esc(text)}</b><time>${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div>`;
  $('#timeline').append(li);
}
function applyView(v) {
  if (!v || (active && v.id !== active.id)) return;
  view = v;
  const h = v.hospital;
  if (h) addLine(`Alert sent to ${h.short} (trauma centre, ${Math.round(h.etaMin)} min away)`);
  if (v.contacts?.length) addLine(`${v.contacts.map(c => c.name.replace(/\s*\(.*\)/, '')).join(' and ')} got an SMS with your location`);
  for (const l of v.log || []) if (/couldn't take|another Raahat phone/i.test(l.text)) addLine(l.text);
  if (v.ambulance) paintEta(v.ambulance);
  if (v.status === 'cancelled') cancelledUI();
}
function paintEta(a) {
  const left = a.etaLeftMin ?? a.etaMin;
  if (a.status === 'arrived' || left <= 0) {
    $('#eta').textContent = 'Here'; $('#etaUnit').textContent = 'the ambulance has reached you'; $('#etaBox').classList.add('here');
    $('#afterTitle').textContent = 'The ambulance is with you'; $('#calm').textContent = "You're in good hands now.";
    addLine('The ambulance has reached you'); stopVitals(); $('#backToRide').classList.remove('hidden'); $('#cancelAlert').classList.add('hidden');
    return;
  }
  $('#etaBox').classList.add('go');
  $('#eta').textContent = left < 1 ? '<1' : String(Math.ceil(left));
  $('#etaUnit').textContent = `min · ambulance from ${a.hospital || 'the hospital'} is on the way`;
  addLine(`${a.hospital || 'The hospital'} confirmed: ambulance on the way, about ${a.etaMin} minutes`);
}
function cancelledUI() {
  stopVitals(); $('#afterEyebrow').textContent = 'Cancelled'; $('#afterTitle').textContent = "Glad you're okay";
  $('#calm').textContent = "We've told the hospital you don't need the ambulance."; addLine('You said you are okay. Alert cancelled');
  $('#cancelAlert').classList.add('hidden'); $('#backToRide').classList.remove('hidden'); $('#etaBox').classList.remove('go');
}
function startVitals() {
  stopVitals();
  const beat = async () => {
    if (!active) return;
    ride.hr = Math.max(70, Math.min(150, (ride.hr || 120) + Math.round((Math.random() - .55) * 6)));
    const f = ride.fix || {};
    $('#liveHr').textContent = ride.hr; $('#liveBatt').textContent = ride.battery ?? 64;
    if (offline()) return;
    try {
      const r = await fetch(`/api/crash/${encodeURIComponent(active.id)}/vitals`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: active.token, hr: ride.hr, battery: ride.battery ?? 64, lat: f.lat, lon: f.lon, acc: f.acc }) });
      if (r.ok) lastVitalAt = Date.now();
    } catch {}
  };
  beat(); vitalsTimer = setInterval(beat, 4000);
}
function stopVitals() { clearInterval(vitalsTimer); vitalsTimer = null; }
setInterval(() => { $('#liveAgo').textContent = lastVitalAt ? Math.round((Date.now() - lastVitalAt) / 1000) : '--'; }, 1000);

$('#cancelAlert').onclick = async () => {
  if (store.get('queue', null)) { store.set('queue', null); cancelledUI(); return; }
  if (!active) return showHome();
  try { await fetch(`/api/crash/${encodeURIComponent(active.id)}/cancel`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: active.token }) }); } catch {}
  cancelledUI();
};
$('#backToRide').onclick = () => { resumeTrip(); active = null; store.set('active', null); store.set('queue', null); clearInterval(nearbyTimer); showHome(); };

// ------------------------------------------------------------------ live updates from the server
const es = new EventSource('/events?role=ride');
es.onmessage = (ev) => {
  let m; try { m = JSON.parse(ev.data); } catch { return; }
  if (!active || !m.data || m.data.id !== active.id) return;
  if (m.type === 'crash') applyView(m.data);
  else if (m.type === 'crash:ambulance' || m.type === 'crash:eta') paintEta(m.data.ambulance);
};

// ------------------------------------------------------------------ reload: pick up where we left off
(async () => {
  const q = store.get('queue', null);
  if (q) { okKind = q.kind; showAfter(); resetAfter(); showOffline(q); if (!offline()) flushQueue(); return; }
  if (active) {
    try {
      const r = await fetch(`/api/crash/${encodeURIComponent(active.id)}`, { headers: { 'X-Raahat-Token': active.token } });
      if (!r.ok) throw 0;
      const v = await r.json(); showAfter(); resetAfter(); applyView(v); if (v.status !== 'cancelled' && v.ambulance?.status !== 'arrived') startVitals();
    } catch { active = null; store.set('active', null); }
  }
})();
// handy for a recording script
window.raahat = { startCheck, flushQueue, state: () => ({ active, view, ride }) };
