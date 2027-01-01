'use strict';
// Makes a QR code in the browser, so the link with your week never goes through anyone else's server.
// Byte mode, error level L, versions 1 to 40. Follows Project Nayuki's QR Code generator (MIT License, nayuki.io).
// qr(text) returns rows of true/false, or null if the text is too long.
function qr(text) {
  const data = new TextEncoder().encode(text);
  const ECC = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
  const BLK = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];
  const rawBits = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };
  const room = v => Math.floor(rawBits(v) / 8) - ECC[v] * BLK[v];
  let v = 1; while (v <= 40 && room(v) * 8 < 4 + (v < 10 ? 8 : 16) + data.length * 8) v++;
  if (v > 40) return null;

  // the data, padded to fill the version
  const bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push(x >>> i & 1); };
  put(4, 4); put(data.length, v < 10 ? 8 : 16); for (const b of data) put(b, 8);
  const size = room(v) * 8; put(0, Math.min(4, size - bits.length)); put(0, (8 - bits.length % 8) % 8);
  for (let p = 0xEC; bits.length < size; p ^= 0xEC ^ 0x11) put(p, 8);
  const words = []; for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  // Reed-Solomon error correction, split in blocks and interleaved
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; };
  const deg = ECC[v], div = Array(deg).fill(0); div[deg - 1] = 1;
  for (let i = 0, root = 1; i < deg; i++) { for (let k = 0; k < deg; k++) { div[k] = mul(div[k], root); if (k + 1 < deg) div[k] ^= div[k + 1]; } root = mul(root, 2); }
  const rest = d => { const r = Array(deg).fill(0); for (const b of d) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); } return r; };
  const nb = BLK[v], total = Math.floor(rawBits(v) / 8), nShort = nb - total % nb, len = Math.floor(total / nb), blocks = [];
  for (let i = 0, k = 0; i < nb; i++) { const d = words.slice(k, k + len - deg + (i < nShort ? 0 : 1)); k += d.length; const e = rest(d); if (i < nShort) d.push(0); blocks.push(d.concat(e)); }
  const out = []; for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, k) => { if (i !== len - deg || k >= nShort) out.push(b[i]); });

  // the fixed patterns
  const N = v * 4 + 17, M = Array.from({length: N}, () => Array(N).fill(false)), F = Array.from({length: N}, () => Array(N).fill(false));
  const set = (x, y, d) => { M[y][x] = d; F[y][x] = true; };
  for (let i = 0; i < N; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < N && y >= 0 && y < N) set(x, y, d !== 2 && d !== 4); } };
  finder(3, 3); finder(N - 4, 3); finder(3, N - 4);
  const al = []; if (v > 1) { const n = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((N - 13) / (n * 2 - 2)) * 2; al.push(6); for (let p = N - 7; al.length < n; p -= step) al.splice(1, 0, p); }
  al.forEach((ax, i) => al.forEach((ay, k) => {
    const n = al.length - 1; if ((i === 0 && k === 0) || (i === 0 && k === n) || (i === n && k === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const format = m => {
    const d = 1 << 3 | m; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = (d << 10 | r) ^ 0x5412, g = i => (b >>> i & 1) !== 0;
    for (let i = 0; i <= 5; i++) set(8, i, g(i)); set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, g(i));
    for (let i = 0; i < 8; i++) set(N - 1 - i, 8, g(i)); for (let i = 8; i < 15; i++) set(8, N - 15 + i, g(i)); set(8, N - 8, true);
  };
  format(0);
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); const b = v << 12 | r; for (let i = 0; i < 18; i++) { const c = (b >>> i & 1) !== 0, a = N - 11 + i % 3, q = Math.floor(i / 3); set(a, q, c); set(q, a, c); } }

  // the data, in its zigzag
  let k = 0;
  for (let right = N - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < N; vert++) for (let i = 0; i < 2; i++) {
      const x = right - i, y = ((right + 1) & 2) === 0 ? N - 1 - vert : vert;
      if (!F[y][x] && k < out.length * 8) { M[y][x] = (out[k >>> 3] >>> (7 - (k & 7)) & 1) !== 0; k++; }
    }
  }

  // the mask that leaves the fewest long runs and solid blocks
  const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const flip = m => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!F[y][x] && MASK[m](x, y) === 0) M[y][x] = !M[y][x]; };
  const score = () => {
    let s = 0, dark = 0;
    for (let a = 0; a < N; a++) for (const at of [b => M[a][b], b => M[b][a]]) { let run = 1; for (let b = 1; b <= N; b++) { if (b < N && at(b) === at(b - 1)) run++; else { if (run >= 5) s += run - 2; run = 1; } } }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (M[y][x]) dark++; if (x && y && M[y][x] === M[y - 1][x] && M[y][x] === M[y][x - 1] && M[y][x] === M[y - 1][x - 1]) s += 3; }
    return s + Math.floor(Math.abs(dark * 20 - N * N * 10) / (N * N)) * 10;
  };
  let best = 0, low = Infinity;
  for (let m = 0; m < 8; m++) { flip(m); format(m); const s = score(); if (s < low) { low = s; best = m; } flip(m); }
  flip(best); format(best);
  return M;
}
