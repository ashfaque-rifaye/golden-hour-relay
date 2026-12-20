// Hand-built SVG characters for Raahat. Original drawings, no external assets.
// Side view, facing right, origin at the feet (y = 0 is the ground). CSS in /css/characters.css animates them.
// Rules: no injuries or blood are ever drawn; the injured person sits calmly with the helmet on.
// Responders are SIMULATED in this demo; every place that shows them says so.

export const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const SKIN = { a: '#8D5A3B', b: '#A86B45', c: '#6E4630' };
const INK = '#16181A';

function wheel(x, y, r = 14) {
  return `<g transform="translate(${x} ${y})"><g class="ch-wheel">
    <circle r="${r}" fill="${INK}"/><circle r="${r * 0.55}" fill="#9AA0A6"/><circle r="${r * 0.2}" fill="${INK}"/>
    <path d="M0 ${-r * 0.55}V${r * 0.55}M${-r * 0.55} 0H${r * 0.55}" stroke="${INK}" stroke-width="1.6"/></g></g>`;
}

/** A witness: woman in a teal kurta and mustard dupatta, tapping her phone. Signal rings pulse from the phone. */
export function witness({ skin = SKIN.a } = {}) {
  return `<g class="ch ch-witness">
    <ellipse cx="0" cy="0" rx="22" ry="4" fill="rgba(22,24,26,.16)"/>
    <path d="M-7 -40L-8 -4M7 -40L8 -4" stroke="#2D3A4A" stroke-width="9" stroke-linecap="round"/>
    <ellipse cx="-6" cy="-2" rx="7" ry="3" fill="#4A3426"/><ellipse cx="11" cy="-2" rx="7" ry="3" fill="#4A3426"/>
    <path d="M-10 -76L-15 -50" stroke="#1F7A8C" stroke-width="7" stroke-linecap="round"/>
    <path d="M-14 -50l-1 4" stroke="${skin}" stroke-width="6" stroke-linecap="round"/>
    <path d="M-16 -79Q-20 -58 -21 -34H21Q19 -58 15 -79Q0 -85 -16 -79Z" fill="#1F7A8C"/>
    <path d="M-15 -34H15" stroke="#17606E" stroke-width="2"/>
    <path d="M-15 -81Q6 -70 18 -46L12 -42Q2 -62 -19 -73Z" fill="#E0A526"/>
    <rect x="-4" y="-88" width="8" height="8" rx="3" fill="${skin}"/>
    <g class="ch-head">
      <circle cx="0" cy="-96" r="12" fill="${skin}"/>
      <path d="M-12 -95Q-13 -110 1 -110Q11 -110 12 -100Q4 -104 -3 -100Q-6 -96 -8 -90Z" fill="#1F1A17"/>
      <circle cx="-13" cy="-98" r="6" fill="#1F1A17"/>
      <g class="ch-eye"><circle cx="6" cy="-96" r="1.6" fill="${INK}"/></g>
      <path d="M5 -90q3 2 6 0" stroke="${INK}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
      <circle cx="2" cy="-91" r="2.2" fill="#C97B5A" opacity=".35"/>
    </g>
    <g class="ch-tap">
      <path d="M9 -76L16 -60L25 -68" stroke="#1F7A8C" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="M22 -66l4 -3" stroke="${skin}" stroke-width="6" stroke-linecap="round"/>
      <rect x="23" y="-80" width="8" height="14" rx="2" fill="${INK}"/><rect class="ch-screen" x="24.5" y="-78" width="5" height="9" rx="1" fill="#8CC4F5"/>
    </g>
    <g class="ch-rings" transform="translate(27 -74)">
      <circle r="8"/><circle r="8"/><circle r="8"/>
    </g>
  </g>`;
}

/** The injured rider: sitting calmly on the shoulder, helmet ON, leaning back on one hand. No injuries drawn. */
export function seated({ skin = SKIN.c } = {}) {
  return `<g class="ch ch-seated">
    <ellipse cx="4" cy="0" rx="30" ry="4" fill="rgba(22,24,26,.16)"/>
    <path d="M-6 -14L18 -12L26 -2" stroke="#33415C" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <ellipse cx="29" cy="-2" rx="7" ry="3" fill="#2A2320"/>
    <path d="M-14 -46L-24 -14" stroke="#B5523B" stroke-width="7" stroke-linecap="round"/>
    <path d="M-24 -14l-2 10" stroke="${skin}" stroke-width="6" stroke-linecap="round"/>
    <path d="M-16 -50Q-4 -54 6 -48L2 -12H-14Q-20 -30 -16 -50Z" fill="#C8643E"/>
    <path d="M2 -44L12 -30" stroke="#C8643E" stroke-width="7" stroke-linecap="round"/>
    <path d="M12 -30l4 2" stroke="${skin}" stroke-width="6" stroke-linecap="round"/>
    <g class="ch-breathe">
      <circle cx="-4" cy="-62" r="11" fill="${skin}"/>
      <path d="M-17 -62Q-17 -80 -3 -80Q11 -80 11 -64L-17 -60Z" fill="#F4F1E8" stroke="#2B3035" stroke-width="1.5"/>
      <path d="M-3 -80V-62" stroke="#3B7DD8" stroke-width="3"/>
      <path d="M2 -66H12" stroke="#2B3035" stroke-width="2"/>
      <circle cx="4" cy="-59" r="1.4" fill="${INK}"/>
    </g>
  </g>`;
}

/** A parked scooter (no rider). */
export function scooter({ color = '#3B7DD8' } = {}) {
  return `<g class="ch ch-scooter">
    <ellipse cx="0" cy="0" rx="46" ry="4" fill="rgba(22,24,26,.16)"/>
    ${wheel(-30, -12, 12)}${wheel(30, -12, 12)}
    <path d="M-46 -22Q-48 -42 -26 -44L-6 -42L-2 -22Z" fill="${color}"/>
    <rect x="-6" y="-26" width="24" height="5" rx="2" fill="#2B3035"/>
    <path d="M16 -26L23 -58H30L27 -22Z" fill="${color}"/>
    <path d="M23 -58L18 -64M18 -64h-5" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <rect x="-38" y="-48" width="26" height="6" rx="3" fill="#2B3035"/>
    <circle cx="30" cy="-52" r="3" fill="#FFE7A0"/>
  </g>`;
}

/** A volunteer on a scooter: green vest with a reflective band, white helmet. Wheels spin while .rolling. */
export function rider({ skin = SKIN.b, color = '#3B7DD8' } = {}) {
  return `<g class="ch ch-rider">
    <ellipse cx="0" cy="0" rx="50" ry="4" fill="rgba(22,24,26,.18)"/>
    ${wheel(-32, -14)}${wheel(34, -14)}
    <g class="ch-bob">
      <path d="M-50 -26Q-52 -48 -28 -50L-6 -48L0 -26Z" fill="${color}"/>
      <path d="M-46 -34H-6" stroke="#2F64B0" stroke-width="2"/>
      <rect x="-4" y="-30" width="26" height="6" rx="2" fill="#2B3035"/>
      <path d="M18 -30L26 -66H34L30 -24Z" fill="${color}"/>
      <path d="M22 -28Q34 -36 46 -26" stroke="${color}" stroke-width="5" fill="none"/>
      <circle cx="34" cy="-60" r="3.4" fill="#FFE7A0"/>
      <path d="M-40 -52H-14" stroke="#2B3035" stroke-width="6" stroke-linecap="round"/>
      <path d="M-20 -56L2 -54L6 -32" stroke="#33415C" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <ellipse cx="9" cy="-31" rx="7" ry="3" fill="#2A2320"/>
      <path d="M-26 -54Q-24 -80 -10 -86Q-2 -84 0 -60L-4 -52Z" fill="#1F9D5C"/>
      <path d="M-24 -66L-2 -68" stroke="#F4F1E8" stroke-width="3"/>
      <path d="M-6 -80L10 -70L24 -70" stroke="#1F9D5C" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="M22 -70h5" stroke="${skin}" stroke-width="6" stroke-linecap="round"/>
      <path d="M26 -66L22 -74M22 -74h-4" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <rect x="-7" y="-92" width="7" height="8" rx="3" fill="${skin}"/>
      <circle cx="-2" cy="-98" r="11" fill="${skin}"/>
      <circle cx="5" cy="-98" r="1.5" fill="${INK}"/>
      <path d="M3 -92q3 2 6 0" stroke="${INK}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
      <path d="M-15 -98Q-15 -116 0 -116Q13 -116 13 -100L-15 -96Z" fill="#F4F1E8" stroke="#2B3035" stroke-width="1.5"/>
      <path d="M-1 -116V-98" stroke="#1F9D5C" stroke-width="3"/>
      <path d="M6 -102H14" stroke="#2B3035" stroke-width="2"/>
    </g>
  </g>`;
}

/** A 108 ambulance with a light bar that flashes while .lights is on. */
export function ambulance() {
  return `<g class="ch ch-amb">
    <ellipse cx="0" cy="0" rx="86" ry="5" fill="rgba(22,24,26,.18)"/>
    <g class="ch-bob">
      <rect x="-82" y="-74" width="122" height="58" rx="6" fill="#FFFFFF" stroke="#2B3035" stroke-width="2"/>
      <path d="M40 -62H62L82 -38V-16H40Z" fill="#FFFFFF" stroke="#2B3035" stroke-width="2" stroke-linejoin="round"/>
      <path d="M46 -57H60L73 -40H46Z" fill="#9CC9E8"/>
      <rect x="-82" y="-40" width="164" height="7" fill="#C8102E"/>
      <rect x="-82" y="-30" width="164" height="3" fill="#0B5CAD"/>
      <path d="M-66 -64h6v-6h6v6h6v6h-6v6h-6v-6h-6z" fill="#C8102E"/>
      <text x="-18" y="-49" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="17" fill="${INK}">108</text>
      <rect x="-64" y="-62" width="0" height="0"/>
      <rect x="76" y="-30" width="6" height="5" rx="1" fill="#FFE7A0"/>
      <rect x="-86" y="-22" width="8" height="5" rx="1" fill="#C8102E"/>
      <g class="ch-lightbar"><rect x="-10" y="-82" width="20" height="8" rx="2" class="ch-l1" fill="#E5333A"/><rect x="10" y="-82" width="20" height="8" rx="2" class="ch-l2" fill="#2F7BE5"/></g>
      <g class="ch-beams"><circle cx="0" cy="-78" r="10" fill="#E5333A" class="ch-b1"/><circle cx="20" cy="-78" r="10" fill="#2F7BE5" class="ch-b2"/></g>
    </g>
    ${wheel(-50, -14)}${wheel(52, -14)}
  </g>`;
}

/** A hospital. Add .lit to switch the windows on and show the pre-alert badge. */
export function hospital({ label = 'Trauma centre', badge = 'Heads-up received' } = {}) {
  const wins = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) wins.push(`<rect class="ch-win" style="--d:${(r * 4 + c) * 60}ms" x="${-88 + c * 46}" y="${-118 + r * 30}" width="26" height="18" rx="2"/>`);
  return `<g class="ch ch-hosp">
    <ellipse cx="0" cy="0" rx="120" ry="5" fill="rgba(22,24,26,.14)"/>
    <rect x="-104" y="-132" width="208" height="132" fill="#F4F1E8" stroke="#2B3035" stroke-width="2"/>
    <rect x="-112" y="-140" width="224" height="10" fill="#D9D6CF" stroke="#2B3035" stroke-width="2"/>
    <rect x="-34" y="-176" width="68" height="40" fill="#FFFFFF" stroke="#2B3035" stroke-width="2"/>
    <path d="M-7 -168h14v10h10v14h-10v10h-14v-10h-10v-14h10z" fill="#C8102E" class="ch-cross"/>
    ${wins.join('')}
    <rect x="-20" y="-30" width="40" height="30" fill="#9CC9E8" stroke="#2B3035" stroke-width="2"/>
    <path d="M0 -30V0" stroke="#2B3035" stroke-width="2"/>
    <text x="0" y="-36" text-anchor="middle" font-family="Atkinson Hyperlegible, system-ui, sans-serif" font-weight="700" font-size="11" fill="#3D4248">${label}</text>
    <g class="ch-badge" transform="translate(0 -206)">
      <rect x="-92" y="-18" width="184" height="34" rx="17" fill="#1F7A4D"/>
      <path d="M-74 -1l6 6 12 -12" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <text class="ch-badge-t" x="10" y="5" text-anchor="middle" font-family="Atkinson Hyperlegible, system-ui, sans-serif" font-weight="700" font-size="15" fill="#fff">${badge}</text>
    </g>
  </g>`;
}

function tree(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-3" y="-30" width="6" height="30" fill="#7A5A3A"/><circle cy="-44" r="20" fill="#8FB08A"/><circle cx="-12" cy="-36" r="13" fill="#7FA37A"/><circle cx="12" cy="-38" r="14" fill="#9CBB94"/></g>`;
}

// ------------------------------------------------------------------ 1. landing story: "How one report travels"
const STORY = [
  { t: 'Someone reports', d: 'A person who stopped taps Report and speaks in their own language. No account, and their name is never shown.' },
  { t: 'A first-aider rides in', d: 'The nearest trained first-aider gets the alert and rides in to help.' },
  { t: '108 on the way', d: 'The 108 desk sees the same report and photos, and sends an ambulance with the right kit.' },
  { t: 'Hospital ready', d: 'The right hospital gets a heads-up and confirms before the patient arrives.' },
];

export function mountStory(root, { auto = false } = {}) {
  root.innerHTML = `
    <div class="story-head"><h2 id="storyH">How one report travels</h2><span class="tag sim">Illustration · Demo: these responders are pretend</span></div>
    <div class="story-stage">
      <svg class="story" viewBox="0 0 1200 340" role="img" aria-labelledby="storyH storyCap" preserveAspectRatio="xMidYMid meet">
        <rect width="1200" height="340" fill="#F6E9D6"/>
        <g class="cam">
        <rect width="1200" height="340" fill="#F6E9D6"/>
        <circle cx="770" cy="76" r="30" fill="#F2C48D"/>
        <g class="st-cloud"><path d="M140 70q10 -22 34 -12q14 -18 34 -2q20 -4 20 14H140z" fill="#FFFFFF" opacity=".8"/></g>
        <g class="st-cloud st-cloud2"><path d="M620 52q10 -18 30 -10q12 -14 28 -2q16 -2 16 12H620z" fill="#FFFFFF" opacity=".7"/></g>
        <path d="M0 196Q120 150 260 182T560 170T860 186T1200 164V224H0Z" fill="#E6D5BC"/>
        ${tree(30, 220, 1.05)}${tree(600, 220, .9)}${tree(820, 222, .8)}${tree(1180, 220, 1)}
        <g transform="translate(940 222)" class="st-hosp">${hospital()}</g>
        <rect y="220" width="1200" height="30" fill="#D9C7A7"/>
        <g transform="translate(52 248)"><rect x="-12" y="-30" width="24" height="30" rx="10" fill="#FAF9F6" stroke="#8A8F96"/><rect x="-12" y="-30" width="24" height="10" rx="5" fill="#E0A526"/><text x="0" y="-8" text-anchor="middle" font-family="Inter, system-ui" font-weight="800" font-size="8" fill="#16181A">NH16</text></g>
        <g transform="translate(128 246) scale(1.25)">${scooter()}</g>
        <g transform="translate(236 247) scale(1.45)">${seated()}</g>
        <g transform="translate(322 247) scale(1.45)" class="st-witness">${witness()}</g>
        <path class="st-link st-link-v" d="M364 136Q440 110 476 176" fill="none"/>
        <path class="st-link st-link-h" d="M364 134Q640 0 900 58" fill="none"/>
        <rect y="250" width="1200" height="90" fill="#3A3F45"/>
        <path d="M0 296H1200" stroke="#FAF9F6" stroke-width="4" stroke-dasharray="34 30" class="st-lane"/>
        <path d="M0 252H1200" stroke="#FAF9F6" stroke-width="2" opacity=".7"/>
        <g class="mv mv-amb"><g transform="translate(700 292) scale(1.15)">${ambulance()}</g></g>
        <g class="mv mv-rider"><g transform="translate(478 334) scale(1.3)">${rider()}</g></g>
        </g>
      </svg>
    </div>
    <div class="story-steps" role="group" aria-label="Story steps">
      ${STORY.map((s, i) => `<button class="story-step" data-i="${i + 1}" aria-pressed="false"><span class="n">${i + 1}</span><span class="t">${s.t}</span></button>`).join('')}
      <button class="btn sm story-replay" id="storyReplay"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v5h5"/></svg>Play again</button>
    </div>
    <p class="story-cap" id="storyCap" aria-live="polite"></p>`;
  const svgEl = root.querySelector('svg.story');
  const cap = root.querySelector('#storyCap');
  let timers = [];
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  function go(n, instant = false) {
    svgEl.classList.toggle('instant', instant);
    for (let i = 1; i <= 4; i++) svgEl.classList.toggle('s' + i, i <= n);
    root.querySelectorAll('.story-step').forEach(b => { const i = Number(b.dataset.i); b.setAttribute('aria-pressed', String(i === n)); b.classList.toggle('done', i < n); });
    cap.textContent = n ? `${n}. ${STORY[n - 1].d}` : '';
    // wheels and lights run only while something moves
    const rider = svgEl.querySelector('.mv-rider .ch-rider'), amb = svgEl.querySelector('.mv-amb .ch-amb');
    if (!instant && n === 2) { rider.classList.add('rolling'); timers.push(setTimeout(() => rider.classList.remove('rolling'), 2600)); }
    if (!instant && n === 3) { amb.classList.add('rolling'); timers.push(setTimeout(() => amb.classList.remove('rolling'), 2800)); }
    amb.classList.toggle('lights', n >= 3);
    camera(n);
    root.dataset.step = String(n);
  }
  // On a narrow screen the scene shows half the road and the camera follows the action (like a side-scroller).
  const CAM = [40, 40, 120, 300, 580];
  function camera(n) {
    const narrow = (root.clientWidth || 1200) < 700;
    svgEl.setAttribute('viewBox', narrow ? '0 0 600 340' : '0 0 1200 340');
    svgEl.querySelector('.cam').style.transform = narrow ? `translateX(${-CAM[n]}px)` : '';
  }
  if ('ResizeObserver' in window) new ResizeObserver(() => camera(Number(root.dataset.step || 0))).observe(root);
  function play(pace = 3600) {
    clear(); go(0, true);
    timers.push(setTimeout(() => go(1), 400));
    for (let i = 2; i <= 4; i++) timers.push(setTimeout(() => go(i), 400 + (i - 1) * pace));
    timers.push(setTimeout(() => { root.dataset.done = '1'; document.documentElement.dataset.storyDone = '1'; }, 400 + 3 * pace + 2400));
  }
  root.querySelectorAll('.story-step').forEach(b => b.onclick = () => { clear(); go(Number(b.dataset.i), reduced()); });
  root.querySelector('#storyReplay').onclick = () => { if (reduced()) { clear(); go(4, true); return; } play(); };
  if (reduced()) { go(4, true); return { play, go }; }
  go(0, true);
  if (auto) {
    root.querySelector('.story-steps').setAttribute('aria-hidden', 'true');
    root.scrollIntoView({ block: 'center' });
    timers.push(setTimeout(() => play(3600), 600));
  } else if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { if (es.some(e => e.isIntersecting)) { io.disconnect(); play(); } }, { threshold: 0.45 });
    io.observe(svgEl);
  } else play();
  return { play, go };
}

// ------------------------------------------------------------------ 2. presenter strip: follows the real event stream
/** Positions are set ONLY from incident events on the hub. Between two events, motion is interpolated from the
 *  simulated ETA the server sent and the sim speed (the same numbers the server uses for its timers). */
/**
 * Road journey: one horizontal road with five stops (witness reports → volunteer rides → 108 on the way →
 * hospital ready → admitted). The rider, the ambulance and the hospital are moved ONLY by incident data passed to
 * update(inc) from the live relay events (the landing page's idle loop is the one exception, and says so).
 * Motion graphics: a dashed trail that draws itself behind each vehicle, an ETA chip that travels with it, a siren
 * glow, a pulsing hospital cross, and a one-off "Gemini read the report" sparkle when the AI refinement arrives.
 * prefers-reduced-motion: static positions (half-way while en route), no timers, no glow, no burst.
 * opts: { simSpeed, size: 'sm'|'md'|'lg', theme: 'light'|'dark', focus: null|'volunteer'|'ambulance', label }
 */
export function mountRelayStrip(root, { simSpeed = 20, size = 'md', theme = 'light', focus = null, label = 'Demo: these responders are pretend' } = {}) {
  const H = 92, GROUND = 70, S = { sm: 0.9, md: 1.2, lg: 1.55 }[size] || 1.2;
  root.classList.add('rj-host', 'rj-' + size, 'rj-' + theme);
  const dark = theme === 'dark';
  root.innerHTML = `<div class="rj-stage"><svg class="relay" height="${Math.round(H * S)}" role="img" aria-label="Responders on the road (demo), moved by the live report events">
      <defs><linearGradient id="rjSky${size}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dark ? '#161A22' : '#FBF3E6'}"/><stop offset="1" stop-color="${dark ? '#0F1115' : '#F1E4CF'}"/></linearGradient>
        <radialGradient id="rjGlow${size}"><stop offset="0" stop-color="#FF3B4E" stop-opacity=".55"/><stop offset="1" stop-color="#FF3B4E" stop-opacity="0"/></radialGradient></defs>
      <rect x="0" y="0" width="100%" height="${H}" fill="url(#rjSky${size})"/>
      <g class="rj-hills"></g>
      <rect x="0" y="${GROUND - 2}" width="100%" height="${H - GROUND + 2}" fill="${dark ? '#2A2F39' : '#3A3F45'}"/>
      <line class="rj-lane" x1="0" x2="100%" y1="${GROUND + 9}" y2="${GROUND + 9}" stroke="#FAF9F6" stroke-width="1.2" stroke-dasharray="8 8" opacity=".45"/>
      <g class="rs-labels"></g>
      <line class="rj-trail rj-trail-v" y1="${GROUND + 5}" y2="${GROUND + 5}" x1="0" x2="0"/>
      <line class="rj-trail rj-trail-a" y1="${GROUND + 13}" y2="${GROUND + 13}" x1="0" x2="0"/>
      <g class="rs-scene"></g>
      <g class="rs-hosp"><g class="rs-hosp-in">${hospital({ label: '', badge: 'Heads-up received' })}</g></g>
      <g class="rs-wit"><g transform="scale(.52)">${witness()}</g></g>
      <g class="rj-ai" style="display:none"><g class="rj-ai-in">${[[0, 0, 6], [-9, 5, 3.5], [8, 6, 3]].map(([x, y, r]) => `<path transform="translate(${x} ${y}) scale(${r / 10})" d="M0 -10C.6 -4 4 -.6 10 0 4 .6.6 4 0 10-.6 4-4 .6-10 0-4-.6-.6-4 0-10z" fill="#A78BFA"/>`).join('')}</g>
        <text class="rj-ai-t" x="16" y="3">Gemini read the report</text></g>
      <g class="rs-amb" style="display:none"><circle class="rj-glow" cx="2" cy="-34" r="34" fill="url(#rjGlow${size})"/><g class="rs-flip"><g transform="scale(.42)">${ambulance()}</g></g>
        <g class="rj-chip rj-chip-a" transform="translate(0 -46)"><rect rx="7" height="15" y="-11"/><text y="0"></text></g></g>
      <g class="rs-rider" style="display:none"><g transform="scale(.48)">${rider()}</g>
        <g class="rj-chip rj-chip-v" transform="translate(4 -48)"><rect rx="7" height="15" y="-11"/><text y="0"></text></g></g>
    </svg>
    <div class="rs-note"><span class="tag sim">${label}</span><span class="rs-how">Moves as the report moves</span></div></div>
    <ol class="rj-steps">${['Someone reports', 'First-aider rides', '108 on the way', 'Hospital ready', 'Admitted'].map((t, i) => `<li data-s="${i}"><i>${i + 1}</i><span>${t}</span></li>`).join('')}</ol>
    <div class="rj-cap rs-txt" id="rsTxt" aria-live="polite">Waiting for a report.</div>`;
  const svgEl = root.querySelector('svg');
  const q = (s) => root.querySelector(s);
  let W = 1200, inc = null, firstSeen = {}, raf = 0, slow = 0, aiSeen = null, aiAt = 0;
  const X = { start: .08, scene: .36, base: .63, hosp: .9 };
  const px = (f) => Math.round(f * W);
  const still = () => reduced();
  function layout() {
    W = Math.max(300, (svgEl.clientWidth || root.clientWidth || 1200) / S);
    svgEl.setAttribute('viewBox', `0 0 ${Math.round(W)} ${H}`);
    q('.rs-hosp').setAttribute('transform', `translate(${px(X.hosp)} ${GROUND - 2}) scale(.3)`);
    q('.rs-wit').setAttribute('transform', `translate(${px(X.scene) - 26} ${GROUND - 2})`);
    q(".rj-ai").setAttribute("transform", `translate(${px(X.scene) - 30} 9)`);
    q('.rs-scene').innerHTML = `<g transform="translate(${px(X.scene)} ${GROUND - 2})"><g transform="scale(.5)">${seated()}</g></g>`;
    q('.rj-hills').innerHTML = `<path d="M0 ${GROUND - 2} Q ${px(.12)} ${GROUND - 26} ${px(.24)} ${GROUND - 6} T ${px(.5)} ${GROUND - 10} T ${px(.78)} ${GROUND - 8} T ${W} ${GROUND - 14} V ${GROUND} H 0z" fill="${dark ? '#1D222B' : '#E8D7BA'}"/>`;
    const hn = hospName();
    q('.rs-labels').innerHTML = [[X.start, 'First-aider'], [X.scene, 'Crash scene'], [X.base, '108 base'], [X.hosp, hn]]
      .map(([f, t]) => `<text x="${px(f)}" y="${H - 3}" text-anchor="middle" class="rs-lbl">${esc(t)}</text>`).join('');
    tick();
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lerp = (a, b, p) => a + (b - a) * Math.max(0, Math.min(1, p));
  const hospName = () => inc?.hospital?.chosen?.short || inc?.hospital?.short || 'Hospital';
  const paStatus = () => inc?.preAlert?.status || inc?.hospital?.accepted || null;
  function pickVol(vs) {
    const there = vs.find(v => v.status === 'arrived' || v.status === 'handed over'); if (there) return there;
    const due = (v) => since('v' + v.id, v.acceptedAt) + (v.etaMin * 60000) / simSpeed;
    const going = vs.filter(v => v.status === 'en route').sort((a, b) => due(a) - due(b));
    if (going.length) return going[0];
    return vs.filter(v => v.status === 'alerted').sort((a, b) => a.etaMin - b.etaMin)[0] || null;
  }
  function since(key, ts) { if (ts) return ts; if (!firstSeen[key]) firstSeen[key] = Date.now(); return firstSeen[key]; }
  function chip(sel, text) {
    const g = q(sel); if (!text) { g.style.display = 'none'; return; }
    g.style.display = ''; const t = g.querySelector('text'); if (t.textContent !== text) t.textContent = text;
    const w = Math.round(text.length * 5.6 + 14); const r = g.querySelector('rect'); r.setAttribute('width', w); r.setAttribute('x', -w / 2); t.setAttribute('x', 0);
  }
  const trail = (sel, x1, x2) => { const l = q(sel); if (x1 == null) { l.style.display = 'none'; return; } l.style.display = ''; l.setAttribute('x1', Math.round(Math.min(x1, x2))); l.setAttribute('x2', Math.round(Math.max(x1, x2))); };
  function tick() {
    cancelAnimationFrame(raf); raf = 0; clearTimeout(slow); if (!inc) return;
    const now = Date.now(); let moving = false; const sx = px(X.scene), hn = hospName();
    const st = ['done', '', '', '', '']; const cap = [];
    // volunteer
    const vs = (inc.volunteers || []).filter(v => focus !== 'ambulance');
    const v = pickVol(vs); const rEl = q('.rs-rider'), rCh = rEl.querySelector('.ch-rider');
    if (v) {
      rEl.style.display = ''; let x = px(X.start), c = '';
      const who = focus === 'volunteer' ? 'You' : v.first;
      if (v.status === 'en route') {
        const t0 = since('v' + v.id, v.acceptedAt), dur = Math.max(1, (v.etaMin * 60000) / simSpeed);
        const p = still() ? 0.5 : Math.min(0.97, (now - t0) / dur); x = lerp(px(X.start), sx - 70, p); moving = p < 0.97;
        const m = v.etaLeftMin ?? Math.max(1, Math.round(v.etaMin * (1 - p)));
        c = `${who} · ${m} min`; st[1] = 'now'; cap.push(`${who === 'You' ? 'You are' : who + ' is'} riding in · about ${m} min`);
        trail('.rj-trail-v', px(X.start), x);
      } else if (v.status === 'arrived' || v.status === 'handed over') { x = sx - 70; c = `${who} · on scene`; st[1] = 'done'; trail('.rj-trail-v', px(X.start), x); if (!inc.ambulance) cap.push(`${who === 'You' ? 'You are' : who + ' is'} on scene giving first aid`); }
      else { c = `${who} · alerted`; st[1] = 'now'; cap.push(`${who === 'You' ? 'You were' : who + ' was'} alerted · ${Math.round(v.etaMin)} min away`); trail('.rj-trail-v', null); }
      chip('.rj-chip-v', c);
      rEl.setAttribute('transform', `translate(${Math.round(x)} ${GROUND + 4})`);
      rCh.classList.toggle('rolling', v.status === 'en route' && !still());
    } else { rEl.style.display = 'none'; trail('.rj-trail-v', null); st[1] = (inc.volunteers || []).length ? 'now' : 'skip'; }
    // ambulance
    const a = focus === 'volunteer' ? null : inc.ambulance, aEl = q('.rs-amb'), aCh = aEl.querySelector('.ch-amb');
    if (a) {
      aEl.style.display = ''; let x = px(X.base), dir = -1, c = '108 · dispatching', run = false;
      const k = (s) => ((s || 0) * 1000) / simSpeed;
      const toScene = a.toSceneS || (a.etaMin ? a.etaMin * 60 : 480), toHosp = a.toHospitalS || 900;
      if (a.status === 'en route to scene') {
        const p = still() ? 0.5 : Math.min((now - since('a1', a.departedAt)) / k(toScene), .98);
        x = lerp(px(X.base), sx + 60, p); moving = run = true; st[2] = 'now';
        c = `108 · ${a.etaLeftMin ?? Math.max(1, Math.round(toScene / 60 * (1 - p)))} min`; cap.push('108 ambulance on the way to the scene');
        trail('.rj-trail-a', px(X.base), x);
      } else if (a.status === 'at scene') { x = sx + 60; st[2] = 'done'; c = '108 · at scene'; cap.push('108 at the scene, patient being loaded'); trail('.rj-trail-a', px(X.base), x); }
      else if (a.status === 'transporting') {
        const t0 = a.departedAt ? a.departedAt + k(toScene + (a.sceneS || 0)) : since('a2');
        const p = a.progress ?? (still() ? 0.5 : Math.min((now - t0) / k(toHosp), .98));
        x = lerp(sx + 60, px(X.hosp) - 70, p); dir = 1; moving = run = a.progress == null; st[2] = 'done'; st[4] = 'now';
        c = `108 · ${a.etaLeftMin ?? Math.max(1, Math.round(toHosp / 60 * (1 - p)))} min`; cap.push(`108 taking the patient to ${hn}`);
        trail('.rj-trail-a', sx + 60, x);
      } else if (a.status === 'arrived at hospital') { x = px(X.hosp) - 70; dir = 1; st[2] = 'done'; c = '108 · arrived'; trail('.rj-trail-a', sx + 60, x); }
      else { st[2] = 'now'; cap.push('108 ambulance being dispatched'); trail('.rj-trail-a', null); }
      chip('.rj-chip-a', c);
      aEl.setAttribute('transform', `translate(${Math.round(x)} ${GROUND + 1})`);
      aEl.querySelector('.rs-flip').setAttribute('transform', `scale(${dir} 1)`);
      aEl.classList.toggle('rj-siren', a.status !== 'arrived at hospital' && !still());
      aCh.classList.toggle('rolling', run && !still());
      aCh.classList.toggle('lights', a.status !== 'arrived at hospital' && !still());
    } else { aEl.style.display = 'none'; trail('.rj-trail-a', null); if (focus !== 'volunteer') st[2] = inc.triage?.category === 'none' ? 'skip' : ''; }
    // hospital
    const pa = paStatus(), admitted = inc.status === 'admitted' || inc.admitted;
    const hEl = q('.rs-hosp-in .ch-hosp');
    hEl.classList.toggle('lit', Boolean(pa)); hEl.classList.toggle('rj-pulse', Boolean(pa) && !admitted && !still());
    const bt = admitted ? 'Patient admitted' : pa === 'accepted' ? 'Trauma team ready' : 'Heads-up received';
    const bEl = hEl.querySelector('.ch-badge-t'); if (bEl.textContent !== bt) bEl.textContent = bt;
    if (pa) { st[3] = pa === 'accepted' || admitted ? 'done' : 'now'; if (st[3] === 'now') cap.push(`${hn} got the heads-up`); else if (!admitted && a?.status !== 'transporting') cap.push(`${hn} trauma team is ready`); }
    if (admitted) { st[4] = 'done'; cap.length = 0; cap.push(`Patient admitted at ${hn}`); }
    // Gemini sparkle: once, when the AI refinement first arrives for this incident
    const aiDone = inc.ai && inc.ai.engine && inc.ai.engine !== 'rules' && !inc.ai.pending;
    const aiEl = q('.rj-ai'); aiEl.style.display = aiDone ? '' : 'none';
    if (aiDone && aiSeen !== inc.id) { aiSeen = inc.id; aiAt = now; if (!still()) { aiEl.classList.remove('rj-burst'); void aiEl.getBBox(); aiEl.classList.add('rj-burst'); } }
    const aiFresh = aiDone && now - aiAt < 5000;
    root.querySelectorAll('.rj-steps li').forEach((li, i) => { li.className = st[i] || ''; });
    const txt = cap.join(' · ') || (st[3] === 'done' ? `${hn} trauma team is ready` : 'Witness reported the crash. Alerts went out in milliseconds.');
    const capEl = q('#rsTxt'), html = (aiFresh ? '<b class="rj-aicap">✦ Gemini read the report</b> · ' : '') + esc(txt);
    if (capEl.innerHTML !== html) capEl.innerHTML = html;
    if (moving && !still()) raf = requestAnimationFrame(tick);
    if ((moving || aiFresh) && !still()) slow = setTimeout(tick, 1000);
  }
  function update(next, { replay = false } = {}) {
    if (!next) return;
    const isNew = !inc || inc.id !== next.id;
    if (isNew) { firstSeen = {}; }
    const had = hospName();
    inc = next;
    if (isNew || had !== hospName()) layout();
    if (isNew && !replay && !still()) { const w = q('.rs-wit .ch-witness'); w.classList.remove('calling'); void w.getBBox(); w.classList.add('calling'); setTimeout(() => w.classList.remove('calling'), 5000); }
    tick();
  }
  function reset() {
    inc = null; firstSeen = {}; aiSeen = null; cancelAnimationFrame(raf); clearTimeout(slow);
    ['.rs-rider', '.rs-amb', '.rj-ai', '.rj-trail-v', '.rj-trail-a'].forEach(s => q(s).style.display = 'none');
    q('.rs-hosp-in .ch-hosp').classList.remove('lit', 'rj-pulse'); root.querySelectorAll('.rj-steps li').forEach(li => { li.className = ''; });
    q('#rsTxt').textContent = 'Waiting for a report.';
  }
  layout(); reset();
  let ro = null;
  if ('ResizeObserver' in window) { ro = new ResizeObserver(() => layout()); ro.observe(root); }
  function destroy() { cancelAnimationFrame(raf); clearTimeout(slow); ro?.disconnect(); }
  return { update, reset, destroy };
}

/** Landing page: an idle, scripted loop of one made-up incident (no live data), labelled as an illustration. */
export function idleJourney(root, opts = {}) {
  const strip = mountRelayStrip(root, { ...opts, simSpeed: 20, label: 'Illustration · Demo: these responders are pretend' });
  root.querySelector('.rs-how').textContent = 'A short loop, not live';
  const base = () => ({ id: 'DEMO', hospital: { chosen: { short: 'SCB Cuttack' } }, triage: { category: 'critical' } });
  if (reduced()) { const t = Date.now(); strip.update({ ...base(), volunteers: [{ id: 1, first: 'Ravi', status: 'en route', etaMin: 3, acceptedAt: t }], ambulance: { status: 'en route to scene', toSceneS: 150, departedAt: t }, preAlert: { status: 'sent' }, ai: { engine: 'gemini' } }); return strip; }
  let timers = [];
  const run = () => {
    const t0 = Date.now(), at = (ms, f) => timers.push(setTimeout(f, ms));
    const vol = (status, extra = {}) => [{ id: 1, first: 'Ravi', status, etaMin: 2.5, acceptedAt: t0 + 1500, ...extra }];
    strip.reset();
    at(200, () => strip.update({ ...base(), volunteers: vol('alerted'), ambulance: { status: 'dispatching' } }));
    at(1500, () => strip.update({ ...base(), volunteers: vol('en route'), ambulance: { status: 'en route to scene', toSceneS: 150, sceneS: 50, toHospitalS: 150, departedAt: t0 + 1500 }, preAlert: { status: 'sent' }, ai: { engine: 'rules', pending: true } }));
    at(3800, () => strip.update({ ...base(), volunteers: vol('en route'), ambulance: { status: 'en route to scene', toSceneS: 150, sceneS: 50, toHospitalS: 150, departedAt: t0 + 1500 }, preAlert: { status: 'accepted' }, ai: { engine: 'gemini' } }));
    at(9000, () => strip.update({ ...base(), volunteers: vol('arrived'), ambulance: { status: 'at scene', toSceneS: 150, sceneS: 50, toHospitalS: 150, departedAt: t0 + 1500 }, preAlert: { status: 'accepted' }, ai: { engine: 'gemini' } }));
    at(11500, () => strip.update({ ...base(), volunteers: vol('handed over'), ambulance: { status: 'transporting', toSceneS: 150, sceneS: 50, toHospitalS: 150, departedAt: t0 + 1500 }, preAlert: { status: 'accepted' }, ai: { engine: 'gemini' } }));
    at(19500, () => strip.update({ ...base(), volunteers: vol('handed over'), ambulance: { status: 'arrived at hospital' }, preAlert: { status: 'accepted' }, status: 'admitted', ai: { engine: 'gemini' } }));
    at(24500, () => { timers = []; run(); });
  };
  run();
  return strip;
}

// ------------------------------------------------------------------ 3. volunteer phone: rider on the route
export function rideTrack() {
  return `<div class="ride" aria-hidden="true"><svg class="ride-svg" viewBox="0 0 320 64" preserveAspectRatio="xMidYMid meet">
    <rect x="0" y="50" width="320" height="10" rx="5" fill="#2B3035"/>
    <path d="M10 55H310" stroke="#5A5F66" stroke-width="2" stroke-dasharray="8 8"/>
    <g transform="translate(300 52)"><circle r="7" fill="#C8102E" class="ride-dest"/><circle r="3" fill="#fff"/></g>
    <g class="ride-me" transform="translate(30 56)"><g transform="scale(.42)">${rider()}</g></g>
  </svg></div>`;
}

/** Celebration on arrival: rings and a tick, about 2 seconds. Skipped with reduced motion. */
export function celebrate(host, text = 'On scene. Thank you.') {
  if (reduced()) return;
  const el = document.createElement('div');
  el.className = 'cele'; el.setAttribute('role', 'status');
  el.innerHTML = `<div class="cele-in"><svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
    <circle class="cele-r r1" cx="60" cy="60" r="30"/><circle class="cele-r r2" cx="60" cy="60" r="30"/>
    ${Array.from({ length: 10 }, (_, i) => `<circle class="cele-dot" style="--a:${i * 36}deg;--c:${['#1F9D5C', '#E0A526', '#8CC4F5', '#FAF9F6'][i % 4]}" cx="60" cy="60" r="4"/>`).join('')}
    <circle cx="60" cy="60" r="28" fill="#1F9D5C"/><path class="cele-tick" d="M47 61l9 9 18 -19" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <b>${text}</b></div>`;
  host.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

// ------------------------------------------------------------------ 4. witness first-aid cards (only AFTER sending)
const ILL = {
  scene: `<svg viewBox="0 0 160 90"><rect y="62" width="160" height="28" fill="#3A3F45"/><rect y="56" width="160" height="8" fill="#D9C7A7"/>
    <g transform="translate(20 0)"><rect x="10" y="34" width="70" height="22" rx="6" fill="#3B7DD8"/><path d="M22 34L32 20H58L68 34Z" fill="#3B7DD8"/><path d="M27 33L34 23H46V33ZM49 33V23H56L63 33Z" fill="#9CC9E8"/>
    <circle cx="26" cy="58" r="7" fill="#16181A"/><circle cx="66" cy="58" r="7" fill="#16181A"/>
    <rect class="ill-blink" x="76" y="38" width="6" height="6" rx="1" fill="#F2A31B"/><rect class="ill-blink" x="8" y="38" width="6" height="6" rx="1" fill="#F2A31B"/></g>
    <g transform="translate(128 56)"><path d="M0 -26L14 0H-14Z" fill="#FAF9F6" stroke="#C8102E" stroke-width="4" stroke-linejoin="round"/></g></svg>`,
  stop: `<svg viewBox="0 0 160 90"><circle cx="80" cy="45" r="38" fill="#FDF2F3"/><g transform="translate(80 48)"><g class="ill-push">
    <path d="M-16 26V-6a5 5 0 0 1 10 0V-20a5 5 0 0 1 10 0V-22a5 5 0 0 1 10 0V-14a5 5 0 0 1 10 0V10Q24 26 6 30H-6Q-16 30 -16 26Z" fill="#A86B45" stroke="#6E4630" stroke-width="2"/>
    <path d="M-16 4Q-26 -4 -24 8L-14 22" fill="#A86B45" stroke="#6E4630" stroke-width="2"/></g></g></svg>`,
  helmet: `<svg viewBox="0 0 160 90"><g transform="translate(70 50)"><circle r="20" fill="#6E4630"/><path d="M-24 2Q-26 -30 0 -32Q26 -30 24 -4L-24 6Z" fill="#F4F1E8" stroke="#2B3035" stroke-width="2"/><path d="M0 -32V2" stroke="#3B7DD8" stroke-width="4"/><path d="M8 -8H26" stroke="#2B3035" stroke-width="3"/><circle cx="10" cy="4" r="2" fill="#16181A"/></g>
    <g transform="translate(122 34)"><g class="ill-pop"><circle r="16" fill="#1F7A4D"/><path d="M-7 0l5 5 9 -10" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g></g><text x="122" y="72" text-anchor="middle" font-size="11" font-weight="700" fill="#1D5C36">KEEP ON</text></svg>`,
  press: `<svg viewBox="0 0 160 90"><rect x="20" y="52" width="120" height="18" rx="9" fill="#A86B45"/><g class="ill-press"><rect x="56" y="40" width="48" height="14" rx="4" fill="#E5EEF9" stroke="#0B5CAD" stroke-width="2"/>
    <path d="M58 40Q60 22 80 20Q100 22 102 40Z" fill="#8D5A3B" stroke="#6E4630" stroke-width="2"/></g></svg>`,
  comfort: `<svg viewBox="0 0 160 90"><g transform="translate(62 82)">${'' }<circle cy="-48" r="11" fill="#6E4630"/><path d="M-14 -36Q0 -40 14 -36L12 0H-12Z" fill="#C8643E"/></g>
    <g transform="translate(100 82)"><circle cy="-52" r="11" fill="#8D5A3B"/><path d="M-12 -86" /><path d="M-14 -40Q0 -44 14 -40L14 0H-14Z" fill="#1F7A8C"/><path d="M-12 -34L-30 -36" stroke="#1F7A8C" stroke-width="7" stroke-linecap="round"/></g>
    <path class="ill-heart" d="M80 18c-4 -8 -16 -6 -14 4c2 6 14 14 14 14s12 -8 14 -14c2 -10 -10 -12 -14 -4z" fill="#C8102E"/></svg>`,
  side: `<svg viewBox="0 0 160 90"><rect x="10" y="70" width="140" height="6" rx="3" fill="#D9D6CF"/>
    <g class="ch-breathe"><path d="M46 56Q70 48 100 54L104 68H46Z" fill="#1F7A8C"/>
    <path d="M100 58L122 52L130 66M104 64L126 68" stroke="#33415C" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M50 60L34 68" stroke="#1F7A8C" stroke-width="7" stroke-linecap="round"/>
    <circle cx="36" cy="56" r="11" fill="#8D5A3B"/><path d="M27 50Q32 42 42 46Q38 50 30 58Z" fill="#1F1A17"/>
    <path d="M60 52Q66 40 74 50" stroke="#8D5A3B" stroke-width="6" fill="none" stroke-linecap="round"/></g>
    <g class="ill-ring" transform="translate(28 40)"><circle r="6"/></g></svg>`,
  call: `<svg viewBox="0 0 160 90"><rect x="64" y="14" width="32" height="60" rx="6" fill="#16181A"/><rect x="68" y="22" width="24" height="42" rx="2" fill="#8CC4F5"/>
    <g class="ill-ring" transform="translate(80 44)"><circle r="20"/><circle r="20"/></g></svg>`,
};
const ILL_FOR = { airway: 'side', chest: 'comfort', scene: 'scene', spine: 'stop', trapped: 'stop', fracture: 'stop', helmet: 'helmet', bleeding: 'press', cpr: 'press', comfort: 'comfort' };
const ILL_ALT = { scene: 'Car parked off the road with hazard lights blinking', stop: 'A raised hand: do not move the person', helmet: 'Helmet stays on', press: 'Hands pressing down steadily', comfort: 'Sitting beside the person, keeping them calm', side: 'A person lying on their side, breathing', call: 'A phone calling for help' };
export function aidIllustration(key) {
  const k = ILL_FOR[key] || 'call';
  return `<div class="aid-ill" role="img" aria-label="${ILL_ALT[k]}">${ILL[k]}</div>`;
}
