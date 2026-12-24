'use strict';
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nn = p => NAMES[p % 12] + (Math.floor(p / 12) - 1);
const mtof = p => 440 * 2 ** ((p - 69) / 12);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = s => { s = Math.max(0, s || 0); const m = Math.floor(s / 60); return m + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
const fmtp = s => (Math.max(0, s)).toFixed(3) + ' s';
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }

/* ---------------- audio graph ---------------- */
const ac = new AudioContext({ latencyHint: 'interactive' });
const bus = ac.createGain(), master = ac.createGain(), comp = ac.createDynamicsCompressor(), mAn = ac.createAnalyser();
comp.threshold.value = -8; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.15;
mAn.fftSize = 1024;
bus.connect(master); master.connect(comp); comp.connect(mAn); mAn.connect(ac.destination);
master.gain.value = 0.8;
for (const ev of ['pointerdown', 'touchend', 'click']) document.addEventListener(ev, () => ac.state !== 'running' && ac.resume(), true);
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { }
document.addEventListener('keydown', () => ac.state !== 'running' && ac.resume(), true);

function impulse(sec) {
  const len = ac.sampleRate * sec, b = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
  return b;
}
const rev = ac.createConvolver(); rev.buffer = impulse(2.6); const revOut = ac.createGain(); revOut.gain.value = 0.6; rev.connect(revOut); revOut.connect(bus);
const dly = ac.createDelay(3), dfb = ac.createGain(), dlf = ac.createBiquadFilter();
dlf.type = 'lowpass'; dlf.frequency.value = 3200; dfb.gain.value = 0.38;
dly.connect(dlf); dlf.connect(dfb); dfb.connect(dly); dlf.connect(bus);
const NOISE = (() => { const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();

/* ---------------- instruments ---------------- */
const LANES = ['Kick', 'Snare', 'Clap', 'Closed hat', 'Open hat', 'Tom', 'Rim', 'Cowbell'];
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function noise(t, dur) { const s = ac.createBufferSource(); s.buffer = NOISE; s.start(t, Math.random() * 0.4); s.stop(t + dur); return s; }
function filt(type, f, q = 1) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
function osc(type, f, t, dur) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + dur); return o; }

function drum(i, t, out, v = 1, kit) {
  const g = ac.createGain(); g.connect(out);
  if (kit && kit[i]) { const s = ac.createBufferSource(); s.buffer = kit[i]; g.gain.value = v; s.connect(g); s.start(t); return; }
  if (i === 0) { const o = osc('sine', 160, t, 0.5); o.frequency.exponentialRampToValueAtTime(42, t + 0.13); env(g, t, 0.003, v, 0.42); o.connect(g); }
  else if (i === 1) { const n = noise(t, 0.25), h = filt('highpass', 1400); env(g, t, 0.002, 0.7 * v, 0.18); n.connect(h).connect(g);
    const g2 = ac.createGain(); g2.connect(out); const o = osc('triangle', 185, t, 0.15); env(g2, t, 0.002, 0.5 * v, 0.09); o.connect(g2); }
  else if (i === 2) { const n = noise(t, 0.3), b = filt('bandpass', 1100, 0.8); n.connect(b).connect(g);
    g.gain.setValueAtTime(0.0001, t); [0, 0.011, 0.022].forEach(k => { g.gain.setValueAtTime(0.8 * v, t + k); g.gain.exponentialRampToValueAtTime(0.08, t + k + 0.01); });
    g.gain.setValueAtTime(0.7 * v, t + 0.033); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26); }
  else if (i === 3 || i === 4) { const n = noise(t, i === 3 ? 0.08 : 0.4), h = filt('highpass', 7500); env(g, t, 0.001, 0.35 * v, i === 3 ? 0.05 : 0.32); n.connect(h).connect(g); }
  else if (i === 5) { const o = osc('sine', 210, t, 0.4); o.frequency.exponentialRampToValueAtTime(95, t + 0.25); env(g, t, 0.003, 0.7 * v, 0.32); o.connect(g); }
  else if (i === 6) { const o = osc('square', 1650, t, 0.05), h = filt('highpass', 900); env(g, t, 0.001, 0.22 * v, 0.03); o.connect(h).connect(g); }
  else { const b = filt('bandpass', 900, 2); [545, 815].forEach(f => osc('square', f, t, 0.35).connect(b)); env(g, t, 0.001, 0.3 * v, 0.28); b.connect(g); }
}

function synth(tr, p, t, dur, out, v = 0.22) {
  const f = mtof(p), bass = tr.type === 'bass', g = ac.createGain(), fl = filt('lowpass', 1000, bass ? 7 : 2);
  const os = bass ? [osc(tr.wave, f, t, dur + 0.6), osc('sine', f / 2, t, dur + 0.6)] : [-8, 8].map(dt => { const o = osc(tr.wave, f, t, dur + 0.6); o.detune.value = dt; return o; });
  const base = bass ? 160 : 900;
  fl.frequency.setValueAtTime(base * 7, t); fl.frequency.exponentialRampToValueAtTime(base, t + (bass ? 0.18 : 0.35));
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.setTargetAtTime(v * 0.6, t + 0.01, 0.15); g.gain.setTargetAtTime(0.0001, t + dur, 0.07);
  os.forEach(o => o.connect(fl)); fl.connect(g); g.connect(out);
}

/* ---------------- project state ---------------- */
const BUFS = {};       // id -> AudioBuffer (audio clips)
const SCENES = 4;
const COLORS = ['#ff5a4e', '#ffb347', '#45b8ff', '#b28cff', '#4fd6a8'];
const RANGES = { bass: [24, 52], keys: [48, 79], lead: [60, 88] };
const steps16 = (...on) => { const a = Array(16).fill(false); on.forEach(i => a[i] = true); return a; };
function drumClip(name, rows) { return { kind: 'drums', name, len: 16, steps: LANES.map((_, i) => steps16(...(rows[i] || []))) }; }
const N = (s, p, l) => ({ s, p, l });
function chord(s, l, ...ps) { return ps.map(p => N(s, p, l)); }

function demo() {
  return {
    bpm: 120, swing: 0, view: 'session', sel: { t: 0, s: 0 },
    sessionUI: 'ableton', song: { on: false, len: 8, seq: [0, 0, 1, 1, 2, 2, 0, 3] }, arr: [],
    tracks: [
      { name: 'Drums', type: 'drums', wave: 'sine', vol: .85, pan: 0, cut: 1, rev: .08, dly: 0, mute: false, solo: false, clips: [
        drumClip('Four on floor', [[0, 4, 8, 12], [], [4, 12], [2, 6, 10, 14], [15]]),
        drumClip('Break', [[0, 3, 10], [4, 12, 15], [], [0, 2, 4, 6, 8, 10, 12, 14], [], [], [7]]),
        drumClip('Half time', [[0, 11], [8], [], [0, 2, 4, 6, 8, 10, 12, 14], [6], [13, 14], [3], [10]]),
        drumClip('Fill', [[0, 8], [4, 6, 10, 11, 12, 13, 14, 15], [], [0, 2, 4], [], [8, 9, 10]])] },
      { name: 'Bass', type: 'bass', wave: 'sawtooth', vol: .75, pan: 0, cut: .85, rev: 0, dly: 0, mute: false, solo: false, clips: [
        { kind: 'notes', name: 'Root walk', len: 16, notes: [N(0, 33, 2), N(3, 33, 1), N(6, 36, 2), N(8, 41, 2), N(11, 41, 1), N(14, 43, 2)] },
        { kind: 'notes', name: 'Octaves', len: 16, notes: [0, 2, 4, 6].map(s => N(s, s % 4 ? 45 : 33, 1)).concat([8, 10, 12, 14].map(s => N(s, s % 4 ? 43 : 31, 1))) },
        null, null] },
      { name: 'Keys', type: 'keys', wave: 'sawtooth', vol: .55, pan: -.15, cut: .7, rev: .3, dly: .1, mute: false, solo: false, clips: [
        { kind: 'notes', name: 'Am – F', len: 16, notes: [...chord(0, 7, 57, 60, 64), ...chord(8, 7, 53, 57, 60)] },
        { kind: 'notes', name: 'C – G', len: 16, notes: [...chord(0, 7, 55, 60, 64), ...chord(8, 7, 55, 59, 62)] },
        { kind: 'notes', name: 'Stabs', len: 16, notes: [...chord(0, 1, 57, 60, 64), ...chord(3, 1, 57, 60, 64), ...chord(6, 1, 57, 60, 64), ...chord(10, 2, 55, 59, 62)] },
        null] },
      { name: 'Lead', type: 'lead', wave: 'square', vol: .45, pan: .2, cut: .6, rev: .2, dly: .35, mute: false, solo: false, clips: [
        null,
        { kind: 'notes', name: 'Hook', len: 32, notes: [N(0, 76, 2), N(2, 74, 2), N(4, 72, 4), N(10, 69, 2), N(12, 72, 4), N(16, 76, 2), N(18, 79, 2), N(20, 76, 4), N(26, 74, 2), N(28, 72, 4)] },
        null, null] },
      { name: 'Audio', type: 'audio', wave: 'sine', vol: .7, pan: 0, cut: 1, rev: .15, dly: 0, mute: false, solo: false, clips: [
        { kind: 'audio', name: 'Pluck loop', buf: 'demo', bars: 1 }, null, null, null] }
    ]
  };
}

let S;
try { S = JSON.parse(localStorage.getItem('mixbox.project')) } catch { }
if (!S || !Array.isArray(S.tracks)) S = demo();
if (S.sessionUI !== 'fl') S.sessionUI = 'ableton';
if (!S.song || !Array.isArray(S.song.seq)) S.song = { on: false, len: 8, seq: [0, 0, 1, 1, 2, 2, 0, 3] };
S.song.on = false;
if (!Array.isArray(S.arr)) S.arr = [];
S.tracks.forEach((t, i) => { t.color = COLORS[i % COLORS.length]; if (!Array.isArray(t.fx)) t.fx = []; });
let saveT;
function persist() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem('mixbox.project', JSON.stringify(S)); } catch { } }, 400); }

/* demo pluck loop (Karplus-Strong), so the audio track & editor start with real audio */
function pluckLoop() {
  const sr = ac.sampleRate, beat = 60 / 120, len = Math.round(sr * beat * 4), b = ac.createBuffer(2, len, sr);
  const L = b.getChannelData(0), R = b.getChannelData(1);
  [69, 72, 76, 81, 79, 76, 72, 76].forEach((p, k) => {
    const per = Math.round(sr / mtof(p)), ring = new Float32Array(per).map(() => Math.random() * 2 - 1), off = Math.round(k * beat / 2 * sr);
    const pan = k % 2 ? 0.35 : -0.35;
    for (let i = 0, j = 0; off + i < len && i < sr * 0.9; i++) {
      const y = ring[j], nx = ring[(j + 1) % per]; ring[j] = 0.996 * 0.5 * (y + nx); j = (j + 1) % per;
      L[off + i] += y * 0.32 * (1 - pan); R[off + i] += y * 0.32 * (1 + pan);
    }
  });
  return b;
}
BUFS.demo = pluckLoop();

/* ---------------- track chains ---------------- */
const RT = S.tracks.map(() => ({ cur: -1, queued: null, start: 0, src: null }));
function chain(r) {
  const inp = ac.createGain(), fl = filt('lowpass', 20000, 0.7), g = ac.createGain(), pan = ac.createStereoPanner(), an = ac.createAnalyser(), rs = ac.createGain(), ds = ac.createGain();
  an.fftSize = 256;
  inp.connect(fl).connect(g).connect(pan); pan.connect(bus); pan.connect(an); pan.connect(rs).connect(rev); pan.connect(ds).connect(dly);
  r.n = { inp, fl, g, pan, an, rs, ds };
}
RT.forEach(chain);
function mix() {
  const solo = S.tracks.some(t => t.solo), now = ac.currentTime;
  S.tracks.forEach((t, i) => {
    const n = RT[i].n, on = !t.mute && (!solo || t.solo);
    n.g.gain.setTargetAtTime(on ? t.vol ** 2 * 1.3 : 0, now, 0.01);
    n.pan.pan.setTargetAtTime(t.pan, now, 0.01);
    n.fl.frequency.setTargetAtTime(80 * 250 ** t.cut, now, 0.01);
    n.rs.gain.setTargetAtTime(t.rev, now, 0.01);
    n.ds.gain.setTargetAtTime(t.dly, now, 0.01);
  });
  dly.delayTime.setTargetAtTime(60 / S.bpm * 0.75, now, 0.05);
  persist();
}

/* ---------------- effects ("plugins") you can add to a channel ---------------- */
const IMP = [impulse(0.6), impulse(1.7), impulse(3.2)];
const distCurve = amt => { const k = amt * 90 + 1, n = 1024, c = new Float32Array(n); for (let x = 0; x < n; x++) { const s = x / n * 2 - 1; c[x] = (1 + k) * s / (1 + k * Math.abs(s)); } return c; };
const FX = {
  eq: { name: 'EQ', schema: [{ k: 'low', label: 'Low', min: -15, max: 15, step: 0.5, def: 0, u: 'dB' }, { k: 'mid', label: 'Mid', min: -15, max: 15, step: 0.5, def: 0, u: 'dB' }, { k: 'high', label: 'High', min: -15, max: 15, step: 0.5, def: 0, u: 'dB' }],
    build() { const lo = filt('lowshelf', 220), md = filt('peaking', 1200, 1), hi = filt('highshelf', 4500); lo.connect(md).connect(hi); return { in: lo, out: hi, set(p) { lo.gain.value = p.low; md.gain.value = p.mid; hi.gain.value = p.high; } }; } },
  filter: { name: 'Filter', schema: [{ k: 'cut', label: 'Cutoff', min: 0, max: 1, step: 0.01, def: 1 }, { k: 'res', label: 'Reso', min: 0, max: 18, step: 0.1, def: 1 }],
    build() { const f = filt('lowpass', 20000, 0.7); return { in: f, out: f, set(p) { f.frequency.value = 80 * 250 ** p.cut; f.Q.value = p.res; } }; } },
  hpf: { name: 'High-pass', schema: [{ k: 'cut', label: 'Cutoff', min: 0, max: 1, step: 0.01, def: 0 }, { k: 'res', label: 'Reso', min: 0, max: 18, step: 0.1, def: 1 }],
    build() { const f = filt('highpass', 30, 0.7); return { in: f, out: f, set(p) { f.frequency.value = 30 * 180 ** p.cut; f.Q.value = p.res; } }; } },
  reverb: { name: 'Reverb', schema: [{ k: 'size', label: 'Size', min: 0, max: 2, step: 1, def: 1, fmt: ['Small', 'Medium', 'Large'] }, { k: 'mix', label: 'Mix', min: 0, max: 1, step: 0.01, def: 0.3 }],
    build() { const i = ac.createGain(), o = ac.createGain(), cv = ac.createConvolver(), wet = ac.createGain(), dry = ac.createGain(); cv.buffer = IMP[1]; i.connect(dry).connect(o); i.connect(cv).connect(wet).connect(o); return { in: i, out: o, set(p) { cv.buffer = IMP[Math.max(0, Math.min(2, p.size | 0))]; wet.gain.value = p.mix; dry.gain.value = 1; } }; } },
  delay: { name: 'Delay', schema: [{ k: 'time', label: 'Time', min: 0, max: 1, step: 0.01, def: 0.3 }, { k: 'fb', label: 'Feedback', min: 0, max: 0.9, step: 0.01, def: 0.35 }, { k: 'mix', label: 'Mix', min: 0, max: 1, step: 0.01, def: 0.3 }],
    build() { const i = ac.createGain(), o = ac.createGain(), d = ac.createDelay(1.6), fb = ac.createGain(), wet = ac.createGain(); i.connect(o); i.connect(d); d.connect(fb).connect(d); d.connect(wet).connect(o); return { in: i, out: o, set(p) { d.delayTime.value = 0.03 + p.time * 0.72; fb.gain.value = p.fb; wet.gain.value = p.mix; } }; } },
  dist: { name: 'Distortion', schema: [{ k: 'drive', label: 'Drive', min: 0, max: 1, step: 0.01, def: 0.4 }, { k: 'mix', label: 'Mix', min: 0, max: 1, step: 0.01, def: 1 }],
    build() { const i = ac.createGain(), o = ac.createGain(), ws = ac.createWaveShaper(), wet = ac.createGain(), dry = ac.createGain(); i.connect(dry).connect(o); i.connect(ws).connect(wet).connect(o); return { in: i, out: o, set(p) { ws.curve = distCurve(p.drive); wet.gain.value = p.mix; dry.gain.value = 1 - p.mix; } }; } },
  chorus: { name: 'Chorus', schema: [{ k: 'depth', label: 'Depth', min: 0, max: 1, step: 0.01, def: 0.4 }, { k: 'rate', label: 'Rate', min: 0.1, max: 6, step: 0.1, def: 1.5 }, { k: 'mix', label: 'Mix', min: 0, max: 1, step: 0.01, def: 0.4 }],
    build() { const i = ac.createGain(), o = ac.createGain(), d = ac.createDelay(0.05), lfo = osc2(), lg = ac.createGain(), wet = ac.createGain(); d.delayTime.value = 0.025; lfo.connect(lg); lg.connect(d.delayTime); lfo.start(); i.connect(o); i.connect(d).connect(wet).connect(o); return { in: i, out: o, set(p) { lg.gain.value = 0.012 * p.depth; lfo.frequency.value = p.rate; wet.gain.value = p.mix; }, dispose() { try { lfo.stop(); } catch { } } }; } },
  comp: { name: 'Compressor', schema: [{ k: 'thr', label: 'Threshold', min: -50, max: 0, step: 1, def: -18, u: 'dB' }, { k: 'ratio', label: 'Ratio', min: 1, max: 12, step: 0.1, def: 4 }],
    build() { const c = ac.createDynamicsCompressor(); c.attack.value = 0.005; c.release.value = 0.15; return { in: c, out: c, set(p) { c.threshold.value = p.thr; c.ratio.value = p.ratio; } }; } },
  gain: { name: 'Gain', schema: [{ k: 'db', label: 'Gain', min: -24, max: 12, step: 0.5, def: 0, u: 'dB' }],
    build() { const g = ac.createGain(); return { in: g, out: g, set(p) { g.gain.value = 10 ** (p.db / 20); } }; } }
};
function osc2() { const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = 1.5; return o; }
const fxDefault = type => { const p = {}; FX[type].schema.forEach(s => p[s.k] = s.def); return p; };
function buildFx(i) {
  const t = S.tracks[i], r = RT[i];
  (r.ins || []).forEach(x => { try { x.node.dispose && x.node.dispose(); } catch { } });
  r.ins = (t.fx || []).map(fx => { const node = FX[fx.type].build(); node.set(fx.p); return { fx, node }; });
  try { r.n.inp.disconnect(); } catch { }
  let prev = r.n.inp;
  r.ins.forEach(x => { prev.connect(x.node.in); prev = x.node.out; });
  prev.connect(r.n.fl);
}
function addFx(i, type) { const t = S.tracks[i]; (t.fx = t.fx || []).push({ type, p: fxDefault(type) }); buildFx(i); renderMixer(); persist(); }
function delFx(i, k) { S.tracks[i].fx.splice(k, 1); buildFx(i); renderMixer(); persist(); }
function moveFx(i, k, dir) { const a = S.tracks[i].fx, j = k + dir; if (j < 0 || j >= a.length) return; [a[k], a[j]] = [a[j], a[k]]; buildFx(i); renderMixer(); persist(); }
function setFxParam(i, k, key, v) { S.tracks[i].fx[k].p[key] = v; RT[i].ins[k].node.set(S.tracks[i].fx[k].p); persist(); }

/* ---------------- sequencer clock ---------------- */
const R = { playing: false, step: 0, nextT: 0, q: [], ui: -1 };
const stepDur = () => 60 / S.bpm / 4;
const clipLen = c => c.kind === 'audio' ? c.bars * 16 : c.len;
function stopSrc(r, t) { if (r.src) { try { r.src.stop(t); } catch { } r.src = null; } }

function sched(st, t) {
  // Song (FL playlist) mode: at each bar, queue the pattern the playlist says to play.
  if (S.song.on && st % 16 === 0) {
    const bar = Math.floor(st / 16) % S.song.len, sc = S.song.seq[bar];
    S.tracks.forEach((tr, i) => { RT[i].queued = (sc >= 0 && tr.clips[sc]) ? sc : -1; });
    S.arr.forEach(c => { if (c.bar === bar) { const b = BUFS['arr:' + c.id]; if (b) { const s = ac.createBufferSource(); s.buffer = b; s.connect(bus); s.start(t); ARRC.src.push(s); s.onended = () => { ARRC.src = ARRC.src.filter(x => x !== s); }; } } });
  }
  if (st % 16 === 0) S.tracks.forEach((tr, i) => {
    const r = RT[i];
    if (r.queued === null) return;
    stopSrc(r, t);
    if (r.queued < 0 || !tr.clips[r.queued]) r.cur = -1; else { r.cur = r.queued; r.start = st; }
    r.queued = null;
  });
  const tt = t + (st % 2 ? S.swing * stepDur() * 0.5 : 0);
  S.tracks.forEach((tr, i) => {
    const r = RT[i]; if (r.cur < 0) return;
    const c = tr.clips[r.cur]; if (!c) { r.cur = -1; return; }
    const len = clipLen(c), ls = (st - r.start) % len, out = r.n.inp;
    if (c.kind === 'drums') c.steps.forEach((row, l) => row[ls] && drum(l, tt, out, 1, KB[i]));
    else if (c.kind === 'notes') c.notes.forEach(n => n.s === ls && synth(tr, n.p, tt, n.l * stepDur(), out));
    else if (c.kind === 'audio' && ls === 0) {
      stopSrc(r, t); const b = BUFS[c.buf];
      if (b) { const s = ac.createBufferSource(); s.buffer = b; s.connect(out); s.start(t); s.stop(t + len * stepDur()); r.src = s; }
    }
  });
}
setInterval(() => {
  if (!R.playing) return;
  while (R.nextT < ac.currentTime + 0.12) { sched(R.step, R.nextT); R.q.push([R.nextT, R.step]); R.nextT += stepDur(); R.step++; }
}, 25);

function start() {
  if (R.playing) return;
  ac.resume();
  RT.forEach(r => { if (r.cur >= 0 && r.queued === null) r.queued = r.cur; r.cur = -1; });
  R.step = 0; R.q = []; R.nextT = ac.currentTime + 0.06; R.playing = true;
  $('#play').classList.add('on');
}
function stop() {
  R.playing = false; R.q = []; R.ui = -1; S.song.on = false;
  ARRC.src.forEach(s => { try { s.stop(); } catch { } }); ARRC.src = [];
  RT.forEach(r => { stopSrc(r, 0); if (r.queued !== null && r.queued >= 0) r.cur = r.queued; r.queued = null; });
  $('#play').classList.remove('on'); $('#pos').textContent = '1.1.1';
  $$('#psong').forEach(b => b.classList.remove('on'));
  renderGrid(); renderPlaylist(); markStep(-1);
}
function playSong() {
  if (R.playing) stop();
  S.song.on = true; start(); $('#psong').classList.add('on');
}
function launch(t, s) {
  const r = RT[t];
  if (!S.tracks[t].clips[s]) return;
  r.queued = s;
  if (!R.playing) { start(); }
  renderGrid();
}
function launchScene(s) { S.tracks.forEach((tr, t) => { RT[t].queued = tr.clips[s] ? s : -1; }); if (!R.playing) start(); renderGrid(); }
function stopTrack(t) { RT[t].queued = -1; if (!R.playing) RT[t].cur = -1; renderGrid(); }

$('#play').onclick = () => R.playing ? stop() : start();
$('#bpm').value = S.bpm; $('#swing').value = S.swing;
$('#bpm').onchange = e => { S.bpm = clamp(+e.target.value || 120, 40, 240); e.target.value = S.bpm; mix(); };
$('#swing').oninput = e => { S.swing = +e.target.value; persist(); };
$('#mvol').oninput = e => master.gain.setTargetAtTime(e.target.value ** 2 * 1.2, ac.currentTime, 0.01);
$('#stopall').onclick = () => { S.tracks.forEach((_, t) => stopTrack(t)); };

/* initial: arm scene A so Play makes music */
RT.forEach((r, t) => { if (S.tracks[t].clips[0]) r.cur = 0; });

/* ---------------- session grid + mixer ---------------- */
const TYPE = { drums: 'Drum rack', bass: 'Bass synth', keys: 'Poly synth', lead: 'Lead synth', audio: 'Audio' };
function renderGrid() {
  const g = $('#grid'); g.style.setProperty('--t', S.tracks.length); $('#mixer').style.setProperty('--t', S.tracks.length);
  let h = S.tracks.map(t => `<div class="th" style="--c:${t.color}">${esc(t.name)}<small>${TYPE[t.type]}</small></div>`).join('') + '<div class="th" style="--c:var(--dim)">Scenes</div>';
  for (let s = 0; s < SCENES; s++) {
    h += S.tracks.map((t, i) => {
      const c = t.clips[s], r = RT[i], sel = S.sel.t === i && S.sel.s === s ? ' sel' : '';
      if (!c) return `<div class="cell${sel}" data-t="${i}" data-s="${s}" style="--c:${t.color}" title="Create clip">+</div>`;
      const st = r.queued === s ? ' queued' : (r.cur === s && R.playing) ? ' play' : r.cur === s ? ' queued' : '';
      return `<div class="cell full${st}${sel}" data-t="${i}" data-s="${s}" style="--c:${t.color}"><i class="ic"></i><span>${esc(c.name)}${c.kind === 'audio' && !BUFS[c.buf] ? ' (missing audio)' : ''}</span><i class="pg" data-pg="${i}-${s}"></i></div>`;
    }).join('');
    h += `<button class="scene btn" data-scene="${s}" title="Launch the whole row">▶ Scene ${'ABCD'[s]}</button>`;
  }
  h += S.tracks.map((t, i) => `<button class="stopc" data-stop="${i}" title="Stop this track">■ Stop</button>`).join('') + '<span></span>';
  g.innerHTML = h;
  const c = S.tracks[S.sel.t]?.clips[S.sel.s];
  $('#selinfo').textContent = c ? `Selected: ${S.tracks[S.sel.t].name} / ${c.name}` : 'Selected slot is empty';
}
let lastClick = {};
$('#grid').addEventListener('click', e => {
  const sc = e.target.closest('[data-scene]'), sp = e.target.closest('[data-stop]'), cell = e.target.closest('.cell');
  if (sc) return launchScene(+sc.dataset.scene);
  if (sp) return stopTrack(+sp.dataset.stop);
  if (!cell) return;
  const t = +cell.dataset.t, s = +cell.dataset.s, now = performance.now();
  if (lastClick.k === t + ':' + s && now - lastClick.at < 400 && S.tracks[t].clips[s]) { lastClick = {}; S.sel = { t, s }; return show('pattern'); }
  lastClick = { k: t + ':' + s, at: now };
  S.sel = { t, s };
  if (!S.tracks[t].clips[s]) { newClip(t, s); renderGrid(); persist(); return; }
  launch(t, s);
});


function newClip(t, s) {
  const tr = S.tracks[t];
  if (tr.type === 'drums') tr.clips[s] = drumClip('Beat ' + (s + 1), []);
  else if (tr.type === 'audio') {
    if (!E.buf) return toast('Load or record something in the Editor first');
    const id = 'b' + Date.now(); BUFS[id] = clone(E.buf);
    tr.clips[s] = { kind: 'audio', name: E.name || 'Audio', buf: id, bars: Math.max(1, Math.round(E.buf.duration / (stepDur() * 16))) };
  } else tr.clips[s] = { kind: 'notes', name: 'Clip ' + (s + 1), len: 16, notes: [] };
}
$('#cdel').onclick = () => { const { t, s } = S.sel; if (!S.tracks[t].clips[s]) return; S.tracks[t].clips[s] = null; if (RT[t].cur === s) { stopSrc(RT[t], 0); RT[t].cur = -1; } renderGrid(); persist(); };
$('#cdup').onclick = () => {
  const { t, s } = S.sel, tr = S.tracks[t], c = tr.clips[s]; if (!c) return;
  const to = tr.clips.findIndex((x, i) => i > s && !x); if (to < 0) return toast('No empty slot below');
  tr.clips[to] = JSON.parse(JSON.stringify(c)); tr.clips[to].name += ' copy'; S.sel.s = to; renderGrid(); persist();
};

const fxOptions = Object.keys(FX).map(k => `<option value="${k}">${FX[k].name}</option>`).join('');
const fxShow = (s, v) => s.fmt ? s.fmt[v | 0] : (Math.round(v * 100) / 100) + (s.u ? ' ' + s.u : '');
function fxCard(i, k) {
  const fx = S.tracks[i].fx[k], def = FX[fx.type];
  return `<div class="fxcard" data-k="${k}"><div class="fxh"><span class="fxn">${esc(def.name)}</span>
    <button class="fxbtn" data-fxmove="-1" title="Move up">▲</button><button class="fxbtn" data-fxmove="1" title="Move down">▼</button>
    <button class="fxbtn x" data-fxdel title="Remove">✕</button></div>` +
    def.schema.map(s => `<label class="fxp">${esc(s.label)} <b>${esc('' + fxShow(s, fx.p[s.k]))}</b><input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${fx.p[s.k]}" data-fx="${k}" data-key="${s.k}"></label>`).join('') + `</div>`;
}
function renderMixer() {
  $('#mixer').innerHTML = S.tracks.map((t, i) => `<div class="strip" style="--c:${t.color}" data-i="${i}"><h4>${esc(t.name)}</h4>
    <div class="meter"><i data-m="${i}"></i></div>
    <label for="vol${i}">Volume</label><input id="vol${i}" type="range" min="0" max="1" step="0.01" value="${t.vol}" data-k="vol">
    <label for="pan${i}">Pan</label><input id="pan${i}" type="range" min="-1" max="1" step="0.01" value="${t.pan}" data-k="pan">
    <div class="ms"><button class="btn m" aria-pressed="${t.mute}" data-b="mute">Mute</button><button class="btn" aria-pressed="${t.solo}" data-b="solo">Solo</button></div>
    <div class="sends"><label>Reverb send<input type="range" min="0" max="1" step="0.01" value="${t.rev}" data-k="rev"></label><label>Delay send<input type="range" min="0" max="1" step="0.01" value="${t.dly}" data-k="dly"></label></div>
    <div class="inserts"><div class="ititle">Plugins</div>${(t.fx || []).map((_, k) => fxCard(i, k)).join('')}
      <div class="addfx"><select class="addsel"><option value="">+ Add plugin…</option>${fxOptions}</select></div></div></div>`).join('')
    + `<div class="strip master" style="--c:var(--ink)"><h4>Master FX</h4><label>Reverb return<input id="rret" type="range" min="0" max="1" step="0.01" value="0.6"></label><label>Echo feedback<input id="dfbk" type="range" min="0" max="0.85" step="0.01" value="0.38"></label></div>`;
}
$('#mixer').addEventListener('input', e => {
  if (e.target.id === 'rret') return revOut.gain.setTargetAtTime(+e.target.value, ac.currentTime, 0.01);
  if (e.target.id === 'dfbk') return dfb.gain.setTargetAtTime(+e.target.value, ac.currentTime, 0.01);
  const st = e.target.closest('.strip'); if (!st) return; const i = +st.dataset.i;
  if (e.target.dataset.fx !== undefined) {
    const k = +e.target.dataset.fx, key = e.target.dataset.key; setFxParam(i, k, key, +e.target.value);
    const s = FX[S.tracks[i].fx[k].type].schema.find(x => x.k === key), lab = e.target.parentElement.querySelector('b'); if (lab) lab.textContent = fxShow(s, +e.target.value); return;
  }
  const k = e.target.dataset.k; if (!k) return;
  S.tracks[i][k] = +e.target.value; mix();
});
$('#mixer').addEventListener('change', e => {
  if (!e.target.classList.contains('addsel') || !e.target.value) return;
  addFx(+e.target.closest('.strip').dataset.i, e.target.value);
});
$('#mixer').addEventListener('click', e => {
  const strip = e.target.closest('.strip'); if (!strip) return; const i = +strip.dataset.i;
  const card = e.target.closest('.fxcard');
  if (card) { const k = +card.dataset.k;
    if (e.target.closest('[data-fxdel]')) return delFx(i, k);
    const mv = e.target.closest('[data-fxmove]'); if (mv) return moveFx(i, k, +mv.dataset.fxmove);
  }
  const b = e.target.closest('[data-b]'); if (!b) return;
  const t = S.tracks[i]; t[b.dataset.b] = !t[b.dataset.b]; b.setAttribute('aria-pressed', t[b.dataset.b]); mix();
});

/* ---------------- Beats view: channel rack + playlist ---------------- */
const ROOT = { bass: 33, keys: 57, lead: 69 };          // default step-entry pitch per track
function renderFL() { renderRack(); renderPlaylist(); renderMixer(); }

function renderRack() {
  const s = S.sel.s, letter = 'ABCD'[s];
  let h = `<div class="rackhead"><span class="rtitle">Pattern</span>${[0,1,2,3].map(p => `<button class="patbtn${p === s ? ' on' : ''}" data-pat="${p}">${'ABCD'[p]}</button>`).join('')}<span class="grow"></span><button class="btn acc" id="rplay">▶ Play pattern</button></div>`;
  S.tracks.forEach((t, i) => {
    const c = t.clips[s];
    if (t.type === 'drums') {
      const names = t.kit && KITS[t.kit] ? KITS[t.kit].names : LANES;
      h += `<div class="chanh" style="--c:${t.color}">${esc(t.name)}</div>`;
      h += names.map((nm, l) => `<div class="chan" style="--c:${t.color}"><span class="clab" title="${esc(nm)}">${esc(nm)}</span>${step16(i, l, c && c.kind === 'drums' && c.steps[l])}</div>`).join('');
    } else if (t.type === 'audio') {
      h += `<div class="chan audio" style="--c:${t.color}"><span class="clab">${esc(t.name)}</span><span class="caudio">${c && c.kind === 'audio' ? esc(c.name) + (BUFS[c.buf] ? '' : ' (missing)') : 'empty — add from Samples'}</span></div>`;
    } else {
      h += `<div class="chan" style="--c:${t.color}"><span class="clab" title="Steps place a note at ${nn(ROOT[t.type])}. Open piano roll for more.">${esc(t.name)}</span>${step16(i, -1, null, c)}<button class="btn pr" data-roll="${i}">Piano roll</button></div>`;
    }
  });
  $('#rack').innerHTML = h;
}
// Build 16 step buttons. For drums pass the lane's step array; for melodic pass the clip.
function step16(i, l, drumRow, clip) {
  let out = '';
  for (let s = 0; s < 16; s++) {
    const on = l >= 0 ? !!(drumRow && drumRow[s]) : !!(clip && clip.kind === 'notes' && clip.notes.some(n => n.s === s));
    out += `<button class="fstep${s % 4 === 0 ? ' b4' : ''}${on ? ' on' : ''}" data-t="${i}" data-l="${l}" data-s="${s}"></button>`;
  }
  return out;
}
function ensurePatternClip(t, s) {
  const tr = S.tracks[t];
  if (tr.clips[s]) return tr.clips[s];
  tr.clips[s] = tr.type === 'drums' ? drumClip('Pattern ' + 'ABCD'[s], []) : { kind: 'notes', name: 'Pattern ' + 'ABCD'[s], len: 16, notes: [] };
  return tr.clips[s];
}
$('#rack').addEventListener('click', e => {
  const roll = e.target.closest('[data-roll]'); if (roll) { S.sel = { t: +roll.dataset.roll, s: S.sel.s }; return show('pattern'); }
  const pat = e.target.closest('[data-pat]'); if (pat) { S.sel = { t: S.sel.t, s: +pat.dataset.pat }; renderFL(); return; }
  if (e.target.id === 'rplay') return launchScene(S.sel.s);
  const b = e.target.closest('.fstep'); if (!b) return;
  const t = +b.dataset.t, l = +b.dataset.l, s = +b.dataset.s, tr = S.tracks[t], c = ensurePatternClip(t, s === -1 ? S.sel.s : S.sel.s);
  ac.resume();
  if (l >= 0) {
    c.steps[l][s] = !c.steps[l][s]; b.classList.toggle('on', c.steps[l][s]);
    if (c.steps[l][s]) drum(l, ac.currentTime + 0.01, RT[t].n.inp, 1, KB[t]);
  } else {
    const p = ROOT[tr.type], has = c.notes.some(n => n.s === s);
    c.notes = c.notes.filter(n => n.s !== s);
    if (!has) { c.notes.push(N(s, p, 1)); b.classList.add('on'); synth(tr, p, ac.currentTime + 0.01, stepDur(), RT[t].n.inp); }
    else b.classList.remove('on');
  }
  persist();
});

/* ---- imported audio tracks on the playlist (waveform lanes) ---- */
const ARRC = { src: [] };                 // playing arrangement sources (to stop)
const barDur = () => 60 / S.bpm * 4;      // seconds per bar (16 steps)
function arrClipBars(sec) { return Math.max(1, Math.round(sec / barDur())); }
async function loadArr() {
  try { for (const a of (await IDB.all('arr') || [])) { try { BUFS['arr:' + a.id] = await ac.decodeAudioData(a.bytes.slice(0)); } catch { } } } catch { }
}
async function importArrFiles(files) {
  let added = 0;
  for (const f of files) {
    try {
      const bytes = await f.arrayBuffer(); let buf;
      try { buf = await ac.decodeAudioData(bytes.slice(0)); } catch { toast('Skipped “' + f.name + '” — not audio this app can read'); continue; }
      const id = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      BUFS['arr:' + id] = buf; await IDB.put({ id, name: f.name.replace(/\.[^.]+$/, ''), bytes }, 'arr');
      S.arr.push({ id, name: f.name.replace(/\.[^.]+$/, ''), bar: 0, len: arrClipBars(buf.duration), sec: buf.duration, color: COLORS[(4 + S.arr.length) % COLORS.length] });
      added++;
    } catch { toast('Could not import ' + f.name); }
  }
  if (added) { const need = Math.max(...S.arr.map(c => c.bar + c.len), S.song.len); if (need > S.song.len) growSong(need); renderPlaylist(); persist(); toast(added + ' track' + (added > 1 ? 's' : '') + ' imported — drag to position'); }
}
async function delArrClip(id) { S.arr = S.arr.filter(c => c.id !== id); delete BUFS['arr:' + id]; try { await IDB.del(id, 'arr'); } catch { } renderPlaylist(); persist(); }
function growSong(n) { const seq = S.song.seq.slice(0, n); while (seq.length < n) seq.push(-1); S.song.len = n; S.song.seq = seq; }
function drawArrWave(cv, buf, dpr = 1) {
  const cx = cv.getContext('2d'), W = cv.width / dpr, H = cv.height / dpr;
  cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
  const ch = buf.getChannelData(0), step = Math.max(1, Math.floor(ch.length / W)), mid = H / 2;
  cx.fillStyle = 'rgba(10,13,18,0.55)';
  for (let x = 0; x < W; x++) { let mn = 1, mx = -1; for (let i = 0; i < step; i++) { const s = ch[Math.floor(x * step) + i]; if (s === undefined) break; if (s < mn) mn = s; if (s > mx) mx = s; } cx.fillRect(x, mid + mn * mid * 0.86, 1, Math.max(1, (mx - mn) * mid * 0.86)); }
}
function rr(cx, x, y, w, h, r) { r = Math.min(r, h / 2, w / 2); cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); cx.fill(); }
// Draw the pattern's actual content (notes + drum hits) inside a playlist clip — FL-style
function drawPatternMini(cv, p, lenBars, dpr) {
  const cx = cv.getContext('2d'), W = cv.width / dpr, H = cv.height / dpr;
  cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
  const drums = []; let notes = [], hasNote = false;
  S.tracks.forEach(tr => {
    const c = tr.clips[p]; if (!c) return;
    if (c.kind === 'notes') { hasNote = true; c.notes.forEach(n => notes.push(n)); }
    else if (c.kind === 'drums') drums.push(c);
  });
  let lo = 127, hi = 0; notes.forEach(n => { lo = Math.min(lo, n.p); hi = Math.max(hi, n.p); });
  if (!hasNote) { lo = 48; hi = 72; } if (hi - lo < 11) { const mid = (lo + hi) / 2; lo = mid - 6; hi = mid + 6; }
  const top = 11, bot = drums.length ? H - 7 : H - 3, barW = W / lenBars;
  const nH = Math.max(1.6, (bot - top) / (hi - lo + 1));
  for (let bi = 0; bi < lenBars; bi++) {
    const x0 = bi * barW;
    // melodic notes — crisp rounded bars
    cx.fillStyle = 'rgba(12,15,20,0.9)';
    notes.forEach(n => {
      const s = n.s % 16, x = x0 + (s / 16) * barW + 0.5, w = Math.max(2.5, (n.l / 16) * barW - 1.2);
      const y = top + (1 - (n.p - lo) / (hi - lo)) * (bot - top - nH);
      rr(cx, x, y, w, nH, Math.min(1.5, nH / 2));
    });
    // drum hits as a tidy row of ticks along the bottom
    if (drums.length) {
      cx.fillStyle = 'rgba(12,15,20,0.62)'; const dw = barW / 16;
      for (let s = 0; s < 16; s++) if (drums.some(c => c.steps.some(row => row[s]))) cx.fillRect(x0 + s * dw + dw * 0.18, bot + 1.5, Math.max(1.5, dw * 0.64), H - bot - 3);
    }
  }
}
function sizeAndDraw(el, kind) {
  const cv = el.querySelector(kind === 'pat' ? '.pmini' : '.awave'); if (!cv) return;
  const r = el.getBoundingClientRect(); if (r.width < 2) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  if (kind === 'pat') drawPatternMini(cv, +el.dataset.pat, 1, dpr);
  else { const b = BUFS['arr:' + el.dataset.arr]; if (b) drawArrWave(cv, b, dpr); }
}

const ARBW = 66;                                  // bar width in px (fixed, like a DAW timeline)
const ARLAB = 104, ARLH = 42, ARRH = 26;          // label-column width, lane height, ruler height
function renderPlaylist() {
  const L = S.song.len, lanes = 4 + S.arr.length;
  let h = `<div class="plhead"><button class="btn acc" id="psong">▶ Play song</button>
    <button class="btn" id="plimport">Import track</button><input id="plfile" type="file" accept="audio/*,video/*" multiple hidden>
    <label class="num">Length <select id="plen2"><option${L === 4 ? ' selected' : ''}>4</option><option${L === 8 ? ' selected' : ''}>8</option><option${L === 16 ? ' selected' : ''}>16</option><option${L === 32 ? ' selected' : ''}>32</option></select></label>
    <button class="btn" id="plclear">Clear</button><span class="grow"></span><span class="hint">Drag patterns & audio from the panel onto the timeline, or click the grid.</span></div>`;
  // Picker sidebar: drag patterns & audio onto the timeline
  h += `<div class="plwrap"><aside class="plside">`;
  h += `<div class="pshead">Patterns</div>`;
  for (let p = 0; p < 4; p++) h += `<div class="psitem pat" data-pat="${p}" style="--c:${COLORS[p % COLORS.length]}" title="Drag onto the timeline"><canvas class="psmini"></canvas><span class="psn">Pattern ${'ABCD'[p]}</span></div>`;
  h += `<div class="pshead">Audio <button class="psadd" id="psimport" title="Import audio">＋</button></div>`;
  h += S.arr.length ? S.arr.map(c => `<div class="psitem aud" data-arr="${c.id}" style="--c:${c.color}" title="Drag onto the timeline"><span class="psdot"></span><span class="psn">${esc(c.name)}</span></div>`).join('') : `<div class="psempty">No audio yet — tap ＋</div>`;
  h += `<div class="pshint">Drag items onto the timeline →</div></aside>`;
  h += `<div class="arrange"><div class="argrid" style="--n:${L};--bw:${ARBW}px;--lab:${ARLAB}px;grid-template-columns:${ARLAB}px repeat(${L},${ARBW}px);grid-template-rows:${ARRH}px repeat(${lanes},${ARLH}px)">`;
  h += `<div class="arcorner">SONG</div>`;
  for (let b = 0; b < L; b++) h += `<div class="artick${b % 4 === 0 ? ' b4' : ''}" style="grid-column:${b + 2};grid-row:1">${b + 1}</div>`;
  for (let p = 0; p < 4; p++) {
    h += `<div class="arlab${p % 2 ? ' alt' : ''}" style="--c:${COLORS[p % COLORS.length]};grid-row:${p + 2}">Pattern ${'ABCD'[p]}</div>`;
    for (let blk = 0; blk < L; blk++) {
      h += `<div class="arcell${blk % 4 === 0 ? ' b4' : ''}${p % 2 ? ' alt' : ''}" data-pat="${p}" data-blk="${blk}" style="grid-column:${blk + 2};grid-row:${p + 2}"></div>`;
      if (S.song.seq[blk] === p) h += `<div class="arclip pat" data-pat="${p}" data-blk="${blk}" style="--c:${COLORS[p % COLORS.length]};grid-column:${blk + 2};grid-row:${p + 2}"><canvas class="pmini"></canvas><span class="pn">${'ABCD'[p]}</span></div>`;
    }
  }
  S.arr.forEach((c, k) => {
    if (c.bar > L - 1) c.bar = L - 1;
    const row = 6 + k;
    h += `<div class="arlab aud${k % 2 ? '' : ' alt'}" style="--c:${c.color};grid-row:${row}" title="${esc(c.name)}">${esc(c.name)}</div>`;
    for (let blk = 0; blk < L; blk++) h += `<div class="arcell${blk % 4 === 0 ? ' b4' : ''}${k % 2 ? '' : ' alt'}" style="grid-column:${blk + 2};grid-row:${row}"></div>`;
    h += `<div class="aclip" data-arr="${c.id}" style="--c:${c.color};grid-column:${c.bar + 2} / span ${c.len};grid-row:${row}" title="${esc(c.name)} — drag to move">
      <canvas class="awave"></canvas><span class="an">${esc(c.name)}</span><button class="aclx" data-arrdel="${c.id}" title="Remove">✕</button></div>`;
  });
  h += `<div class="arph" id="arph"></div></div></div></div>`;
  $('#playlist').innerHTML = h;
  $$('#playlist .arclip.pat').forEach(el => sizeAndDraw(el, 'pat'));
  $$('#playlist .aclip').forEach(el => sizeAndDraw(el, 'aud'));
  $$('#playlist .psitem.pat').forEach(el => { const cv = el.querySelector('.psmini'), r = cv.getBoundingClientRect(); if (r.width < 2) return; const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); drawPatternMini(cv, +el.dataset.pat, 1, dpr); });
  if (R.playing && S.song.on) $('#psong').classList.add('on');
}
$('#playlist').addEventListener('click', e => {
  if (e.target.id === 'psong') return R.playing && S.song.on ? stop() : playSong();
  if (e.target.id === 'plimport' || e.target.id === 'psimport') return $('#plfile').click();
  if (e.target.id === 'plclear') { S.song.seq = S.song.seq.map(() => -1); renderPlaylist(); persist(); return; }
  const del = e.target.closest('[data-arrdel]'); if (del) return delArrClip(del.dataset.arrdel);
  const clip = e.target.closest('.arclip.pat');
  if (clip) { S.song.seq[+clip.dataset.blk] = -1; renderPlaylist(); persist(); return; }
  const cell = e.target.closest('.arcell'); if (!cell || cell.dataset.pat === undefined) return;
  S.song.seq[+cell.dataset.blk] = +cell.dataset.pat; renderPlaylist(); persist();
});
$('#playlist').addEventListener('change', e => {
  if (e.target.id === 'plfile') { const files = [...e.target.files]; e.target.value = ''; if (files.length) importArrFiles(files); return; }
  if (e.target.id !== 'plen2') return;
  growSong(+e.target.value); renderPlaylist(); persist();
});
// Drag audio clips along their lane (snap to bars)
let plDrag = null;
$('#playlist').addEventListener('pointerdown', e => {
  const clip = e.target.closest('.aclip'); if (!clip || e.target.closest('[data-arrdel]')) return;
  const c = S.arr.find(x => x.id === clip.dataset.arr); if (!c) return;
  plDrag = { c, clip, startX: e.clientX, startBar: c.bar, cw: ARBW }; clip.setPointerCapture(e.pointerId); clip.classList.add('dragging');
});
$('#playlist').addEventListener('pointermove', e => {
  if (!plDrag) return;
  const d = Math.round((e.clientX - plDrag.startX) / plDrag.cw);
  const nb = clamp(plDrag.startBar + d, 0, Math.max(0, S.song.len - 1));
  if (nb !== plDrag.c.bar) { plDrag.c.bar = nb; plDrag.clip.style.gridColumn = `${nb + 2} / span ${plDrag.c.len}`; }
});
$('#playlist').addEventListener('pointerup', () => { if (plDrag) { plDrag.clip.classList.remove('dragging'); plDrag = null; persist(); } });

// Drag patterns / audio from the picker sidebar onto the timeline (mouse + touch)
let side = null;
$('#playlist').addEventListener('pointerdown', e => {
  const it = e.target.closest('.psitem'); if (!it) return;
  side = { kind: it.dataset.pat !== undefined ? 'pat' : 'aud', pat: +it.dataset.pat, id: it.dataset.arr, sx: e.clientX, sy: e.clientY, moved: false, ghost: null };
  it.setPointerCapture(e.pointerId);
});
$('#playlist').addEventListener('pointermove', e => {
  if (!side) return;
  if (!side.moved) { if (Math.hypot(e.clientX - side.sx, e.clientY - side.sy) < 6) return; side.moved = true;
    const c = side.kind === 'pat' ? COLORS[side.pat % COLORS.length] : ((S.arr.find(x => x.id === side.id) || {}).color || '#888');
    side.ghost = document.createElement('div'); side.ghost.className = 'dragghost'; side.ghost.style.setProperty('--c', c);
    side.ghost.textContent = side.kind === 'pat' ? ('Pattern ' + 'ABCD'[side.pat]) : ((S.arr.find(x => x.id === side.id) || {}).name || 'Audio');
    document.body.appendChild(side.ghost); }
  side.ghost.style.left = e.clientX + 'px'; side.ghost.style.top = e.clientY + 'px';
});
$('#playlist').addEventListener('pointerup', e => {
  if (!side) return; const s = side; side = null; if (s.ghost) s.ghost.remove();
  if (!s.moved) return;
  const grid = $('.argrid'); if (!grid) return; const r = grid.getBoundingClientRect();
  const bar = Math.floor((e.clientX - r.left - ARLAB) / ARBW);
  if (bar < 0 || bar >= S.song.len || e.clientY < r.top + ARRH || e.clientY > r.bottom) return;
  if (s.kind === 'pat') { S.song.seq[bar] = s.pat; toast('Pattern ' + 'ABCD'[s.pat] + ' placed at bar ' + (bar + 1)); }
  else { const c = S.arr.find(x => x.id === s.id); if (!c) return; c.bar = clamp(bar, 0, Math.max(0, S.song.len - 1)); toast('Clip placed at bar ' + (bar + 1)); }
  renderPlaylist(); persist();
});

/* ---------------- pattern editor (step sequencer + piano roll) ---------------- */
function curClip() { return S.tracks[S.sel.t].clips[S.sel.s]; }
function renderPattern() {
  const tr = S.tracks[S.sel.t], c = curClip();
  $('#ptracks').innerHTML = S.tracks.map((t, i) => `<button style="--c:${t.color}" class="${i === S.sel.t ? 'on' : ''}" data-pt="${i}">${esc(t.name)}</button>`).join('');
  $('#pscenes').innerHTML = [0, 1, 2, 3].map(s => `<button class="${s === S.sel.s ? 'on' : ''}" data-ps="${s}">${'ABCD'[s]}${tr.clips[s] ? '' : ' ·'}</button>`).join('');
  const notes = c && c.kind === 'notes';
  $('#pnl').style.display = $('#pwl').style.display = $('#pdn').style.display = $('#pup').style.display = notes ? '' : 'none';
  $('#prand').style.display = c && c.kind === 'drums' ? '' : 'none';
  $('#pkitl').style.display = tr.type === 'drums' && (NS || userPacks().length) ? '' : 'none'; $('#pkit').value = tr.kit || '';
  $('#plen').parentElement.style.display = c && c.kind !== 'audio' ? '' : 'none';
  $('#pname').value = c ? c.name : ''; $('#pname').disabled = !c;
  $('#pwave').value = tr.wave;
  const box = $('#proll'); box.className = 'scroll' + (c && c.kind === 'drums' ? ' drum' : '');
  box.style.setProperty('--c', tr.color);
  if (!c) { box.innerHTML = `<div class="empty">This slot is empty.<br><br><button class="btn acc" id="pnew">Create clip</button></div>`; return; }
  if (c.kind === 'audio') { box.innerHTML = `<div class="empty">Audio clip “${esc(c.name)}”, ${c.bars} bar(s).<br><br>Audio clips are edited in the Editor. <button class="btn" id="pedit">Open in Editor</button></div>`; return; }
  $('#plen').value = c.len;
  box.style.setProperty('--n', c.len);
  const cells = (extra) => Array.from({ length: c.len }, (_, s) => `<button class="st${s % 4 === 0 ? ' b4' : ''}${extra(s)}" data-s="${s}" style="grid-column:${s + 2}" tabindex="-1"></button>`).join('');
  if (c.kind === 'drums') {
    const names = tr.kit && KITS[tr.kit] ? KITS[tr.kit].names : LANES;
    box.innerHTML = names.map((n, l) => `<div class="row" data-l="${l}"><button class="lab" data-hear="${l}" title="Click to hear">${n}</button>${cells(s => c.steps[l][s] ? ' on' : '')}</div>`).join('');
  } else {
    const [lo, hi] = RANGES[tr.type];
    let h = '';
    for (let p = hi; p >= lo; p--) {
      const blk = [1, 3, 6, 8, 10].includes(p % 12);
      h += `<div class="row${blk ? ' blk' : ''}${p % 12 === 0 ? ' c' : ''}" data-p="${p}"><button class="lab" data-hearp="${p}">${nn(p)}</button>${cells(() => '')}`
        + c.notes.filter(n => n.p === p).map(n => `<button class="note" data-ns="${n.s}" style="grid-column:${n.s + 2} / span ${Math.min(n.l, c.len - n.s)}" title="Click to delete"></button>`).join('') + '</div>';
    }
    box.innerHTML = h;
    const first = c.notes.length ? Math.max(...c.notes.map(n => n.p)) : (lo + hi) >> 1;
    const row = box.querySelector(`[data-p="${Math.min(hi, first + 3)}"]`); if (row) box.scrollTop = row.offsetTop - 10;
  }
}
$('#v-pattern').addEventListener('click', e => {
  const tr = S.tracks[S.sel.t], c = curClip(), x = e.target;
  if (x.dataset.pt) { S.sel.t = +x.dataset.pt; return renderPattern(); }
  if (x.dataset.ps) { S.sel.s = +x.dataset.ps; return renderPattern(); }
  if (x.id === 'pnew') { newClip(S.sel.t, S.sel.s); persist(); return renderPattern(); }
  if (x.id === 'pedit') { const b = BUFS[c.buf]; if (b) loadEditor(clone(b), c.name); return show('editor'); }
  if (x.dataset.hear) { ac.resume(); return drum(+x.dataset.hear, ac.currentTime + 0.01, RT[S.sel.t].n.inp, 1, KB[S.sel.t]); }
  if (x.dataset.hearp) { ac.resume(); return synth(tr, +x.dataset.hearp, ac.currentTime + 0.01, 0.3, RT[S.sel.t].n.inp); }
  if (!c) return;
  if (x.classList.contains('st')) {
    const s = +x.dataset.s;
    if (c.kind === 'drums') { const l = +x.closest('.row').dataset.l; c.steps[l][s] = !c.steps[l][s]; x.classList.toggle('on'); if (c.steps[l][s]) drum(l, ac.currentTime + 0.01, RT[S.sel.t].n.inp, 1, KB[S.sel.t]); persist(); return; }
    const p = +x.closest('.row').dataset.p, l = +$('#pnote').value;
    c.notes.push(N(s, p, Math.min(l, c.len - s))); synth(tr, p, ac.currentTime + 0.01, 0.25, RT[S.sel.t].n.inp);
    persist(); return renderPattern();
  }
  if (x.classList.contains('note')) { const p = +x.closest('.row').dataset.p, s = +x.dataset.ns; c.notes = c.notes.filter(n => !(n.p === p && n.s === s)); persist(); return renderPattern(); }
});
$('#pname').oninput = e => { const c = curClip(); if (c) { c.name = e.target.value; persist(); } };
$('#pkit').onchange = async e => { const t = S.sel.t; S.tracks[t].kit = e.target.value || null; persist(); await loadKit(t); renderPattern(); if (S.tracks[t].kit) toast('Drum kit: ' + S.tracks[t].kit); };
$('#pwave').onchange = e => { S.tracks[S.sel.t].wave = e.target.value; persist(); };
$('#plen').onchange = e => {
  const c = curClip(), n = +e.target.value; if (!c || c.kind === 'audio') return;
  if (c.kind === 'drums') c.steps = c.steps.map(r => n > r.length ? r.concat(r) : r.slice(0, n));
  else if (n > c.len) c.notes = c.notes.concat(c.notes.map(x => N(x.s + c.len, x.p, x.l))); else c.notes = c.notes.filter(x => x.s < n);
  c.len = n; persist(); renderPattern();
};
const transpose = d => { const c = curClip(), [lo, hi] = RANGES[S.tracks[S.sel.t].type] || [0, 127]; if (!c || c.kind !== 'notes') return; c.notes.forEach(n => n.p = clamp(n.p + d, lo, hi)); persist(); renderPattern(); };
$('#pdn').onclick = () => transpose(-1); $('#pup').onclick = () => transpose(1);
$('#pclear').onclick = () => { const c = curClip(); if (!c) return; if (c.kind === 'drums') c.steps = c.steps.map(r => r.map(() => false)); else if (c.kind === 'notes') c.notes = []; persist(); renderPattern(); };
$('#prand').onclick = () => {
  const c = curClip(); if (!c || c.kind !== 'drums') return;
  const prob = [[.9, 0, 0, 0, .15, 0, 0, .1, .6, 0, .3, 0, 0, 0, .2, 0], [0, 0, 0, 0, .95, 0, 0, .1, 0, 0, 0, 0, .95, 0, .2, .15], [0, 0, 0, 0, .3, 0, 0, 0, 0, 0, 0, 0, .3, 0, 0, 0], Array(16).fill(0).map((_, i) => i % 2 ? .25 : .85), Array(16).fill(.06), Array(16).fill(.05), Array(16).fill(.08), Array(16).fill(.05)];
  c.steps = c.steps.map((r, l) => r.map((_, s) => Math.random() < prob[l][s % 16])); persist(); renderPattern();
};
$('#plaunch').onclick = () => launch(S.sel.t, S.sel.s);

let lastMark = -1;
function markStep(ls) {
  if (ls === lastMark) return;
  $$('#proll .st.cur').forEach(b => b.classList.remove('cur'));
  if (ls >= 0) $$(`#proll .st[data-s="${ls}"]`).forEach(b => b.classList.add('cur'));
  lastMark = ls;
}

/* ---------------- editor (waveform) ---------------- */
const E = { buf: null, name: '', sel: null, cur: 0, v0: 0, spp: 1, undo: [], redo: [], clip: null, src: null, loop: false, peaks: null };
const mk = (ch, len, sr) => ac.createBuffer(ch, Math.max(1, Math.round(len)), sr);
function slice(b, a, e) { const o = mk(b.numberOfChannels, e - a, b.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) o.copyToChannel(b.getChannelData(c).subarray(a, e), c); return o; }
function clone(b) { return slice(b, 0, b.length); }
function concat(list, ch, sr) {
  list = list.filter(b => b && b.length > 1 || (b && b.length === 1 && b.getChannelData(0)[0] !== 0));
  const len = list.reduce((n, b) => n + b.length, 0), o = mk(ch, len, sr); let off = 0;
  for (const b of list) { for (let c = 0; c < ch; c++) o.getChannelData(c).set(b.getChannelData(Math.min(c, b.numberOfChannels - 1)), off); off += b.length; }
  return o;
}
function conform(b) { // match channel count/sample rate of the editor buffer
  const ch = E.buf.numberOfChannels; if (b.numberOfChannels === ch) return b;
  return concat([b], ch, b.sampleRate);
}
function rng() { return E.sel ? E.sel : [0, E.buf.length]; }
function setBuf(nb, keepSel) {
  if (E.buf) { E.undo.push({ buf: E.buf, sel: E.sel }); if (E.undo.length > 30) E.undo.shift(); E.redo = []; }
  E.buf = nb; if (!keepSel) E.sel = null; E.cur = Math.min(E.cur, nb.length); clampView(); peaks(); drawWave(); info();
}
function loadEditor(b, name) { eStop(); E.name = name || 'Audio'; E.sel = null; E.cur = 0; setBuf(b); fit(); }
const has = () => { if (!E.buf) { toast('Nothing loaded in the Editor'); return false; } return true; };

const op = {
  undo() { const u = E.undo.pop(); if (!u) return; E.redo.push({ buf: E.buf, sel: E.sel }); E.buf = u.buf; E.sel = u.sel; clampView(); peaks(); drawWave(); info(); },
  redo() { const u = E.redo.pop(); if (!u) return; E.undo.push({ buf: E.buf, sel: E.sel }); E.buf = u.buf; E.sel = u.sel; clampView(); peaks(); drawWave(); info(); },
  copy() { if (!E.sel) return toast('Select a region first'); E.clip = slice(E.buf, ...E.sel); toast('Copied ' + fmtp(E.clip.duration)); },
  del() { if (!E.sel) return toast('Select a region first'); const [a, b] = E.sel; E.cur = a; setBuf(concat([slice(E.buf, 0, a), slice(E.buf, b, E.buf.length)], E.buf.numberOfChannels, E.buf.sampleRate)); },
  cut() { if (!E.sel) return toast('Select a region first'); op.copy(); op.del(); },
  paste() {
    if (!E.clip) return toast('Clipboard is empty');
    const [a, b] = E.sel || [E.cur, E.cur], c = conform(E.clip);
    setBuf(concat([slice(E.buf, 0, a), c, slice(E.buf, b, E.buf.length)], E.buf.numberOfChannels, E.buf.sampleRate));
    E.sel = [a, a + c.length]; drawWave(); info();
  },
  trim() { if (!E.sel) return toast('Select a region first'); const [a, b] = E.sel; E.cur = 0; setBuf(slice(E.buf, a, b)); fit(); },
};
function inplace(fn) {
  if (!has()) return;
  const nb = clone(E.buf), [a, b] = rng();
  for (let c = 0; c < nb.numberOfChannels; c++) fn(nb.getChannelData(c), a, b, nb.sampleRate);
  setBuf(nb, true);
}
const fx = {
  fadein: () => inplace((d, a, b) => { for (let i = a; i < b; i++) d[i] *= (i - a) / (b - a); }),
  fadeout: () => inplace((d, a, b) => { for (let i = a; i < b; i++) d[i] *= (b - i) / (b - a); }),
  amp: () => { const f = 10 ** ((+$('#edb').value || 0) / 20); inplace((d, a, b) => { for (let i = a; i < b; i++) d[i] = clamp(d[i] * f, -1, 1); }); },
  normalize: () => {
    if (!has()) return; const [a, b] = rng(); let pk = 0;
    for (let c = 0; c < E.buf.numberOfChannels; c++) { const d = E.buf.getChannelData(c); for (let i = a; i < b; i++) pk = Math.max(pk, Math.abs(d[i])); }
    if (!pk) return toast('Selection is silent'); const f = 0.891 / pk; inplace((d, a, b) => { for (let i = a; i < b; i++) d[i] *= f; });
  },
  reverse: () => inplace((d, a, b) => d.subarray(a, b).reverse()),
  silence: () => inplace((d, a, b) => d.fill(0, a, b)),
  echo: () => inplace((d, a, b, sr) => { const D = Math.round(sr * 0.28); for (let i = a + D; i < b; i++) d[i] = clamp(d[i] + d[i - D] * 0.45, -1, 1); }),
  async speed() {
    if (!has()) return; const f = clamp(+$('#espd').value || 1, 0.25, 4), [a, b] = rng(), part = slice(E.buf, a, b);
    const oc = new OfflineAudioContext(part.numberOfChannels, Math.max(1, Math.ceil(part.length / f)), part.sampleRate);
    const s = oc.createBufferSource(); s.buffer = part; s.playbackRate.value = f; s.connect(oc.destination); s.start();
    const out = await oc.startRendering();
    setBuf(concat([slice(E.buf, 0, a), out, slice(E.buf, b, E.buf.length)], E.buf.numberOfChannels, E.buf.sampleRate));
    E.sel = [a, a + out.length]; drawWave(); info();
  }
};
$$('[data-fx]').forEach(b => b.onclick = () => has() && fx[b.dataset.fx]());
['undo', 'redo', 'cut', 'copy', 'paste', 'del', 'trim'].forEach(k => $('#e' + k).onclick = () => has() && op[k]());
$('#esil').onclick = () => has() && fx.silence();
$('#ggen').onclick = () => {
  const w = $('#gwave').value, hz = +$('#ghz').value || 440, sec = clamp(+$('#gsec').value || 1, 0.01, 600), sr = E.buf ? E.buf.sampleRate : ac.sampleRate, ch = E.buf ? E.buf.numberOfChannels : 2;
  const g = mk(ch, sec * sr, sr);
  for (let c = 0; c < ch; c++) { const d = g.getChannelData(c); for (let i = 0; i < d.length; i++) { const ph = (i * hz / sr) % 1;
    d[i] = 0.5 * (w === 'sine' ? Math.sin(2 * Math.PI * ph) : w === 'square' ? (ph < .5 ? 1 : -1) * .6 : w === 'sawtooth' ? (2 * ph - 1) * .7 : w === 'noise' ? Math.random() * 2 - 1 : 0); } }
  if (!E.buf) return loadEditor(g, 'Generated');
  const a = E.sel ? E.sel[0] : E.cur;
  setBuf(concat([slice(E.buf, 0, a), g, slice(E.buf, E.sel ? E.sel[1] : a, E.buf.length)], ch, sr)); E.sel = [a, a + g.length]; drawWave(); info();
};

/* waveform view */
const cv = $('#wave'), RUL = 20;
function cw() { return cv.clientWidth || 800; }
function fit() { if (!E.buf) return; E.v0 = 0; E.spp = Math.max(E.buf.length / cw(), 0.05); clampView(); peaks(); drawWave(); }
function clampView() {
  if (!E.buf) return; const vis = cw() * E.spp; E.v0 = clamp(E.v0, 0, Math.max(0, E.buf.length - vis));
  const sc = $('#escroll'); sc.max = Math.max(0, Math.round(E.buf.length - vis)); sc.value = Math.round(E.v0);
}
function zoom(f, centre) {
  if (!E.buf) return; const w = cw(), c = centre ?? (E.v0 + w * E.spp / 2);
  E.spp = clamp(E.spp * f, 0.05, Math.max(E.buf.length / w, 1)); E.v0 = c - w * E.spp / 2; clampView(); peaks(); drawWave();
}
function peaks() {
  if (!E.buf) return; const w = Math.ceil(cw()), ch = E.buf.numberOfChannels, P = [];
  for (let c = 0; c < ch; c++) {
    const d = E.buf.getChannelData(c), mn = new Float32Array(w), mx = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      const a = Math.floor(E.v0 + x * E.spp), b = Math.min(d.length, Math.max(a + 1, Math.floor(E.v0 + (x + 1) * E.spp)));
      let lo = 1, hi = -1; const stride = Math.max(1, Math.floor((b - a) / 400));
      for (let i = a; i < b; i += stride) { const v = d[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      if (a >= d.length) { lo = 0; hi = 0; }
      mn[x] = lo; mx[x] = hi;
    }
    P.push([mn, mx]);
  }
  E.peaks = P;
}
function drawWave(ph) {
  const w = cw(), h = cv.clientHeight || 300, dpr = devicePixelRatio || 1;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
  x.fillStyle = '#0e0f13'; x.fillRect(0, 0, w, h);
  if (!E.buf) { x.fillStyle = '#9ba1ae'; x.font = '15px system-ui'; x.textAlign = 'center'; x.fillText('Open or drop an audio/video file, generate a tone, or record the master output', w / 2, h / 2); return; }
  const sr = E.buf.sampleRate, toX = s => (s - E.v0) / E.spp;
  // ruler
  x.fillStyle = '#1d1f26'; x.fillRect(0, 0, w, RUL);
  const secPx = sr / E.spp, steps = [0.001, 0.005, 0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
  const st = steps.find(s => s * secPx > 80) || 600;
  x.fillStyle = '#9ba1ae'; x.font = '11px system-ui'; x.textAlign = 'left';
  for (let t = Math.floor(E.v0 / sr / st) * st; toX(t * sr) < w; t += st) { const px = toX(t * sr); if (px < 0) continue; x.fillRect(px, 12, 1, 8); x.fillText(st < 1 ? t.toFixed(st < 0.01 ? 3 : 2) + 's' : fmt(t), px + 3, 11); }
  // selection
  if (E.sel) { const a = toX(E.sel[0]), b = toX(E.sel[1]); x.fillStyle = '#45b8ff30'; x.fillRect(a, RUL, b - a, h - RUL); }
  const ch = E.peaks.length, lh = (h - RUL) / ch;
  E.peaks.forEach(([mn, mx], c) => {
    const mid = RUL + lh * c + lh / 2, amp = lh / 2 - 4;
    x.fillStyle = '#262932'; x.fillRect(0, mid, w, 1);
    x.fillStyle = '#ff5a4e'; for (let px = 0; px < mn.length; px++) { const y1 = mid - mx[px] * amp, y2 = mid - mn[px] * amp; x.fillRect(px, y1, 1, Math.max(1, y2 - y1)); }
    if (c) { x.fillStyle = '#383c48'; x.fillRect(0, RUL + lh * c, w, 1); }
  });
  // cursor & playhead
  x.fillStyle = '#eef0f4'; x.fillRect(toX(E.cur), RUL, 1, h - RUL);
  if (ph != null) { x.fillStyle = '#ffd25e'; x.fillRect(toX(ph) - 1, 0, 2, h); }
}
function info() {
  if (!E.buf) { $('#einfo').textContent = ''; return; }
  const sr = E.buf.sampleRate, b = E.buf;
  $('#einfo').textContent = `${E.name} · ${b.numberOfChannels === 1 ? 'Mono' : 'Stereo'} · ${sr} Hz · ${fmtp(b.duration)} · ` +
    (E.sel ? `Selection ${fmtp(E.sel[0] / sr)} → ${fmtp(E.sel[1] / sr)} (${fmtp((E.sel[1] - E.sel[0]) / sr)})` : `Cursor ${fmtp(E.cur / sr)}`) + ` · Undo ${E.undo.length}`;
}
let eDrag = null;
cv.addEventListener('pointerdown', e => {
  if (!E.buf) return; cv.setPointerCapture(e.pointerId);
  const s = clamp(Math.round(E.v0 + e.offsetX * E.spp), 0, E.buf.length);
  if (e.shiftKey && (E.sel || E.cur)) { const anchor = E.sel ? (Math.abs(s - E.sel[0]) < Math.abs(s - E.sel[1]) ? E.sel[1] : E.sel[0]) : E.cur; eDrag = anchor; E.sel = [Math.min(anchor, s), Math.max(anchor, s)]; }
  else { eDrag = s; E.sel = null; E.cur = s; }
  drawWave(); info();
});
cv.addEventListener('pointermove', e => {
  if (eDrag == null) return; const s = clamp(Math.round(E.v0 + e.offsetX * E.spp), 0, E.buf.length);
  E.sel = Math.abs(s - eDrag) > 2 * E.spp ? [Math.min(eDrag, s), Math.max(eDrag, s)] : null; drawWave(); info();
});
cv.addEventListener('pointerup', () => { eDrag = null; if (E.sel) E.cur = E.sel[0]; });
cv.addEventListener('wheel', e => {
  if (!E.buf) return; e.preventDefault();
  if (e.ctrlKey || e.metaKey) zoom(e.deltaY > 0 ? 1.25 : 0.8, E.v0 + e.offsetX * E.spp);
  else { E.v0 += (e.deltaX || e.deltaY) * E.spp; clampView(); peaks(); drawWave(); }
}, { passive: false });
$('#escroll').oninput = e => { E.v0 = +e.target.value; peaks(); drawWave(); };
$('#ezin').onclick = () => zoom(0.5); $('#ezout').onclick = () => zoom(2); $('#ezfit').onclick = fit;
$('#ezsel').onclick = () => { if (!E.sel) return toast('Select a region first'); E.spp = Math.max(0.05, (E.sel[1] - E.sel[0]) / cw()); E.v0 = E.sel[0]; clampView(); peaks(); drawWave(); };
const wObs = new ResizeObserver(() => { if (E.buf) { clampView(); peaks(); } drawWave(); }); wObs.observe($('#ewrap'));

function eStop() { if (E.src) { const s = E.src; E.src = null; try { s.stop(); } catch { } } $('#eplay').textContent = 'Play'; drawWave(); }
function ePlay() {
  if (E.src) return eStop(); if (!has()) return; ac.resume();
  const sr = E.buf.sampleRate, [a, b] = E.sel || [E.cur < E.buf.length - 10 ? E.cur : 0, E.buf.length];
  const s = ac.createBufferSource(); s.buffer = E.buf; s.connect(master);
  if (E.loop && E.sel) { s.loop = true; s.loopStart = a / sr; s.loopEnd = b / sr; s.start(0, a / sr); } else s.start(0, a / sr, (b - a) / sr);
  Object.assign(E, { src: s, t0: ac.currentTime, pa: a, pb: b }); $('#eplay').textContent = 'Stop';
  s.onended = () => { if (E.src === s) eStop(); };
}
$('#eplay').onclick = ePlay;
$('#eloop').onclick = e => { E.loop = !E.loop; e.target.setAttribute('aria-pressed', E.loop); };

async function decodeFile(name, ab) {
  try { return await ac.decodeAudioData(ab); } catch { toast('Could not decode audio in ' + name); return null; }
}
$('#eopen').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const b = await decodeFile(f.name, await f.arrayBuffer()); if (b) loadEditor(b, f.name); };
// Put audio into the selected audio slot (or the audio track's first empty one). Returns false if full.
function addAudioClip(buf, name, id) {
  const t = S.tracks[S.sel.t].type === 'audio' ? S.sel.t : S.tracks.findIndex(x => x.type === 'audio');
  const tr = S.tracks[t], s = S.tracks[S.sel.t].type === 'audio' && !tr.clips[S.sel.s] ? S.sel.s : tr.clips.findIndex(x => !x);
  if (s < 0) { toast('The audio track has no empty slot — delete a clip first'); return false; }
  id = id || 'b' + Date.now(); BUFS[id] = buf;
  tr.clips[s] = { kind: 'audio', name, buf: id, bars: Math.max(1, Math.round(buf.duration / (stepDur() * 16))) };
  S.sel = { t, s }; persist(); renderGrid(); toast(`Added to ${tr.name}, scene ${'ABCD'[s]}`); return true;
}
$('#esend').onclick = () => { if (has()) addAudioClip(E.sel ? slice(E.buf, ...E.sel) : clone(E.buf), E.name.replace(/\.[^.]+$/, '') || 'Audio'); };

/* ---------------- Digital Node sample pack ---------------- */
const PACK_URL = 'samples/Digital%20Node/';
const NS = window.native?.samples || (location.protocol !== 'file:' ? {
  list: async () => { const r = await fetch(PACK_URL + 'index.json'); if (!r.ok) throw 0; return r.json(); },
  read: async rel => { const r = await fetch(PACK_URL + rel.split('/').map(encodeURIComponent).join('/')); if (!r.ok) throw 0; return new Uint8Array(await r.arrayBuffer()); },
  open: null
} : null);
const KITS = { 'Digital Node': {
  files: ['Drums/DN_Kick_Grave.wav', 'Drums/DN_Snare_Cathedral.wav', 'Drums/DN_Clap_Veil.wav', 'Drums/DN_Hat_Closed_Static.wav', 'Drums/DN_Hat_Open_Mist.wav', 'Drums/DN_Perc_Bone.wav', 'Drums/DN_Rim_Glass.wav', 'Drums/DN_Perc_Chain.wav'],
  names: ['Grave kick', 'Cathedral snare', 'Veil clap', 'Static hat', 'Mist open hat', 'Bone perc', 'Glass rim', 'Chain perc'] } };
const KB = {};             // track index -> [AudioBuffer per lane] for sample kits
const SP = { items: [], cat: 'All', q: '', cache: {}, src: null, rel: null };
const pretty = n => n.replace(/^DN_/, '').replace(/_(\d+)bpm$/, '').replace(/_/g, ' ');
const bpmOf = n => +((n.match(/_(\d+)bpm$/) || [])[1] || 0);

/* ---- Your own uploaded sample packs (stored in the browser's IndexedDB) ---- */
const USER = {};           // id -> { id, pack, name, type, bytes:ArrayBuffer, sec }
const userRel = id => 'user:' + id;
const IDB = {
  _db: null,
  open() { return this._db || (this._db = new Promise((res, rej) => {
    const r = indexedDB.open('mixbox-samples', 2);
    r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains('s')) db.createObjectStore('s', { keyPath: 'id' }); if (!db.objectStoreNames.contains('arr')) db.createObjectStore('arr', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  })); },
  async _req(store, mode, run) { const db = await this.open(); return new Promise((res, rej) => { const rq = run(db.transaction(store, mode).objectStore(store)); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); }); },
  all(store = 's') { return this._req(store, 'readonly', s => s.getAll()); },
  put(rec, store = 's') { return this._req(store, 'readwrite', s => s.put(rec)); },
  del(id, store = 's') { return this._req(store, 'readwrite', s => s.delete(id)); }
};
const userItem = u => ({ rel: userRel(u.id), folder: u.pack, name: u.name, sec: u.sec, user: true });
async function loadUserSamples() {
  try { (await IDB.all() || []).forEach(u => { USER[u.id] = u; SP.items.push(userItem(u)); }); } catch { }
}
async function addUserFiles(files, pack) {
  pack = ((pack || '').trim()) || 'My Samples';
  let added = 0;
  for (const f of files) {
    try {
      const bytes = await f.arrayBuffer();
      let sec = 0; try { sec = (await ac.decodeAudioData(bytes.slice(0))).duration; }
      catch { toast('Skipped “' + f.name + '” — not audio this app can read'); continue; }
      const rec = { id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), pack, name: f.name.replace(/\.[^.]+$/, ''), type: f.type, bytes, sec };
      await IDB.put(rec); USER[rec.id] = rec; SP.items.push(userItem(rec)); added++;
    } catch { toast('Could not add ' + f.name); }
  }
  if (added) { SP.cat = pack; refreshUserKits(); renderSamples(); toast(added + ' sample' + (added > 1 ? 's' : '') + ' added to “' + pack + '”'); }
}
async function delUser(id) {
  await IDB.del(id); delete USER[id]; delete SP.cache[userRel(id)];
  SP.items = SP.items.filter(i => i.rel !== userRel(id));
  if (SP.cat !== 'All' && !SP.items.some(i => i.folder === SP.cat)) SP.cat = 'All';
  refreshUserKits(); renderSamples();
}
const userPacks = () => [...new Set(Object.values(USER).map(u => u.pack))];
// Each uploaded pack becomes a selectable drum kit (first 8 sounds map to the 8 step lanes).
function refreshUserKits() {
  userPacks().forEach(p => { const its = SP.items.filter(i => i.user && i.folder === p).slice(0, 8); KITS[p] = { user: true, files: its.map(i => i.rel), names: its.map(i => pretty(i.name)) }; });
  Object.keys(KITS).forEach(k => { if (KITS[k].user && !userPacks().includes(k)) delete KITS[k]; });
  const sel = $('#pkit'); if (sel) { const cur = sel.value; sel.innerHTML = '<option value="">Synth drums</option>' + Object.keys(KITS).map(k => `<option${k === cur ? ' selected' : ''}>${esc(k)}</option>`).join(''); }
}

async function sampleBuf(rel) {
  if (SP.cache[rel]) return SP.cache[rel];
  let bytes;
  if (rel.indexOf('user:') === 0) { const u = USER[rel.slice(5)]; if (!u) throw 0; bytes = u.bytes.slice(0); }
  else { const u8 = await NS.read(rel); bytes = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength); }
  return SP.cache[rel] = await ac.decodeAudioData(bytes);
}
async function loadKit(t) {
  const k = KITS[S.tracks[t].kit];
  if (!k) { delete KB[t]; return; }
  try { KB[t] = await Promise.all(k.files.map(sampleBuf)); } catch { delete KB[t]; toast('Could not load the ' + S.tracks[t].kit + ' kit'); }
}
// Clips made from the pack remember the file ("dn:" ids) and reload it on start.
async function loadPackClips() {
  if (!NS) return; let n = 0;
  for (const tr of S.tracks) for (const c of tr.clips) if (c && c.kind === 'audio' && /^dn:/.test(c.buf) && !BUFS[c.buf]) {
    try { BUFS[c.buf] = await sampleBuf(c.buf.slice(3)); n++; } catch { }
  }
  if (n) renderGrid();
}
function stopPreview() { if (SP.src) { try { SP.src.stop(); } catch { } SP.src = null; } SP.rel = null; markPreview(); }
function markPreview() {
  $$('#slist .srow').forEach(r => { const on = r.dataset.rel === SP.rel; r.classList.toggle('on', on); r.querySelector('.sp path').setAttribute('d', on ? 'M7 7h10v10H7z' : 'M8 5v14l11-7z'); });
}
async function preview(rel) {
  if (SP.rel === rel) return stopPreview();
  stopPreview(); ac.resume();
  const b = await sampleBuf(rel), s = ac.createBufferSource(); s.buffer = b; s.connect(master); s.start();
  SP.src = s; SP.rel = rel; markPreview(); s.onended = () => { if (SP.src === s) stopPreview(); };
}
function renderSamples() {
  if (!NS && !SP.items.length) { $('#slist').innerHTML = '<div class="empty">Upload your own audio files above to build a sample pack. The Digital Node pack comes with the desktop app.</div>'; $('#scats').innerHTML = ''; return; }
  const cats = ['All', ...new Set(SP.items.map(i => i.folder))];
  $('#scats').innerHTML = cats.map(c => `<button class="${c === SP.cat ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}${c === 'All' ? '' : ` <small>${SP.items.filter(i => i.folder === c).length}</small>`}</button>`).join('');
  const q = SP.q.toLowerCase(), list = SP.items.filter(i => (SP.cat === 'All' || i.folder === SP.cat) && (!q || (i.folder + ' ' + i.name).toLowerCase().includes(q)));
  $('#slist').innerHTML = list.length ? list.map(i => `<div class="srow${i.user ? ' mine' : ''}" data-rel="${esc(i.rel)}">
    <button class="sp" data-act="play" title="Preview" aria-label="Preview ${esc(pretty(i.name))}"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></button>
    <span class="sn" title="${esc(i.name)}">${esc(pretty(i.name))}</span>
    <span class="tag">${esc(i.folder)}</span>${i.user ? '<span class="tag t2">yours</span>' : (bpmOf(i.name) ? `<span class="tag t2">${bpmOf(i.name)} BPM</span>` : '')}
    <span class="dur">${i.sec ? i.sec.toFixed(1) + ' s' : ''}</span>
    ${i.user ? '' : '<button class="btn" data-act="edit">Edit</button>'}<button class="btn" data-act="session" title="Add to session">+ Session</button>${i.user ? '<button class="btn" data-act="del" title="Delete this sample" aria-label="Delete">✕</button>' : ''}</div>`).join('')
    : `<div class="empty">${SP.items.length ? 'No samples match your search.' : 'The sample pack folder is missing. Reinstall Mixbox Studio to restore it.'}</div>`;
  markPreview();
}
$('#scats').onclick = e => { const b = e.target.closest('[data-cat]'); if (b) { SP.cat = b.dataset.cat; renderSamples(); } };
$('#sq').oninput = e => { SP.q = e.target.value; renderSamples(); };
$('#sfolder').onclick = () => NS?.open ? NS.open() : toast('Available in the desktop app');
if (!NS?.open) $('#sfolder').hidden = true;
$('#sadd').onclick = () => $('#supload').click();
$('#supload').onchange = async e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) await addUserFiles(files, $('#spack').value); };
$('#slist').onclick = async e => {
  const b = e.target.closest('[data-act]'), row = e.target.closest('.srow'); if (!b || !row) return;
  const rel = row.dataset.rel, it = SP.items.find(i => i.rel === rel);
  try {
    if (b.dataset.act === 'play') return preview(rel);
    if (b.dataset.act === 'del') { if (SP.rel === rel) stopPreview(); return delUser(rel.slice(5)); }
    const buf = await sampleBuf(rel);
    if (b.dataset.act === 'edit') { stopPreview(); loadEditor(clone(buf), it.name + '.wav'); return show('editor'); }
    const bpm = bpmOf(it.name);
    if (bpm && S.bpm !== 70 && S.bpm !== 140) { S.bpm = 70; $('#bpm').value = 70; mix(); setTimeout(() => toast('Tempo set to 70 BPM to match Digital Node loops'), 2300); }
    addAudioClip(buf, pretty(it.name), 'dn:' + rel);
  } catch { toast('Could not load ' + it.name); }
};
async function initSamples() {
  if (NS) { try { SP.items = (await NS.list()).items; } catch { SP.items = []; } }
  await loadUserSamples();
  refreshUserKits();
  renderSamples();
  await Promise.all(S.tracks.map((t, i) => t.kit ? loadKit(i) : null));
  loadPackClips();
}

/* ---------------- export ---------------- */
function wav(b) {
  const ch = b.numberOfChannels, len = b.length, sr = b.sampleRate, buf = new ArrayBuffer(44 + len * ch * 2), v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + len * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, len * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => b.getChannelData(c)); let o = 44;
  for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { v.setInt16(o, clamp(data[c][i], -1, 1) * 0x7fff, true); o += 2; }
  return buf;
}
function mp3(b) {
  const ch = Math.min(2, b.numberOfChannels), enc = new lamejs.Mp3Encoder(ch, b.sampleRate, 192), out = [];
  const i16 = d => { const o = new Int16Array(d.length); for (let i = 0; i < d.length; i++) o[i] = clamp(d[i], -1, 1) * 0x7fff; return o; };
  const L = i16(b.getChannelData(0)), Rr = ch > 1 ? i16(b.getChannelData(1)) : null;
  for (let i = 0; i < L.length; i += 1152) { const d = ch > 1 ? enc.encodeBuffer(L.subarray(i, i + 1152), Rr.subarray(i, i + 1152)) : enc.encodeBuffer(L.subarray(i, i + 1152)); if (d.length) out.push(new Uint8Array(d)); }
  const e = enc.flush(); if (e.length) out.push(new Uint8Array(e));
  const n = out.reduce((s, a) => s + a.length, 0), all = new Uint8Array(n); let off = 0; out.forEach(a => { all.set(a, off); off += a.length; });
  return all.buffer;
}
async function saveAs(name, data, filters) {
  if (window.native) { const p = await window.native.save(name, data, filters); if (p) toast('Saved ' + p.split(/[\\/]/).pop()); return; }
  const type = /\.mp3$/.test(name) ? 'audio/mpeg' : /\.wav$/.test(name) ? 'audio/wav' : 'application/json';
  const file = new File([data], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast('Saved ' + name);
}
const base = () => (E.name || 'audio').replace(/\.[^.]+$/, '');
function exportAudio(kind) {
  if (!has()) return; const b = E.sel ? slice(E.buf, ...E.sel) : E.buf;
  if (kind === 'wav') return saveAs(base() + '.wav', wav(b), [{ name: 'WAV audio', extensions: ['wav'] }]);
  if (!window.lamejs) return toast('MP3 encoder missing');
  if (![32000, 44100, 48000, 16000, 22050, 24000, 8000, 11025, 12000].includes(b.sampleRate)) return toast('MP3 needs a standard sample rate; export WAV instead');
  saveAs(base() + '.mp3', mp3(b), [{ name: 'MP3 audio', extensions: ['mp3'] }]);
}
$('#ewav').onclick = () => exportAudio('wav'); $('#emp3').onclick = () => exportAudio('mp3');
function saveProject() {
  const audio = {};
  S.tracks.forEach(t => t.clips.forEach(c => { if (c && c.kind === 'audio' && BUFS[c.buf] && c.buf !== 'demo' && !/^dn:/.test(c.buf)) audio[c.buf] = b64(wav(BUFS[c.buf])); }));
  saveAs('project.mixbox', new TextEncoder().encode(JSON.stringify({ app: 'mixbox', v: 1, project: S, audio })).buffer, [{ name: 'Mixbox project', extensions: ['mixbox'] }]);
}
function b64(ab) { const u = new Uint8Array(ab); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
async function openProject(txt) {
  try {
    const j = JSON.parse(txt); if (!j.project || !Array.isArray(j.project.tracks)) throw 0;
    stop();
    for (const [id, d] of Object.entries(j.audio || {})) { const bin = Uint8Array.from(atob(d), c => c.charCodeAt(0)); BUFS[id] = await ac.decodeAudioData(bin.buffer); }
    const p = j.project; S.bpm = p.bpm; S.swing = p.swing; S.sel = { t: 0, s: 0 };
    p.tracks.slice(0, S.tracks.length).forEach((t, i) => { Object.assign(S.tracks[i], t, { color: COLORS[i] }); });
    $('#bpm').value = S.bpm; $('#swing').value = S.swing; mix(); renderGrid(); renderMixer(); renderPattern(); S.tracks.forEach((t, i) => loadKit(i)); loadPackClips(); toast('Project loaded');
  } catch { toast('That file is not a Mixbox project'); }
}

/* ---------------- master recorder ---------------- */
let recNode = null, recZ = null, recData = [[], []];
$('#rec').onclick = () => {
  ac.resume();
  if (!recNode) {
    recData = [[], []]; recNode = ac.createScriptProcessor(4096, 2, 2); recZ = ac.createGain(); recZ.gain.value = 0;
    recNode.onaudioprocess = e => { for (let c = 0; c < 2; c++) recData[c].push(new Float32Array(e.inputBuffer.getChannelData(c))); };
    comp.connect(recNode); recNode.connect(recZ); recZ.connect(ac.destination);
    $('#rec').classList.add('on'); toast('Recording master output…');
  } else {
    comp.disconnect(recNode); recNode.disconnect(); recZ.disconnect(); recNode = null; $('#rec').classList.remove('on');
    const len = recData[0].reduce((n, a) => n + a.length, 0); if (!len) return;
    const b = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { let o = 0; recData[c].forEach(a => { b.getChannelData(c).set(a, o); o += a.length; }); }
    loadEditor(b, 'Recording ' + new Date().toLocaleTimeString()); show('editor'); toast('Recording opened in the Editor');
  }
};

/* ---------------- media player ---------------- */
const vid = $('#vid'), P = { list: [], i: -1, a: null, b: null, shuffle: false };
const EQF = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const eq = EQF.map((f, i) => filt(i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking', f, 1.1));
const pGain = ac.createGain(), pAn = ac.createAnalyser(); pAn.fftSize = 2048; pAn.smoothingTimeConstant = 0.8;
eq.reduce((a, b) => (a.connect(b), b)); eq[9].connect(pGain); pGain.connect(pAn); pAn.connect(master);
let mSrc = null;
function ensureSrc() { if (!mSrc) { mSrc = ac.createMediaElementSource(vid); mSrc.connect(eq[0]); } }
const PRESETS = { Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'Bass boost': [7, 6, 4, 2, 0, 0, 0, 0, 0, 0], Rock: [5, 4, 2, -1, -2, -1, 2, 4, 5, 5], Pop: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2], Vocal: [-3, -2, -1, 1, 4, 4, 3, 1, 0, -2], Treble: [0, 0, 0, 0, 0, 1, 3, 5, 6, 7] };
$('#peq').innerHTML = EQF.map((f, i) => `<div><input id="eq${i}" type="range" min="-12" max="12" step="0.5" value="0" data-eq="${i}" aria-label="${f} Hz"><span>${f >= 1000 ? f / 1000 + 'k' : f}</span></div>`).join('');
$('#peq').oninput = e => { const i = e.target.dataset.eq; if (i != null) eq[i].gain.value = +e.target.value; };
$('#peqp').onchange = e => PRESETS[e.target.value].forEach((g, i) => { eq[i].gain.value = g; $('#eq' + i).value = g; });

function renderList() {
  $('#plist').innerHTML = P.list.length ? P.list.map((it, i) => `<li class="${i === P.i ? 'on' : ''}" data-i="${i}"><span>${esc(it.name)}</span><small>${it.dur ? fmt(it.dur) : ''}</small><button data-rm="${i}" title="Remove">✕</button></li>`).join('')
    : '<li class="hint">Add or drop audio and video files</li>';
}
function addMedia(files) {
  let first = -1;
  for (const f of files) {
    if (/\.(srt|vtt)$/i.test(f.name)) { f.text().then(addSubs); continue; }
    P.list.push({ name: f.name, url: URL.createObjectURL(f), file: f }); if (first < 0) first = P.list.length - 1;
  }
  renderList(); if (first >= 0 && (P.i < 0 || vid.paused)) loadItem(first, true);
}
function addSubs(txt) {
  const vtt = /^WEBVTT/.test(txt) ? txt : 'WEBVTT\n\n' + txt.replace(/\r/g, '').replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, '$1.$2');
  [...vid.querySelectorAll('track')].forEach(t => t.remove());
  const tr = document.createElement('track'); tr.kind = 'subtitles'; tr.label = 'Subtitles'; tr.default = true; tr.src = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
  vid.append(tr); tr.addEventListener('load', () => { tr.track.mode = 'showing'; }); toast('Subtitles loaded');
}
function loadItem(i, autoplay) {
  if (i < 0 || i >= P.list.length) return;
  P.i = i; P.a = P.b = null; $('#pab').textContent = 'A–B';
  [...vid.querySelectorAll('track')].forEach(t => t.remove());
  vid.src = P.list[i].url; vid.playbackRate = +$('#prate').value; $('#pnow').textContent = P.list[i].name;
  renderList(); if (autoplay) pplay();
}
function pplay() { ensureSrc(); ac.resume(); vid.play().catch(() => { }); }
function pnext(dir = 1) {
  if (!P.list.length) return;
  let i = P.shuffle ? Math.floor(Math.random() * P.list.length) : P.i + dir;
  if (i >= P.list.length) { if ($('#ploop').value !== 'all') return; i = 0; } if (i < 0) i = P.list.length - 1;
  loadItem(i, true);
}
vid.onloadedmetadata = () => { if (P.list[P.i]) { P.list[P.i].dur = vid.duration; renderList(); } };
vid.onended = () => { if ($('#ploop').value === 'one') { vid.currentTime = 0; pplay(); } else pnext(1); };
vid.onplay = () => $('#ppp').textContent = 'Pause'; vid.onpause = () => $('#ppp').textContent = 'Play';
$('#ppp').onclick = () => { if (P.i < 0) return loadItem(0, true); vid.paused ? pplay() : vid.pause(); };
$('#pstop').onclick = () => { vid.pause(); vid.currentTime = 0; };
$('#pnext').onclick = () => pnext(1); $('#pprev').onclick = () => vid.currentTime > 3 ? vid.currentTime = 0 : pnext(-1);
$('#prate').onchange = e => vid.playbackRate = +e.target.value;
$('#pvol').oninput = e => pGain.gain.value = e.target.value ** 2 * 1.1; pGain.gain.value = 0.9 ** 2 * 1.1;
$('#pshuf').onclick = e => { P.shuffle = !P.shuffle; e.target.setAttribute('aria-pressed', P.shuffle); };
$('#pab').onclick = () => {
  if (P.a == null) { P.a = vid.currentTime; $('#pab').textContent = 'A ' + fmt(P.a) + ' → B?'; }
  else if (P.b == null) { if (vid.currentTime <= P.a) return toast('B must be after A'); P.b = vid.currentTime; $('#pab').textContent = `A–B ${fmt(P.a)}–${fmt(P.b)} ✕`; }
  else { P.a = P.b = null; $('#pab').textContent = 'A–B'; }
};
$('#pfull').onclick = () => { $('#stage').requestFullscreen?.().catch(() => toast('Fullscreen unavailable')); };
$('#stage').ondblclick = () => document.fullscreenElement ? document.exitFullscreen() : $('#pfull').click();
let seeking = false;
$('#pseek').addEventListener('input', e => { seeking = true; if (vid.duration) vid.currentTime = e.target.value / 1000 * vid.duration; });
$('#pseek').addEventListener('change', () => seeking = false);
$('#padd').onchange = e => { addMedia([...e.target.files]); e.target.value = ''; };
$('#plist').onclick = e => { const rm = e.target.closest('[data-rm]'); if (rm) { const i = +rm.dataset.rm; P.list.splice(i, 1); if (i === P.i) { vid.removeAttribute('src'); vid.load(); P.i = -1; } else if (i < P.i) P.i--; return renderList(); } const li = e.target.closest('li[data-i]'); if (li) loadItem(+li.dataset.i, true); };
$('#ptoed').onclick = async () => {
  const it = P.list[P.i]; if (!it) return toast('Pick something in the playlist first');
  const ab = it.file ? await it.file.arrayBuffer() : await (await fetch(it.url)).arrayBuffer();
  const b = await decodeFile(it.name, ab); if (b) { loadEditor(b, it.name); show('editor'); }
};
const viz = $('#viz'), vbuf = new Uint8Array(pAn.frequencyBinCount);
function drawViz() {
  const audioOnly = !vid.videoWidth; viz.style.display = audioOnly ? '' : 'none'; if (!audioOnly) return;
  const w = viz.clientWidth, h = viz.clientHeight; if (!w) return;
  if (viz.width !== w) { viz.width = w; viz.height = h; }
  const x = viz.getContext('2d'); x.clearRect(0, 0, w, h); pAn.getByteFrequencyData(vbuf);
  const n = 64, bw = w / n;
  for (let i = 0; i < n; i++) {
    const lo = Math.floor(2 ** (i / n * 9.5)), hi = Math.max(lo + 1, Math.floor(2 ** ((i + 1) / n * 9.5)));
    let m = 0; for (let k = lo; k < hi && k < vbuf.length; k++) m = Math.max(m, vbuf[k]);
    const bh = (m / 255) ** 1.4 * h * 0.8; x.fillStyle = `hsl(${4 + i * 3},90%,${55 + i / 4}%)`; x.fillRect(i * bw + 2, h - bh, bw - 4, bh);
  }
}

/* ---------------- views, keys, files ---------------- */
function show(v) {
  S.view = v; $$('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v)); $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (v === 'pattern') renderPattern(); if (v === 'editor') requestAnimationFrame(() => { if (E.buf && !E.peaks) fit(); else { clampView(); peaks(); drawWave(); } }); if (v === 'session') { renderGrid(); renderFL(); } if (v !== 'samples') stopPreview();
  lastMark = -1; persist();
}
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.v); };
document.addEventListener('keydown', e => {
  const tag = e.target.tagName, typing = (tag === 'INPUT' && !/range|checkbox|button/.test(e.target.type)) || tag === 'TEXTAREA' || tag === 'SELECT';
  if (typing) return;
  const mod = e.ctrlKey || e.metaKey;
  if (e.code === 'Space') { e.preventDefault(); if (S.view === 'editor') ePlay(); else if (S.view === 'player') $('#ppp').click(); else if (S.view === 'samples' && SP.rel) stopPreview(); else (R.playing ? stop() : start()); return; }
  if (S.view === 'editor' && E.buf) {
    const k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? op.redo() : op.undo(); }
    else if (mod && k === 'y') { e.preventDefault(); op.redo(); }
    else if (mod && k === 'x') { e.preventDefault(); op.cut(); }
    else if (mod && k === 'c') { e.preventDefault(); op.copy(); }
    else if (mod && k === 'v') { e.preventDefault(); op.paste(); }
    else if (mod && k === 'a') { e.preventDefault(); E.sel = [0, E.buf.length]; drawWave(); info(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); op.del(); }
    else if (e.key === 'Home') { E.cur = 0; E.sel = null; E.v0 = 0; clampView(); peaks(); drawWave(); info(); }
  }
  if (S.view === 'player') {
    if (e.key === 'ArrowRight') vid.currentTime += 5; else if (e.key === 'ArrowLeft') vid.currentTime -= 5;
    else if (e.key === 'ArrowUp') { $('#pvol').value = Math.min(1, +$('#pvol').value + 0.05); $('#pvol').oninput({ target: $('#pvol') }); }
    else if (e.key === 'ArrowDown') { $('#pvol').value = Math.max(0, +$('#pvol').value - 0.05); $('#pvol').oninput({ target: $('#pvol') }); }
    else if (e.key.toLowerCase() === 'f') $('#pfull').click();
  }
});
let dragN = 0;
addEventListener('dragenter', e => { e.preventDefault(); dragN++; document.body.classList.add('dragging'); });
addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; document.body.classList.remove('dragging'); } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => {
  e.preventDefault(); dragN = 0; document.body.classList.remove('dragging');
  const files = [...e.dataTransfer.files]; if (!files.length) return;
  if (files.some(f => /\.mixbox$/i.test(f.name))) return openProject(await files.find(f => /\.mixbox$/i.test(f.name)).text());
  if (S.view === 'editor') { const f = files[0], b = await decodeFile(f.name, await f.arrayBuffer()); if (b) loadEditor(b, f.name); }
  else { addMedia(files); show('player'); }
});
if (window.native) {
  window.native.on('menu', m => {
    if (m.startsWith('view-')) show(m.slice(5));
    else if (m === 'save-project') saveProject();
    else if (m === 'export-wav') exportAudio('wav');
    else if (m === 'export-mp3') exportAudio('mp3');
  });
  window.native.on('open-file', ({ name, data }) => {
    const f = new File([data], name);
    if (/\.mixbox$/i.test(name)) return f.text().then(openProject);
    addMedia([f]); show('player');
  });
  window.native.on('open-project', openProject);
}

/* ---------------- animation loop ---------------- */
const tbuf = new Float32Array(256), mbuf = new Float32Array(1024);
function level(an, buf) { an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; const db = 20 * Math.log10(Math.sqrt(s / buf.length) + 1e-6); return clamp((db + 54) / 54, 0, 1); }
let lastGrid = '';
function frame() {
  requestAnimationFrame(frame);
  if (R.playing) {
    while (R.q.length && R.q[0][0] <= ac.currentTime) R.ui = R.q.shift()[1];
    if (R.ui >= 0) {
      const bar = Math.floor(R.ui / 16) + 1, beat = Math.floor(R.ui % 16 / 4) + 1, six = R.ui % 4 + 1;
      $('#pos').textContent = `${bar}.${beat}.${six}`;
      const sig = RT.map(r => r.cur + ':' + r.queued).join();
      if (sig !== lastGrid && S.view === 'session') { lastGrid = sig; renderGrid(); }
      RT.forEach((r, i) => {
        if (r.cur < 0) return; const c = S.tracks[i].clips[r.cur]; if (!c) return;
        const el = document.querySelector(`[data-pg="${i}-${r.cur}"]`); if (el) el.style.width = ((R.ui - r.start) % clipLen(c) + 1) / clipLen(c) * 100 + '%';
      });
      if (S.view === 'pattern') { const r = RT[S.sel.t], c = curClip(); markStep(r.cur === S.sel.s && c && R.ui >= r.start ? (R.ui - r.start) % clipLen(c) : -1); }
      if (S.view === 'session') {
        const st = R.ui % 16; $$('#rack .fstep').forEach(b => b.classList.toggle('pl', +b.dataset.s === st));
        const ph = $('#arph');
        if (ph) { if (S.song.on) { const barF = (R.ui / 16) % S.song.len; ph.style.left = (ARLAB + barF * ARBW) + 'px'; ph.style.display = 'block'; } else ph.style.display = 'none'; }
      }
    }
  }
  $('#mm').style.width = level(mAn, mbuf) * 100 + '%';
  if (S.view === 'session') RT.forEach((r, i) => { const m = document.querySelector(`[data-m="${i}"]`); if (m) m.style.width = level(r.n.an, tbuf) * 100 + '%'; });
  if (S.view === 'editor' && E.src) {
    const sr = E.buf.sampleRate; let ph = E.pa + (ac.currentTime - E.t0) * sr;
    if (E.src.loop) ph = E.pa + (ph - E.pa) % (E.pb - E.pa);
    const vis = cw() * E.spp; if (ph > E.v0 + vis || ph < E.v0) { E.v0 = ph - vis * 0.1; clampView(); peaks(); }
    drawWave(ph);
  }
  if (S.view === 'player') {
    if (P.b != null && vid.currentTime >= P.b) vid.currentTime = P.a;
    if (!seeking && vid.duration) $('#pseek').value = vid.currentTime / vid.duration * 1000;
    $('#ptime').textContent = `${fmt(vid.currentTime)} / ${fmt(vid.duration)}`;
    drawViz();
  }
}

/* ---------------- boot ---------------- */
mix(); renderGrid(); renderMixer();
RT.forEach((_, i) => buildFx(i)); renderFL();
loadArr().then(() => renderPlaylist());
loadEditor(clone(BUFS.demo), 'Pluck loop (generated sample)'); E.undo = []; info();
P.list.push({ name: 'Pluck loop (generated sample).wav', url: URL.createObjectURL(new Blob([wav(BUFS.demo)], { type: 'audio/wav' })) }); renderList();
show(['session', 'pattern', 'editor', 'player', 'samples'].includes(S.view) ? S.view : 'session');
initSamples();
requestAnimationFrame(frame);
}
