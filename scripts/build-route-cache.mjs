// 1) Snaps each scenario to the nearest point of the real NH-16 geometry (OSM).
// 2) Caches OSRM results so the demo and the benchmark run offline and reproducibly:
//    - scene -> all hospitals and ambulance bases -> scene (tables)
//    - volunteers -> scene (tables)
//    - hospital -> all hospitals (tables, for "nearest first, then referral" transfers)
//    - route geometries scene <-> relevant hospitals / volunteers / ambulance bases
// Run: npm run build:routes   (uses the public OSRM demo server; please be gentle with it)
import { readFile, writeFile } from 'node:fs/promises';

const OSRM = process.env.OSRM_URL || 'https://router.project-osrm.org';
const D = (f) => new URL(`../data/${f}`, import.meta.url);
const read = async (f) => JSON.parse(await readFile(D(f), 'utf8'));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const k = (p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`;

async function osrm(path) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(OSRM + path, { headers: { 'User-Agent': 'golden-hour-relay-poc/0.1 (hackathon; route cache build)' } });
      const j = await r.json();
      if (j.code === 'Ok') { await sleep(250); return j; }
      throw new Error(j.code || r.status);
    } catch (e) { console.warn('retry', path.slice(0, 60), e.message); await sleep(1500 * (i + 1)); }
  }
  throw new Error('OSRM failed: ' + path);
}

const scen = await read('scenarios.json');
const H = (await read('hospitals.curated.json')).hospitals;
const V = await read('volunteers.sim.json');
const nh = await read('nh16.json');
const nhPts = nh.ways.flatMap(w => w.geom);

const dist2 = (a, b) => (a[0] - b[0]) ** 2 + ((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180)) ** 2;
for (const s of scen.scenarios) {
  let best = null, bd = Infinity;
  for (const p of nhPts) { const d = dist2([s.lat, s.lon], p); if (d < bd) { bd = d; best = p; } }
  s.approx = s.approx || [s.lat, s.lon];
  [s.lat, s.lon] = best;
  s.snap_m = Math.round(Math.sqrt(bd) * 111320);
}
await writeFile(D('scenarios.json'), JSON.stringify(scen, null, 1));
console.log('snapped', scen.scenarios.map(s => `${s.id}:${s.snap_m}m`).join(' '));

const cache = { built: new Date().toISOString(), osrm: OSRM, note: 'OSRM car profile, free-flow speeds. (c) OpenStreetMap contributors, ODbL.', tables: {}, routes: {} };
const hp = H.map(h => [h.lat, h.lon]);
const ab = V.ambulance_bases.map(a => [a.lat, a.lon]);
const vp = V.volunteers.map(v => [v.lat, v.lon]);

async function tableFrom(o, dests) {
  const j = await osrm(`/table/v1/driving/${[o, ...dests].map(p => `${p[1]},${p[0]}`).join(';')}?sources=0&annotations=duration,distance`);
  cache.tables[k(o)] = { dests: [...(cache.tables[k(o)]?.dests || []), ...dests.map(k)], durations: [...(cache.tables[k(o)]?.durations || []), ...j.durations[0].slice(1)], distances: [...(cache.tables[k(o)]?.distances || []), ...j.distances[0].slice(1)] };
}
async function tableTo(d, origins) {
  const srcs = origins.map((_, i) => i + 1).join(';');
  const j = await osrm(`/table/v1/driving/${[d, ...origins].map(p => `${p[1]},${p[0]}`).join(';')}?sources=${srcs}&destinations=0&annotations=duration,distance`);
  cache.tables['to:' + k(d)] = { dests: origins.map(k), durations: j.durations.map(r => r[0]), distances: j.distances.map(r => r[0]) };
}
async function routeGeom(a, b) {
  const key = `${k(a)}>${k(b)}`;
  if (cache.routes[key]) return cache.routes[key];
  const j = await osrm(`/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`);
  const r = j.routes[0];
  return (cache.routes[key] = { duration: r.duration, distance: r.distance, geometry: r.geometry.coordinates.map(([lon, lat]) => [+lat.toFixed(5), +lon.toFixed(5)]) });
}

for (const s of scen.scenarios) {
  const p = [s.lat, s.lon];
  await tableFrom(p, hp);
  await tableTo(p, [...vp, ...ab]);
  const t = cache.tables[k(p)];
  const order = hp.map((h, i) => [i, t.durations[i]]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const geomIdx = new Set([...order.slice(0, 4), ...H.map((h, i) => (h.trauma === 'L1' || h.trauma === 'L2') ? i : -1).filter(i => i >= 0)]);
  for (const i of geomIdx) await routeGeom(p, hp[i]);
  const tv = cache.tables['to:' + k(p)];
  // every volunteer the 3 km straight-line geofence can alert (plus margin), or within 6 km by road
  const near = V.volunteers.map((v, i) => [i, tv.distances[i], Math.sqrt(dist2(p, vp[i])) * 111320]).filter(x => x[1] <= 6000 || x[2] <= 3500);
  for (const [i] of near) await routeGeom(vp[i], p);
  const ambOrder = ab.map((a, i) => [i, tv.durations[vp.length + i]]).sort((a, b) => a[1] - b[1]).slice(0, 2);
  for (const [i] of ambOrder) await routeGeom(ab[i], p);
  console.log(s.id, 'hospitals', hp.length, 'geoms', geomIdx.size, 'vols', near.length);
}
for (const h of hp) await tableFrom(h, hp);
await writeFile(D('routes-cache.json'), JSON.stringify(cache));
console.log('tables', Object.keys(cache.tables).length, 'routes', Object.keys(cache.routes).length);
