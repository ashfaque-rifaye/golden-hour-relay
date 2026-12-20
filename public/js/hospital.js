// Hospital (demo sign-in, role "hospital"): a Pulsara-style pre-alert card. Summary, ETA, Accept / Can't take.
// The hospital is simulated; acceptance is checked on the server.
import { mountRelayStrip } from './characters.js';
import { $, h, esc, config, connect, qs, signInGate, signOut, act, langName, aiTag, aiStatus, speak, svg } from './common.js';

const cfg = await config();
const ai = await aiStatus();
let follow = qs.get('h') || 'follow';
$('#hsel').append(h('option', { value: 'follow' }, 'Follow pre-alerts (demo)'));
for (const x of cfg.hospitals) $('#hsel').append(h('option', { value: x.id, selected: x.id === follow }, x.short));
$('#hsel').onchange = (e) => { follow = e.target.value; render(); };
$('#out').onclick = signOut;
const session = await signInGate('hospital');
$('#who').textContent = `Signed in as ${session.username} (demo)`;

const alerts = new Map();
const ticked = new Set();   // readiness checklist ticks, kept across re-renders ("<incident>:<item>")
const PREP = { 'Trauma centre (L1/L2)': 'Activate the trauma team', 'CT 24x7': 'CT room on standby', Neurosurgery: 'Page the neurosurgeon on call', 'Blood bank': 'Blood bank: O-negative, 2 units, cross-match', 'Emergency surgery': 'Theatre and surgeon alerted', 'ICU / ventilator': 'Hold an ICU bed and ventilator', Orthopaedics: 'Orthopaedics on call' };

connect('hospital', {
  prealert: (d) => { const prev = alerts.get(d.id); alerts.set(d.id, { ...d, receivedAt: prev && prev.hospitalId === d.hospitalId ? prev.receivedAt : Date.now() }); render(); },
  reset: () => location.reload(),
});
setInterval(() => { for (const el of document.querySelectorAll('[data-eta]')) el.textContent = etaLeft(+el.dataset.eta, +el.dataset.t0); updateJourney(); }, 1000);
// Road journey: the ambulance coming to this hospital, positioned by the pre-alert's ETA (simulated clock).
let journey = null, jAlert = null;
function updateJourney() {
  const a = jAlert; if (!a) return;
  journey ||= mountRelayStrip($('#hJourney'), { simSpeed: cfg.simSpeed, size: 'sm', focus: 'ambulance' });
  const eta = a.etaMin ?? a.transportEtaMin, left = etaLeft(eta, a.receivedAt), amb = String(a.ambulanceStatus || 'dispatching');
  const hosp = cfg.hospitals.find(x => x.id === a.hospitalId);
  journey.update({ id: a.id, hospital: { short: hosp?.short || 'Hospital' }, preAlert: { status: a.preAlert?.status || 'sent' }, admitted: amb === 'arrived at hospital', ai: a.ai,
    ambulance: { status: amb, etaLeftMin: Math.max(0, left), progress: amb === 'transporting' && eta ? Math.max(0, Math.min(.98, 1 - left / eta)) : null } });
}
function etaLeft(etaMin, t0) { return Math.max(0, Math.round(etaMin - (Date.now() - t0) / 1000 * cfg.simSpeed / 60)); }

function render() {
  const list = [...alerts.values()].filter(a => follow === 'follow' || a.hospitalId === follow).reverse();
  const show = follow === 'follow' ? list[0]?.hospitalId : follow;
  const hosp = cfg.hospitals.find(x => x.id === show);
  $('#hname').textContent = hosp ? `${hosp.short} · Emergency` : 'Emergency department';
  $('#caps').innerHTML = hosp ? [['Trauma level', hosp.trauma], ['CT 24x7', hosp.ct], ['Neurosurgery', hosp.neuro], ['Blood bank', hosp.blood], ['Emergency surgery', hosp.surgery], ['ICU', hosp.icu], ['Orthopaedics', hosp.ortho], ['Cashless (PM-JAY / PM-RAHAT)', hosp.cashless]]
    .map(([k, v]) => `<span>${k}</span><b>${v === true ? 'Yes' : v === false ? 'No' : esc(v)}</b>`).join('') : 'Follows the latest pre-alert.';
  const shown = list.filter(a => a.hospitalId === show);
  jAlert = shown[0] || null; $('#hJourney').classList.toggle('hidden', !jAlert); if (jAlert) updateJourney();
  if (!shown.length) { $('#incoming').innerHTML = '<div class="empty"><b style="color:var(--ink);font-size:18px">No incoming patients</b><span>Pre-alerts appear here seconds after a crash is reported.</span></div>'; return; }
  $('#incoming').innerHTML = shown.map(a => {
    const st = a.preAlert?.status, c = a.comparison;
    const eta = a.etaMin ?? a.transportEtaMin;
    return `<article class="pa ${esc(a.category)}" aria-label="Pre-alert ${esc(a.id)}">
      <div class="hd"><span class="sev ${esc(a.category)}">${esc(a.severity)}</span><span class="fine">${a.injured ?? '?'} patient${a.injured > 1 ? 's' : ''} · ${a.corroboration} report${a.corroboration > 1 ? 's' : ''} · ${st === 'provisional' ? 'provisional (little information)' : esc(st || '')}</span><span class="grow"></span><span class="tk">PRE-ALERT</span><span class="fine mono">${esc(a.id)}</span></div>
      <div class="bd"><div class="stack" style="gap:12px">
        <h2>${esc(a.facts.join(', ') || 'No details yet')}</h2>
        ${a.factsLocal ? `<div class="local" lang="${esc(a.localLang)}">${esc(a.factsLocal.join(' · '))} <span class="fine">(${esc(langName(a.localLang))})</span></div>` : ''}
        ${a.aiSummary ? `<div class="ai-box" lang="en">${aiTag('Gemini summary', { twinkle: true, title: `Written by ${a.ai?.engine || 'Gemini'} from the witness words` })} ${esc(a.aiSummary)}</div>` : a.ai?.pending ? `<div class="fine">${aiTag('Gemini checking…', { twinkle: true })}</div>` : ''}
        <div class="fine">From ${esc(a.place)}${a.transcriptEn ? ` · ${aiTag('Gemini translation')} "${esc(a.transcriptEn)}"` : ''}</div>
        <div class="row" style="flex-wrap:wrap"><button class="btn light sm" data-hear="${esc(a.id)}">${svg('speaker', 16)}Hear pre-alert${ai.chirp ? ' ' + aiTag('Voice: Chirp 3', { twinkle: true }) : ''}</button></div>
        ${a.needs.length ? `<div class="needs">${a.needs.map(n => `<span class="need">${esc(n)}</span>`).join('')}</div>` : ''}
        ${c && !c.sameHospital ? `<div class="fine">Sent here instead of the nearest hospital (${c.nearestEtaMin} min away${c.nearestMissing?.length ? ', no ' + esc(c.nearestMissing.join(', ')) : ''}).</div>` : ''}
        ${a.mciPlan ? `<div class="fine"><b>Mass casualty:</b> patients split across ${a.mciPlan.map(x => esc(x.short)).join(', ')}.</div>` : ''}
      </div>
      <div class="eta"><span class="eyebrow">Ambulance ETA</span><span class="n" data-eta="${eta}" data-t0="${a.receivedAt}">${etaLeft(eta, a.receivedAt)}</span><span class="fine">min (simulated clock)</span><span class="fine">${esc(a.ambulanceStatus || 'dispatching')}</span></div></div>
      <div class="perf" aria-hidden="true"><i></i></div>
      ${a.needs.length ? `<div class="rd-ready"><div class="ready-h"><b>Readiness checklist</b><span class="cnt">${a.needs.filter((n, i) => ticked.has(a.id + ':' + i)).length}/${a.needs.length} ready</span></div>
        <ul class="ready">${a.needs.map((n, i) => `<li><label><input type="checkbox" data-tick="${esc(a.id)}:${i}"${ticked.has(a.id + ':' + i) ? ' checked' : ''}>${esc(PREP[n] || n)}</label></li>`).join('')}</ul></div>` : ''}
      ${st === 'accepted' ? '<div class="done">Accepted. Trauma team on standby.</div>' : st === 'diverted' ? '<div class="done div">You can\'t take this patient. The desk is finding the next hospital.</div>'
        : `<div class="acts"><button class="btn big" data-act="divert" data-id="${esc(a.id)}">Can't take</button><button class="btn go big" data-act="accept" data-id="${esc(a.id)}">Accept</button></div>`}
    </article>`;
  }).join('');
  for (const b of document.querySelectorAll('[data-hear]')) b.onclick = () => { const a = alerts.get(b.dataset.hear); if (a) speak(`${a.severity}. ${a.aiSummary || a.facts.join(', ')}. Ambulance in about ${etaLeft(a.etaMin ?? a.transportEtaMin, a.receivedAt)} minutes.`, 'en'); };
  for (const c of document.querySelectorAll('[data-tick]')) c.onchange = () => { if (c.checked) ticked.add(c.dataset.tick); else ticked.delete(c.dataset.tick); const card = c.closest('.rd-ready'); const all = card.querySelectorAll('[data-tick]'); card.querySelector('.cnt').textContent = `${[...all].filter(x => x.checked).length}/${all.length} ready`; };
  for (const b of document.querySelectorAll('[data-act]')) b.onclick = () => act('hospital', '/api/prealert', { incidentId: b.dataset.id, action: b.dataset.act });
}
