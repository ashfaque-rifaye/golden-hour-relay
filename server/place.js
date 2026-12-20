// Place name for a GPS point: Google Geocoding first (if configured), then the nearest known NH-16 place,
// named NH-16 stretch or OSM hospital from data/. Never throws and never blocks a crash report.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './env.js';
import { googleHeaders, googleReady } from './googleai.js';
import { haversineM } from './routing.js';

const data = (f) => JSON.parse(readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const SCEN = data('scenarios.json').scenarios.map(s => ({ name: s.place, lat: s.lat, lon: s.lon }));
const OSM = data('osm-hospitals.json').hospitals.filter(h => h.name).map(h => ({ name: h.name, lat: h.lat, lon: h.lon }));
const ROADS = data('nh16.json').ways.filter(w => w.name).flatMap(w => w.geom.map(([lat, lon]) => ({ name: `${w.name}, NH-16`, lat, lon })));

const cache = new Map();
const km = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

function nearest(list, pt) {
  let best = null, bestM = Infinity;
  for (const x of list) { const m = haversineM(pt, [x.lat, x.lon]); if (m < bestM) { bestM = m; best = x; } }
  return best ? { ...best, m: bestM } : null;
}

/** Offline name: a known NH-16 place within 1.5 km, a named NH-16 stretch within 800 m, else "near <hospital>". */
export function placeOffline(lat, lon) {
  const pt = [Number(lat), Number(lon)];
  const sc = nearest(SCEN, pt);
  if (sc && sc.m < 1500) return { name: sc.name, source: 'nh16' };
  const rd = nearest(ROADS, pt);
  if (rd && rd.m < 800) return { name: rd.name, source: 'nh16' };
  const h = nearest(OSM, pt);
  if (h) return { name: `About ${km(h.m)} from ${h.name}`, source: 'osm' };
  return { name: `${pt[0].toFixed(4)}, ${pt[1].toFixed(4)}`, source: 'coords' };
}

/** Google Geocoding (reverse), 2.5 s timeout; falls back to placeOffline on any problem. */
export async function placeName(lat, lon) {
  lat = Number(lat); lon = Number(lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  if (cache.has(key)) return cache.get(key);
  let out = null;
  if (googleReady() && process.env.OFFLINE !== '1') {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 2500);
    try {
      const r = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${key}&result_type=route|sublocality|locality&language=en`, { headers: await googleHeaders(), signal: ctrl.signal });
      const j = await r.json();
      const res = (j.results || [])[0];
      if (res) {
        const comps = res.address_components || [];
        const pick = (t) => comps.find(c => c.types.includes(t))?.long_name;
        const short = [pick('route'), pick('sublocality') || pick('sublocality_level_1'), pick('locality')].filter(Boolean);
        out = { name: [...new Set(short)].slice(0, 3).join(', ') || res.formatted_address, source: 'google' };
      }
    } catch (e) { /* fall through to offline */ } finally { clearTimeout(t); }
  }
  out ||= placeOffline(lat, lon);
  if (cache.size > 2000) cache.delete(cache.keys().next().value);
  cache.set(key, out);
  return out;
}
