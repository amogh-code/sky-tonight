// The three panels: things to play, your sky, and places.
import { LESSONS, icon } from './lessons.js';
import { KINDS } from './kinds.js';
import { drawLand } from './land.js';
import { DEG, clamp } from './frames.js';
const $ = s => document.querySelector(s), box = $('#sheet'), page = $('#page'); let run = 0;
function open(html) { page.innerHTML = html; if (!box.open) box.showModal(); box.scrollTop = 0; $('#shut').onclick = () => box.close(); box.onclick = e => { if (e.target === box) box.close(); }; return ++run; }
// On a phone a panel is something you can flick away.
{ let y0 = null, d = 0; box.addEventListener('touchstart', e => { y0 = innerWidth < 760 && box.scrollTop <= 0 && e.target.type !== 'search' ? e.touches[0].clientY : null; d = 0; }, { passive: true });
  box.addEventListener('touchmove', e => { if (y0 === null) return; d = e.touches[0].clientY - y0; if (d < 0 || box.scrollTop > 0) { y0 = null; box.style.transform = ''; return; } e.preventDefault(); box.style.transition = 'none'; box.style.transform = `translateY(${d}px)`; }, { passive: false });
  const end = () => { if (y0 === null) return; y0 = null; box.style.transition = 'transform .3s cubic-bezier(.2,1,.3,1)'; if (d > 110) { box.style.transform = 'translateY(100%)'; setTimeout(() => { box.close(); box.style.transform = box.style.transition = ''; }, 220); } else box.style.transform = ''; }; box.addEventListener('touchend', end); box.addEventListener('touchcancel', end); }
const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

export function openPlay(app) {
  const id = open(`<h2>Play with it</h2><div class="toys">${LESSONS.filter(l => l.short).map(l => `<button data-id="${l.id}" data-touch><canvas></canvas><span>${l.short}</span></button>`).join('')}</div>`);
  const all = [...page.querySelectorAll('.toys button')]; for (const b of all) b.onclick = () => { box.close(); app.enter(b.dataset.id); };
  const slow = matchMedia('(prefers-reduced-motion: reduce)').matches, draw = t => { if (!box.open || id !== run) return; for (const b of all) { const c = b.firstChild, w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio); if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); icon(b.dataset.id, g, w, h, t / 1000 + 1.3); } if (!slow) requestAnimationFrame(draw); }; draw(performance.now());
}

const LANDS = ['City', 'Suburb', 'Village', 'Wild'], thumbs = [];
function thumb(k) { if (thumbs[k]) return thumbs[k]; const c = document.createElement('canvas'); c.width = 320; c.height = 256; const g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#080d20'); q.addColorStop(1, ['#6b4a33', '#3a2f3a', '#141b36', '#0b1330'][k]); g.fillStyle = q; g.fillRect(0, 0, 320, 256); let s = 11 + k; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; g.fillStyle = '#fff'; for (let i = 0; i < [7, 40, 150, 420][k]; i++) { g.globalAlpha = .3 + R() * .7; const z = R() < .1 ? 2.4 : 1.2; g.fillRect(R() * 320, R() * 200, z, z); } g.globalAlpha = 1; const land = drawLand(k), t = document.createElement('canvas'); t.width = 560; t.height = 512; const x = t.getContext('2d'); x.drawImage(land, 200, 0, 560, 512, 0, 0, 560, 512); const d = x.getImageData(0, 0, 560, 512); for (let i = 0; i < d.data.length; i += 4) { const lit = d.data[i + 1] / 255; d.data[i] = 5 + lit * 250; d.data[i + 1] = 7 + lit * 180; d.data[i + 2] = 14 + lit * 90; } x.putImageData(d, 0, 0); g.drawImage(t, 0, 0, 560, 512, 0, 92, 320, 292 * .72); return thumbs[k] = c; }

export function openSky(app) {
  const n = Array(8).fill(0); for (const k of app.cat.col.kind) n[k]++; const phone = 'DeviceOrientationEvent' in window && matchMedia('(pointer:coarse)').matches, age = (Date.now() - app.cat.newest) / 36e5;
  open(`<h2>My sky</h2><div class="lands" role="radiogroup" aria-label="How dark is it where you are?">${LANDS.map((l, k) => `<button role="radio" aria-checked="${app.dark === k}" data-k="${k}"><span>${l}</span></button>`).join('')}</div>
  <h3 class="row"><button class="pill" id="eyes" aria-pressed="${app.eyeOnly}">Only what my eyes can see</button><button class="pill" id="lines" aria-pressed="${app.lines}">Star lines</button>${phone ? `<button class="pill" id="point" aria-pressed="${!!app.compass}">Point my phone</button>` : ''}</h3>
  <div class="kinds">${KINDS.map((k, i) => `<button aria-pressed="${!!(app.mask >> i & 1)}" data-i="${i}"><i class="dot" style="background:${k.color}"></i>${k.name}<b>${n[i].toLocaleString('en-IN')}</b></button>`).join('')}</div>
  <h3></h3>
  <details><summary>How it works</summary><p>Every object’s orbit is published as a handful of numbers. Your browser turns those numbers into a position with SGP4, the same maths the people who track satellites use, for all ${app.cat.n.toLocaleString('en-IN')} objects.</p><p>Then it checks three things. Is it above your horizon? Is it in sunlight, or inside Earth’s shadow? Is your sky dark enough for its brightness?</p><p>The colours of the sky are computed too, from sunlight scattering through air and ozone. The stars, planets and Moon are where they really are.</p></details>
  <details><summary>What it can’t tell you</summary><ul><li>Orbits here are ${age < 48 ? Math.max(1, Math.round(age)) + ' hours' : Math.round(age / 24) + ' days'} old. A satellite that has fired its engine since then will be in a different place.</li><li>Brightness is an estimate. Satellites tumble, tilt and flash, so expect to be off by a step or two.</li><li>Some military satellites are not in the public list, so they are missing here.</li><li>It shows every working satellite on the public list, plus the brightest dead ones and rocket stages.${app.cat.onOrbit ? ` In all, ${app.cat.onOrbit.toLocaleString('en-IN')} tracked objects are up there. Most of the rest are junk.` : ''}</li><li>It doesn’t know about clouds, trees or the building next door.</li></ul></details>
  <details><summary>Where it comes from</summary><ul><li>Orbits: <a href="https://celestrak.org/">CelesTrak</a>, from US Space Force tracking.</li><li>Brightness of the big fleets: <a href="https://academic.oup.com/mnrasl/article/544/1/L15/8251664">Mallama and Cole, 2025</a>, and <a href="https://arxiv.org/abs/2612.15623">2026</a>. Older objects: Mike McCants’s list.</li><li>Sky colours: <a href="https://sebh.github.io/publications/egsr2020.pdf">Hillaire, 2020</a>.</li><li>Earth pictures: NASA Blue Marble and Black Marble.</li><li>Stars and Milky Way: d3-celestial. Orbit maths: satellite.js. Moon and planets: Astronomy Engine.</li></ul><p><a href="https://github.com/amogh-code/sky-tonight">See the code</a>. Your location never leaves this page.</p></details>
  <now-you-know><p>A satellite is always falling. It keeps missing.</p><p>You see them at dusk because they are still in sunlight.</p><p>The TV ones, 36,000 km up, never move in your sky.</p></now-you-know>`);
  for (const b of page.querySelectorAll('.lands button')) { b.prepend(thumb(+b.dataset.k)); b.onclick = () => { app.setDark(+b.dataset.k); page.querySelectorAll('.lands button').forEach(q => q.setAttribute('aria-checked', q === b)); }; }
  for (const b of page.querySelectorAll('.kinds button')) b.onclick = () => { app.mask ^= 1 << +b.dataset.i; b.setAttribute('aria-pressed', !!(app.mask >> +b.dataset.i & 1)); };
  for (const [q, k] of [['#eyes', 'eyeOnly'], ['#lines', 'lines']]) $(q).onclick = e => { app[k] = !app[k]; e.currentTarget.setAttribute('aria-pressed', app[k]); };
  if (phone) $('#point').onclick = () => { point(app); box.close(); };
}

export function openPlaces(app) {
  open(`<h2>Where are you?</h2><input type="search" id="find" placeholder="Any city" autocomplete="off" aria-label="City"><ul class="hits"></ul>${navigator.geolocation ? '<h3><button class="pill" id="here">Use my location</button></h3>' : ''}`);
  const list = page.querySelector('.hits'), names = new Intl.DisplayNames(['en'], { type: 'region' }), key = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), show = q => { const k = key(q.trim()), hits = (k ? [...app.places.filter(p => key(p.name).startsWith(k)), ...app.places.filter(p => !key(p.name).startsWith(k) && key(p.name).includes(k))] : ['Bengaluru', 'New Delhi', 'London', 'Nairobi', 'San Francisco', 'Reykjavík'].map(n => app.places.find(p => p.name === n)).filter(Boolean)).slice(0, 6); list.innerHTML = hits.map((p, i) => `<li><button data-i="${i}">${esc(p.name)}<small>${esc(names.of(p.cc) || p.cc)}</small></button></li>`).join('') || '<li>No city by that name. Try a bigger one nearby.</li>'; list.querySelectorAll('button').forEach(b => { b.onclick = () => { app.setPlace(hits[+b.dataset.i]); app.placeTag(); box.close(); }; }); };
  show(''); $('#find').oninput = e => show(e.target.value); $('#find').onkeydown = e => { if (e.key === 'Enter') list.querySelector('button')?.click(); };
  const h = $('#here'); if (h) h.onclick = () => { h.textContent = 'Asking…'; navigator.geolocation.getCurrentPosition(p => { app.setPlace(app.nearest(p.coords.latitude, p.coords.longitude)); app.placeTag(); box.close(); }, () => { h.textContent = 'Location is blocked. Pick a city.'; }, { timeout: 12000, maximumAge: 6e5 }); };
}

/** Hold the phone up and the view follows it. */
async function point(app) {
  if (app.compass) { removeEventListener(app.compassOn, app.compassFn); app.compass = null; return; }
  try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission(true) !== 'granted') { app.toast('Motion is blocked for this page.'); return; } } catch { app.toast('Motion is blocked for this page.'); return; }
  let aim = null, heard = false; app.compassFn = e => { if (e.beta === null || (e.alpha === null && e.webkitCompassHeading === undefined)) return; heard = true; aim = attitude(e.webkitCompassHeading !== undefined ? -e.webkitCompassHeading : e.alpha, e.beta, e.gamma); };
  app.compassOn = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'; addEventListener(app.compassOn, app.compassFn); if (app.liftGoal) app.liftTo(0); app.touched();
  app.compass = cam => { if (!aim || app.liftGoal > .02) return; const d = ((aim.az - cam.az) % 6.2832 + 9.4248) % 6.2832 - Math.PI; cam.az += d * .16; cam.alt += (clamp(aim.alt, 2 * DEG, 88 * DEG) - cam.alt) * .16; };
  app.toast('Hold it up to the sky.'); setTimeout(() => { if (!heard) { app.toast('This device has no compass.'); removeEventListener(app.compassOn, app.compassFn); app.compass = null; } }, 2500);
}
/** Where the back of the phone points, from the three angles in the W3C orientation spec. */
export function attitude(alpha, beta, gamma) { const a = alpha * DEG, b = beta * DEG, g = gamma * DEG, x = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g), y = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g), z = -Math.cos(b) * Math.cos(g); return { az: (Math.atan2(x, y) + 2 * Math.PI) % (2 * Math.PI), alt: Math.asin(clamp(z, -1, 1)) }; }
