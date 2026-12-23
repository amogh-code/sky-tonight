/*
  Downloads the public orbit lists from CelesTrak once and packs them into data/sky.bin.gz.
  Every visitor reads that one copy, so CelesTrak is asked once per refresh and not once per visitor.

  node tools/build-data.mjs            download, then write data/
  node tools/build-data.mjs --from DIR use CSV files already in DIR (active.csv, visual.csv, satcat.csv ...)

  If the main list fails, nothing is written and the exit code is 1: the site keeps its last good copy.
*/
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { kindOf } from '../js/kinds.js';
import { fleetMagnitude, sizeMagnitude, heightFromMotion } from '../js/brightness.js';

const GROUPS = ['active', 'stations', 'visual', 'last-30-days', 'gnss', 'weather', 'resource', 'science',
  'fengyun-1c-debris', 'cosmos-2251-debris', 'iridium-33-debris', 'cosmos-1408-debris'];
const from = process.argv.includes('--from') ? process.argv[process.argv.indexOf('--from') + 1] : null;
const root = new URL('../', import.meta.url);
const wait = ms => new Promise(r => setTimeout(r, ms));

export function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); if (row.length > 1) rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); if (row.length > 1) rows.push(row); }
  const head = rows.shift() || [];
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

// McCants rates objects about 0.7 brighter than the scale used here. Both anchors agree: the ISS (-2.5 against -1.8) and Hubble (1.5 against 2.2).
const SHIFT = .7;

let stop = false;
async function get(name, url) {
  if (from) return readFile(`${from}/${name}.csv`, 'utf8').catch(() => null);
  if (stop) return null;
  const r = await fetch(url, { headers: { 'User-Agent': 'sky-tonight data refresh' } }).catch(e => ({ ok: false, status: String(e) }));
  console.log(name, r.status);
  // CelesTrak asks automated clients to stop after an error. Going on could get the address blocked.
  if (!r.ok) { stop = true; return null; }
  await wait(1500);
  return r.text();
}

const objects = new Map(), counts = {};
for (const g of GROUPS) {
  const text = await get(g, `https://celestrak.org/NORAD/elements/gp.php?GROUP=${g}&FORMAT=csv`);
  const rows = text ? parseCSV(text).filter(r => r.NORAD_CAT_ID && r.MEAN_MOTION) : [];
  counts[g] = rows.length;
  if (g === 'active' && rows.length < 5000) { console.error('The main list did not arrive. Keeping the last good copy.'); process.exit(1); }
  for (const r of rows) {
    const id = +r.NORAD_CAT_ID, o = objects.get(id);
    if (o) { o.groups.add(g.endsWith('debris') ? 'debris' : g); if (r.EPOCH > o.r.EPOCH) o.r = r; }
    else objects.set(id, { r, groups: new Set([g.endsWith('debris') ? 'debris' : g]) });
  }
}

const satcat = new Map(); let onOrbit = 0;
const catText = await get('satcat', 'https://celestrak.org/pub/satcat.csv');
if (catText) for (const r of parseCSV(catText)) {
  if (!r.DECAY_DATE && r.ORBIT_CENTER === 'EA') onOrbit++;
  satcat.set(+r.NORAD_CAT_ID, r);
}

const mccants = new Map();
for (const line of (await readFile(new URL('data/standard-magnitudes.txt', root), 'utf8')).split('\n')) {
  const [id, m] = line.split(' '); if (m) mccants.set(+id, +m);
}

const list = [...objects.entries()].sort((a, b) => a[0] - b[0]);
const n = list.length, owners = [], launches = [], names = [];
const index = (arr, v) => { let i = arr.indexOf(v); if (i < 0) { arr.push(v); i = arr.length - 1; } return i; };
const launchAt = new Map(), ownerAt = new Map();
const col = {
  num: new Uint32Array(n), epoch: new Float64Array(n), motion: new Uint32Array(n), ecc: new Uint32Array(n),
  inc: new Uint32Array(n), node: new Uint32Array(n), peri: new Uint32Array(n), mean: new Uint32Array(n),
  bstar: new Float32Array(n), kind: new Uint8Array(n), mag: new Int16Array(n), flags: new Uint8Array(n),
  launch: new Uint16Array(n), owner: new Uint8Array(n), day: new Uint16Array(n),
};
list.forEach(([id, { r, groups }], i) => {
  const cat = satcat.get(id) || {}, name = r.OBJECT_NAME.trim(), rev = +r.MEAN_MOTION, h = heightFromMotion(rev, +r.ECCENTRICITY);
  let mag = fleetMagnitude(name, h, +r.INCLINATION), guess = 0;
  if (mag === null) mag = mccants.has(id) ? mccants.get(id) + SHIFT : id === 48274 ? -.6 : null;
  if (mag === null) { guess = 1; mag = +cat.RCS > 0 ? sizeMagnitude(+cat.RCS) : groups.has('debris') ? 11 : rev < 2 ? 5.5 : 8.5; }
  const kind = kindOf(name, groups, cat.OBJECT_TYPE);
  const code = r.OBJECT_ID?.slice(0, 8) || '';
  if (!launchAt.has(code)) launchAt.set(code, index(launches, code));
  const own = cat.OWNER || ''; if (!ownerAt.has(own)) ownerAt.set(own, Math.min(255, index(owners, own)));
  col.num[i] = id; col.epoch[i] = Date.parse(r.EPOCH.slice(0, 23) + 'Z') + (+('0.' + (r.EPOCH.split('.')[1] || '').slice(3)) || 0);
  col.motion[i] = Math.round(rev * 1e8); col.ecc[i] = Math.round(+r.ECCENTRICITY * 1e8);
  col.inc[i] = Math.round(+r.INCLINATION * 1e4); col.node[i] = Math.round(+r.RA_OF_ASC_NODE * 1e4);
  col.peri[i] = Math.round(+r.ARG_OF_PERICENTER * 1e4); col.mean[i] = Math.round(+r.MEAN_ANOMALY * 1e4);
  col.bstar[i] = +r.BSTAR; col.kind[i] = kind; col.mag[i] = Math.round(mag * 100);
  col.flags[i] = (groups.has('visual') ? 1 : 0) | (guess ? 2 : 0) | (groups.has('last-30-days') ? 4 : 0);
  col.launch[i] = launchAt.get(code); col.owner[i] = ownerAt.get(own);
  col.day[i] = cat.LAUNCH_DATE ? Math.round(Date.parse(cat.LAUNCH_DATE + 'T00:00Z') / 864e5) + 8000 : 0;
  names.push(name.replace(/\n/g, ' '));
});

const newest = col.epoch.reduce((a, b) => Math.max(a, b), 0);
const made = from && process.env.MADE ? +process.env.MADE : Date.now();
const cols = Object.entries(col).map(([k, a]) => [k, a.constructor.name, a]);
const head = Buffer.from(JSON.stringify({ made, newest, n, onOrbit, counts, owners, launches, names: names.join('\n'), cols: cols.map(c => c.slice(0, 2)) }));
const pad = b => Buffer.concat([b, Buffer.alloc((8 - b.length % 8) % 8, 32)]);
const h = pad(head), size = Buffer.alloc(8); size.writeUInt32LE(h.length);
const raw = Buffer.concat([size, h, ...cols.map(c => pad(Buffer.from(c[2].buffer)))]);
await mkdir(new URL('data/', root), { recursive: true });
const gz = gzipSync(raw, { level: 9 });
await writeFile(new URL('data/sky.bin.gz', root), gz);
await writeFile(new URL('data/info.json', root), JSON.stringify({ made: new Date(made).toISOString(), objects: n, onOrbit, counts }, null, 1) + '\n');
console.log(n, 'objects,', Math.round(gz.length / 1024), 'KB packed,', onOrbit, 'in the full catalogue');
