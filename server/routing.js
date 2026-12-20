// Road routing. Order of preference:
//   0. Google Routes API (traffic-aware drive times, Indian road network) when Google credentials are configured
//   1. live OSRM (public demo server router.project-osrm.org, car profile, free-flow speeds)
//   2. cached OSRM results for the demo corridor (data/routes-cache.json, built by scripts/build-route-cache.mjs)
//   3. straight-line estimate: haversine x 1.4 detour factor at 30 km/h  (clearly flagged as 'estimate')
// OSRM durations assume free-flowing traffic; real ambulance times in Indian traffic will usually be longer.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { CONFIG, ROOT } from './env.js';
import { googleReady, googleHeaders } from './googleai.js';

const cachePath = path.join(ROOT, 'data', 'routes-cache.json');
let cache = { tables: {}, routes: {} };
if (existsSync(cachePath)) cache = JSON.parse(readFileSync(cachePath, 'utf8'));
export const routeStats = { google: 0, googleFailures: 0, live: 0, cache: 0, estimate: 0, liveFailures: 0 };
const GOOGLE_TIMEOUT = Number(process.env.GOOGLE_ROUTES_TIMEOUT_MS || 5000);
const ll = (p) => ({ waypoint: { location: { latLng: { latitude: p[0], longitude: p[1] } } } });
const secs = (d) => Number(String(d || '0s').replace('s', ''));

/** Google Route Matrix: durations/distances for every origin x destination pair (traffic-aware). */
async function googleMatrix(origins, dests) {
  const r = await fetch('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-FieldMask': 'originIndex,destinationIndex,duration,distanceMeters,condition', ...(await googleHeaders()) },
    body: JSON.stringify({ origins: origins.map(ll), destinations: dests.map(ll), travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE' }),
    signal: AbortSignal.timeout(GOOGLE_TIMEOUT),
  });
  const j = await r.json();
  if (!r.ok || !Array.isArray(j)) throw new Error(j?.error?.message || 'HTTP ' + r.status);
  const D = origins.map(() => dests.map(() => null)), M = origins.map(() => dests.map(() => null));
  for (const e of j) if (e.condition === 'ROUTE_EXISTS') { D[e.originIndex ?? 0][e.destinationIndex ?? 0] = secs(e.duration); M[e.originIndex ?? 0][e.destinationIndex ?? 0] = e.distanceMeters ?? null; }
  // A pair Google can't route (e.g. a point off the road network) gets the straight-line estimate instead.
  let missing = 0;
  origins.forEach((o, i) => dests.forEach((d, j) => {
    if (D[i][j] == null) { missing++; M[i][j] = haversineM(o, d) * 1.4; D[i][j] = M[i][j] / (30 / 3.6); }
  }));
  if (missing === origins.length * dests.length) throw new Error('no routable pairs');
  return { D, M };
}

function decodePolyline(str) {
  const out = []; let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const which of [0, 1]) {
      let b, shift = 0, result = 0;
      do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += d; else lng += d;
    }
    out.push([+(lat / 1e5).toFixed(5), +(lng / 1e5).toFixed(5)]);
  }
  return out;
}
const useGoogle = (allowLive) => allowLive && !CONFIG.offline && googleReady();

const k = (p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`;

export function haversineM(a, b) {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b[0] - a[0]) * toR, dLon = (b[1] - a[1]) * toR;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

async function osrm(pathPart) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.osrmTimeoutMs);
  try {
    const r = await fetch(`${CONFIG.osrmUrl}${pathPart}`, { signal: ctrl.signal, headers: { 'User-Agent': 'golden-hour-relay-poc/0.1' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (j.code !== 'Ok') throw new Error(j.code);
    return j;
  } finally { clearTimeout(timer); }
}

/** Durations (s) and distances (m) from one origin to many destinations ([lat,lon] pairs). */
export async function table(origin, dests, { allowLive = true } = {}) {
  const key = k(origin);
  if (useGoogle(allowLive)) {
    try {
      const { D, M } = await googleMatrix([origin], dests);
      routeStats.google++;
      return { source: 'google-routes', durations: D[0], distances: M[0] };
    } catch (e) { routeStats.googleFailures++; routeStats.lastGoogleError = String(e.message || e).slice(0, 160); }
  }
  if (allowLive && !CONFIG.offline) {
    try {
      const coords = [origin, ...dests].map(p => `${p[1]},${p[0]}`).join(';');
      const j = await osrm(`/table/v1/driving/${coords}?sources=0&annotations=duration,distance`);
      routeStats.live++;
      return { source: 'osrm-live', durations: j.durations[0].slice(1), distances: j.distances[0].slice(1) };
    } catch (e) { routeStats.liveFailures++; }
  }
  const c = cache.tables[key];
  if (c) {
    const idx = dests.map(d => c.dests.indexOf(k(d)));
    if (idx.every(i => i >= 0)) { routeStats.cache++; return { source: 'osrm-cache', durations: idx.map(i => c.durations[i]), distances: idx.map(i => c.distances[i]) }; }
  }
  routeStats.estimate++;
  const distances = dests.map(d => haversineM(origin, d) * 1.4);
  return { source: 'estimate', durations: distances.map(m => m / (30 / 3.6)), distances };
}

/** Durations (s) and distances (m) from many origins to ONE destination (e.g. volunteers -> crash scene). */
export async function tableTo(dest, origins, { allowLive = true } = {}) {
  const key = 'to:' + k(dest);
  if (useGoogle(allowLive)) {
    try {
      const { D, M } = await googleMatrix(origins, [dest]);
      routeStats.google++;
      return { source: 'google-routes', durations: D.map(r => r[0]), distances: M.map(r => r[0]) };
    } catch (e) { routeStats.googleFailures++; routeStats.lastGoogleError = String(e.message || e).slice(0, 160); }
  }
  if (allowLive && !CONFIG.offline) {
    try {
      const coords = [dest, ...origins].map(p => `${p[1]},${p[0]}`).join(';');
      const srcs = origins.map((_, i) => i + 1).join(';');
      const j = await osrm(`/table/v1/driving/${coords}?sources=${srcs}&destinations=0&annotations=duration,distance`);
      routeStats.live++;
      return { source: 'osrm-live', durations: j.durations.map(r => r[0]), distances: j.distances.map(r => r[0]) };
    } catch (e) { routeStats.liveFailures++; }
  }
  const c = cache.tables[key];
  if (c) {
    const idx = origins.map(o => c.dests.indexOf(k(o)));
    if (idx.every(i => i >= 0)) { routeStats.cache++; return { source: 'osrm-cache', durations: idx.map(i => c.durations[i]), distances: idx.map(i => c.distances[i]) }; }
  }
  routeStats.estimate++;
  const distances = origins.map(o => haversineM(o, dest) * 1.4);
  return { source: 'estimate', durations: distances.map(m => m / (30 / 3.6)), distances };
}

/** Full route geometry for drawing on the map: [[lat,lon], ...] */
export async function route(a, b, { allowLive = true } = {}) {
  const key = `${k(a)}>${k(b)}`;
  if (useGoogle(allowLive)) {
    try {
      const r = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline', ...(await googleHeaders()) },
        body: JSON.stringify({ origin: ll(a).waypoint, destination: ll(b).waypoint, travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE' }),
        signal: AbortSignal.timeout(GOOGLE_TIMEOUT),
      });
      const j = await r.json();
      const g = j.routes?.[0];
      if (!r.ok || !g) throw new Error(j?.error?.message || 'no route');
      routeStats.google++;
      return { source: 'google-routes', duration: secs(g.duration), distance: g.distanceMeters, geometry: decodePolyline(g.polyline.encodedPolyline) };
    } catch (e) { routeStats.googleFailures++; routeStats.lastGoogleError = String(e.message || e).slice(0, 160); }
  }
  if (allowLive && !CONFIG.offline) {
    try {
      const j = await osrm(`/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`);
      const r = j.routes[0];
      routeStats.live++;
      return { source: 'osrm-live', duration: r.duration, distance: r.distance, geometry: r.geometry.coordinates.map(([lon, lat]) => [+lat.toFixed(5), +lon.toFixed(5)]) };
    } catch (e) { routeStats.liveFailures++; }
  }
  if (cache.routes[key]) { routeStats.cache++; return { source: 'osrm-cache', ...cache.routes[key] }; }
  routeStats.estimate++;
  const d = haversineM(a, b) * 1.4;
  return { source: 'estimate', duration: d / (30 / 3.6), distance: d, geometry: [a, b] };
}

export function cacheInfo() { return { tables: Object.keys(cache.tables).length, routes: Object.keys(cache.routes).length, built: cache.built || null }; }
