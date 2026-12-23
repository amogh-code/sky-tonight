// Unpacks data/sky.bin.gz: names and labels in a JSON head, numbers in plain columns after it.
const TYPES = { Uint32Array, Float64Array, Float32Array, Int16Array, Uint16Array, Uint8Array };

export function unpack(buf) {
  const size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, size)));
  let at = 8 + size; const col = {};
  for (const [name, type] of head.cols) {
    const T = TYPES[type], bytes = head.n * T.BYTES_PER_ELEMENT;
    col[name] = new T(buf.slice(at, at + bytes)); at += bytes + (8 - bytes % 8) % 8;
  }
  return { ...head, names: head.names.split('\n'), col };
}

export async function loadCatalog(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error('orbits ' + r.status);
  const bytes = new Uint8Array(await r.arrayBuffer());
  // Some servers unpack .gz files on the way. Look at the first bytes instead of guessing.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return unpack(bytes.buffer);
  return unpack(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
