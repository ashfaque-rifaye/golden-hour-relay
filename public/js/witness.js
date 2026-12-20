// Witness phone: no account, ever. One huge mic button; "Type instead" and "Tap only" as secondary options.
// Sending needs a slide or a hold, then a short countdown with a big Cancel (Uber's emergency button).
// After sending: a live six-step status timeline (simulated steps have a dashed dot and say so) and
// one-step-per-card first aid (NHS care cards) with "Hear it" and "Not yet reviewed by a clinician".
import { $, h, esc, post, config, connect, recognizer, speak, stopSpeaking, hasVoice, qs, pref, setPref, fillLangSelect, langName, srcLangLabel, svg, aiTag, aiStatus } from './common.js';
// Illustrations appear ONLY on the after-sending screen (renderActive). The reporting screen stays minimal on purpose.
import { aidIllustration, mountRelayStrip } from './characters.js';

const cfg = await config();
const T = (key, l, vars = {}) => { let s = (cfg.ui[key] || {})[l] || (cfg.ui[key] || {}).en || key; for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v); return s; };
const okLang = (l) => (l && cfg.langs[l] ? l : null);

// English first. Screen language and speaking language are separate: a Hindi speaker can keep an English screen.
let lang = okLang(qs.get('lang')) || okLang(pref('witness.lang', 'en')) || 'en';
let speechLang = okLang(pref('witness.speechLang', null)) || lang;
let voiceOn = Boolean(pref('witness.voice', false));
let myIncident = null, sentAt = null, last = null, spokenFor = null, aidIdx = 0;
const msgs = [];

$('#micIc').innerHTML = svg('mic', 64, '#fff', 2);
$('#kbIc').innerHTML = svg('keyboard', 20);
$('#pinIc').innerHTML = svg('pin', 20);
$('#thumb').innerHTML = svg('arrow', 24, '#fff', 2.5);

fillLangSelect($('#lang'), cfg.langs, lang);
fillLangSelect($('#speechLang'), cfg.langs, speechLang);
for (const s of cfg.scenarios) $('#loc').append(h('option', { value: s.id }, s.place));
$('#wName').value = 'Ramesh Behera (demo)'; $('#wPhone').value = '+91 90000 99999';

$('#lang').onchange = (e) => {
  lang = e.target.value; setPref('witness.lang', lang);
  if (!pref('witness.speechLang', null)) { speechLang = lang; $('#speechLang').value = lang; }
  applyLang(); if (myIncident) renderActive();
};
$('#speechLang').onchange = (e) => { speechLang = e.target.value; setPref('witness.speechLang', speechLang); applyLang(); };
$('#sealOn').onchange = () => { const on = $('#sealOn').checked; $('#sealChip').textContent = on ? 'ON' : 'OFF'; $('#sealChip').className = 'tag ' + (on ? 'real' : 'sim'); };

function applyLang() {
  $('#sosLabel').textContent = T('report', lang);
  if (lang !== 'en') $('#hint').textContent = T('hold_speak', lang);
  $('#speechLangName').textContent = langName(speechLang);
  document.documentElement.lang = lang;
}
applyLang();

// ---------------------------------------------------------------- voice guidance (off by default; starts only after a tap)
function paintVoice() {
  const b = $('#voice');
  b.setAttribute('aria-pressed', String(voiceOn)); b.innerHTML = svg(voiceOn ? 'speaker' : 'mute', 20);
  b.title = voiceOn ? `Voice guidance on (${langName(lang)})` : 'Voice guidance off';
}
paintVoice();
$('#voice').onclick = () => {
  voiceOn = !voiceOn; setPref('witness.voice', voiceOn); paintVoice();
  if (!voiceOn) { stopSpeaking(); return; }
  if (last) readAloud(last);
  else hint(lang !== 'en' && !hasVoice(lang) ? `No ${langName(lang)} voice is installed on this device. Instructions stay on screen.` : `Voice guidance on. Instructions will be read aloud in ${langName(lang)}.`);
};
const cardsOf = (d) => d.cardsBy?.[lang] || d.cards || [];
// Chirp 3 status is fetched quietly; the reporting screen shows no AI marks and no animation (static stars after sending only).
let ai = { chirp: false, gemini: false };
aiStatus().then(s => { ai = s; });
function readAloud(d) {
  const ok = speak([T('help_coming', lang), ...cardsOf(d).map(c => c.text)].join('. '), lang, { en: [T('help_coming', 'en'), ...(d.cardsBy?.en || []).map(c => c.text)].join('. '), onNote: hint });
  if (!ok) hint(`No ${langName(lang)} voice is installed on this device. Instructions stay on screen.`);
}
function hint(text) { const n = myIncident ? $('#voiceNote') : $('#hint'); if (n) { n.textContent = text; n.classList.remove('hidden'); } }

// ---------------------------------------------------------------- capture: speak / type / tap / demo voice note
function showCompose(srcLang) {
  $('#compose').classList.remove('hidden');
  $('#wordsLabel').textContent = `Your words${srcLang ? ' (' + srcLangLabel(srcLang) + ')' : ''}`;
}
$('#typeBtn').onclick = () => { showCompose(null); $('#transcript').focus(); };

for (const s of cfg.scenarios) $('#samples').append(h('button', { class: 'btn', title: s.title, onclick: () => playScript(s.id) }, `${s.id} · ${srcLangLabel(s.lang)}`));
async function playScript(id, auto = true) {
  const s = cfg.scenarios.find(x => x.id === id); if (!s) return;
  $('#loc').value = s.id;
  showCompose(s.lang);
  const box = $('#transcript'); box.textContent = '';
  box.setAttribute('lang', s.lang.split('-')[0]);
  setListening(true, 'Voice note playing…');
  $('#compose').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  for (const w of s.transcript.split(' ')) { box.textContent += (box.textContent ? ' ' : '') + w; await new Promise(r => setTimeout(r, 70)); }
  setListening(false);
  if (auto) setTimeout(() => review('voice', { auto: true }), 300);
}
// The presenter view (/demo) drives this phone with same-origin messages.
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin) return;
  if (e.data?.cmd === 'play') playScript(e.data.scenarioId);
  if (e.data?.cmd === 'reset') location.reload();
});

function setListening(on, sub) {
  $('#sos').classList.toggle('listening', on);
  $('#sosSub').textContent = on ? (sub || 'Listening… tap to stop') : 'Tap and speak';
}
let rec = null, listening = false, finalText = '';
$('#sos').onclick = () => {
  if (listening) { rec?.stop(); return; }
  rec = recognizer(speechLang);
  if (!rec) { $('#hint').textContent = 'Speech recognition is not available in this browser (it works in Chrome and Edge). Type instead.'; showCompose(null); $('#transcript').focus(); return; }
  finalText = ''; showCompose(speechLang);
  rec.onresult = (ev) => { let interim = ''; for (let i = ev.resultIndex; i < ev.results.length; i++) { const r = ev.results[i]; if (r.isFinal) finalText += r[0].transcript + ' '; else interim += r[0].transcript; } $('#transcript').textContent = (finalText + interim).trim(); };
  rec.onend = () => { listening = false; setListening(false); if ($('#transcript').textContent.trim()) review('voice'); };
  rec.onerror = (e) => { $('#hint').textContent = 'Microphone problem (' + e.error + '). You can type instead.'; };
  rec.start(); listening = true; setListening(true);
};
$('#send').onclick = () => { if (!$('#transcript').textContent.trim()) { $('#transcript').focus(); return; } review('text'); };
$('#tapOnly').onclick = () => review('tap');
let realPos = null;
$('#realGps').onclick = (e) => {
  e.preventDefault();
  if (!navigator.geolocation) { $('#hint').textContent = 'GPS is not available here.'; return; }
  navigator.geolocation.getCurrentPosition(p => { realPos = [p.coords.latitude, p.coords.longitude]; $('#loc').prepend(h('option', { value: 'real', selected: true }, `My GPS ${realPos.map(x => x.toFixed(4)).join(', ')}`)); }, err => { $('#hint').textContent = 'GPS unavailable: ' + err.message; });
};

// ---------------------------------------------------------------- review -> slide/hold -> countdown -> send
let pendingChannel = null, countTimer = null;
function review(channel, { auto = false } = {}) {
  if (myIncident) return;
  pendingChannel = channel;
  const text = channel === 'tap' ? '' : $('#transcript').textContent.trim();
  $('#rvWords').textContent = text || 'Location only, no words. Help is still sent.';
  $('#rvLoc').textContent = 'Location: ' + ($('#loc').selectedOptions[0]?.textContent || '');
  $('#sheet').classList.remove('hidden'); $('#review').classList.remove('hidden'); $('#counting').classList.add('hidden');
  resetSlide();
  if (auto) startCountdown(3, 'Demo voice note: sending automatically. Cancel now to stop.');
  else $('#thumb').focus();
}
function closeSheet() { clearInterval(countTimer); countTimer = null; $('#sheet').classList.add('hidden'); }
$('#rvCancel').onclick = closeSheet;
$('#cCancel').onclick = () => { closeSheet(); $('#hint').textContent = 'Cancelled. Nothing was sent.'; };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').classList.contains('hidden')) closeSheet(); });

function startCountdown(sec = 3, sub) {
  $('#review').classList.add('hidden'); $('#counting').classList.remove('hidden');
  if (sub) $('#cnSub').textContent = sub; else $('#cnSub').textContent = 'Cancel now if this was a mistake.';
  const t0 = performance.now(), total = sec * 1000;
  $('#cn').textContent = String(sec);
  $('#cCancel').focus();
  clearInterval(countTimer);
  countTimer = setInterval(() => {
    const left = Math.max(0, total - (performance.now() - t0));
    $('#cn').textContent = String(Math.ceil(left / 1000));
    $('#cbar').style.transform = `scaleX(${left / total})`;
    if (left <= 0) { clearInterval(countTimer); countTimer = null; closeSheet(); send(pendingChannel); }
  }, 50);
}

// slide-to-send, or press-and-hold the thumb for 1.2 s; Enter/Space on the thumb also works (keyboard users)
let drag = null, holdTimer = null;
function resetSlide() { $('#thumb').style.transform = ''; $('#slideFill').style.width = '0'; $('#slideLbl').textContent = 'Slide or hold to send'; }
function slideMax() { return $('#slide').clientWidth - 64; }
$('#thumb').addEventListener('pointerdown', (e) => {
  drag = { x0: e.clientX, dx: 0 }; $('#thumb').setPointerCapture(e.pointerId);
  $('#slideLbl').textContent = 'Keep holding…';
  holdTimer = setTimeout(() => { if (drag && drag.dx < 12) { drag = null; startCountdown(3); } }, 1200);
});
$('#thumb').addEventListener('pointermove', (e) => {
  if (!drag) return;
  drag.dx = Math.max(0, Math.min(slideMax(), e.clientX - drag.x0));
  $('#thumb').style.transform = `translateX(${drag.dx}px)`; $('#slideFill').style.width = `${drag.dx + 32}px`;
  if (drag.dx >= slideMax() - 2) { clearTimeout(holdTimer); drag = null; startCountdown(3); }
});
const endDrag = () => { clearTimeout(holdTimer); if (drag) { drag = null; resetSlide(); } };
$('#thumb').addEventListener('pointerup', endDrag);
$('#thumb').addEventListener('pointercancel', endDrag);
$('#thumb').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startCountdown(3); } });

let sending = false;
async function send(channel) {
  if (sending || myIncident) return; sending = true;
  const text = channel === 'tap' ? '' : $('#transcript').textContent.trim();
  const sc = cfg.scenarios.find(x => x.id === $('#loc').value) || cfg.scenarios[0];
  const body = { channel, text, uiLang: lang, device: 'witness-phone-demo', witness: $('#sealOn').checked ? { name: $('#wName').value, phone: $('#wPhone').value } : null };
  if ($('#loc').value === 'real' && realPos) Object.assign(body, { lat: realPos[0], lon: realPos[1], place: 'My GPS location' });
  else Object.assign(body, { scenarioId: sc.id, place: sc.place });
  try {
    const r = await post('/api/trigger', body);
    if (!r.id) throw new Error(r.error || 'no id');
    myIncident = r.id; sentAt = Date.now();
    $('#idle').classList.add('hidden'); $('#active').classList.remove('hidden');
    renderActive();
    window.scrollTo(0, 0);
  } catch (e) {
    $('#hint').textContent = 'Could not send. Check the connection, or call 112 from your phone.';
  } finally { sending = false; }
}

connect('witness', {
  witness: (d) => { if (!myIncident || d.id !== myIncident) return; last = d; renderActive(); },
  message: (m) => { if (m.id !== myIncident) return; msgs.push(m); renderActive(); },
  reset: () => location.reload(),
});

// ---------------------------------------------------------------- after sending
function msgText(m) {
  if (m.from === 'witness') return { text: m.text, note: '' };
  const tr = m.translations?.[lang];
  if (tr) return { text: tr, note: m.lang !== lang ? `translated from ${langName(m.lang)}` : '' };
  if (m.translations?.en) return { text: m.translations.en, note: `English; no ${langName(lang)} translation` };
  return { text: m.text, note: 'original shown: no translation service configured' };
}

/** Six states. Real steps get a solid dot; simulated steps a dashed dot and the word "Simulated". */
function steps(d) {
  const L = lang, en = L === 'en';
  const S = [{ sim: false, st: 'done', t: 'Report sent', s: myIncident + (sentAt ? ' · ' + new Date(sentAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '') }];
  if (!d) { S.push({ sim: false, st: 'now', t: 'Understanding your report…', s: 'Usually under a second' }); return S; }
  const facts = (d.factsBy?.en || []).slice(0, 2).join(' · ');
  S.push({ sim: false, st: 'done', t: 'Report understood', s: facts || 'No details: help is sent anyway' });
  if (d.category === 'none') { S.push({ sim: true, st: 'done', t: 'Nobody hurt: no ambulance needed', s: 'Simulated 108 desk, not a real dispatch' }); return S; }
  const live = d.volunteers.filter(x => x.status !== 'declined').sort((a, b) => a.etaMin - b.etaMin);
  const there = d.volunteers.find(x => x.status === 'arrived' || x.status === 'handed over');
  const going = live.find(x => x.status === 'en route');
  if (there) S.push({ sim: true, st: 'done', t: `Volunteer ${there.first} is with the injured person`, s: 'Simulated volunteer' });
  else if (going) S.push({ sim: true, st: 'now', t: en ? `Volunteer ${going.first} is coming · ${Math.round(going.etaMin)} min` : T('volunteer_eta', L, { name: going.first, m: Math.round(going.etaMin) }), s: 'Simulated volunteer' });
  else if (live.length) S.push({ sim: true, st: 'now', t: `${live.length} nearby volunteer${live.length > 1 ? 's' : ''} alerted`, s: 'Simulated volunteers' });
  else S.push({ sim: true, st: 'wait', t: 'No volunteer nearby: 108 is coming', s: 'Simulated volunteers' });
  const a = d.ambulance;
  const aDone = a && ['at scene', 'transporting', 'arrived at hospital'].includes(a.status);
  S.push({ sim: true, st: aDone ? 'done' : a ? 'now' : 'wait', t: aDone ? '108 ambulance has reached the scene' : a ? (en ? `108 ambulance · about ${Math.round(a.etaMin)} min` : T('amb_eta', L, { m: Math.round(a.etaMin) })) : '108 ambulance', s: 'Simulated 108 desk, not a real dispatch' });
  const hs = d.hospital;
  if (hs) {
    const ok = hs.accepted === 'accepted';
    S.push({ sim: true, st: ok ? 'done' : 'now', t: ok ? `${hs.short} trauma team is ready` : (en ? `${hs.short} trauma centre told` : T('hospital', L, { h: hs.short })), s: 'Simulated hospital pre-alert' });
    const arrived = a?.status === 'arrived at hospital';
    S.push({ sim: true, st: arrived ? 'done' : a?.status === 'transporting' ? 'now' : 'wait', t: arrived ? `Patient reached ${hs.short}` : a?.status === 'transporting' ? `On the way to ${hs.short}` : 'Patient taken to hospital', s: 'Simulated' });
  }
  return S;
}
function timelineHtml(S) {
  return `<div class="tl">${S.map((x, i) => {
    const dot = `<div class="tl-dot ${x.sim ? 'sim ' : ''}${x.st}">${x.st === 'done' && !x.sim ? svg('check', 12, '#fff', 4) : x.st === 'done' ? svg('check', 12, '#1F7A4D', 4) : ''}</div>`;
    const line = `<div class="tl-line ${!x.sim && S[i + 1] && !S[i + 1].sim ? 'solid' : ''}"></div>`;
    return `<div class="tl-step ${x.st}"><div class="tl-rail">${dot}${line}</div><div class="tl-body"><div class="tl-title">${esc(x.t)}</div><div class="tl-sub">${esc(x.s)}</div></div></div>`;
  }).join('')}</div>`;
}

let wjNode = null, wj = null;   // "help is moving" road strip, shown only after sending
function journeyAfterSend(d) {
  if (!d || !$('#wJourney')) return;
  wjNode ||= document.createElement('div'); $('#wJourney').replaceWith(wjNode);
  wj ||= mountRelayStrip(wjNode, { simSpeed: cfg.simSpeed || 20, size: 'sm' });
  wj.update({ id: myIncident, volunteers: d.volunteers || [], ambulance: d.ambulance, hospital: d.hospital, preAlert: d.hospital ? { status: d.hospital.accepted === 'accepted' ? 'accepted' : 'sent' } : null, admitted: d.ambulance?.status === 'arrived at hospital', triage: { category: d.category }, ai: d.ai });
}
function renderActive() {
  const d = last, L = lang;
  const openIds = [...document.querySelectorAll('#active details[open]')].map(x => x.id);
  const cards = d ? cardsOf(d) : [];
  if (aidIdx >= cards.length) aidIdx = 0;
  const c = cards[aidIdx];
  const factsEn = d?.factsBy?.en || [];
  $('#active').innerHTML = `
    <div class="thanks"><h1>${L === 'en' ? 'Thank you. Your report is in.' : esc(T('help_coming', L))}</h1>
      <p>Stay with the injured person if it is safe. You don't need to do anything else on this phone.</p></div>
    ${d && d.category !== 'none' ? '<div id="wJourney"></div>' : ''}
    <div class="card">${timelineHtml(steps(d))}</div>
    ${c ? `<div class="aid" aria-live="polite">
      <div class="row"><div class="eyebrow grow">What you can do now · ${aidIdx + 1} of ${cards.length}</div><div class="aid-dots" aria-hidden="true">${cards.map((_, i) => `<i class="${i === aidIdx ? 'on' : ''}"></i>`).join('')}</div></div>
      ${aidIllustration(c.key)}
      <div class="step-text" lang="${esc(L)}">${esc(c.text)}</div>
      <div class="row" style="flex-wrap:wrap"><button class="btn primary" id="hear">${svg('speaker', 18, '#fff')}Hear it</button>${ai.chirp ? aiTag(L === 'or' ? 'Voice: Chirp 3 (en-IN)' : 'Voice: Chirp 3', { title: L === 'or' ? 'No Chirp 3 Odia voice: reads the English step in en-IN' : 'Google Chirp 3 HD voice' }) : ''}
        <button class="btn outline-c" id="nextAid">${aidIdx + 1 < cards.length ? 'Next step' : 'Start again'}</button></div>
      <div class="row" style="flex-wrap:wrap;gap:8px"><span class="tag ncr">NOT CLINICALLY REVIEWED</span><span class="ncr-line">Not yet reviewed by a clinician. Fixed cards chosen by rules, not AI advice.</span></div>
      <div id="voiceNote" class="fine hidden"></div>
    </div>` : ''}
    ${d?.code ? `<div class="card row" style="gap:14px;align-items:flex-start"><span style="color:var(--green)">${svg('shield', 28)}</span><div class="grow"><div class="eyebrow">Your Good Samaritan code</div><div class="code">${esc(d.code)}</div><div class="fine" style="margin-top:4px">${esc(T('protected', L, { code: d.code }))}</div>${d.claimReady ? `<div class="fine" style="margin-top:6px;color:var(--green-ink);font-weight:700">${esc(T('reward', L))}</div>` : ''}</div></div>` : ''}
    <details class="more" id="dSaid"><summary>What you said</summary><div class="in">
      <div class="row"><span class="eyebrow grow">Your words · ${esc(srcLangLabel(d?.witnessLang))}</span></div>
      <div class="orig" lang="${esc(String(d?.witnessLang || '').split('-')[0])}">${esc(d?.witnessText) || '<i>Tap only: location sent, no words.</i>'}</div>
      <div class="eyebrow">What we understood · English ${d?.ai && d.ai.engine !== 'rules' ? aiTag('Gemini') : ''}</div>
      <div class="chips">${factsEn.map(f => `<span class="chip">${esc(f)}</span>`).join('') || '<span class="fine">No details yet: help is sent anyway.</span>'}</div>
    </div></details>
    <details class="more" id="dMsg"><summary>Message the volunteer <span class="muted" style="font-weight:400">· auto-translated</span></summary><div class="in">
      ${msgs.slice(-4).map(m => { const x = msgText(m); return `<div class="msg"><b>${esc(m.from)}:</b> ${esc(x.text)}${x.note ? `<small>${esc(x.note)}</small>` : ''}</div>`; }).join('')}
      <div class="row"><input id="msgIn" class="grow" placeholder="Type a message" aria-label="Message to the volunteer"><button class="btn primary" id="msgSend" aria-label="Send message">${svg('send', 18, '#fff')}</button></div>
    </div></details>
    <div class="foot"><a class="btn outline big block" href="tel:112">${svg('phone', 20)}Call 112 from your phone</a>
      <p class="fine" style="text-align:center">Volunteers, the 108 desk and hospitals in this demo are simulated. Your name and number are never shown to anyone.</p></div>`;
  journeyAfterSend(d);
  for (const id of openIds) $('#' + id)?.setAttribute('open', '');
  const cEn = (d?.cardsBy?.en || [])[aidIdx]?.text;
  $('#hear') && ($('#hear').onclick = () => { const ok = speak(c.text, L, { en: cEn, onNote: hint }); if (!ok) hint(`No ${langName(L)} voice is installed on this device. The step stays on screen.`); });
  $('#nextAid') && ($('#nextAid').onclick = () => { aidIdx = (aidIdx + 1) % cards.length; renderActive(); if (voiceOn) speak(cards[aidIdx].text, L, { en: (d?.cardsBy?.en || [])[aidIdx]?.text, onNote: hint }); });
  $('#msgSend').onclick = async () => { const t = $('#msgIn').value.trim(); if (!t || !d) return; $('#msgIn').value = ''; await post('/api/message', { id: d.id, from: 'witness', lang: speechLang, text: t }); };
  if (d && voiceOn && spokenFor !== d.id) { spokenFor = d.id; readAloud(d); }
}
