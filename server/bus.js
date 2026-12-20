// Local realtime channel: Server-Sent Events (one-way server -> screens) + HTTP POST (screens -> server).
// Every message carries a sequence number and a server timestamp; screens acknowledge receipt so we can
// measure real delivery latency to each role screen.
import { performance } from 'node:perf_hooks';

const clients = new Set(); // { res, roles: [role...], id }  one client = one SSE stream (a page may multiplex several roles)
let seq = 0;
const history = [];        // last N messages, replayed to screens that (re)connect mid-incident
const acks = new Map();    // seq -> { sentAt(perf ms), type, roles: {role: latencyMs} }

/** role: a role name, or an array of role names multiplexed on ONE stream (e.g. the presenter view). */
export function addClient(req, res, role) {
  const roles = (Array.isArray(role) ? role : [role]).filter(Boolean);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 1000\n\n');
  const c = { res, roles, id: Math.random().toString(36).slice(2) };
  clients.add(c);
  // replay recent history so a screen opened late still shows the live incident
  for (const m of history) if (visibleAny(m, roles)) res.write(`data: ${JSON.stringify({ ...m, replay: true })}\n\n`);
  const ka = setInterval(() => res.write(': ka\n\n'), 15000);
  req.on('close', () => { clearInterval(ka); clients.delete(c); });
  publish('presence', { roles: rolesOnline() }, { record: false });
}

function visible(m, role) { return !m.to || m.to.includes(role) || role === 'control'; }
function visibleAny(m, roles) { return roles.some(r => visible(m, r)); }
export function clientCount() { return clients.size; }

export function rolesOnline() {
  const r = {};
  for (const c of clients) for (const role of c.roles) r[role] = (r[role] || 0) + 1;
  return r;
}

/** Send a message. opts.to = array of roles (default: all). Payloads must already be role-safe. */
export function publish(type, data, opts = {}) {
  const msg = { seq: ++seq, type, t: Date.now(), data, to: opts.to || null };
  const line = `data: ${JSON.stringify(msg)}\n\n`;
  for (const c of clients) if (visibleAny(msg, c.roles)) c.res.write(line);
  if (opts.record !== false) {
    history.push(msg);
    if (history.length > 400) history.shift();
    acks.set(msg.seq, { sentAt: performance.now(), type, roles: {}, incidentId: data && data.id, to: opts.to || null });
    if (acks.size > 2000) acks.delete(acks.keys().next().value);
  }
  return msg;
}

export function ack(seqNo, role) {
  const a = acks.get(seqNo);
  if (!a || a.roles[role] !== undefined) return null;
  a.roles[role] = +(performance.now() - a.sentAt).toFixed(2);
  return a;
}

export function getAck(seqNo) { return acks.get(seqNo); }
export function clearHistory() { history.length = 0; }
export function messagesSent() { return seq; }
