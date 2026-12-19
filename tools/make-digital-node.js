#!/usr/bin/env node
// Generates the "Digital Node" witch house sample pack.
// Every sound is synthesized here from scratch (no recordings), and the random
// generator is seeded, so running this always produces the same files.
// Usage: node tools/make-digital-node.js [outputDir] [--if-missing]
'use strict';
const fs = require('fs'), path = require('path');

const SR = 44100, TAU = Math.PI * 2;
const ARGS = process.argv.slice(2), IF_MISSING = ARGS.includes('--if-missing');
const OUT = path.resolve(ARGS.find(a => !a.startsWith('--')) || path.join(__dirname, '..', 'samples', 'Digital Node'));
if (IF_MISSING && fs.existsSync(path.join(OUT, 'README.txt'))) { console.log('Digital Node already generated.'); process.exit(0); }
const N = s => Math.max(1, Math.round(s * SR));
const mtof = m => 440 * 2 ** ((m - 69) / 12);

// Pack tempo & key: everything locks together at 70 BPM in A minor.
const BPM = 70, BEAT = 60 / BPM, SIX = BEAT / 4, BAR = BEAT * 4;

/* ---------------- seeded randomness ---------------- */
let seed = 0x0d1e7a1;
function rand() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const rnd = (a = -1, b = 1) => a + (b - a) * rand();

/* ---------------- buffers ---------------- */
const mono = sec => new Float32Array(N(sec));
const stereo = sec => ({ L: new Float32Array(N(sec)), R: new Float32Array(N(sec)) });
const isSt = b => !!b.L;
const toSt = b => isSt(b) ? b : { L: b.slice(), R: b.slice() };
const len = b => isSt(b) ? b.L.length : b.length;
const chans = b => isSt(b) ? [b.L, b.R] : [b];
function pad(b, sec) { const n = len(b) + N(sec); const f = a => { const o = new Float32Array(n); o.set(a); return o; }; return isSt(b) ? { L: f(b.L), R: f(b.R) } : f(b); }
// Mix src into dst at time `at`; with wrap=true the index wraps (for seamless loops).
function mix(dst, src, at = 0, gain = 1, pan = 0, wrap = false) {
  const D = toSt(dst), n = D.L.length, o = Math.round(at * SR);
  const gl = gain * Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2, gr = gain * Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2;
  const sL = isSt(src) ? src.L : src, sR = isSt(src) ? src.R : src;
  for (let i = 0; i < sL.length; i++) {
    let j = o + i; if (wrap) j = ((j % n) + n) % n; else if (j < 0 || j >= n) continue;
    D.L[j] += sL[i] * gl; D.R[j] += sR[i] * gr;
  }
  return D;
}
function gain(b, g) { chans(b).forEach(a => { for (let i = 0; i < a.length; i++) a[i] *= g; }); return b; }
function peak(b) { let p = 0; chans(b).forEach(a => { for (const x of a) p = Math.max(p, Math.abs(x)); }); return p; }
function normalize(b, to = 0.89) { const p = peak(b); return p ? gain(b, to / p) : b; }
function fadeIn(b, sec) { const n = N(sec); chans(b).forEach(a => { for (let i = 0; i < n && i < a.length; i++) a[i] *= i / n; }); return b; }
function fadeOut(b, sec) { const n = N(sec); chans(b).forEach(a => { const s = a.length - n; for (let i = Math.max(0, s); i < a.length; i++) a[i] *= (a.length - i) / n; }); return b; }
function trimTail(b, db = -66) {
  const th = 10 ** (db / 20) * peak(b); let end = 0;
  chans(b).forEach(a => { for (let i = a.length - 1; i > end; i--) if (Math.abs(a[i]) > th) { end = i; break; } });
  end = Math.min(len(b), end + N(0.02));
  const cut = a => a.slice(0, end); const o = isSt(b) ? { L: cut(b.L), R: cut(b.R) } : cut(b);
  return fadeOut(o, 0.015);
}
function reverse(b) { chans(b).forEach(a => a.reverse()); return b; }

/* ---------------- DSP blocks ---------------- */
class Biquad {
  constructor(type, f, q = 0.707, g = 0) { this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(type, f, q, g); }
  set(type, f, q = 0.707, g = 0) {
    const w = TAU * Math.min(Math.max(f, 10), SR * 0.45) / SR, c = Math.cos(w), s = Math.sin(w), a = s / (2 * q), A = 10 ** (g / 40);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
    else if (type === 'bp') { b0 = a; b1 = 0; b2 = -a; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
    else { b0 = 1 + a * A; b1 = -2 * c; b2 = 1 - a * A; a0 = 1 + a / A; a1 = -2 * c; a2 = 1 - a / A; } // peak
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  p(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
// Static or swept filter over a whole buffer. f may be a number or a function of time (s).
function filt(b, type, f, q = 0.707, g = 0) {
  chans(b).forEach(a => {
    const fl = new Biquad(type, typeof f === 'function' ? f(0) : f, q, g);
    for (let i = 0; i < a.length; i++) { if (typeof f === 'function' && i % 32 === 0) fl.set(type, f(i / SR), q, g); a[i] = fl.p(a[i]); }
  });
  return b;
}
function drive(b, amt) { const k = Math.tanh(amt); chans(b).forEach(a => { for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * amt) / k; }); return b; }
function crush(b, bits, hold = 1) {
  const q = 2 ** (bits - 1);
  chans(b).forEach(a => { let h = 0; for (let i = 0; i < a.length; i++) { if (i % hold === 0) h = Math.round(a[i] * q) / q; a[i] = h; } });
  return b;
}
// Freeverb-style stereo reverb (in place). Pad the buffer first for a tail.
function reverb(b, { room = 0.85, damp = 0.45, wet = 0.35, dry = 1, width = 1, pre = 0 } = {}) {
  const S = toSt(b), fb = room * 0.28 + 0.7, d = damp * 0.4, sc = SR / 44100, sp = 23;
  const mk = t => ({ b: new Float32Array(Math.round(t * sc)), i: 0, s: 0 });
  const CT = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], AT = [556, 441, 341, 225];
  const cl = CT.map(mk), cr = CT.map(t => mk(t + sp)), al = AT.map(mk), ar = AT.map(t => mk(t + sp));
  const comb = (c, x) => { const y = c.b[c.i]; c.s = y * (1 - d) + c.s * d; c.b[c.i] = x + c.s * fb; if (++c.i >= c.b.length) c.i = 0; return y; };
  const ap = (a, x) => { const bb = a.b[a.i]; a.b[a.i] = x + bb * 0.5; if (++a.i >= a.b.length) a.i = 0; return bb - x; };
  const w1 = wet * (width / 2 + 0.5) * 3, w2 = wet * ((1 - width) / 2) * 3, P = N(pre), pd = new Float32Array(P + 1); let pi = 0;
  for (let i = 0; i < S.L.length; i++) {
    let inp = (S.L[i] + S.R[i]) * 0.015;
    if (P) { const o = pd[pi]; pd[pi] = inp; pi = (pi + 1) % pd.length; inp = o; }
    let yl = 0, yr = 0;
    for (const c of cl) yl += comb(c, inp); for (const c of cr) yr += comb(c, inp);
    for (const a of al) yl = ap(a, yl); for (const a of ar) yr = ap(a, yr);
    S.L[i] = S.L[i] * dry + yl * w1 + yr * w2; S.R[i] = S.R[i] * dry + yr * w1 + yl * w2;
  }
  return S;
}
// Ping-pong delay (in place, stereo).
function pingpong(b, { time = BEAT * 0.75, fb = 0.45, wet = 0.35, tone = 3500 } = {}) {
  const S = toSt(b), n = N(time), dl = new Float32Array(n), dr = new Float32Array(n), lp1 = new Biquad('lp', tone), lp2 = new Biquad('lp', tone); let i0 = 0;
  for (let i = 0; i < S.L.length; i++) {
    const ol = dl[i0], or = dr[i0];
    dl[i0] = lp1.p((S.L[i] + S.R[i]) * 0.5 + or * fb); dr[i0] = lp2.p(ol * fb); i0 = (i0 + 1) % n;
    S.L[i] += ol * wet; S.R[i] += or * wet;
  }
  return S;
}
// Tape wobble: slow pitch drift + flutter via a modulated delay.
function wobble(b, { depth = 0.0035, rate = 0.45, flutter = 0.0004 } = {}) {
  const src = toSt(b), out = { L: new Float32Array(src.L.length), R: new Float32Array(src.R.length) };
  for (const [s, o, ph] of [[src.L, out.L, 0], [src.R, out.R, 0.6]]) {
    for (let i = 0; i < s.length; i++) {
      const t = i / SR, dly = (0.012 + depth * (1 + Math.sin(TAU * rate * t + ph)) / 2 + flutter * Math.sin(TAU * 7.3 * t)) * SR;
      const p = i - dly, k = Math.floor(p), f = p - k;
      o[i] = k >= 0 && k + 1 < s.length ? s[k] * (1 - f) + s[k + 1] * f : 0;
    }
  }
  return out;
}
// Run effects over two back-to-back copies so tails wrap; returns the second copy (seamless loop).
// Events were placed into a 2-loop buffer with wrap; run fx over it and keep the second loop.
function second(d, loopSec) { const n = N(loopSec); return { L: d.L.slice(n, 2 * n), R: d.R.slice(n, 2 * n) }; }
function loopFx(b, fx) {
  const n = len(b), dbl = a => { const o = new Float32Array(n * 2); o.set(a); o.set(a, n); return o; };
  const S = toSt(b), D = fx({ L: dbl(S.L), R: dbl(S.R) });
  return { L: D.L.slice(n), R: D.R.slice(n) };
}
// Crossfade the end into the start so a drone/texture loops without a click.
function xfadeLoop(b, loopSec, xf = 0.6) {
  const n = N(loopSec), x = N(xf), S = toSt(b), o = { L: S.L.slice(0, n), R: S.R.slice(0, n) };
  for (let i = 0; i < x; i++) { const g = i / x; o.L[i] = S.L[n + i] * (1 - g) + S.L[i] * g; o.R[i] = S.R[n + i] * (1 - g) + S.R[i] * g; }
  return o;
}

/* ---------------- oscillators ---------------- */
const blep = (t, dt) => t < dt ? (t /= dt, t + t - t * t - 1) : t > 1 - dt ? (t = (t - 1) / dt, t * t + t + t + 1) : 0;
function noiseBuf(sec, amp = 1) { const o = mono(sec); for (let i = 0; i < o.length; i++) o[i] = rnd() * amp; return o; }
// Detuned saw stack, returns stereo. f may be a function of time.
function supersaw(f, sec, { voices = 7, cents = 22, env = () => 1 } = {}) {
  const o = stereo(sec), vs = [...Array(voices)].map((_, v) => ({ det: voices > 1 ? 2 ** (((v / (voices - 1)) * 2 - 1) * cents / 1200) : 1, ph: rand(), pan: voices > 1 ? (v / (voices - 1)) * 2 - 1 : 0 }));
  for (let i = 0; i < o.L.length; i++) {
    const t = i / SR, base = typeof f === 'function' ? f(t) : f, e = env(t) / Math.sqrt(voices);
    for (const v of vs) {
      const dt = base * v.det / SR; v.ph += dt; if (v.ph >= 1) v.ph -= 1;
      const s = (2 * v.ph - 1 - blep(v.ph, dt)) * e;
      o.L[i] += s * (1 - v.pan) * 0.5; o.R[i] += s * (1 + v.pan) * 0.5;
    }
  }
  return o;
}
const adsr = (a, d, s, r, hold) => t => t < a ? t / a : t < a + d ? 1 - (1 - s) * (t - a) / d : t < hold ? s : Math.max(0, s * (1 - (t - hold) / r));

/* ---------------- instruments ---------------- */
function kick808({ f = 55, dur = 1.8, punch = 3.2, drv = 2.2, click = 0.25, glideTo = 0, glideAt = 0.6, decay = 0.4 } = {}) {
  const o = mono(dur); let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR; let fr = f * (1 + (punch - 1) * Math.exp(-t / 0.03));
    if (glideTo && t > glideAt) fr *= (glideTo / f) ** Math.min(1, (t - glideAt) / 0.12);
    ph += TAU * fr / SR;
    let a = Math.exp(-t / (dur * decay)); if (t < 0.002) a *= t / 0.002;
    o[i] = Math.sin(ph) * a + click * rnd() * Math.exp(-t / 0.0015);
  }
  drive(o, drv);
  // smooth release over the last 35% so long 808s die away instead of stopping
  const r0 = Math.floor(o.length * 0.65);
  for (let i = r0; i < o.length; i++) { const x = (i - r0) / (o.length - r0); o[i] *= 0.5 * (1 + Math.cos(Math.PI * x)); }
  return o;
}
function snare({ tone = 185, nd = 0.17, td = 0.06, hp = 1400, bright = 9000 } = {}) {
  const sec = nd * 5 + 0.05, n = filt(filt(noiseBuf(sec, 0.8), 'hp', hp), 'lp', bright), o = mono(sec); let ph = 0;
  for (let i = 0; i < o.length; i++) { const t = i / SR; ph += TAU * tone * (1 + 0.6 * Math.exp(-t / 0.01)) / SR; o[i] = Math.sin(ph) * 0.7 * Math.exp(-t / td) + n[i] * Math.exp(-t / nd); }
  return o;
}
function clap({ spread = 0.011, decay = 0.2 } = {}) {
  const sec = decay * 5 + 0.05, n = filt(noiseBuf(sec), 'bp', 1150, 0.9), o = mono(sec);
  for (let i = 0; i < o.length; i++) {
    const t = i / SR; let e = 0;
    for (let k = 0; k < 3; k++) { const s = t - k * spread; if (s >= 0 && s < spread) e = Math.max(e, Math.exp(-s / 0.004)); }
    const s3 = t - 3 * spread; if (s3 >= 0) e = Math.max(e, Math.exp(-s3 / decay));
    o[i] = n[i] * e;
  }
  return filt(o, 'hp', 600);
}
function hat({ decay = 0.045, tone = 1.0, sec } = {}) {
  sec = sec || decay * 6 + 0.02; const o = mono(sec), fr = [205.3, 304.4, 369.6, 522.7, 540, 800].map(f => f * 1.72 * tone), ph = fr.map(() => rand());
  for (let i = 0; i < o.length; i++) {
    let s = 0; for (let k = 0; k < 6; k++) { ph[k] += fr[k] / SR; s += (ph[k] % 1) < 0.5 ? 1 : -1; }
    o[i] = (s / 6 * 0.6 + rnd() * 0.5) * Math.exp(-i / SR / decay);
  }
  return filt(filt(o, 'bp', 9500, 0.6), 'hp', 6500);
}
function bell(f, sec, { ratio = 3.5, index = 6, decay = 1.6 } = {}) {
  const o = mono(sec); let pc = 0, pm = 0, p2 = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR, I = index * Math.exp(-t / 0.35) + 0.6; pm += TAU * f * ratio / SR; pc += TAU * f / SR; p2 += TAU * f * 2.756 / SR;
    o[i] = (Math.sin(pc + I * Math.sin(pm)) * Math.exp(-t / decay) + 0.25 * Math.sin(p2) * Math.exp(-t / (decay * 0.3))) * Math.min(1, t / 0.002);
  }
  return o;
}
const FORMANTS = { ooh: [[300, 1], [870, 0.35], [2240, 0.12]], aah: [[730, 1], [1090, 0.5], [2440, 0.2]], ohh: [[450, 1], [800, 0.45], [2830, 0.1]] };
function choir(notes, sec, { vowel = 'ooh', voices = 4, atk = 0.6, rel = 1.2, breath = 0.05 } = {}) {
  const src = stereo(sec), hold = sec - rel;
  for (const m of notes) for (let v = 0; v < voices; v++) {
    const f = mtof(m) * 2 ** (rnd(-9, 9) / 1200), vr = rnd(4.6, 5.6), pan = (v / (voices - 1)) * 1.6 - 0.8; let ph = rand();
    for (let i = 0; i < src.L.length; i++) {
      const t = i / SR, ff = f * (1 + 0.005 * Math.sin(TAU * vr * t + v)), dt = ff / SR; ph += dt; if (ph >= 1) ph -= 1;
      const e = Math.min(1, t / atk) * (t > hold ? Math.max(0, 1 - (t - hold) / rel) : 1);
      const s = ((2 * ph - 1 - blep(ph, dt)) + rnd() * breath) * e / Math.sqrt(voices * notes.length);
      src.L[i] += s * (1 - pan) * 0.5; src.R[i] += s * (1 + pan) * 0.5;
    }
  }
  const out = stereo(sec);
  for (const [F, g] of FORMANTS[vowel]) { const c = { L: src.L.slice(), R: src.R.slice() }; filt(c, 'bp', F, F / 90); mix(out, c, 0, g * 4); }
  return filt(out, 'lp', 3800);
}
function pluck(f, sec, { damp = 0.996, bright = 0.5 } = {}) {
  const o = mono(sec), per = Math.round(SR / f), ring = new Float32Array(per).map(() => rnd()); let j = 0;
  for (let i = 0; i < o.length; i++) { const y = ring[j], nx = ring[(j + 1) % per]; ring[j] = damp * ((1 - bright) * y + bright * nx); o[i] = y; j = (j + 1) % per; }
  return filt(filt(o, 'lp', f * 6), 'hp', 35);
}
// Mono 808 bassline: each note rings until the next one.
function bassline(notes, loopSec) {
  const b = stereo(loopSec * 2);
  for (let c = 0; c < 2; c++) notes.forEach((n, k) => {
    const next = k + 1 < notes.length ? notes[k + 1].t : notes[0].t + loopSec / SIX, d = (next - n.t) * SIX;
    const k8 = kick808({ f: mtof(n.m), dur: d + 0.01, punch: 2.6, drv: 3, click: 0.15, decay: 0.9, glideTo: n.g ? mtof(n.g) : 0, glideAt: d * 0.55 });
    fadeOut(k8, 0.012); mix(b, k8, c * loopSec + n.t * SIX, n.v || 1, 0, true);
  });
  return { L: b.L.slice(N(loopSec)), R: b.R.slice(N(loopSec)) };
}

/* ---------------- WAV writer ---------------- */
function writeWav(file, b, monoOut) {
  const ch = monoOut ? 1 : 2, S = toSt(b), n = S.L.length, buf = Buffer.alloc(44 + n * ch * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * ch * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(ch, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * ch * 2, 28); buf.writeUInt16LE(ch * 2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * ch * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    const vals = monoOut ? [(S.L[i] + S.R[i]) / 2] : [S.L[i], S.R[i]];
    for (const v of vals) { const d = (rand() - rand()) / 32768; buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((v + d) * 32767))), o); o += 2; }
  }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, buf);
}
const made = [];
function save(folder, name, b, { mono: m = false, norm = 0.89, trim = false, note = '' } = {}) {
  if (trim) b = trimTail(b);
  normalize(b, norm);
  const file = path.join(OUT, folder, name + '.wav');
  for (const a of chans(b)) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) throw new Error('NaN in ' + name);
  writeWav(file, b, m || !isSt(b));
  made.push({ folder, name, sec: len(b) / SR, note });
}

/* ================= THE PACK ================= */
console.log('Digital Node → ' + OUT);
fs.rmSync(OUT, { recursive: true, force: true });

/* --- Drums --- */
save('Drums', 'DN_Kick_Grave', kick808({ f: 49, dur: 0.9, punch: 4, drv: 2.6, click: 0.35, decay: 0.25 }), { trim: true });
save('Drums', 'DN_Kick_Crushed', crush(drive(kick808({ f: 58, dur: 0.6, punch: 5, drv: 5, click: 0.5, decay: 0.2 }), 2), 8, 3), { trim: true });
save('Drums', 'DN_Snare_Cathedral', reverb(pad(toSt(snare({ tone: 170, nd: 0.2 })), 4), { room: 0.96, damp: 0.25, wet: 0.55, dry: 0.9, pre: 0.02 }), { trim: true });
save('Drums', 'DN_Snare_Rust', crush(drive(snare({ tone: 210, nd: 0.12, td: 0.04, hp: 2000 }), 2.5), 6, 4), { trim: true });
save('Drums', 'DN_Clap_Veil', reverb(pad(toSt(clap({ decay: 0.16 })), 3), { room: 0.9, wet: 0.45, damp: 0.5, pre: 0.015 }), { trim: true });
save('Drums', 'DN_Hat_Closed_Static', hat({ decay: 0.035 }), { trim: true });
save('Drums', 'DN_Hat_Closed_Tick', crush(hat({ decay: 0.02, tone: 1.3 }), 7, 2), { trim: true });
save('Drums', 'DN_Hat_Open_Mist', reverb(pad(toSt(hat({ decay: 0.32, tone: 0.92 })), 1.5), { room: 0.8, wet: 0.25 }), { trim: true });
save('Drums', 'DN_Perc_Bone', (() => { const o = mono(0.3); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = (Math.sin(TAU * 820 * t) * 0.8 + Math.sin(TAU * 1370 * t) * 0.4) * Math.exp(-t / 0.035) + rnd() * 0.3 * Math.exp(-t / 0.003); } return filt(o, 'bp', 1100, 1.2); })(), { trim: true });
save('Drums', 'DN_Perc_Chain', (() => { const o = mono(0.7); for (let k = 0; k < 7; k++) { const at = k * 0.045 + rnd(0, 0.012), g = 0.9 ** k; const h = hat({ decay: 0.03, tone: rnd(0.6, 1.1) }); for (let i = 0; i < h.length && N(at) + i < o.length; i++) o[N(at) + i] += h[i] * g; } return filt(o, 'peak', 3400, 4, 9); })(), { trim: true });
save('Drums', 'DN_Rim_Glass', (() => { const o = mono(0.25); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = (Math.sin(TAU * 1730 * t) + 0.6 * Math.sin(TAU * 2610 * t)) * Math.exp(-t / 0.018) + rnd() * 0.4 * Math.exp(-t / 0.002); } return reverb(pad(toSt(filt(o, 'hp', 900)), 1.2), { room: 0.75, wet: 0.3 }); })(), { trim: true });

/* --- 808s (tuned to A minor) --- */
save('808s', 'DN_808_Ritual_A', kick808({ f: mtof(33), dur: 3, punch: 2.8, drv: 2.4, click: 0.2, decay: 0.55 }), { trim: true, note: 'A1' });
save('808s', 'DN_808_Hollow_E', drive(kick808({ f: mtof(40), dur: 2.6, punch: 2.4, drv: 4, click: 0.1, decay: 0.5 }), 1.5), { trim: true, note: 'E2' });
save('808s', 'DN_808_Glide_A_to_E', kick808({ f: mtof(33), dur: 2.8, punch: 2.6, drv: 3, decay: 0.6, glideTo: mtof(28), glideAt: 0.9 }), { trim: true, note: 'A1 → E1' });
save('808s', 'DN_808_Distorted_C', crush(drive(kick808({ f: mtof(36), dur: 2.2, punch: 3, drv: 6, decay: 0.45 }), 2), 10, 2), { trim: true, note: 'C2' });

/* --- One shots --- */
save('One Shots', 'DN_Bell_Coven_A', reverb(pad(toSt(bell(mtof(69), 4, { decay: 1.5 })), 3), { room: 0.92, wet: 0.4, damp: 0.3, pre: 0.03 }), { trim: true, note: 'A4' });
save('One Shots', 'DN_Bell_Hex_E', reverb(pad(wobble(toSt(bell(mtof(64), 4, { ratio: 2.41, index: 4, decay: 2 }))), 3), { room: 0.92, wet: 0.45, damp: 0.35 }), { trim: true, note: 'E4' });
save('One Shots', 'DN_Stab_Sigil_Dm', reverb(pad(wobble(filt((() => { const o = stereo(1.2); [50, 53, 57, 62].forEach(m => mix(o, supersaw(mtof(m), 1.2, { env: adsr(0.005, 0.3, 0.35, 0.5, 0.4) }))); return o; })(), 'lp', t => 300 + 2600 * Math.exp(-t / 0.25), 1.2)), 3.5), { room: 0.93, wet: 0.45, damp: 0.4 }), { trim: true, note: 'D minor' });
save('One Shots', 'DN_Stab_Void_Am', crush(reverb(pad(filt((() => { const o = stereo(0.9); [45, 57, 60, 64].forEach(m => mix(o, supersaw(mtof(m), 0.9, { voices: 5, env: adsr(0.003, 0.15, 0.2, 0.4, 0.2) }))); return o; })(), 'lp', 1600, 2), 3), { room: 0.9, wet: 0.5 }), 9, 2), { trim: true, note: 'A minor' });
save('One Shots', 'DN_Choir_Ghost_Ooh_A', reverb(pad(wobble(choir([57, 45], 4, { vowel: 'ooh' })), 3), { room: 0.95, wet: 0.5, damp: 0.3, pre: 0.04 }), { trim: true, note: 'A3' });
save('One Shots', 'DN_Choir_Ghost_Aah_E', reverb(pad(wobble(choir([52, 59], 4, { vowel: 'aah' })), 3), { room: 0.95, wet: 0.5, damp: 0.3, pre: 0.04 }), { trim: true, note: 'E3' });
save('One Shots', 'DN_Pluck_Cold_C', reverb(pad(toSt(pluck(mtof(60), 2.5)), 2.5), { room: 0.88, wet: 0.35 }), { trim: true, note: 'C4' });
save('One Shots', 'DN_Pluck_Frost_A', pingpong(reverb(pad(toSt(pluck(mtof(69), 2, { damp: 0.994 })), 3), { room: 0.85, wet: 0.3 }), { wet: 0.4 }), { trim: true, note: 'A4' });

/* --- FX --- */
save('FX', 'DN_Sub_Drop', drive((() => { const o = mono(2.2); let ph = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; ph += TAU * (30 + 90 * Math.exp(-t / 0.5)) / SR; o[i] = Math.sin(ph) * Math.min(1, t / 0.01) * Math.exp(-t / 1.1); } return o; })(), 2), { trim: true });
save('FX', 'DN_Impact_Tomb', reverb(pad(mix(toSt(kick808({ f: 40, dur: 1.5, punch: 6, drv: 3, decay: 0.35 })), filt(noiseBuf(1.2).map((x, i) => x * Math.exp(-i / SR / 0.25)), 'lp', 1800), 0, 0.6), 5), { room: 0.97, wet: 0.6, damp: 0.5, pre: 0.02 }), { trim: true });
save('FX', 'DN_Riser_Static', (() => { const sec = 4, n = noiseBuf(sec), o = stereo(sec); filt(n, 'bp', t => 200 * 40 ** (t / sec), 3); const s = supersaw(t => mtof(45) * 2 ** (t / sec * 2), sec, { voices: 5, env: t => (t / sec) ** 2 * 0.6 }); for (let i = 0; i < n.length; i++) { const e = (i / n.length) ** 2.2; o.L[i] = n[i] * e * 2 + s.L[i]; o.R[i] = n[i] * e * 2 + s.R[i]; } return wobble(o, { depth: 0.002, rate: 3 }); })());
save('FX', 'DN_Reverse_Crash', reverse(trimTail(reverb(pad(toSt(hat({ decay: 1.1, tone: 0.7, sec: 3 })), 2), { room: 0.9, wet: 0.4 }))), {});
save('FX', 'DN_Tape_Stop', (() => { const sec = 1.6, o = stereo(sec); const ch = [45, 57, 60, 64]; const ph = ch.map(() => [0, 0, 0]); let rate = 1; for (let i = 0; i < o.L.length; i++) { const t = i / SR; rate = Math.max(0, 1 - (t / 1.3) ** 1.6); ch.forEach((m, k) => ph[k].forEach((p, v) => { const f = mtof(m) * (1 + (v - 1) * 0.008) * rate; ph[k][v] = (p + f / SR) % 1; const s = (2 * ph[k][v] - 1) * 0.18 * rate; o.L[i] += s * (v === 0 ? 1.3 : 0.7); o.R[i] += s * (v === 2 ? 1.3 : 0.7); })); } return filt(o, 'lp', t => 200 + 3000 * Math.max(0, 1 - t / 1.3)); })(), { trim: true });
save('FX', 'DN_Breath_Phantom', reverb(pad((() => { const sec = 2.2, n = noiseBuf(sec), o = stereo(sec); const env = t => Math.sin(Math.PI * Math.min(1, t / sec)) ** 2; const f = { L: n.slice(), R: n.slice() }; const out = stereo(sec); for (const [F, g] of FORMANTS.ohh) { const c = { L: f.L.slice(), R: f.R.slice() }; filt(c, 'bp', F * 1.4, 6); mix(out, c, 0, g); } for (let i = 0; i < out.L.length; i++) { const e = env(i / SR); o.L[i] = out.L[i] * e; o.R[i] = out.R[i] * e * 0.8; } return o; })(), 3), { room: 0.94, wet: 0.55, pre: 0.05 }), { trim: true });
for (let g = 1; g <= 3; g++) save('FX', 'DN_Glitch_Node_0' + g, (() => {
  const sec = 1.2, o = stereo(sec); let t = 0;
  while (t < sec - 0.05) {
    const d = [0.015, 0.03, 0.06, 0.09][Math.floor(rand() * 4)], kind = rand(), seg = mono(d), f = [110, 220, 440, 880, 1760, 3520][Math.floor(rand() * 6)] * (rand() < 0.5 ? 1 : 1.5);
    for (let i = 0; i < seg.length; i++) { const tt = i / SR; seg[i] = kind < 0.4 ? Math.sign(Math.sin(TAU * f * tt)) * 0.5 : kind < 0.7 ? rnd() * 0.6 : Math.sin(TAU * f * tt * (1 + tt * 20)) * 0.7; }
    const reps = rand() < 0.35 ? 2 + Math.floor(rand() * 4) : 1, pan = rnd(-0.8, 0.8);
    for (let r = 0; r < reps && t < sec - d; r++, t += d) mix(o, crush(seg.slice(), 4 + Math.floor(rand() * 6), 1 + Math.floor(rand() * 6)), t, 0.8 ** r, pan);
    t += rand() < 0.3 ? rnd(0.02, 0.12) : 0;
  }
  return o;
})(), { trim: true });

/* --- Loops (all 70 BPM, A minor) --- */
function drumLoop(bars, stepSec, pattern, { kick, sn, hh, oh, perc, revWet = 0.5 }) {
  const loop = bars * 16 * stepSec, dry = stereo(loop * 2), send = stereo(loop * 2);
  for (let c = 0; c < 2; c++) {
    const at = s => c * loop + s * stepSec;
    pattern.k.forEach(s => mix(dry, kick, at(s), 1, 0, true));
    pattern.s.forEach(s => { mix(dry, sn, at(s), 0.8, 0, true); mix(send, sn, at(s), 0.9, 0, true); });
    pattern.h.forEach(([s, v]) => mix(dry, hh, at(s), v ?? 0.45, 0.15, true));
    (pattern.o || []).forEach(s => mix(dry, oh, at(s), 0.35, -0.2, true));
    (pattern.p || []).forEach(s => mix(dry, perc, at(s), 0.5, -0.3, true));
  }
  const wet = reverb(send, { room: 0.96, damp: 0.3, wet: revWet, dry: 0, pre: 0.02 });
  const o = mix(dry, wet, 0, 1);
  return drive({ L: o.L.slice(N(loop)), R: o.R.slice(N(loop)) }, 1.3);
}
const roll = (s, n, len = 1, v = 0.35) => [...Array(n)].map((_, i) => [s + i * len / n, v + i * 0.04]);
const hats8 = (bars, skip = []) => [...Array(bars * 8)].map((_, i) => i * 2).filter(s => !skip.includes(s)).map(s => [s, s % 4 ? 0.32 : 0.45]);

save('Loops', 'DN_Drums_Funeral_70bpm', drumLoop(2, SIX, {
  k: [0, 7, 10, 16, 19, 26, 29], s: [8, 24],
  h: [...hats8(2, [14, 30]), ...roll(14, 4, 2), ...roll(30, 6, 2, 0.3)], o: [22], p: [27]
}, { kick: kick808({ f: mtof(33), dur: 1.2, punch: 3.5, drv: 3, decay: 0.45 }), sn: snare({ tone: 175, nd: 0.18 }), hh: hat({ decay: 0.03 }), oh: hat({ decay: 0.28 }), perc: (() => { const o = mono(0.3); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = Math.sin(TAU * 820 * t) * Math.exp(-t / 0.035); } return o; })() }), { note: '70 BPM · 2 bars' });

save('Loops', 'DN_Drums_Node_140bpm', drumLoop(2, SIX / 2, {
  k: [0, 3, 6, 16, 22, 25], s: [8, 24],
  h: [...[...Array(16)].map((_, i) => [i * 2, i % 2 ? 0.3 : 0.42]).filter(([s]) => ![12, 28].includes(s)), ...roll(12, 3, 2), ...roll(28, 8, 2, 0.28)], o: [14]
}, { kick: crush(kick808({ f: 52, dur: 0.7, punch: 5, drv: 5, decay: 0.22 }), 9, 2), sn: crush(clap({ decay: 0.14 }), 8, 2), hh: hat({ decay: 0.022, tone: 1.2 }), oh: hat({ decay: 0.2 }), perc: mono(0.01), revWet: 0.35 }), { note: '140 BPM · 2 bars (70 half-time)' });

save('Loops', 'DN_808_Bass_Am_70bpm', drive(bassline([
  { t: 0, m: 33 }, { t: 7, m: 33, v: 0.8 }, { t: 10, m: 33 }, { t: 14, m: 36, g: 33 },
  { t: 16, m: 29 }, { t: 23, m: 29, v: 0.8 }, { t: 26, m: 31, g: 28 },
  { t: 32, m: 38 }, { t: 39, m: 38, v: 0.8 }, { t: 42, m: 36 }, { t: 46, m: 38, g: 40 },
  { t: 48, m: 28 }, { t: 55, m: 28, v: 0.8 }, { t: 58, m: 40, g: 28 }
], BAR * 4), 1.4), { note: '70 BPM · 4 bars · A minor' });

const PROG = [[45, 57, 60, 64], [41, 53, 57, 60], [38, 50, 53, 57], [40, 52, 56, 59]]; // Am  F  Dm  E
save('Loops', 'DN_Chords_Hex_Am_70bpm', (() => {
  const loop = BAR * 4, o = stereo(loop * 2), gate = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0];
  const stabs = PROG.map(ch => { const s = stereo(0.7); ch.forEach(m => mix(s, supersaw(mtof(m), 0.7, { voices: 5, env: adsr(0.004, 0.18, 0.3, 0.35, 0.25) }), 0, 0.8)); return filt(s, 'lp', t => 500 + 2200 * Math.exp(-t / 0.15), 1.5); });
  for (let c = 0; c < 2; c++) PROG.forEach((_, b) => gate.forEach((g, s) => g && mix(o, stabs[b], c * loop + b * BAR + s * SIX, s % 4 === 0 ? 1 : 0.75, 0, true)));
  return second(reverb(wobble(o), { room: 0.93, wet: 0.45, damp: 0.4 }), loop);
})(), { note: '70 BPM · 4 bars · Am–F–Dm–E' });

save('Loops', 'DN_Choir_Requiem_Am_70bpm', (() => {
  const loop = BAR * 4, o = stereo(loop * 2);
  const parts = PROG.map((ch, i) => choir(ch.slice(1), BAR * 1.15, { vowel: i % 2 ? 'aah' : 'ooh', voices: 3, atk: 0.5, rel: 0.6 }));
  for (let c = 0; c < 2; c++) parts.forEach((p, b) => mix(o, p, c * loop + b * BAR, 1, 0, true));
  return second(reverb(wobble(o, { depth: 0.005, rate: 0.3 }), { room: 0.96, wet: 0.5, damp: 0.3, pre: 0.04 }), loop);
})(), { note: '70 BPM · 4 bars · Am–F–Dm–E' });

save('Loops', 'DN_Arp_Crystal_Am_70bpm', (() => {
  const loop = BAR * 4, o = stereo(loop * 2), shape = [0, 1, 2, 3, 2, 1, 0, 2];
  for (let c = 0; c < 2; c++) PROG.forEach((ch, b) => shape.forEach((k, s) => {
    const m = ch[1 + (k % 3)] + 12 + (k === 3 ? 12 : 0);
    mix(o, bell(mtof(m), 1.4, { ratio: 3.5, index: 3, decay: 0.5 }), c * loop + b * BAR + s * BEAT / 2, s % 2 ? 0.6 : 0.85, s % 2 ? 0.35 : -0.35, true);
  }));
  return second(reverb(pingpong(o, { time: BEAT * 0.75, fb: 0.5, wet: 0.45 }), { room: 0.9, wet: 0.35 }), loop);
})(), { note: '70 BPM · 4 bars · Am–F–Dm–E' });

save('Loops', 'DN_Pad_Drone_Am_70bpm', (() => {
  const loop = BAR * 4, sec = loop + 1, o = stereo(sec);
  [33, 45, 52, 57, 60].forEach((m, i) => mix(o, supersaw(mtof(m), sec, { voices: i ? 5 : 1, cents: 14, env: () => i ? 0.7 : 1.1 }), 0, i ? 0.6 : 0.9));
  filt(o, 'lp', t => 450 + 350 * Math.sin(TAU * t / (loop / 2)), 2);
  return xfadeLoop(reverb(wobble(o, { depth: 0.006, rate: 0.25 }), { room: 0.95, wet: 0.5, damp: 0.5 }), loop, 1);
})(), { note: '70 BPM · 4 bars · A minor' });

/* --- Textures --- */
save('Textures', 'DN_Texture_Vinyl_Dust', (() => {
  const loop = 8, sec = loop + 1, o = stereo(sec), hiss = filt(filt(noiseBuf(sec, 0.08), 'hp', 900), 'lp', 5000), rum = filt(noiseBuf(sec, 0.6), 'lp', 45);
  for (let i = 0; i < o.L.length; i++) { o.L[i] = hiss[i] + rum[i]; o.R[i] = hiss[(i + 777) % hiss.length] + rum[i]; }
  for (let k = 0; k < sec * 26; k++) { const at = rnd(0, sec), a = rnd(0.05, 0.5) ** 2, c = mono(0.004).map((_, i) => rnd() * a * Math.exp(-i / 30)); mix(o, filt(c, 'bp', rnd(1500, 6000), 1), at, 1, rnd(-0.6, 0.6)); }
  return xfadeLoop(o, loop, 0.8);
})(), { note: '8 s seamless loop' });
save('Textures', 'DN_Texture_Server_Hum', (() => {
  const loop = 8, sec = loop + 1, o = stereo(sec);
  for (let i = 0; i < o.L.length; i++) { const t = i / SR; const h = [60, 120, 180, 300].reduce((s, f, k) => s + Math.sin(TAU * f * t + k) / (k + 1), 0) * 0.25; o.L[i] = h; o.R[i] = h; }
  const n = filt(noiseBuf(sec, 0.25), 'bp', 2400, 3); for (let i = 0; i < n.length; i++) { o.L[i] += n[i] * (0.6 + 0.4 * Math.sin(TAU * 0.25 * i / SR)); o.R[i] += n[(i + 999) % n.length] * 0.8; }
  for (let k = 0; k < 14; k++) { const at = rnd(0, sec - 0.2), b = mono(0.08).map((_, i) => Math.sign(Math.sin(TAU * [880, 1320, 1760][k % 3] * i / SR)) * 0.08); mix(o, fadeOut(b, 0.01), at, 1, rnd(-0.7, 0.7)); }
  return xfadeLoop(reverb(o, { room: 0.7, wet: 0.2 }), loop, 0.8);
})(), { note: '8 s seamless loop' });

/* --- README --- */
const groups = [...new Set(made.map(m => m.folder))];
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ items: made.map(m => ({ rel: m.folder + '/' + m.name + '.wav', folder: m.folder, name: m.name, sec: +m.sec.toFixed(3) })) }));
fs.writeFileSync(path.join(OUT, 'README.txt'), [
  'DIGITAL NODE',
  'Witch house sample pack for Mixbox Studio',
  '',
  'Slow 808s, cavernous snares, trap hat rolls, ghost choirs, cursed bells, drones and digital glitches.',
  'Every loop is 70 BPM (140 BPM half-time) in A minor, so everything layers together.',
  'Format: 16-bit / 44.1 kHz WAV. All sounds are synthesized from scratch.',
  '',
  'LICENSE: Royalty-free. Use these sounds in your own music and videos, commercial or not,',
  'no credit required. Please do not resell or redistribute the samples themselves as a sample pack.',
  '',
  ...groups.flatMap(g => ['', g.toUpperCase(), ...made.filter(m => m.folder === g).map(m => `  ${m.name}.wav  (${m.sec.toFixed(2)} s${m.note ? ', ' + m.note : ''})`)]),
  ''
].join('\n'));

const bytes = made.reduce((s, m) => s + fs.statSync(path.join(OUT, m.folder, m.name + '.wav')).size, 0);
console.log(`${made.length} samples, ${(bytes / 1048576).toFixed(1)} MB`);
