// Zeichnet icon.svg als PNG (180 px) ohne Bildbibliothek; dieselbe Funktion läuft beim Hochladen. Ausgabe: Base64
export async function icon() {
  const N = 180, k = 512 / N, raw = new Uint8Array(N * (N * 3 + 1));
  const rot = (x, y, a, cx, cy) => { const r = -a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]; };
  const box = (x, y, l, t) => { const q = 105, dx = Math.abs(x - l - q) - q + 42, dy = Math.abs(y - t - q) - q + 42; return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) <= 42 && Math.max(dx, dy) <= 42; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), A = [23, 112, 75], B = [15, 77, 52], C = [10, 53, 35];
  const px = (x, y) => {
    const d = Math.min(1, Math.hypot(x - 256, y - 215) / 358); let c = d < .65 ? mix(A, B, d / .65) : mix(B, C, (d - .65) / .35);
    let [u, v] = rot(x, y, -13, 190, 210);
    if (box(u, v, 82, 98)) c = [[138, 154], [236, 154], [187, 203], [138, 252], [236, 252]].some(p => Math.hypot(u - p[0], v - p[1]) < 21) ? [29, 26, 20] : [255, 253, 247]; else if (box(u, v, 82, 110)) c = mix(c, C, .5);
    [u, v] = rot(x, y, 12, 330, 330);
    if (box(u, v, 228, 226)) c = Math.hypot(u - 333, v - 331) < 34 ? [245, 210, 28] : [200, 48, 44]; else if (box(u, v, 228, 238)) c = mix(c, C, .5);
    return c;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const s = [0, 0, 0]; for (let j = 0; j < 9; j++) px((x + (j % 3 + .5) / 3) * k, (y + ((j / 3 | 0) + .5) / 3) * k).forEach((v, i) => s[i] += v / 9); raw.set(s.map(Math.round), y * (N * 3 + 1) + 1 + x * 3); }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const crc = b => { let c = -1; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
  const u32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], chunk = (t, d) => { const b = [...new TextEncoder().encode(t), ...d]; return [...u32(d.length), ...b, ...u32(crc(b))]; };
  const out = [137, 80, 78, 71, 13, 10, 26, 10, ...chunk('IHDR', [...u32(N), ...u32(N), 8, 2, 0, 0, 0]), ...chunk('IDAT', z), ...chunk('IEND', [])];
  return btoa(out.map(x => String.fromCharCode(x)).join(''));
}
if (process.argv[1]?.endsWith('icon.mjs')) process.stdout.write(await icon());
