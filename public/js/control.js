// Presenter view (/demo, aliases /stage and /control): pick a crash, play its voice note, watch the relay.
// A slim "what just happened" strip lights up as the relay runs, and the pane that changed is outlined.
// The page holds ONE live stream (window.__ghrHub, created in demo.html); the five panes and this script all
// subscribe to it. This script does NOT acknowledge messages, so measured latencies stay those of the screens.
import { $, h, esc, post, config, srcLangLabel, me, signInGate, mountAiPill, initTheme } from './common.js';
initTheme();
import { mountRelayStrip, witness } from './characters.js';

const cfg = await config();
mountAiPill($('#aiPill'));
for (const s of cfg.scenarios) $('#sc').append(h('option', { value: s.id }, `${s.id} · ${s.title} (${srcLangLabel(s.lang)})`));
$('#speed').value = String(cfg.simSpeed);

const PANE = { w: 'witness phone (1)', v: 'volunteer phone (2)', d: '108 desk (3)', h: 'hospital (4)', m: 'district office (5)' };
const STEPS = [
  { k: 'report', t: 'Report received', pane: 'w' },
  { k: 'facts', t: 'Report understood', pane: 'd' },
  { k: 'severity', t: 'How serious it is', pane: 'd' },
  { k: 'hospital', t: 'Right hospital chosen', pane: 'h' },
  { k: 'volunteers', t: 'First-aiders asked', pane: 'v', sim: true },
  { k: 'amb', t: '108 told', pane: 'd', sim: true },
  { k: 'sealed', t: "Helper's name kept private", pane: 'm' },
  { k: 'claim', t: 'Reward claim ready', pane: 'm' },
];
let state = {};            // k -> { st: 'done'|'skip'|'wait', d: detail }
let current = null;        // incident id the strip follows
const shown = new Set();   // steps already revealed for the current incident
const queue = [];
let pumping = false;

function drawFlow() {
  $('#flow').innerHTML = '';
  STEPS.forEach((s, i) => {
    const x = state[s.k];
    const visible = x && shown.has(s.k);
    const cls = visible ? (x.st === 'done' ? 'done' : x.st === 'skip' ? 'skip' : 'wait') : '';
    const detail = visible ? x.d : `shown on the ${PANE[s.pane]}`;
    $('#flow').append(h('div', { class: `fs ${cls}${s.sim ? ' sim' : ''}`, 'data-k': s.k, title: `${s.t}: ${detail}${s.sim ? ' (demo)' : ''}`, onclick: () => visible && highlight(s.pane) },
      h('span', { class: 'k' }, String(i + 1)), h('span', { class: 't' }, s.t)));
  });
}
drawFlow();
// animated, SIMULATED responders: positioned only by the incident events below (see characters.js)
const strip = mountRelayStrip($('#relaystrip'), { simSpeed: cfg.simSpeed, size: 'md', theme: 'dark' });
$('#wAv').innerHTML = `<svg viewBox="-30 -118 64 124">${witness()}</svg>`;
function witnessCalls() { const w = $('#wAv .ch-witness'); w.classList.remove('calling'); void w.getBBox(); w.classList.add('calling'); setTimeout(() => w.classList.remove('calling'), 5000); }

let hlTimer = null;
function highlight(pane) {
  document.querySelectorAll('.pane.hl').forEach(t => t.classList.remove('hl'));
  const t = document.querySelector(`.pane[data-pane="${pane}"]`); if (!t) return;
  t.classList.add('hl'); clearTimeout(hlTimer); hlTimer = setTimeout(() => t.classList.remove('hl'), 2200);
}

/** Update a step; reveal new ones one at a time (0.6 s apart) so a viewer can follow, even though the relay itself
 *  finishes them within milliseconds. `instant` is used for history replayed after a reload. */
function setStep(k, st, d, instant = false) {
  const prev = state[k];
  if (prev && prev.st === st && prev.d === d) return;
  state[k] = { st, d };
  if (shown.has(k)) { drawFlow(); return; }
  if (instant) { shown.add(k); drawFlow(); return; }
  if (st === 'wait' && k !== 'claim') return;
  if (!queue.includes(k)) queue.push(k);
  pump();
}
function pump() {
  if (pumping) return;
  const order = STEPS.map(s => s.k);
  queue.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const k = queue.shift(); if (!k) return;
  pumping = true;
  shown.add(k); drawFlow();
  const el = document.querySelector(`.fs[data-k="${k}"]`); el?.classList.add('just');
  const step = STEPS.find(s => s.k === k);
  if (state[k].st !== 'wait') highlight(step.pane);
  $('#relayState').textContent = `${step.t}: see the ${PANE[step.pane]}`;
  setTimeout(() => { pumping = false; if (queue.length) pump(); else settle(); }, 650);
}
function settle() {
  const claim = state.claim;
  if (claim?.st === 'done') $('#relayState').textContent = 'Reward ready: the district office (5) can now pay the person who helped';
  else if (Object.keys(state).length) $('#relayState').textContent = 'Relay running: the claim waits for hospital admission';
}

function resetFlow(id) { current = id; state = {}; shown.clear(); queue.length = 0; drawFlow(); if (!id) strip.reset(); }

function fromIncident(inc, instant) {
  if (inc.id !== current) {
    if (!instant && current && inc.id < current) return;   // ignore updates to older incidents
    resetFlow(inc.id);
  }
  strip.update(inc, { replay: instant });
  const src = inc.sources?.[0] || {};
  setStep('report', 'done', `${src.channel || 'report'}${src.text ? ' · ' + srcLangLabel(src.lang) : ' · no words'}`, instant);
  setStep('facts', 'done', `${(inc.factsEn || []).length} facts · ${inc.extraction?.ms ?? '–'} ms`, instant);
  setStep('severity', 'done', inc.triage?.label || '', instant);
  const hc = inc.hospital?.chosen;
  setStep('hospital', hc ? 'done' : 'skip', hc ? `${hc.short} · ${hc.etaMin} min` : 'not needed: no injury', instant);
  const n = (inc.volunteers || []).length;
  setStep('volunteers', n ? 'done' : 'skip', n ? `${n} within ${cfg.alertRadiusM / 1000} km ` : inc.triage?.category === 'none' ? 'not needed' : 'none in range: 108 only', instant);
  setStep('amb', inc.ambulance ? 'done' : 'skip', inc.ambulance ? `${inc.ambulance.status} (sim)` : 'not needed', instant);
  const codes = (inc.helperCodes || []).length + (inc.volunteers || []).filter(v => v.code).length;
  setStep('sealed', codes ? 'done' : 'skip', codes ? `${codes} helper number${codes > 1 ? 's' : ''}` : 'no identity given', instant);
  if (!state.claim) setStep('claim', 'wait', 'waits for hospital admission (sim)', instant);
}
function fromDM(c, instant) {
  if (c.id !== current) return;
  if (c.claim) setStep('claim', 'done', `₹25,000 filled in · ${c.chainCheck?.ok ? 'records intact' : 'records changed'}`, instant);
}

// live channel: subscribe to the page's single hub stream (no extra EventSource).
window.__ghrHub.subscribe('control', (msg) => {
  const instant = Boolean(msg.replay);
  if (msg.type === 'incident') fromIncident(msg.data, instant);
  else if (msg.type === 'dmcase') fromDM(msg.data, instant);
  else if (msg.type === 'flash' && msg.data?.kind === 'new' && !instant) { if (msg.data.id !== current) resetFlow(msg.data.id); witnessCalls(); }
  else if (msg.type === 'reset') { resetFlow(null); }
  else if (msg.type === 'incident:update' && !instant && msg.data?.ai) $('#relayState').textContent = `Gemini read the witness words in ${msg.data.ai.ms} ms${msg.data.ai.added?.length ? ' and added: ' + msg.data.ai.added.join(', ').replaceAll('_', ' ') : ': agrees with the rules engine'} (see the 108 desk, 3)`;
}, (ok) => { const el = $('#conn'); el.className = ok ? 'conn on' : 'conn'; el.title = ok ? 'One live stream for all five panes' : 'Disconnected: retrying'; });

// ---- controls
$('#play').onclick = () => {
  $('#relayState').textContent = 'Voice note playing on the witness phone…';
  highlight('w');
  $('#fw').contentWindow.postMessage({ cmd: 'play', scenarioId: $('#sc').value }, location.origin);
};
$('#watch').onclick = () => {
  const done = STEPS.filter(s => shown.has(s.k) && state[s.k]?.st === 'done');
  if (!done.length) { $('#relayState').textContent = 'Nothing yet: play a voice note first'; highlight('w'); return; }
  done.forEach((s, i) => setTimeout(() => {
    highlight(s.pane);
    const el = document.querySelector(`.fs[data-k="${s.k}"]`); el?.classList.remove('just'); void el?.offsetWidth; el?.classList.add('just');
    $('#relayState').textContent = `${s.t}: see the ${PANE[s.pane]}`;
    if (i === done.length - 1) setTimeout(settle, 900);
  }, i * 900));
};
$('#speed').onchange = (e) => post('/api/sim', { speed: Number(e.target.value) }).then(() => location.reload());
$('#reset').onclick = async () => { await post('/api/reset'); setTimeout(() => location.reload(), 150); };

// ---- demo sign-in for the role panes (the presenter account holds all four roles)
const ROLES = ['volunteer', 'desk', 'hospital', 'dm'];
const reloadPanes = () => ['fv', 'fd', 'fh', 'fm'].forEach(id => { $('#' + id).src = $('#' + id).src; });
me().then(s => { if (!(s.signedIn && ROLES.every(r => s.roles.includes(r)))) $('#signbar').classList.remove('hidden'); });
$('#signin').onclick = async () => { await signInGate(ROLES, { prefill: '9999900000' }); $('#signbar').classList.add('hidden'); reloadPanes(); };
