// Tests: node scripts/test.mjs   (offline, no network, no keys). Writes results/test.md.
// Cases marked `known` document a limitation we have NOT fixed: they are reported, and do not fail the run.
import { EventEmitter } from 'node:events';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

process.env.OFFLINE = '1';
process.env.AI_OFFLINE = '1';   // Gemini and Chirp 3 off: tests stay deterministic (live check: npm run ai:live)
process.env.ANTHROPIC_API_KEY = '';
process.env.LLM = '0';
process.env.BHASHINI_API_KEY = '';

// Offline must mean offline: any network call fails the run.
let netCalls = 0;
globalThis.fetch = async (url) => { netCalls++; throw new Error('network call in offline test: ' + url); };

const { ROOT } = await import('../server/env.js');
const bus = await import('../server/bus.js');
const P = await import('../server/pipeline.js');
const { extractRules } = await import('../server/extract.js');
const { triage } = await import('../server/triage.js');
const vault = await import('../server/vault.js');
const R = await import('../server/routing.js');

const results = [];
function check(group, name, ok, detail = '', known = false) { results.push({ group, name, ok: !!ok, detail, known }); }

// ------------------------------------------------------------ 1. extraction: the 12 scripted scenarios
const SCEN = JSON.parse(readFileSync(path.join(ROOT, 'data', 'scenarios.json'), 'utf8')).scenarios;
for (const s of SCEN) {
  const f = extractRules(s.transcript).facts;
  const bad = Object.entries(s.truth).filter(([k, v]) => v !== null && f[k] !== v).map(([k, v]) => `${k}: got ${JSON.stringify(f[k])}, want ${JSON.stringify(v)}`);
  check('extraction (scripted scenarios)', `${s.id} ${s.lang}`, bad.length === 0, bad.join('; '));
}

// ------------------------------------------------------------ 2. extraction robustness (written for this test, not tuned on)
const ROBUST = [
  { lang: 'hi-Latn noisy ASR', text: 'bhai jaldi aao highway pe accident hua hai ek aadmi behosh pada hai khoon beh raha hai', want: { injured_count: 1, consciousness: 'unresponsive', heavy_bleeding: true } },
  { lang: 'Hinglish code-mixed', text: 'do log injured hain, ek ka leg toot gaya, dusra theek hai', want: { injured_count: 2, limb_fracture: true } },
  { lang: 'en panicked', text: 'oh god a car flipped over, I think three people inside, one guy is not moving', want: { injured_count: 3, consciousness: 'unresponsive', mechanism: 'rollover' } },
  { lang: 'hi range', text: '5-6 लोग घायल हैं, बस पलट गई', want: { injured_count: 6, mechanism: 'rollover' } },
  { lang: 'or', text: 'ଦୁଇ ଜଣ ଆହତ, ଜଣେ ଚେତା ନାହିଁ', want: { injured_count: 2, consciousness: 'unresponsive' } },
  { lang: 'bn', text: 'একজন অজ্ঞান, মাথা থেকে রক্ত পড়ছে', want: { consciousness: 'unresponsive', head_injury: true, heavy_bleeding: true } },
  { lang: 'ta', text: 'இரண்டு பேர் காயம், ஒருவர் மூச்சு விட சிரமப்படுகிறார்', want: { injured_count: 2, breathing: 'difficult' } },
  { lang: 'te', text: 'ఒకరు స్పృహ లేదు, చాలా రక్తం పోతోంది', want: { consciousness: 'unresponsive', heavy_bleeding: true } },
  { lang: 'en minor', text: 'scooter slipped, the girl has some scratches on her arm, she is talking normally', want: { minor_injury: true, consciousness: 'alert' }, triage: 'minor' },
  { lang: 'en no injury', text: 'small bump between two cars, nobody is hurt, everyone is fine', want: { injured_count: 0 }, triage: 'none' },
  { lang: 'tap only (no words)', text: '', want: {}, triage: 'serious', note: 'no information: safe default is SERIOUS, pre-alert provisional' },
  { lang: 'kn (unsupported script)', text: 'ಒಬ್ಬರು ಪ್ರಜ್ಞೆ ಇಲ್ಲ, ತುಂಬಾ ರಕ್ತ', want: { unsupported_script: true }, triage: 'serious', note: 'Kannada not in the offline lexicon: flagged, falls back to SERIOUS (provisional); needs LLM/Bhashini' },
  { lang: 'ml (unsupported script)', text: 'ഒരാൾക്ക് ബോധമില്ല, ധാരാളം രക്തം', want: { unsupported_script: true }, triage: 'serious' },
  { lang: 'en negation', text: 'he is not bleeding, he is conscious and talking', want: { heavy_bleeding: null, consciousness: 'alert' }, known: true, note: 'negation is not handled: "not bleeding" still sets bleeding (over-triage, the safe direction)' },
  { lang: 'hi negation', text: 'खून नहीं निकल रहा, होश में है', want: { heavy_bleeding: null, consciousness: 'alert' }, note: 'passes only because नहीं sits between खून and निकल; there is no general negation handling' },
  { lang: 'ur (Arabic script)', text: 'ایک آدمی بے ہوش ہے، بہت خون بہہ رہا ہے', want: { consciousness: 'unresponsive' }, known: true, note: 'Urdu script not in the offline lexicon (and not flagged as unsupported)' },
  { lang: 'prank / false report', text: 'just testing the app lol', want: {}, triage: 'serious', note: 'by design: text alone cannot detect a false report; treated as low-information SERIOUS. Mitigation: corroboration, device reputation, 112 call-back' },
];
for (const c of ROBUST) {
  const ex = extractRules(c.text);
  const f = { ...ex.facts, unsupported_script: ex.unsupported_script };
  const bad = Object.entries(c.want).filter(([k, v]) => f[k] !== v).map(([k, v]) => `${k}: got ${JSON.stringify(f[k])}, want ${JSON.stringify(v)}`);
  if (c.triage) { const t = triage(ex.facts); if (t.category !== c.triage) bad.push(`triage: got ${t.category}, want ${c.triage}`); }
  check('extraction robustness', `${c.lang}: "${c.text.slice(0, 48)}${c.text.length > 48 ? '...' : ''}"`, bad.length === 0, [bad.join('; '), c.note].filter(Boolean).join(' | '), !!c.known);
}

// ------------------------------------------------------------ 3. triage sanity
{
  const t = (text) => triage(extractRules(text).facts);
  const s = Object.fromEntries(SCEN.map(x => [x.id, t(x.transcript)]));
  check('triage', 'S01 unconscious rider, head bleed -> critical + neurosurgery', s.S01.category === 'critical' && s.S01.needs.includes('neuro'));
  check('triage', 'S05 minor scrapes, helmet worn -> not bypassed', !s.S05.bypass, s.S05.label);
  check('triage', 'S08 almost no information -> serious, provisional', s.S08.category === 'serious' && s.S08.uncertain, s.S08.label);
  check('triage', 'S10 8-10 hurt -> mass-casualty plan', s.S10.mci === true);
  check('triage', 'S11 nobody hurt -> no hospital', s.S11.category === 'none');
  check('triage', 'more red flags never lower p (monotonic)', t('ek aadmi ghayal hai').p <= t('ek aadmi ghayal hai, behosh hai').p && t('ek aadmi ghayal hai, behosh hai').p <= t('ek aadmi ghayal hai, behosh hai, khoon beh raha hai').p);
}

// ------------------------------------------------------------ 4. privacy: what each role screen receives
const captured = [];
const reqs = ['desk', 'hospital', 'witness', 'volunteer', 'dm', 'control'].map(role => {
  const req = new EventEmitter();
  bus.addClient(req, { writeHead() {}, write(s) { if (s.startsWith('data:')) captured.push({ role, raw: s }); } }, role);
  return req;
});
const W = { name: 'Testname Witnessperson', phone: '+91 98765 43210' };
const VOLS = JSON.parse(readFileSync(path.join(ROOT, 'data', 'volunteers.sim.json'), 'utf8')).volunteers;
P.resetAll(); bus.clearHistory(); captured.length = 0;
const s1 = SCEN.find(x => x.id === 'S01');
const inc = await P.trigger({ channel: 'voice', text: s1.transcript, lat: s1.lat, lon: s1.lon, place: s1.place, witness: W, device: 'test-1', allowLive: false, simulate: false });
await new Promise(r => setTimeout(r, 50));
for (const role of ['desk', 'hospital', 'witness', 'volunteer', 'dm']) {
  const msgs = captured.filter(m => m.role === role).map(m => m.raw);
  const leakName = msgs.some(m => m.includes('Testname') || m.includes('Witnessperson'));
  const leakPhone = msgs.some(m => m.includes('98765') || m.includes('9876543210'));
  const volPhones = VOLS.filter(v => msgs.some(m => m.includes(v.phone)));
  check('privacy', `${role} screen: no witness name/phone, no volunteer phone (${msgs.length} messages)`, msgs.length > 0 && !leakName && !leakPhone && volPhones.length === 0,
    [leakName && 'witness name leaked', leakPhone && 'witness phone leaked', volPhones.length && `volunteer phone leaked (${volPhones.length})`].filter(Boolean).join(', '));
}
{
  const pol = JSON.stringify(P.viewPolice(inc));
  const surnames = VOLS.map(v => v.name.split(' ').slice(-1)[0]).filter(n => n.length > 3);
  check('privacy', 'police copy: no names, only "verified Good Samaritan" codes', !pol.includes('Testname') && !pol.includes('98765') && !surnames.some(n => pol.includes(n)) && /verified Good Samaritan GS-/.test(pol));
  const code = inc.helpers.find(h => h.role === 'witness').code;
  check('privacy', 'witness gets a GS code', /^GS-[2-9A-Z]{4}-[2-9A-Z]{2}$/.test(code), code);
  const prev = vault.sealedPreview(code);
  check('privacy', 'vault stores ciphertext only (no plaintext name)', prev && !prev.ciphertextB64.includes('Testname'));

  // ------------------------------------------------------------ 5. vault + evidence chain
  let threw = false; try { vault.unseal(code, { by: 'test', reason: 'short' }); } catch { threw = true; }
  check('vault', 'unseal without a real reason is refused', threw);
  const u = vault.unseal(code, { by: 'DLAC test', reason: 'District Appraisal Committee payout verification' });
  check('vault', 'unseal with reason returns the identity', u.identity.name === W.name && u.identity.phone === W.phone);
  check('vault', 'unseal is written to the audit log and the evidence chain', vault.auditLog.some(a => a.code === code) && vault.getChain(inc.id).some(e => e.type === 'identity_unsealed'));
  threw = false; try { vault.unseal('GS-ZZZZ-ZZ', { by: 'x', reason: 'unknown code test case' }); } catch { threw = true; }
  check('vault', 'unknown code is refused', threw);
  check('chain', 'evidence chain verifies', vault.verifyChain(inc.id).ok);
  const chain = vault.getChain(inc.id);
  const saved = JSON.stringify(chain[0].data);
  chain[0].data.scene = [0, 0];                        // tamper: move the crash location
  const v = vault.verifyChain(inc.id);
  check('chain', 'editing an old entry is detected', !v.ok && v.brokenAt === 0, JSON.stringify(v));
  chain[0].data = JSON.parse(saved);
  check('chain', 'chain verifies again after restoring', vault.verifyChain(inc.id).ok);
}

// ------------------------------------------------------------ 6. corroboration / de-duplication
{
  const near = [s1.lat + 0.001, s1.lon + 0.001];   // ~150 m away
  const again = await P.trigger({ channel: 'call-112', text: 'Phulnakhara ke paas accident, aadmi behosh hai', lat: near[0], lon: near[1], device: 'test-2', allowLive: false, simulate: false });
  check('corroboration', 'second report within 400 m joins the same incident', again.id === inc.id && inc.sources.length === 2);
  check('corroboration', 'two independent devices confirm the pre-alert', inc.preAlert?.status === 'confirmed', inc.preAlert?.status);
  const far = SCEN.find(x => x.id === 'S12');
  const other = await P.trigger({ channel: 'tap', text: '', lat: far.lat, lon: far.lon, device: 'test-3', allowLive: false, simulate: false });
  check('corroboration', 'a report 30+ km away is a new incident', other.id !== inc.id);
  check('corroboration', 'tap with no words -> provisional pre-alert', other.preAlert?.status === 'provisional', other.preAlert?.status);
}

// ------------------------------------------------------------ 7. routing fallbacks
{
  const t = await R.table([20.0, 85.0], [[20.01, 85.01]], { allowLive: false });
  check('routing', 'point not in cache -> labelled straight-line estimate', t.source === 'estimate');
  const c = await R.table([s1.lat, s1.lon], [[20.2961, 85.8245]], { allowLive: false });
  check('routing', 'scenario point -> cached OSRM route', c.source === 'osrm-cache' || c.source === 'estimate', c.source);
  check('offline', 'no network calls were made in offline mode', netCalls === 0, `${netCalls} calls`);
}

// ------------------------------------------------------------ 8. live channel: one stream per page, many clients at once (Codex lead #3)
import http from 'node:http';
const { server } = await import('../server/index.js');
await new Promise(r => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;
function req(method, p, bodyObj, cookie) {
  return new Promise((resolve, reject) => {
    const data = bodyObj ? JSON.stringify(bodyObj) : null;
    const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers: { ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...(cookie ? { Cookie: cookie } : {}) } }, (res) => {
      let s = ''; res.on('data', c => s += c); res.on('end', () => { let j = null; try { j = JSON.parse(s); } catch {} resolve({ status: res.statusCode, json: j, headers: res.headers, text: s }); });
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
function sse(query) {
  return new Promise((resolve) => {
    const c = { got: [], buf: '' };
    c.req = http.get({ host: '127.0.0.1', port: PORT, path: '/events?' + query }, (res) => {
      c.status = res.statusCode;
      res.on('data', (d) => { c.buf += d; let i; while ((i = c.buf.indexOf('\n\n')) >= 0) { const block = c.buf.slice(0, i); c.buf = c.buf.slice(i + 2); const m = block.match(/^data: (.*)$/m); if (m) try { c.got.push(JSON.parse(m[1])); } catch {} } });
      resolve(c);
    });
  });
}
{
  const before = bus.clientCount();
  const queries = ['role=witness', 'role=volunteer', 'role=desk', 'role=hospital', 'role=dm', 'role=control', 'roles=witness,volunteer,desk,hospital,dm', 'role=desk', 'role=witness', 'roles=hospital,dm'];
  const cs = await Promise.all(queries.map(sse));
  await new Promise(r => setTimeout(r, 60));
  check('live channel', `${cs.length} concurrent SSE clients connect (HTTP 200)`, cs.every(c => c.status === 200) && bus.clientCount() - before === cs.length, `${bus.clientCount() - before} streams open`);
  const cfgRes = await req('GET', '/api/config');
  check('live channel', 'a normal request is answered while 10 streams are open', cfgRes.status === 200 && Array.isArray(cfgRes.json?.scenarios));
  const all = bus.publish('test-broadcast', { n: 1 }, { record: false });
  const deskOnly = bus.publish('test-desk', { n: 2 }, { to: ['desk'], record: false });
  await new Promise(r => setTimeout(r, 120));
  const gotAll = cs.filter(c => c.got.some(m => m.seq === all.seq)).length;
  check('live channel', `every one of ${cs.length} clients receives a broadcast update`, gotAll === cs.length, `${gotAll}/${cs.length}`);
  const gotDesk = queries.filter((q, i) => cs[i].got.some(m => m.seq === deskOnly.seq));
  check('live channel', 'a desk-only update reaches desk, control and the multiplexed presenter stream only', gotDesk.length === 4 && gotDesk.every(q => /desk|control/.test(q)), gotDesk.join(' | '));
  const multi = cs[6];
  check('live channel', 'one multiplexed stream counts once per role (presence) but is a single connection', bus.rolesOnline().dm >= 3 && bus.clientCount() - before === cs.length);
  for (const c of cs) c.req.destroy();
  await new Promise(r => setTimeout(r, 80));
  check('live channel', 'closed streams are removed', bus.clientCount() === before, `${bus.clientCount()} left`);
}

{
  const pages = ['/', '/demo', '/stage', '/control', '/witness', '/volunteer', '/desk', '/hospital', '/dm'];
  const got = await Promise.all(pages.map(p => req('GET', p)));
  check('live channel', 'every page route answers 200 (/, /demo and its /stage and /control aliases, five role screens)', got.every(r => r.status === 200), pages.map((p, i) => `${p} ${got[i].status}`).join(', '));
  const demo = got[1].text;
  check('live channel', 'the presenter view opens ONE multiplexed stream for its five panes (hub before the iframes)', /GHRHub\.create\(\[[^\]]*'witness'[^\]]*'dm'[^\]]*\]\)/.test(demo) && demo.indexOf('GHRHub.create') < demo.indexOf('<iframe'));
  // characters and animation (public/js/characters.js)
  const home = got[0].text;
  const chars = readFileSync(path.join(ROOT, 'public', 'js', 'characters.js'), 'utf8');
  const wjs = readFileSync(path.join(ROOT, 'public', 'js', 'witness.js'), 'utf8');
  const whtml = got[4].text;
  check('characters', 'landing page mounts the story scene, labelled as an illustration with simulated responders', /mountStory\(/.test(home) && /Illustration · Demo: these responders are pretend/.test(chars));
  check('characters', 'the witness REPORTING screen has no characters or animation (illustrations only after sending)',
    !/characters\.css[\s\S]*?<section id="idle"[\s\S]*?(class="ch|aid-ill|story)/.test(whtml) && !/aid-ill|class="ch /.test(whtml.slice(whtml.indexOf('<section id="idle"'), whtml.indexOf('<section id="active"')))
    && (wjs.match(/aidIllustration\(/g) || []).length === 1 && wjs.indexOf('aidIllustration(c.key)') > wjs.indexOf('function renderActive'));
  check('characters', 'every illustration and character honours prefers-reduced-motion', /prefers-reduced-motion: reduce/.test(readFileSync(path.join(ROOT, 'public', 'css', 'characters.css'), 'utf8')) && /prefers-reduced-motion/.test(chars));
  check('characters', 'presenter strip is labelled as a demo in plain words and moved only by incident events', /Demo: these responders are pretend/.test(chars) && /strip\.update\(inc/.test(readFileSync(path.join(ROOT, 'public', 'js', 'control.js'), 'utf8')));
}
// ------------------------------------------------------------ 8b. Raahat: rename, witness photos, place names
{
  const home = (await req('GET', '/')).text, wit = (await req('GET', '/witness')).text;
  const pages = await Promise.all(['/', '/witness', '/desk', '/demo', '/volunteer', '/dm'].map(p => req('GET', p)));
  check('raahat', 'every page I own is titled Raahat and none says "Golden Hour Relay"', pages.every(r => /<title>[^<]*Raahat[^<]*<\/title>/.test(r.text) && !/Golden Hour Relay/.test(r.text)), pages.map(r => r.status).join(','));
  check('raahat', 'headers use the new mark, not ghr-mark.svg', pages.every(r => !/ghr-mark\.svg/.test(r.text)) && /raahat-mark\.svg/.test(home));
  check('raahat', 'landing has the two entry buttons: "I saw a crash" -> /witness, "I\'m riding: turn on Raahat" -> /ride', /href="\/witness"[^>]*>[^<]*I saw a crash|I saw a crash/.test(home) && /href="\/ride"[^>]*>[\s\S]{0,400}?I'm riding: turn on Raahat/.test(home));
  check('raahat', 'every page sets the theme before paint (no flash)', pages.every(r => /<head>[\s\S]*?raahat\.theme[\s\S]*?<\/head>/.test(r.text)));
  check('raahat', 'witness keeps the recorder ids and adds the photo and location controls', ['typeBtn', 'transcript', 'send', 'thumb', 'slide', 'photoIn', 'photoList', 'locName', 'locAcc', 'realGps', 'landmark', 'loc'].every(id => wit.includes(`id="${id}"`)) && /accept="image\/\*"[^>]*capture="environment"[^>]*multiple/.test(wit));
  check('raahat', 'witness reporting screen has no jargon ("sealed", "simulated", "PII", "verified")', !/\bseal(ed)?\b|simulated|\bPII\b|verified/i.test(wit.slice(wit.indexOf('<section id="idle"'), wit.indexOf('<section id="active"'))));
  const P2 = await import('../server/pipeline.js');
  const tiny = 'data:image/jpeg;base64,' + Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 74, 70, 73, 70, 0, 1, 0xFF, 0xD9]).toString('base64');
  const big = 'data:image/jpeg;base64,' + Buffer.alloc(420 * 1024, 7).toString('base64');
  check('photos', 'checkPhotos: a small JPEG data URL is accepted', P2.checkPhotos([tiny]).photos?.length === 1);
  check('photos', 'checkPhotos: an oversized photo -> 413, a non-image -> 400, more than 3 -> 400, a non-list -> 400',
    P2.checkPhotos([big]).code === 413 && P2.checkPhotos(['data:text/html;base64,PGI+']).code === 400 && P2.checkPhotos(['https://x/y.jpg']).code === 400 && P2.checkPhotos([tiny, tiny, tiny, tiny]).code === 400 && P2.checkPhotos('x').code === 400);
  const s9 = SCEN.find(x => x.id === 'S05') || SCEN[4];
  const ok = await req('POST', '/api/trigger', { channel: 'text', text: s9.transcript, scenarioId: s9.id, photos: [tiny, tiny], device: 'photo-test', allowLive: false, located: { accuracyM: 12, at: Date.now(), source: 'gps' } });
  const incP = ok.json?.id && P2.incidents.get(ok.json.id);
  check('photos', 'POST /api/trigger with 2 small photos -> 200, stored on incident.photos', ok.status === 200 && incP?.photos?.length >= 2, `HTTP ${ok.status}`);
  check('photos', 'desk, hospital and volunteer views carry the photos; the witness view only a count', incP && P2.viewDesk(incP).photos.length >= 2 && P2.viewHospital(incP).photos.length >= 2 && P2.viewDesk(incP).photos[0].src.startsWith('data:image/jpeg') && P2.viewDesk(incP).located?.accuracyM === 12);
  const tooBig = await req('POST', '/api/trigger', { channel: 'tap', scenarioId: 'S01', photos: [big], device: 'photo-test-2', allowLive: false });
  const notImg = await req('POST', '/api/trigger', { channel: 'tap', scenarioId: 'S01', photos: ['data:application/pdf;base64,JVBERi0='], device: 'photo-test-3', allowLive: false });
  const four = await req('POST', '/api/trigger', { channel: 'tap', scenarioId: 'S01', photos: [tiny, tiny, tiny, tiny], device: 'photo-test-4', allowLive: false });
  check('photos', 'POST /api/trigger rejects an oversized photo (413), a non-image (400) and 4 photos (400)', tooBig.status === 413 && notImg.status === 400 && four.status === 400, `${tooBig.status}/${notImg.status}/${four.status}`);
  const pl = await req('GET', '/api/place?lat=20.2961&lon=85.8245');
  const bad = await req('GET', '/api/place?lat=x&lon=1');
  check('place', '/api/place names a GPS point offline (NH-16 place or nearest hospital) and refuses bad input', pl.status === 200 && typeof pl.json?.name === 'string' && pl.json.name.length > 2 && ['nh16', 'osm', 'coords'].includes(pl.json.source) && bad.status === 400, pl.json?.name);
  check('offline', 'no network calls from the photo and place tests', netCalls === 0, `${netCalls} calls`);
}
// ------------------------------------------------------------ 9. demo role sign-in, enforced on the server (Codex lead #2)
{
  // Sign-in is mobile + OTP. The server is in-process, so the test drives the same auth module it uses.
  const A = await import('../server/auth.js');
  A._resetOtp();
  const NUM = { presenter: '+919999900000', 'volunteer.ravi': '+919999900001', 'desk.khurda': '+919999900002', 'hospital.scb': '+919999900003', 'dm.khordha': '+919999900004' };
  const ck = (r) => (r.headers['set-cookie'] || [''])[0].split(';')[0];
  const login = async (u) => {
    const q = await req('POST', '/api/otp/request', { phone: NUM[u] });
    const r = await req('POST', '/api/otp/verify', { phone: NUM[u], code: q.json?.demoCode });
    return { ...r, cookie: ck(r) };
  };
  const dataFiles = ['demo-accounts.json', 'demo-numbers.md'].map(f => readFileSync(path.join(ROOT, 'data', f), 'utf8')).join('\n');
  const { existsSync } = await import('node:fs');
  check('sign-in', 'demo data holds numbers only: no passwords, hashes or codes, and the password file is gone',
    !/password|"hash"|"salt"|demoCode/i.test(dataFiles.replace(/There are no passwords\.|No passwords exist\./g, '')) && !existsSync(path.join(ROOT, 'data', 'demo-passwords.json')));
  const oldLogin = await req('POST', '/api/login', { username: 'dm.khordha', password: 'x' });
  check('sign-in', 'password sign-in is gone (/api/login -> 404)', oldLogin.status === 404, `HTTP ${oldLogin.status}`);
  const fmt = await req('POST', '/api/otp/request', { phone: '12345' });
  const unk = await req('POST', '/api/otp/request', { phone: '98765 43210' });
  check('sign-in', 'OTP: bad number format -> 400, unknown number -> 404', fmt.status === 400 && unk.status === 404, `${fmt.status}/${unk.status}`);
  const q1 = await req('POST', '/api/otp/request', { phone: '99999-00004' });
  check('sign-in', 'OTP: known number (any format) gets a 6-digit demo code, 5 min expiry', q1.status === 200 && /^\d{6}$/.test(q1.json?.demoCode || '') && q1.json.expiresIn === 300 && q1.json.phone === NUM['dm.khordha']);
  const wrong = String((Number(q1.json.demoCode) + 1) % 1e6).padStart(6, '0');
  const tries = [];
  for (let i = 0; i < 5; i++) tries.push(await req('POST', '/api/otp/verify', { phone: NUM['dm.khordha'], code: wrong }));
  check('sign-in', 'OTP: wrong codes -> 401 counting down, no cookie; the 5th wrong try kills the code (410)',
    tries.slice(0, 4).every((r, i) => r.status === 401 && r.json.triesLeft === 4 - i && !ck(r)) && tries[4].status === 410, tries.map(r => r.status).join(','));
  const dead = await req('POST', '/api/otp/verify', { phone: NUM['dm.khordha'], code: q1.json.demoCode });
  check('sign-in', 'OTP: after too many tries even the right code is refused (410)', dead.status === 410);
  const q2 = await req('POST', '/api/otp/request', { phone: NUM['volunteer.ravi'] });
  const exp = A.verifyOtp(NUM['volunteer.ravi'], q2.json.demoCode, Date.now() + 5 * 60 * 1000 + 1);
  check('sign-in', 'OTP: an expired code is refused (410)', exp.code === 410);
  const q3 = await req('POST', '/api/otp/request', { phone: NUM['volunteer.ravi'] });
  const ok3 = await req('POST', '/api/otp/verify', { phone: NUM['volunteer.ravi'], code: q3.json.demoCode });
  const me3 = await req('GET', '/api/me', null, ck(ok3));
  const again = await req('POST', '/api/otp/verify', { phone: NUM['volunteer.ravi'], code: q3.json.demoCode });
  check('sign-in', 'OTP: right code -> 200 + session cookie, /api/me shows the role; the code cannot be reused (410)',
    ok3.status === 200 && Boolean(ck(ok3)) && me3.json?.signedIn && me3.json.roles.includes('volunteer') && again.status === 410);
  A._resetOtp();
  const burst = [];
  for (let i = 0; i < 6; i++) burst.push((await req('POST', '/api/otp/request', { phone: NUM['hospital.scb'] })).status);
  check('sign-in', 'OTP: at most 5 codes per number per 10 minutes (6th -> 429)', burst.slice(0, 5).every(x => x === 200) && burst[5] === 429, burst.join(','));
  A._resetOtp();
  const sh = readFileSync(path.join(ROOT, 'public', 'js', 'common.js'), 'utf8');
  check('sign-in', 'sign-in panel asks only for a mobile number and a one-time code', /id="otpPhone"[^>]*type="tel"/.test(sh) && /autocomplete="one-time-code"/.test(sh) && !/type="password"|name="username"/.test(sh));
  const wi = SCEN.find(x => x.id === 'S03');
  const w = await req('POST', '/api/trigger', { channel: 'text', text: wi.transcript, scenarioId: wi.id, witness: { name: 'Anon Testwitness', phone: '+91 90000 11111' }, device: 'auth-test', allowLive: false });
  check('sign-in', 'the witness reports with no account (anonymous trigger -> 200)', w.status === 200 && Boolean(w.json?.id));
  const incW = P.incidents.get(w.json.id);
  const code = incW?.helpers.find(x => x.role === 'witness')?.code;
  const u0 = await req('POST', '/api/unseal', { code, reason: 'DLAC payout verification test' });
  check('sign-in', 'unseal with no session -> 403, identity not returned', u0.status === 403 && !u0.text.includes('Testwitness'), `HTTP ${u0.status}`);
  const desk = await login('desk.khurda');
  const u1 = await req('POST', '/api/unseal', { code, reason: 'DLAC payout verification test' }, desk.cookie);
  check('sign-in', 'unseal signed in WITHOUT the DM role (desk) -> 403', desk.status === 200 && u1.status === 403 && !u1.text.includes('Testwitness'), `login ${desk.status}, unseal ${u1.status}`);
  const dm = await login('dm.khordha');
  const u2 = await req('POST', '/api/unseal', { code, reason: 'DLAC payout verification test' }, dm.cookie);
  check('sign-in', 'unseal signed in WITH the DM role -> 200 and the identity', dm.status === 200 && u2.status === 200 && u2.json?.identity?.name === 'Anon Testwitness', `login ${dm.status}, unseal ${u2.status}`);
  check('sign-in', 'the unseal audit entry names the signed-in demo account', /dm\.khordha/.test(u2.json?.audit?.by || ''), u2.json?.audit?.by);
  const v0 = await req('POST', '/api/volunteer', { incidentId: w.json.id, vid: 'x', action: 'accept' }, desk.cookie);
  const h0 = await req('POST', '/api/prealert', { incidentId: w.json.id, action: 'accept' });
  const c0 = await req('POST', '/api/claim', { incidentId: w.json.id, action: 'approve' }, desk.cookie);
  check('sign-in', 'volunteer, hospital and claim actions refuse the wrong role (403)', v0.status === 403 && h0.status === 403 && c0.status === 403, `${v0.status}/${h0.status}/${c0.status}`);
  const hosp = await login('hospital.scb');
  const h1 = await req('POST', '/api/prealert', { incidentId: w.json.id, action: 'accept' }, hosp.cookie);
  check('sign-in', 'hospital account can answer a pre-alert (200)', h1.status === 200, `HTTP ${h1.status}`);
  const me = await req('GET', '/api/me', null, hosp.cookie);
  const out = await req('POST', '/api/logout', {}, hosp.cookie);
  const me2 = await req('GET', '/api/me', null, hosp.cookie);
  check('sign-in', '/api/me reports the session; logout ends it', me.json?.signedIn && me.json.roles.includes('hospital') && out.status === 200 && me2.json?.signedIn === false);
  const cookieFlags = (dm.headers['set-cookie'] || [''])[0];
  check('sign-in', 'session cookie is HttpOnly and SameSite=Strict', /HttpOnly/.test(cookieFlags) && /SameSite=Strict/.test(cookieFlags));
}
{
  // the presenter strip and the volunteer rider animate from the real accept time the server sends
  const v0 = inc.volunteers.find(v => v.status === 'alerted');
  if (v0) P.volunteerAction(inc.id, v0.id, 'accept', 'test');
  const dv = v0 && P.viewDesk(inc).volunteers.find(v => v.id === v0.id);
  check('characters', 'desk and volunteer views carry acceptedAt once a volunteer accepts (drives the animation)', dv && typeof dv.acceptedAt === 'number' && P.viewDesk(inc).volunteers.filter(v => v.status === 'alerted').every(v => v.acceptedAt === null), dv ? String(dv.acceptedAt) : 'no alerted volunteer');
}
{
  // Gemini / Chirp 3 offline: the rules engine is used, the status says so, and /api/tts is capped and rate-limited
  const X = await import('../server/extract.js');
  const ex = await X.extract(s1.transcript);
  check('AI (offline)', 'with AI_OFFLINE=1 extraction falls back to the rules engine', ex.engine === 'rules' && /rules/.test(ex.fallback_reason || ''), `${ex.engine}: ${ex.fallback_reason}`);
  check('AI (offline)', 'incident records which engine produced the facts (ai.engine = rules)', inc.ai && inc.ai.engine === 'rules' && typeof inc.ai.ms === 'number' && P.viewDesk(inc).ai?.engine === 'rules', JSON.stringify(inc.ai));
  const m = X.mergeConservative({ ...extractRules('').facts, consciousness: 'unresponsive', heavy_bleeding: true, injured_count: 2 },
    { consciousness: 'alert', heavy_bleeding: false, injured_count: 1, no_injury: true, minor_injury: true, trapped: true, helmet: 'no', vehicles: ['truck'] }, 'gemini-test');
  check('AI (offline)', 'Gemini merge never lowers severity (keeps unresponsive, bleeding, count 2) but adds new danger signs', m.facts.consciousness === 'unresponsive' && m.facts.heavy_bleeding === true && m.facts.injured_count === 2 && m.facts.trapped === true && m.source.trapped === 'gemini-test' && m.facts.no_injury === false && m.facts.minor_injury !== true, JSON.stringify(m.source));
  const st = await req('GET', '/api/ai/status');
  check('AI (offline)', '/api/ai/status reports offline (rules engine)', st.status === 200 && st.json.gemini === false && st.json.chirp === false && /offline/i.test(st.json.label), st.json?.label);
  check('AI (offline)', '/api/ai/status holds no secret values', !/AIza|private_key|refresh_token|ya29\./.test(st.text));
  const long = await req('POST', '/api/tts', { text: 'x'.repeat(401), lang: 'en' });
  check('AI (offline)', '/api/tts refuses text over 400 characters (413)', long.status === 413, `HTTP ${long.status}`);
  const one = await req('POST', '/api/tts', { text: 'Help is on the way.', lang: 'hi' });
  check('AI (offline)', '/api/tts without a configured voice answers 503 so the page uses the browser voice', one.status === 503 && /browser/.test(one.json?.fallback || ''), `HTTP ${one.status}`);
  const codes = [];
  for (let i = 0; i < 31; i++) codes.push((await req('GET', '/api/tts?text=hello&lang=en')).status);
  check('AI (offline)', '/api/tts is rate-limited to 30 a minute per IP (429)', codes.includes(429) && codes.filter(c => c !== 429).length <= 30, `${codes.filter(c => c === 429).length} refused`);
  check('offline', 'still no network calls after the AI tests', netCalls === 0, `${netCalls} calls`);
}
{
  // Raahat ride mode: automatic crash alerts from the rider's own phone (server/crash.js)
  const CR = await import('../server/crash.js');
  const A = await import('../server/auth.js');
  CR._resetCrashLimits();
  const G = 'ride crash alerts';
  const ride = await sse('role=ride'), hosp = await sse('role=hospital'), desk = await sse('role=desk');
  await new Promise(r => setTimeout(r, 40));
  const body = { kind: 'crash', noResponse: true, lat: 20.3990, lon: 85.8805, place: 'NH-16 near Phulnakhara', allowLive: false, simulate: false,
    signals: { impactG: 6.1, speedKmh: 58, heartRate: 128, battery: 64, accuracyM: 8, waitedS: 15 },
    contacts: [{ name: 'Maa', phone: '+91 99999 10001' }, { name: 'Rahul (brother)', phone: '+91 99999 10002' }], health: { bloodGroup: 'B+', allergies: 'Penicillin' } };
  const c = await req('POST', '/api/crash', body);   // no cookie: the rider is the patient, no sign-in
  const inc2 = c.json && P.incidents.get(c.json.id);
  check(G, 'POST /api/crash works without sign-in and creates an incident through the normal pipeline', c.status === 200 && inc2 && inc2.sources[0].channel === 'auto-crash' && inc2.source === 'auto-crash', `HTTP ${c.status} ${c.json?.id}`);
  check(G, 'a no-response crash is triaged at least SERIOUS and goes to a hospital', inc2 && ['serious', 'critical'].includes(inc2.triage.category) && inc2.hospital?.chosen, inc2 && `${inc2.triage.label} -> ${inc2.hospital?.chosen?.short}`);
  check(G, 'the pipeline text is written from the signals', /impact 6\.1 g at 58 km\/h/.test(c.json?.text || '') && /not responding/.test(c.json?.text || '') && /heart rate 128/.test(c.json?.text || ''), c.json?.text);
  const tok = c.json?.token;
  const v1 = await req('POST', `/api/crash/${c.json?.id}/vitals`, { token: tok, hr: 131, battery: 63, lat: 20.3991, lon: 85.8806 });
  const vBad = await req('POST', `/api/crash/${c.json?.id}/vitals`, { token: 'wrong', hr: 50 });
  check(G, 'live vitals are appended with the rider token; a wrong token is refused (403)', v1.status === 200 && inc2.crash.vitals.at(-1).hr === 131 && vBad.status === 403, `HTTP ${v1.status}/${vBad.status}`);
  const amb0 = await req('POST', `/api/crash/${c.json?.id}/ambulance`, { action: 'send' });
  check(G, '"Send ambulance" needs a hospital sign-in (403 without)', amb0.status === 403, `HTTP ${amb0.status}`);
  A._resetOtp();
  const q = await req('POST', '/api/otp/request', { phone: '+91 99999 00003' });
  const vr = await req('POST', '/api/otp/verify', { phone: '+91 99999 00003', code: q.json?.demoCode });
  const cookie = (vr.headers['set-cookie'] || [])[0]?.split(';')[0];
  const amb = await req('POST', `/api/crash/${c.json?.id}/ambulance`, { action: 'send' }, cookie);
  await new Promise(r => setTimeout(r, 80));
  const rideGot = ride.got.filter(m => m.data?.id === c.json?.id);
  check(G, 'hospital confirms the ambulance; the ride screen gets the ETA over the live channel', amb.status === 200 && amb.json?.ambulance?.etaMin > 0 && rideGot.some(m => m.type === 'crash:ambulance'), `HTTP ${amb.status}, ${rideGot.map(m => m.type).join(',')}`);
  const hc = hosp.got.find(m => m.type === 'crash' && m.data?.id === c.json?.id), dc = desk.got.find(m => m.type === 'crash' && m.data?.id === c.json?.id);
  check(G, 'hospital sees blood group, allergies and family numbers; desk sees names only; nobody sees the token', hc && hc.data.health.bloodGroup === 'B+' && hc.data.contacts[0].phone && dc && !dc.data.contacts[0].phone
    && ![...hosp.got, ...desk.got, ...ride.got].some(m => JSON.stringify(m).includes(tok)), '');
  const cx = await req('POST', `/api/crash/${c.json?.id}/cancel`, { token: tok });
  check(G, '"I\'m okay" cancels the alert (rider token, no sign-in)', cx.status === 200 && inc2.crash.status === 'cancelled', `HTTP ${cx.status}`);
  CR._resetCrashLimits();
  const codes = [];
  for (let i = 0; i < 11; i++) codes.push((await req('POST', '/api/crash', { lat: 'x' })).status);
  check(G, `POST /api/crash is rate-limited to ${CR.CRASH_PER_MIN} a minute per IP (429)`, codes.slice(0, 10).every(s => s === 400) && codes[10] === 429, codes.join(','));
  const pg = await req('GET', '/ride');
  check(G, '/ride page answers 200 and has the demo controls the video uses', pg.status === 200 && ['demoCrash', 'imOk', 'noSignalToggle', 'fakeRide', 'call112'].every(id => pg.text.includes(`id="${id}"`)), `HTTP ${pg.status}`);
  check(G, 'ride and hospital copy avoid jargon (sealed, verified, simulated, PII, evidence chain)', !/\b(sealed|verified|simulated|PII|evidence chain|triage score)\b/i.test(pg.text + readFileSync(path.join(ROOT, 'public', 'js', 'ride.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '')), '');
  for (const s of [ride, hosp, desk]) s.req.destroy();
  check('offline', 'still no network calls after the ride tests', netCalls === 0, `${netCalls} calls`);
}
server.close();
P.resetAll();

for (const r of reqs) r.emit('close');

// ------------------------------------------------------------ report
const failed = results.filter(r => !r.ok && !r.known), knownFail = results.filter(r => !r.ok && r.known), knownPass = results.filter(r => r.ok && r.known);
const L = ['# Test results', '', `\`node scripts/test.mjs\` on ${new Date().toISOString()} (offline, rules engine, cached routes).`, '',
  `**${results.filter(r => r.ok && !r.known).length} passed, ${failed.length} failed, ${knownFail.length} known limitations reproduced${knownPass.length ? `, ${knownPass.length} known-limitation cases unexpectedly passed` : ''}.**`, ''];
let g = null;
for (const r of results) {
  if (r.group !== g) { g = r.group; L.push('', `## ${g}`, '', '| Result | Case | Detail |', '|---|---|---|'); }
  const mark = r.ok ? (r.known ? 'pass (known-limit case)' : 'pass') : (r.known ? 'KNOWN LIMIT' : '**FAIL**');
  L.push(`| ${mark} | ${r.name.replace(/\|/g, '/')} | ${(r.detail || '').replace(/\|/g, '/')} |`);
}
L.push('', 'All robustness utterances were written by the PoC author; non-English ones need native-speaker review.');
mkdirSync(path.join(ROOT, 'results'), { recursive: true });
writeFileSync(path.join(ROOT, 'results', 'test.md'), L.join('\n') + '\n');
console.log(L.join('\n'));
process.exit(failed.length ? 1 : 0);
