// Raahat: automatic crash alert cards on the hospital screen. Live vitals from the rider's phone and watch,
// blood group and allergies, family contacts, photos if any, and one decision: "Send ambulance".
export function mountCrash(root, { act, esc, onChange }) {
  const items = new Map();   // id -> view (from server/crash.js viewCrash)
  const ago = (t) => t ? Math.max(0, Math.round((Date.now() - t) / 1000)) : null;
  const fmtAgo = (s) => s == null ? '--' : s < 60 ? `${s} s ago` : `${Math.round(s / 60)} min ago`;
  const time = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  function spark(vs) {
    const hr = vs.map(v => v.hr).filter(Boolean); if (hr.length < 2) return '';
    const lo = Math.min(...hr) - 4, hi = Math.max(...hr) + 4, w = 300, hgt = 40;
    const d = hr.map((v, i) => `${i ? 'L' : 'M'}${(i / (hr.length - 1) * w).toFixed(1)} ${(hgt - (v - lo) / (hi - lo) * hgt).toFixed(1)}`).join(' ');
    return `<svg class="rr-spark" viewBox="0 0 ${w} ${hgt}" preserveAspectRatio="none" aria-label="Heart rate over the last minutes"><path d="${d}"/></svg>`;
  }

  function card(c) {
    const s = c.signals || {}, L = c.latest || {}, hosp = c.hospital, amb = c.ambulance;
    const what = c.kind === 'fall' ? `A hard fall picked up by the watch${c.noResponse ? ', and no answer after ' + (s.waitedS || 15) + ' seconds' : ''}`
      : `A crash${s.speedKmh != null ? ` at about ${s.speedKmh} km/h` : ''}${s.impactG ? `, impact ${s.impactG} g` : ''}${c.noResponse ? `. No answer after ${s.waitedS || 15} seconds` : '. The rider asked for help'}`;
    const lat = L.lat ?? c.scene?.[0], lon = L.lon ?? c.scene?.[1];
    const loc = lat != null ? `${Number(lat).toFixed(5)}, ${Number(lon).toFixed(5)}` : 'unknown';
    const photos = (c.photos || []).slice(0, 3);
    let decision;
    if (c.status === 'cancelled') decision = `<div class="rr-done muted">The rider said they're okay and cancelled the alert.</div>`;
    else if (amb) decision = `<div class="rr-done" id="ambConfirmed">Ambulance on the way. ${amb.status === 'arrived' ? 'It has reached the rider.' : `About <b data-eta>${Math.ceil(amb.etaLeftMin ?? amb.etaMin)}</b> min to the rider.`} The rider can see this on their phone.</div>`;
    else decision = `<div class="rr-acts"><button class="rr-btn" type="button" id="cantTake" data-crash-act="decline" data-id="${esc(c.id)}">We can't take this patient</button>
      <button class="rr-btn go" type="button" id="sendAmbulance" data-crash-act="send" data-id="${esc(c.id)}">Send ambulance</button></div>`;
    return `<article class="rr-crash" data-crash="${esc(c.id)}" aria-label="Automatic crash alert ${esc(c.id)}">
      <div class="rr-crash-h"><span class="rr-tagline">Automatic crash alert from Raahat</span><span class="rr-fine">${esc(({ critical: 'Critical', serious: 'Serious', moderate: 'Moderate', minor: 'Minor' })[c.category] || '')} · ${time(c.createdAt)} · <span class="mono">${esc(c.id)}</span></span></div>
      <h2>${esc(what)}.</h2>
      ${c.offline ? `<p class="rr-fine">There was no signal at the crash. The phone held the alert for ${Math.round(c.offline.queuedS)} seconds and sent it as soon as it could.</p>` : ''}
      <div class="rr-vgrid" aria-live="polite">
        <div class="hr"><span class="rr-k">Heart rate</span><b data-v="hr">${L.hr ?? s.heartRate ?? '--'}</b><span class="rr-u">bpm, from the watch</span></div>
        <div><span class="rr-k">Phone battery</span><b data-v="batt">${L.battery ?? s.battery ?? '--'}</b><span class="rr-u">%</span></div>
        <div><span class="rr-k">Speed before</span><b>${s.speedKmh ?? '--'}</b><span class="rr-u">km/h</span></div>
        <div><span class="rr-k">Last update</span><b data-v="ago" data-t="${L.t || c.createdAt}">${fmtAgo(ago(L.t || c.createdAt))}</b><span class="rr-u">still with them</span></div>
      </div>
      ${spark(c.vitals || [])}
      <dl class="rr-facts">
        <dt>Where</dt><dd>${esc(c.place || '')} <span class="mono" data-v="loc">(${loc})</span>${s.accuracyM ? ` · within ${Math.round(s.accuracyM)} m` : ''}</dd>
        <dt>Blood group</dt><dd>${esc(c.health?.bloodGroup || 'Not given')}</dd>
        <dt>Allergies</dt><dd>${esc(c.health?.allergies || 'None given')}</dd>
        <dt>Family</dt><dd>${(c.contacts || []).map(x => `${esc(x.name)}${x.phone ? ` <span class="mono">${esc(x.phone)}</span>` : ''}`).join(', ') || 'None given'}</dd>
        ${hosp ? `<dt>Sent to</dt><dd>${esc(hosp.short)} · about ${Math.round(hosp.etaMin)} min by road</dd>` : ''}
      </dl>
      ${photos.length ? `<div class="rr-photos">${photos.map((p, i) => `<img src="${esc(typeof p === 'string' ? p : p?.src)}" alt="Photo ${i + 1} from the scene" loading="lazy">`).join('')}</div>` : ''}
      ${decision}
      <p class="rr-fine">The rider's name is never shown. Their location is shared only with the ambulance team and this hospital.</p>
    </article>`;
  }

  function render() {
    const list = [...items.values()].sort((a, b) => b.createdAt - a.createdAt);
    root.innerHTML = list.map(card).join('');
    for (const b of root.querySelectorAll('[data-crash-act]')) b.onclick = async () => {
      b.disabled = true; b.textContent = b.dataset.crashAct === 'send' ? 'Sending…' : 'Asking the next hospital…';
      const r = await act('hospital', `/api/crash/${encodeURIComponent(b.dataset.id)}/ambulance`, { action: b.dataset.crashAct });
      if (r && r.ambulance) { const c = items.get(b.dataset.id); if (c) { c.ambulance = r.ambulance; render(); } }
    };
    onChange && onChange();
  }
  setInterval(() => { for (const el of root.querySelectorAll('[data-v="ago"]')) el.textContent = fmtAgo(ago(+el.dataset.t)); }, 1000);

  return {
    has: (id) => items.has(id), count: () => items.size,
    upsert(d) { const prev = items.get(d.id); items.set(d.id, { ...prev, ...d, vitals: d.vitals || prev?.vitals || [] }); render(); },
    vitals({ id, v }) {
      const c = items.get(id); if (!c) return;
      c.vitals = [...(c.vitals || []), v].slice(-30); c.latest = v;
      const el = root.querySelector(`[data-crash="${CSS.escape(id)}"]`); if (!el) return render();
      const hr = el.querySelector('[data-v="hr"]'); if (hr && v.hr) { hr.textContent = v.hr; const box = hr.parentElement; box.classList.remove('beat'); void box.offsetWidth; box.classList.add('beat'); }
      const bt = el.querySelector('[data-v="batt"]'); if (bt && v.battery != null) bt.textContent = v.battery;
      const ag = el.querySelector('[data-v="ago"]'); if (ag) { ag.dataset.t = v.t; ag.textContent = fmtAgo(0); }
      const lc = el.querySelector('[data-v="loc"]'); if (lc && v.lat != null) lc.textContent = `(${v.lat.toFixed(5)}, ${v.lon.toFixed(5)})`;
      const sp = el.querySelector('.rr-spark'), html = spark(c.vitals); if (sp && html) sp.outerHTML = html; else if (html) el.querySelector('.rr-vgrid')?.insertAdjacentHTML('afterend', html);
    },
    ambulance({ id, ambulance }) {
      const c = items.get(id); if (!c) return;
      const first = !c.ambulance || c.ambulance.status !== ambulance.status; c.ambulance = ambulance;
      const eta = root.querySelector(`[data-crash="${CSS.escape(id)}"] [data-eta]`);
      if (first || !eta) render(); else eta.textContent = Math.ceil(ambulance.etaLeftMin ?? ambulance.etaMin);
    },
  };
}
