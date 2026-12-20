// Fetches the real hospital list and the NH-16 road geometry for the demo corridor
// (Khordha - Bhubaneswar - Cuttack, Odisha) from OpenStreetMap via the Overpass API.
// Output: data/osm-hospitals.json, data/nh16.json   (data (c) OpenStreetMap contributors, ODbL 1.0)
// Run: npm run fetch:osm   (needs internet; the repo already ships the files, so the demo runs offline)
import { writeFile } from 'node:fs/promises';

const BBOX = '20.10,85.55,20.60,86.00'; // S,W,N,E
const UA = 'golden-hour-relay-poc/0.1 (road-safety hackathon prototype)';
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];

async function overpass(q) {
  for (let attempt = 0; attempt < 4; attempt++) for (const url of ENDPOINTS) {
    if (attempt) await new Promise(r => setTimeout(r, 5000 * attempt));
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(q),
      });
      if (r.ok) return await r.json();
      console.warn(url, r.status);
    } catch (e) { console.warn(url, e.message); }
  }
  throw new Error('All Overpass endpoints failed');
}

const hq = `[out:json][timeout:90];
(node["amenity"="hospital"](${BBOX});way["amenity"="hospital"](${BBOX});relation["amenity"="hospital"](${BBOX});
 node["healthcare"="hospital"](${BBOX});way["healthcare"="hospital"](${BBOX}););
out center tags;`;
const h = await overpass(hq);
const hospitals = h.elements.map(e => {
  const c = e.center || e;
  const t = e.tags || {};
  return {
    osm: `${e.type}/${e.id}`, name: t.name || t['name:en'] || null, lat: c.lat, lon: c.lon,
    emergency: t.emergency || null, speciality: t['healthcare:speciality'] || null,
    operator_type: t['operator:type'] || null, beds: t.beds || null,
  };
}).filter(x => x.name);
await writeFile(new URL('../data/osm-hospitals.json', import.meta.url), JSON.stringify({
  source: 'OpenStreetMap via Overpass API', licence: 'ODbL 1.0, (c) OpenStreetMap contributors',
  fetched: new Date().toISOString(), bbox: BBOX, count: hospitals.length, hospitals,
}, null, 1));
console.log('hospitals', hospitals.length);

const rq = `[out:json][timeout:90];
way["highway"~"trunk|primary|motorway"]["ref"~"NH ?16"](${BBOX});
out geom tags;`;
const r = await overpass(rq);
const ways = r.elements.map(w => ({ id: w.id, ref: w.tags.ref, name: w.tags.name || null, geom: w.geometry.map(p => [+p.lat.toFixed(5), +p.lon.toFixed(5)]) }));
await writeFile(new URL('../data/nh16.json', import.meta.url), JSON.stringify({
  source: 'OpenStreetMap via Overpass API', licence: 'ODbL 1.0, (c) OpenStreetMap contributors',
  fetched: new Date().toISOString(), ways,
}));
console.log('nh16 ways', ways.length, 'points', ways.reduce((a, w) => a + w.geom.length, 0));
