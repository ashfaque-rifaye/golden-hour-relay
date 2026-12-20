// Volunteer phone (demo sign-in, role "volunteer"; actions are checked on the server).
// One decision per screen: distance, ETA, the injury in one sentence, then equal-size "Can't go" / "I'm going".
import { $, esc, config, connect, speak, stopSpeaking, hasVoice, qs, makeMap, icon, pref, setPref, fillLangSelect, langName, srcLangLabel, svg, signInGate, signOut, act, aiTag, aiStatus, initTheme } from './common.js';
initTheme();
import { rideTrack, celebrate, reduced, mountRelayStrip } from './characters.js';

const cfg = await config();
const ai = await aiStatus();   // Gemini / Chirp 3 availability (drives the stars and the voice)
const T = (key, l) => (cfg.ui[key] || {})[l] || (cfg.ui[key] || {}).en || key;
const okLang = (l) => (l && cfg.langs[l] ? l : null);
const fixedVid = qs.get('vid');
let lang = okLang(qs.get('lang')) || okLang(pref('volunteer.lang', 'en')) || 'en';
let voiceOn = Boolean(pref('volunteer.voice', false));
let incId = null, vid = fixedVid, last = null, mini = null, spokenFor = null, aidIdx = 0;
const msgs = [];

$('#dutyIc').innerHTML = svg('shield', 40, '#1F9D5C');
$('#out').onclick = signOut;
fillLangSelect($('#lang'), cfg.langs, lang);
document.documentElement.lang = lang;
$('#lang').onchange = (e) => { lang = e.target.value; setPref('volunteer.lang', lang); document.documentElement.lang = lang; paintVoice(); if (last) render(last); };

function paintVoice() {
  const b = $('#voice');
  b.setAttribute('aria-pressed', String(voiceOn)); b.innerHTML = svg(voiceOn ? 'speaker' : 'mute', 20);
  b.title = voiceOn ? `Voice guidance on (${langName(lang)})` : 'Voice guidance off';
}
paintVoice();
$('#voice').onclick = () => {
  voiceOn = !voiceOn; setPref('volunteer.voice', voiceOn); paintVoice();
  if (!voiceOn) { stopSpeaking(); return; }
  if (last) readAloud(last);
  else if (lang !== 'en' && !hasVoice(lang)) note(`No ${langName(lang)} voice is installed on this device. Steps stay on screen.`);
};
function note(text) { const n = $('#voiceNote'); if (n) { n.textContent = text; n.classList.remove('hidden'); } }
const cardsOf = (d) => d.cardsBy?.[lang] || (lang === 'en' ? d.cardsEn : d.cards) || [];
const enOf = (d) => (d.cardsBy?.en || d.cardsEn || []);
function readAloud(d) {
  const ok = speak(cardsOf(d).map(c => c.text).join('. '), lang, { en: enOf(d).map(c => c.text).join('. '), onNote: note });
  if (!ok) note(`No ${langName(lang)} voice is installed on this device. Steps stay on screen.`);
}

const session = await signInGate('volunteer');
$('#who').textContent = `${session.name || session.username} · signed in (demo)`;

connect('volunteer', {
  volunteer: (d) => {
    // This phone belongs to ?vid=..., or (demo default) to the nearest alerted volunteer of the newest incident.
    if (fixedVid && d.vid !== fixedVid) return;
    if (!fixedVid) {
      if (d.id !== incId) { if (d.me && isNearest(d)) { incId = d.id; vid = d.vid; aidIdx = 0; } else return; }
      if (d.vid !== vid) return;
    }
    last = d; render(d);
  },
  message: (m) => { if (m.id !== incId) return; msgs.push(m); if (last) render(last); },
  reset: () => location.reload(),
});
/** Star next to facts that Gemini read (or is reading). Nothing when only the rules engine ran. */
function aiMark(d) {
  if (d.ai?.pending) return aiTag('Gemini checking…', { twinkle: true });
  if (d.ai && d.ai.engine !== 'rules') return aiTag('Gemini', { twinkle: true, title: `Facts checked by ${d.ai.engine} in ${d.ai.ms} ms` });
  return '';
}
function isNearest(d) { return d.others.every(o => o.etaMin >= d.me.etaMin); }

function msgText(m) {
  const tr = m.translations?.[lang];
  if (m.lang === lang) return { text: m.text, note: '' };
  if (tr) return { text: tr, note: `translated from ${langName(m.lang)}`, orig: m.text };
  if (m.translations?.en) return { text: m.translations.en, note: `English; no ${langName(lang)} translation`, orig: m.text };
  return { text: m.text, note: 'original shown: no translation service configured' };
}
const SEV = { critical: 'Critical · someone needs help', serious: 'Serious · someone is hurt', moderate: 'Hurt · needs care', minor: 'Minor injuries', none: 'Nobody hurt' };

function render(d) {
  $('#idle').classList.add('hidden'); $('#active').classList.remove('hidden');
  const openIds = [...document.querySelectorAll('#active details[open]')].map(x => x.id);
  const me = d.me, L = lang;
  const facts = d.factsBy?.[L] || (L === 'en' ? d.factsEn : d.facts) || [];
  const cards = cardsOf(d);
  if (aidIdx >= cards.length) aidIdx = 0;
  const factsEn = d.factsBy?.en || d.factsEn || [];
  const going = me.status === 'en route', there = me.status === 'arrived' || me.status === 'handed over';
  const others = d.others.filter(o => o.status === 'en route' || o.status === 'arrived').length;
  const sentence = `${facts.length ? facts.join(', ') : 'No details given'}. Near ${d.place}.`;
  const witnessMsgs = msgs.filter(m => m.from === 'witness').slice(-3);
  const c = cards[aidIdx];
  $('#active').innerHTML = `
    <div class="mapbox bleed"><div class="map" id="mini" role="img" aria-label="Route to the crash"></div><div class="eta eta-chip"><i aria-hidden="true"></i>ETA ${Math.round(me.etaMin)} min · ${esc(me.mode)}</div></div>
    <div class="vsheet stack">
    <div class="stack" style="gap:10px">
      <span class="sev ${esc(d.category)}" style="align-self:flex-start">${esc(SEV[d.category] || d.severity)}</span>
      <div class="head1">${there ? 'You are on scene' : going ? `On your way · ${Math.round(me.etaMin)} min` : `Crash ${(me.crowM / 1000).toFixed(1)} km from you`}</div>
      <p class="what" lang="${esc(L)}">${esc(sentence)} ${aiMark(d)}</p>
      ${d.aiSummary ? `<div class="ai-box fine" lang="en">${aiTag('Gemini summary', { twinkle: true })} ${esc(d.aiSummary)}</div>` : ''}
    </div>
    ${(d.photos || []).length ? `<div class="ph-strip" aria-label="Photos from the scene">${d.photos.map((p, i) => `<a href="${esc(p.src)}" target="_blank" rel="noopener"><img src="${esc(p.src)}" alt="Scene photo ${i + 1}"></a>`).join('')}</div>` : ''}
    ${going || there ? '<div id="vJourney"></div>' : ''}
    <div class="trio">
      <div><span class="k">108</span><span class="v">${d.ambulanceEtaMin ? Math.round(d.ambulanceEtaMin) + ' min' : 'not needed'}</span></div>
      <div><span class="k">Others</span><span class="v">${others} going</span></div>
      <div><span class="k">Bring</span><span class="v" title="${esc(d.bring.join(', '))}">${esc(d.bring[0] || 'Gloves')}</span></div>
    </div>
    ${me.status === 'alerted' ? `<div class="two"><button class="btn huge" id="decl">Can't go</button><button class="btn go huge" id="acc">${esc(L === 'en' ? "I'm going" : T('accept', L))}</button></div>
      <p class="fine" style="text-align:center;margin:0">If nobody taps, the demo says yes for you in a few seconds.</p>` : ''}
    ${me.status === 'declined' ? '<div class="card">That\'s okay. We\'ve asked other first-aiders nearby.</div>' : ''}
    ${going ? `<button class="btn light huge block" id="arr">${esc(L === 'en' ? "I've arrived" : T('arrived', L))}</button><p class="fine" style="text-align:center;margin:0">Normally your phone notices when you get there.</p>` : ''}
    ${there ? `<div class="card row" style="gap:14px;align-items:flex-start"><span style="color:#1F9D5C">${svg('shield', 28)}</span><div><div class="eyebrow">Your helper number</div><div class="codebox">${esc(me.code)}</div><div class="fine">${me.status === 'handed over' ? 'Handed over to 108. Thank you.' : 'Stay until 108 arrives. Police see only this code.'}</div></div></div>` : ''}
    ${c && me.status !== 'alerted' && me.status !== 'declined' ? `<div class="aidd">
      <div class="eyebrow">First aid · ${aidIdx + 1} of ${cards.length}</div>
      <div class="step-text" lang="${esc(L)}">${esc(c.text)}</div>
      <div class="row" style="flex-wrap:wrap"><button class="btn light" id="hear">${svg('speaker', 18)}Hear it${ai.chirp ? ` ${aiTag(L === 'or' ? 'Voice: Chirp 3 (en-IN)' : 'Voice: Chirp 3', { twinkle: true, title: L === 'or' ? 'No Chirp 3 Odia voice: reads the English step in en-IN' : 'Google Chirp 3 HD voice' })}` : ''}</button><button class="btn" id="nextAid">${aidIdx + 1 < cards.length ? 'Next step' : 'Start again'}</button></div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><span class="fine">General first-aid tips. A doctor hasn't checked them yet.</span></div>
      <div id="voiceNote" class="fine hidden"></div></div>` : ''}
    <details class="more" id="vSaid"><summary>What the person who reported said <span class="muted" style="font-weight:400">· ${esc(srcLangLabel(d.witnessLang))}</span></summary><div class="in">
      <div class="orig" lang="${esc(String(d.witnessLang || '').split('-')[0])}">${esc(d.witnessText) || '<i>They sent their location without words.</i>'}</div>
      <div class="eyebrow">What we understood ${aiMark(d)}</div>
      <div class="chips">${factsEn.map(f => `<span class="chip">${esc(f)}</span>`).join('')}</div>
      ${witnessMsgs.map(m => { const x = msgText(m); return `<div class="msg">${esc(x.text)}${x.note ? `<small>${esc(x.note)}${x.orig ? ': ' + esc(x.orig) : ''}</small>` : ''}</div>`; }).join('')}
      <div class="row"><input id="reply" class="grow" placeholder="Reply (auto-translated)" aria-label="Reply to the witness"><button class="btn go" id="send" aria-label="Send reply">${svg('send', 18, '#fff')}</button></div>
    </div></details>
    <details class="more" id="vMore"><summary>What to bring and who else is going</summary><div class="in fine">
      <div>Bring: ${d.bring.map(esc).join(', ')}. Your kit: ${esc(me.kit || 'basic first-aid kit')}.</div>
      <div>Others: ${d.others.map(o => `${esc(o.first)} (${esc(o.status)}, ${Math.round(o.etaMin)} min)`).join(' · ') || 'none'}</div>
      ${d.hospital ? `<div>Patient will go to ${esc(d.hospital.short)} (they've had a heads-up).</div>` : ''}
    </div></details>
    <p class="fine foot" style="text-align:center">Only go if it's safe. Your name is never shown to anyone, including the person who reported.</p>
    </div>`;
  for (const id of openIds) $('#' + id)?.setAttribute('open', '');
  const A = (action) => act('volunteer', '/api/volunteer', { incidentId: d.id, vid: me.id, action });
  $('#acc') && ($('#acc').onclick = () => A('accept'));
  $('#decl') && ($('#decl').onclick = () => A('decline'));
  $('#arr') && ($('#arr').onclick = () => A('arrive'));
  const cEn = (d.cardsBy?.en || d.cardsEn || [])[aidIdx]?.text;
  $('#hear') && ($('#hear').onclick = () => { if (!speak(c.text, L, { en: cEn, onNote: note })) note(`No ${langName(L)} voice is installed on this device. The step stays on screen.`); });
  $('#nextAid') && ($('#nextAid').onclick = () => { aidIdx = (aidIdx + 1) % cards.length; render(d); if (voiceOn) speak(cards[aidIdx].text, L, { en: (d.cardsBy?.en || d.cardsEn || [])[aidIdx]?.text, onNote: note }); });
  $('#send').onclick = async () => { const t = $('#reply').value.trim(); if (t) { $('#reply').value = ''; await act('volunteer', '/api/message', { id: d.id, from: 'volunteer', vid: me.id, lang: L, text: t }); } };
  drawMini(d);
  if ($('#vJourney')) { vjNode ||= document.createElement('div'); $('#vJourney').replaceWith(vjNode); vj ||= mountRelayStrip(vjNode, { simSpeed: cfg.simSpeed, size: 'sm', theme: 'dark', focus: 'volunteer', label: 'SIMULATED VOLUNTEER' });
    vj.update({ id: d.id, hospital: d.hospital, triage: { category: d.category }, ai: d.ai, volunteers: [{ ...me, id: me.id, first: 'You' }] }); }
  rideFrom(d);
  if (voiceOn && spokenFor !== d.id && me.status !== 'alerted') { spokenFor = d.id; readAloud(d); }
}

let vjNode = null, vj = null;
async function drawMini(d) {
  const el = $('#mini');
  if (mini) { mini.remove(); mini = null; }
  mini = await makeMap(el, { theme: 'dark', center: d.scene, zoom: 14, zoomControl: false, nh16: true });
  const layer = L.layerGroup().addTo(mini);
  L.marker(d.scene, { icon: icon('<div class="pulse-marker"></div>', '', [22, 22]) }).addTo(layer);
  const pts = [d.scene, [d.me.lat, d.me.lon]];
  if (d.route?.geometry) { L.polyline(d.route.geometry, { color: '#5AA9F0', weight: 4, dashArray: '2 8', lineCap: 'round' }).addTo(layer); pts.push(...d.route.geometry); }
  L.marker(d.me.status === 'arrived' || d.me.status === 'handed over' ? d.scene : [d.me.lat, d.me.lon], { icon: icon('<div class="vmark"></div>', '', [14, 14]) }).addTo(layer);
  mini.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 16, animate: false });
}

// Animated rider on the route (SIMULATED volunteer). It starts when the server says "en route", moves at the
// simulated ETA and sim speed, and reaches the crash only when the server sends "arrived".
let rideRaf = 0, rideSlow = 0, prevStatus = {};
function rideFrom(d) {
  const me = d.me, key = d.id + ':' + me.id, was = prevStatus[key];
  prevStatus[key] = me.status;
  if (was === 'en route' && me.status === 'arrived') celebrate(document.body, "You're on scene. Thank you.");
  cancelAnimationFrame(rideRaf); clearTimeout(rideSlow);
  const t0 = me.acceptedAt || Date.now(), dur = (me.etaMin * 60000) / (cfg.simSpeed || 20);
  const step = () => {
    cancelAnimationFrame(rideRaf);
    const g = document.querySelector('.ride-me'); if (!g) return;
    const ch = g.querySelector('.ch-rider');
    let p = 1;
    if (me.status === 'en route') p = Math.min(0.96, (Date.now() - t0) / dur);
    g.setAttribute('transform', `translate(${Math.round(30 + p * 236)} 56)`);
    ch.classList.toggle('rolling', me.status === 'en route' && p < 0.96);
    clearTimeout(rideSlow);
    if (me.status === 'en route' && p < 0.96) { if (!reduced()) rideRaf = requestAnimationFrame(step); rideSlow = setTimeout(step, 1000); }
  };
  step();
}
