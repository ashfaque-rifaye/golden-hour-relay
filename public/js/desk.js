// 108 desk (demo sign-in, role "desk"). Queue on the left; the incident in the centre with the witness's words in
// the original language next to "What we understood"; "Right hospital, not nearest" and who has responded on the right.
// Everything downstream of the report (volunteers, 108, hospital replies) is simulated and says so.
import { mountRelayStrip } from './characters.js';
import { $, h, esc, config, connect, makeMap, icon, hospitalMarker, animateAlong, srcLangLabel, signInGate, signOut, act, post, aiTag, mountAiPill, initTheme } from './common.js';
initTheme();

const cfg = await config();
for (const s of cfg.scenarios) $('#scSel').append(h('option', { value: s.id }, `${s.id} · ${s.title}`));
$('#out').onclick = signOut;
mountAiPill($('#aiPill'));
const aiFresh = new Set();   // incidents whose Gemini update just arrived (one highlight)
const session = await signInGate('desk');
$('#who').textContent = `Signed in as ${session.username} (demo)`;

const store = new Map();
let selected = null, map = null, hospLayer, layers, built = false, journey = null;
const markers = {};          // per incident: { vols: {vid: marker}, amb, group } so animations survive re-renders
const animated = new Set();

connect('desk', {
  incident: (d) => { const isNew = !store.has(d.id); store.set(d.id, d); if (isNew || !selected) select(d.id, true); else if (d.id === selected) render(false); renderQueue(); },
  metrics: (d) => { const inc = store.get(d.id); if (inc) { inc.metrics = d.metrics; if (d.id === selected) renderLatency(inc); } },
  message: (m) => { const inc = store.get(m.id); if (inc) { (inc._msgs ||= []).push(m); if (m.id === selected) render(false); } },
  'incident:update': (u) => { aiFresh.add(u.id); if (u.id === selected) render(false); },
  reset: () => location.reload(),
});

$('#callBtn').onclick = async () => {
  const s = cfg.scenarios.find(x => x.id === $('#scSel').value);
  await post('/api/trigger', { scenarioId: s.id, channel: '112-call', text: s.transcript, device: 'erss-112-call-' + s.id });
};

function select(id, fit) { selected = id; renderQueue(); render(fit); }
const ago = (t) => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// Golden-hour countdown ring: 60 minutes from the report, updated every second. Colour steps only, no flashing.
const GOLDEN = 60 * 60 * 1000;
function ghState(t0) {
  const left = Math.max(0, GOLDEN - (Date.now() - t0)), m = Math.floor(left / 60000), sec = Math.floor(left / 1000) % 60;
  return { left, frac: left / GOLDEN, txt: left ? `${m}:${String(sec).padStart(2, '0')}` : 'over', cls: !left ? 'over' : left < 10 * 60000 ? 'red' : left < 20 * 60000 ? 'amber' : '', min: Math.ceil(left / 60000) };
}
function ring(t0, size, stroke, cls) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, g = ghState(t0), mid = size / 2;
  return `<span class="ghr-ring ${cls} ${g.cls}" data-gh="${t0}" data-c="${c.toFixed(2)}" style="width:${size}px;height:${size}px" role="img" aria-label="Golden hour: ${g.left ? g.min + ' minutes left' : 'over'}">` +
    `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="trk" cx="${mid}" cy="${mid}" r="${r}" stroke-width="${stroke}"/>` +
    `<circle class="arc" cx="${mid}" cy="${mid}" r="${r}" stroke-width="${stroke}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - g.frac)).toFixed(2)}"/></svg>` +
    `<span class="lbl"><b>${g.txt}</b><small>GOLDEN HR</small></span></span>`;
}
const ringEl = (...a) => { const t = document.createElement('template'); t.innerHTML = ring(...a); return t.content.firstChild; };
function tickRings() {
  for (const el of document.querySelectorAll('[data-gh]')) {
    const g = ghState(+el.dataset.gh);
    el.querySelector('.arc').setAttribute('stroke-dashoffset', (+el.dataset.c * (1 - g.frac)).toFixed(2));
    el.querySelector('b').textContent = g.txt;
    el.classList.toggle('amber', g.cls === 'amber'); el.classList.toggle('red', g.cls === 'red'); el.classList.toggle('over', g.cls === 'over');
    el.setAttribute('aria-label', `Golden hour: ${g.left ? g.min + ' minutes left' : 'over'}`);
  }
}
setInterval(() => { document.querySelectorAll('[data-ago]').forEach(el => { el.textContent = ago(+el.dataset.ago); }); tickRings(); }, 1000);
const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;

function headline(inc) {
  const f = inc.facts || {}, v = (f.vehicles || []).map(x => x.replace('_', '-'));
  const what = v.length > 1 ? `${cap(v[0])} vs ${v[1]}` : v.length ? cap(v[0]) + ' crash' : 'Road crash';
  const who = f.consciousness === 'unresponsive' ? 'someone unconscious' : f.no_injury || f.injured_count === 0 ? 'nobody hurt' : f.injured_count > 1 ? `${f.injured_count} hurt` : f.injured_count === 1 ? 'one person hurt' : 'injuries unknown';
  return `${what}, ${who}`;
}

const seenQ = new Set();
const isFresh = (id) => { if (seenQ.has(id)) return false; seenQ.add(id); return true; };
function renderQueue() {
  const list = [...store.values()].reverse();
  $('#qh').textContent = `Queue · ${list.length} open`;
  $('#queue').innerHTML = '';
  for (const inc of list) {
    const c = inc.triage.category;
    $('#queue').append(h('button', { class: `q ${c}${inc.id === selected ? ' sel' : ''}`, onclick: () => select(inc.id, true), 'aria-pressed': String(inc.id === selected) },
      h('div', { class: 'top' }, h('b', { class: `sevtxt ${c}` }, c.toUpperCase()), h('span', { class: 'muted', 'data-ago': inc.createdAt }, ago(inc.createdAt))),
      h('div', { class: 't' }, headline(inc)), h('div', { class: 's' }, `${inc.place} · ${inc.corroboration} source${inc.corroboration > 1 ? 's' : ''}`), ringEl(inc.createdAt, 44, 4, 'ghr-mini')));
    if (isFresh(inc.id)) $('#queue').lastChild.classList.add('rd-in');
  }
}

function build() {
  if (built) return; built = true;
  $('#centre').innerHTML = `<div class="mapcard"><div id="map" class="map" role="img" aria-label="Map: scene, chosen hospital route (green), nearest hospital (dashed grey), volunteers (blue) and 108"></div></div>
    <div class="maphud" aria-hidden="true"><span><i style="background:#22C55E"></i>Right hospital route</span><span><i style="background:#8A8F96"></i>Nearest (dashed)</span><span><i style="background:#5AA9F0"></i>First-aiders (demo)</span><span><i style="background:#60A5FA"></i>108 (demo)</span></div>`;
  $('#side').innerHTML = `<div id="deskJourney" class="desk-journey"></div>
    <div class="incH" id="incH"></div>
    <div class="cells" id="cells"></div>
    <div class="words" id="words"></div>
    <div class="acts" id="acts"></div>
    <div id="sideInfo" class="stack" style="gap:12px"></div>
    <details class="more" id="dTrace"><summary>What happened and how fast <span class="tag real" style="margin-left:6px">Measured</span></summary><div class="in">
      <ul class="tlist" id="timeline"></ul><div class="lat" id="lat"></div><p class="fine" id="latNote"></p></div></details>
    <details class="more" id="dSev"><summary>Why we think it's this serious</summary><div class="in" id="sev"></div></details>
    <details class="more" id="dPol"><summary>Police copy (no reporter identity)</summary><div class="in"><div class="police" id="police"></div></div></details>`;
  if (!document.documentElement.classList.contains('embed')) journey = mountRelayStrip($('#deskJourney'), { simSpeed: cfg.simSpeed, size: 'sm', theme: 'dark' });
  makeMap($('#map'), { theme: 'dark', center: cfg.corridor.center, zoom: 11 }).then(m => {
    map = m; hospLayer = L.layerGroup().addTo(map); layers = { inc: L.layerGroup().addTo(map), mov: L.layerGroup().addTo(map) };
    for (const v of cfg.volunteers) L.marker([v.lat, v.lon], { icon: icon('<div class="vmark idle"></div>', '', [10, 10]) }).bindTooltip(`${v.first} · first-aider (demo)`, { className: 'gh' }).addTo(map);
    drawHospitals(null);
    const inc = store.get(selected); if (inc) drawMap(inc, true);
  });
}
function drawHospitals(chosenId) { if (!hospLayer) return; hospLayer.clearLayers(); for (const hs of cfg.hospitals) hospitalMarker(hs, { chosen: hs.id === chosenId }).addTo(hospLayer); }

function render(fit) {
  const inc = store.get(selected); if (!inc) return;
  build();
  const t = inc.triage, f = inc.facts || {}, src = inc.sources[0];
  $('#incH').innerHTML = `<div class="stack" style="gap:6px"><div class="fine"><span class="mono">${esc(inc.id)}</span> · reported <span data-ago="${inc.createdAt}">${ago(inc.createdAt)}</span> ago by ${src.channel === '112-call' ? 'a practice 112 caller' : 'someone at the scene (name hidden)'} · ${esc(inc.place)}</div><h1>${esc(headline(inc))}</h1></div>
    <div class="row" style="gap:12px;flex:none">${ring(inc.createdAt, 76, 6, 'ghr-big')}<div class="badge ${t.category}">${esc(t.category.toUpperCase())}</div></div>`;
  const yn = (v, yes, no = 'No', unk = 'Unknown') => v === true || v === 'yes' ? yes : v === false || v === 'no' ? no : unk;
  $('#cells').innerHTML = [
    ['Hurt', f.injured_count == null ? 'Unknown' : f.injured_count === 0 ? 'Nobody' : `${f.injured_count} ${f.injured_count > 1 ? 'people' : 'person'}`],
    ['Breathing', { unknown: 'Unknown', normal: 'Normal', difficult: 'Difficult', not_breathing: 'Not breathing', absent: 'Not breathing' }[f.breathing] || cap(String(f.breathing || 'Unknown'))],
    ['Helmet', yn(f.helmet, 'Yes')],
    ['Bleeding', f.heavy_bleeding ? (f.head_injury ? 'Head' : 'Heavy') : 'Not reported'],
  ].map(([k, v], i) => `<div><div class="k">${k}${byAI(inc, CELL_KEYS[i]) ? ' ' + aiTag('Gemini', { twinkle: true, title: 'Added by Gemini; the rules engine missed it' }) : ''}</div><div class="v">${esc(v)}</div></div>`).join('');
  const msgs = (inc._msgs || []).slice(-3);
  const fresh = aiFresh.delete(inc.id);
  $('#words').innerHTML = `<div class="row"><span class="eyebrow grow">${src.text ? `What they said · ${esc(srcLangLabel(src.lang))}` : 'What they said'}</span>${inc.corroboration > 1 ? `<span class="tag real">${inc.corroboration} separate reports</span>` : ''}</div>
    <div class="orig" lang="${esc(String(src.lang || '').split('-')[0])}">${esc(src.text) || '<i>They sent their location without words. We treat it as serious until someone confirms.</i>'}</div>
    ${(inc.photos || []).length ? `<div class="eyebrow">Photos from the scene · ${inc.photos.length}</div><div class="ph-strip" id="deskPhotos">${inc.photos.map((p, i) => `<a href="${esc(p.src)}" target="_blank" rel="noopener" aria-label="Open photo ${i + 1}"><img src="${esc(p.src)}" alt="Scene photo ${i + 1} from the person who reported"></a>`).join('')}</div>` : ''}
    ${inc.located?.accuracyM ? `<div class="fine">Location tagged by their phone GPS, within ${esc(inc.located.accuracyM)} m.</div>` : ''}
    <div class="und">What we understood ${aiMark(inc)}: ${esc(inc.factsEn.join(', ') || 'no details')}.</div>
    ${inc.extraction?.translation_en ? `<div class="ai-box${fresh ? ' ai-new' : ''}" lang="en">${aiTag('Gemini translation', { twinkle: true })} "${esc(inc.extraction.translation_en)}"</div>` : ''}
    ${inc.extraction?.summary_en ? `<div class="ai-box${fresh ? ' ai-new' : ''}" lang="en">${aiTag('Gemini summary', { twinkle: true })} ${esc(inc.extraction.summary_en)}</div>` : ''}
    <div class="fine">${engineLine(inc)}${inc.extraction.unsupported_script ? ' This script is not covered offline: ask the caller questions.' : ''}</div>
    ${msgs.map(m => `<div class="fine" style="border-top:1px solid var(--line);padding-top:6px"><b>${esc(m.from)} (${esc(m.lang)}):</b> ${esc(m.text)}${m.translations?.en && m.lang !== 'en' ? ` · EN: ${esc(m.translations.en)}` : ''}</div>`).join('')}`;
  const a = inc.ambulance;
  $('#acts').innerHTML = `<button class="btn primary" disabled title="In this demo the ambulance is sent automatically">${a ? `Ambulance sent · ${esc(a.status)}` : 'No ambulance needed'}</button>
    <button class="btn" id="msgBtn">Message the person who reported</button>
    <button class="btn" id="corrBtn">Add a second practice caller</button>`;
  $('#msgBtn').onclick = async () => { const text = prompt('Message to the person who reported (we translate it into their language):', 'Help is coming. Is the person breathing?'); if (text) await act('desk', '/api/message', { id: inc.id, from: 'desk', lang: 'en', text }); };
  $('#corrBtn').onclick = () => post('/api/trigger', { lat: inc.scene[0] + 0.0004, lon: inc.scene[1] + 0.0003, channel: '112-call', device: 'erss-second-caller-' + inc.id, text: 'Highway pe accident hua hai, ek aadmi behosh hai, khoon beh raha hai, jaldi ambulance bhejo', place: inc.place });
  renderSide(inc);
  journey?.update(inc);
  renderTimeline(inc); renderLatency(inc);
  $('#sev').innerHTML = `<div class="fine">${esc(t.label)} · about ${Math.round(t.p * 100)}% chance it is serious. This is a rough guide built from standard first-response checklists, not yet tested on Indian hospital data.</div>
    <div class="contrib">${t.contributions.slice(0, 8).map(x => `<span>${esc(x.label)}</span><span class="num">+${x.w}</span>`).join('') || '<span>No severity signals</span>'}</div>`;
  $('#police').textContent = JSON.stringify(inc.police, null, 1);
  if (map) drawMap(inc, fit);
}

const CELL_KEYS = [['injured_count'], ['breathing'], ['helmet'], ['heavy_bleeding', 'head_injury']];
const byAI = (inc, keys) => { const fs = inc.ai?.factSource || {}; return keys.some(k => fs[k] && fs[k] !== 'rules'); };
function aiMark(inc) {
  if (inc.ai?.pending) return aiTag('Gemini checking…', { twinkle: true });
  if (inc.ai && inc.ai.engine !== 'rules') return aiTag('Gemini', { twinkle: true, title: `Checked by ${inc.ai.engine} in ${inc.ai.ms} ms` });
  return '';
}
function engineLine(inc) {
  const a = inc.ai || {};
  if (a.engine && a.engine !== 'rules') return `Rules engine first (${a.rulesMs ?? '<1'} ms, alerts sent), then ${esc(a.engine)} on Vertex AI in ${a.ms} ms. ${a.added?.length ? 'Gemini added: ' + esc(a.added.join(', ').replaceAll('_', ' ')) + '.' : 'Gemini agreed with the rules.'} Gemini never lowers severity.`;
  if (a.pending) return `Rules engine in ${inc.extraction.ms} ms; Gemini is checking the words now.`;
  return `Understood by the offline rules engine in ${inc.extraction.ms} ms.${a.error ? ' Gemini unavailable: rules used.' : ''}`;
}

function renderSide(inc) {
  const hs = inc.hospital, c = hs?.comparison, a = inc.ambulance;
  const right = hs?.chosen, near = hs?.nearest;
  const pa = inc.preAlert?.status;
  $('#sideInfo').innerHTML = `<div class="eyebrow">The right hospital, not just the nearest</div>
    ${right ? `<div class="hosp right"><div class="top"><b>${esc(right.short)}</b><b class="ok">${right.etaMin} min</b></div><div class="s">${esc(right.trauma)} · ${inc.needsLabels.length ? 'has ' + esc(inc.needsLabels.join(', ')) : 'can treat'} · chosen</div></div>
      ${near && near.id !== right.id ? `<div class="hosp"><div class="top"><b style="color:#4A4F56">${esc(near.short)}</b><b class="dim">${near.etaMin} min</b></div><div class="s">Nearest${near.missing?.length ? ', but no ' + esc(near.missing.join(', ')) : ''}</div></div>` : '<p class="fine">The nearest hospital is also the right one.</p>'}
      ${c && !c.sameHospital && c.savedMin != null ? `<p class="saved"><b>${c.savedMin} min sooner</b> to definitive care than going to the nearest first (${c.nearestEtaMin} + ${c.didoMin} assumed door-in-door-out + ${c.transferMin} transfer).</p>` : ''}
      ${hs.mciPlan ? `<p class="saved"><b>Mass casualty:</b> split across ${hs.mciPlan.map(x => esc(x.short) + ' (' + x.etaMin + ' min)').join(', ')}.</p>` : ''}
      <p class="fine">${hs.withinGoldenHour ? 'Arrival is inside the golden hour' : 'Arrival is beyond the golden hour'} (about ${hs.arrivalAfterCrashMin} min after the crash). Capability tags are assumptions, not verified with hospitals.</p>`
      : '<p class="fine">Nobody is hurt, so no hospital heads-up.</p>'}
    <div class="eyebrow" style="margin-top:8px">Who has responded</div>
    <div class="resp">
      ${inc.volunteers.map(v => `<div><span>Volunteer ${esc(v.first)}</span><span class="${v.status === 'declined' ? 'dim' : v.status === 'alerted' ? 'wait' : 'ok'}">${esc(cap(v.status))}${v.status === 'en route' ? ' · ' + Math.round(v.etaMin) + ' min' : ''}</span></div>`).join('') || '<div><span>No volunteer within 3 km</span></div>'}
      ${a ? `<div><span>108 · ${esc(a.base)}</span><span class="${a.status === 'en route to scene' ? 'wait' : 'ok'}">${esc(cap(a.status))}</span></div>` : ''}
      ${right ? `<div><span>${esc(right.short)} emergency</span><span class="${pa === 'accepted' ? 'ok' : 'wait'}">${pa === 'accepted' ? 'Accepted' : 'Awaiting reply'}</span></div>` : ''}
    </div>
    <p class="fine">This is a demo. No real ambulance or hospital is contacted.</p>`;
}

function drawMap(inc, fit) {
  layers.inc.clearLayers();
  drawHospitals(inc.hospital?.chosen?.id);
  const L_ = layers.inc;
  L.marker(inc.scene, { icon: icon('<div class="pulse-marker"></div>', '', [22, 22]), zIndexOffset: 1000 }).bindTooltip(`${inc.id} · ${inc.place}`, { className: 'gh', direction: 'top', offset: [0, -12] }).addTo(L_);
  const bounds = [inc.scene];
  if (inc.routeToNearest) { L.polyline(inc.routeToNearest.geometry, { color: '#8A8F96', weight: 3, opacity: .9, dashArray: '6 7' }).addTo(L_); bounds.push(...inc.routeToNearest.geometry); }
  if (inc.routeToHospital) { L.polyline(inc.routeToHospital.geometry, { color: '#22C55E', weight: 5, opacity: .95 }).addTo(L_); bounds.push(...inc.routeToHospital.geometry); }
  else if (inc.hospital?.chosen) bounds.push([inc.hospital.chosen.lat, inc.hospital.chosen.lon]);
  if (!markers[inc.id]) { for (const k of Object.keys(markers)) layers.mov.removeLayer(markers[k].group); markers[inc.id] = { vols: {}, group: L.layerGroup().addTo(layers.mov) }; }
  else if (!layers.mov.hasLayer(markers[inc.id].group)) { for (const k of Object.keys(markers)) layers.mov.removeLayer(markers[k].group); markers[inc.id].group.addTo(layers.mov); }
  const mk = markers[inc.id];
  for (const v of inc.volunteers) {
    const route = v.route?.geometry;
    if (route) L.polyline(route, { color: '#5AA9F0', weight: 3, opacity: v.status === 'declined' ? .25 : .9 }).addTo(L_);
    const cls = v.status === 'arrived' || v.status === 'handed over' ? 'arrived' : v.status === 'declined' ? 'idle' : '';
    let m = mk.vols[v.id];
    if (!m) m = mk.vols[v.id] = L.marker([v.lat, v.lon], { zIndexOffset: 800 }).addTo(mk.group);
    m.setIcon(icon(`<div class="vmark ${cls}"></div>`, '', [14, 14]));
    m.unbindTooltip().bindTooltip(`${v.first} · ${v.status} · ${v.etaMin} min`, { className: 'gh', direction: 'right', offset: [8, 0] });
    if (v.status === 'arrived' || v.status === 'handed over') { cancelAnimationFrame(m._anim); m.setLatLng(inc.scene); }
    const key = `${inc.id}:${v.id}:${v.status}`;
    if (v.status === 'en route' && route && !animated.has(key)) { animated.add(key); animateAlong(m, route, (v.etaMin * 60 / cfg.simSpeed) * 1000); }
    bounds.push([v.lat, v.lon]);
  }
  const a = inc.ambulance;
  if (a) {
    if (a.route) L.polyline(a.route, { color: '#60A5FA', weight: 3, opacity: .85 }).addTo(L_);
    if (!mk.amb) mk.amb = L.marker(a.from, { icon: icon('<div class="amark"></div>', '', [18, 18]), zIndexOffset: 850 }).addTo(mk.group);
    mk.amb.unbindTooltip().bindTooltip(`108 · ${a.status}`, { className: 'gh', direction: 'left' });
    if (a.status === 'at scene') { cancelAnimationFrame(mk.amb._anim); mk.amb.setLatLng(inc.scene); }
    if (a.status === 'arrived at hospital' && inc.hospital?.chosen) { cancelAnimationFrame(mk.amb._anim); mk.amb.setLatLng([inc.hospital.chosen.lat, inc.hospital.chosen.lon]); }
    const k1 = `${inc.id}:amb:${a.status}`;
    if (a.status === 'en route to scene' && a.route && !animated.has(k1)) { animated.add(k1); animateAlong(mk.amb, a.route, (a.toSceneS / cfg.simSpeed) * 1000); }
    if (a.status === 'transporting' && inc.routeToHospital && !animated.has(k1)) { animated.add(k1); animateAlong(mk.amb, inc.routeToHospital.geometry, (a.toHospitalS / cfg.simSpeed) * 1000); }
    bounds.push(a.from);
  }
  if (fit) map.fitBounds(L.latLngBounds(bounds).pad(0.15), { maxZoom: 14, animate: false });
}

function renderTimeline(inc) {
  const ul = $('#timeline'); ul.innerHTML = '';
  for (const e of inc.timeline) ul.append(h('li', {}, h('span', { class: 'ms' }, e.ms < 10000 ? `${e.ms} ms` : `${(e.ms / 1000).toFixed(1)} s`), h('span', {}, e.label)));
}
function renderLatency(inc) {
  if (!$('#lat')) return;
  const m = inc.metrics || {}, s = m.screens || {};
  const cell = (label, v) => `<div><b>${v != null ? Math.round(v) : '–'}</b><span>${label} ms</span></div>`;
  $('#lat').innerHTML = cell('witness', s.witness) + cell('volunteer', s.volunteer) + cell('desk', s.desk) + cell('hospital', s.hospital) + cell('district', s.dm);
  $('#latNote').textContent = `Pipeline: extract ${m.extractMs ?? '–'} ms · triage ${m.triageMs ?? '–'} ms · hospital and volunteers ready ${m.rankMs ?? '–'} ms (routing: ${inc.hospital?.source || '–'}). Measured on this machine, from the report reaching the server to each screen's acknowledgement.`;
}
