// Benchmark for the README "Results" section. Writes results/bench.json and results/bench.md.
//
//   node scripts/bench.mjs                 offline: cached OSRM routes + rules engine (reproducible, no network)
//   node scripts/bench.mjs --live          live OSRM public demo server (needs internet; falls back to cache)
//   node scripts/bench.mjs --e2e http://localhost:5310   also measure SSE delivery over HTTP to a running server
//   node scripts/bench.mjs --runs 10       repetitions per scenario for latency (default 5)
//
// What it measures (all on the 12 scripted scenarios in data/scenarios.json):
//   1. Pipeline latency: trigger -> facts -> triage -> hospital ranked -> volunteers alerted -> pre-alert sent,
//      and trigger -> message written to each of the 5 role channels (in-process SSE clients).
//   2. Triage decision and right-hospital vs nearest-hospital for every scenario.
//   3. Sensitivity of "minutes saved" to the door-in-door-out assumption (20 / 45 / 90 min).
//   4. Extraction accuracy of the offline rules engine against the author's labels.
// It never calls an LLM (ANTHROPIC_API_KEY is blanked) so the numbers describe the free offline path.
import { performance } from 'node:perf_hooks';
import { EventEmitter } from 'node:events';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const argv = process.argv.slice(2);
const LIVE = argv.includes('--live');
const E2E = argv.includes('--e2e') ? argv[argv.indexOf('--e2e') + 1] : null;
const RUNS = argv.includes('--runs') ? Number(argv[argv.indexOf('--runs') + 1]) : 5;
process.env.OFFLINE = LIVE ? '' : '1';
process.env.ANTHROPIC_API_KEY = '';
process.env.LLM = '0';      // measure the free, offline extraction path
process.env.BHASHINI_API_KEY = '';

const { ROOT, CONFIG } = await import('../server/env.js');
const bus = await import('../server/bus.js');
const { trigger, resetAll } = await import('../server/pipeline.js');
const { extractRules } = await import('../server/extract.js');
const { triage } = await import('../server/triage.js');
const { rankHospitals } = await import('../server/hospitals.js');
const { routeStats, cacheInfo } = await import('../server/routing.js');
const { findVolunteers, nearestAmbulance } = await import('../server/volunteers.js');

const SCEN = JSON.parse(readFileSync(path.join(ROOT, 'data', 'scenarios.json'), 'utf8')).scenarios;
const ROLES = ['desk', 'hospital', 'witness', 'volunteer', 'dm'];
const ROLE_MSG = { desk: 'incident', hospital: 'prealert', witness: 'witness', volunteer: 'volunteer', dm: 'dmcase' };
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const p95 = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)] : null; };
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);

// ---------------------------------------------------------------- in-process SSE clients (one per role)
const recv = [];
const fakeReqs = ROLES.map(role => {
  const req = new EventEmitter();
  const res = { writeHead() {}, write(s) { if (s.startsWith('data:')) { const m = JSON.parse(s.slice(6)); recv.push({ role, t: performance.now(), type: m.type, id: m.data && m.data.id }); } } };
  bus.addClient(req, res, role);
  return req;
});

// ---------------------------------------------------------------- 1. latency
const lat = [];      // per run rows
const witness = { name: 'Bench Witness', phone: '+91 90000 00000' };
for (let run = 0; run < RUNS; run++) {
  for (const s of SCEN) {
    resetAll(); bus.clearHistory(); recv.length = 0;
    const t0 = performance.now();
    const inc = await trigger({ channel: s.channel, text: s.transcript, lat: s.lat, lon: s.lon, place: s.place, scenarioId: s.id, witness, device: 'bench-' + s.id, allowLive: LIVE, simulate: false });
    const deliver = {};
    for (const role of ROLES) {
      const m = recv.find(x => x.role === role && x.type === ROLE_MSG[role] && x.id === inc.id);
      deliver[role] = m ? r2(m.t - t0) : null;
    }
    lat.push({ run, id: s.id, ...inc.metrics, deliver, routing: inc.hospital.source });
  }
}
await new Promise(r => setTimeout(r, 200));

const latSummary = {};
for (const k of ['extractMs', 'triageMs', 'rankMs', 'volunteersAlertedMs', 'preAlertMs', 'totalMs']) {
  const v = lat.map(x => x[k]).filter(x => x != null);
  latSummary[k] = { median: r2(med(v)), p95: r2(p95(v)), n: v.length };
}
const deliverSummary = {};
for (const role of ROLES) {
  const v = lat.map(x => x.deliver[role]).filter(x => x != null);
  deliverSummary[role] = { median: r2(med(v)), p95: r2(p95(v)), n: v.length };
}

// ---------------------------------------------------------------- 2. triage + right vs nearest
const decisions = [];
for (const s of SCEN) {
  const ex = extractRules(s.transcript);
  const t = triage(ex.facts);
  const h = await rankHospitals([s.lat, s.lon], t, { allowLive: LIVE });
  const c = h.comparison;
  decisions.push({
    id: s.id, lang: s.lang, title: s.title, category: t.category, label: t.label, p: t.p, uncertain: t.uncertain, mci: t.mci,
    needs: t.needs, chosen: h.chosen?.short || null, chosenTrauma: h.chosen?.trauma || null, chosenEtaMin: h.chosen?.etaMin ?? null,
    nearest: h.nearest?.short || null, nearestEtaMin: h.nearest?.etaMin ?? null, nearestMissing: h.nearest?.missing || [],
    sameHospital: c ? c.sameHospital : null, extraDriveMin: c?.extraDriveMin ?? 0, transferMin: c?.transferMin ?? null,
    nearestFirstMin: c?.nearestFirstMin ?? null, savedMin: c?.savedMin ?? 0, arrivalAfterCrashMin: h.arrivalAfterCrashMin,
    withinGoldenHour: h.withinGoldenHour, routing: h.source, mciPlan: h.mciPlan?.map(x => `${x.short} (${x.etaMin})`) || null, reason: h.reason,
  });
}

// ---------------------------------------------------------------- 2b. first volunteer vs 108 (SIMULATED positions)
const responders = [];
for (const s of SCEN) {
  const v = await findVolunteers([s.lat, s.lon], { allowLive: LIVE });
  const a = await nearestAmbulance([s.lat, s.lon], { allowLive: LIVE });
  const first = v.alerted[0];
  responders.push({ id: s.id, alerted: v.alerted.length, firstMin: first ? r1(first.etaS / 60) : null, mode: first?.mode || null, ambMin: r1(a.best.etaS / 60), ambBase: a.best.name });
}

// ---------------------------------------------------------------- 3. door-in-door-out sensitivity
const dido = [];
for (const s of SCEN) {
  const t = triage(extractRules(s.transcript).facts);
  if (!t.bypass) continue;
  const row = { id: s.id };
  for (const d of [20, 45, 90]) {
    const h = await rankHospitals([s.lat, s.lon], t, { allowLive: LIVE, didoMin: d });
    row['dido' + d] = h.comparison?.sameHospital ? 0 : h.comparison?.savedMin ?? null;
  }
  dido.push(row);
}

// ---------------------------------------------------------------- 4. extraction accuracy vs author labels
const FIELDS = ['injured_count', 'consciousness', 'breathing', 'heavy_bleeding', 'trapped', 'head_injury'];
const acc = Object.fromEntries(FIELDS.map(f => [f, { right: 0, n: 0, misses: [] }]));
let falsePos = 0; const fpList = [];
for (const s of SCEN) {
  const f = extractRules(s.transcript).facts;
  for (const k of FIELDS) {
    const truth = s.truth[k];
    if (truth === null || truth === undefined) {
      if (typeof f[k] === 'boolean' && f[k] === true) { falsePos++; fpList.push(`${s.id}.${k}`); }
      continue;
    }
    acc[k].n++;
    if (f[k] === truth) acc[k].right++; else acc[k].misses.push(`${s.id}: got ${JSON.stringify(f[k])}, want ${JSON.stringify(truth)}`);
  }
}
const totRight = FIELDS.reduce((a, k) => a + acc[k].right, 0), totN = FIELDS.reduce((a, k) => a + acc[k].n, 0);

// ---------------------------------------------------------------- optional: SSE over HTTP to a running server
let e2e = null;
if (E2E) {
  e2e = { url: E2E, rows: [] };
  try {
    await fetch(E2E + '/api/reset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    const got = [];
    const ctrl = new AbortController();
    const streams = ROLES.map(async role => {
      const r = await fetch(`${E2E}/events?role=${role}&bench=1`, { signal: ctrl.signal });
      const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf('\n\n')) >= 0) {
          const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
          if (chunk.startsWith('data:')) { try { const m = JSON.parse(chunk.slice(5)); got.push({ role, t: performance.now(), type: m.type, id: m.data && m.data.id, replay: m.replay }); } catch {} }
        }
      }
    });
    await new Promise(r => setTimeout(r, 400));
    for (const s of SCEN.filter(x => x.id !== 'S11')) {
      await fetch(E2E + '/api/reset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      await new Promise(r => setTimeout(r, 100));
      got.length = 0;
      const t0 = performance.now();
      const res = await fetch(E2E + '/api/trigger', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scenarioId: s.id, channel: s.channel, text: s.transcript, witness, device: 'bench-e2e-' + s.id, simulate: false }) }).then(r => r.json());
      const httpMs = performance.now() - t0;
      await new Promise(r => setTimeout(r, 150));
      const row = { id: s.id, httpMs: r1(httpMs), serverTotalMs: res.metrics?.totalMs };
      for (const role of ROLES) { const m = got.find(x => x.role === role && x.type === ROLE_MSG[role] && x.id === res.id && !x.replay); row[role] = m ? r1(m.t - t0) : null; }
      e2e.rows.push(row);
    }
    ctrl.abort();
    await Promise.allSettled(streams);
    await fetch(E2E + '/api/reset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  } catch (e) { e2e.error = e.message; }
}

// ---------------------------------------------------------------- write results
const meta = {
  when: new Date().toISOString(), node: process.version, platform: `${os.type()} ${os.release()} ${os.arch()}`, cpu: os.cpus()[0]?.model,
  mode: LIVE ? 'live OSRM (router.project-osrm.org), cache fallback' : 'offline: cached OSRM routes, no network', extraction: 'offline rules engine (no LLM)',
  runs: RUNS, scenarios: SCEN.length, routeStats: { ...routeStats }, cache: cacheInfo(),
  assumptions: { pickupMin: CONFIG.pickupMin, didoMin: CONFIG.didoMin, alertRadiusM: CONFIG.alertRadiusM },
};
const out = { meta, responders, latency: { summary: latSummary, deliver: deliverSummary, rows: lat }, decisions, dido, extraction: { fields: acc, totalRight: totRight, totalN: totN, falsePositives: fpList }, e2e };
mkdirSync(path.join(ROOT, 'results'), { recursive: true });
const tag = LIVE ? '-live' : '';
writeFileSync(path.join(ROOT, 'results', `bench${tag}.json`), JSON.stringify(out, null, 1));

const L = [];
L.push(`# Benchmark results${LIVE ? ' (live OSRM)' : ' (offline)'}`, '');
L.push(`Generated by \`node scripts/bench.mjs${LIVE ? ' --live' : ''}${E2E ? ' --e2e ' + E2E : ''}\` on ${meta.when}.`, '');
L.push(`- Machine: ${meta.cpu}, ${meta.platform}, Node ${meta.node}`);
L.push(`- Routing: ${meta.mode}. Calls: live ${routeStats.live}, cache ${routeStats.cache}, straight-line estimate ${routeStats.estimate}, live failures ${routeStats.liveFailures}`);
L.push(`- Extraction: ${meta.extraction}. ${RUNS} runs x ${SCEN.length} scripted scenarios.`);
L.push(`- Golden-hour assumptions: pickup ${CONFIG.pickupMin} min, door-in-door-out ${CONFIG.didoMin} min, alert radius ${CONFIG.alertRadiusM / 1000} km`, '');
L.push('## 1. Latency from trigger (server side, ms)', '', '| Step (cumulative from trigger) | median | p95 |', '|---|---:|---:|');
const names = { extractMs: 'Facts extracted', triageMs: 'Triage scored', rankMs: 'Hospitals ranked, volunteers + ambulance found', volunteersAlertedMs: 'Volunteers alerted', preAlertMs: 'Hospital pre-alert sent', totalMs: 'Pipeline done' };
for (const [k, v] of Object.entries(latSummary)) L.push(`| ${names[k]} | ${v.median} | ${v.p95} |`);
L.push('', '| Message written to role channel (in-process SSE) | median | p95 |', '|---|---:|---:|');
for (const [k, v] of Object.entries(deliverSummary)) L.push(`| ${k} | ${v.median} | ${v.p95} |`);
if (e2e) {
  L.push('', `### SSE over HTTP to a running server (${E2E})`, '');
  if (e2e.error) L.push(`Failed: ${e2e.error}`);
  else {
    L.push('| Scenario | HTTP trigger round trip | desk | hospital | witness | volunteer | dm |', '|---|---:|---:|---:|---:|---:|---:|');
    for (const r of e2e.rows) L.push(`| ${r.id} | ${r.httpMs} | ${r.desk ?? '-'} | ${r.hospital ?? '-'} | ${r.witness ?? '-'} | ${r.volunteer ?? '-'} | ${r.dm ?? '-'} |`);
  }
}
L.push('', '## 2. Triage and right hospital vs nearest hospital', '');
L.push('| # | Lang | Triage (p) | Needs | Right hospital (min) | Nearest (min) | Nearest lacks | Nearest-first total* | Saved |', '|---|---|---|---|---|---|---|---:|---:|');
for (const d of decisions) {
  L.push(`| ${d.id} | ${d.lang} | ${d.label} (${d.p}) | ${d.needs.join(', ') || '-'} | ${d.chosen ? `${d.chosen} (${d.chosenEtaMin})` : '-'} | ${d.nearest ? `${d.nearest} (${d.nearestEtaMin})` : '-'} | ${!d.chosen ? '-' : d.sameHospital ? 'same' : d.nearestMissing.join(', ') || `nothing: cashless hospital preferred (+${d.extraDriveMin} min)`} | ${d.nearestFirstMin ?? '-'} | ${d.savedMin ?? '-'} |`);
}
for (const d of decisions) if (d.mciPlan) L.push('', `${d.id}: ${d.label}, ${d.mci ? 'mass-casualty (6+ injured): ' : ''}victims split across ${d.mciPlan.join(', ')}.`);
L.push('', `*Nearest-first total = drive to nearest + ${CONFIG.didoMin} min door-in-door-out + transfer drive to the capable hospital. "Saved" = that minus the direct drive to the right hospital. Only counted when the nearest hospital lacks something the injury needs.`);
L.push('', '## 2b. First volunteer vs nearest 108 base (illustrative: volunteer and base positions are fictional)', '', '| # | Volunteers alerted (3 km) | First volunteer ETA (min) | 108 ETA incl. 3 min chute (min) |', '|---|---:|---:|---:|');
for (const r of responders) L.push(`| ${r.id} | ${r.alerted} | ${r.firstMin ?? '-'}${r.mode ? ' (' + r.mode + ')' : ''} | ${r.ambMin} |`);
L.push('', 'Not evidence: the 26 volunteers and 5 ambulance bases were placed by the PoC author. The point is that the timing is computed on real roads, not that real volunteers exist at this density.');
L.push('', '## 3. Minutes saved vs the door-in-door-out assumption', '', '| # | DIDO 20 min | DIDO 45 min | DIDO 90 min |', '|---|---:|---:|---:|');
for (const r of dido) L.push(`| ${r.id} | ${r.dido20 ?? '-'} | ${r.dido45 ?? '-'} | ${r.dido90 ?? '-'} |`);
L.push('', '## 4. Extraction accuracy (offline rules engine vs author labels)', '', '| Field | correct / labelled |', '|---|---|');
for (const k of FIELDS) L.push(`| ${k} | ${acc[k].right} / ${acc[k].n}${acc[k].misses.length ? ' (misses: ' + acc[k].misses.join('; ') + ')' : ''} |`);
L.push(`| **all** | **${totRight} / ${totN}** |`, '', `False positives (field said true when the speaker did not mention it): ${fpList.length ? fpList.join(', ') : 'none'}.`);
L.push('', 'Caveat: the 12 transcripts and the labels were written by the PoC author, so this is a sanity check of the rules, not an independent accuracy estimate.');
writeFileSync(path.join(ROOT, 'results', `bench${tag}.md`), L.join('\n') + '\n');

console.log(L.join('\n'));
for (const r of fakeReqs) r.emit('close');
process.exit(0);
