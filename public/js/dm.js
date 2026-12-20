// District office (demo sign-in, role "dm"): a few calm totals plus the sealed-identity reward desk.
// Unseal and claim decisions are checked on the server: without the DM role they return 403.
import { $, h, esc, connect, fmtTime, signInGate, signOut, act, svg } from './common.js';

$('#out').onclick = signOut;
const session = await signInGate('dm');
$('#who').textContent = `Signed in as ${session.username} (demo)`;
const cases = new Map();
const revealed = {};   // code -> identity, only in this screen's memory
let sel = null;
const LABEL = { trigger: 'Crash reported', corroboration: 'Independent second report', volunteer_arrived: 'Volunteer on scene (GPS geofence)', ambulance_at_scene: '108 at scene', handover: 'Handover to 108', hospital_accepted: 'Hospital accepted pre-alert', hospital_admission: 'Victim admitted', claim_prefilled: 'Rah-Veer claim pre-filled', identity_unsealed: 'Identity unsealed (audited)', ai_refined: 'Gemini re-read the words (AI)' };

connect('dm', {
  dmcase: (d) => { const isNew = !cases.has(d.id); cases.set(d.id, d); if (isNew) sel = d.id; render(); },
  reset: () => location.reload(),
});

function render() {
  const all = [...cases.values()];
  const helpers = all.reduce((n, c) => n + c.helpers.length, 0), claims = all.filter(c => c.claim).length, broken = all.filter(c => !c.chainCheck.ok).length;
  $('#totals').innerHTML = all.length ? `<span class="n">${all.length}</span> case${all.length > 1 ? 's' : ''} · <span class="n">${helpers}</span> sealed helper${helpers === 1 ? '' : 's'} · <span class="n">${claims}</span> claim${claims === 1 ? '' : 's'} ready · ${broken ? `<span style="color:var(--red-ink)">${broken} evidence chain${broken > 1 ? 's' : ''} broken</span>` : 'every evidence chain verifies'}` : 'No cases yet.';
  $('#cases').innerHTML = '';
  for (const c of all.reverse()) $('#cases').append(h('button', { class: 'case' + (c.id === sel ? ' sel' : ''), onclick: () => { sel = c.id; render(); } },
    h('b', {}, c.id), h('span', { class: 'fine' }, c.place), h('span', { class: 'fine' }, `${c.helpers.length} Good Samaritan${c.helpers.length === 1 ? '' : 's'} · ${c.claim ? 'claim ready' : c.status}`)));
  const c = cases.get(sel); if (!c) return;
  const ok = c.chainCheck.ok, cl = c.claim;
  const row = (k, v, auto = true) => `<div class="fr"><div>${k}</div><div>${v}${auto ? '<span class="auto">AUTO</span>' : ''}</div></div>`;
  const p = cl?.prefilled;
  $('#detail').innerHTML = `
    <div class="row" style="flex-wrap:wrap"><h2 style="font-family:var(--head);font-size:24px;font-weight:800" class="grow">${esc(c.id)} · ${esc(c.place)}</h2><span class="tag ${ok ? 'real' : 'sim'}">${ok ? 'EVIDENCE CHAIN VERIFIED' : 'CHAIN BROKEN AT #' + c.chainCheck.brokenAt}</span></div>
    <div class="fine">${esc(c.severity)} · reported ${fmtTime(c.createdAt)}${c.hospital ? ' · taken to ' + esc(c.hospital) + ' (simulated)' : ''}</div>
    <div class="eyebrow">Good Samaritans</div>
    ${c.helpers.map(g => `<div class="gs"><span>${svg(revealed[g.code] ? 'unlock' : 'lock', 22)}</span><div class="grow"><div class="code">${esc(g.code)}</div><div class="fine">${esc(g.role)} · ${esc(g.action)}</div>${revealed[g.code] ? `<div class="identity">${esc(revealed[g.code].name || '')} · ${esc(revealed[g.code].phone || '')}<div class="fine" style="color:#C9CCD0">Released to the District Appraisal Committee. Logged in the evidence chain.</div></div>` : ''}</div></div>`).join('') || '<p class="fine">No helper identities recorded yet.</p>'}
    ${cl ? `<div class="form">
      <div class="fh"><div class="grow"><b>Rah-Veer (Good Samaritan) award proposal</b><div class="fine">${esc(cl.scheme)}</div></div><div class="amount">₹25,000</div></div>
      ${row('Incident', esc(p.incident_id))}${row('Date and time', esc(new Date(p.date_time).toLocaleString('en-IN')))}${row('Location', esc(p.location) + ' <span class="mono fine">' + esc(p.gps) + '</span>')}
      ${row('Victim taken to', esc(p.victim_hospital))}${row('Admission record', esc(p.admission))}${row('Injury category', esc(p.injury_category))}
      ${row('Within golden hour', p.within_golden_hour ? 'Yes' : 'No')}${row('Good Samaritans', p.helpers.map(x => `<span class="mono">${esc(x.code)}</span> · ${esc(x.role)}: ${esc(x.action)}`).join('<br>'))}
      ${row('Evidence chain head', `<span class="mono fine">${esc(p.evidence_chain_head.slice(0, 24))}…</span> (${p.evidence_entries} entries)`)}
      ${row('Status', `<b>${esc(cl.status)}</b>`, false)}
    </div>
    <p class="fine">${esc(cl.proposal_note)}</p>
    <div class="unseal">
      <b>Release an identity to the District Appraisal Committee</b>
      <div class="row" style="flex-wrap:wrap"><select id="uCode" aria-label="Good Samaritan code">${c.helpers.map(g => `<option value="${esc(g.code)}">${esc(g.code)} (${esc(g.role)})</option>`).join('')}</select><input id="uReason" class="grow" style="min-width:220px" aria-label="Reason" value="Rah-Veer payout verification, DLAC meeting"></div>
      <div class="row" style="flex-wrap:wrap"><button class="btn primary" id="uBtn">${svg('unlock', 18, '#fff')}Unseal (logged)</button><span class="fine" id="uMsg">A reason is required. Every unseal is written to the evidence chain and checked on the server (DM role only).</span></div>
    </div>
    <div class="row" style="flex-wrap:wrap"><button class="btn go big" id="approve">Approve ₹25,000</button><button class="btn big" id="ret">Return for clarification</button></div>
    <p class="fine">To be completed by the committee: ${cl.to_be_completed_by_committee.map(esc).join(' · ')}</p>`
    : `<div class="card"><b>Waiting for hospital admission</b><p class="fine" style="margin-top:4px">The Rah-Veer claim fills itself in from the evidence chain when the victim is admitted (simulated). The helper does not need to visit a police station.</p></div>`}
    <section class="ledger" aria-label="Audit ledger">
      <div class="ledger-h"><b>Audit ledger</b><span class="fine">Tamper-evident evidence chain (SHA-256) · ${c.chain.length} entries</span><span class="tag ${ok ? 'real' : 'sim'}">${ok ? 'VERIFIED' : 'BROKEN'}</span></div>
      <ol class="chain">${c.chain.map(e => `<li class="${e.type === 'identity_unsealed' ? 'unsealed' : ''}"><span class="li-n">#${e.i}</span><span class="li-t">${fmtTime(e.t)}</span><div class="li-b"><b>${esc(LABEL[e.type] || e.type)}</b><div class="fine">${esc(summary(e))}</div><div class="hh">${e.hash}… ← ${e.prev}…</div></div></li>`).join('')}</ol>
      <p class="fine">Police see this incident only as "verified Good Samaritan" codes. In a pilot the vault key would sit with the district office (HSM or KMS).</p></section>`;
  if (!cl) return;
  $('#uBtn').onclick = async () => {
    const code = $('#uCode').value; const r = await act('dm', '/api/unseal', { code, reason: $('#uReason').value });
    if (r.error) $('#uMsg').textContent = r.error; else { revealed[code] = r.identity; render(); }
  };
  $('#approve').onclick = () => act('dm', '/api/claim', { incidentId: c.id, action: 'approve' });
  $('#ret').onclick = () => act('dm', '/api/claim', { incidentId: c.id, action: 'return' });
}

function summary(e) {
  const d = e.data || {};
  if (e.type === 'trigger') return `${d.channel} · GPS ${d.scene?.map(x => x.toFixed(4)).join(', ')} · device ${d.device}${d.helper ? ' · ' + d.helper : ''}`;
  if (e.type === 'volunteer_arrived') return `${d.helper} · ${d.geofence}${d.beforeEms ? ' · before 108' : ''}`;
  if (e.type === 'hospital_admission') return `${d.hospital} · ${d.simulatedMinutesAfterReport} sim-min after report`;
  if (e.type === 'identity_unsealed') return `${d.code} by ${d.by}: ${d.reason}`;
  if (e.type === 'corroboration') return `${d.channel} · ${d.independent_sources} independent sources`;
  return Object.entries(d).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join(' · ');
}
