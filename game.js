// Treasure Rivals 3D — two crews race through 3D worlds (jungle, seashore, volcano, snow, desert) to a buried treasure.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Water } from 'three/addons/objects/Water.js';
import { Sky } from 'three/addons/objects/Sky.js';

// ======================================================================
// Constants & helpers
// ======================================================================
const W = 21, H = 14, TS = 2, WATER_Y = -0.3, MARGIN = 10;
const HALF_W = W * TS / 2, HALF_H = H * TS / 2;
const GR = 0, JG = 1, RV = 2, MT = 3, SD = 4, SEA = 5;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const MODEL_YAW = Math.PI; // the soldier model faces -Z; wrappers use +Z as forward
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rand = n => Math.floor(Math.random() * n);
const pick = a => a[rand(a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const inB = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const K = (x, y) => y * W + x;
const man = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function hr(x, y, s) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16;
  return (n >>> 0) % 10000 / 10000;
}
let seed = 1;
function hash2(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed;
  n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y) => (vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.15) * 2 - 1;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let rng = mulberry(1);
const tileCenter = (tx, ty) => ({ x: (tx - W / 2 + 0.5) * TS, z: (ty - H / 2 + 0.5) * TS });
const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };

const ROLES = [
  { role: 'Leader', icon: '👑' }, { role: 'Climber', icon: '🧗' }, { role: 'Rafter', icon: '🛶' },
  { role: 'Fighter', icon: '⚔️' }, { role: 'Scout', icon: '🔭' },
];
const CREW = [['Kofi', 'Mira', 'Dax', 'Lumi'], ['Ivo', 'Sana', 'Bram', 'Tula']];
const ENEMIES = {
  jungle: [{ name: 'Jungle Bandits', hp: 7 }, { name: 'Poachers', hp: 6 }, { name: 'Smugglers', hp: 7 }, { name: 'Rogue Mercenaries', hp: 8 }],
  seashore: [{ name: 'Pirates', hp: 8 }, { name: 'Beach Bandits', hp: 6 }, { name: 'Smugglers', hp: 7 }, { name: 'Shipwreck Raiders', hp: 7 }],
  volcano: [{ name: 'Fire Cultists', hp: 8 }, { name: 'Ash Bandits', hp: 7 }, { name: 'Obsidian Raiders', hp: 8 }, { name: 'Ember Smugglers', hp: 6 }],
  snow: [{ name: 'Frost Raiders', hp: 7 }, { name: 'Yeti Hunters', hp: 8 }, { name: 'Ice Pirates', hp: 7 }, { name: 'Snow Bandits', hp: 6 }],
  desert: [{ name: 'Sand Bandits', hp: 7 }, { name: 'Tomb Robbers', hp: 7 }, { name: 'Desert Raiders', hp: 8 }, { name: 'Camel Thieves', hp: 6 }],
};
const PLACES = {
  jungle: { river: 'Crocodile River', mount: 'Thunder Peaks', landmark: 'the giant Banyan Tree' },
  seashore: { river: 'Lagoon Channel', mount: 'Sea Cliffs', landmark: 'the Twin Palms' },
  volcano: { river: 'Lava River', mount: 'Ash Peaks', landmark: 'the Skull Rock' },
  snow: { river: 'Icewater River', mount: 'Frost Peaks', landmark: 'the Great Pine' },
  desert: { river: 'Oasis Canal', mount: 'Red Mesas', landmark: 'the Old Obelisk' },
};
// Everything that makes each place look, sound and play differently
const WORLDS = {
  jungle: {
    label: '🌴 Jungle', title: 'the jungle', jg: 0.4, quick: 2, tree: 'jungle', outside: 0.6, fog: 0xb4c8c4, far: 0x223d18, water: 0x1d4a3c,
    rock: [0.40, 0.38, 0.34], bed: [0.28, 0.25, 0.17], rockL: 0.45, grass: { n: 90, h: 0.2, s: 0.5, l: 0.45 }, sky: [0x2f6fd0, 0x8fbfe8],
    storm: { name: '🌧️ Rain', fx: 'rain', fog: 0x7d8c92, near: 25, far: 100, sky: [0x4f5960, 0x7b868c], thunder: true, msg: ['🌧️ A tropical storm rolls in: wet rock and a wild river!', '🌧️ Storm!'] },
    beasts: { tiger: { name: 'Tiger', icon: '🐅', body: 0xe8781e, stripe: 0x0a0605, amt: 1, glow: 0x000000 }, croc: { name: 'Crocodile', icon: '🐊', skin: 0x5f8a3a, glow: 0x000000 } },
    paper: { water: ['#a6bcae', '#b4c8b8'], trees: ['#6f8446', '#7f9250'] },
    intro: '🐅 Tigers prowl and 🐊 crocodiles lurk in the water. Open 📦 crates for useful gear.',
    raft: ['🛶 Raft the {river}!', 'Logs, crates and crocodiles float down the river straight towards you!'],
  },
  seashore: {
    label: '🏝️ Seashore', title: 'the seashore', jg: 0.25, quick: 2, tree: 'palm', outside: 0.6, fog: 0xc4d8e2, far: 0x223d18, water: 0x0c5a78,
    rock: [0.62, 0.52, 0.42], bed: [0.28, 0.25, 0.17], rockL: 0.5, grass: { n: 55, h: 0.2, s: 0.5, l: 0.55 }, sky: [0x2f6fd0, 0x8fbfe8],
    storm: { name: '🌧️ Rain', fx: 'rain', fog: 0x7d8c92, near: 25, far: 100, sky: [0x4f5960, 0x7b868c], thunder: true, msg: ['🌧️ A tropical storm rolls in: wet rock and a wild river!', '🌧️ Storm!'] },
    beasts: { tiger: { name: 'Tiger', icon: '🐅', body: 0xe8781e, stripe: 0x0a0605, amt: 1, glow: 0x000000 }, croc: { name: 'Crocodile', icon: '🐊', skin: 0x5f8a3a, glow: 0x000000 } },
    paper: { water: ['#a6bcae', '#b4c8b8'], trees: ['#6f8446', '#7f9250'] },
    intro: '🐅 Tigers prowl and 🐊 crocodiles lurk in the water. Open 📦 crates for useful gear.',
    raft: ['🛶 Raft the {river}!', 'Logs, crocodiles and leaping piranhas float down the river towards you!'],
  },
  volcano: {
    label: '🌋 Volcano', title: 'the volcano', jg: 0.3, quick: 2, tree: 'dead', outside: 0.25, fog: 0x8a6f66, far: 0x2a2220, water: 0xff5a10,
    rock: [0.17, 0.16, 0.16], bed: [0.12, 0.08, 0.06], rockL: 0.2, grass: { n: 14, h: 0.06, s: 0.25, l: 0.25 }, sky: [0x5a3a3e, 0xb0755a],
    storm: { name: '🌋 Ash storm', fx: 'ash', fog: 0x4a3f3c, near: 18, far: 85, sky: [0x2e2626, 0x5a4a46], thunder: true, msg: ['🌋 Ash rains from the sky: the lava river runs wild!', '🌋 Ash storm!'] },
    beasts: { tiger: { name: 'Lava Panther', icon: '🐆', body: 0x1e1716, stripe: 0xff6a10, amt: 1, glow: 0xff4a00 }, croc: { name: 'Fire Salamander', icon: '🦎', skin: 0xc8401a, glow: 0x5a1400 } },
    paper: { water: ['#e0843a', '#f2a65a'], trees: ['#6e5a4a', '#857060'] },
    intro: '🐆 Lava panthers prowl and 🦎 fire salamanders swim in the lava. The volcano erupts every few rounds!',
    raft: ['🔥 Ride the stone raft down the {river}!', 'Burning rocks, crates and fire salamanders drift down the lava straight towards you!'],
  },
  snow: {
    label: '🏔️ Snowy Pass', title: 'the snowy pass', jg: 0.35, quick: 1, tree: 'pine', outside: 0.5, fog: 0xd6e0ea, far: 0xdfe6ee, water: 0x3d6f86,
    rock: [0.50, 0.53, 0.58], bed: [0.30, 0.34, 0.38], rockL: 0.55, grass: { n: 0, h: 0.3, s: 0.1, l: 0.9 }, sky: [0x4f86d8, 0xcfe0ee],
    storm: { name: '❄️ Blizzard', fx: 'snow', fog: 0xdfe6ee, near: 8, far: 60, sky: [0x9aa7b2, 0xc9d3dc], slow: true, msg: ['❄️ A blizzard howls over the pass: everyone moves 1 step less!', '❄️ Blizzard!'] },
    beasts: { tiger: { name: 'Snow Leopard', icon: '🐆', body: 0xe9e6df, stripe: 0x4a4a50, amt: 0.85, glow: 0x000000 }, croc: { name: 'Ice Croc', icon: '🐊', skin: 0x8aa3b0, glow: 0x000000 } },
    paper: { water: ['#bcd3e0', '#d4e4ee'], trees: ['#3f6a4a', '#527a5a'] },
    intro: '🐆 Snow leopards hunt in the pines and 🐊 ice crocs lurk in the freezing river. Watch out for blizzards!',
    raft: ['🧊 Raft the {river}!', 'Ice blocks, crates and ice crocs float down the freezing river towards you!'],
  },
  desert: {
    label: '🏜️ Desert', title: 'the desert', jg: 0.25, quick: 4, tree: 'cactus', outside: 0.15, fog: 0xe2cfa6, far: 0xc9a36a, water: 0x1a8a86,
    rock: [0.66, 0.42, 0.27], bed: [0.42, 0.34, 0.22], rockL: 0.55, grass: { n: 22, h: 0.12, s: 0.45, l: 0.55 }, sky: [0x3c7fd6, 0xd8c9a0],
    storm: { name: '🌪️ Sandstorm', fx: 'sand', fog: 0xc8a66a, near: 10, far: 70, sky: [0xb08a5a, 0xd0b080], slow: true, msg: ['🌪️ A sandstorm sweeps the dunes: everyone moves 1 step less!', '🌪️ Sandstorm!'] },
    beasts: { tiger: { name: 'Desert Lion', icon: '🦁', body: 0xc89a5a, stripe: 0xc89a5a, amt: 0, glow: 0x000000 }, croc: { name: 'Nile Croc', icon: '🐊', skin: 0x7a7a42, glow: 0x000000 } },
    paper: { water: ['#8fc4b8', '#a8d4c8'], trees: ['#7a8a4a', '#8a9a5a'] },
    intro: '🦁 Desert lions roam the dunes and 🐊 crocs guard the oasis. Beware the quicksand!',
    raft: ['🛶 Raft the {river}!', 'Logs, crates and crocodiles float down the oasis canal towards you!'],
  },
};
const WD = () => WORLDS[world ? world.setting : setting];
const _emoji = {};
const emojiMat = e => _emoji[e] || (_emoji[e] = new THREE.SpriteMaterial({ map: emojiTex(e), transparent: true, depthTest: false }));
const TEAM_COLORS = [0xe0473c, 0x3b7be0];

let setting = 'jungle', mode = 'ai';
let world = null;   // terrain + scenery for the current map
let game = null;    // turn/game state

// ======================================================================
// Sound: everything is synthesised with WebAudio (no audio files needed)
// ======================================================================
const SFX = (() => {
  let ctx = null, master = null, sfx = null, ambBus = null, NB = null;
  let muted = localStorage.getItem('tr_muted') === '1';
  let vol = +(localStorage.getItem('tr_vol') ?? 0.7);
  let amb = null, ambKey = '', drumTimer = null, birdTimer = null;
  const now = () => ctx.currentTime;
  function init() {
    if (ctx) { if (ctx.state !== 'running') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : vol; master.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.gain.value = 0.9; sfx.connect(master);
    ambBus = ctx.createGain(); ambBus.gain.value = 0.32; ambBus.connect(master);
    NB = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const env = (g, t, a, dur, v) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); };
  function tone({ type = 'sine', f0 = 440, f1 = null, dur = 0.2, v = 0.3, a = 0.01, delay = 0, out = sfx, filter = null, vib = 0 }) {
    if (!ctx) return;
    const t = now() + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vib; lg.gain.value = f0 * 0.04; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur); }
    env(g, t, a, dur, v);
    let node = o;
    if (filter) { const f = ctx.createBiquadFilter(); f.type = filter.type; f.frequency.value = filter.f; f.Q.value = filter.q || 1; o.connect(f); node = f; }
    node.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ dur = 0.2, v = 0.3, type = 'lowpass', f0 = 1000, f1 = null, q = 1, a = 0.005, delay = 0, out = sfx }) {
    if (!ctx) return;
    const t = now() + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = NB; s.loop = true;
    f.type = type; f.frequency.setValueAtTime(f0, t); f.Q.value = q;
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, a, dur, v);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  const SOUNDS = {
    click: () => tone({ f0: 1300, dur: 0.04, v: 0.12 }),
    dice: () => { for (let i = 0; i < 7; i++) noise({ dur: 0.04, v: 0.35, type: 'bandpass', f0: 2500 + Math.random() * 2500, q: 3, delay: i * 0.07 + Math.random() * 0.03 }); },
    growl: () => {
      tone({ type: 'sawtooth', f0: 85, f1: 60, dur: 1.3, v: 0.35, a: 0.15, filter: { type: 'lowpass', f: 420 }, vib: 23 });
      noise({ dur: 1.1, v: 0.18, type: 'bandpass', f0: 350, f1: 220, q: 2, a: 0.15 });
    },
    snarl: () => tone({ type: 'sawtooth', f0: 110, f1: 75, dur: 0.6, v: 0.18, a: 0.08, filter: { type: 'lowpass', f: 500 }, vib: 30 }),
    snap: () => { noise({ dur: 0.09, v: 0.6, type: 'highpass', f0: 1800 }); tone({ f0: 140, f1: 40, dur: 0.2, v: 0.5 }); },
    splash: () => noise({ dur: 0.8, v: 0.4, type: 'lowpass', f0: 2600, f1: 250, a: 0.01 }),
    wave: () => noise({ dur: 2.2, v: 0.35, type: 'lowpass', f0: 500, f1: 1600, a: 0.8 }),
    creak: () => tone({ type: 'sawtooth', f0: 190, f1: 120, dur: 0.7, v: 0.16, filter: { type: 'bandpass', f: 900, q: 9 }, vib: 13 }),
    crack: () => { noise({ dur: 0.35, v: 0.6, type: 'lowpass', f0: 3000, f1: 400 }); for (let i = 0; i < 4; i++) noise({ dur: 0.03, v: 0.5, type: 'highpass', f0: 2500, delay: 0.05 + i * 0.06 }); },
    rocks: () => { for (let i = 0; i < 6; i++) noise({ dur: 0.12, v: 0.3, type: 'lowpass', f0: 600 + Math.random() * 600, delay: i * 0.09 }); },
    hit: () => { noise({ dur: 0.12, v: 0.45, type: 'lowpass', f0: 1600 }); tone({ f0: 160, f1: 55, dur: 0.15, v: 0.45 }); },
    block: () => { tone({ type: 'triangle', f0: 950, dur: 0.12, v: 0.25 }); tone({ type: 'triangle', f0: 1430, dur: 0.1, v: 0.15, delay: 0.01 }); },
    clang: () => { tone({ type: 'square', f0: 1500, f1: 900, dur: 0.25, v: 0.15 }); noise({ dur: 0.1, v: 0.4, type: 'highpass', f0: 3000 }); },
    sink: () => { for (let i = 0; i < 5; i++) tone({ f0: 180 + Math.random() * 80, f1: 90, dur: 0.18, v: 0.2, delay: i * 0.2 }); },
    coin: () => { for (let i = 0; i < 10; i++) tone({ f0: 1700 + Math.random() * 1200, dur: 0.18, v: 0.12, delay: i * 0.06 }); },
    piece: () => [660, 880, 1320, 1760].forEach((f, i) => tone({ type: 'sine', f0: f, dur: 0.25, v: 0.2, delay: i * 0.1 })),
    item: () => { tone({ type: 'square', f0: 523, dur: 0.1, v: 0.1 }); tone({ type: 'square', f0: 784, dur: 0.18, v: 0.1, delay: 0.1 }); },
    good: () => { tone({ type: 'triangle', f0: 523, dur: 0.15, v: 0.25 }); tone({ type: 'triangle', f0: 784, dur: 0.3, v: 0.25, delay: 0.12 }); },
    bad: () => { tone({ type: 'square', f0: 260, f1: 150, dur: 0.4, v: 0.12 }); },
    drum: () => { tone({ f0: 150, f1: 45, dur: 0.25, v: 0.55 }); noise({ dur: 0.05, v: 0.2, type: 'lowpass', f0: 900 }); },
    thunder: () => noise({ dur: 2.5, v: 0.5, type: 'lowpass', f0: 300, f1: 60, a: 0.05 }),
    owl: () => { tone({ f0: 420, f1: 380, dur: 0.35, v: 0.12 }); tone({ f0: 400, f1: 360, dur: 0.6, v: 0.12, delay: 0.5 }); },
    win: () => {
      [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.3, v: 0.25, delay: i * 0.16 }));
      [523, 659, 784].forEach(f => tone({ type: 'triangle', f0: f * 2, dur: 1.4, v: 0.12, delay: 0.7, a: 0.05 }));
    },
    lose: () => [392, 349, 311, 262].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.4, v: 0.2, delay: i * 0.22 })),
  };
  function play(name) { if (!ctx || muted) return; try { SOUNDS[name] && SOUNDS[name](); } catch (e) { /* ignore */ } }
  function stopAmb() {
    if (amb) { const a = amb; a.g.gain.setTargetAtTime(0.0001, now(), 0.4); setTimeout(() => a.nodes.forEach(n => { try { n.stop(); } catch (e) { } }), 1500); amb = null; }
    clearTimeout(birdTimer);
  }
  function ambience(setting, weather) {
    if (!ctx) return;
    const key = setting + weather;
    if (key === ambKey && amb) return;
    ambKey = key; stopAmb();
    const g = ctx.createGain(); g.gain.value = 0.0001; g.connect(ambBus); g.gain.setTargetAtTime(1, now(), 0.8);
    const nodes = [];
    const bed = (type, f, q, v) => {
      const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), gg = ctx.createGain();
      s.buffer = NB; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; gg.gain.value = v;
      s.connect(fl); fl.connect(gg); gg.connect(g); s.start(); nodes.push(s);
      return gg;
    };
    const gusty = (f, q, v, rate, depth) => {
      const wv = bed('bandpass', f, q, v);
      const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = rate; lg.gain.value = depth; l.connect(lg); lg.connect(wv.gain); l.start(); nodes.push(l);
    };
    if (setting === 'seashore') {
      const wv = bed('lowpass', 700, 0.7, 0.5);
      const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 0.12; lg.gain.value = 0.35; l.connect(lg); lg.connect(wv.gain); l.start(); nodes.push(l);
    } else if (setting === 'volcano') { bed('lowpass', 110, 0.8, 0.9); gusty(500, 0.6, 0.12, 0.09, 0.08); }
    else if (setting === 'snow') gusty(650, 0.5, 0.3, 0.11, 0.25);
    else if (setting === 'desert') gusty(900, 0.4, 0.14, 0.07, 0.12);
    else bed('bandpass', 1800, 0.4, 0.12);
    if (weather === 'rain') {
      if (setting === 'snow') gusty(420, 0.5, 0.6, 0.2, 0.4);
      else if (setting === 'desert') gusty(1100, 0.4, 0.5, 0.15, 0.35);
      else bed('highpass', 1400, 0.5, setting === 'volcano' ? 0.2 : 0.5);
    }
    if (weather === 'night') {
      const o = ctx.createOscillator(), og = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
      o.frequency.value = 4600; og.gain.value = 0.012; l.frequency.value = 28; lg.gain.value = 0.012;
      l.connect(lg); lg.connect(og.gain); o.connect(og); og.connect(g); o.start(); l.start(); nodes.push(o, l);
    }
    amb = { g, nodes };
    const birds = () => {
      if (!amb || muted) { birdTimer = setTimeout(birds, 3000); return; }
      if (weather === 'night') { if (Math.random() < 0.4) play('owl'); }
      else if (weather !== 'rain' && (setting === 'jungle' || setting === 'seashore' || (setting === 'desert' && Math.random() < 0.25))) {
        const f = setting === 'seashore' ? 1400 + Math.random() * 600 : 2200 + Math.random() * 1500;
        const n = 2 + rand(3);
        for (let i = 0; i < n; i++) tone({ f0: f, f1: f * (1.2 + Math.random() * 0.4), dur: 0.09, v: 0.05, delay: i * 0.13, out: ambBus });
      }
      birdTimer = setTimeout(birds, 1500 + Math.random() * 3500);
    };
    birdTimer = setTimeout(birds, 1200);
  }
  function drums(on) {
    clearInterval(drumTimer); drumTimer = null;
    if (!on) return;
    let i = 0;
    drumTimer = setInterval(() => { if (i % 4 !== 3 || Math.random() < 0.5) play('drum'); i++; }, 330);
  }
  function setVolume(v) { vol = v; localStorage.setItem('tr_vol', v); if (master && !muted) master.gain.setTargetAtTime(v, now(), 0.05); }
  function toggleMute() {
    muted = !muted; localStorage.setItem('tr_muted', muted ? '1' : '0');
    if (master) master.gain.setTargetAtTime(muted ? 0 : vol, now(), 0.05);
    return muted;
  }
  return { init, play, ambience, drums, setVolume, toggleMute, get muted() { return muted; }, get volume() { return vol; } };
})();


// ======================================================================
// Map generation (left half mirrored so both crews face the same adventures)
// ======================================================================
function genMap(st) {
  const m = Array.from({ length: H }, () => Array(W).fill(GR));
  const C = Math.floor(W / 2), shore = st === 'seashore';
  for (let y = 0; y < H; y++) for (let x = 0; x < C; x++) {
    const r = Math.random();
    if (shore) m[y][x] = y >= H - 6 ? (r < 0.15 ? JG : SD) : (r < 0.25 ? JG : GR);
    else m[y][x] = r < WORLDS[st].jg ? JG : GR;
  }
  let rx = 2 + rand(2), mx = 6 + rand(2);
  for (let y = 0; y < H; y++) {
    m[y][rx] = RV; m[y][rx + 1] = RV; m[y][mx] = MT; m[y][mx + 1] = MT;
    if (Math.random() < 0.35) rx = clamp(rx + (Math.random() < 0.5 ? -1 : 1), 2, 3);
    if (Math.random() < 0.35) mx = clamp(mx + (Math.random() < 0.5 ? -1 : 1), 6, 7);
  }
  for (let y = 0; y < H; y++) m[y][C] = shore && y >= H - 6 ? SD : (Math.random() < 0.3 ? JG : GR);
  if (shore) for (let x = 0; x <= C; x++) {
    m[H - 1][x] = SEA; m[H - 2][x] = SEA;
    if (Math.random() < 0.45) m[H - 3][x] = SEA;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < C; x++) m[y][W - 1 - x] = m[y][x];
  const maxY = shore ? H - 5 : H - 2;
  const ty = 1 + rand(maxY);
  m[ty][C] = shore && ty >= H - 6 ? SD : GR;
  const ly = ty > 1 ? ty - 1 : ty + 1;
  m[ly][C] = GR;
  // start row far from the treasure row (pick among the farthest rows, so this can never loop forever)
  const rows = Array.from({ length: maxY }, (_, i) => i + 1), far = Math.max(...rows.map(y => Math.abs(y - ty)));
  const okRows = rows.filter(y => Math.abs(y - ty) >= Math.min(5, far));
  const sy = okRows[rand(okRows.length)];
  m[sy][0] = GR; m[sy][W - 1] = GR; m[sy][1] = m[sy][1] === RV ? RV : GR; m[sy][W - 2] = m[sy][1];
  // --- features on the left half, mirrored to the right ---
  const taken = new Set([K(C, ty), K(C, ly), K(0, sy), K(1, sy)]);
  const free = (x, y) => y >= 0 && y < H && ![RV, MT, SEA].includes(m[y][x]) && !taken.has(K(x, y));
  const place = (cols, ok = () => true) => {
    for (let k = 0; k < 400; k++) { const x = pick(cols), y = rand(maxY + 1); if (free(x, y) && ok(y)) { taken.add(K(x, y)); return { x, y }; } }
    return null;
  };
  const mir = p => ({ x: W - 1 - p.x, y: p.y });
  const brRows = [];
  for (let k = 0; k < 300 && brRows.length < 3; k++) {
    const y = 1 + rand(maxY - 1);
    if (y !== sy && brRows.every(r => Math.abs(r - y) >= 3)) brRows.push(y);
  }
  brRows.sort((a, b) => a - b);
  const br = brRows[0];
  const sh1 = place([5], y => Math.abs(y - br) > 1), sh2 = place([9], y => Math.abs(y - ty) >= 3);
  const shrines = [sh1, sh2].filter(Boolean);
  shrines.forEach(p => { m[p.y][p.x] = GR; });
  const crates = [], quicksand = [];
  for (let i = 0; i < isleRule('crates', 3); i++) { const p = place([1, 2, 3, 4, 5, 6, 7, 8, 9]); if (p) crates.push(p); }
  for (let i = 0; i < WORLDS[st].quick; i++) { const p = place([1, 4, 5, 8, 9], y => m[y] && true); if (p && m[p.y][p.x] !== JG) quicksand.push(p); }
  const bridges = new Set();
  for (const r of brRows) for (let x = 0; x < C; x++) if (m[r][x] === RV) { bridges.add(K(x, r)); bridges.add(K(W - 1 - x, r)); }
  const off = () => rand(5) - 2, off1 = () => rand(3) - 1;
  const hint1 = { x: clamp(C + off(), 0, W - 1), y: clamp(ty + off(), 0, maxY) };
  const hint2 = { x: clamp(C + off1(), 0, W - 1), y: clamp(ty + off1(), 0, maxY) };
  return {
    map: m, treasure: { x: C, y: ty }, landmark: { x: C, y: ly }, starts: [{ x: 0, y: sy }, { x: W - 1, y: sy }],
    shrines: [...shrines, ...shrines.map(mir)], crates: [...crates, ...crates.map(mir)], quicksand: [...quicksand, ...quicksand.map(mir)],
    bridges, bridgeRows: brRows, hint1, hint2,
  };
}

function buildField(map, t) {
  const f = new Array(W * H).fill(Infinity);
  f[K(t.x, t.y)] = 0;
  const pq = [[0, t.x, t.y]];
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0]);
    const [d, cx, cy] = pq.shift();
    if (d > f[K(cx, cy)]) continue;
    const ct = map[cy][cx];
    const cost = ct === JG || ct === RV || ct === MT ? 2 : 1;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (!inB(nx, ny) || map[ny][nx] === SEA) continue;
      if (d + cost < f[K(nx, ny)]) { f[K(nx, ny)] = d + cost; pq.push([d + cost, nx, ny]); }
    }
  }
  return f;
}

// ======================================================================
// Renderer, camera, sky, light, water
// ======================================================================
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.7;
$('view').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 3000);
camera.position.set(0, 24, 30);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = 1.36;
controls.minDistance = 2.5;
controls.maxDistance = 75;

const sunDir = new V3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 40), THREE.MathUtils.degToRad(155));
let envTex = null;
const sky = new Sky();
sky.scale.setScalar(2000);
Object.assign(sky.material.uniforms.turbidity, { value: 4.5 });
sky.material.uniforms.rayleigh.value = 1.3;
sky.material.uniforms.mieCoefficient.value = 0.004;
sky.material.uniforms.mieDirectionalG.value = 0.85;
sky.material.uniforms.sunPosition.value.copy(sunDir);
{
  const pm = new THREE.PMREMGenerator(renderer);
  const skyScene = new THREE.Scene(); skyScene.add(sky);
  envTex = pm.fromScene(skyScene).texture;
  scene.environment = envTex;
  scene.add(sky);
}
const hemi = new THREE.HemisphereLight(0xdcefff, 0x3b3420, 0.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
sun.position.copy(sunDir).multiplyScalar(70);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 30, bottom: -30, near: 10, far: 160 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
scene.fog = new THREE.Fog(0xbfd2d6, 55, 160);

const waterNormals = new THREE.TextureLoader().load('assets/waternormals.jpg', t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
const water = new Water(new THREE.PlaneGeometry(3000, 3000), {
  textureWidth: 512, textureHeight: 512, waterNormals, sunDirection: sunDir.clone(), sunColor: 0xffffff,
  waterColor: 0x1f4f45, distortionScale: 2.2, fog: true,
});
water.rotation.x = -Math.PI / 2;
water.position.y = WATER_Y;
water.material.uniforms.size.value = 6;
scene.add(water);

// Distant jungle floor: a frame of planes around the terrain (leaves the rivers inside visible)
const farGround = new THREE.Group();
{
  const mat = new THREE.MeshStandardMaterial({ color: 0x223d18, roughness: 1 });
  const ix = HALF_W + MARGIN - 0.5, iz = HALF_H + MARGIN - 0.5, B = 1500;
  for (const [w, d, x, z] of [[2 * B, B, 0, -iz - B / 2], [2 * B, B, 0, iz + B / 2], [B, 2 * iz, -ix - B / 2, 0], [B, 2 * iz, ix + B / 2, 0]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat);
    m.position.set(x, 0.25, z); farGround.add(m);
  }
}
scene.add(farGround);


function placeHud() {
  // keep the goal hint and the side panel just below the top bar, however many rows the bar wraps onto
  const top = document.getElementById('top'); if (!top || !top.offsetParent) return;
  const b = top.getBoundingClientRect().bottom;
  const gc = document.getElementById('goalChip'), side = document.getElementById('side');
  if (innerWidth > 760) gc.style.top = (b + 6) + 'px'; else gc.style.top = '';
  side.style.top = (b + (innerWidth > 760 && gc.textContent ? 50 : 8)) + 'px';
  side.style.maxHeight = `calc(100vh - ${b + 60}px)`;
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  placeHud();
});

// ======================================================================
// Procedural textures
// ======================================================================
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
const R0 = mulberry(77);
const leafTex = canvasTex(256, 256, (g, s) => {
  for (let i = 0; i < 22; i++) {
    const x = s * (0.18 + R0() * 0.64), y = s * (0.18 + R0() * 0.64), a = R0() * Math.PI * 2;
    const L = s * (0.17 + R0() * 0.12), w = L * 0.4;
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `hsl(${85 + R0() * 25},${30 + R0() * 20}%,${55 + R0() * 30}%)`;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w, L * 0.45, 0, L); g.quadraticCurveTo(-w, L * 0.45, 0, 0); g.fill();
    g.strokeStyle = 'rgba(255,255,230,.35)'; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, L * 0.95); g.stroke();
    g.restore();
  }
});
const frondTex = canvasTex(512, 128, (g, w, h) => {
  g.strokeStyle = '#d9d2a0'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  for (let x = 14; x < w - 8; x += 9) {
    const len = (h / 2 - 4) * Math.sin(Math.PI * (0.15 + 0.85 * x / w)) * (0.8 + R0() * 0.2);
    for (const sgn of [-1, 1]) {
      g.strokeStyle = `hsl(${80 + R0() * 25},40%,${60 + R0() * 25}%)`; g.lineWidth = 6;
      g.beginPath(); g.moveTo(x, h / 2); g.quadraticCurveTo(x + 10, h / 2 + sgn * len * 0.5, x + 18, h / 2 + sgn * len); g.stroke();
    }
  }
});
const barkTex = canvasTex(128, 256, (g, w, h) => {
  g.fillStyle = '#9a8a74'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${40 + R0() * 60},${30 + R0() * 40},${20 + R0() * 30},${0.15 + R0() * 0.3})`;
    g.fillRect(R0() * w, R0() * h, 2 + R0() * 5, 10 + R0() * 60);
  }
}, true);
const palmBarkTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#a08a6a'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) {
    g.fillStyle = 'rgba(60,40,20,.45)'; g.fillRect(0, y, w, 4);
    g.fillStyle = 'rgba(255,240,200,.15)'; g.fillRect(0, y + 5, w, 3);
  }
}, true);
const detailTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const v = 150 + R0() * 105 | 0;
    g.fillStyle = `rgba(${v},${v},${v},.55)`;
    g.beginPath(); g.arc(R0() * w, R0() * h, 0.6 + R0() * 2.6, 0, 7); g.fill();
  }
}, true);
const woodTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#8a5a2e'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(50,25,10,${0.2 + R0() * 0.3})`; g.lineWidth = 1 + R0() * 2; const y = R0() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w / 3, y + 4, w * 2 / 3, y - 4, w, y + 2); g.stroke(); }
}, true);

const MAT = {
  leaf: new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 }),
  frond: new THREE.MeshStandardMaterial({ map: frondTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 }),
  bark: new THREE.MeshStandardMaterial({ map: barkTex, color: 0x8b7b66, roughness: 1 }),
  palm: new THREE.MeshStandardMaterial({ map: palmBarkTex, color: 0xb6a07c, roughness: 1 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x8a8378, roughness: 0.95, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 }),
  coconut: new THREE.MeshStandardMaterial({ color: 0x5a3c1c, roughness: 0.8 }),
  pine: new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }),
  cactus: new THREE.MeshStandardMaterial({ color: 0x4f7a3a, roughness: 0.8 }),
  ember: new THREE.MeshStandardMaterial({ color: 0x2a1a14, emissive: 0xff4a10, emissiveIntensity: 0.9, roughness: 0.9, flatShading: true }),
  basalt: new THREE.MeshStandardMaterial({ color: 0x2a2424, emissive: 0x401000, roughness: 0.9, flatShading: true }),
  ice: new THREE.MeshStandardMaterial({ color: 0xcfeaf5, roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.9 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xc9a77a, roughness: 0.95, flatShading: true }),
};
const leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: 0.45 });
const frondDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: frondTex, alphaTest: 0.4 });
const wind = { value: 0 };
const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
grassMat.onBeforeCompile = sh => {
  sh.uniforms.uTime = wind;
  sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec4 wp0 = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float hh = uv.y * uv.y;
    transformed.x += sin(uTime * 1.7 + wp0.x * 0.6 + wp0.z * 0.4) * 0.12 * hh;
    transformed.z += cos(uTime * 1.3 + wp0.x * 0.3) * 0.06 * hh;`);
};

// Lava (volcano world): a glowing, slowly flowing plane that replaces the water
const lavaTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#d23a06'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const x = R0() * w, y = R0() * h, r = 4 + R0() * 22;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const hot = R0() < 0.5;
    gr.addColorStop(0, hot ? 'rgba(255,214,90,.9)' : 'rgba(60,14,6,.75)'); gr.addColorStop(1, hot ? 'rgba(255,140,20,0)' : 'rgba(40,10,4,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
}, true);
lavaTex.repeat.set(60, 60);
const lava = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x3a0c02, emissive: 0xffffff, emissiveMap: lavaTex, emissiveIntensity: 1.1, roughness: 0.6 }));
lava.position.y = WATER_Y; lava.visible = false; scene.add(lava);
// a smoking volcano on the horizon
const VOLC = { x: -55, z: -185, top: 50 };
const volcanoFx = new THREE.Group(); volcanoFx.visible = false; scene.add(volcanoFx);
{
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(10, 60, 50, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0x3e2e2c, roughness: 1, flatShading: true, fog: false }));
  const p = cone.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + Math.sin(a * 5) * 0.06 + Math.sin(a * 13) * 0.03; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  cone.geometry.computeVertexNormals();
  cone.position.set(VOLC.x, VOLC.top - 25, VOLC.z); volcanoFx.add(cone);
  const crater = new THREE.Mesh(new THREE.CircleGeometry(10, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff6a10, fog: false }));
  crater.position.set(VOLC.x, VOLC.top - 0.2, VOLC.z); volcanoFx.add(crater);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTexEarly(), color: 0xff7a20, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  halo.position.set(VOLC.x, VOLC.top + 3, VOLC.z); halo.scale.set(46, 26, 1); volcanoFx.add(halo); volcanoFx.userData.halo = halo;
  const glow = new THREE.PointLight(0xff4a10, 60, 160, 1.4); glow.position.set(VOLC.x, VOLC.top + 6, VOLC.z + 10); volcanoFx.add(glow);
  volcanoFx.userData.smoke = [];
  for (let i = 0; i < 14; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTexEarly(), color: 0x4a3c3a, transparent: true, depthWrite: false, opacity: 0.7, fog: false }));
    sp.userData.t = i / 14; volcanoFx.add(sp); volcanoFx.userData.smoke.push(sp);
  }
}
function cloudTexEarly() {
  return cloudTexEarly.t || (cloudTexEarly.t = canvasTex(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w);
  }));
}
function updateWorldFx(dt) {
  if (!volcanoFx.visible) return;
  lavaTex.offset.x += dt * 0.012; lavaTex.offset.y += dt * 0.006;
  lava.material.emissiveIntensity = 1.05 + Math.sin(performance.now() / 600) * 0.12;
  volcanoFx.userData.halo.material.opacity = 0.55 + Math.sin(performance.now() / 400) * 0.15;
  for (const sp of volcanoFx.userData.smoke) {
    sp.userData.t = (sp.userData.t + dt * 0.035) % 1;
    const t = sp.userData.t;
    sp.position.set(VOLC.x + Math.sin(t * 5 + sp.id) * 5 + t * 40, VOLC.top + 4 + t * 70, VOLC.z + t * 12);
    sp.scale.setScalar(14 + t * 55);
    sp.material.opacity = 0.75 * (1 - t);
  }
}

// Geometries
const GEO = {
  leaf: new THREE.PlaneGeometry(1, 1),
  trunk: new THREE.CylinderGeometry(0.07, 0.16, 1, 8, 1).translate(0, 0.5, 0),
  palmSeg: new THREE.CylinderGeometry(0.1, 0.12, 1, 8, 1).translate(0, 0.5, 0),
  coconut: new THREE.SphereGeometry(0.09, 8, 6),
  cone: new THREE.ConeGeometry(1, 1.5, 8).translate(0, 0.75, 0),
  cact: new THREE.CylinderGeometry(0.16, 0.18, 1, 9).translate(0, 0.5, 0),
};
{ // drooping palm frond: length along +X
  const g = new THREE.PlaneGeometry(2.6, 0.75, 12, 1).rotateX(-Math.PI / 2).translate(1.3, 0, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, 0.35 * x - 0.2 * x * x - Math.abs(z) * 0.25 * x / 2.6); }
  g.computeVertexNormals(); GEO.frond = g;
}
{ // grass blade
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, -0.022, 0.5, 0.02, 0.022, 0.5, 0.02, 0, 1, 0.05], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 0.5, 1, 0.5, 0.5, 1], 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([0.12, 0.2, 0.05, 0.12, 0.2, 0.05, 0.35, 0.5, 0.15, 0.35, 0.5, 0.15, 0.6, 0.72, 0.3], 3));
  g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  GEO.blade = g;
}
{ // lumpy rock
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position, v = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = 0.75 + 0.35 * Math.sin(v.x * 3.1 + v.y * 1.7) * Math.cos(v.z * 2.3 - v.y) + 0.1 * Math.sin(v.x * 9 + v.z * 7);
    v.multiplyScalar(n); v.y *= 0.7; p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); GEO.rock = g;
}

// ======================================================================
// Terrain
// ======================================================================
const BASE_H = { [GR]: 0.32, [JG]: 0.42, [SD]: 0.08, [RV]: -1.15, [SEA]: -1.9, [MT]: 3.1 };
const PALETTE = {
  jungle: { [GR]: [0.30, 0.42, 0.13], [JG]: [0.21, 0.28, 0.10], [SD]: [0.62, 0.55, 0.36], [RV]: [0.30, 0.26, 0.16], [SEA]: [0.5, 0.45, 0.32], [MT]: [0.44, 0.41, 0.37] },
  seashore: { [GR]: [0.42, 0.52, 0.20], [JG]: [0.55, 0.52, 0.30], [SD]: [0.86, 0.77, 0.55], [RV]: [0.55, 0.50, 0.36], [SEA]: [0.80, 0.72, 0.52], [MT]: [0.60, 0.50, 0.40] },
  volcano: { [GR]: [0.27, 0.23, 0.21], [JG]: [0.21, 0.17, 0.15], [SD]: [0.36, 0.31, 0.28], [RV]: [0.14, 0.09, 0.07], [SEA]: [0.2, 0.15, 0.12], [MT]: [0.22, 0.2, 0.2] },
  snow: { [GR]: [0.86, 0.89, 0.93], [JG]: [0.74, 0.79, 0.84], [SD]: [0.8, 0.83, 0.87], [RV]: [0.5, 0.56, 0.62], [SEA]: [0.6, 0.65, 0.7], [MT]: [0.66, 0.68, 0.73] },
  desert: { [GR]: [0.82, 0.65, 0.41], [JG]: [0.7, 0.56, 0.34], [SD]: [0.88, 0.74, 0.5], [RV]: [0.58, 0.48, 0.33], [SEA]: [0.7, 0.6, 0.42], [MT]: [0.72, 0.45, 0.28] },
};
function typeAt(tx, ty) { return world.map[clamp(ty, 0, H - 1)][clamp(tx, 0, W - 1)]; }
function sampleTerrain(x, z, wantColor) {
  const u = x / TS + W / 2 - 0.5, v = z / TS + H / 2 - 0.5;
  const iu = Math.round(u), iv = Math.round(v);
  let sw = 0, sh = 0, mw = 0, r = 0, g = 0, b = 0;
  const pal = PALETTE[world.setting];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const tx = iu + dx, ty = iv + dy, d2 = (tx - u) ** 2 + (ty - v) ** 2;
    if (d2 > 4.5) continue;
    const w = Math.exp(-d2 / 0.3);
    const t = typeAt(tx, ty);
    let h = BASE_H[t];
    if (t === MT) { h += 1.6 * hr(clamp(tx, 0, W - 1), clamp(ty, 0, H - 1), 11); mw += w; }
    sw += w; sh += w * h;
    if (wantColor) { const c = pal[t]; r += c[0] * w; g += c[1] * w; b += c[2] * w; }
  }
  let h = sh / sw;
  const mt = mw / sw;
  h += fbm(x * 0.3, z * 0.3) * 0.16 + mt * fbm(x * 0.9 + 7, z * 0.9 + 3) * 1.1;
  if (world.setting === 'seashore') {
    const od = Math.max(0, Math.abs(x) - HALF_W, Math.abs(z) - HALF_H);
    const f = smooth(1, MARGIN - 1, od);
    h = h * (1 - f) - 2.6 * f;
  }
  if (!wantColor) return h;
  return { h, c: [r / sw, g / sw, b / sw], mt };
}
const heightAt = (x, z) => sampleTerrain(x, z, false);

function buildTerrain(group) {
  const segX = Math.round((HALF_W * 2 + MARGIN * 2) * 3), segZ = Math.round((HALF_H * 2 + MARGIN * 2) * 3);
  const geo = new THREE.PlaneGeometry(HALF_W * 2 + MARGIN * 2, HALF_H * 2 + MARGIN * 2, segX, segZ).rotateX(-Math.PI / 2);
  const p = geo.attributes.position, cols = [], samples = [];
  for (let i = 0; i < p.count; i++) { const s = sampleTerrain(p.getX(i), p.getZ(i), true); p.setY(i, s.h); samples.push(s); }
  geo.computeVertexNormals();
  const n = geo.attributes.normal, col = new THREE.Color();
  const rock = WD().rock, bed = WD().bed;
  for (let i = 0; i < p.count; i++) {
    const s = samples[i]; let [r, g, b] = s.c;
    const slope = smooth(0.92, 0.7, n.getY(i));
    r += (rock[0] - r) * slope; g += (rock[1] - g) * slope; b += (rock[2] - b) * slope;
    if (s.h < WATER_Y + 0.1) { const k = smooth(WATER_Y + 0.1, WATER_Y - 0.6, s.h); r += (bed[0] - r) * k; g += (bed[1] - g) * k; b += (bed[2] - b) * k; }
    const vary = 0.88 + vnoise(p.getX(i) * 0.7, p.getZ(i) * 0.7) * 0.24;
    col.setRGB(r * vary, g * vary, b * vary, THREE.SRGBColorSpace);
    cols.push(col.r, col.g, col.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  detailTex.repeat.set((HALF_W * 2 + MARGIN * 2) / 2.5, (HALF_H * 2 + MARGIN * 2) / 2.5);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: detailTex, roughness: 0.95 }));
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// ======================================================================
// Scenery: trees, palms, ferns, grass, rocks, camps, landmark
// ======================================================================
const M4 = (p, q, s) => new THREE.Matrix4().compose(p, q, s);
const randQ = (pitch, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * pitch, rng() * Math.PI * 2, (rng() - 0.5) * roll));
function addInstanced(group, geo, mat, list, opts = {}) {
  if (!list.length) return null;
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((it, i) => { m.setMatrixAt(i, it.m); if (it.c) m.setColorAt(i, it.c); });
  m.castShadow = opts.cast !== false; m.receiveShadow = true;
  if (opts.depth) m.customDepthMaterial = opts.depth;
  group.add(m);
  return m;
}
function jungleTree0(S, x, z, s) {
  const base = new V3(x, heightAt(x, z) - 0.1, z);
  const hgt = (2.4 + rng() * 1.5) * s;
  const q = randQ(0.14, 0.14);
  S.trunks.push({ m: M4(base, q, new V3(s * 1.1, hgt, s * 1.1)) });
  const top = new V3(0, hgt, 0).applyQuaternion(q).add(base);
  const R = (1.0 + rng() * 0.45) * s;
  const layers = s > 1.4 ? 2 : 1;
  for (let L = 0; L < layers; L++) {
    const c = top.clone().add(new V3(0, -L * 0.9 * s, 0));
    const rr = R * (1 + L * 0.35);
    const n = Math.round(34 * s + 12);
    for (let i = 0; i < n; i++) {
      const d = new V3(rng() * 2 - 1, (rng() * 2 - 1) * 0.5, rng() * 2 - 1);
      if (d.lengthSq() > 1) { i--; continue; }
      const p = c.clone().addScaledVector(d, rr);
      const sz = (0.8 + rng() * 0.45) * Math.sqrt(s);
      const qq = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + (rng() - 0.5) * 1.5, rng() * 6.28, (rng() - 0.5) * 1.5));
      S.leaves.push({ m: M4(p, qq, new V3(sz, sz, sz)), c: new THREE.Color().setHSL(0.24 + rng() * 0.07, 0.5 + rng() * 0.2, 0.26 + rng() * 0.16) });
    }
  }
}
function palmTree0(S, x, z, s) {
  const base = new V3(x, heightAt(x, z) - 0.05, z);
  const Hh = (2.8 + rng() * 1.4) * s, ang = rng() * 6.28, lean = (0.4 + rng() * 0.7) * s;
  const dir = new V3(Math.cos(ang), 0, Math.sin(ang));
  const pt = t => base.clone().addScaledVector(dir, lean * t * t).add(new V3(0, Hh * t, 0));
  const N = 8;
  for (let i = 0; i < N; i++) {
    const a = pt(i / N), b = pt((i + 1) / N), seg = b.clone().sub(a), len = seg.length();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, seg.normalize());
    const w = s * (1 - i * 0.04);
    S.palmSegs.push({ m: M4(a, q, new V3(w, len * 1.05, w)) });
  }
  const crown = pt(1);
  const nf = 10;
  for (let j = 0; j < nf; j++) {
    const a = j / nf * Math.PI * 2 + rng() * 0.3, tilt = 0.1 + rng() * 0.45;
    const m = new THREE.Matrix4().makeTranslation(crown.x, crown.y, crown.z)
      .multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeRotationZ(tilt))
      .multiply(new THREE.Matrix4().makeScale(s * (0.85 + rng() * 0.3), s, s));
    S.fronds.push({ m, c: new THREE.Color().setHSL(0.22 + rng() * 0.06, 0.55, 0.32 + rng() * 0.12) });
  }
  for (let k = 0; k < 4; k++) {
    const p = crown.clone().add(new V3((rng() - 0.5) * 0.3, -0.12, (rng() - 0.5) * 0.3));
    S.coconuts.push({ m: M4(p, new THREE.Quaternion(), new V3(s, s, s)) });
  }
}
function fern(S, x, z, s) {
  const y = heightAt(x, z);
  const n = 6 + rand(3);
  for (let j = 0; j < n; j++) {
    const m = new THREE.Matrix4().makeTranslation(x, y, z)
      .multiply(new THREE.Matrix4().makeRotationY(rng() * 6.28)).multiply(new THREE.Matrix4().makeRotationZ(0.35 + rng() * 0.5))
      .multiply(new THREE.Matrix4().makeScale(0.32 * s, 0.4 * s, 0.4 * s));
    S.ferns.push({ m, c: new THREE.Color().setHSL(0.25 + rng() * 0.06, 0.55, 0.3 + rng() * 0.15) });
  }
}

function pineTree0(S, x, z, s) {
  const y = heightAt(x, z) - 0.1, hgt = (2.6 + rng() * 1.4) * s;
  S.trunks.push({ m: M4(new V3(x, y, z), randQ(0.05, 0.05), new V3(s * 0.8, hgt * 0.35, s * 0.8)) });
  const frost = rng() < 0.6;
  for (let i = 0; i < 4; i++) {
    const t = i / 4, r = (1 - t * 0.72) * 0.95 * s, ch = hgt * (0.42 - t * 0.06);
    S.pines.push({ m: M4(new V3(x, y + hgt * 0.22 + t * hgt * 0.62, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng() * 6, 0)), new V3(r, ch / 1.5, r)),
      c: new THREE.Color().setHSL(0.38 + rng() * 0.04, 0.35, frost && i === 3 ? 0.82 : 0.17 + rng() * 0.06 + (frost ? 0.04 : 0)) });
  }
}
function cactus0(S, x, z, s) {
  const y = heightAt(x, z) - 0.05, hgt = (1.4 + rng() * 1.1) * s;
  const col = () => new THREE.Color().setHSL(0.27 + rng() * 0.04, 0.38, 0.3 + rng() * 0.06);
  S.cacti.push({ m: M4(new V3(x, y, z), randQ(0.06, 0.06), new V3(s, hgt, s)), c: col() });
  for (let k = 0; k < 1 + rand(2); k++) {
    const side = k ? -1 : 1, a = rng() * 6.28, ah = hgt * (0.35 + rng() * 0.25), out = 0.32 * s;
    const dx = Math.cos(a) * side, dz = Math.sin(a) * side;
    const elbow = new V3(x + dx * out * 0.2, y + ah, z + dz * out * 0.2);
    S.cacti.push({ m: M4(elbow, new THREE.Quaternion().setFromUnitVectors(UP, new V3(dx, 0.35, dz).normalize()), new V3(s * 0.7, out * 1.4, s * 0.7)), c: col() });
    S.cacti.push({ m: M4(new V3(x + dx * out * 1.25, y + ah + out * 0.3, z + dz * out * 1.25), new THREE.Quaternion(), new V3(s * 0.65, hgt * 0.38, s * 0.65)), c: col() });
  }
}
function deadTree0(S, x, z, s) {
  const base = new V3(x, heightAt(x, z) - 0.1, z), hgt = (1.8 + rng() * 1.3) * s, q = randQ(0.3, 0.3);
  const char = () => new THREE.Color().setHSL(0.05, 0.15, 0.12 + rng() * 0.08);
  S.trunks.push({ m: M4(base, q, new V3(s * 1.2, hgt, s * 1.2)), c: char() });
  for (let i = 0; i < 3; i++) {
    const p = new V3(0, hgt * (0.45 + i * 0.17), 0).applyQuaternion(q).add(base);
    const bq = new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 1.8, rng() * 6.28, 0.7 + rng() * 0.6));
    S.trunks.push({ m: M4(p, bq, new V3(s * 0.55, hgt * (0.35 - i * 0.06), s * 0.55)), c: char() });
  }
}
const TREE_PARTS = ['trunks', 'leaves', 'palmSegs', 'fronds', 'coconuts', 'pines', 'cacti'];
function buildScenery(group) {
  const S = { trunks: [], leaves: [], palmSegs: [], fronds: [], coconuts: [], pines: [], cacti: [], ferns: [], grass: [], rocks: [], embers: [] };
  // remember which instances belong to which tree, so a tree can be hidden when it blocks the camera
  world.trees = [];
  const tagged = fn => (S2, x, z, sc) => {
    const n0 = TREE_PARTS.map(k => S[k].length);
    fn(S2, x, z, sc);
    const tree = { x, z, y0: heightAt(x, z), top: heightAt(x, z) + 4.6 * sc, r: 1.6 * sc + 0.3, hidden: false };
    TREE_PARTS.forEach((k, i) => { for (let j = n0[i]; j < S[k].length; j++) S[k][j].tree = tree; });
    world.trees.push(tree);
  };
  const jungleTree = tagged(jungleTree0), palmTree = tagged(palmTree0);
  const W0 = WD(), jungle = world.setting === 'jungle', inland = world.setting !== 'seashore';
  const plant = { jungle: jungleTree, palm: palmTree, pine: tagged(pineTree0), cactus: tagged(cactus0), dead: tagged(deadTree0) }[W0.tree];
  const T = world.treasure, L = world.landmark;
  const reserved = (tx, ty) => (tx === T.x && ty === T.y) || (tx === L.x && ty === L.y) ||
    world.starts.some(s => s.x === tx && s.y === ty);
  const off = () => (rng() < 0.5 ? -1 : 1) * (0.55 + rng() * 0.3);
  for (let ty = -5; ty < H + 5; ty++) for (let tx = -5; tx < W + 5; tx++) {
    const inside = inB(tx, ty);
    const t = typeAt(tx, ty);
    const c = tileCenter(tx, ty);
    if (!inside && world.setting === 'seashore') {
      const h = heightAt(c.x, c.z);
      if (h < 0.15) continue;
    }
    if (inside && reserved(tx, ty)) continue;
    const isJ = t === JG || (!inside && inland && t === GR);
    if (isJ) {
      // inside the board keep trees sparse so crews, animals and paths stay visible
      const n = inside ? (rng() < 0.35 ? 1 : 0) : (rng() < W0.outside ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const x = c.x + (inside ? off() : (rng() - 0.5) * 1.8), z = c.z + (inside ? off() : (rng() - 0.5) * 1.8);
        plant(S, x, z, inside ? 0.75 + rng() * 0.25 : 0.85 + rng() * (jungle ? 0.45 : 0.35));
      }
      if (jungle) for (let i = 0; i < (inside ? 1 : 2); i++) fern(S, c.x + off() * 1.1, c.z + off() * 1.1, inside ? 0.45 + rng() * 0.25 : 0.8 + rng() * 0.6);
    }
    if (t === GR && (inside || Math.abs(tx - W / 2) < W / 2 + 2)) {
      const G = W0.grass;
      for (let i = 0; i < G.n; i++) {
        const x = c.x + (rng() - 0.5) * TS, z = c.z + (rng() - 0.5) * TS;
        const hs = 0.16 + rng() * 0.18;
        S.grass.push({ m: M4(new V3(x, heightAt(x, z) - 0.02, z), randQ(0.5, 0.5), new V3(0.7, hs, 0.7)),
          c: new THREE.Color().setHSL(G.h + rng() * 0.08, G.s, G.l + rng() * 0.2) });
      }
      if (world.setting === 'volcano' && inside && rng() < 0.18) {
        const x = c.x + off(), z = c.z + off(), sc = 0.12 + rng() * 0.16;
        S.embers.push({ m: M4(new V3(x, heightAt(x, z) - 0.04, z), randQ(1, 1), new V3(sc, sc, sc)) });
      }
      if (rng() < 0.05 && jungle) fern(S, c.x + off() * 0.8, c.z + off() * 0.8, 0.55);
    }
    if (t === SD && inside && !jungle && rng() < 0.04) palmTree(S, c.x + off(), c.z + off(), 0.9);
    if (t === MT) {
      for (let i = 0; i < 3; i++) {
        const x = c.x + (rng() - 0.5) * 1.8, z = c.z + (rng() - 0.5) * 1.8, s = 0.25 + rng() * 0.55;
        S.rocks.push({ m: M4(new V3(x, heightAt(x, z) - s * 0.2, z), randQ(1, 1), new V3(s, s, s)),
          c: new THREE.Color().setHSL(0.08, 0.1, W0.rockL + rng() * 0.15) });
      }
    } else if (inside && t !== RV && t !== SEA && rng() < 0.12) {
      const x = c.x + off(), z = c.z + off(), s = 0.12 + rng() * 0.2;
      S.rocks.push({ m: M4(new V3(x, heightAt(x, z) - 0.03, z), randQ(1, 1), new V3(s, s, s)), c: new THREE.Color().setHSL(0.08, 0.08, W0.rockL + 0.05) });
    }
  }
  // Landmark beside the treasure
  const lc = tileCenter(L.x, L.y);
  if (jungle) jungleTree(S, lc.x, lc.z, 1.45);
  else if (world.setting === 'seashore') { palmTree(S, lc.x - 0.5, lc.z, 1.2); palmTree(S, lc.x + 0.5, lc.z - 0.2, 1.3); }
  else if (world.setting === 'snow') plant(S, lc.x, lc.z, 1.7);
  else buildLandmark(group, lc);

  const tm = [
    [addInstanced(group, GEO.trunk, MAT.bark, S.trunks), S.trunks],
    [addInstanced(group, GEO.leaf, MAT.leaf, S.leaves, { depth: leafDepth }), S.leaves],
    [addInstanced(group, GEO.palmSeg, MAT.palm, S.palmSegs), S.palmSegs],
    [addInstanced(group, GEO.frond, MAT.frond, S.fronds, { depth: frondDepth }), S.fronds],
    [addInstanced(group, GEO.coconut, MAT.coconut, S.coconuts), S.coconuts],
    [addInstanced(group, GEO.cone, MAT.pine, S.pines), S.pines],
    [addInstanced(group, GEO.cact, MAT.cactus, S.cacti), S.cacti],
  ];
  world.treeMeshes = tm.filter(([m]) => m).map(([mesh, list]) => ({ mesh, list }));
  world.treeTimer = 0;
  addInstanced(group, GEO.frond, MAT.frond, S.ferns, { depth: frondDepth });
  addInstanced(group, GEO.blade, grassMat, S.grass, { cast: false });
  addInstanced(group, GEO.rock, MAT.rock, S.rocks);
  addInstanced(group, GEO.rock, MAT.ember, S.embers, { cast: false });
}
// landmarks that are not trees: the Skull Rock (volcano) and the Old Obelisk (desert)
function buildLandmark(group, lc) {
  const y = heightAt(lc.x, lc.z), g = new THREE.Group();
  if (world.setting === 'volcano') {
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 10), MAT.basalt); skull.scale.set(1, 0.9, 0.95); skull.position.y = 0.75; g.add(skull);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.35, 0.6), MAT.basalt); jaw.position.set(0, 0.2, 0.25); g.add(jaw);
    for (const sx of [-0.27, 0.27]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff6a10 })); eye.position.set(sx, 0.85, 0.62); g.add(eye);
    }
    const L = new THREE.PointLight(0xff5a10, 2, 4, 2); L.position.set(0, 0.9, 1); g.add(L);
  } else {
    const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 2.6, 4), MAT.stone); ob.position.y = 1.3; ob.rotation.y = Math.PI / 4; g.add(ob);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.4, 4), new THREE.MeshStandardMaterial({ color: 0xffc83a, metalness: 0.9, roughness: 0.3 })); tip.position.y = 2.8; tip.rotation.y = Math.PI / 4; g.add(tip);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 0.9), MAT.stone); base.position.y = 0.1; g.add(base);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(lc.x, y - 0.05, lc.z); group.add(g);
}

function buildCamp(group, team) {
  const c = tileCenter(team.startX, team.startY);
  const out = team.startX === 0 ? -1 : 1;
  const tent = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.25, 4, 1, true),
    new THREE.MeshStandardMaterial({ color: team.color, roughness: 0.85, side: THREE.DoubleSide }));
  const tx = c.x + out * 0.6, tz = c.z - 0.75;
  tent.position.set(tx, heightAt(tx, tz) + 0.6, tz); tent.rotation.y = Math.PI / 4; tent.castShadow = true;
  group.add(tent);
  const fx = c.x + out * 0.55, fz = c.z + 0.75, fy = heightAt(fx, fz);
  const logs = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 6), MAT.bark);
    l.rotation.z = Math.PI / 2; l.rotation.y = i * Math.PI / 3; logs.add(l);
  }
  logs.position.set(fx, fy + 0.06, fz); group.add(logs);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 8), new THREE.MeshBasicMaterial({ color: 0xffa030 }));
  flame.position.set(fx, fy + 0.3, fz); group.add(flame);
  const light = new THREE.PointLight(0xff8a30, 2.5, 6, 2);
  light.position.set(fx, fy + 0.6, fz); group.add(light);
  world.fires.push({ flame, light });
}

function buildTreasure(group) {
  const c = tileCenter(world.treasure.x, world.treasure.y), y = heightAt(c.x, c.z);
  const xm = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xc0201a, emissive: 0x600000, roughness: 0.6 });
  for (const r of [Math.PI / 4, -Math.PI / 4]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.22), mat); b.rotation.y = r; xm.add(b);
  }
  xm.position.set(c.x, y + 0.05, c.z); xm.visible = false; group.add(xm);
  world.xMark = xm;
  // chest (hidden until found)
  const chest = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6), MAT.wood); base.position.y = 0.25; base.castShadow = true; chest.add(base);
  const goldM = new THREE.MeshStandardMaterial({ color: 0xffc83a, metalness: 1, roughness: 0.25, emissive: 0x553300 });
  for (const x of [-0.35, 0.35]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.52, 0.62), goldM); band.position.set(x, 0.25, 0); chest.add(band); }
  const coins = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.52), goldM); coins.position.y = 0.47; chest.add(coins);
  const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.5, -0.3); chest.add(lidPivot);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), MAT.wood);
  lid.position.set(0, 0, 0.3); lid.castShadow = true; lidPivot.add(lid);
  const glow = new THREE.PointLight(0xffc040, 0, 5, 2); glow.position.y = 1; chest.add(glow);
  chest.position.set(c.x, y - 0.7, c.z); chest.visible = false; group.add(chest);
  world.chest = { chest, lidPivot, glow, y };
}

function disposeWorld() {
  if (!world) return;
  scene.remove(world.group);
  world.group.traverse(o => {
    if (o.isSkinnedMesh) return;
    if (o.geometry && !Object.values(GEO).includes(o.geometry)) o.geometry.dispose();
  });
  world = null;
}

function buildWorld(gen, st, wseed) {
  disposeWorld();
  seed = wseed || rand(1e9); rng = mulberry(seed);
  world = { ...gen, setting: st, group: new THREE.Group(), fires: [] };
  scene.add(world.group);
  world.terrain = buildTerrain(world.group);
  buildScenery(world.group);
  buildTreasure(world.group);
  world.fields = {};
  world.flooded = false; world.tideTarget = WATER_Y;
  world.fogColor = WORLDS[st].fog;
  world.flood = new Set();
  if (st === 'seashore') for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const special = (x === world.treasure.x && y === world.treasure.y) || world.shrines.some(p => p.x === x && p.y === y) || world.starts.some(p => p.x === x && p.y === y);
    const c = tileCenter(x, y);
    if (world.map[y][x] === SD && !special && heightAt(c.x, c.z) < 0.13) world.flood.add(K(x, y));
  }
  buildFeatures(world.group);
  water.position.y = WATER_Y;
  world.hl = new THREE.Group(); world.group.add(world.hl);
  water.material.uniforms.waterColor.value.set(WORLDS[st].water);
  const volc = st === 'volcano';
  water.visible = !volc; lava.visible = volc; volcanoFx.visible = volc;
  farGround.visible = st !== 'seashore';
  farGround.children[0].material.color.set(WORLDS[st].far);
  tintAnimals();
  scene.fog.color.set(world.fogColor);
  spawnAnimals();
}

// ======================================================================
// Map features: shrines, crates, quicksand, rope bridges, traps + helpers
// ======================================================================
const waterY = () => water.position.y;
const isBridge = (x, y) => !!world && world.bridges.has(K(x, y));
const passable = (x, y) => world.map[y][x] !== SEA && !(world.flooded && world.flood.has(K(x, y)));
const stops = (x, y) => (world.map[y][x] === RV && !isBridge(x, y)) || world.map[y][x] === MT;
function enterCost(x, y, team) { return world.map[y][x] === JG ? (team && team.machete > 0 ? 1 : 2) : 1; }
function fieldTo(t) {
  const key = K(t.x, t.y);
  if (world.fields[key]) return world.fields[key];
  const f = new Array(W * H).fill(Infinity);
  f[key] = 0;
  const pq = [[0, t.x, t.y]];
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0]);
    const [d, cx, cy] = pq.shift();
    if (d > f[K(cx, cy)]) continue;
    const cost = (world.map[cy][cx] === JG || stops(cx, cy) ? 2 : 1) + (world.quick.has(K(cx, cy)) ? 3 : 0);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (!inB(nx, ny) || !passable(nx, ny)) continue;
      if (d + cost < f[K(nx, ny)]) { f[K(nx, ny)] = d + cost; pq.push([d + cost, nx, ny]); }
    }
  }
  return (world.fields[key] = f);
}
function groundY(x, z) {
  let h = Math.max(heightAt(x, z), WATER_Y - 0.5);
  if (world) for (const b of world.bridgeObjs) {
    if (!b.broken && Math.abs(z - b.z) < 0.9 && x > b.x0 && x < b.x1) h = Math.max(h, b.deck((x - b.x0) / (b.x1 - b.x0)) + 0.03);
  }
  return h;
}

const quickTex = canvasTex(128, 128, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
  gr.addColorStop(0, '#5e4526'); gr.addColorStop(0.7, '#8a6d3e'); gr.addColorStop(1, 'rgba(138,109,62,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    g.strokeStyle = 'rgba(50,32,10,.4)'; g.lineWidth = 1.5;
    g.beginPath(); const a = R0() * 6; g.arc(w / 2, h / 2, 6 + i * 3.6, a, a + 2.4); g.stroke();
  }
});
const trapMetal = new THREE.MeshStandardMaterial({ color: 0x55504a, metalness: 0.8, roughness: 0.4 });

const bridgeWood = [0x7a5530, 0x8a6236, 0x6b4a2a, 0x94703f].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92 }));
const ropeMat = new THREE.MeshStandardMaterial({ color: 0xc8a46a, roughness: 0.95 });
function ropeBetween(g, a, b, r = 0.014) {
  const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 4), ropeMat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
  g.add(m); return m;
}
function buildBridge(group, xs, row) {
  const a = tileCenter(xs[0], row), b = tileCenter(xs[xs.length - 1], row);
  const x0 = a.x - TS * 0.72, x1 = b.x + TS * 0.72, z = a.z;
  const y0 = heightAt(x0, z) + 0.06, y1 = heightAt(x1, z) + 0.06;
  const deck = t => y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 0.32;
  const g = new THREE.Group();
  const planks = [];
  const n = Math.round((x1 - x0) / 0.24);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (i > 1 && i < n - 1 && rng() < 0.06) continue;          // a few missing planks
    const len = 0.86 + rng() * 0.14, p = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.045, len), bridgeWood[Math.floor(rng() * 4)]);
    p.position.set(x0 + (x1 - x0) * t, deck(t), z + (rng() - 0.5) * 0.06);
    p.rotation.z = Math.atan(((y1 - y0) - Math.cos(t * Math.PI) * Math.PI * 0.32) / (x1 - x0));
    p.rotation.y = (rng() - 0.5) * 0.1;
    p.castShadow = true; p.receiveShadow = true; g.add(p);
    planks.push({ m: p, t, y: p.position.y, rz: p.rotation.z });
  }
  // two stringer ropes under the planks and two hand ropes on each side, with V netting between them
  const hangs = [];
  for (const dz of [-0.47, 0.47]) {
    const rail = t => new V3(x0 + (x1 - x0) * t, deck(t) + 0.72 + Math.sin(t * Math.PI) * 0.12, z + dz * 1.05);
    const base = t => new V3(x0 + (x1 - x0) * t, deck(t) - 0.02, z + dz);
    for (const fn of [rail, base, t => rail(t).add(new V3(0, -0.34, 0))]) {
      const pts = []; for (let i = 0; i <= 16; i++) pts.push(fn(i / 16));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, fn === rail ? 0.03 : 0.02, 5), ropeMat));
    }
    const N = 14;
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 0.5) / N, t2 = (i + 1) / N;
      hangs.push(ropeBetween(g, rail(t0), base(t1), 0.01), ropeBetween(g, base(t1), rail(t2), 0.01));
    }
    for (const [px, py] of [[x0, y0], [x1, y1]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 1.35, 7), MAT.bark);
      post.position.set(px, py + 0.5, z + dz * 1.05); post.rotation.z = (px === x0 ? -1 : 1) * 0.06; post.castShadow = true; g.add(post);
      for (const wy of [0.62, 0.9]) {
        const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 5, 10), ropeMat);
        wrap.rotation.x = Math.PI / 2; wrap.position.set(px, py + wy, z + dz * 1.05); g.add(wrap);
      }
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.4, 5), MAT.bark);
      const sx = px + (px === x0 ? -0.75 : 0.75);
      stake.position.set(sx, heightAt(sx, z + dz * 1.3) + 0.12, z + dz * 1.3); stake.rotation.z = (px === x0 ? 1 : -1) * 0.4; g.add(stake);
      ropeBetween(g, new V3(px, py + 1.1, z + dz * 1.05), stake.position.clone().add(new V3(0, 0.15, 0)), 0.016);
    }
  }
  group.add(g);
  const bo = { keys: new Set(xs.map(x => K(x, row))), row, group: g, x0, x1, y0, y1, z, deck, broken: false, planks, sway: 0, tilt: 0 };
  // gentle idle sway, stronger while someone crosses (bo.sway) and when a crew loses balance (bo.tilt)
  const tick = dt => {
    if (bo.broken) { tickers.delete(tick); return; }
    const tm = performance.now() / 1000, amp = 0.012 + bo.sway * 0.07;
    for (const p of planks) {
      const k = Math.sin(p.t * Math.PI);
      p.m.position.y = p.y + Math.sin(tm * 2.3 + p.t * 4) * amp * k;
      p.m.rotation.x = (bo.tilt * 0.35 + Math.sin(tm * 1.7 + p.t * 3) * amp * 0.6) * k;
    }
  };
  tickers.add(tick);
  return bo;
}

function makeTrapMesh() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 12), trapMetal));
  const jaws = [];
  for (const s of [1, -1]) {
    const j = new THREE.Group();
    j.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 16, Math.PI), trapMetal));
    for (let i = 1; i < 8; i++) {
      const a = i / 8 * Math.PI, tooth = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.1, 4), trapMetal);
      tooth.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0); tooth.rotation.z = a + Math.PI / 2; j.add(tooth);
    }
    j.rotation.x = s * Math.PI / 2 * 0.95; j.userData.s = s;
    g.add(j); jaws.push(j);
  }
  g.userData.jaws = jaws;
  return g;
}

function buildFeatures(group) {
  world.quick = new Set(world.quicksand.map(p => K(p.x, p.y)));
  world.shrineObjs = []; world.crateObjs = []; world.bridgeObjs = []; world.traps = []; world.animals = []; world.eagles = [];
  world.shrines.forEach((p, i) => {
    const c = tileCenter(p.x, p.y), y = heightAt(c.x, c.z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.25, 6), MAT.rock); base.position.set(c.x, y + 0.05, c.z);
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 1.2, 6), MAT.rock); pil.position.set(c.x, y + 0.7, c.z);
    [base, pil].forEach(m => { m.castShadow = true; m.receiveShadow = true; group.add(m); });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22),
      new THREE.MeshStandardMaterial({ color: 0x8fe8ff, emissive: 0x1d9ad0, emissiveIntensity: 1.4, roughness: 0.2, metalness: 0.3 }));
    gem.position.set(c.x, y + 1.6, c.z); group.add(gem);
    const L = new THREE.PointLight(0x55ccff, 1.6, 4, 2); L.position.set(c.x, y + 1.6, c.z); group.add(L);
    world.shrineObjs.push({ id: 's' + i, x: p.x, y: p.y, gem, gy: y + 1.6 });
  });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xd8a93a, metalness: 0.8, roughness: 0.35 });
  world.crates.forEach(p => {
    const c = tileCenter(p.x, p.y), cg = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.45), MAT.wood); box.position.y = 0.22; box.castShadow = true; cg.add(box);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.47), bandMat); band.position.y = 0.3; cg.add(band);
    cg.position.set(c.x + 0.3, heightAt(c.x + 0.3, c.z - 0.2), c.z - 0.2); cg.rotation.y = rng() * 6;
    group.add(cg);
    world.crateObjs.push({ x: p.x, y: p.y, mesh: cg, taken: false });
  });
  const qMat = new THREE.MeshStandardMaterial({ map: quickTex, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  world.quicksand.forEach(p => {
    const c = tileCenter(p.x, p.y);
    const geo = new THREE.CircleGeometry(0.95, 24).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i) + c.x, pos.getZ(i) + c.z) + 0.03);
    const m = new THREE.Mesh(geo, qMat); m.position.set(c.x, 0, c.z); m.receiveShadow = true; m.renderOrder = 1;
    group.add(m);
  });
  const C = Math.floor(W / 2);
  for (const side of [0, 1]) {
    for (const row of world.bridgeRows) {
      const xs = [...world.bridges].filter(k => Math.floor(k / W) === row).map(k => k % W).filter(x => side ? x > C : x < C).sort((a, b) => a - b);
      if (xs.length) world.bridgeObjs.push(buildBridge(group, xs, row));
    }
  }
}

// falling rocks when a climber slips
function rockfall(x, z) {
  for (let i = 0; i < 5; i++) {
    const r = new THREE.Mesh(GEO.rock, MAT.rock);
    r.scale.setScalar(0.1 + Math.random() * 0.15); r.castShadow = true;
    r.position.set(x + (Math.random() - 0.5) * 1.6, heightAt(x, z) + 4 + Math.random() * 2.5, z + (Math.random() - 0.5) * 1.6);
    world.group.add(r);
    let vy = 0;
    const tick = dt => {
      vy -= 14 * dt; r.position.y += vy * dt; r.rotation.x += dt * 6;
      if (r.position.y < heightAt(r.position.x, r.position.z) - 0.4) { world && world.group.remove(r); tickers.delete(tick); }
    };
    tickers.add(tick);
  }
}

// ======================================================================
// Weather (day / rain / night) and tide
// ======================================================================
const WEATHER = ['day', 'day', 'rain', 'day', 'night'];
const rain = (() => {
  const N = 1500, pos = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) {
    const x = (Math.random() - 0.5) * 50, y = Math.random() * 18, z = (Math.random() - 0.5) * 50;
    pos.set([x, y, z, x + 0.05, y - 0.5, z], i * 6);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const ln = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xbfd0e0, transparent: true, opacity: 0.45, depthWrite: false }));
  ln.frustumCulled = false; ln.visible = false; scene.add(ln);
  return ln;
})();
// snow, sand and ash: drifting specks around the camera target
const FLAKE = {
  snow: { c: 0xffffff, size: 0.12, fall: 2.4, wind: 0.9, wob: 0.8, op: 0.95 },
  sand: { c: 0xd9b27a, size: 0.08, fall: 0.7, wind: 10, wob: 0.3, op: 0.75 },
  ash: { c: 0x3a3232, size: 0.1, fall: 1.5, wind: 1.3, wob: 0.5, op: 0.85 },
};
const flakes = (() => {
  const N = 2400, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) pos.set([(Math.random() - 0.5) * 50, Math.random() * 18, (Math.random() - 0.5) * 50], i * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.1, transparent: true, depthWrite: false }));
  pts.frustumCulled = false; pts.visible = false; scene.add(pts);
  return pts;
})();
function setFlakes(kind) {
  flakes.visible = !!kind;
  if (!kind) return;
  const f = FLAKE[kind]; flakes.userData.kind = kind;
  flakes.material.color.set(f.c); flakes.material.size = f.size; flakes.material.opacity = f.op;
}
function updateFlakes(dt) {
  if (!flakes.visible) return;
  const f = FLAKE[flakes.userData.kind], p = flakes.geometry.attributes.position.array, t = performance.now() / 1000;
  for (let i = 0; i < p.length; i += 3) {
    const k = 0.7 + (i % 21) / 30;
    p[i + 1] -= f.fall * k * dt;
    p[i] += (f.wind * k + Math.sin(t * 1.3 + i) * f.wob) * dt;
    p[i + 2] += Math.cos(t * 1.1 + i * 0.7) * f.wob * 0.5 * dt;
    if (p[i + 1] < 0) p[i + 1] += 18;
    if (p[i] > 25) p[i] -= 50; else if (p[i] < -25) p[i] += 50;
  }
  flakes.geometry.attributes.position.needsUpdate = true;
  flakes.position.set(controls.target.x, controls.target.y - 3, controls.target.z);
}
function updateRain(dt) {
  updateFlakes(dt);
  if (!rain.visible) return;
  const p = rain.geometry.attributes.position.array;
  for (let i = 0; i < p.length; i += 6) {
    p[i + 1] -= 17 * dt; p[i + 4] -= 17 * dt;
    if (p[i + 1] < 0) { p[i + 1] += 18; p[i + 4] += 18; }
  }
  rain.geometry.attributes.position.needsUpdate = true;
  rain.position.set(controls.target.x, controls.target.y - 3, controls.target.z);
}
function applyWeather(w) {
  if (game) game.weather = w;
  const night = w === 'night', wet = w === 'rain';
  sky.visible = !night;
  scene.background = night ? new THREE.Color(0x060b16) : null;
  scene.environment = night ? null : envTex;
  sun.intensity = night ? 0.8 : wet ? 1.3 : 3.2;
  sun.color.set(night ? 0x8aa4ff : 0xfff0d8);
  hemi.intensity = night ? 0.3 : wet ? 0.45 : 0.6;
  renderer.toneMappingExposure = night ? 1.05 : 0.7;
  const W0 = WD(), S0 = W0.storm;
  scene.fog.color.set(night ? 0x0a1220 : wet ? S0.fog : (world ? world.fogColor : 0xb4c8c4));
  const fogK = isleRule('fog', 1);
  scene.fog.near = (night ? 18 : wet ? S0.near : 55) * fogK * fogK;
  scene.fog.far = (night ? 85 : wet ? S0.far : world && world.setting === 'volcano' ? 190 : 160) * fogK;
  rain.visible = wet && S0.fx === 'rain';
  setFlakes(wet && S0.fx !== 'rain' ? S0.fx : night && W0 === WORLDS.volcano ? 'ash' : null);
  if (game) game.teams.forEach(t => { if (t.torchLight) t.torchLight.intensity = night ? 7 : 0; });
  skyWeather(w);
  if (game) { SFX.ambience(world.setting, w); if (w === 'rain') { if (S0.thunder) { SFX.play('thunder'); flashScreen('#fff'); } else SFX.play('wave'); } }
  $('weatherChip').textContent = { day: '☀️ Day', rain: S0.name, night: '🌙 Night' }[w];
}
async function setTide(high) {
  world.flooded = high; world.fields = {};
  world.tideTarget = high ? 0.15 : WATER_Y;
  SFX.play('wave');
  log(high ? '🌊 High tide! The sea floods the low beach.' : '🏖️ The tide goes out. The beach is dry again.');
  banner(high ? '🌊 High tide!' : '🏖️ Low tide', ''); await sleep(1300); banner(null);
  if (!high) return;
  for (const t of game.teams) {
    if (!world.flood.has(K(t.x, t.y))) continue;
    const seen = new Set([K(t.x, t.y)]), q = [{ x: t.x, y: t.y }];
    let dry = null;
    while (q.length && !dry) {
      const p = q.shift();
      for (const [dx, dy] of DIRS) {
        const nx = p.x + dx, ny = p.y + dy, k = K(nx, ny);
        if (!inB(nx, ny) || seen.has(k) || world.map[ny][nx] === SEA) continue;
        seen.add(k);
        if (passable(nx, ny) && !stops(nx, ny) && !(other(t).x === nx && other(t).y === ny)) { dry = { x: nx, y: ny }; break; }
        q.push({ x: nx, y: ny });
      }
    }
    if (dry) { log(`🌊 The waves push ${t.name} up the beach.`); await walkTo(t, dry); }
  }
}

// ======================================================================
// Feedback: floating text, gold sparkles, slow motion
// ======================================================================
let timeScale = 1, slowTimer = null;
function slowmo(sec, scale = 0.35) {
  timeScale = scale; clearTimeout(slowTimer);
  slowTimer = setTimeout(() => { timeScale = 1; }, sec * 1000);
}
const floats = [];
function floatText(text, x, y, z, color = '#fff') {
  const el = document.createElement('div');
  el.className = 'floatTxt'; el.textContent = text; el.style.color = color;
  document.body.appendChild(el);
  floats.push({ el, p: new V3(x, y, z), t: 0 });
}
function floatAt(team, text, color) {
  if (team.cx === undefined) return;
  if (online() && NET.live && game && game.teams.includes(team)) netSend({ t: 'float', id: team.id, s: text, c: color });
  const busy = floats.filter(f => f.team === team && f.t < 0.5).length;
  floatText(text, team.cx, groundY(team.cx, team.cz) + 2.3 + busy * 0.55, team.cz, color);
  floats[floats.length - 1].team = team;
}
const _fv = new V3();
function updateFloats(dt) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    f.t += dt;
    _fv.copy(f.p); _fv.y += f.t * 0.9;
    _fv.project(camera);
    const vis = _fv.z < 1;
    f.el.style.display = vis ? 'block' : 'none';
    f.el.style.transform = `translate(-50%,-100%) translate(${(_fv.x * 0.5 + 0.5) * innerWidth}px,${(-_fv.y * 0.5 + 0.5) * innerHeight}px) scale(${Math.min(1, 0.6 + f.t * 3)})`;
    f.el.style.opacity = Math.max(0, 1 - Math.max(0, f.t - 1.1) / 0.6);
    if (f.t > 1.7) { f.el.remove(); floats.splice(i, 1); }
  }
}
function sparkles(x, y, z, n = 90) {
  const pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) {
    pos.set([x, y, z], i * 3);
    const a = Math.random() * 6.283, sp = 1 + Math.random() * 2.5;
    vel.push(new V3(Math.cos(a) * sp, 3 + Math.random() * 4, Math.sin(a) * sp));
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffd24a, size: 0.13, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  world.group.add(pts);
  let t = 0;
  const tick = dt => {
    t += dt;
    const p = geo.attributes.position.array;
    for (let i = 0; i < n; i++) { vel[i].y -= 7 * dt; p[i * 3] += vel[i].x * dt; p[i * 3 + 1] += vel[i].y * dt; p[i * 3 + 2] += vel[i].z * dt; }
    geo.attributes.position.needsUpdate = true;
    pts.material.opacity = Math.max(0, 1 - t / 2.2);
    if (t > 2.2) { world && world.group.remove(pts); geo.dispose(); tickers.delete(tick); }
  };
  tickers.add(tick);
}

// ======================================================================
// Sky: drifting clouds, storm sky, stars and moon at night
// ======================================================================
const cloudTex = canvasTex(256, 128, (g, w, h) => {
  for (let i = 0; i < 22; i++) {
    const x = w * (0.18 + R0() * 0.64), y = h * (0.42 + R0() * 0.28), r = h * (0.16 + R0() * 0.22);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.6, 'rgba(250,250,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
});
const cloudMat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.9, toneMapped: false });
const clouds = new THREE.Group();
for (let i = 0; i < 30; i++) {
  const sp = new THREE.Sprite(cloudMat), a = (i / 30) * 6.283 + Math.random() * 0.15, r = 170 + Math.random() * 260, sc = 55 + Math.random() * 70;
  sp.scale.set(sc, sc * 0.42, 1);
  sp.position.set(Math.cos(a) * r, 32 + Math.random() * 45 + r * 0.07, Math.sin(a) * r);
  sp.userData.spd = 0.6 + Math.random() * 0.9;
  clouds.add(sp);
}
scene.add(clouds);
const nightSky = new THREE.Group(); nightSky.visible = false; scene.add(nightSky);
const daySkyU = { top: { value: new THREE.Color(0x2f6fd0) }, mid: { value: new THREE.Color(0x8fbfe8) }, bot: { value: new THREE.Color(0xbfd2d6) }, sunDir: { value: sunDir.clone().normalize() }, sunAmt: { value: 1 } };
const daySky = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: daySkyU,
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform vec3 top, mid, bot, sunDir; uniform float sunAmt; varying vec3 vP;
    void main(){
      float h = vP.y;
      vec3 c = mix(bot, mid, smoothstep(-0.02, 0.18, h));
      c = mix(c, top, smoothstep(0.18, 0.75, h));
      float s = max(dot(normalize(vP), sunDir), 0.0);
      c += sunAmt * (vec3(1.0,0.93,0.75) * pow(s, 900.0) * 2.0 + vec3(1.0,0.85,0.6) * pow(s, 12.0) * 0.25);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
}));
daySky.renderOrder = -10;
scene.add(daySky);
{
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; void main(){ float t = pow(clamp(vP.y,0.0,1.0),0.55); gl_FragColor = vec4(mix(vec3(0.02,0.035,0.09), vec3(0.002,0.004,0.015), t), 1.0);\n#include <colorspace_fragment>\n}',
  }));
  nightSky.add(dome);
  const N = 1800, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const v = new V3(Math.random() * 2 - 1, Math.random() * 0.95 + 0.03, Math.random() * 2 - 1).normalize().multiplyScalar(1200);
    pos.set([v.x, v.y, v.z], i * 3);
    const b = 0.5 + Math.random() * 0.5; col.set([b, b, b * (0.9 + Math.random() * 0.1)], i * 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  nightSky.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false })));
  const moonTex = canvasTex(256, 256, (g, w) => {
    const gl = g.createRadialGradient(w / 2, w / 2, w * 0.12, w / 2, w / 2, w / 2);
    gl.addColorStop(0, 'rgba(255,250,225,.55)'); gl.addColorStop(1, 'rgba(180,200,255,0)');
    g.fillStyle = gl; g.fillRect(0, 0, w, w);
    g.fillStyle = '#f4f0dc'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.13, 0, 7); g.fill();
    g.fillStyle = 'rgba(180,175,150,.5)';
    [[0.46, 0.46, 0.03], [0.55, 0.52, 0.022], [0.5, 0.57, 0.018]].forEach(([x, y, r]) => { g.beginPath(); g.arc(w * x, w * y, w * r, 0, 7); g.fill(); });
  });
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, transparent: true, depthWrite: false, fog: false }));
  moon.position.set(-420, 380, -900); moon.scale.setScalar(420);
  nightSky.add(moon);
}
function skyWeather(w) {
  const u = sky.material.uniforms;
  u.turbidity.value = w === 'rain' ? 12 : 4.5;
  u.rayleigh.value = w === 'rain' ? 0.25 : 1.3;
  u.mieCoefficient.value = w === 'rain' ? 0.02 : 0.004;
  nightSky.visible = w === 'night';
  sky.visible = false; daySky.visible = w !== 'night';
  const W0 = WD(), sk = w === 'rain' ? W0.storm.sky : W0.sky;
  daySkyU.top.value.set(sk[0]);
  daySkyU.mid.value.set(sk[1]);
  daySkyU.bot.value.set(w === 'rain' ? W0.storm.fog : (world ? world.fogColor : 0xbfd2d6));
  daySkyU.sunAmt.value = w === 'rain' ? 0 : 1;
  cloudMat.color.set(w === 'rain' ? 0x8a949b : w === 'night' ? 0x2a3550 : W0 === WORLDS.volcano ? 0x9a8580 : 0xffffff);
  cloudMat.opacity = w === 'rain' ? 1 : w === 'night' ? 0.5 : 0.9;
  clouds.children.forEach((c, i) => { c.visible = w === 'rain' || i % 3 !== 0; });
}
function updateSky(dt) {
  const mult = game && game.weather === 'rain' ? 3 : 1;
  clouds.rotation.y += 0.0012 * mult * dt;
  nightSky.position.copy(camera.position); daySky.position.copy(camera.position);
}
skyWeather('day');

// ======================================================================
// Turn guidance: what-now hint, best step and danger markers
// ======================================================================
function emojiTex(e) {
  return canvasTex(128, 128, (g, w) => { g.font = '96px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, w / 2, w / 2 + 6); });
}
const MARK = {
  star: new THREE.SpriteMaterial({ map: emojiTex('⭐'), transparent: true, depthTest: false }),
  warn: new THREE.SpriteMaterial({ map: emojiTex('⚠️'), transparent: true, depthTest: false }),
};
function goalFor(team) { return aiGoal(team); }
function goalText(team) {
  const foe = other(team), F = fieldTo(goalFor(team)), d = F[K(team.x, team.y)];
  const steps = isFinite(d) ? ` (~${Math.max(1, Math.round(d))} steps)` : '';
  if (game.carrier === team) return `💰 Carry the chest home to your camp ⛺${steps}`;
  if (game.carrier === foe) return `⚔️ ${foe.name} have the chest! Catch them and win a fight to steal it`;
  if (game.dug) return '💰 The chest is dug up!';
  if (team.pieces.size < 3) return `💎 Find a glowing shrine for a map piece (${team.pieces.size}/3)${steps}`;
  return `⛏️ Dig at the red X beside ${PLACES[world.setting].landmark}${steps}`;
}
function tileScore(team, kk, F) {
  const x = kk % W, y = (kk / W) | 0;
  if (!isFinite(F[kk])) return Infinity;
  let s = F[kk];
  if (world.quick.has(kk) && !(team.items.rope > 0)) s += 4;
  if (world.crateObjs.some(c => !c.taken && c.x === x && c.y === y)) s -= 1.5;
  if (world.animals.some(a => man(a, { x, y }) <= 1)) s += team.items.torch > 0 ? 0.5 : 3;
  return s;
}
function bestTile(team) {
  const F = fieldTo(goalFor(team));
  let best = null, bs = Infinity;
  for (const k in game.reach.dist) { const s = tileScore(team, +k, F); if (s < bs) { bs = s; best = +k; } }
  return best;
}
function dangerAt(team, x, y) {
  return world.animals.some(a => man(a, { x, y }) <= 1) || (world.quick.has(K(x, y)) && !(team.items.rope > 0));
}
function markSprite(mat, x, y, size = 0.9) {
  const c = tileCenter(x, y), sp = new THREE.Sprite(mat);
  sp.scale.setScalar(size); sp.position.set(c.x, Math.max(groundY(c.x, c.z), waterY()) + 1.0, c.z); sp.renderOrder = 5;
  world.hl.add(sp);
  return sp;
}

// ======================================================================
// Difficulty levels (vs computer)
// ======================================================================
const LEVELS = {
  easy: { sim: -0.15, noise: 2.5, trap: 0, foeHp: -1, animalRange: -1 },
  normal: { sim: 0, noise: 0.5, trap: 0.4, foeHp: 0, animalRange: 0 },
  hard: { sim: 0.12, noise: 0.05, trap: 1, foeHp: 1, animalRange: 1 },
};
let difficulty = localStorage.getItem('tr_diff') || 'normal';
const curDiff = () => (CAMP.isle ? CAMP.isle.diff : difficulty);
const LV = () => mode === 'ai' ? LEVELS[curDiff()] : LEVELS.normal;
const hpAdj = team => team.ai ? 0 : LV().foeHp;

// ======================================================================
// First-game tutorial + help
// ======================================================================
const TUT = { done: localStorage.getItem('tr_tut') === '1', roll: false, move: false };
async function tutorial(step) {
  if (TUT.done || TUT[step]) return;
  TUT[step] = true;
  if (step === 'roll') await showNote('🎲', 'Your turn!', 'Tap the big 🎲 button (bottom right) to roll the dice. Your crew can then march that many steps. Jungle squares cost 2 steps, unless you have a machete.');
  if (step === 'move') await showNote('👆', 'Pick where to march', 'The glowing squares show where you can go. Orange squares start an adventure: rafting or climbing. Tap a square to see the route, then tap it again to march.');
  if (step === 'goal') {
    await showNote('🗺️', 'How to win', 'Your treasure map is torn. Visit 2 glowing 💎 shrines to collect the missing pieces. Then the red X appears: dig up the chest and carry it back to your camp ⛺. The "What now?" hint at the top always tells you the next goal. Good luck, explorer!');
    TUT.done = true; localStorage.setItem('tr_tut', '1');
  }
}

// ======================================================================
// Hide trees that stand between the camera and what it is looking at
// ======================================================================
const ZERO_M4 = new THREE.Matrix4().makeScale(0, 0, 0);
function updateTreeOcclusion(dt) {
  if (!world || !world.trees) return;
  world.treeTimer -= dt; if (world.treeTimer > 0) return;
  world.treeTimer = 0.12;
  const a = camera.position, b = (cam.mode === 'free' ? controls.target : cam.goalTarget);
  const bx = b.x, by = b.y + 0.8, bz = b.z, dx = bx - a.x, dy = by - a.y, dz = bz - a.z, L2 = dx * dx + dz * dz || 1;
  let changed = false;
  for (const t of world.trees) {
    let u = ((t.x - a.x) * dx + (t.z - a.z) * dz) / L2;
    u = Math.max(0, Math.min(1, u));
    const px = a.x + dx * u - t.x, pz = a.z + dz * u - t.z, y = a.y + dy * u;
    const block = cam.view === 'orbit' && u > 0.02 && px * px + pz * pz < t.r * t.r && y < t.top + 0.4 && y > t.y0 - 0.5;
    if (block !== t.hidden) { t.hidden = block; changed = true; }
  }
  if (!changed) return;
  for (const { mesh, list } of world.treeMeshes) {
    for (let i = 0; i < list.length; i++) mesh.setMatrixAt(i, list[i].tree && list[i].tree.hidden ? ZERO_M4 : list[i].m);
    mesh.instanceMatrix.needsUpdate = true;
  }
}

// ======================================================================
// Humans (rigged, animated soldier model) and crews
// ======================================================================
let soldier = null;
const FORM = [[0, 0.5], [-0.6, 0], [0.6, 0], [-0.32, -0.6], [0.32, -0.6]];

function makeHuman(tint, scale, ringColor) {
  const model = SkeletonUtils.clone(soldier.scene);
  model.scale.setScalar(scale);
  model.rotation.y = MODEL_YAW;
  const mats = [];
  model.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      o.material = o.material.clone(); o.material.color.multiply(tint); mats.push(o.material);
    }
  });
  const wrap = new THREE.Group();
  wrap.add(model);
  if (ringColor !== null) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.34, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.85, depthWrite: false }));
    ring.position.y = 0.05; ring.renderOrder = 3; wrap.add(ring);
  }
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  soldier.animations.forEach(c => { actions[c.name] = mixer.clipAction(c); });
  actions.Idle.play(); actions.Idle.time = Math.random() * 3;
  return { wrap, model, mixer, actions, mats, cur: 'Idle', lunge: 0, lungeDir: new V3(), flash: 0, flashColor: new THREE.Color(1, 0, 0), speed: 0 };
}
function setAnim(h, name, scale = 1) {
  if (h.cur !== name) {
    const a = h.actions[name], b = h.actions[h.cur];
    a.reset(); a.play(); a.crossFadeFrom(b, 0.25, false);
    h.cur = name;
  }
  h.actions[name].timeScale = scale;
}
function addFlag(h, color) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.1, 6), MAT.bark);
  pole.position.set(-0.22, 1.05, -0.22); h.wrap.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.38, 6, 1),
    new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.8 }));
  cloth.geometry.translate(0.3, 0, 0);
  cloth.position.set(-0.22, 1.9, -0.22); cloth.castShadow = true; h.wrap.add(cloth);
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ color }));
  marker.position.y = 2.6; h.wrap.add(marker);
  h.cloth = cloth; h.marker = marker; h.pole = pole;
}

function createCrew(team) {
  const tint = team.id === 0 ? new THREE.Color(1, 0.9, 0.86) : new THREE.Color(0.88, 0.93, 1);
  const c = tileCenter(team.x, team.y);
  team.cx = c.x; team.cz = c.z;
  team.heading = team.startX === 0 ? Math.PI / 2 : -Math.PI / 2;
  team.formScale = 1; team.fixedY = null; team.snap = true; team.route = null;
  team.members.forEach((m, i) => {
    m.h = makeHuman(tint, i === 0 ? 0.9 : 0.8 + rng() * 0.06, team.color);
    if (i === 0) {
      addFlag(m.h, team.id === 0 && !team.ai && goldFlag() ? 0xf2c14e : team.color);
      team.torchLight = new THREE.PointLight(0xffa040, 0, 8, 2);
      team.torchLight.position.set(0.3, 1.8, 0.3); m.h.wrap.add(team.torchLight);
    }
    world.group.add(m.h.wrap);
  });
}

function makeGang(foe, near) {
  // A gang of 3 bandits/pirates that ambushes `near` (a crew)
  const gang = { id: -1, name: foe.name, members: [], cx: 0, cz: 0, heading: 0, formScale: 1, fixedY: null, snap: true, route: null };
  let best = null;
  for (let k = 0; k < 12; k++) {
    const a = near.heading + (k % 2 ? 1 : -1) * Math.floor((k + 1) / 2) * 0.5;
    const x = near.cx + Math.sin(a) * 2.8, z = near.cz + Math.cos(a) * 2.8;
    if (heightAt(x, z) > WATER_Y + 0.15 && heightAt(x, z) < 2) { best = { x, z, a }; break; }
  }
  if (!best) best = { x: near.cx - Math.sin(near.heading) * 2.8, z: near.cz - Math.cos(near.heading) * 2.8, a: near.heading + Math.PI };
  gang.cx = near.cx + Math.sin(best.a) * 10; gang.cz = near.cz + Math.cos(best.a) * 10;
  gang.heading = best.a + Math.PI;
  for (let i = 0; i < 3; i++) {
    const h = makeHuman(new THREE.Color(0.42, 0.36, 0.32), 0.82, 0x222222);
    gang.members.push({ hp: 1, h });
    world.group.add(h.wrap);
  }
  game.groups.push(gang);
  gang.target = best;
  return gang;
}
async function removeGang(gang) {
  const away = Math.atan2(gang.cx - game.groups[0].cx, gang.cz - game.groups[0].cz);
  await moveAlong(gang, [{ x: gang.cx + Math.sin(gang.heading + Math.PI) * 12, z: gang.cz + Math.cos(gang.heading + Math.PI) * 12 }], 4.5);
  gang.members.forEach(m => world && world.group.remove(m.h.wrap));
  game.groups = game.groups.filter(g => g !== gang);
  void away;
}

function moveAlong(group, pts, speed = 3.2) {
  if (online() && NET.live && pts.length && game && world) {
    const ai = world.animals.indexOf(group), who = game.teams.includes(group) ? 'T' + group.id : ai >= 0 ? 'A' + ai : null;
    if (who) netSend({ t: 'mv', who, pts: pts.map(p => [Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100]), sp: speed });
  }
  return new Promise(res => {
    if (!pts.length) return res();
    group.route = pts; group.routeIdx = 0; group.routeSpeed = speed; group.routeDone = res;
  });
}

function updateGroup(g, dt) {
  if (g.route) {
    const tgt = g.route[g.routeIdx];
    const dx = tgt.x - g.cx, dz = tgt.z - g.cz, d = Math.hypot(dx, dz), step = g.routeSpeed * dt;
    if (d > 0.01) g.heading = Math.atan2(dx, dz);
    if (d <= step) {
      g.cx = tgt.x; g.cz = tgt.z; g.routeIdx++;
      if (g.routeIdx >= g.route.length) { const r = g.routeDone; g.route = null; r && r(); }
    } else { g.cx += dx / d * step; g.cz += dz / d * step; }
  }
  const sh = Math.sin(g.heading), ch = Math.cos(g.heading);
  g.members.forEach((m, i) => {
    const h = m.h;
    if (m.hp <= 0) { h.wrap.visible = false; return; }
    h.wrap.visible = true;
    const hideMe = fpv.hide === m;
    if (h.hiddenFPV !== hideMe) { h.hiddenFPV = hideMe; [h.model, h.pole, h.cloth, h.marker].forEach(o => o && (o.visible = !hideMe)); }
    const [lx, lz] = FORM[i];
    let tx = g.cx + (lx * ch + lz * sh) * g.formScale;
    let tz = g.cz + (-lx * sh + lz * ch) * g.formScale;
    if (h.lunge > 0) {
      h.lunge = Math.max(0, h.lunge - dt * 2.2);
      const k = Math.sin(h.lunge * Math.PI) * 1.3;
      tx += h.lungeDir.x * k; tz += h.lungeDir.z * k;
    }
    const w = h.wrap.position, px = w.x, pz = w.z;
    const f = g.snap ? 1 : 1 - Math.exp(-dt * (h.lunge > 0 ? 25 : 7));
    w.x += (tx - w.x) * f; w.z += (tz - w.z) * f;
    const ty = g.fixedY !== null ? g.fixedY + Math.sin(performance.now() / 300) * 0.04 : groundY(w.x, w.z);
    w.y = g.snap ? ty : w.y + (ty - w.y) * Math.min(1, dt * 12);
    const sp = dt > 0 ? Math.hypot(w.x - px, w.z - pz) / dt : 0;
    h.speed = h.speed * 0.8 + sp * 0.2;
    let face = g.heading;
    if (h.speed > 0.7 && h.lunge <= 0) face = Math.atan2(w.x - px, w.z - pz);
    h.wrap.rotation.y = g.snap ? face : lerpAngle(h.wrap.rotation.y, face, 1 - Math.exp(-dt * 10));
    if (h.lunge > 0) setAnim(h, 'Run', 1.4);
    else if (h.speed > 2.2) setAnim(h, 'Run', clamp(h.speed / 4.2, 0.7, 1.3));
    else if (h.speed > 0.35) setAnim(h, 'Walk', clamp(h.speed / 1.6, 0.6, 1.4));
    else setAnim(h, 'Idle');
    h.mixer.update(dt);
    h.flash = Math.max(0, h.flash - dt);
    const e = h.flash * 2.2;
    h.mats.forEach(mt => mt.emissive && mt.emissive.setRGB(h.flashColor.r * e, h.flashColor.g * e, h.flashColor.b * e));
    if (h.cloth) { h.cloth.rotation.y = Math.sin(performance.now() / 250 + i) * 0.35; h.marker.position.y = 2.6 + Math.sin(performance.now() / 400) * 0.1; h.marker.rotation.y += dt * 2; }
  });
  g.snap = false;
}

// ======================================================================
// Wild animals: rigged CC0 models, recoloured in code
// ======================================================================
const ANIMALS = {
  tiger: { file: 'Cat', size: 1.9, yaw: -Math.PI / 2, idle: 'Idle', walk: 'Walking', name: 'Tiger', hp: 6 },
  croc: { file: 'Crocodile', size: 2.3, yaw: 0, idle: 'idle-loop', walk: 'walk-loop', name: 'Crocodile', hp: 7 },
  piranha: { file: 'Piranha', size: 0.75, yaw: 0, idle: 'Swimming', walk: 'Swimming', name: 'Piranha' },
  eagle: { file: 'Eagle', size: 2.2, yaw: 0, idle: 'Flying', walk: 'Flying', name: 'Eagle' },
};
const animalGltf = {}, animalMats = {};
const TIGER_U = { stripeCol: { value: new THREE.Color(0x0a0605) }, stripeAmt: { value: 1 }, stripeGlow: { value: new THREE.Color(0) } };
function tigerMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xe8781e, roughness: 0.7 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, TIGER_U);
    sh.vertexShader = 'varying vec3 vStripe;\n' + sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n  vStripe = transformed;');
    sh.fragmentShader = 'varying vec3 vStripe;\nuniform vec3 stripeCol; uniform float stripeAmt; uniform vec3 stripeGlow;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float st = sin(vStripe.x * TIGER_FREQ + sin(vStripe.y * TIGER_FREQ * 0.45) * 1.7 + sin(vStripe.z * TIGER_FREQ * 0.35) * 0.9);
      float stM = smoothstep(0.5, 0.72, st) * stripeAmt;
      diffuseColor.rgb = mix(diffuseColor.rgb, stripeCol, stM);`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += stripeGlow * stM;`);
  };
  return m;
}
const ANIMAL_COLORS = {
  tiger: { Grey: 'tiger', White: 0xf6efe2, Pink: 0x2a1a15 },
  croc: { CrocSkin: 0x5f8a3a },
  piranha: { Brown: 0x8796a6, LightYellow: 0xe8452a, Black: 0x151515, White: 0xffffff },
  eagle: { Wings: 0x5b3a1f, Head: 0xffffff, Beak: 0xf5b21b, Claws: 0xf5b21b },
};
function prepAnimal(kind, gltf) {
  const d = ANIMALS[kind];
  animalGltf[kind] = gltf;
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf.scene, true), size = box.getSize(new V3());
  d.scale = d.size / Math.max(size.x, size.z);
  d.height = size.y * d.scale;
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const c = Math.cos(d.yaw), s = Math.sin(d.yaw);
  d.off = new V3(-(cx * c + cz * s) * d.scale, -box.min.y * d.scale, -(-cx * s + cz * c) * d.scale);
  const mats = animalMats[kind] = {};
  gltf.scene.traverse(o => {
    if (!o.isMesh || mats[o.material.name]) return;
    const nm = o.material.name.replace(/\.\d+$/, ''), col = ANIMAL_COLORS[kind][nm];
    let m;
    if (col === 'tiger') { m = tigerMaterial(); m.defines = { TIGER_FREQ: (2 * Math.PI * 6.5 / size.x).toFixed(4) }; }
    else {
      m = o.material.clone();
      if (col !== undefined) m.color.set(col);
      if ('metalness' in m) { m.metalness = 0; m.roughness = kind === 'croc' ? 0.55 : 0.75; }
    }
    mats[o.material.name] = m;
  });
}
// re-colour and rename the big cat and the river beast for the current world
function tintAnimals() {
  const B = WD().beasts;
  ANIMALS.tiger.name = B.tiger.name; ANIMALS.croc.name = B.croc.name;
  TIGER_U.stripeCol.value.set(B.tiger.stripe); TIGER_U.stripeAmt.value = B.tiger.amt; TIGER_U.stripeGlow.value.set(B.tiger.glow);
  for (const m of Object.values(animalMats.tiger || {})) if (m.defines && m.defines.TIGER_FREQ) m.color.set(B.tiger.body);
  for (const [nm, m] of Object.entries(animalMats.croc || {})) if (nm.startsWith('CrocSkin')) { m.color.set(B.croc.skin); if (m.emissive) m.emissive.set(B.croc.glow); }
}
const beastOf = a => WD().beasts[a.kind === 'tiger' ? 'tiger' : 'croc'];
function makeAnimalModel(kind) {
  const d = ANIMALS[kind], g = animalGltf[kind];
  const model = SkeletonUtils.clone(g.scene);
  model.scale.setScalar(d.scale); model.rotation.y = d.yaw; model.position.copy(d.off);
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const m = animalMats[kind][o.material.name]; if (m) o.material = m;
  });
  const wrap = new THREE.Group(); wrap.add(model);
  const mixer = new THREE.AnimationMixer(model), actions = {};
  g.animations.forEach(c => { actions[c.name] = mixer.clipAction(c); });
  actions[d.idle].play(); actions[d.idle].time = Math.random() * 2;
  return { wrap, model, mixer, actions, cur: d.idle, lunge: 0, lungeDir: new V3(), flash: 0, flashColor: new THREE.Color(), speed: 0, kind, busy: false };
}
function playOnce(h, name) {
  const a = h.actions[name]; if (!a) return;
  const prev = h.cur === name ? ANIMALS[h.kind].idle : h.cur;
  a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = 1.3; a.play();
  if (h.actions[h.cur] && h.cur !== name) a.crossFadeFrom(h.actions[h.cur], 0.12, false);
  h.cur = name; h.busy = true;
  const done = e => {
    if (e.action !== a) return;
    h.mixer.removeEventListener('finished', done);
    h.busy = false; setAnim(h, prev);
  };
  h.mixer.addEventListener('finished', done);
}

function animalCan(a, x, y) {
  if (!inB(x, y)) return false;
  const t = world.map[y][x], k = K(x, y);
  if (a.zone === 'land') {
    if (!(t === GR || t === JG || t === SD) || !passable(x, y) || world.quick.has(k)) return false;
    if ((x === world.treasure.x && y === world.treasure.y) || world.starts.some(s => s.x === x && s.y === y)) return false;
  } else if (a.zone === 'river') { if (t !== RV || isBridge(x, y)) return false; }
  else if (t !== SEA) return false;
  if (game && game.teams.some(tm => tm.x === x && tm.y === y)) return false;
  return !world.animals.some(o => o !== a && o.x === x && o.y === y);
}
function findTile(ok, cols) {
  for (let i = 0; i < 400; i++) { const x = pick(cols), y = rand(H); if (ok(x, y)) return { x, y }; }
  return null;
}
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
function addAnimal(kind, p, zone) {
  const h = makeAnimalModel(kind), c = tileCenter(p.x, p.y), d = ANIMALS[kind];
  const a = { kind, h, x: p.x, y: p.y, cx: c.x, cz: c.z, heading: rand(4) * Math.PI / 2, zone, route: null, name: d.name, pop: 1 };
  a.members = [{ hp: 1, h, role: 'Fighter' }];
  h.wrap.rotation.y = a.heading;
  world.group.add(h.wrap); world.animals.push(a);
  return a;
}
function spawnAnimals() {
  if (!animalGltf.eagle || !world) return;
  world.animals.forEach(a => world.group.remove(a.h.wrap)); world.eagles.forEach(e => world.group.remove(e.h.wrap));
  world.animals = []; world.eagles = [];
  const far = (x, y, n) => world.starts.every(s => man(s, { x, y }) >= n) && world.animals.every(a => man(a, { x, y }) >= 3);
  const nT = isleRule('tigers', world.setting === 'seashore' ? 2 : 3);
  for (let i = 0; i < nT; i++) {
    const probe = { zone: 'land' };
    const p = findTile((x, y) => animalCan(probe, x, y) && far(x, y, 5) && man({ x, y }, world.treasure) > 1 &&
      !world.shrineObjs.some(s => s.x === x && s.y === y), range(3, W - 4));
    if (p) addAnimal('tiger', p, 'land');
  }
  for (let n = 0; n < isleRule('crocs', 1); n++) for (const side of [0, 1]) {
    const probe = { zone: 'river' };
    const p = findTile((x, y) => animalCan(probe, x, y) && far(x, y, 4), side ? range(W - 5, W - 3) : range(2, 4));
    if (p) addAnimal('croc', p, 'river');
  }
  if (world.setting === 'seashore') {
    const probe = { zone: 'sea' };
    const p = findTile((x, y) => animalCan(probe, x, y) && DIRS.some(([dx, dy]) => inB(x + dx, y + dy) && world.map[y + dy][x + dx] !== SEA) && far(x, y, 4), range(2, W - 3));
    if (p) addAnimal('croc', p, 'sea');
  }
  for (let i = 0; i < 2; i++) {
    const h = makeAnimalModel('eagle');
    h.wrap.rotation.order = 'YXZ';
    world.group.add(h.wrap);
    world.eagles.push({ h, c: { x: (Math.random() - 0.5) * 6, z: (Math.random() - 0.5) * 4 }, r: 19 + Math.random() * 5, alt: 13 + Math.random() * 3, ang: Math.random() * 6.28, spd: (0.22 + Math.random() * 0.12) * (i ? 1 : -1) });
  }
}

function updateAnimal(a, dt) {
  const h = a.h;
  let moving = false;
  if (a.route) {
    moving = true;
    const tgt = a.route[a.routeIdx];
    const dx = tgt.x - a.cx, dz = tgt.z - a.cz, d = Math.hypot(dx, dz), step = a.routeSpeed * dt;
    if (d > 0.01) a.heading = Math.atan2(dx, dz);
    if (d <= step) {
      a.cx = tgt.x; a.cz = tgt.z; a.routeIdx++;
      if (a.routeIdx >= a.route.length) { const r = a.routeDone; a.route = null; r && r(); }
    } else { a.cx += dx / d * step; a.cz += dz / d * step; }
  }
  let x = a.cx, z = a.cz, hop = 0;
  if (h.lunge > 0) {
    if (!h.lunging) { h.lunging = true; if (h.actions.attack) playOnce(h, 'attack'); }
    h.lunge = Math.max(0, h.lunge - dt * 2.2);
    const k = Math.sin(h.lunge * Math.PI);
    x += h.lungeDir.x * k * 1.2; z += h.lungeDir.z * k * 1.2;
    if (a.kind === 'tiger') hop = k * 0.9;
  } else h.lunging = false;
  const water = a.zone !== 'land';
  const y = water ? waterY() - ANIMALS[a.kind].height * 0.45 : heightAt(x, z);
  h.wrap.position.set(x, y + hop, z);
  h.wrap.rotation.y = lerpAngle(h.wrap.rotation.y, a.heading, 1 - Math.exp(-dt * 8));
  if (a.pop < 1) { a.pop = Math.min(1, a.pop + dt * 1.5); h.wrap.scale.setScalar(Math.max(0.01, a.pop)); }
  if (!h.busy) {
    const d = ANIMALS[a.kind];
    if (moving) setAnim(h, d.walk, a.kind === 'tiger' ? 1.9 : 1.4); else setAnim(h, d.idle);
  }
  h.mixer.update(dt);
}
function updateWildlife(dt) {
  if (!world || !world.animals) return;
  world.animals.forEach(a => updateAnimal(a, dt));
  world.eagles.forEach(e => {
    e.ang += e.spd * dt;
    const x = e.c.x + Math.cos(e.ang) * e.r, z = e.c.z + Math.sin(e.ang) * e.r;
    e.h.wrap.position.set(x, e.alt + Math.sin(e.ang * 3) * 0.6, z);
    e.h.wrap.rotation.y = Math.atan2(-Math.sin(e.ang) * e.spd, Math.cos(e.ang) * e.spd);
    e.h.wrap.rotation.z = -Math.sign(e.spd) * 0.3;
    e.h.wrap.visible = camera.position.distanceTo(e.h.wrap.position) > 14;
    e.h.mixer.update(dt);
  });
}

function animalPath(a, tgt, steps) {
  const start = K(a.x, a.y), prev = new Map([[start, -1]]), q = [start];
  let goal = null;
  while (q.length) {
    const k = q.shift(), x = k % W, y = (k / W) | 0;
    if (man({ x, y }, tgt) <= 1) { goal = k; break; }
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, nk = K(nx, ny);
      if (!inB(nx, ny) || prev.has(nk) || !animalCan(a, nx, ny)) continue;
      prev.set(nk, k); q.push(nk);
    }
  }
  if (goal === null) return [];
  const path = [];
  for (let k = goal; k !== start; k = prev.get(k)) path.unshift({ x: k % W, y: (k / W) | 0 });
  return path.slice(0, steps);
}
async function animalFlee(a) {
  const near = game.teams.reduce((b, t) => (man(t, a) < man(b, a) ? t : b), game.teams[0]);
  let dx = a.cx - near.cx, dz = a.cz - near.cz; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
  a.h.busy = false;
  if (a.zone === 'land') await moveAlong(a, [{ x: a.cx + dx * 6, z: a.cz + dz * 6 }], 7);
  else { await sleep(500); }
  const cols = a.zone === 'river' ? (a.x < W / 2 ? range(2, 4) : range(W - 5, W - 3)) : range(2, W - 3);
  const p = findTile((x, y) => animalCan(a, x, y) && game.teams.every(t => man(t, { x, y }) >= 5), cols) || { x: a.x, y: a.y };
  const c = tileCenter(p.x, p.y);
  a.x = p.x; a.y = p.y; a.cx = c.x; a.cz = c.z; a.pop = 0; a.h.wrap.scale.setScalar(0.01);
}
async function animalAttack(team, a) {
  const nm = a.name.toLowerCase(), icon = beastOf(a).icon;
  log(`${icon} A ${nm} ${a.kind === 'tiger' ? 'pounces on' : 'lunges at'} ${team.name}!`);
  SFX.play(a.kind === 'tiger' ? 'growl' : 'snap'); if (!team.ai) slowmo(0.8, 0.4);
  a.heading = Math.atan2(team.cx - a.cx, team.cz - a.cz);
  focusOn(a.cx, a.cz);
  if (team.items.torch > 0) {
    team.items.torch--;
    log(`🔥 ${team.leader} waves a burning torch. The ${nm} runs away!`);
    if (!team.ai) { banner('🔥 Scared it off!', 'good'); }
    await sleep(900); banner(null);
    await animalFlee(a); updateUI();
    return true;
  }
  if (!team.ai) { banner(`${icon} ${a.name} attack!`, 'bad'); await sleep(900); banner(null); }
  const res = await fightScene(team, a, `the ${a.name}`, ANIMALS[a.kind].hp + hpAdj(team), team.ai ? simulate(team, 'fight') : null);
  endCinematic(team.cx, team.cz);
  damage(team, res.hits);
  if (game.over) return res.win;
  if (res.win) { team.bonus += 1; floatAt(team, '+1 move ⚡', '#ffd54a'); log(`💪 ${team.name} chased off the ${nm}! +1 move next turn.`); }
  else log(`🩸 The ${nm} mauls ${team.name} before slinking away.`);
  await animalFlee(a);
  updateUI();
  return res.win;
}
async function animalsAct() {
  const night = game.weather === 'night';
  for (const a of world.animals) {
    if (game.over) return;
    const crews = game.teams.filter(t => alive(t).length);
    let tgt = null, bd = 99;
    for (const t of crews) { const d = man(a, t); if (d < bd) { bd = d; tgt = t; } }
    if (!tgt) return;
    if (bd <= 1) { await animalAttack(tgt, a); continue; }
    const reach = (a.kind === 'tiger' ? (night ? 7 : 4) : 3) + LV().animalRange, steps = a.kind === 'tiger' ? (night ? 3 : 2) : 1;
    if (bd <= reach) {
      const path = animalPath(a, tgt, steps);
      if (!path.length) continue;
      if (a.kind === 'tiger') SFX.play('snarl');
      log(a.kind === 'tiger' ? `${beastOf(a).icon} A ${a.name.toLowerCase()} is stalking ${tgt.name}…` : `${beastOf(a).icon} A ${a.name.toLowerCase()} glides towards ${tgt.name}…`);
      focusOn(a.cx, a.cz);
      const last = path[path.length - 1];
      a.x = last.x; a.y = last.y;
      await moveAlong(a, path.map(p => tileCenter(p.x, p.y)), a.kind === 'tiger' ? 2.6 : 1.6);
      if (man(a, tgt) <= 1) { await sleep(250); await animalAttack(tgt, a); }
    } else if (Math.random() < 0.4) {
      const opts = DIRS.map(([dx, dy]) => ({ x: a.x + dx, y: a.y + dy })).filter(p => animalCan(a, p.x, p.y));
      if (opts.length) { const p = pick(opts); a.x = p.x; a.y = p.y; moveAlong(a, [tileCenter(p.x, p.y)], 1.3); }
    }
  }
}

// ======================================================================
// Camera control (follow + cinematic shots)
// ======================================================================
const cam = { mode: 'free', goalTarget: new V3(), goalPos: new V3(), offset: new V3(0, 20, 22), shake: 0, follow: false };
controls.addEventListener('start', () => { cam.follow = false; });
function focusOn(x, z) {
  cam.goalTarget.set(x, heightAt(x, z) + (cam.low ? 8 : 0), z);
  cam.follow = true;
}
function cinematic(pos, look) {
  if (cam.mode !== 'cine') cam.offset.copy(camera.position).sub(controls.target);
  cam.mode = 'cine'; controls.enabled = false;
  camera.near = clamp(pos.distanceTo(look) * 0.42, 1.5, 4); camera.updateProjectionMatrix(); // clip plants right in front of the lens
  cam.goalPos.copy(pos); cam.goalTarget.copy(look);
}
function endCinematic(x, z) {
  if (cam.view !== 'orbit') { cam.mode = 'free'; controls.enabled = false; camera.near = 0.08; camera.updateProjectionMatrix(); return; }
  cam.goalTarget.set(x, heightAt(x, z) + (cam.low ? 8 : 0), z);
  cam.goalPos.copy(cam.goalTarget).add(cam.offset);
  cam.mode = 'return';
  camera.near = 0.1; camera.updateProjectionMatrix();
  setTimeout(() => { if (cam.mode === 'return') { cam.mode = 'free'; controls.enabled = true; cam.follow = true; } }, 1200);
}
function updateCamera(dt) {
  const k = 1 - Math.exp(-dt * 2.8);
  fpv.hide = null;
  if (cam.mode === 'cine' || cam.mode === 'return') {
    camera.position.lerp(cam.goalPos, k);
    controls.target.lerp(cam.goalTarget, k);
    controls.update();
  } else if (game && cam.view === 'fpv') {
    updateFPV(dt);
  } else if (game && cam.view === 'drone') {
    updateDrone(dt);
  } else {
    if (cam.follow) {
      const d = cam.goalTarget.clone().sub(controls.target).multiplyScalar(k);
      controls.target.add(d); camera.position.add(d);
      if (d.lengthSq() < 1e-6) cam.follow = false;
    } else if (!game) {
      const a = performance.now() / 20000;
      camera.position.set(Math.sin(a) * 34, 20, Math.cos(a) * 34);
      controls.target.set(0, 0, 0);
    }
    controls.update();
    if (cam.mode === 'free' && game) {
      // when zoomed in close, clip the leaves right in front of the lens so the crew stays visible
      const nr = clamp(camera.position.distanceTo(controls.target) * 0.45 - 1, 0.1, 6);
      if (Math.abs(nr - camera.near) > 0.05) { camera.near = nr; camera.updateProjectionMatrix(); }
    }
  }
  if (cam.shake > 0) {
    cam.shake = Math.max(0, cam.shake - dt);
    camera.position.x += (Math.random() - 0.5) * cam.shake * 0.6;
    camera.position.y += (Math.random() - 0.5) * cam.shake * 0.6;
  }
  updateDroneTags();
}

// ======================================================================
// First-person explorer view (👁️) and flyable scout drone (🚁)
// ======================================================================
cam.view = 'orbit';
const fpv = { yaw: 0, pitch: -0.12, lookT: 0, pos: new V3(), bob: 0, init: false, hide: null };
const drone = { pos: new V3(), yaw: 0, pitch: -0.45, vel: new V3(), joy: { x: 0, y: 0 }, lift: 0, keys: {} };
const _eul = new THREE.Euler(0, 0, 0, 'YXZ'), _eye = new V3(), _tv = new V3();
const fpvTeam = () => viewTeam();
const fpvMember = t => t.members.find(m => m.hp > 0) || t.members[0];
function syncViewUI() {
  document.body.classList.toggle('fpv', cam.view === 'fpv');
  document.body.classList.toggle('drone', cam.view === 'drone');
  $('fpvBtn').classList.toggle('on', cam.view === 'fpv');
  $('droneBtn').classList.toggle('on', cam.view === 'drone');
  $('viewBtn').disabled = cam.view !== 'orbit';
}
function setView(v) {
  if (!game) return;
  if (v === cam.view) v = 'orbit';
  const prev = cam.view;
  cam.view = v;
  syncViewUI();
  camera.fov = 42;
  if (v === 'orbit') {
    const t = game.teams[game.cur];
    if (cam.savedOffset) cam.offset.copy(cam.savedOffset);
    if (cam.mode !== 'free') return;     // a cutscene is playing: it hands the camera back to the orbit view when it ends
    controls.target.copy(camera.position).add(new V3(0, 0, -8).applyQuaternion(camera.quaternion));
    cam.goalTarget.set(t.cx, heightAt(t.cx, t.cz) + (cam.low ? 8 : 0), t.cz);
    cam.goalPos.copy(cam.goalTarget).add(cam.savedOffset || new V3(0, 20, 22));
    camera.near = 0.1; camera.updateProjectionMatrix();
    if (cam.mode === 'free') {
      cam.mode = 'return'; controls.enabled = false;
      setTimeout(() => { if (cam.mode === 'return') { cam.mode = 'free'; controls.enabled = true; } }, 1200);
    }
    return;
  }
  if (prev === 'orbit') cam.savedOffset = camera.position.clone().sub(controls.target);
  controls.enabled = false;
  camera.near = 0.08; camera.updateProjectionMatrix();
  if (v === 'fpv') {
    const t = fpvTeam();
    fpv.yaw = t.heading + Math.PI; fpv.pitch = -0.12; fpv.init = true; fpv.lookT = 0;
    banner('👁️ First-person view', ''); setTimeout(() => banner(null), 1100);
  } else {
    _eul.setFromQuaternion(camera.quaternion, 'YXZ');
    drone.pos.copy(camera.position);
    if (prev === 'fpv') { drone.pos.y += 7; drone.pitch = -0.5; } else drone.pitch = clamp(_eul.x, -1.3, 0.4);
    drone.yaw = _eul.y; drone.vel.set(0, 0, 0);
    banner('🚁 Scout drone launched', ''); setTimeout(() => banner(null), 1100);
  }
}
function updateFPV(dt) {
  const t = fpvTeam(), m = fpvMember(t);
  if (!m.h) return;
  fpv.hide = m;
  const w = m.h.wrap.position, moving = !!t.route;
  _eye.set(w.x, w.y + 1.55, w.z);
  if (moving) { fpv.bob += dt * 9; _eye.y += Math.sin(fpv.bob) * 0.045; }
  // turn to face the way the crew walks, unless the player looked around a moment ago
  if (moving && performance.now() - fpv.lookT > 1500) fpv.yaw = lerpAngle(fpv.yaw, t.heading + Math.PI, 1 - Math.exp(-dt * 3));
  if (fpv.init) { fpv.pos.copy(_eye); fpv.init = false; } else fpv.pos.lerp(_eye, 1 - Math.exp(-dt * 12));
  camera.position.copy(fpv.pos);
  _eul.set(fpv.pitch, fpv.yaw, 0); camera.quaternion.setFromEuler(_eul);
  if (Math.abs(camera.near - 0.08) > 0.01) { camera.near = 0.08; camera.updateProjectionMatrix(); }
}
const DRONE_LIM = W * TS / 2 + 16;
function updateDrone(dt) {
  const K2 = drone.keys;
  const f = drone.joy.y + (K2.KeyW ? 1 : 0) - (K2.KeyS ? 1 : 0);
  const sd = drone.joy.x + (K2.KeyD ? 1 : 0) - (K2.KeyA ? 1 : 0);
  const u = drone.lift + (K2.KeyE ? 1 : 0) - (K2.KeyQ ? 1 : 0);
  const fx = -Math.sin(drone.yaw), fz = -Math.cos(drone.yaw), rx = Math.cos(drone.yaw), rz = -Math.sin(drone.yaw);
  const sp = 12 + Math.max(0, drone.pos.y - 10) * 0.25;
  _tv.set((fx * f + rx * sd) * sp, u * 8, (fz * f + rz * sd) * sp);
  drone.vel.lerp(_tv, 1 - Math.exp(-dt * 4));
  drone.pos.addScaledVector(drone.vel, dt);
  drone.pos.x = clamp(drone.pos.x, -DRONE_LIM, DRONE_LIM);
  drone.pos.z = clamp(drone.pos.z, -DRONE_LIM * 0.8, DRONE_LIM * 0.8);
  drone.pos.y = clamp(drone.pos.y, Math.max(heightAt(drone.pos.x, drone.pos.z), waterY()) + 2.2, 48);
  const hover = Math.sin(performance.now() / 700) * 0.05;
  camera.position.copy(drone.pos); camera.position.y += hover;
  const roll = -clamp((drone.vel.x * rx + drone.vel.z * rz) / sp, -1, 1) * 0.12;
  _eul.set(drone.pitch, drone.yaw, roll); camera.quaternion.setFromEuler(_eul);
  if (Math.abs(camera.near - 0.1) > 0.01) { camera.near = 0.1; camera.updateProjectionMatrix(); }
  $('droneAlt').textContent = `ALT ${Math.round(drone.pos.y - Math.max(0, heightAt(drone.pos.x, drone.pos.z)))} m`;
}
// look around by dragging (one finger or the mouse) in first-person and drone views
let lookPtr = null;
renderer.domElement.addEventListener('pointerdown', e => {
  if (cam.view !== 'orbit' && !MG.active) lookPtr = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
addEventListener('pointermove', e => {
  if (!lookPtr || e.pointerId !== lookPtr.id || cam.view === 'orbit' || cam.mode !== 'free' || MG.active) return;
  const dx = e.clientX - lookPtr.x, dy = e.clientY - lookPtr.y;
  lookPtr.x = e.clientX; lookPtr.y = e.clientY;
  const o = cam.view === 'fpv' ? fpv : drone, sens = 0.0045 * (camera.fov / 42);
  o.yaw += dx * sens; o.pitch = clamp(o.pitch + dy * sens, -1.35, 0.9);
  if (cam.view === 'fpv') fpv.lookT = performance.now();
});
addEventListener('pointerup', e => { if (lookPtr && e.pointerId === lookPtr.id) lookPtr = null; });
addEventListener('pointercancel', e => { if (lookPtr && e.pointerId === lookPtr.id) lookPtr = null; });
addEventListener('keydown', e => { if (cam.view === 'drone' && !(e.target && e.target.tagName === 'INPUT')) drone.keys[e.code] = true; });
addEventListener('keyup', e => { drone.keys[e.code] = false; });
addEventListener('blur', () => { drone.keys = {}; });
// drone scanner: floating tags over shrines, crates, animals, the rival crew and the X
const TAGMAT = Object.fromEntries(Object.entries({ shrine: '💎', crate: '📦', tiger: '🐅', croc: '🐊', red: '🔴', blue: '🔵', x: '❌', camp: '⛺' })
  .map(([k, e]) => [k, new THREE.SpriteMaterial({ map: emojiTex(e), transparent: true, depthTest: false })]));
const tagPool = [];
const tagGroup = new THREE.Group(); scene.add(tagGroup);
function updateDroneTags() {
  const on = !!(game && world && cam.view === 'drone' && cam.mode === 'free');
  tagGroup.visible = on;
  if (!on) return;
  const v = viewTeam(), list = [];
  for (const sh of world.shrineObjs) if (!v.pieces.has(sh.id)) list.push(['shrine', sh.gem.position.x, sh.gy + 1, sh.gem.position.z]);
  for (const c of world.crateObjs) if (!c.taken) list.push(['crate', c.mesh.position.x, c.mesh.position.y + 1.2, c.mesh.position.z]);
  for (const a of world.animals) list.push([beastOf(a).icon, a.cx, Math.max(heightAt(a.cx, a.cz), waterY()) + 2, a.cz]);
  for (const t of game.teams) list.push([t.id ? 'blue' : 'red', t.cx, groundY(t.cx, t.cz) + 3.4, t.cz]);
  if (v.pieces.size >= 3 && !game.dug) { const c = tileCenter(world.treasure.x, world.treasure.y); list.push(['x', c.x, heightAt(c.x, c.z) + 1.6, c.z]); }
  if (game.carrier === v) { const c = tileCenter(v.startX, v.startY); list.push(['camp', c.x, heightAt(c.x, c.z) + 2.4, c.z]); }
  while (tagPool.length < list.length) { const sp = new THREE.Sprite(TAGMAT.shrine); sp.renderOrder = 9; tagPool.push(sp); tagGroup.add(sp); }
  tagPool.forEach((sp, i) => {
    const it = list[i];
    sp.visible = !!it;
    if (!it) return;
    sp.material = TAGMAT[it[0]] || emojiMat(it[0]);
    sp.position.set(it[1], it[2], it[3]);
    sp.scale.setScalar(clamp(camera.position.distanceTo(sp.position) * 0.055, 0.9, 3.2));
  });
}

// ======================================================================
// Highlights & picking
// ======================================================================
const HL = {
  move: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false }),
  adv: new THREE.MeshBasicMaterial({ color: 0xff9a1a, transparent: true, opacity: 0.5, depthWrite: false }),
  hover: new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.6, depthWrite: false }),
  dot: new THREE.MeshBasicMaterial({ color: 0xffd54a }),
};
const dotGeo = new THREE.SphereGeometry(0.12, 10, 8);
function tilePatch(tx, ty, mat, lift = 0.08) {
  const c = tileCenter(tx, ty);
  const geo = new THREE.PlaneGeometry(TS * 0.9, TS * 0.9, 6, 6).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(groundY(p.getX(i) + c.x, p.getZ(i) + c.z), waterY()) + lift);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(c.x, 0, c.z); m.renderOrder = 2;
  return m;
}
function clearHL() {
  if (!world) return;
  while (world.hl.children.length) { const c = world.hl.children.pop(); if (!c.isSprite && c.geometry !== dotGeo) c.geometry.dispose(); }
}
function drawHighlights() {
  clearHL();
  if (!game || game.state !== 'move' || !game.reach) return;
  const t = game.teams[game.cur];
  for (const k in game.reach.dist) {
    const kk = +k, x = kk % W, y = Math.floor(kk / W);
    if (x === t.x && y === t.y) continue;
    const obst = stops(x, y);
    world.hl.add(tilePatch(x, y, obst ? HL.adv : HL.move));
  }
  const hv = game.hover;
  if (hv && game.reach.dist[K(hv.x, hv.y)] !== undefined && !(hv.x === t.x && hv.y === t.y)) {
    world.hl.add(tilePatch(hv.x, hv.y, HL.hover, 0.1));
    pathTo(game.reach, hv.x, hv.y).slice(1).forEach(p => {
      const c = tileCenter(p.x, p.y);
      const d = new THREE.Mesh(dotGeo, HL.dot);
      d.position.set(c.x, Math.max(groundY(c.x, c.z), waterY()) + 0.35, c.z);
      world.hl.add(d);
    });
  }
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pickTile(e) {
  if (!world) return null;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(world.terrain)[0];
  if (!hit) return null;
  const tx = Math.floor(hit.point.x / TS + W / 2), ty = Math.floor(hit.point.z / TS + H / 2);
  return inB(tx, ty) ? { x: tx, y: ty } : null;
}
let downAt = null;
renderer.domElement.addEventListener('pointerdown', e => {
  downAt = { x: e.clientX, y: e.clientY };
  if (MG.active && MG.active.mode === 'tap') MG.active.input('act');
});
renderer.domElement.addEventListener('pointermove', e => {
  if (!game || game.state !== 'move') return;
  const t = pickTile(e);
  if ((t && game.hover && t.x === game.hover.x && t.y === game.hover.y) || (!t && !game.hover)) return;
  game.hover = t; drawHighlights();
});
renderer.domElement.addEventListener('pointerup', e => {
  if (MG.active) {
    if (MG.active.mode === 'swipe' && downAt) {
      const dx = e.clientX - downAt.x;
      if (Math.abs(dx) > 35) MG.active.input(dx < 0 ? 'left' : 'right'); else MG.active.input('tap', e.clientX / innerWidth);
    }
    return;
  }
  if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 12) return;
  if (!game || game.state !== 'move') return;
  const p = pickTile(e), team = game.teams[game.cur];
  if (!p || game.reach.dist[K(p.x, p.y)] === undefined || (p.x === team.x && p.y === team.y)) return;
  // finger: first tap previews the route, second tap on the same spot marches
  if (e.pointerType !== 'mouse' && !(game.hover && game.hover.x === p.x && game.hover.y === p.y)) { game.hover = p; drawHighlights(); return; }
  performMove(team, pathTo(game.reach, p.x, p.y));
});

// ======================================================================
// Teams (logic)
// ======================================================================
function makeTeam(id, leader, start, ai) {
  return {
    id, ai, leader, name: id === 0 ? 'Red Raiders' : 'Blue Rangers', color: TEAM_COLORS[id], css: id === 0 ? '#e0473c' : '#3b7be0',
    x: start.x, y: start.y, startX: start.x, startY: start.y,
    members: ROLES.map((r, i) => ({ ...r, name: i === 0 ? leader : CREW[id][i - 1], hp: 3, max: 3 })),
    stunned: false, bonus: 0, turnStart: { x: start.x, y: start.y },
    pieces: new Set(['own']), items: {}, machete: 0, compass: 0,
    get ropeBonus() { return this.items.rope > 0; }, get logsBonus() { return this.items.logs > 0; },
  };
}
const alive = t => t.members.filter(m => m.hp > 0);
const has = (t, role) => t.members.some(m => m.role === role && m.hp > 0);
const other = t => game.teams[1 - t.id];

function damage(team, n) {
  if (n > 0 && game && !game.over) { floatAt(team, `−${n} ❤️`, '#ff5a4a'); SFX.play('hit'); }
  for (let i = 0; i < n; i++) {
    const a = alive(team);
    if (!a.length) break;
    const m = pick(a);
    m.hp--;
    if (m.h) { m.h.flash = 0.5; m.h.flashColor.setRGB(1, 0, 0); }
    if (m.hp === 0) log(`🤕 ${m.name} (${team.name} ${m.role}) is too hurt to continue!`);
  }
  updateUI();
  if (!alive(team).length && !game.over) endGame(other(team), `${team.name} has no one left standing. ${other(team).leader}'s crew claims the treasure!`);
}

// ======================================================================
// UI: log, crew cards, parchment maps
// ======================================================================
function log(msg, alt) {
  if (online() && NET.live && alt !== false) netSend({ t: 'log', s: alt === undefined ? msg : alt });
  const li = document.createElement('li'); li.textContent = msg;
  const ul = $('log'); ul.prepend(li);
  while (ul.children.length > 50) ul.lastChild.remove();
}
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function buildSide() {
  const side = $('side'); side.innerHTML = '';
  game.teams.forEach(t => {
    const card = document.createElement('div');
    card.className = 'card'; card.id = 'card' + t.id;
    const who = mode === 'ai' ? (t.ai ? ' 🤖' : ' (you)') : online() ? (t.ai ? ' 🌐' : ' (you)') : '';
    card.innerHTML = `<div class="head" style="background:${t.css}"><div><h3>${t.name}${who}</h3><small>Leader: ${esc(t.leader)}</small></div><div style="font-size:22px">${t.id ? '🔵' : '🔴'}</div></div>
      <div class="members" id="mem${t.id}"></div><div class="status" id="st${t.id}"></div>
      <div class="mapLabel">📜 ${t.name}' treasure map</div><canvas width="504" height="336" id="map${t.id}" title="Tap to open the big map"></canvas>`;
    side.appendChild(card);
    drawParchment($('map' + t.id), t);
    $('map' + t.id).onclick = () => openBigMap(t);
  });
}
let mapKey = '', mapTimer = 0, bigMapTeam = null;
function refreshMaps(dt) {
  if (!game || !$('map0')) return;
  mapTimer -= dt; if (mapTimer > 0) return; mapTimer = 0.2;
  const key = game.teams.map(t => `${(t.cx * 2) | 0},${(t.cz * 2) | 0}`).join('|');
  if (key === mapKey) return;
  mapKey = key;
  game.teams.forEach(t => drawParchment($('map' + t.id), t));
  if (bigMapTeam && $('bigMap').classList.contains('show')) drawParchment($('bigMapCanvas'), bigMapTeam);
}
function openBigMap(t) {
  bigMapTeam = t;
  const cv = $('bigMapCanvas');
  cv.width = 1260; cv.height = 840;
  drawParchment(cv, t);
  $('bigMapTitle').textContent = `📜 ${t.name}' treasure map`;
  $('bigMap').classList.add('show');
}
$('bigMap').onclick = () => $('bigMap').classList.remove('show');
const ITEMS = {
  rope: { icon: '🪢', name: 'Rope', desc: 'Easier climbs, and it pulls you out of quicksand.' },
  medkit: { icon: '🩹', name: 'Medkit', desc: 'Use it to heal a hurt crew member.' },
  machete: { icon: '🔪', name: 'Machete', desc: 'Use it to hack through jungle at full speed for 3 turns.' },
  logs: { icon: '🪵', name: 'Spare logs', desc: 'Your next raft gets an extra life.' },
  torch: { icon: '🔥', name: 'Torch', desc: 'Scares off the next tiger or crocodile.' },
  compass: { icon: '🧭', name: 'Compass', desc: 'Use it for +2 on your next roll.' },
  trap: { icon: '🪤', name: 'Trap', desc: 'Use it to hide a trap on your tile for the rival crew.' },
};
const LOOT = ['rope', 'rope', 'medkit', 'medkit', 'machete', 'logs', 'torch', 'torch', 'compass', 'trap', 'trap'];
const viewTeam = () => mode === 'ai' ? game.teams[0] : online() ? game.teams[NET.me] : game.teams[game.cur];
function updateVisibility() {
  if (!world || !game) return;
  const v = viewTeam();
  world.xMark.visible = !game.dug && !game.over && v.pieces.size >= 3;
  world.traps.forEach(t => { t.mesh.visible = t.sprung || t.owner === v.id; });
}
function updateUI() {
  if (!game) return;
  game.teams.forEach(t => {
    $('mem' + t.id).innerHTML = t.members.map(m =>
      `<div class="member ${m.hp <= 0 ? 'out' : ''}"><span>${m.icon} ${esc(m.name)} <small style="opacity:.6">${m.role}</small></span><span>${'❤️'.repeat(Math.max(0, m.hp))}${'🖤'.repeat(m.max - Math.max(0, m.hp))}</span></div>`).join('');
    const s = [`🧩 ${t.pieces.size}/3`];
    const inv = Object.entries(t.items).filter(([, v]) => v > 0).map(([k, v]) => ITEMS[k].icon + (v > 1 ? '×' + v : '')).join(' ');
    if (inv) s.push(inv);
    if (game.carrier === t) s.push('💰 Has the chest!');
    if (t.machete > 0) s.push(`🔪 ${t.machete}`);
    if (t.compass) s.push(`🧭 +${t.compass}`);
    if (t.stunned) s.push('💫 Stunned');
    if (t.bonus) s.push(`⚡ +${t.bonus}`);
    $('st' + t.id).textContent = s.join(' · ');
    $('card' + t.id).classList.toggle('active', game.cur === t.id && !game.over);
    drawParchment($('map' + t.id), t);
  });
  const t = game.teams[game.cur];
  $('turnLabel').textContent = online() && !t.ai ? `${t.id ? '🔵' : '🔴'} Your turn` : `${t.id ? '🔵' : '🔴'} ${t.leader}'s turn`;
  $('turnLabel').style.background = t.css;
  $('goalChip').textContent = game.over ? '🏆 Game over' : '❓ What now? ' + goalText(viewTeam());
  placeHud();
  updateVisibility();
  renderActions();
}
function renderActions() {
  const el = $('actions'), t = game && game.teams[game.cur];
  const show = !!game && !game.over && game.state === 'roll' && !t.ai;
  $('fab').style.display = show ? 'grid' : 'none';
  el.innerHTML = '';
  if (!show) return;
  for (const k of ['medkit', 'compass', 'machete', 'trap']) {
    if (!(t.items[k] > 0)) continue;
    const b = document.createElement('button');
    b.className = 'act'; b.title = ITEMS[k].desc;
    b.innerHTML = `<span>${ITEMS[k].icon}</span><small>${ITEMS[k].name}${t.items[k] > 1 ? ' ×' + t.items[k] : ''}</small>`;
    b.onclick = () => useItem(t, k);
    el.appendChild(b);
  }
}
function useItem(t, k) {
  if (!(t.items[k] > 0)) return false;
  if (k === 'medkit') {
    const m = t.members.filter(m => m.hp < m.max).sort((a, b) => a.hp - b.hp)[0];
    if (!m) { log('🩹 Nobody is hurt right now.', false); return false; }
    m.hp = Math.min(m.max, m.hp + 2);
    floatAt(t, '+2 ❤️', '#6dff8a'); SFX.play('good');
    log(`🩹 ${t.name} patch up ${m.name} (${m.hp}/${m.max} ❤️).`);
  } else if (k === 'compass') { t.compass += 2; log(`🧭 ${t.leader} checks the compass: +2 on the next roll.`); }
  else if (k === 'machete') { t.machete = 3; log(`🔪 ${t.name} sharpen their machete: jungle costs no extra moves for 3 turns.`); }
  else if (k === 'trap') {
    const bad = world.traps.some(p => p.x === t.x && p.y === t.y) || game.teams.some(o => o.startX === t.x && o.startY === t.y) ||
      (t.x === world.treasure.x && t.y === world.treasure.y) || world.shrineObjs.some(s => s.x === t.x && s.y === t.y) || isBridge(t.x, t.y);
    if (bad) { if (!t.ai) log('🪤 You cannot hide a trap here.', false); return false; }
    const mesh = makeTrapMesh(), c = tileCenter(t.x, t.y);
    const px = c.x + (Math.random() - 0.5) * 0.6, pz = c.z + (Math.random() - 0.5) * 0.6;
    mesh.position.set(px, groundY(px, pz) + 0.02, pz); world.group.add(mesh);
    world.traps.push({ x: t.x, y: t.y, owner: t.id, mesh, sprung: false });
    log(t.ai && mode !== '2p' ? `🤫 ${t.name} are up to something sneaky…` : `🪤 ${t.name} hide a trap here. The rivals can't see it!`, `🤫 ${t.name} are up to something sneaky…`);
  }
  t.items[k]--;
  updateUI();
  return true;
}
function showNote(icon, title, text) {
  return new Promise(res => {
    $('noteIcon').textContent = icon; $('noteTitle').textContent = title; $('noteText').textContent = text;
    $('note').classList.add('show');
    const close = () => { $('note').classList.remove('show'); $('note').onpointerup = null; res(); };
    setTimeout(() => { $('note').onpointerup = close; }, 350);
  });
}
function drawParchment(cv, team) {
  const g = cv.getContext('2d'), w = cv.width, h = cv.height, s = w / W, k = s / 12, n = team.pieces.size;
  const map = world.map, ink = '#4a3018', inkA = a => `rgba(74,48,24,${a})`;
  const cx = x => x * s + s / 2, cy = y => y * s + s / 2;
  const R = (a, b, c) => hr(a, b, c + 101 + team.id * 7);
  g.save();
  g.clearRect(0, 0, w, h);
  g.lineCap = 'round'; g.lineJoin = 'round';
  // ---- torn outline ----
  const J = (i, c) => (1.2 + hr(i, c, 31 + team.id) * 3.8) * k, st = 6 * k;
  const edge = new Path2D();
  edge.moveTo(J(0, 1), J(0, 2));
  for (let x = st; x < w; x += st) edge.lineTo(x, J(x | 0, 3));
  for (let y = st; y < h; y += st) edge.lineTo(w - J(y | 0, 4), y);
  for (let x = w - st; x > 0; x -= st) edge.lineTo(x, h - J(x | 0, 5));
  for (let y = h - st; y > 0; y -= st) edge.lineTo(J(y | 0, 6), y);
  edge.closePath();
  g.clip(edge);
  // ---- aged paper ----
  const pg = g.createRadialGradient(w * 0.5, h * 0.45, h * 0.1, w * 0.5, h * 0.5, w * 0.62);
  pg.addColorStop(0, '#f2e4bd'); pg.addColorStop(0.65, '#e5cd96'); pg.addColorStop(1, '#c49a5a');
  g.fillStyle = pg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700 * k; i++) {
    g.fillStyle = `rgba(${90 + R(i, 1, 0) * 60 | 0},${55 + R(i, 2, 0) * 40 | 0},20,${0.05 + R(i, 3, 0) * 0.12})`;
    g.fillRect(R(i, 4, 0) * w, R(i, 5, 0) * h, (0.6 + R(i, 6, 0) * 1.4) * k, (0.6 + R(i, 7, 0) * 1.4) * k);
  }
  for (let i = 0; i < 5; i++) { // tea stains
    const x = R(i, 8, 1) * w, y = R(i, 9, 1) * h, r = (8 + R(i, 10, 1) * 22) * k;
    const sg = g.createRadialGradient(x, y, r * 0.6, x, y, r);
    sg.addColorStop(0, 'rgba(150,100,40,.06)'); sg.addColorStop(0.9, 'rgba(130,80,30,.16)'); sg.addColorStop(1, 'rgba(130,80,30,0)');
    g.fillStyle = sg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // ---- water (sea, flooded beach, rivers): union of blobs with an inked shore ----
  const wet = (x, y) => inB(x, y) && (map[y][x] === RV || map[y][x] === SEA || (world.flooded && world.flood.has(K(x, y))));
  const blobs = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (wet(x, y)) {
    const jx = (R(x, y, 2) - 0.5) * 0.25 * s, jy = (R(x, y, 3) - 0.5) * 0.25 * s;
    blobs.push([cx(x) + jx, cy(y) + jy, s * 0.66]);
    if (wet(x + 1, y)) blobs.push([cx(x) + s / 2, cy(y), s * 0.6]);
    if (wet(x, y + 1)) blobs.push([cx(x), cy(y) + s / 2, s * 0.6]);
    if (y === H - 1 || map[y][x] === SEA) blobs.push([cx(x), cy(y) + s * 0.4, s * 0.66]);
  }
  const blobPass = (extra, style) => { g.fillStyle = style; g.beginPath(); for (const [x, y, r] of blobs) { g.moveTo(x + r + extra, y); g.arc(x, y, r + extra, 0, 7); } g.fill(); };
  blobPass(5 * k, 'rgba(120,150,150,.18)');
  blobPass(1.6 * k, ink);
  blobPass(0, WD().paper.water[0]);
  blobPass(-0.22 * s, WD().paper.water[1]);
  g.strokeStyle = inkA(0.35); g.lineWidth = 0.9 * k;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (wet(x, y) && R(x, y, 4) < 0.55) {
    const px = cx(x) + (R(x, y, 5) - 0.5) * s * 0.4, py = cy(y) + (R(x, y, 6) - 0.5) * s * 0.4, l = s * 0.18;
    g.beginPath(); g.moveTo(px - l, py); g.quadraticCurveTo(px - l / 2, py - l * 0.5, px, py); g.quadraticCurveTo(px + l / 2, py + l * 0.5, px + l, py); g.stroke();
  }
  // ---- land details ----
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = map[y][x];
    if (wet(x, y)) continue;
    if (t === SD) {
      g.fillStyle = inkA(0.4);
      for (let i = 0; i < 9; i++) g.fillRect(x * s + R(x * 9 + i, y, 7) * s, y * s + R(x * 9 + i, y, 8) * s, 0.9 * k, 0.9 * k);
    } else if (t === GR && R(x, y, 9) < 0.45) {
      g.strokeStyle = inkA(0.45); g.lineWidth = 0.8 * k;
      const px = x * s + (0.2 + R(x, y, 10) * 0.6) * s, py = y * s + (0.3 + R(x, y, 11) * 0.5) * s;
      g.beginPath(); g.moveTo(px - 2 * k, py); g.lineTo(px - 0.5 * k, py - 3 * k); g.moveTo(px, py); g.lineTo(px, py - 3.5 * k); g.moveTo(px + 2 * k, py); g.lineTo(px + 0.5 * k, py - 3 * k); g.stroke();
    }
  }
  // mountains, drawn back to front
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map[y][x] === MT) {
    const peaks = R(x, y, 18) < 0.3 ? 2 : 1;
    for (let p = 0; p < peaks; p++) {
      const big = peaks === 1;
      const ww = (big ? 0.85 + R(x, y, 14) * 0.2 : 0.55 + R(x, y, 14 + p) * 0.15) * s, hh = (big ? 0.8 + R(x, y, 16) * 0.3 : 0.55 + R(x, y, 16 + p) * 0.2) * s;
      const bx = x * s + (big ? (1 - ww / s) / 2 : (p ? 0.42 : 0.02)) * s + (R(x, y, 12 + p) - 0.5) * 0.12 * s, by = y * s + (big ? 0.9 : (p ? 0.95 : 0.75)) * s;
      const ax = bx + ww * 0.5, ay = by - hh;
      g.fillStyle = '#ead8a8'; g.strokeStyle = ink; g.lineWidth = 1.2 * k;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(ax, ay); g.lineTo(bx + ww, by); g.closePath(); g.fill(); g.stroke();
      g.lineWidth = 0.7 * k; g.strokeStyle = inkA(0.6);
      for (let i = 1; i < 5; i++) { const t = i / 5; g.beginPath(); g.moveTo(ax + ww * 0.08 * t, ay + hh * t * 0.9); g.lineTo(ax + ww * 0.42 * t, by - 0.5 * k); g.stroke(); }
      g.beginPath(); g.moveTo(ax - ww * 0.12, ay + hh * 0.22); g.lineTo(ax, ay + hh * 0.12); g.lineTo(ax + ww * 0.1, ay + hh * 0.25); g.stroke();
    }
  }
  // jungle trees
  const tree = (px, py, r, fill) => {
    g.strokeStyle = ink; g.lineWidth = 0.9 * k;
    g.beginPath(); g.moveTo(px, py + r * 0.6); g.lineTo(px, py + r * 1.7); g.stroke();
    g.fillStyle = 'rgba(60,40,20,.25)'; g.beginPath(); g.ellipse(px + r * 0.3, py + r * 1.7, r * 0.9, r * 0.3, 0, 0, 7); g.fill();
    g.fillStyle = fill; g.beginPath();
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; g.moveTo(px + Math.cos(a) * r * 0.45 + r * 0.6, py + Math.sin(a) * r * 0.4); g.arc(px + Math.cos(a) * r * 0.45, py + Math.sin(a) * r * 0.4, r * 0.6, 0, 7); }
    g.fill();
    g.beginPath();
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; g.moveTo(px + Math.cos(a) * r * 0.45 + r * 0.6, py + Math.sin(a) * r * 0.4); g.arc(px + Math.cos(a) * r * 0.45, py + Math.sin(a) * r * 0.4, r * 0.6, 0, 7); }
    g.stroke();
    g.fillStyle = fill; g.beginPath(); g.arc(px, py, r * 0.7, 0, 7); g.fill();
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map[y][x] === JG && !wet(x, y)) {
    for (let i = 0; i < 2; i++) tree(x * s + (0.28 + i * 0.44 + (R(x, y, 20 + i) - 0.5) * 0.15) * s, y * s + (0.3 + i * 0.2) * s, 0.2 * s, WD().paper.trees[i]);
  }
  // labels
  const label = (txt, x, y, rot, size = 9) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.font = `italic ${size * k}px Georgia, serif`; g.textAlign = 'center';
    g.fillStyle = 'rgba(242,228,189,.75)'; const tw = g.measureText(txt).width; g.fillRect(-tw / 2 - 2 * k, -size * 0.8 * k, tw + 4 * k, size * 1.05 * k);
    g.fillStyle = inkA(0.9); g.fillText(txt, 0, 0); g.restore();
  };
  const P = PLACES[world.setting];
  const rivX = [...Array(W).keys()].filter(x => x < W / 2 && map[Math.floor(H / 2)][x] === RV);
  if (rivX.length) label(P.river, (Math.min(...rivX) + rivX.length / 2) * s, H * s * 0.45, -Math.PI / 2);
  const mtX = [...Array(W).keys()].filter(x => x > W / 2 && map[Math.floor(H / 2)][x] === MT);
  if (mtX.length) label(P.mount, (Math.min(...mtX) + mtX.length / 2) * s, H * s * 0.5, Math.PI / 2);
  if (world.setting === 'seashore') label('The Blue Lagoon', w * 0.5, h - 1.1 * s, 0, 10);
  // rope bridges
  for (const b of world.bridgeObjs) if (!b.broken) {
    const xs = [...b.keys].map(q => q % W), y = b.row * s;
    const a = Math.min(...xs) * s - 3 * k, e = (Math.max(...xs) + 1) * s + 3 * k;
    g.strokeStyle = ink; g.lineWidth = 1.3 * k;
    g.beginPath(); g.moveTo(a, y + s * 0.3); g.lineTo(e, y + s * 0.3); g.moveTo(a, y + s * 0.7); g.lineTo(e, y + s * 0.7);
    for (let x = a + 2 * k; x < e; x += 3 * k) { g.moveTo(x, y + s * 0.3); g.lineTo(x, y + s * 0.7); }
    g.stroke();
  }
  // quicksand: inked spiral
  for (const q of world.quick) {
    const x = cx(q % W), y = cy(Math.floor(q / W));
    g.fillStyle = 'rgba(140,95,40,.35)'; g.beginPath(); g.arc(x, y, s * 0.4, 0, 7); g.fill();
    g.strokeStyle = inkA(0.8); g.lineWidth = 0.8 * k; g.beginPath();
    for (let a = 0; a < 14; a += 0.3) { const r = a / 14 * s * 0.38; a ? g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : g.moveTo(x, y); }
    g.stroke();
  }
  // crates
  for (const c of world.crateObjs) if (!c.taken) {
    const x = cx(c.x) - s * 0.22, y = cy(c.y) - s * 0.2, d = s * 0.44;
    g.fillStyle = '#b07a40'; g.fillRect(x, y, d, d * 0.85);
    g.strokeStyle = ink; g.lineWidth = 1 * k; g.strokeRect(x, y, d, d * 0.85);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + d, y + d * 0.85); g.moveTo(x + d, y); g.lineTo(x, y + d * 0.85); g.stroke();
  }
  // shrines: little stone temple with a blue gem
  for (const sh of world.shrineObjs) {
    const x = cx(sh.x), y = cy(sh.y), got = team.pieces.has(sh.id);
    g.fillStyle = '#d9c9a0'; g.strokeStyle = ink; g.lineWidth = 1 * k;
    g.beginPath(); g.rect(x - s * 0.28, y - s * 0.05, s * 0.56, s * 0.38); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x - s * 0.36, y - s * 0.05); g.lineTo(x, y - s * 0.3); g.lineTo(x + s * 0.36, y - s * 0.05); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x - s * 0.12, y + s * 0.33); g.lineTo(x - s * 0.12, y); g.moveTo(x + s * 0.12, y + s * 0.33); g.lineTo(x + s * 0.12, y); g.stroke();
    g.fillStyle = got ? '#4a8a3a' : '#1d8fc0';
    g.beginPath(); g.moveTo(x, y - s * 0.52); g.lineTo(x + s * 0.12, y - s * 0.38); g.lineTo(x, y - s * 0.24); g.lineTo(x - s * 0.12, y - s * 0.38); g.closePath(); g.fill(); g.stroke();
    if (got) { g.strokeStyle = '#2e6a24'; g.lineWidth = 1.8 * k; g.beginPath(); g.moveTo(x + s * 0.2, y + s * 0.1); g.lineTo(x + s * 0.3, y + s * 0.22); g.lineTo(x + s * 0.48, y - s * 0.05); g.stroke(); }
  }
  // own hidden traps
  for (const tr of world.traps) if (tr.owner === team.id) {
    const x = cx(tr.x), y = cy(tr.y);
    g.strokeStyle = '#333'; g.lineWidth = 1.2 * k; g.beginPath(); g.arc(x, y, s * 0.22, 0, 7);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; g.moveTo(x + Math.cos(a) * s * 0.22, y + Math.sin(a) * s * 0.22); g.lineTo(x + Math.cos(a) * s * 0.32, y + Math.sin(a) * s * 0.32); }
    g.stroke();
  }
  // landmark: a great tree
  const L = world.landmark;
  tree(cx(L.x), cy(L.y) - s * 0.25, s * 0.42, '#4f6a32');
  // dashed route following the shortest way from (fx, fy) to a goal tile
  const route = (fx, fy, goal, color, width = 1.6) => {
    const F = fieldTo(goal);
    g.strokeStyle = color; g.lineWidth = width * k; g.setLineDash([3 * k, 3 * k]); g.beginPath();
    let px = fx, py = fy;
    g.moveTo(cx(px), cy(py));
    for (let i = 0; i < 200 && F[K(px, py)] > 0; i++) {
      let best = null;
      for (const [dx, dy] of DIRS) { const nx = px + dx, ny = py + dy; if (inB(nx, ny) && (!best || F[K(nx, ny)] < F[K(best.x, best.y)])) best = { x: nx, y: ny }; }
      if (!best || F[K(best.x, best.y)] >= F[K(px, py)]) break;
      px = best.x; py = best.y; g.lineTo(cx(px) + (R(px, py, 30) - 0.5) * 2 * k, cy(py) + (R(px, py, 31) - 0.5) * 2 * k);
    }
    g.stroke(); g.setLineDash([]);
  };
  const mine0 = !(mode !== '2p' && team.ai);
  const carrying = game && game.carrier === team, rivalHas = game && game.carrier && game.carrier !== team;
  if (carrying) route(team.x, team.y, { x: team.startX, y: team.startY }, 'rgba(176,120,0,.95)', 2.6);
  if (rivalHas) route(team.x, team.y, { x: game.carrier.x, y: game.carrier.y }, 'rgba(150,25,15,.85)', 1.8);
  // ---- what this crew knows about the X ----
  const X = world.treasure;
  if (n >= 3 && !game?.dug) {
    route(team.x, team.y, X, 'rgba(150,25,15,.85)');
    const xc = cx(X.x), yc = cy(X.y), d = s * 0.42;
    g.strokeStyle = '#a3170f'; g.lineWidth = 3.2 * k;
    g.beginPath(); g.moveTo(xc - d, yc - d); g.lineTo(xc + d, yc + d); g.moveTo(xc + d, yc - d); g.lineTo(xc - d, yc + d); g.stroke();
  } else if (n < 3 && !game?.dug) {
    const hc = n === 1 ? world.hint1 : world.hint2, r = (n === 1 ? 3.2 : 1.6) * s;
    g.strokeStyle = 'rgba(163,23,15,.85)'; g.lineWidth = 1.6 * k; g.setLineDash([4 * k, 3 * k]);
    g.beginPath(); g.arc(cx(hc.x), cy(hc.y), r, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(163,23,15,.9)'; g.font = `bold ${15 * k}px Georgia`; g.textAlign = 'center'; g.fillText('?', cx(hc.x), cy(hc.y) + 5 * k);
  }
  // ---- camp tent + crew marker ----
  {
    const x = cx(team.startX), y = cy(team.startY);
    g.fillStyle = team.css; g.strokeStyle = ink; g.lineWidth = 1 * k;
    g.beginPath(); g.moveTo(x - s * 0.38, y + s * 0.32); g.lineTo(x, y - s * 0.32); g.lineTo(x + s * 0.38, y + s * 0.32); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x, y - s * 0.32); g.lineTo(x, y - s * 0.6); g.stroke();
    g.fillStyle = team.css; g.beginPath(); g.moveTo(x, y - s * 0.6); g.lineTo(x + s * 0.25, y - s * 0.52); g.lineTo(x, y - s * 0.44); g.fill();
    if (carrying) {
      // glowing goal ring around the home camp
      const pulse = 0.75 + Math.sin(performance.now() / 300) * 0.25;
      g.strokeStyle = `rgba(214,150,0,${pulse})`; g.lineWidth = 3 * k;
      g.beginPath(); g.arc(x, y, s * 0.85, 0, 7); g.stroke();
      g.strokeStyle = 'rgba(214,150,0,.45)'; g.lineWidth = 1.5 * k;
      g.beginPath(); g.arc(x, y, s * 1.2, 0, 7); g.stroke();
      const txt = mine0 ? '⛺ Bring the chest here!' : `⛺ ${team.leader}'s camp`;
      g.font = `bold ${8 * k}px Georgia, serif`; g.textAlign = 'left';
      const tw = g.measureText(txt).width + 8 * k, th = 12 * k;
      const lx = clamp(x - tw / 2, 6 * k, w - tw - 6 * k), ly = clamp(y + s * 1.25, 6 * k, h - th - 22 * k);
      g.fillStyle = '#ffe9a8'; g.strokeStyle = '#7a5200'; g.lineWidth = 1.2 * k;
      g.beginPath(); g.roundRect ? g.roundRect(lx, ly, tw, th, 3 * k) : g.rect(lx, ly, tw, th); g.fill(); g.stroke();
      g.fillStyle = '#5a3a00'; g.fillText(txt, lx + 4 * k, ly + th * 0.76);
    }
  }
  if (rivalHas) {
    // the rival carrying the chest: big gold coin bag with a warning
    const r = game.carrier, x = (r.cx / TS + W / 2) * s, y = (r.cz / TS + H / 2) * s;
    g.font = `${s * 0.75}px serif`; g.textAlign = 'center'; g.fillText('💰', x, y + s * 0.25);
    g.font = `bold ${7.5 * k}px Georgia, serif`;
    const txt = 'Catch them!', tw = g.measureText(txt).width + 8 * k, th = 11 * k, lx = clamp(x, tw / 2 + 6 * k, w - tw / 2 - 6 * k), ly = clamp(y + s * 0.5, 6 * k, h - th - 22 * k);
    g.fillStyle = '#ffd9d2'; g.strokeStyle = '#7a1a10'; g.lineWidth = 1 * k;
    g.beginPath(); g.roundRect ? g.roundRect(lx - tw / 2, ly, tw, th, 3 * k) : g.rect(lx - tw / 2, ly, tw, th); g.fill(); g.stroke();
    g.fillStyle = '#7a1a10'; g.fillText(txt, lx, ly + th * 0.75);
  }
  // ---- compass rose ----
  {
    const x = w - 17 * k, y = 19 * k, r = 11 * k;
    g.strokeStyle = ink; g.lineWidth = 0.8 * k; g.beginPath(); g.arc(x, y, r * 0.75, 0, 7); g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.283 - Math.PI / 2, L2 = i % 2 ? r * 0.6 : r;
      for (const side of [-1, 1]) {
        g.fillStyle = side < 0 ? ink : '#f2e4bd';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L2, y + Math.sin(a) * L2);
        g.lineTo(x + Math.cos(a + side * 0.5) * r * 0.22, y + Math.sin(a + side * 0.5) * r * 0.22); g.closePath(); g.fill(); g.stroke();
      }
    }
    g.fillStyle = ink; g.font = `bold ${8 * k}px Georgia`; g.textAlign = 'center'; g.fillText('N', x, y - r - 2 * k);
  }
  // ---- fold creases, burnt edge, vignette ----
  g.lineWidth = 1 * k;
  for (const [x1, y1, x2, y2] of [[w / 2, 0, w / 2, h], [0, h / 2, w, h / 2]]) {
    g.strokeStyle = 'rgba(90,60,20,.22)'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.strokeStyle = 'rgba(255,245,220,.35)'; g.beginPath(); g.moveTo(x1 + (x1 === x2 ? 1.2 * k : 0), y1 + (y1 === y2 ? 1.2 * k : 0)); g.lineTo(x2 + (x1 === x2 ? 1.2 * k : 0), y2 + (y1 === y2 ? 1.2 * k : 0)); g.stroke();
  }
  const vg = g.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, w * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(90,50,10,.5)');
  g.fillStyle = vg; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(55,25,5,.7)'; g.lineWidth = 4.5 * k; g.stroke(edge);
  g.strokeStyle = 'rgba(40,15,0,.9)'; g.lineWidth = 2.5 * k; g.stroke(edge);
  // ---- "you are here" pin ----
  if (game) {
    const live = team.cx !== undefined;
    const px = live ? (team.cx / TS + W / 2) * s : cx(team.x), py = live ? (team.cz / TS + H / 2) * s : cy(team.y), r = s * 0.34, hx = px, hy = py - r * 2.3;
    g.strokeStyle = team.css; g.lineWidth = 1.5 * k; g.setLineDash([2.5 * k, 2 * k]);
    g.beginPath(); g.arc(px, py, s * 0.55, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(40,20,5,.35)'; g.beginPath(); g.ellipse(px + r * 0.3, py, r * 0.8, r * 0.3, 0, 0, 7); g.fill();
    g.fillStyle = team.css; g.strokeStyle = '#2a1606'; g.lineWidth = 1.4 * k;
    g.beginPath(); g.moveTo(px, py); g.arc(hx, hy, r, Math.PI - 0.62, Math.PI * 2 + 0.62); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff8e6'; g.beginPath(); g.arc(hx, hy, r * 0.42, 0, 7); g.fill(); g.stroke();
    const mine = !(mode !== '2p' && team.ai);
    const txt = (mine ? 'You are here' : `${team.leader}'s crew`) + (carrying ? ' 💰' : '');
    g.font = `bold ${7.5 * k}px Georgia, serif`; g.textAlign = 'center';
    const tw = g.measureText(txt).width + 8 * k, th = 11 * k;
    let lx = clamp(hx, tw / 2 + 6 * k, w - tw / 2 - 6 * k), ly = hy - r - 4 * k - th;
    if (ly < 6 * k) ly = py + s * 0.6;
    g.fillStyle = '#fff3d6'; g.strokeStyle = '#2a1606'; g.lineWidth = 1 * k;
    g.beginPath(); g.roundRect ? g.roundRect(lx - tw / 2, ly, tw, th, 3 * k) : g.rect(lx - tw / 2, ly, tw, th); g.fill(); g.stroke();
    g.fillStyle = team.css === '#e0473c' ? '#a3241b' : '#1f4f9c'; g.fillText(txt, lx, ly + th * 0.75);
  }
  // caption
  const cap = game?.dug ? (carrying ? 'Follow the gold trail home to your camp!' : rivalHas ? 'They have the chest: catch them!' : 'The chest is dug up!') : `Map pieces ${n}/3`;
  g.font = `italic bold ${8 * k}px Georgia, serif`; g.textAlign = 'left';
  g.fillStyle = 'rgba(242,228,189,.85)'; g.fillRect(9 * k, h - 19 * k, g.measureText(cap).width + 6 * k, 11 * k);
  g.fillStyle = '#3a220c'; g.fillText(cap, 12 * k, h - 11 * k);
  g.restore();
}

// ======================================================================
// Mini-game runner (HTML meter over the 3D scene)
// ======================================================================
const MG = { active: null };
function banner(text, cls = '') {
  const b = $('banner');
  if (!text) { b.style.display = 'none'; return; }
  b.textContent = text; b.className = cls; b.style.display = 'block';
}
function meterHud(needle, zc, zw, crit) {
  $('needle').style.left = (needle * 100) + '%';
  $('zone').style.left = ((zc - zw / 2) * 100) + '%';
  $('zone').style.width = (zw * 100) + '%';
  $('crit').style.display = crit ? 'block' : 'none';
  if (crit) { $('crit').style.left = ((zw / 2 - crit) / zw * 100) + '%'; $('crit').style.width = (crit * 2 / zw * 100) + '%'; }
}
function runMini(title, desc, mg, opts = {}) {
  return new Promise(resolve => {
    document.activeElement && document.activeElement.blur();
    $('mgTitle').textContent = title; $('mgDesc').textContent = desc; $('mgDesc').style.display = '';
    $('meter').style.display = opts.raft && !opts.meter ? 'none' : 'block';
    $('raftBtns').style.display = opts.raft ? 'flex' : 'none';
    $('mg').classList.add('show');
    let intro = opts.compact ? 2.6 : 1.6, result = null, endIn = 0, go = false;
    banner('Get ready…');
    mg.finish = r => { if (!result) { result = r; endIn = 1.6; banner(r.label, r.win ? 'good' : 'bad'); } };
    MG.active = {
      mode: opts.raft ? 'swipe' : 'tap',
      update(dt) {
        if (intro > 0) { intro -= dt; if (intro < 0.5 && !go) { go = true; banner('GO!'); } if (intro <= 0) { banner(null); if (opts.compact) $('mgDesc').style.display = 'none'; } }
        else if (!result) mg.update(dt);
        else { endIn -= dt; if (endIn <= 0) { MG.active = null; $('mg').classList.remove('show'); banner(null); resolve(result); } }
        mg.hud();
      },
      input(type, x) { if (intro > 0 || result) return; mg.input(type, x); },
    };
  });
}
addEventListener('keydown', e => {
  if (MG.active) {
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); MG.active.input('act'); }
    else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); MG.active.input('left'); }
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); MG.active.input('right'); }
    return;
  }
  if (game && (e.code === 'Space' || e.code === 'KeyR') && game.state === 'roll' && !$('start').offsetParent) { e.preventDefault(); humanRoll(); }
});
$('mg').addEventListener('pointerdown', e => { if (MG.active && MG.active.mode === 'tap' && e.target.tagName !== 'BUTTON') MG.active.input('act'); });
$('leftBtn').addEventListener('pointerdown', e => { e.stopPropagation(); MG.active && MG.active.input('left'); });
$('rightBtn').addEventListener('pointerdown', e => { e.stopPropagation(); MG.active && MG.active.input('right'); });

function bounceNeedle(o, sp, dt) {
  o.needle += o.dir * sp * dt;
  if (o.needle > 1) { o.needle = 1; o.dir = -1; }
  if (o.needle < 0) { o.needle = 0; o.dir = 1; }
}
const tickers = new Set();

// ---------- Mountain climbing ----------
async function climbScene(team, endTile, sim) {
  const a = { x: team.cx, z: team.cz }, b = tileCenter(endTile.x, endTile.y);
  let peak = 0.5, top = -1e9;
  for (let i = 0; i <= 40; i++) { const t = i / 40, h = heightAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t); if (h > top) { top = h; peak = t; } }
  const ctrl = { p: 0, target: 0 };
  team.heading = Math.atan2(b.x - a.x, b.z - a.z);
  team.formScale = 0.7;
  const tick = dt => { ctrl.p += (ctrl.target - ctrl.p) * Math.min(1, dt * 2.2); team.cx = a.x + (b.x - a.x) * ctrl.p; team.cz = a.z + (b.z - a.z) * ctrl.p; };
  tickers.add(tick);
  const dl = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / dl, uz = (b.z - a.z) / dl;
  const pk = new V3(a.x + (b.x - a.x) * peak, top * 0.7, a.z + (b.z - a.z) * peak);
  cinematic(new V3(a.x - ux * 5 - uz * 3.5, top + 3.2, a.z - uz * 5 + ux * 3.5), pk);
  let res;
  if (sim) {
    await sleep(700); ctrl.target = peak * (sim.win ? 1 : 0.6); await sleep(1600); res = sim;
  } else {
    const zw = (has(team, 'Climber') ? 0.27 : 0.19) + (team.ropeBonus ? 0.06 : 0) - (game.weather === 'rain' ? 0.04 : 0);
    res = await runMini(`🧗 Climb the ${PLACES[world.setting].mount}!`,
      'Tap anywhere when the needle is in the green zone. 5 good holds reach the summit; 3 slips and you fall.' + (has(team, 'Climber') ? ' Your Climber makes the zone bigger.' : '') + (team.ropeBonus ? ' Your rope helps too!' : '') + (game.weather === 'rain' ? ' The rock is wet: harder!' : ''), {
        h: 0, miss: 0, needle: 0, dir: 1, zc: 0.5,
        update(dt) { bounceNeedle(this, 0.85 + this.h * 0.18, dt); },
        input(type) {
          if (type !== 'act' && type !== 'tap') return;
          if (Math.abs(this.needle - this.zc) <= zw / 2) {
            this.h++; SFX.play('click'); ctrl.target = this.h / 5 * peak; this.zc = 0.15 + Math.random() * 0.7;
            if (this.h >= 5) this.finish({ win: true, label: 'Summit reached!' });
          } else {
            this.miss++; ctrl.target = Math.max(0, ctrl.target - 0.05); ctrl.p = Math.max(0, ctrl.p - 0.06); cam.shake = 0.35; flashScreen(); rockfall(team.cx, team.cz); SFX.play('rocks');
            if (this.miss >= 3) this.finish({ win: false, label: 'You fell!' });
          }
        },
        hud() { meterHud(this.needle, this.zc, zw, 0); $('mgStatus').textContent = `Holds ${this.h} / 5   ·   Slips ${'✖'.repeat(this.miss)}${'·'.repeat(3 - this.miss)}`; },
      });
  }
  if (res.win) { ctrl.target = 1; await waitFor(() => ctrl.p > 0.97, 4000); }
  else { cam.shake = 0.6; ctrl.target = 0; await waitFor(() => ctrl.p < 0.04, 3000); }
  tickers.delete(tick);
  team.formScale = 1;
  endCinematic(team.cx, team.cz);
  return res;
}
function waitFor(cond, max) {
  return new Promise(res => { const t0 = performance.now(); const f = () => (cond() || performance.now() - t0 > max) ? res() : requestAnimationFrame(f); f(); });
}
function flashScreen(color = '#f00') {
  const f = $('flash'); f.style.background = color; f.style.transition = 'none'; f.style.opacity = 0.35;
  requestAnimationFrame(() => { f.style.transition = 'opacity .5s'; f.style.opacity = 0; });
}

// ---------- Rafting ----------
const RAFT_ICON = Object.fromEntries(Object.entries({ croc: '🐊', piranha: '🐟', log: '🪵', crate: '📦' })
  .map(([k, e]) => [k, new THREE.SpriteMaterial({ map: emojiTex(e), transparent: true, depthTest: false })]));
function makeRaft() {
  const raft = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.9, 8).rotateX(Math.PI / 2), MAT.bark);
    log.position.x = -0.68 + i * 0.27; log.castShadow = true; raft.add(log);
  }
  for (const z of [-0.6, 0.6]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.12), MAT.wood); b.position.set(0, 0.12, z); raft.add(b); }
  return raft;
}
async function raftScene(team, lo, hi, dx, endTile, sim) {
  const row = team.y;
  const cl = tileCenter(lo, row), chh = tileCenter(hi, row);
  const rc = { x: (cl.x + chh.x) / 2, z: cl.z };
  const raft = makeRaft();
  const startX = rc.x - dx * 1.5;
  raft.position.set(startX, waterY() + 0.02, rc.z);
  world.group.add(raft); SFX.play('splash');
  team.formScale = 0.42; team.fixedY = waterY() + 0.18; team.heading = Math.PI;
  const R = { x: startX, lane: 1, wob: 0, flip: 0 };
  const tick = dt => {
    raft.position.x += (R.x - raft.position.x) * Math.min(1, dt * 8);
    R.wob = Math.max(0, R.wob - dt);
    raft.rotation.z = Math.sin(performance.now() / 70) * R.wob * 0.25 + R.flip;
    raft.position.y = waterY() + 0.02 + Math.sin(performance.now() / 350) * 0.04;
    team.cx = raft.position.x; team.cz = rc.z;
  };
  tickers.add(tick);
  // the river's own animals near the raft route hide during the ride, so only real obstacles are in the lanes
  const hidAnimals = world.animals.filter(a => Math.abs(a.cx - rc.x) < 5 && a.cz < rc.z + 4 && a.cz > rc.z - 18 && a.h.wrap.visible);
  hidAnimals.forEach(a => { a.h.wrap.visible = false; });
  const hidBridges = world.bridgeObjs.filter(b => !b.broken && Math.abs((b.x0 + b.x1) / 2 - rc.x) < 5 && b.z > rc.z && b.z < rc.z + 9);
  hidBridges.forEach(b => { b.group.visible = false; });
  cinematic(new V3(rc.x, waterY() + 8, rc.z + 7), new V3(rc.x, waterY(), rc.z - 5.5));
  let res;
  if (sim) {
    R.x = rc.x; await sleep(1400);
    if (sim.win) { R.x = rc.x + dx * 1.5; await sleep(900); }
    res = sim;
  } else {
    R.x = rc.x;
    const lanes = [-1.2, 0, 1.2];
    const lives0 = (has(team, 'Rafter') ? 4 : 3) + (team.logsBonus ? 1 : 0);
    const debris = [];
    const logGeo = new THREE.CylinderGeometry(0.2, 0.2, 1.1, 8).rotateZ(Math.PI / 2);
    const crateGeo = new THREE.BoxGeometry(0.6, 0.5, 0.6), iceGeo = new THREE.BoxGeometry(0.9, 0.35, 0.7), lavaRockGeo = GEO.rock.clone().scale(0.45, 0.45, 0.45);
    // glowing lane stripes on the water: gold = your lane, red = something is coming down that lane
    const laneMats = lanes.map(() => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.15, depthWrite: false }));
    const laneGeo = new THREE.PlaneGeometry(1.0, 17).rotateX(-Math.PI / 2);
    const laneMeshes = lanes.map((lx, l) => { const m = new THREE.Mesh(laneGeo, laneMats[l]); m.position.set(rc.x + lx, waterY() + 0.04, rc.z - 7.5); m.renderOrder = 3; world.group.add(m); return m; });
    const RAW = { volcano: '🔥', snow: '🧊' }[world.setting];
    const iconOf = d => d.kind === 'croc' ? emojiMat(WD().beasts.croc.icon) : (!d.kind && !d.crate && RAW) ? emojiMat(RAW) : RAFT_ICON[d.kind || (d.crate ? 'crate' : 'log')];
    const near = [null, null, null];
    res = await runMini(WD().raft[0].replace('{river}', PLACES[world.setting].river),
      WD().raft[1] + ' A lane turns RED when something is coming in it: swipe left/right (or tap ◀ ▶) to move into a safe lane. Survive 12 seconds.' + (has(team, 'Rafter') ? ' Your Rafter gives you an extra life.' : '') + (game.weather === 'rain' ? ' The rain makes the river faster!' : ''), {
        time: 0, lives: lives0, spawn: 0.4,
        update(dt) {
          this.time += dt;
          const sp = (5 + this.time * 0.35) * (game.weather === 'rain' ? 1.25 : 1);
          this.spawn -= dt;
          if (this.spawn <= 0 && this.time < 10.8) {
            this.spawn = Math.max(0.42, 0.95 - this.time * 0.045);
            const ls = [rand(3)];
            if (Math.random() < 0.3) ls.push((ls[0] + 1 + rand(2)) % 3);
            for (const l of ls) {
              const r = Math.random();
              if (r < 0.3) {
                const h = makeAnimalModel('croc');
                h.wrap.position.set(rc.x + lanes[l], waterY() - 0.12, rc.z - 16); h.wrap.scale.setScalar(0.5);
                setAnim(h, 'walk-loop', 1.6);
                world.group.add(h.wrap); debris.push({ m: h.wrap, h, l, hit: false, kind: 'croc', t: 0 });
              } else if (r < 0.45 && world.setting === 'seashore') {
                const h = makeAnimalModel('piranha');
                h.wrap.position.set(rc.x + lanes[l], waterY(), rc.z - 16); h.wrap.scale.setScalar(0.5);
                world.group.add(h.wrap); debris.push({ m: h.wrap, h, l, hit: false, kind: 'piranha', t: Math.random() * 3 });
              } else {
                const crate = Math.random() < 0.3;
                const m = crate ? new THREE.Mesh(crateGeo, MAT.wood)
                  : world.setting === 'volcano' ? new THREE.Mesh(lavaRockGeo, MAT.basalt)
                  : world.setting === 'snow' ? new THREE.Mesh(iceGeo, MAT.ice) : new THREE.Mesh(logGeo, MAT.bark);
                m.castShadow = true;
                m.position.set(rc.x + lanes[l], waterY() + 0.08, rc.z - 16);
                m.scale.setScalar(0.5);
                world.group.add(m); debris.push({ m, l, hit: false, crate });
              }
            }
          }
          for (const d of debris) if (!d.icon) {
            d.icon = new THREE.Sprite(iconOf(d)); d.icon.scale.setScalar(1.1); d.icon.renderOrder = 6; world.group.add(d.icon);
          }
          near.fill(null);
          for (const d of debris) {
            d.m.position.z += sp * dt;
            d.icon.position.set(d.m.position.x, waterY() + 1.5 + Math.sin(this.time * 6 + d.l) * 0.08, d.m.position.z);
            const ahead = rc.z - d.m.position.z;
            if (!d.hit && ahead > -0.5 && (!near[d.l] || ahead < near[d.l].ahead)) near[d.l] = { ahead, d };
            d.m.scale.setScalar(Math.min(1, d.m.scale.x + dt * 2));
            if (d.h) {
              d.t += dt; d.h.mixer.update(dt);
              if (d.kind === 'piranha') { d.m.position.y = waterY() - 0.15 + Math.abs(Math.sin(d.t * 4)) * 1.0; d.m.rotation.x = Math.cos(d.t * 4) * 0.6 * Math.sign(Math.sin(d.t * 4)); }
              else if (!d.bit && rc.z - d.m.position.z < 3.2) { d.bit = true; playOnce(d.h, 'attack'); }
            } else d.m.rotation.y = Math.sin(d.m.position.z) * 0.2;
            if (!d.hit && d.l === R.lane && Math.abs(d.m.position.z - rc.z) < 0.9) {
              d.hit = true; this.lives--; SFX.play(d.kind === 'croc' ? 'snap' : 'hit'); SFX.play('splash'); R.wob = 0.6; cam.shake = 0.3; flashScreen();
              if (this.lives <= 0) this.finish({ win: false, label: 'Capsized!' });
            }
          }
          for (let i = debris.length - 1; i >= 0; i--) {
            const d = debris[i];
            if (d.hit || d.m.position.z > rc.z + 9) { world.group.remove(d.m); world.group.remove(d.icon); debris.splice(i, 1); }
          }
          laneMats.forEach((mt, l) => {
            const danger = near[l] && near[l].ahead < 5.5;
            mt.color.set(danger ? 0xff3b2f : l === R.lane ? 0xffd54a : 0xffffff);
            mt.opacity = danger ? 0.42 : l === R.lane ? 0.3 : 0.12;
          });
          if (this.time >= 12 && this.lives > 0) this.finish({ win: true, label: 'Made it across!' });
        },
        input(type, x) {
          if (type === 'tap' && x !== undefined) type = x < 0.5 ? 'left' : 'right';
          if (type === 'left') R.lane = Math.max(0, R.lane - 1);
          if (type === 'right') R.lane = Math.min(2, R.lane + 1);
          R.x = rc.x + lanes[R.lane];
        },
        hud() {
          const radar = [0, 1, 2].map(l => {
            const n = near[l], close = n && n.ahead < 5.5, you = l === R.lane;
            const what = n ? (n.d.kind === 'croc' ? '🐊' : n.d.kind === 'piranha' ? '🐟' : n.d.crate ? '📦' : '🪵') : '·';
            return `<span style="display:inline-block;min-width:64px;margin:0 3px;padding:3px 6px;border-radius:8px;background:${close ? '#c8321f' : you ? '#8a6a12' : 'rgba(0,0,0,.35)'};color:#fff">${you ? '🛶 ' : ''}${what}${close ? ' !' : ''}</span>`;
          }).join('');
          $('mgStatus').innerHTML = `Raft ${'❤️'.repeat(Math.max(0, this.lives))}${'🖤'.repeat(lives0 - Math.max(0, this.lives))}   ·   ${Math.max(0, 12 - this.time).toFixed(1)}s left<div style="margin-top:6px">◀ ${radar} ▶</div>`;
        },
      }, { raft: true, compact: true });
    debris.forEach(d => { world.group.remove(d.m); d.icon && world.group.remove(d.icon); });
    laneMeshes.forEach(m => world.group.remove(m)); laneGeo.dispose(); laneMats.forEach(m => m.dispose());
    logGeo.dispose(); crateGeo.dispose();
    if (res.win) { R.x = rc.x + dx * 1.5; await sleep(900); }
  }
  if (!res.win) {
    const t0 = performance.now();
    await waitFor(() => { R.flip = Math.min(Math.PI * 0.9, (performance.now() - t0) / 400); return R.flip >= Math.PI * 0.9; }, 1500);
    team.fixedY = waterY() - 0.5;
    await sleep(500);
  }
  tickers.delete(tick);
  hidAnimals.forEach(a => { a.h.wrap.visible = true; });
  hidBridges.forEach(b => { b.group.visible = true; });
  world.group.remove(raft);
  team.fixedY = null; team.formScale = 1;
  endCinematic(team.cx, team.cz);
  return res;
}

// ---------- Fighting ----------
async function fightScene(player, foe, enemyName, enemyHp, sim) {
  // foe: a crew group (rival team or bandit gang)
  const dir = new V3(foe.cx - player.cx, 0, foe.cz - player.cz).normalize();
  player.heading = Math.atan2(dir.x, dir.z); foe.heading = player.heading + Math.PI;
  const mid = new V3((player.cx + foe.cx) / 2, 0, (player.cz + foe.cz) / 2);
  mid.y = heightAt(mid.x, mid.z) + 0.8;
  let perp = new V3(-dir.z, 0, dir.x);
  if (perp.z < 0) perp.negate();
  cinematic(mid.clone().addScaledVector(perp, 5.5).add(new V3(0, 7.5, 0)), mid);
  const liveOf = g => g.members.filter(m => m.hp > 0);
  const attackerOf = g => g.members.find(m => m.role === 'Fighter' && m.hp > 0) || liveOf(g)[0];
  const strike = (from, to, blocked) => {
    const a = attackerOf(from); if (!a) return;
    a.h.lunge = 1; a.h.lungeDir.set(to.cx - from.cx, 0, to.cz - from.cz).normalize();
    setTimeout(() => {
      const v = pick(liveOf(to)); if (!v) return;
      v.h.flash = 0.45; v.h.flashColor.setRGB(blocked ? 1 : 1, blocked ? 1 : 0, blocked ? 1 : 0);
      SFX.play(blocked ? 'block' : 'hit');
    }, 200);
  };
  let res;
  SFX.drums(true);
  if (sim) {
    for (let i = 0; i < 4; i++) { await sleep(550); strike(i % 2 ? foe : player, i % 2 ? player : foe, i % 2 && sim.win); }
    await sleep(700); res = sim;
  } else {
    const fighter = has(player, 'Fighter');
    res = await runMini(`⚔️ ${player.leader} vs ${enemyName}!`,
      'Tap anywhere when the needle is in the green zone to strike (yellow = critical hit). When they attack, tap in the zone to block. 3 hits and you are beaten.' + (fighter ? ' Your Fighter adds +1 damage.' : ''), {
        phase: 'attack', next: null, ehp: enemyHp, hits: 0, needle: 0, dir: 1, zc: 0.5, zw: 0.22, pause: 0, blockT: 0, rounds: 0, msg: 'Your attack!',
        zone() { this.zw = this.phase === 'attack' ? 0.22 : 0.2; this.zc = 0.15 + Math.random() * 0.7; this.needle = Math.random() < 0.5 ? 0 : 1; this.dir = this.needle ? -1 : 1; },
        update(dt) {
          if (this.pause > 0) {
            this.pause -= dt;
            if (this.pause <= 0) { this.phase = this.next; this.zone(); this.msg = this.phase === 'attack' ? 'Your attack!' : `${enemyName} attack! BLOCK!`; if (this.phase === 'block') this.blockT = 2.6; }
            return;
          }
          bounceNeedle(this, (this.phase === 'attack' ? 1.0 : 1.35) + this.rounds * 0.06, dt);
          if (this.phase === 'block') { this.blockT -= dt; if (this.blockT <= 0) this.block(false); }
        },
        input(type) {
          if ((type !== 'act' && type !== 'tap') || this.pause > 0) return;
          const off = Math.abs(this.needle - this.zc);
          if (this.phase === 'attack') {
            let dmg = 0;
            if (off <= 0.035) { dmg = 3; this.msg = 'CRITICAL HIT!'; } else if (off <= this.zw / 2) { dmg = 2; this.msg = 'Hit!'; } else this.msg = 'Missed!';
            if (dmg && fighter) { dmg++; this.msg += ' (+1 Fighter)'; }
            strike(player, foe, !dmg);
            this.ehp = Math.max(0, this.ehp - dmg);
            if (this.ehp <= 0) { this.finish({ win: true, hits: this.hits, label: 'Victory!' }); return; }
            this.next = 'block'; this.pause = 1.0;
          } else this.block(off <= this.zw / 2);
        },
        block(ok) {
          strike(foe, player, ok);
          if (ok) this.msg = 'Blocked!';
          else { this.hits++; this.msg = `${enemyName} hit you!`; flashScreen(); cam.shake = 0.25; if (this.hits >= 3) { this.finish({ win: false, hits: this.hits, label: 'Defeated!' }); return; } }
          this.rounds++; this.next = 'attack'; this.pause = 1.0;
        },
        hud() {
          meterHud(this.needle, this.zc, this.zw, this.phase === 'attack' ? 0.035 : 0);
          $('needle').style.visibility = this.pause > 0 ? 'hidden' : 'visible';
          $('mgStatus').textContent = `${this.msg}   ·   You ${'🛡️'.repeat(3 - this.hits)}${'💥'.repeat(this.hits)}   ·   ${enemyName} ${'█'.repeat(this.ehp)}${'░'.repeat(enemyHp - this.ehp)}` + (this.phase === 'block' && this.pause <= 0 ? `  (${Math.max(0, this.blockT).toFixed(1)}s)` : '');
        },
      });
    $('needle').style.visibility = 'visible';
  }
  SFX.drums(false);
  SFX.play(res.win ? 'good' : 'bad');
  return res;
}

// ======================================================================
// Movement & turn flow
// ======================================================================
function reachable(team, mp) {
  const dist = {}, prev = {}, foe = other(team);
  dist[K(team.x, team.y)] = 0;
  const pq = [[0, team.x, team.y]];
  while (pq.length) {
    pq.sort((p, q) => p[0] - q[0]);
    const [d, x, y] = pq.shift();
    if (d > dist[K(x, y)]) continue;
    if (stops(x, y) && !(x === team.x && y === team.y)) continue;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inB(nx, ny) || !passable(nx, ny)) continue;
      if ((nx === foe.x && ny === foe.y) || world.animals.some(a => a.x === nx && a.y === ny)) continue;
      const nd = d + enterCost(nx, ny, team);
      if (nd > mp) continue;
      const k = K(nx, ny);
      if (dist[k] === undefined || nd < dist[k]) { dist[k] = nd; prev[k] = K(x, y); pq.push([nd, nx, ny]); }
    }
  }
  return { dist, prev };
}
function pathTo(reach, x, y) {
  const path = []; let k = K(x, y);
  while (k !== undefined) { path.unshift({ x: k % W, y: Math.floor(k / W) }); k = reach.prev[k]; }
  return path;
}
function simulate(team, kind) {
  const p = { climb: 0.55 + (has(team, 'Climber') ? 0.2 : 0), raft: 0.55 + (has(team, 'Rafter') ? 0.2 : 0), fight: 0.58 + (has(team, 'Fighter') ? 0.15 : 0) }[kind];
  const win = Math.random() < p + (team.ai ? LV().sim : 0);
  return { win, hits: kind === 'fight' ? (win ? rand(2) : 3) : 0 };
}

async function rollDice(team) {
  $('rollBtn').disabled = true;
  let n = 1;
  SFX.play('dice');
  for (let i = 0; i < 9; i++) { n = 1 + rand(6); $('dice').textContent = n; $('fab').textContent = n; await sleep(55); }
  const scout = has(team, 'Scout') ? 1 : 0;
  let mp = n + scout + team.bonus + team.compass;
  const ex = [scout ? '+1 Scout' : '', team.bonus ? `+${team.bonus} bonus` : '', team.compass ? `+${team.compass} compass` : ''].filter(Boolean);
  if (game.carrier === team) { mp = Math.max(1, mp - 2); ex.push('−2 heavy chest'); }
  if (game.weather === 'rain' && WD().storm.slow) { mp = Math.max(1, mp - 1); ex.push(`−1 ${WD().storm.name.slice(WD().storm.name.indexOf(' ') + 1).toLowerCase()}`); }
  log(`🎲 ${team.leader} rolled ${n}${ex.length ? ` (${ex.join(', ')})` : ''}: ${mp} moves.`);
  team.bonus = 0; team.compass = 0;
  game.reach = reachable(team, mp); game.best = undefined;
  updateUI();
}

async function walkTeam(team, path) {
  const pts = path.slice(1).map(p => tileCenter(p.x, p.y));
  const last = path[path.length - 1];
  if (stops(last.x, last.y) && path.length > 1) {
    const pv = tileCenter(path[path.length - 2].x, path[path.length - 2].y), c = pts[pts.length - 1];
    pts[pts.length - 1] = { x: pv.x + (c.x - pv.x) * 0.45, z: pv.z + (c.z - pv.z) * 0.45 };
  }
  const foe = other(team);
  if (last.x === foe.x && last.y === foe.y) { const c = pts[pts.length - 1]; pts[pts.length - 1] = { x: c.x + 0.7, z: c.z + 0.7 }; }
  if (!pts.length) return;
  focusOn(pts[pts.length - 1].x, pts[pts.length - 1].z);
  team.x = last.x; team.y = last.y;
  await moveAlong(team, pts, 3.3);
  await sleep(250);
}
async function walkTo(team, tile) {
  team.x = tile.x; team.y = tile.y;
  const c = tileCenter(tile.x, tile.y);
  await moveAlong(team, [c], 3.3);
}

async function performMove(team, path) {
  game.state = 'busy'; game.reach = null; game.hover = null; clearHL(); renderActions();
  // find the first thing that stops the march
  let stopAt = path.length - 1, event = null;
  const canDig = !game.dug && team.pieces.size >= 3, wobbly = true; // every bridge crossing is a balance challenge
  for (let i = 1; i < path.length; i++) {
    const p = path[i], k = K(p.x, p.y);
    if (canDig && p.x === world.treasure.x && p.y === world.treasure.y) { stopAt = i; event = 'dig'; break; }
    if (game.carrier === team && p.x === team.startX && p.y === team.startY) { stopAt = i; event = 'home'; break; }
    if (world.traps.some(t => t.x === p.x && t.y === p.y && t.owner !== team.id)) { stopAt = i; event = 'trap'; break; }
    if (world.quick.has(k) && !(team.items.rope > 0)) { stopAt = i; event = 'quick'; break; }
    if (wobbly && isBridge(p.x, p.y)) { stopAt = i; event = 'bridge'; break; }
  }
  path = path.slice(0, stopAt + 1);
  await walkTeam(team, path);
  for (const p of path.slice(1)) {
    const cr = world.crateObjs.find(c => !c.taken && c.x === p.x && c.y === p.y);
    if (cr) await openCrate(team, cr);
  }
  if (event !== 'quick' && path.slice(1).some(p => world.quick.has(K(p.x, p.y))))
    log(`🪢 ${team.name} throw a rope across the quicksand and pull each other through.`);
  if (event === 'trap') await springTrap(team, world.traps.find(t => t.x === team.x && t.y === team.y && t.owner !== team.id));
  else if (event === 'quick') await sinkQuicksand(team);
  else if (event === 'bridge') { if (!(await crossBridge(team, path))) await snapBridge(team, path); }
  else if (event === 'dig') await digTreasure(team);
  else if (event === 'home') { endGame(team, `${team.leader} carries the treasure chest all the way back to camp! The gold is theirs!`); return; }
  if (game.over) return;
  if (stops(team.x, team.y)) await handleObstacle(team, path);
  if (game.over) return;
  if (!game.dug && team.x === world.treasure.x && team.y === world.treasure.y && team.pieces.size < 3)
    log(`🤔 ${team.leader} pokes around, but without the full map they don't know where to dig (${team.pieces.size}/3 pieces).`);
  await checkShrines(team);
  const foe = other(team);
  const beast = world.animals.find(a => man(a, team) <= 1);
  if (beast) {
    const won = await animalAttack(team, beast);
    if (game.over) return;
    if (!won) { log(`🏃 ${team.name} retreat to where they started.`); await walkTo(team, team.turnStart); }
  } else {
    const here = world.map[team.y][team.x];
    const wild = here === JG || (world.setting === 'seashore' && here === SD);
    if (man(team, foe) <= 1) await teamFight(team, foe);
    else if (wild && path.length > 1 && Math.random() < isleRule('ambush', 0.18)) await ambush(team);
  }
  if (game.over) return;
  if (!team.ai && !TUT.done && TUT.move) await tutorial('goal');
  for (const t of game.teams) if (game.carrier === t && t.x === t.startX && t.y === t.startY) { endGame(t, `${t.leader} carries the treasure chest back to camp! The gold is theirs!`); return; }
  updateUI();
  endTurn();
}

async function openCrate(team, cr) {
  cr.taken = true;
  const t0 = performance.now(), m = cr.mesh;
  const tick = () => { const t = (performance.now() - t0) / 600; m.scale.setScalar(Math.max(0.01, 1 - t)); m.rotation.y += 0.2; m.position.y += 0.01; if (t >= 1) { world.group.remove(m); tickers.delete(tick); } };
  tickers.add(tick);
  const k = pick(LOOT);
  team.items[k] = (team.items[k] || 0) + 1;
  SFX.play('item'); floatAt(team, `+${ITEMS[k].icon} ${ITEMS[k].name}`, '#ffe9a8');
  log(`🎁 ${team.name} open a supply crate: ${ITEMS[k].icon} ${ITEMS[k].name}! ${ITEMS[k].desc}`);
  updateUI();
  if (!team.ai) { banner(`🎁 ${ITEMS[k].icon} ${ITEMS[k].name}!`, 'good'); await sleep(1200); banner(null); }
}
async function springTrap(team, trap) {
  trap.sprung = true; trap.mesh.visible = true;
  log(`🪤 SNAP! ${team.name} walk straight into a hidden trap set by ${game.teams[trap.owner].name}!`);
  flashScreen(); cam.shake = 0.45; SFX.play('clang');
  const t0 = performance.now();
  const tick = () => { const k = Math.min(1, (performance.now() - t0) / 150); trap.mesh.userData.jaws.forEach(j => { j.rotation.x = j.userData.s * Math.PI / 2 * 0.95 * (1 - k); }); };
  tickers.add(tick);
  await sleep(700);
  damage(team, 1);
  if (game.over) return;
  team.stunned = true; floatAt(team, '💫 Trapped!', '#ffd54a');
  log(`💫 ${team.name} are caught fast and will lose their next turn.`);
  await sleep(600);
  tickers.delete(tick); world.group.remove(trap.mesh);
  world.traps = world.traps.filter(t => t !== trap);
  updateUI();
}
async function sinkQuicksand(team) {
  log(`🏜️ ${team.name} stumble into quicksand!`); SFX.play('sink');
  team.fixedY = heightAt(team.cx, team.cz) - 0.6;
  await sleep(1300);
  damage(team, 1);
  team.fixedY = null;
  if (game.over) return;
  team.stunned = true; floatAt(team, '💫 Stuck!', '#ffd54a');
  log(`💫 They drag themselves out, exhausted, and lose their next turn. (A 🪢 rope would have saved them.)`);
  await sleep(400);
  updateUI();
}
async function crossBridge(team, path) {
  const p = path[path.length - 1], prev = path[path.length - 2] || team.turnStart;
  const b = world.bridgeObjs.find(o => o.keys.has(K(p.x, p.y)));
  const dx = Math.sign(p.x - prev.x) || (p.x < W / 2 ? 1 : -1);
  let fx = p.x; while (isBridge(fx, p.y)) fx += dx;
  const far = { x: fx, y: p.y };
  const okFar = inB(fx, p.y) && passable(fx, p.y) && !stops(fx, p.y) && !(other(team).x === fx && other(team).y === p.y) && !world.animals.some(a => a.x === fx && a.y === p.y);
  log(`🌉 The rope bridge sways under ${team.name}! Keep your balance…`);
  SFX.play('creak');
  const A = tileCenter(prev.x, prev.y), B = tileCenter(okFar ? far.x : p.x, p.y);
  team.heading = Math.atan2(B.x - A.x, B.z - A.z);
  team.formScale = 0.55;
  const ctrl = { p: 0, target: 0 };
  const sx = team.cx, sz = team.cz;
  const tick = dt => { ctrl.p += (ctrl.target - ctrl.p) * Math.min(1, dt * 2.5); team.cx = sx + (B.x - sx) * ctrl.p; team.cz = sz + (B.z - sz) * ctrl.p; };
  tickers.add(tick);
  const mid = new V3((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.z);
  cinematic(new V3(mid.x - dx * 2.5, mid.y + 3.2, mid.z + 7.5), new V3(mid.x, mid.y + 0.3, mid.z));
  b.sway = 1;
  let res;
  if (team.ai) {
    const win = Math.random() < 0.72 + LV().sim;
    for (let i = 1; i <= 4; i++) { await sleep(450); ctrl.target = (win ? i / 4 : Math.min(i, 2) / 4) * 0.9; b.tilt = Math.sin(i * 2.1) * 0.5; }
    if (!win) { b.tilt = dx > 0 ? 1 : -1; await sleep(400); }
    res = { win };
  } else {
    const wet = game.weather === 'rain';
    res = await runMini('🌉 Cross the wobbly bridge!',
      'The old bridge is swaying! Tap ◀ / ▶ (or swipe, or use the arrow keys) to lean against the wind and keep the needle in the middle. If it reaches the edge, the bridge snaps!' + (wet ? ' The storm makes the wind stronger!' : ''), {
        bal: 0, vel: 0, gust: 0, gt: 0, time: 0, dur: 6,
        update(dt) {
          this.time += dt; this.gt -= dt;
          if (this.gt <= 0) { this.gust = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * (wet ? 0.5 : 0.3)) * (1 + this.time * 0.12); this.gt = 0.9 + Math.random() * 1.2; }
          this.vel += (this.gust + this.bal * 0.8) * dt;           // wind plus the bridge tipping further once it leans
          this.vel *= Math.exp(-dt * 1.2);
          this.bal += this.vel * dt;
          b.tilt = this.bal;
          ctrl.target = Math.min(1, this.time / this.dur);
          if (Math.abs(this.bal) >= 1) { this.finish({ win: false, label: 'You lost your balance!' }); return; }
          if (this.time >= this.dur) this.finish({ win: true, label: 'Made it across!' });
        },
        input(type, x) {
          if (type === 'tap' && x !== undefined) type = x < 0.5 ? 'left' : 'right';
          if (type === 'left') { this.vel -= 0.45; SFX.play('click'); }
          if (type === 'right') { this.vel += 0.45; SFX.play('click'); }
        },
        hud() {
          meterHud(clamp((this.bal + 1) / 2, 0, 1), 0.5, 0.5, 0);
          $('mgStatus').textContent = `Balance ${Math.abs(this.bal) < 0.5 ? '👍 steady' : '⚠️ leaning ' + (this.bal < 0 ? '◀' : '▶')}   ·   ${Math.max(0, this.dur - this.time).toFixed(1)}s to the other side`;
        },
      }, { raft: true, meter: true, compact: true });
  }
  tickers.delete(tick);
  b.sway = 0;
  team.formScale = 1;
  if (res.win) {
    b.tilt = 0;
    endCinematic(B.x, B.z);
    if (okFar) { await walkTo(team, far); log(`✅ ${team.name} made it safely across the rope bridge.`); }
    else { log(`✅ ${team.name} steady themselves on the bridge.`); await walkTo(team, p); }
    SFX.play('good');
    return true;
  }
  endCinematic(team.cx, team.cz);
  return false;
}
async function snapBridge(team, path) {
  const p = path[path.length - 1], b = world.bridgeObjs.find(o => o.keys.has(K(p.x, p.y)));
  log(`💥 CRACK! The old rope bridge snaps under ${team.name}!`);
  cam.shake = 0.6; flashScreen('#fff'); SFX.play('creak'); SFX.play('crack'); setTimeout(() => SFX.play('splash'), 700); slowmo(1.2);
  b.broken = true; b.keys.forEach(k => world.bridges.delete(k)); world.fields = {};
  b.group.children.forEach(m => { m.userData.vy = -Math.random(); m.userData.spin = (Math.random() - 0.5) * 5; });
  const tick = dt => b.group.children.forEach(m => { m.userData.vy -= 9 * dt; m.position.y += m.userData.vy * dt; m.rotation.x += m.userData.spin * dt; });
  tickers.add(tick);
  team.fixedY = waterY() - 0.15;
  await sleep(1400);
  tickers.delete(tick); world.group.remove(b.group);
  damage(team, 1);
  if (game.over) { team.fixedY = null; return; }
  log(`🏊 ${team.name} swim back to the bank. The bridge is gone for good.`);
  await walkTo(team, path[path.length - 2]);
  team.fixedY = null;
  updateUI();
}
async function digTreasure(team) {
  game.dug = true;
  const C = world.chest, c = tileCenter(world.treasure.x, world.treasure.y);
  world.xMark.visible = false;
  log(`⛏️ ${team.leader} digs at the X beside ${PLACES[world.setting].landmark}… and heaves up the treasure chest!`);
  C.anim = true; C.chest.visible = true; C.chest.scale.setScalar(1); C.chest.rotation.y = 0;
  C.y = heightAt(c.x, c.z + 1.1);
  C.chest.position.set(c.x, C.y - 0.7, c.z + 1.1);
  team.heading = 0;
  cinematic(new V3(c.x + 1.6, C.y + 5.5, c.z + 5.2), new V3(c.x, C.y + 0.4, c.z + 0.9));
  const t0 = performance.now();
  const tick = () => {
    const t = (performance.now() - t0) / 1000;
    C.chest.position.y = C.y - 0.7 + Math.min(1, t / 1.2) * 0.72;
    C.lidPivot.rotation.x = -(Math.min(1, Math.max(0, (t - 1.4) / 0.6)) - Math.min(1, Math.max(0, (t - 3.0) / 0.4))) * 1.9;
    C.glow.intensity = Math.min(1, Math.max(0, t - 1.4)) * 6;
  };
  tickers.add(tick);
  if (!team.ai) banner('💰 Treasure found!', 'good');
  setTimeout(() => { SFX.play('coin'); sparkles(c.x, C.y + 0.6, c.z + 1.1, 120); }, 1500);
  await sleep(3600);
  banner(null);
  tickers.delete(tick);
  C.lidPivot.rotation.x = 0; C.glow.intensity = 1.2; C.chest.scale.setScalar(0.6); C.anim = false;
  game.carrier = team;
  endCinematic(team.cx, team.cz);
  log(`💰 ${team.name} must carry the heavy chest back to their camp ⛺ (−2 on every roll). Beat them in a fight to steal it!`);
  if (!team.ai) await showNote('💰', 'You dug up the treasure!', 'Now carry the chest back to your camp ⛺ to win. It is heavy: −2 on every roll. If the rival crew beats you in a fight, they will grab it!');
  updateUI();
}
const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
const beaconGeo = new THREE.CylinderGeometry(0.8, 1.2, 40, 20, 1, true).translate(0, 20, 0);
function updateBeacon() {
  if (!world) return;
  if (!world.beacon) { world.beacon = new THREE.Mesh(beaconGeo, beaconMat); world.beacon.renderOrder = 4; world.group.add(world.beacon); }
  const c = game && !game.over && game.carrier;
  world.beacon.visible = !!c;
  if (!c) return;
  const p = tileCenter(c.startX, c.startY);
  world.beacon.position.set(p.x, heightAt(p.x, p.z), p.z);
  beaconMat.color.set(c.id ? 0x6fa8ff : 0xffb347);
  beaconMat.opacity = 0.45 + Math.sin(performance.now() / 250) * 0.12;
}
function updateChest(dt) {
  updateBeacon();
  if (!game || !game.carrier || game.over || world.chest.anim) return;
  const g = game.carrier, C = world.chest.chest;
  const x = g.cx - Math.sin(g.heading) * 0.45, z = g.cz - Math.cos(g.heading) * 0.45;
  const k = Math.min(1, dt * 8);
  C.position.x += (x - C.position.x) * k; C.position.z += (z - C.position.z) * k;
  C.position.y = (g.fixedY !== null ? g.fixedY : groundY(C.position.x, C.position.z)) + 0.5 + Math.sin(performance.now() / 180) * 0.03;
  C.rotation.y = lerpAngle(C.rotation.y, g.heading, k);
}
async function checkShrines(team) {
  for (const sh of world.shrineObjs) {
    if (team.pieces.size >= 3) break;
    if (team.pieces.has(sh.id) || man(sh, team) > 1) continue;
    team.pieces.add(sh.id);
    const n = team.pieces.size, lm = PLACES[world.setting].landmark;
    const dir = world.treasure.y < world.landmark.y ? 'north' : 'south';
    log(`🧩 ${team.name} find a torn map piece hidden in the ancient shrine! (${n}/3)`);
    flashScreen('#7fe3ff'); SFX.play('piece'); floatAt(team, `🧩 ${n}/3`, '#7fe3ff'); sparkles(team.cx, groundY(team.cx, team.cz) + 1, team.cz, 50);
    updateUI();
    if (!team.ai) {
      await showNote('🧩', `Map piece ${n} of 3`, n === 2
        ? `The scrap has a riddle scrawled on it: "The gold sleeps within two paces of ${lm}." The circle on your map just got smaller. Find one more piece!`
        : `The last scrap fits! It reads: "Stand at ${lm}, take one step ${dir}, and dig." The X is now marked on your map. Go and dig it up!`);
    }
  }
}

async function handleObstacle(team, path) {
  const t = world.map[team.y][team.x], kind = t === RV ? 'raft' : 'climb';
  const prevTile = path.length > 1 ? path[path.length - 2] : team.turnStart;
  let dx = Math.sign(team.x - prevTile.x);
  if (dx === 0) dx = Math.sign(world.treasure.x - team.x) || 1;
  let lo = team.x, hi = team.x;
  while (lo - 1 >= 0 && world.map[team.y][lo - 1] === t) lo--;
  while (hi + 1 < W && world.map[team.y][hi + 1] === t) hi++;
  const fx = dx > 0 ? hi + 1 : lo - 1;
  const valid = inB(fx, team.y) && passable(fx, team.y) && !(other(team).x === fx && other(team).y === team.y) && !world.animals.some(a => a.x === fx && a.y === team.y);
  const place = kind === 'raft' ? PLACES[world.setting].river : PLACES[world.setting].mount;
  log(kind === 'raft' ? `🛶 ${team.name} build a raft to cross the ${place}!` : `🧗 ${team.name} start climbing the ${place}!`);
  const sim = team.ai ? simulate(team, kind) : null;
  let res = { win: false };
  if (valid) res = kind === 'climb' ? await climbScene(team, { x: fx, y: team.y }, sim) : await raftScene(team, lo, hi, dx, { x: fx, y: team.y }, sim);
  if (kind === 'raft' && valid && team.items.logs > 0) { team.items.logs--; log(`🪵 ${team.name} used their spare logs to build a sturdier raft.`); }
  if (res.win) {
    await walkTo(team, { x: fx, y: team.y });
    log(kind === 'raft' ? `✅ ${team.name} made it across the ${place}!` : `✅ ${team.name} conquered the ${place}!`);
  } else {
    log(kind === 'raft' ? `💦 ${team.name}' raft capsized! They swim back to the bank.` : `🪨 ${team.name} slipped and tumbled back down!`);
    if (valid) damage(team, 1);
    await walkTo(team, prevTile);
  }
}

async function ambush(team) {
  const foe = pick(ENEMIES[world.setting]);
  log(`⚠️ ${foe.name} ambush ${team.name}!`);
  const gang = makeGang(foe, team);
  focusOn(team.cx, team.cz);
  await moveAlong(gang, [{ x: gang.target.x, z: gang.target.z }], 5);
  await sleep(300);
  const res = await fightScene(team, gang, foe.name, foe.hp + hpAdj(team), team.ai ? simulate(team, 'fight') : null);
  damage(team, res.hits);
  if (res.win) gang.members.forEach(m => { m.h.flash = 0.6; m.h.flashColor.setRGB(1, 1, 1); });
  endCinematic(team.cx, team.cz);
  await removeGang(gang);
  if (game.over) return;
  if (res.win) { team.bonus += 1; floatAt(team, '+1 move ⚡', '#ffd54a'); log(`💪 ${team.name} drove off the ${foe.name}! +1 move next turn.`); }
  else { log(`🏃 ${team.name} fled from the ${foe.name} back to where they started.`); await walkTo(team, team.turnStart); }
}

function stealPiece(w, l) {
  const take = [...l.pieces].find(p => p !== 'own' && !w.pieces.has(p));
  if (take && w.pieces.size < 3) {
    l.pieces.delete(take); w.pieces.add(take);
    log(`📜 ${w.leader} snatches a map piece from ${l.name}! (${w.pieces.size}/3)`);
  } else {
    const lose = [...l.pieces].find(p => p !== 'own');
    if (lose) { l.pieces.delete(lose); log(`📜 ${w.leader} tears up one of ${l.name}' map pieces!`); }
  }
  updateUI();
}
async function teamFight(mover, defender) {
  log(`⚔️ ${mover.name} clash with ${defender.name}!`);
  const player = mover.ai ? defender : mover, opp = other(player);
  const res = await fightScene(player, opp, `${opp.leader}'s crew`, 4 + alive(opp).length + hpAdj(player), null);
  endCinematic(mover.cx, mover.cz);
  damage(player, res.hits);
  if (game.over) return;
  if (res.win) damage(opp, 2);
  if (game.over) return;
  const winner = res.win ? player : opp, loser = other(winner);
  log(`🏆 ${winner.leader} wins the fight!`);
  if (game.carrier === loser) {
    game.carrier = winner;
    log(`💰 ${winner.leader} grabs the treasure chest from ${loser.name}! Now ${winner.name} must carry it to their camp.`);
    floatAt(winner, '💰 Got the chest!', '#ffd24a'); SFX.play(winner.ai ? 'bad' : 'coin');
    if (!winner.ai) banner('💰 Chest stolen!', 'good'); else banner('💰 They took the chest!', 'bad');
    await sleep(1300); banner(null);
  } else stealPiece(winner, loser);
  if (loser === mover) { log(`↩️ ${mover.name} are driven back to where they started.`); await walkTo(mover, mover.turnStart); }
  else { defender.stunned = true; floatAt(defender, '💫 Stunned', '#ffd54a'); log(`💫 ${defender.name} are stunned and will miss their next turn!`); }
}

async function startTurn() {
  if (game.over) return;
  const team = game.teams[game.cur];
  if (isRemote(team)) {
    NET.live = false; game.state = 'remote'; game.reach = null; clearHL(); updateUI();
    banner(`⏳ ${team.leader} is playing…`); setTimeout(() => game && game.state === 'remote' && banner(null), 1600);
    return;
  }
  if (online()) NET.live = true;
  if (team.machete > 0) team.machete--;
  updateUI();
  focusOn(team.cx, team.cz);
  if (team.stunned) {
    team.stunned = false; log(`💫 ${team.name} are still dazed and skip this turn.`); updateUI();
    await sleep(1000); return endTurn();
  }
  team.turnStart = { x: team.x, y: team.y };
  if (team.ai) { game.state = 'ai'; renderActions(); await sleep(800); await aiTurn(team); }
  else {
    game.state = 'roll'; $('rollBtn').disabled = false; $('fab').textContent = '🎲';
    renderActions();
    if (!TUT.done) tutorial('roll');
    if (mode === '2p') { banner(`${team.id ? '🔵' : '🔴'} ${team.leader}'s turn`); setTimeout(() => game && game.state === 'roll' && banner(null), 1200); }
  }
}
async function endTurn() {
  if (game.over) return;
  game.cur = 1 - game.cur;
  if (game.cur === game.first) { await newRound(); if (game.over) return; }
  if (online() && NET.live) { NET.live = false; netSend({ t: 'turn', s: snapshot() }); }
  startTurn();
}
async function newRound() {
  game.state = 'world'; renderActions();
  game.round++; world.fields = {};
  $('roundChip').textContent = roundText();
  const lim = isleRule('limit', 0);
  if (lim && game.round > lim) {
    const h = game.teams.find(t => !t.ai), r = other(h);
    endGame(r, `Round ${lim} is over and the volcano is waking! ${h.leader}'s crew must flee the island without the treasure.`);
    return;
  }
  if (lim && game.round >= lim - 2) { banner(`⏳ ${lim - game.round + 1} round${lim - game.round ? 's' : ''} left!`, 'bad'); await sleep(1300); banner(null); }
  const w = curWeather(); // each weather lasts a few rounds
  if (w !== game.weather) {
    applyWeather(w);
    const B = WD().beasts.tiger;
    const msg = { day: ['☀️ The sun rises.', '☀️ Morning'], rain: WD().storm.msg, night: [`🌙 Night falls. ${B.icon} ${B.name}s hunt in the dark…`, '🌙 Nightfall'] }[w];
    log(msg[0]); banner(msg[1]); await sleep(1400); banner(null);
  }
  if (world.setting === 'seashore' && (game.round - 1) % 3 === 0) await setTide(!world.flooded);
  if (world.setting === 'volcano' && game.round % isleRule('erupt', 4) === 0 && !game.over) await eruption();
  if (game.over) return;
  await animalsAct();
}

// ---------- Volcano eruptions: lava bombs arc out of the crater ----------
function eruptFx() {
  banner('🌋 ERUPTION!', 'bad'); SFX.play('thunder'); SFX.play('rocks'); cam.shake = 0.7; flashScreen('#ff6a10');
  const glow = volcanoFx.children.find(o => o.isPointLight);
  if (glow) { glow.intensity = 240; setTimeout(() => { glow.intensity = 60; }, 2200); }
}
function lavaBomb(p, delay) {
  return new Promise(res => setTimeout(() => {
    if (!world) return res();
    const c = tileCenter(p.x, p.y), gy = Math.max(heightAt(c.x, c.z), waterY());
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffa030 }));
    ball.add(new THREE.PointLight(0xff6010, 10, 9, 2));
    const from = new V3(VOLC.x, VOLC.top, VOLC.z), to = new V3(c.x, gy, c.z), t0 = performance.now(), g = world.group;
    g.add(ball);
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / 1700);
      ball.position.lerpVectors(from, to, k); ball.position.y += Math.sin(k * Math.PI) * 45;
      if (k < 1) return;
      tickers.delete(tick); g.remove(ball);
      if (world && world.group === g) { rockfall(c.x, c.z); sparkles(c.x, gy + 0.3, c.z, 35); }
      cam.shake = Math.max(cam.shake, 0.3); SFX.play('hit');
      res();
    };
    tickers.add(tick);
  }, delay));
}
async function eruption() {
  log('🌋 The volcano erupts! Lava bombs rain down…');
  if (online() && NET.live) netSend({ t: 'erupt' });
  eruptFx();
  const spots = [];
  for (const t of game.teams) {
    if (!alive(t).length) continue;
    const opts = [[0, 0], ...DIRS].map(([dx, dy]) => ({ x: t.x + dx, y: t.y + dy })).filter(q => inB(q.x, q.y));
    spots.push(pick(opts));
  }
  for (let i = 0; i < 4; i++) spots.push({ x: 1 + rand(W - 2), y: rand(H) });
  await Promise.all(spots.map((q, i) => lavaBomb(q, i * 220)));
  for (const t of game.teams) {
    if (game.over) break;
    if (spots.some(q => q.x === t.x && q.y === t.y)) { log(`🔥 A lava bomb lands right on ${t.name}!`); flashScreen('#ff6a10'); damage(t, 1); }
  }
  await sleep(500); banner(null);
}

async function humanRoll() {
  if (!game) return;
  const team = game.teams[game.cur];
  if (game.state !== 'roll' || team.ai) return;
  game.state = 'rolling'; renderActions(); banner(null);
  await rollDice(team);
  if (Object.keys(game.reach.dist).length <= 1) { log(`${team.name} can't move anywhere this turn.`); game.reach = null; return endTurn(); }
  game.state = 'move';
  drawHighlights();
  if (!TUT.done && !TUT.move) tutorial('move');
}
function aiGoal(team) {
  const foe = other(team);
  if (game.carrier === team) return { x: team.startX, y: team.startY };
  if (game.carrier === foe) return { x: foe.x, y: foe.y };
  if (team.ai && mode === 'ai' && curDiff() === 'hard' && foe.pieces.size > team.pieces.size && man(team, foe) <= 6) return { x: foe.x, y: foe.y };
  if (team.pieces.size < 3) {
    let best = null, bd = Infinity;
    for (const s of world.shrineObjs) {
      if (team.pieces.has(s.id)) continue;
      const d = fieldTo(s)[K(team.x, team.y)];
      if (d < bd) { bd = d; best = s; }
    }
    return best || { x: foe.x, y: foe.y };
  }
  return world.treasure;
}
function aiUseItems(team) {
  if (team.items.medkit > 0 && team.members.some(m => m.hp <= 1)) useItem(team, 'medkit');
  if (team.items.compass > 0) useItem(team, 'compass');
  if (team.items.machete > 0 && team.machete <= 0) useItem(team, 'machete');
  if (team.items.trap > 0 && LV().trap > 0) {
    const foe = other(team), Fg = fieldTo(aiGoal(foe));
    const between = Fg[K(team.x, team.y)] < Fg[K(foe.x, foe.y)] && man(team, foe) <= 10;
    if (LV().trap >= 1 ? between : (man(team, foe) <= 8 || Math.random() < LV().trap)) useItem(team, 'trap');
  }
}
async function aiTurn(team) {
  aiUseItems(team);
  await rollDice(team);
  await sleep(400);
  const F = fieldTo(aiGoal(team));
  let best = null, bs = Infinity;
  for (const k in game.reach.dist) {
    const kk = +k;
    if (!isFinite(F[kk])) continue;
    const s = tileScore(team, kk, F) + Math.random() * LV().noise;
    if (s < bs) { bs = s; best = kk; }
  }
  const path = best === null ? [] : pathTo(game.reach, best % W, Math.floor(best / W));
  if (path.length <= 1) { log(`${team.name} wait and watch.`); game.reach = null; return endTurn(); }
  await performMove(team, path);
}

// ======================================================================
// Adventure campaign: 13 islands, each with its own rule, rival and 3 stars
// ======================================================================
const ISLANDS = [
  { id: 1, name: 'Parrot Cove', icon: '🦜', setting: 'jungle', diff: 'easy', rival: 'Chief Toro', par: 13, x: 7, y: 80,
    rule: 'A gentle first hunt: no special dangers.', story: 'Your voyage begins! Old Captain Ember hid a piece of the legendary Sunken Crown on each of ten islands. Chief Toro wants them too. Beat him to the first chest!' },
  { id: 2, name: 'Turtle Beach', icon: '🐢', setting: 'seashore', diff: 'easy', rival: 'Chief Toro', par: 13, x: 17, y: 60,
    rule: 'The tide floods the low sand every few rounds.', story: 'Sea turtles guard this sunny beach. Watch the tide: low sand vanishes under the waves when it rolls in.' },
  { id: 3, name: 'Misty Hollow', icon: '🌫️', setting: 'jungle', diff: 'normal', rival: 'Mad Marlo', par: 13, x: 10, y: 36, fog: 0.4,
    rule: 'Thick mist: you can only see nearby. Use the maps and the drone!', story: 'A strange mist hangs over this valley. Mad Marlo, a sneaky treasure thief, is already searching. Fly your 🚁 drone to scout through the fog.' },
  { id: 4, name: 'Tiger Ridge', icon: '🐅', setting: 'jungle', diff: 'normal', rival: 'Mad Marlo', par: 13, x: 24, y: 18, tigers: 5,
    rule: 'Five tigers roam the ridge.', story: 'The locals call it Tiger Ridge for a reason. Keep your Fighter healthy and stay away from the big cats.' },
  { id: 5, name: 'Storm Bay', icon: '⛈️', setting: 'seashore', diff: 'normal', rival: 'Captain Sable', par: 13, x: 36, y: 36, weather: ['rain', 'rain', 'day'],
    rule: 'Endless storms: slippery cliffs, wild rivers and shaky bridges.', story: 'Captain Sable, the pirate queen, sails into Storm Bay. Lightning cracks above the waves. Hold on tight on those bridges!' },
  { id: 6, name: "Smugglers' Reef", icon: '🏴‍☠️', setting: 'seashore', diff: 'normal', rival: 'Captain Sable', par: 12, x: 30, y: 62, ambush: 0.4, crates: 5,
    rule: 'Smugglers ambush often, but there are extra supply crates.', story: "Smugglers hide their loot all over the reef. More crates to open, but they don't like visitors…" },
  { id: 7, name: 'Moonlight Isle', icon: '🌙', setting: 'jungle', diff: 'normal', rival: 'The Shadow', par: 13, x: 44, y: 82, weather: ['night'], start: { torch: 1 },
    rule: 'Eternal night: tigers hunt further in the dark. You start with a 🔥 torch.', story: 'The sun never rises on Moonlight Isle. A mysterious rival called The Shadow moves silently through the trees.' },
  { id: 8, name: 'Croc Delta', icon: '🐊', setting: 'jungle', diff: 'hard', rival: 'The Shadow', par: 12, x: 54, y: 60, crocs: 3,
    rule: 'Crocodiles crowd every river bank.', story: 'The rivers here split into a hundred channels, and every one is full of hungry crocodiles. Raft carefully!' },
  { id: 9, name: 'Fever Marsh', icon: '🦟', setting: 'seashore', diff: 'hard', rival: 'Baron Grimm', par: 12, x: 50, y: 30, hp: 2, start: { medkit: 2 },
    rule: 'Swamp fever: your crew starts with 2 hearts each. You carry 2 🩹 medkits.', story: 'The marsh air makes everyone weak. Baron Grimm, the richest treasure hunter alive, thinks this is his chance to win.' },
  { id: 10, name: 'Skull Island', icon: '💀', setting: 'jungle', diff: 'hard', rival: 'Baron Grimm', par: 11, x: 64, y: 14, fog: 0.6, tigers: 4, weather: ['night', 'rain', 'day'], wEvery: 2, limit: 16,
    rule: 'Fog, storms, night, 4 tigers, and the chest must be home by round 16!', story: 'The last piece of the Sunken Crown lies on Skull Island. Everything you have learned comes down to this. Bring it home before the volcano wakes at round 16!' },
  { id: 11, name: 'Frostbite Pass', icon: '❄️', setting: 'snow', diff: 'hard', rival: 'Ivana Frost', par: 12, x: 78, y: 28, weather: ['day', 'rain', 'day', 'night'], wEvery: 2,
    rule: 'Blizzards come often (−1 move while they last). Snow leopards hunt at night.', story: 'The Sunken Crown glows with a secret map to three Lost Lands! The first is a frozen mountain pass. Ivana Frost, the ice queen of treasure hunters, is already climbing.' },
  { id: 12, name: 'Sunscorch Dunes', icon: '🏜️', setting: 'desert', diff: 'hard', rival: 'Sultan Zarik', par: 12, x: 72, y: 58, weather: ['day', 'rain', 'day'], wEvery: 2, ambush: 0.3,
    rule: 'Sandstorms (−1 move), hidden quicksand and tomb robbers in every dune.', story: 'The second Lost Land is a sea of sand. Sultan Zarik and his tomb robbers guard the Old Obelisk. Bring water and watch your step!' },
  { id: 13, name: 'Mount Ember', icon: '🌋', setting: 'volcano', diff: 'hard', rival: 'Baron Grimm', par: 12, x: 90, y: 76, erupt: 3, limit: 18,
    rule: 'The volcano erupts every 3 rounds, and the chest must be home by round 18!', story: "The last Lost Land: a living volcano. Baron Grimm has followed you all the way here. Grab Captain Ember's final treasure before the mountain blows!" },
];
const REWARDS = [
  { stars: 3, icon: '🪢', name: 'Rope', desc: 'start every game with a rope', apply: t => { t.items.rope = (t.items.rope || 0) + 1; } },
  { stars: 6, icon: '🩹', name: 'Medkit', desc: 'start every game with a medkit', apply: t => { t.items.medkit = (t.items.medkit || 0) + 1; } },
  { stars: 10, icon: '🚩', name: 'Golden flag', desc: 'your leader carries a golden flag', apply: () => {} },
  { stars: 14, icon: '🧭', name: 'Compass', desc: 'start every game with a compass', apply: t => { t.items.compass = (t.items.compass || 0) + 1; } },
  { stars: 18, icon: '🔪', name: 'Machete', desc: 'start every game with a machete', apply: t => { t.items.machete = (t.items.machete || 0) + 1; } },
  { stars: 24, icon: '❤️', name: 'Brave leader', desc: 'your leader gets a 4th heart', apply: t => { t.members[0].hp = t.members[0].max = t.members[0].max + 1; } },
  { stars: 30, icon: '🔥', name: 'Torch', desc: 'start every game with a torch', apply: t => { t.items.torch = (t.items.torch || 0) + 1; } },
  { stars: 36, icon: '🪤', name: 'Trap', desc: 'start every game with a trap', apply: t => { t.items.trap = (t.items.trap || 0) + 1; } },
];
const CAMP = {
  save: JSON.parse(localStorage.getItem('tr_camp') || '{}'),
  isle: null, // the island being played, or null in a quick game
  stars(id) { return (this.save[id] || 0); },
  total() { return ISLANDS.reduce((s, i) => s + this.stars(i.id), 0); },
  open(i) { return i.id === 1 || this.stars(i.id - 1) > 0; },
  record(id, n) { if (n > this.stars(id)) { this.save[id] = n; localStorage.setItem('tr_camp', JSON.stringify(this.save)); } },
  rewards() { const t = this.total(); return REWARDS.filter(r => t >= r.stars); },
};
const isleRule = (k, d) => (CAMP.isle && CAMP.isle[k] !== undefined ? CAMP.isle[k] : d);
const goldFlag = () => mode === 'ai' && CAMP.total() >= 10;
function starGoals(i) {
  return [`Win the race${i.limit ? ` before round ${i.limit} ends` : ''}`, `Win by round ${i.par}`, 'Win with no crew member knocked out'];
}
function campStars(team) {
  const i = CAMP.isle;
  return 1 + (game.round <= i.par ? 1 : 0) + (team.members.every(m => m.hp > 0) ? 1 : 0);
}
const starStr = n => '⭐'.repeat(n) + '☆'.repeat(3 - n);

function drawCampaign() {
  const sea = $('campSea');
  sea.querySelectorAll('.isle').forEach(e => e.remove());
  // dotted voyage route
  const pts = ISLANDS.map(i => `${i.x},${i.y}`).join(' ');
  $('campRoute').setAttribute('points', pts);
  ISLANDS.forEach(i => {
    const el = document.createElement('button');
    const open = CAMP.open(i), s = CAMP.stars(i.id);
    el.className = 'isle' + (open ? '' : ' locked') + (s ? ' done' : '');
    el.style.left = i.x + '%'; el.style.top = i.y + '%';
    el.innerHTML = `<span class="ic">${open ? i.icon : '🔒'}</span><span class="nm">${i.id}. ${i.name}</span><span class="st">${open ? starStr(s) : ''}</span>`;
    el.onclick = () => { if (open) return showIsle(i); const tg = document.querySelector('.campTag'); tg.textContent = `🔒 Win island ${i.id - 1} first to sail to ${i.name}.`; tg.style.color = '#9b2c12'; };
    sea.appendChild(el);
  });
  const tot = CAMP.total();
  $('campStars').textContent = `⭐ ${tot} / ${ISLANDS.length * 3}`;
  $('campRewards').innerHTML = REWARDS.map(r => `<span class="rw ${tot >= r.stars ? 'got' : ''}" title="${r.desc}">${r.icon} <b>${r.name}</b><small>${tot >= r.stars ? r.desc : `${r.stars} ⭐ to unlock`}</small></span>`).join('');
}
function showIsle(i) {
  $('isleIcon').textContent = i.icon;
  $('isleName').textContent = `Island ${i.id}: ${i.name}`;
  $('isleMeta').textContent = `${WORLDS[i.setting].label} · Rival: ${i.rival} · ${{ easy: '🙂 Easy', normal: '😎 Normal', hard: '😈 Hard' }[i.diff]}`;
  $('isleStory').textContent = i.story;
  $('isleRule').textContent = '⚠️ ' + i.rule;
  const s = CAMP.stars(i.id);
  $('isleGoals').innerHTML = starGoals(i).map((g, k) => `<li class="${s > k ? 'got' : ''}">${s > k ? '⭐' : '☆'} ${g}</li>`).join('');
  $('isleCard').classList.add('show');
  $('sailBtn').onclick = () => { $('isleCard').classList.remove('show'); playIsland(i); };
}
function playIsland(i) {
  CAMP.isle = i;
  mode = 'ai'; setting = i.setting;
  $('campaign').classList.remove('show');
  startGame();
}
function openCampaign() {
  const tg = document.querySelector('.campTag'); tg.textContent = 'Captain Ember hid a piece of the Sunken Crown on each island. Win an island to sail on to the next.'; tg.style.color = '';
  drawCampaign();
  $('campaign').classList.add('show');
}

// ======================================================================
// Online multiplayer: two browsers linked through a tiny Firebase relay room.
// The player whose turn it is runs that turn (and the world round that follows);
// the other screen watches the moves and log, then gets the full state.
// ======================================================================
const NET = { on: false, peer: null, conn: null, me: 0, host: false, code: '', live: false, remoteName: '', applying: false, timer: null };
const ROOM_PREFIX = 'treasure-rivals-', CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
let modelsReady = false;
const online = () => mode === 'online';
const isRemote = t => online() && t.id !== NET.me;
const netSend = msg => { if (NET.conn && NET.conn.open) try { NET.conn.send(msg); } catch (e) { console.warn(e); } };
const myName = () => { const v = $('nameA').value.trim(); return v && !(NET.me === 1 && v === 'Captain Rhea') ? v : (NET.me ? 'Chief Toro' : 'Captain Rhea'); };
function netStatus(html, cls = '') { $('netStatus').innerHTML = html; $('netStatus').className = cls; }
function netReset() {
  clearTimeout(NET.timer); NET.ticket = null;
  const { conn, peer } = NET;
  Object.assign(NET, { on: false, peer: null, conn: null, live: false, code: '', remoteName: '' });
  try { conn && conn.close(); } catch (e) { /* ignore */ }
  try { peer && peer.destroy(); } catch (e) { /* ignore */ }
  $('roomBox').style.display = 'none';
  syncStart();
}
// test transport (?net=bc): two tabs of the same browser talk over a BroadcastChannel instead of the internet
const BC_TEST = new URLSearchParams(location.search).get('net') === 'bc';
function bcConn(code, self) {
  const ch = new BroadcastChannel('trv-' + code), h = {};
  const c = { open: false, send: m => ch.postMessage({ from: self, m }), close: () => { ch.postMessage({ from: self, bye: 1 }); ch.close(); }, on: (e, f) => { h[e] = f; } };
  ch.onmessage = e => {
    const d = e.data;
    if (d.from === self) return;
    if (d.bye) { c.open = false; h.close && h.close(); return; }
    if (d.hi) { if (!c.open) { c.open = true; ch.postMessage({ from: self, hi: 1 }); h.open && h.open(); } return; }
    h.data && h.data(d.m);
  };
  setTimeout(() => ch.postMessage({ from: self, hi: 1 }), 50);
  return c;
}
// the real transport: a Firebase Realtime Database room, written with REST and read live with EventSource.
// Sends are queued and posted one batch at a time, so messages always arrive in order.
const FB_DB = 'https://treasure-rivals-game-default-rtdb.asia-southeast1.firebasedatabase.app';
const fbUrl = path => `${FB_DB}/rooms/${path}.json`;
function fbConn(code, self) {
  const h = {}, seen = new Set(), queue = [];
  let partner = null, es = null, beat = null, watch = null, closed = false, sending = false, lastSeen = Date.now();
  const post = (msgs, to = partner) => fetch(fbUrl(code + '/m'), { method: 'POST', keepalive: true, body: JSON.stringify({ f: self, to: to || '', d: JSON.stringify(msgs) }) });
  const flush = async () => {
    if (sending || !queue.length) return;
    sending = true;
    const batch = queue.splice(0, queue.length);
    try { await post(batch); } catch (e) { queue.unshift(...batch); await sleep(800); }
    sending = false;
    if (queue.length && !closed) flush();
  };
  const finish = () => {
    if (closed) return;
    closed = true; c.open = false;
    es && es.close(); clearInterval(beat); clearInterval(watch);
    if (self === 'h') fetch(fbUrl(code), { method: 'DELETE', keepalive: true }).catch(() => {}); // the host tidies the room away
    h.close && h.close();
  };
  const c = {
    open: false,
    send: m => { if (closed) return; queue.push(m); flush(); },
    on: (e, f) => { h[e] = f; },
    close: async () => {
      if (closed) return;
      try { if (partner) await post([{ t: '_bye' }]); if (self === 'h') await fetch(fbUrl(code), { method: 'DELETE', keepalive: true }); } catch (e) { /* offline */ }
      finish();
    },
    bye: () => {
      if (closed) return;
      if (partner) post([{ t: '_bye' }]).catch(() => {});
      if (self === 'h') fetch(fbUrl(code), { method: 'DELETE', keepalive: true }).catch(() => {});
    },
  };
  const onMsg = (key, v) => {
    if (!v || seen.has(key)) return;
    seen.add(key);
    if (v.f === self || (v.to && v.to !== self)) return;
    let msgs; try { msgs = JSON.parse(v.d); } catch (e) { return; }
    for (const m of msgs) {
      if (m.t === '_hi') {
        if (!partner && (self === 'h' ? v.f[0] === 'g' : v.f === 'h')) {
          partner = v.f; lastSeen = Date.now(); c.open = true;
          if (self === 'h') post([{ t: '_hi' }]);
          h.open && h.open();
        } else if (self === 'h' && partner && v.f !== partner) post([{ t: 'full' }], v.f);
        continue;
      }
      if (!partner) { if (m.t === 'full' && v.f === 'h') h.data && h.data(m); continue; }
      if (v.f !== partner) continue;
      if (m.t === '_bye') { finish(); return; }
      h.data && h.data(m);
    }
  };
  const onEvent = e => {
    let ev; try { ev = JSON.parse(e.data); } catch (err) { return; }
    const { path, data } = ev;
    if (path === '/' && data === null && partner) { finish(); return; } // the host closed the room
    if (path === '/') { if (data && data.m) Object.keys(data.m).sort().forEach(k => onMsg(k, data.m[k])); if (data && data.p && partner && data.p[partner]) lastSeen = Date.now(); return; }
    if (path === '/m') { if (data) Object.keys(data).sort().forEach(k => onMsg(k, data[k])); return; }
    if (path.startsWith('/m/')) { onMsg(path.slice(3), data); return; }
    if (partner && path === '/p/' + partner) lastSeen = Date.now();
  };
  es = new EventSource(fbUrl(code));
  es.addEventListener('put', onEvent);
  es.addEventListener('patch', onEvent);
  es.addEventListener('open', () => { if (self !== 'h' && !partner) post([{ t: '_hi' }], 'h'); });
  // heartbeat: each side stamps its id every 8s; no stamp from the partner for 30s means they are gone
  const stamp = () => fetch(fbUrl(`${code}/p/${self}`), { method: 'PUT', body: String(Date.now()) }).catch(() => {});
  stamp(); beat = setInterval(stamp, 8000);
  watch = setInterval(() => { if (partner && Date.now() - lastSeen > 30000) finish(); }, 3000);
  return c;
}
async function roomStamp(code) {
  const r = await fetch(fbUrl(code + '/h'));
  return r.ok ? r.json() : null;
}
async function hostRoom() {
  netReset();
  NET.host = true; NET.me = 0;
  const ticket = NET.ticket = {};
  netStatus('Opening a room…');
  try {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code = Array.from({ length: 5 }, () => CODE_CHARS[rand(CODE_CHARS.length)]).join('');
      if (BC_TEST) break;
      const st = await roomStamp(code);
      if (st === null || Date.now() - st > 6 * 3600e3) break;
    }
    if (!BC_TEST) await fetch(fbUrl(code), { method: 'PUT', body: JSON.stringify({ h: Date.now() }) });
    if (NET.ticket !== ticket) return;
    NET.code = code;
    $('roomCode').textContent = code; $('roomBox').style.display = '';
    netStatus('Waiting for your friend to join… Send them the code or the invite link.');
    bindConn(BC_TEST ? bcConn(code, 'h') : fbConn(code, 'h'));
  } catch (e) {
    console.warn(e);
    if (NET.ticket === ticket) netStatus('Could not reach the game server. Check your internet connection and try again.', 'bad');
  }
}
async function joinRoom(raw) {
  const code = (raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 5) return netStatus('Type the 5-letter room code your friend gave you.', 'bad');
  netReset();
  NET.host = false; NET.me = 1;
  const ticket = NET.ticket = {};
  netStatus(`Connecting to room ${code}…`);
  if (!BC_TEST) {
    try {
      const st = await roomStamp(code);
      if (NET.ticket !== ticket) return;
      if (st === null) return netStatus(`No room called <b>${code}</b>. Check the code (your friend must keep their game open).`, 'bad');
    } catch (e) { return netStatus('Could not reach the game server. Check your internet connection and try again.', 'bad'); }
  }
  bindConn(BC_TEST ? bcConn(code, 'g') : fbConn(code, 'g' + Math.random().toString(36).slice(2, 8)));
  NET.timer = setTimeout(() => {
    if (NET.ticket === ticket && !NET.on) netStatus('The room did not answer. Check that your friend still has the game open, or the room may be full.', 'bad');
  }, 15000);
}
function bindConn(c) {
  NET.conn = c;
  c.on('open', () => { clearTimeout(NET.timer); NET.on = true; netSend({ t: 'hello', name: myName() }); });
  c.on('data', m => { try { onNet(m); } catch (e) { console.error(e); } });
  c.on('close', onNetClose);
  c.on('error', onNetClose);
}
function onNetClose() {
  if (!NET.conn) return;
  const name = NET.remoteName || 'Your friend';
  NET.conn = null; NET.on = false; NET.live = false;
  syncStart();
  if (game && online() && !game.over) {
    game.over = true; game.state = 'over'; renderActions(); clearHL(); banner(null);
    showNote('🔌', 'Connection lost', `${name} left the game or lost their connection. The online game has ended.`).then(() => { backToMenu(); netReset(); netStatus('The last game ended. Create or join a new room.'); });
  } else netStatus(`${esc(name)} left the room.`, 'bad');
}
function onNet(m) {
  if (m.t === 'hello') {
    NET.remoteName = String(m.name || '').slice(0, 18) || (NET.host ? 'Chief Toro' : 'Captain Rhea');
    netStatus(NET.host ? `✅ <b>${esc(NET.remoteName)}</b> joined! Pick where to hunt, then press Start.` : `✅ Connected to <b>${esc(NET.remoteName)}</b>'s room. Waiting for them to start the hunt…`, 'good');
    syncStart();
  } else if (m.t === 'bye') { onNetClose(); return; }
  else if (m.t === 'full') { netStatus('That room already has two players.', 'bad'); netReset(); }
  else if (m.t === 'start' && !NET.host) {
    $('win').classList.remove('show'); $('note').classList.remove('show');
    if (game) backToMenu(false);
    setting = m.setting; mode = 'online'; CAMP.isle = null;
    startGame({ gen: { ...m.gen, bridges: new Set(m.gen.bridges) }, wseed: m.wseed, first: m.first, names: m.names, animals: m.animals });
  }
  if (!game) return;
  if (m.t === 'mv') {
    const g = m.who[0] === 'T' ? game.teams[+m.who.slice(1)] : world.animals[+m.who.slice(1)];
    if (!g) return;
    const pts = m.pts.map(([x, z]) => ({ x, z }));
    moveAlong(g, pts, m.sp);
    if (m.who[0] === 'T' && cam.mode === 'free') focusOn(pts[pts.length - 1].x, pts[pts.length - 1].z);
  } else if (m.t === 'log') log(m.s);
  else if (m.t === 'erupt') { eruptFx(); setTimeout(() => banner(null), 2500); }
  else if (m.t === 'float') { const t = game.teams[m.id]; if (t) floatAt(t, m.s, m.c); }
  else if (m.t === 'turn') { applySnap(m.s); startTurn(); }
  else if (m.t === 'end') { applySnap(m.s); NET.applying = true; endGame(game.teams[m.w], m.text); NET.applying = false; }
}
addEventListener('pagehide', () => { if (NET.conn && NET.conn.bye) NET.conn.bye(); else netSend({ t: 'bye' }); });
function snapshot() {
  return {
    g: { cur: game.cur, round: game.round, weather: game.weather, dug: game.dug, carrier: game.carrier ? game.carrier.id : -1 },
    teams: game.teams.map(t => ({ x: t.x, y: t.y, hp: t.members.map(m => [m.hp, m.max]), items: t.items, pieces: [...t.pieces], stunned: t.stunned, bonus: t.bonus, machete: t.machete, compass: t.compass })),
    crates: world.crateObjs.map(c => (c.taken ? 1 : 0)),
    traps: world.traps.map(t => [t.x, t.y, t.owner]),
    animals: world.animals.map(a => [a.x, a.y]),
    broken: world.bridgeObjs.map(b => (b.broken ? 1 : 0)),
    flooded: world.flooded,
  };
}
// move a group to its tile, unless it is already walking there
function settle(g, x, y, sp) {
  const c = tileCenter(x, y), end = g.route && g.route[g.route.length - 1];
  const changed = g.x !== x || g.y !== y;
  g.x = x; g.y = y;
  if (end && Math.hypot(end.x - c.x, end.z - c.z) < 1.2) return;
  if (changed || Math.hypot(g.cx - c.x, g.cz - c.z) > 1.2) moveAlong(g, [c], sp);
}
function applySnap(s) {
  game.round = s.g.round; $('roundChip').textContent = roundText();
  if (s.g.weather !== game.weather) applyWeather(s.g.weather);
  game.cur = s.g.cur;
  if (s.g.dug && !game.dug) {
    const C = world.chest; world.xMark.visible = false;
    C.chest.visible = true; C.chest.scale.setScalar(0.6); C.chest.rotation.y = 0; C.lidPivot.rotation.x = 0; C.glow.intensity = 1.2; C.anim = false;
  }
  game.dug = s.g.dug;
  game.carrier = s.g.carrier >= 0 ? game.teams[s.g.carrier] : null;
  s.teams.forEach((d, i) => {
    const t = game.teams[i];
    t.members.forEach((m, k) => { [m.hp, m.max] = d.hp[k]; });
    Object.assign(t, { items: d.items, pieces: new Set(d.pieces), stunned: d.stunned, bonus: d.bonus, machete: d.machete, compass: d.compass, fixedY: null });
    settle(t, d.x, d.y, 3.3);
  });
  world.crateObjs.forEach((c, i) => { if (s.crates[i] && !c.taken) { c.taken = true; world.group.remove(c.mesh); } });
  const tk = (x, y, o) => `${x},${y},${o}`, want = new Set(s.traps.map(t => tk(...t)));
  world.traps = world.traps.filter(t => { const keep = want.has(tk(t.x, t.y, t.owner)); if (!keep) world.group.remove(t.mesh); return keep; });
  for (const [x, y, owner] of s.traps) {
    if (world.traps.some(t => t.x === x && t.y === y && t.owner === owner)) continue;
    const mesh = makeTrapMesh(), c = tileCenter(x, y);
    mesh.position.set(c.x, groundY(c.x, c.z) + 0.02, c.z); world.group.add(mesh);
    world.traps.push({ x, y, owner, mesh, sprung: false });
  }
  world.bridgeObjs.forEach((b, i) => {
    if (!s.broken[i] || b.broken) return;
    b.broken = true; b.keys.forEach(k => world.bridges.delete(k)); world.group.remove(b.group);
  });
  world.animals.forEach((a, i) => { const p = s.animals[i]; if (p) settle(a, p[0], p[1], 2); });
  if (s.flooded !== world.flooded) { world.flooded = s.flooded; world.tideTarget = s.flooded ? 0.15 : WATER_Y; }
  world.fields = {};
  updateUI();
}
function hostStartOnline() {
  if (!NET.on || !NET.host || !modelsReady) return;
  setting = document.querySelector('#settingRow .choice.sel').dataset.v;
  mode = 'online'; CAMP.isle = null;
  const gen = genMap(setting), wseed = rand(1e9), first = rand(2), names = [myName(), NET.remoteName];
  startGame({ gen, wseed, first, names });
  netSend({ t: 'start', setting, gen: { ...gen, bridges: [...gen.bridges] }, wseed, first, names, animals: world.animals.map(a => [a.kind, a.x, a.y, a.zone]) });
}
function syncStart() {
  const on = online();
  $('onlineWrap').style.display = on ? '' : 'none';
  $('nameBLabel').style.display = on ? 'none' : '';
  $('nameALabel').firstChild.textContent = on ? '😀 Your name ' : '🔴 Red team leader ';
  const b = $('startBtn');
  if (!modelsReady) return;
  if (!on) { b.disabled = false; b.textContent = 'Start the Hunt ➜'; $('netStartBtn').style.display = 'none'; return; }
  b.disabled = !(NET.on && NET.host);
  $('netStartBtn').style.display = NET.on && NET.host ? '' : 'none';
  b.textContent = NET.on ? (NET.host ? 'Start the online hunt ➜' : `Waiting for ${NET.remoteName || 'the host'} to start…`) : 'Create or join a room first';
}
async function copyInvite() {
  const url = `${location.origin}${location.pathname}?room=${NET.code}`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'Treasure Rivals', text: `Join my treasure hunt! Room code ${NET.code}`, url }); return; }
    await navigator.clipboard.writeText(url);
    $('copyBtn').textContent = '✅ Link copied!';
  } catch (e) { $('copyBtn').textContent = url; }
  setTimeout(() => { $('copyBtn').textContent = '🔗 Copy invite link'; }, 2500);
}

// ======================================================================
// Start / end
// ======================================================================
async function endGame(winner, text) {
  if (game.over) return;
  if (online() && !NET.applying) { NET.live = false; netSend({ t: 'end', w: winner.id, text, s: snapshot() }); }
  game.over = true; game.state = 'over'; $('rollBtn').disabled = true;
  game.carrier = null;
  updateUI(); clearHL();
  log(`🏆 ${winner.name} win!`);
  SFX.drums(false);
  const humanWon = !winner.ai || mode === '2p';
  setTimeout(() => { SFX.play(humanWon ? 'win' : 'lose'); SFX.play('coin'); }, 1500);
  const C = world.chest, out = winner.startX === 0 ? -1 : 1;
  const atCamp = winner.x === winner.startX && winner.y === winner.startY;
  const c = { x: winner.cx - (atCamp ? out * 0.35 : 0), z: winner.cz };
  world.xMark.visible = false;
  C.anim = true; C.chest.visible = true; C.chest.rotation.y = 0; C.chest.scale.setScalar(1);
  C.y = heightAt(c.x, c.z + 1.1);
  C.chest.position.set(c.x, C.y - 0.7, c.z + 1.1);
  winner.heading = 0; // crew turns to face the chest
  cinematic(new V3(c.x + 1.6, C.y + 5.5, c.z + 5.2), new V3(c.x, C.y + 0.4, c.z + 0.9));
  const t0 = performance.now();
  const tick = () => {
    const t = (performance.now() - t0) / 1000;
    C.chest.position.y = C.y - 0.7 + Math.min(1, t / 1.2) * 0.72;
    C.lidPivot.rotation.x = -Math.min(1, Math.max(0, (t - 1.4) / 0.8)) * 1.9;
    C.glow.intensity = Math.min(1, Math.max(0, t - 1.4)) * 6;
  };
  tickers.add(tick);
  setTimeout(() => game && sparkles(c.x, C.y + 0.6, c.z + 1.1, 160), 1500);
  $('winTitle').textContent = `🏆 ${winner.leader} and the ${winner.name} win!`;
  $('winTitle').style.color = winner.css;
  $('winText').textContent = text;
  const I = CAMP.isle, last = I && I.id === ISLANDS.length;
  $('winStars').innerHTML = ''; $('winReward').textContent = '';
  $('nextBtn').style.display = 'none'; $('mapBtn').style.display = I ? '' : 'none';
  $('againBtn').textContent = I ? '🔁 Retry island' : online() ? (NET.host && NET.on ? '🔁 Rematch' : 'Back to lobby') : 'Play Again';
  if (I) {
    if (!winner.ai) {
      const before = CAMP.total(), n = campStars(winner);
      CAMP.record(I.id, n);
      const got = REWARDS.filter(r => r.stars > before && r.stars <= CAMP.total());
      $('winStars').innerHTML = starGoals(I).map((g, k) => `<div class="${k < n ? 'got' : ''}">${k < n ? '⭐' : '☆'} ${g}</div>`).join('');
      if (got.length) $('winReward').textContent = `🎁 New reward${got.length > 1 ? 's' : ''}: ${got.map(r => `${r.icon} ${r.name} (${r.desc})`).join(', ')}!`;
      if (last) $('winText').textContent = `${text} You conquered all three Lost Lands! 👑 You are a true legend of the seas. Try for all ${ISLANDS.length * 3} stars!`;
      else if (I.id === 10) $('winText').textContent = `${text} The Sunken Crown is complete! 👑 But its jewels glow with a map to three Lost Lands…`;
      else { $('nextBtn').style.display = ''; $('nextBtn').textContent = `⛵ Next: ${ISLANDS[I.id].icon} ${ISLANDS[I.id].name}`; }
    } else $('winStars').innerHTML = `<div>${I.rival} wins this island for now. Try a new plan and sail again!</div>`;
  }
  setTimeout(() => $('win').classList.add('show'), 3200);
}

function startGame(net = null) {
  const nameA = net ? net.names[0] : $('nameA').value.trim() || 'Captain Rhea', nameB = net ? net.names[1] : CAMP.isle ? CAMP.isle.rival : ($('nameB').value.trim() || 'Chief Toro');
  tickers.clear();
  const gen = net ? net.gen : genMap(setting);
  buildWorld(gen, setting, net && net.wseed);
  if (net && net.animals) {
    world.animals.forEach(a => world.group.remove(a.h.wrap)); world.animals = [];
    net.animals.forEach(([kind, x, y, zone]) => addAnimal(kind, { x, y }, zone));
  }
  game = { cur: net ? net.first : rand(2), state: 'idle', reach: null, hover: null, over: false, round: 1, weather: 'day', carrier: null, dug: false };
  game.first = game.cur;
  game.teams = [makeTeam(0, nameA, gen.starts[0], online() && NET.me !== 0), makeTeam(1, nameB, gen.starts[1], mode === 'ai' || (online() && NET.me !== 1))];
  game.groups = [...game.teams];
  if (mode === 'ai') {
    const me = game.teams[0], hp = isleRule('hp', 0);
    if (hp) me.members.forEach(m => { m.hp = m.max = hp; });
    Object.entries(isleRule('start', {})).forEach(([k, n]) => { me.items[k] = (me.items[k] || 0) + n; });
    CAMP.rewards().forEach(r => r.apply(me));
  }
  game.teams.forEach(t => { buildCamp(world.group, t); createCrew(t); });
  SFX.init();
  const w0 = curWeather();
  applyWeather(w0);
  SFX.ambience(setting, w0);
  $('roundChip').textContent = roundText();
  $('start').style.display = 'none';
  document.body.classList.add('playing');
  $('log').innerHTML = '';
  buildSide();
  cam.mode = 'free'; controls.enabled = true; camera.near = 0.1; camera.fov = 42; camera.updateProjectionMatrix();
  cam.view = 'orbit'; syncViewUI();
  const st = game.teams[game.cur];
  controls.target.set(st.cx, 0, st.cz); camera.position.set(st.cx * 0.6, 20, st.cz + 22);
  log(`🗺️ The hunt begins in ${WORLDS[setting].title}! Your map is torn: find 2 more pieces at the glowing shrines 💎, dig at the X, then carry the chest home to camp ⛺.`);
  log(WORLDS[setting].intro);
  log(`${st.leader} goes first.`);
  const I = CAMP.isle;
  if (I) {
    log(`${I.icon} Island ${I.id}: ${I.name}. ${I.rule}`);
    game.state = 'intro';
    showNote(I.icon, `Island ${I.id}: ${I.name}`, `${I.story}\n\n⚠️ ${I.rule}\n\n⭐ Stars: ${starGoals(I).join(' · ')}`).then(() => game && !game.over && startTurn());
  } else startTurn();
}
const curWeather = () => { const ws = isleRule('weather', WEATHER), ev = isleRule('wEvery', 3); return ws[Math.floor((game.round - 1) / ev) % ws.length]; };
const roundText = () => { const lim = isleRule('limit', 0), I = CAMP.isle; return `${I ? I.icon + ' ' : ''}Round ${game.round}${lim ? ' / ' + lim : ''}`; };

document.querySelectorAll('#settingRow .choice').forEach(el => el.onclick = () => {
  document.querySelectorAll('#settingRow .choice').forEach(c => c.classList.remove('sel'));
  el.classList.add('sel'); setting = el.dataset.v;
  if (soldier && !game) buildWorld(genMap(setting), setting);
});
document.querySelectorAll('#modeRow .choice').forEach(el => el.onclick = () => {
  document.querySelectorAll('#modeRow .choice').forEach(c => c.classList.remove('sel'));
  el.classList.add('sel'); mode = el.dataset.v;
});
$('startBtn').onclick = () => {
  if (online()) { hostStartOnline(); return; }
  CAMP.isle = null;
  setting = document.querySelector('#settingRow .choice.sel').dataset.v;
  mode = document.querySelector('#modeRow .choice.sel').dataset.v;
  startGame();
};
$('rollBtn').onclick = humanRoll;
$('fab').onclick = humanRoll;
$('focusBtn').onclick = () => {
  if (!game) return;
  const t = game.teams[game.cur];
  if (cam.view === 'fpv' && cam.mode === 'free') { fpv.yaw = fpvTeam().heading + Math.PI; fpv.pitch = -0.12; fpv.lookT = 0; return; }
  if (cam.view === 'drone' && cam.mode === 'free') { drone.pos.set(t.cx, groundY(t.cx, t.cz) + 14, t.cz + 12); drone.yaw = 0; drone.pitch = -0.85; drone.vel.set(0, 0, 0); return; }
  // safety net: if the camera is stuck in a cutscene shot with nothing playing, hand it back to the player
  if (cam.mode !== 'free' && !MG.active && !game.over && ['roll', 'move'].includes(game.state)) { endCinematic(t.cx, t.cz); return; }
  focusOn(t.cx, t.cz);
};
$('sideBtn').onclick = () => $('side').classList.toggle('hidden');
document.addEventListener('pointerdown', e => { if (e.target.closest('button, .choice')) { SFX.init(); SFX.play('click'); } }, true);
const muteIcon = () => { $('muteBtn').textContent = SFX.muted ? '🔇' : '🔊'; };
muteIcon(); $('volSlider').value = SFX.volume;
$('muteBtn').onclick = () => { SFX.init(); SFX.toggleMute(); muteIcon(); };
$('volSlider').oninput = e => { SFX.init(); SFX.setVolume(+e.target.value); if (SFX.muted && +e.target.value > 0) { SFX.toggleMute(); muteIcon(); } };
cam.low = false;
$('viewBtn').onclick = () => {
  if (cam.mode !== 'free' || cam.view !== 'orbit') return;
  cam.low = !cam.low;
  const tg = controls.target, off = camera.position.clone().sub(tg), az = Math.atan2(off.x, off.z);
  const pitch = cam.low ? 0.06 : 0.74, dist = cam.low ? 24 : 29;
  const gy = heightAt(tg.x, tg.z) + (cam.low ? 8 : 0);
  controls.maxPolarAngle = cam.low ? 1.6 : 1.36;
  cam.goalTarget.set(tg.x, gy, tg.z); cam.goalPos.set(tg.x + Math.sin(az) * Math.cos(pitch) * dist, gy + Math.sin(pitch) * dist, tg.z + Math.cos(az) * Math.cos(pitch) * dist);
  cam.offset.copy(cam.goalPos).sub(cam.goalTarget);
  cam.mode = 'return'; controls.enabled = false;
  setTimeout(() => { if (cam.mode === 'return') { cam.mode = 'free'; controls.enabled = true; } }, 1200);
  $('viewBtn').innerHTML = cam.low ? '🗺️<span class="lbl"> Top</span>' : '🌄<span class="lbl"> Sky</span>';
};
function zoomBy(f) {
  if (cam.mode !== 'free') return;
  if (cam.view === 'fpv') { camera.fov = clamp(camera.fov * (f < 1 ? 0.8 : 1.25), 22, 70); camera.updateProjectionMatrix(); return; }
  if (cam.view === 'drone') { drone.pos.addScaledVector(new V3(0, 0, -1).applyQuaternion(camera.quaternion), f < 1 ? 5 : -5); return; }
  const off = camera.position.clone().sub(controls.target);
  const d = clamp(off.length() * f, controls.minDistance, controls.maxDistance);
  cam.follow = false;
  const t0 = camera.position.clone(), t1 = controls.target.clone().add(off.setLength(d)), st = performance.now();
  const tick = () => { const k = Math.min(1, (performance.now() - st) / 250); camera.position.lerpVectors(t0, t1, 1 - (1 - k) ** 2); if (k >= 1) tickers.delete(tick); };
  tickers.add(tick);
}
$('fpvBtn').onclick = () => setView('fpv');
$('droneBtn').onclick = () => setView('drone');
{
  // drone joystick (left thumb) and altitude buttons
  const joy = $('joy'), knob = $('joyKnob');
  let jp = null;
  const setJ = e => {
    const r = joy.getBoundingClientRect(), R2 = r.width / 2;
    let x = (e.clientX - r.left - R2) / R2, y = (e.clientY - r.top - R2) / R2;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    drone.joy.x = x; drone.joy.y = -y;
    knob.style.transform = `translate(${x * R2 * 0.6}px, ${y * R2 * 0.6}px)`;
  };
  joy.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); jp = e.pointerId; joy.setPointerCapture(e.pointerId); setJ(e); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === jp) setJ(e); });
  const endJ = e => { if (e.pointerId !== jp) return; jp = null; drone.joy.x = drone.joy.y = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', endJ); joy.addEventListener('pointercancel', endJ);
  const hold = (id, v) => {
    const b = $(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); drone.lift = v; b.setPointerCapture(e.pointerId); });
    const up = () => { drone.lift = 0; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  };
  hold('liftUp', 1); hold('liftDown', -1);
}
$('zoomIn').onclick = () => zoomBy(0.65);
$('zoomOut').onclick = () => zoomBy(1.5);
const fsEl = document.documentElement;
if (!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen)) $('fullBtn').style.display = 'none';
$('fullBtn').onclick = () => {
  const on = document.fullscreenElement || document.webkitFullscreenElement;
  if (on) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl).catch?.(() => {});
};
document.addEventListener('fullscreenchange', () => setTimeout(placeHud, 100));
$('helpBtn').onclick = () => showNote('🗺️', 'How to play', 'Roll 🎲, then tap a glowing square twice to march. Visit 2 💎 shrines for map pieces, dig at the red X, and carry the chest home to camp ⛺. Open 📦 crates for gear and tap an item button to use it. Win fights by tapping when the needle is in the green zone.');
const syncDiff = () => {
  document.querySelectorAll('#diffRow .choice').forEach(c => c.classList.toggle('sel', c.dataset.v === difficulty));
  $('diffWrap').style.display = mode === 'ai' ? '' : 'none';
};
document.querySelectorAll('#diffRow .choice').forEach(el => el.onclick = () => { difficulty = el.dataset.v; localStorage.setItem('tr_diff', difficulty); syncDiff(); });
document.querySelectorAll('#modeRow .choice').forEach(el => el.addEventListener('click', () => { syncDiff(); syncStart(); }));
syncDiff();
if (innerWidth < 1000) $('side').classList.add('hidden');
function backToMenu(rebuild = true) {
  $('win').classList.remove('show');
  document.body.classList.remove('playing');
  tickers.clear();
  game = null;
  cam.mode = 'free'; controls.enabled = true; cam.view = 'orbit'; syncViewUI(); camera.fov = 42; camera.updateProjectionMatrix();
  if (rebuild) { buildWorld(genMap(setting), setting); applyWeather('day'); }
  $('start').style.display = 'flex';
}
$('againBtn').onclick = () => {
  const I = CAMP.isle, rematch = online() && NET.host && NET.on;
  backToMenu(!I && !rematch);
  if (I) playIsland(I); else if (rematch) hostStartOnline(); else syncStart();
};
$('nextBtn').onclick = () => { const I = CAMP.isle; backToMenu(false); playIsland(ISLANDS[I.id]); };
$('mapBtn').onclick = () => { CAMP.isle = null; backToMenu(); openCampaign(); };
$('campBtn').onclick = openCampaign;
$('hostBtn').onclick = hostRoom;
$('netStartBtn').onclick = hostStartOnline;
$('joinBtn').onclick = () => joinRoom($('joinCode').value);
$('joinCode').onkeydown = e => { if (e.key === 'Enter') joinRoom($('joinCode').value); };
$('copyBtn').onclick = copyInvite;
$('leaveBtn').onclick = () => { netReset(); netStatus('You left the room.'); };
$('campBack').onclick = () => $('campaign').classList.remove('show');
$('isleBack').onclick = () => $('isleCard').classList.remove('show');

// ======================================================================
// Main loop
// ======================================================================
const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const rdt = Math.min(0.05, clock.getDelta()), dt = rdt * timeScale;
  const t = clock.elapsedTime;
  wind.value = t;
  water.material.uniforms.time.value += dt * 0.6;
  if (world) {
    world.fires.forEach(f => { const s = 0.8 + Math.random() * 0.4; f.flame.scale.set(s, 0.8 + Math.random() * 0.5, s); f.light.intensity = 2 + Math.random() * 1.2; });
    if (world.xMark.visible) world.xMark.scale.setScalar(1 + Math.sin(t * 5) * 0.06);
    world.shrineObjs.forEach(s => { s.gem.rotation.y += dt * 1.5; s.gem.position.y = s.gy + Math.sin(t * 2 + s.x) * 0.08; });
    water.position.y += (world.tideTarget - water.position.y) * Math.min(1, dt * 0.8);
    updateWildlife(dt);
    updateChest(dt);
    refreshMaps(dt);
  }
  updateRain(dt); updateWorldFx(dt); updateSky(dt); updateFloats(rdt); updateTreeOcclusion(rdt);
  tickers.forEach(f => f(dt));
  if (MG.active) MG.active.update(dt);
  if (game) game.groups.forEach(g => updateGroup(g, dt));
  updateCamera(dt);
  renderer.render(scene, camera);
}

// ======================================================================
// Boot: load the rigged human + animal models, then show the start screen
// ======================================================================
buildWorld(genMap(setting), setting);
frame();
{
  const loader = new GLTFLoader();
  const load = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));
  const files = [['soldier', 'assets/Soldier.gltf.json'], ...Object.entries(ANIMALS).map(([k, d]) => [k, `assets/animals/${d.file}.gltf.json`])];
  let done = 0;
  Promise.all(files.map(([k, url]) => load(url).then(g => {
    $('startBtn').textContent = `Loading explorers and animals… ${++done}/${files.length}`;
    if (k === 'soldier') soldier = g; else prepAnimal(k, g);
  }))).then(() => {
    tintAnimals(); if (!game) spawnAnimals();
    modelsReady = true; $('campBtn').disabled = false; $('joinBtn').disabled = false; $('hostBtn').disabled = false; syncStart();
    const room = new URLSearchParams(location.search).get('room');
    if (room && !game) { document.querySelector('#modeRow .choice[data-v="online"]').click(); $('joinCode').value = room.toUpperCase(); joinRoom(room); }
  }).catch(err => {
    console.error(err);
    $('loadErr').textContent = 'Could not load the 3D models in assets/. Open the game through a local web server, not as a file.';
  });
}
window.__TR = { get game() { return game; }, get world() { return world; }, camera, controls, startGame, humanRoll, setView, fpv, drone, performMove, pathTo, reachable, ambush, MG, tickers, animalsAct, animalAttack, useItem, newRound, applyWeather, setTide, ANIMALS, cam, cinematic, endCinematic, V3, startTurn, SFX, floatAt, sparkles, slowmo, skyWeather, TUT, LEVELS, get difficulty() { return difficulty; }, NET, snapshot, applySnap, hostRoom, joinRoom, CAMP, ISLANDS, playIsland, openCampaign, endGame, bestTile, goalText };
