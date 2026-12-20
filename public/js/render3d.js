// Tilt-in-3D cards for the Blender renders (<div class="r3d-card" data-tilt>). No library.
// Motion stops for people who ask for reduced motion.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
for (const el of document.querySelectorAll('.r3d-card[data-tilt]')) {
  if (still) { el.querySelectorAll('video').forEach(v => { v.removeAttribute('autoplay'); v.pause(); }); continue; }
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(1100px) rotateY(${x * 7}deg) rotateX(${-y * 7}deg) scale(1.015)`;
    el.style.setProperty('--gx', `${(x + 0.5) * 100}%`); el.style.setProperty('--gy', `${(y + 0.5) * 100}%`);
  });
  el.addEventListener('pointerleave', () => { el.style.transform = ''; });
}
