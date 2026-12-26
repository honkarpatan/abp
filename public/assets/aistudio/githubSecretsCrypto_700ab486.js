/**
 * Pure-JS libsodium crypto_box_seal (X25519 + Blake2b-192 nonce + XSalsa20-Poly1305)
 * for encrypting GitHub Actions repository secrets in browser/WebView without WASM.
 */

// --- Blake2b (RFC 7693) ---
const BLAKE2B_IV = [
  0x6a09e667, 0xf3bcc908, 0xbb67ae85, 0x84caa73b,
  0x3c6ef372, 0xfe94f82b, 0xa54ff53a, 0x5f1d36f1,
  0x510e527f, 0xade682d1, 0x9b05688c, 0x2b3e6c1f,
  0x1f83d9ab, 0xfb41bd6b, 0x5be0cd19, 0x137e2179,
];

const SIGMA82 = new Uint8Array([
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
  14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3,
  11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4,
  7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8,
  9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13,
  2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9,
  12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11,
  13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10,
  6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5,
  10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0,
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
  14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3,
].map((x) => x * 2));

function add64(v, a, b) {
  const o0 = v[a + 1] + v[b + 1];
  let o1 = v[a] + v[b];
  if (o0 >= 0x100000000) o1++;
  v[a + 1] = o0 >>> 0;
  v[a] = o1 >>> 0;
}

function add64c(v, a, hi, lo) {
  const o0 = v[a + 1] + lo;
  let o1 = v[a] + hi;
  if (o0 >= 0x100000000) o1++;
  v[a + 1] = o0 >>> 0;
  v[a] = o1 >>> 0;
}

function b2bG(v, m, a, b, c, d, ix, iy) {
  add64(v, a, b);
  add64c(v, a, m[ix + 1], m[ix]);
  let x1 = v[d] ^ v[a];
  let x0 = v[d + 1] ^ v[a + 1];
  v[d] = x0 >>> 0;
  v[d + 1] = x1 >>> 0;

  add64(v, c, d);
  x1 = v[b] ^ v[c];
  x0 = v[b + 1] ^ v[c + 1];
  v[b] = ((x1 >>> 24) | (x0 << 8)) >>> 0;
  v[b + 1] = ((x0 >>> 24) | (x1 << 8)) >>> 0;

  add64(v, a, b);
  add64c(v, a, m[iy + 1], m[iy]);
  x1 = v[d] ^ v[a];
  x0 = v[d + 1] ^ v[a + 1];
  v[d] = ((x1 >>> 16) | (x0 << 16)) >>> 0;
  v[d + 1] = ((x0 >>> 16) | (x1 << 16)) >>> 0;

  add64(v, c, d);
  x1 = v[b] ^ v[c];
  x0 = v[b + 1] ^ v[c + 1];
  v[b] = ((x0 >>> 31) | (x1 << 1)) >>> 0;
  v[b + 1] = ((x1 >>> 31) | (x0 << 1)) >>> 0;
}

function blake2b(input, outlen = 24) {
  const h = new Uint32Array(16);
  for (let i = 0; i < 16; i++) h[i] = BLAKE2B_IV[i];
  h[1] ^= 0x01010000 ^ outlen;

  const b = new Uint8Array(128);
  const m = new Uint32Array(32);
  const v = new Uint32Array(32);

  let pos = 0;
  let t0 = 0;
  let t1 = 0;
  const compress = (last) => {
    for (let i = 0; i < 16; i++) {
      v[i] = h[i];
      v[i + 16] = BLAKE2B_IV[i];
    }
    v[24] ^= t0;
    v[25] ^= t1;
    if (last) {
      v[28] = ~v[28];
      v[29] = ~v[29];
    }
    for (let i = 0; i < 32; i++) {
      const k = i * 4;
      m[i] = b[k] | (b[k + 1] << 8) | (b[k + 2] << 16) | (b[k + 3] << 24);
    }
    for (let r = 0; r < 12; r++) {
      const s = r * 16;
      b2bG(v, m, 0, 8, 16, 24, SIGMA82[s], SIGMA82[s + 1]);
      b2bG(v, m, 2, 10, 18, 26, SIGMA82[s + 2], SIGMA82[s + 3]);
      b2bG(v, m, 4, 12, 20, 28, SIGMA82[s + 4], SIGMA82[s + 5]);
      b2bG(v, m, 6, 14, 22, 30, SIGMA82[s + 6], SIGMA82[s + 7]);
      b2bG(v, m, 0, 10, 20, 30, SIGMA82[s + 8], SIGMA82[s + 9]);
      b2bG(v, m, 2, 12, 22, 24, SIGMA82[s + 10], SIGMA82[s + 11]);
      b2bG(v, m, 4, 14, 16, 26, SIGMA82[s + 12], SIGMA82[s + 13]);
      b2bG(v, m, 6, 8, 18, 28, SIGMA82[s + 14], SIGMA82[s + 15]);
    }
    for (let i = 0; i < 16; i++) h[i] ^= v[i] ^ v[i + 16];
  };

  for (let i = 0; i < input.length; i++) {
    if (pos === 128) {
      t1 += 128;
      if (t1 >= 0x100000000) { t0++; t1 -= 0x100000000; }
      compress(false);
      pos = 0;
    }
    b[pos++] = input[i];
  }
  t1 += pos;
  if (t1 >= 0x100000000) { t0++; t1 -= 0x100000000; }
  while (pos < 128) b[pos++] = 0;
  compress(true);

  const out = new Uint8Array(outlen);
  for (let i = 0; i < outlen; i++) {
    const word = h[(i >> 2) ^ 1];
    out[i] = (word >> ((i & 3) * 8)) & 0xff;
  }
  return out;
}

// --- TweetNaCl core (X25519 + HSalsa20 + XSalsa20 + Poly1305) ---
const gf = (init) => {
  const r = new Float64Array(16);
  if (init) for (let i = 0; i < init.length; i++) r[i] = init[i];
  return r;
};
const _121665 = gf([0xdb41, 1]);
const _9 = new Uint8Array(32);
_9[0] = 9;

function car25519(o) {
  for (let i = 0; i < 16; i++) {
    o[i] += 65536;
    const c = Math.floor(o[i] / 65536);
    o[(i + 1) * (i < 15 ? 1 : 0)] += c - 1 + 37 * (c - 1) * (i === 15 ? 1 : 0);
    o[i] -= c * 65536;
  }
}

function sel25519(p, q, b) {
  const c = ~(b - 1);
  for (let i = 0; i < 16; i++) {
    const t = c & (p[i] ^ q[i]);
    p[i] ^= t;
    q[i] ^= t;
  }
}

function pack25519(o, n) {
  const m = gf();
  const t = gf();
  for (let i = 0; i < 16; i++) t[i] = n[i];
  car25519(t);
  car25519(t);
  car25519(t);
  for (let j = 0; j < 2; j++) {
    m[0] = t[0] - 0xffed;
    for (let i = 1; i < 15; i++) {
      m[i] = t[i] - 0xffff - ((m[i - 1] >> 16) & 1);
      m[i - 1] &= 0xffff;
    }
    m[15] = t[15] - 0x7fff - ((m[14] >> 16) & 1);
    const b = (m[15] >> 16) & 1;
    m[14] &= 0xffff;
    sel25519(t, m, 1 - b);
  }
  for (let i = 0; i < 16; i++) {
    o[2 * i] = t[i] & 0xff;
    o[2 * i + 1] = t[i] >> 8;
  }
}

function unpack25519(o, n) {
  for (let i = 0; i < 16; i++) o[i] = n[2 * i] + (n[2 * i + 1] << 8);
  o[15] &= 0x7fff;
}

function A(o, a, b) {
  for (let i = 0; i < 16; i++) o[i] = a[i] + b[i];
}
function Z(o, a, b) {
  for (let i = 0; i < 16; i++) o[i] = a[i] - b[i];
}
function M(o, a, b) {
  const t = new Float64Array(31);
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 16; j++) t[i + j] += a[i] * b[j];
  }
  for (let i = 0; i < 15; i++) t[i] += 38 * t[i + 16];
  for (let i = 0; i < 16; i++) o[i] = t[i];
  car25519(o);
  car25519(o);
}
function S(o, a) {
  M(o, a, a);
}
function inv25519(o, i) {
  const c = gf();
  for (let a = 0; a < 16; a++) c[a] = i[a];
  for (let a = 253; a >= 0; a--) {
    S(c, c);
    if (a !== 2 && a !== 4) M(c, c, i);
  }
  for (let a = 0; a < 16; a++) o[a] = c[a];
}

function scalarMult(q, n, p) {
  const z = new Uint8Array(32);
  const x = new Float64Array(80);
  const a = gf();
  const b = gf();
  const c = gf();
  const d = gf();
  const e = gf();
  const f = gf();
  for (let i = 0; i < 31; i++) z[i] = n[i];
  z[31] = (n[31] & 127) | 64;
  z[0] &= 248;
  unpack25519(x, p);
  for (let i = 0; i < 16; i++) {
    b[i] = x[i];
    d[i] = a[i] = c[i] = 0;
  }
  a[0] = d[0] = 1;
  for (let i = 254; i >= 0; --i) {
    const r = (z[i >>> 3] >>> (i & 7)) & 1;
    sel25519(a, b, r);
    sel25519(c, d, r);
    A(e, a, c);
    Z(a, a, c);
    A(c, b, d);
    Z(b, b, d);
    S(d, e);
    S(f, a);
    M(a, c, a);
    M(c, b, e);
    A(e, a, c);
    Z(a, a, c);
    S(b, a);
    Z(c, d, f);
    M(a, c, _121665);
    A(a, a, d);
    M(c, c, a);
    M(a, d, f);
    M(d, b, x);
    S(b, e);
    sel25519(a, b, r);
    sel25519(c, d, r);
  }
  for (let i = 0; i < 16; i++) {
    x[i + 16] = a[i];
    x[i + 32] = c[i];
    x[i + 48] = b[i];
    x[i + 64] = d[i];
  }
  const x32 = x.subarray(32);
  const x16 = x.subarray(16);
  inv25519(x32, x32);
  M(x16, x16, x32);
  pack25519(q, x16);
}

function ld32(x, i) {
  return (x[i] | (x[i + 1] << 8) | (x[i + 2] << 16) | (x[i + 3] << 24)) >>> 0;
}
function st32(x, j, u) {
  x[j] = u & 0xff;
  x[j + 1] = (u >>> 8) & 0xff;
  x[j + 2] = (u >>> 16) & 0xff;
  x[j + 3] = (u >>> 24) & 0xff;
}
function L32(x, c) {
  return ((x << c) | (x >>> (32 - c))) >>> 0;
}

const SIGMA_SALSA = new TextEncoder().encode('expand 32-byte k');

function coreSalsa(out, inp, k, c, h) {
  const w = new Uint32Array(16);
  const x = new Uint32Array(16);
  const y = new Uint32Array(16);
  const t = new Uint32Array(4);
  for (let i = 0; i < 4; i++) {
    x[5 * i] = ld32(c, 4 * i);
    x[1 + i] = ld32(k, 4 * i);
    x[6 + i] = ld32(inp, 4 * i);
    x[11 + i] = ld32(k, 16 + 4 * i);
  }
  for (let i = 0; i < 16; i++) y[i] = x[i];
  for (let i = 0; i < 20; i++) {
    for (let j = 0; j < 4; j++) {
      for (let m = 0; m < 4; m++) t[m] = x[(5 * j + 4 * m) % 16];
      t[1] ^= L32((t[0] + t[3]) >>> 0, 7);
      t[2] ^= L32((t[1] + t[0]) >>> 0, 9);
      t[3] ^= L32((t[2] + t[1]) >>> 0, 13);
      t[0] ^= L32((t[3] + t[2]) >>> 0, 18);
      for (let m = 0; m < 4; m++) w[4 * j + ((j + m) % 4)] = t[m];
    }
    for (let m = 0; m < 16; m++) x[m] = w[m];
  }
  if (h) {
    for (let i = 0; i < 16; i++) x[i] = (x[i] + y[i]) >>> 0;
    for (let i = 0; i < 4; i++) {
      x[5 * i] = (x[5 * i] - ld32(c, 4 * i)) >>> 0;
      x[6 + i] = (x[6 + i] - ld32(inp, 4 * i)) >>> 0;
    }
    for (let i = 0; i < 4; i++) {
      st32(out, 4 * i, x[5 * i]);
      st32(out, 16 + 4 * i, x[6 + i]);
    }
  } else {
    for (let i = 0; i < 16; i++) st32(out, 4 * i, (x[i] + y[i]) >>> 0);
  }
}

function streamSalsaXor(c, m, b, n, k) {
  const z = new Uint8Array(16);
  const x = new Uint8Array(64);
  for (let i = 0; i < 8; i++) z[i] = n[i];
  let idx = 0;
  let rem = b;
  while (rem >= 64) {
    coreSalsa(x, z, k, SIGMA_SALSA, false);
    for (let i = 0; i < 64; i++) c[idx + i] = (m ? m[idx + i] : 0) ^ x[i];
    let u = 1;
    for (let i = 8; i < 16; i++) {
      u += z[i] & 0xff;
      z[i] = u & 0xff;
      u >>>= 8;
    }
    rem -= 64;
    idx += 64;
  }
  if (rem > 0) {
    coreSalsa(x, z, k, SIGMA_SALSA, false);
    for (let i = 0; i < rem; i++) c[idx + i] = (m ? m[idx + i] : 0) ^ x[i];
  }
}

function streamXSalsaXor(c, m, b, n, k) {
  const s = new Uint8Array(32);
  coreSalsa(s, n, k, SIGMA_SALSA, true);
  streamSalsaXor(c, m, b, n.subarray(16), s);
}

function add1305(h, c) {
  let u = 0;
  for (let j = 0; j < 17; j++) {
    u = (u + ((h[j] + c[j]) | 0)) | 0;
    h[j] = u & 255;
    u >>>= 8;
  }
}

const minusp = new Uint32Array([5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 252]);

function poly1305(out, m, n, k) {
  const r = new Uint32Array(17);
  const h = new Uint32Array(17);
  const c = new Uint32Array(17);
  const g = new Uint32Array(17);
  for (let j = 0; j < 16; j++) r[j] = k[j];
  r[3] &= 15; r[4] &= 252; r[7] &= 15; r[8] &= 252;
  r[11] &= 15; r[12] &= 252; r[15] &= 15;
  let off = 0;
  let rem = n;
  while (rem > 0) {
    for (let j = 0; j < 17; j++) c[j] = 0;
    let j = 0;
    for (; j < 16 && j < rem; ++j) c[j] = m[off + j];
    c[j] = 1;
    off += j;
    rem -= j;
    add1305(h, c);
    for (let i = 0; i < 17; i++) {
      let x = 0;
      for (let jj = 0; jj < 17; jj++) {
        x += h[jj] * (jj <= i ? r[i - jj] : 320 * r[i + 17 - jj]);
      }
      g[i] = x;
    }
    let u = 0;
    for (let i = 0; i < 16; i++) {
      u += g[i];
      h[i] = u & 255;
      u >>>= 8;
    }
    u += g[16];
    h[16] = u & 3;
    u = 5 * (u >>> 2);
    for (let i = 0; i < 16; i++) {
      u += h[i];
      h[i] = u & 255;
      u >>>= 8;
    }
    h[16] += u;
  }
  for (let j = 0; j < 17; j++) g[j] = h[j];
  add1305(h, minusp);
  const s = -(h[16] >>> 7);
  for (let j = 0; j < 17; j++) h[j] ^= s & (g[j] ^ h[j]);
  for (let j = 0; j < 16; j++) c[j] = k[j + 16];
  c[16] = 0;
  add1305(h, c);
  for (let j = 0; j < 16; j++) out[j] = h[j];
}

function secretbox(mBytes, nonce, k) {
  const padded = new Uint8Array(32 + mBytes.length);
  padded.set(mBytes, 32);
  const c = new Uint8Array(padded.length);
  streamXSalsaXor(c, padded, padded.length, nonce, k);
  const mac = new Uint8Array(16);
  poly1305(mac, c.subarray(32), c.length - 32, c.subarray(0, 32));
  const out = new Uint8Array(16 + mBytes.length);
  out.set(mac, 0);
  out.set(c.subarray(32), 16);
  return out;
}

/**
 * Encrypts messageBytes using recipient's 32-byte Curve25519 public key (libsodium crypto_box_seal).
 * Returns Uint8Array: epk(32) || mac(16) || ciphertext.
 */
export function sealBox(messageBytes, recipientPublicKeyBytes) {
  if (!(recipientPublicKeyBytes instanceof Uint8Array) || recipientPublicKeyBytes.length !== 32) {
    throw new Error('Invalid GitHub public key (expected 32 bytes)');
  }
  const esk = new Uint8Array(32);
  crypto.getRandomValues(esk);
  const epk = new Uint8Array(32);
  scalarMult(epk, esk, _9);

  const nonceInput = new Uint8Array(64);
  nonceInput.set(epk, 0);
  nonceInput.set(recipientPublicKeyBytes, 32);
  const nonce = blake2b(nonceInput, 24);

  const shared = new Uint8Array(32);
  scalarMult(shared, esk, recipientPublicKeyBytes);
  const k = new Uint8Array(32);
  coreSalsa(k, new Uint8Array(16), shared, SIGMA_SALSA, true);

  const boxed = secretbox(messageBytes, nonce, k);
  const sealed = new Uint8Array(32 + boxed.length);
  sealed.set(epk, 0);
  sealed.set(boxed, 32);
  return sealed;
}

export function base64ToBytes(b64) {
  const bin = atob(String(b64 || '').replace(/\s/g, ''));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i) & 0xff;
  return u8;
}

export function bytesToBase64(u8) {
  const bytes = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8);
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  }
  return btoa(bin);
}

export function sealSecretValue(valueStr, repoPublicKeyBase64) {
  const pk = base64ToBytes(repoPublicKeyBase64);
  const msg = new TextEncoder().encode(String(valueStr ?? ''));
  const sealed = sealBox(msg, pk);
  return bytesToBase64(sealed);
}
