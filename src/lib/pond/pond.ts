// The lily pond, drawn to <canvas> as characters on a square grid.
// Sequence: loader drop → pond reveal → tiger wades left → right leaving ripples →
// ripples fly into the bold ASCII name → rest (glitch bursts, cursor ripples).
// Function ids (F1…F12) refer to "LP 00" in the Figma file.
//
// Two kinds of glyphs:
//  - grid glyphs snap to cells (water, name, subtitle): crisp, and the name glitches by whole cells
//  - free glyphs sit at fractional positions (ripples, lilies, tiger, flying letters): smooth motion

import { TIGER, HIP_ROW, WATER_ROW, LEGS } from './tiger';
import { makeLily, RAMP, type Glyph } from './lily';
import { PALETTES, type Layer, type Palette, type PaletteName } from './palettes';

// Draw order. Front lilies get their own layers so they sit in front of the tiger.
type DrawLayer = Layer | 'fpad' | 'fflower';
const LAYERS: DrawLayer[] = ['water', 'ripple', 'pad', 'flower', 'under', 'tiger', 'fpad', 'fflower', 'ghostB', 'ghostA', 'name', 'sub'];
const L = Object.fromEntries(LAYERS.map((l, i) => [l, i + 1])) as Record<DrawLayer, number>;
// font weight + size (× cell) per layer; heavier glyphs keep the ink readable on saturated fields
const FONT: Record<DrawLayer, [number, number]> = {
  water: [500, 0.9], ripple: [600, 0.95], pad: [600, 0.95], flower: [700, 1], under: [600, 1],
  tiger: [700, 1.05], fpad: [600, 0.95], fflower: [700, 1], ghostB: [800, 1.1], ghostA: [800, 1.1],
  name: [800, 1.1], sub: [700, 1],
};
const OPAQUE = new Set([L.pad, L.flower, L.tiger, L.fpad, L.fflower]);

type State = 'loading' | 'reveal' | 'walk' | 'form' | 'rest';

export interface PondOptions {
  palette?: PaletteName;
  name?: string[]; // lines of the big ASCII name
  subtitle?: string;
  intro?: boolean; // false → start at rest (return visits, reduced motion)
  animate?: boolean; // false → draw one static frame (prefers-reduced-motion)
  onState?: (s: State) => void;
}

interface Ring { x: number; y: number; born: number; life: number; speed: number; strength: number }
interface Lily { x: number; y: number; front: boolean; phase: number; glyphs: Glyph[] }
interface Target { c: number; r: number; ch: string }
interface Particle { sx: number; sy: number; t: Target; delay: number; dur: number; arc: number }
interface Band { r0: number; r1: number; shift: number }
interface Art { rows: string[]; w: number; h: number; hip: number; water: number; legs: { from: number; to: number; phase: number }[]; stride: number }

function hash(a: number, b: number, c = 0): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

// Resample the tiger drawing to a new size, keeping its tones (average density of the covered
// source cells) and its silhouette (coverage threshold).
function scaleTiger(s: number): Art {
  const W = Math.max(...TIGER.map((r) => r.length)), H = TIGER.length;
  if (s >= 0.999) return { rows: TIGER, w: W, h: H, hip: HIP_ROW, water: WATER_ROW, legs: LEGS, stride: 26 };
  const w = Math.round(W * s), h = Math.round(H * s);
  const rows: string[] = [];
  for (let y = 0; y < h; y++) {
    let line = '';
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x / s), x1 = Math.max(x0 + 1, Math.floor((x + 1) / s));
      const y0 = Math.floor(y / s), y1 = Math.max(y0 + 1, Math.floor((y + 1) / s));
      let n = 0, on = 0, d = 0;
      for (let yy = y0; yy < y1 && yy < H; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          n++;
          const ch = TIGER[yy][xx];
          if (ch && ch !== ' ') {
            on++;
            d += RAMP.indexOf(ch);
          }
        }
      }
      if (!n || on / n < 0.4) line += ' ';
      else line += RAMP[Math.max(1, Math.min(RAMP.length - 1, Math.round((d / on) * (0.75 + 0.25 * (on / n)) + 0.4)))];
    }
    rows.push(line.replace(/\s+$/, ''));
  }
  return {
    rows, w, h,
    hip: Math.round(HIP_ROW * s),
    water: Math.round(WATER_ROW * s),
    legs: LEGS.map((l) => ({ from: Math.floor(l.from * s), to: Math.ceil(l.to * s), phase: l.phase })),
    stride: 26 * s,
  };
}

// Pond layout: x, y (0–1 of the grid), pad radius (fraction of cols), bloom, in front of the tiger.
const LILY_LAYOUT: [number, number, number, boolean, boolean][] = [
  [0.1, 0.24, 0.075, true, false],
  [0.32, 0.17, 0.05, false, false],
  [0.55, 0.2, 0.07, true, false],
  [0.8, 0.22, 0.08, true, false],
  [0.97, 0.13, 0.045, false, false],
  [0.035, 0.56, 0.06, false, false],
  [0.97, 0.55, 0.065, true, false],
  [0.13, 0.95, 0.13, true, true],
  [0.42, 1.0, 0.08, false, true],
  [0.64, 0.96, 0.11, true, true],
  [0.9, 0.95, 0.13, true, true],
];

export class Pond {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private opts: Required<Omit<PondOptions, 'onState'>> & Pick<PondOptions, 'onState'>;
  private pal: Palette;
  private styles: Record<number, [string, number]> = {};

  private cell = 10;
  private cols = 0;
  private rows = 0;
  private grid: string[] = [];
  private lays = new Uint8Array(0);
  private free: { x: number[]; y: number[]; ch: string[] }[] = LAYERS.map(() => ({ x: [], y: [], ch: [] }));

  private state: State = 'loading';
  private t = 0;
  private stateAt = 0;
  private last = 0;
  private raf = 0;
  private running = false;
  private visible = true;
  private fontsReady = false;

  private art: Art = scaleTiger(1);
  private lilies: Lily[] = [];
  private rings: Ring[] = [];
  private waterRow = 0;
  private tigerTop = 0;
  private tx = 0;
  private legSin = LEGS.map(() => 0);
  private revealR = 1e9;

  private targets: Target[] = [];
  private nameBox = { r0: 0, r1: 0, c0: 0, c1: 0 };
  private subRow = 0;
  private subCol = 0;
  private particles: Particle[] = [];
  private formStart = 0;
  private formEnd = 0;
  private subStart = Infinity;
  private bands: Band[] = [];
  private burstUntil = 0;
  private nextBurst = 0;
  private lastCursor = 0;

  private ro: ResizeObserver;
  private io: IntersectionObserver;

  constructor(canvas: HTMLCanvasElement, options: PondOptions = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.opts = {
      palette: options.palette ?? 'red',
      name: options.name ?? ['MANASVI', 'NORONHA'],
      subtitle: options.subtitle ?? 'INTERACTION DESIGN PORTFOLIO',
      intro: options.intro ?? true,
      animate: options.animate ?? true,
      onState: options.onState,
    };
    this.pal = PALETTES[this.opts.palette];
    for (const l of LAYERS) {
      const base: Layer = l === 'fpad' ? 'pad' : l === 'fflower' ? 'flower' : l;
      this.styles[L[l]] = this.pal.layers[base];
    }

    this.layout();
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(canvas);
    this.io = new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      this.visible ? this.play() : this.pause();
    });
    this.io.observe(canvas);
    document.addEventListener('visibilitychange', this.onVisibility);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('keydown', this.onKey);

    this.loadFonts();
    if (!this.opts.intro || !this.opts.animate) this.toRest(false);
    else this.setState('loading');
    this.play();
  }

  // ---------- public ----------
  skip() {
    if (this.state !== 'rest') this.toRest(true);
  }

  replay() {
    if (!this.opts.animate) return;
    this.rings = [];
    this.particles = [];
    this.subStart = Infinity;
    this.revealR = 1e9;
    this.tx = -this.art.w - 2;
    this.legSin = LEGS.map(() => 0);
    this.setState('walk');
  }

  destroy() {
    this.pause();
    this.ro.disconnect();
    this.io.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('keydown', this.onKey);
  }

  // ---------- setup ----------
  private async loadFonts() {
    try {
      await Promise.all([
        document.fonts.load('500 10px "Geist Mono Variable"'),
        document.fonts.load('800 10px "Geist Mono Variable"'),
        document.fonts.load('900 100px "Inter Variable"'),
      ]);
    } catch {
      /* fall back to system fonts */
    }
    this.fontsReady = true;
    this.layoutName();
    if (!this.running) this.frame(performance.now());
  }

  private layout() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // ~144 columns on desktop; phones get a finer grid so the name keeps enough resolution
    this.cell = rect.width < 700 ? 6 : Math.max(8, Math.min(13, Math.round(rect.width / 140)));
    this.cols = Math.ceil(rect.width / this.cell);
    this.rows = Math.ceil(rect.height / this.cell);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.grid = new Array(this.cols * this.rows).fill(' ');
    this.lays = new Uint8Array(this.cols * this.rows);

    // tiger ≈ 40% of the pond width (phones: 75%)
    const W = Math.max(...TIGER.map((r) => r.length));
    this.art = scaleTiger(Math.min(1, (this.cols * (this.cols < 100 ? 0.75 : 0.4)) / W));
    this.waterRow = Math.round(this.rows * 0.62);
    this.tigerTop = this.waterRow - this.art.water;
    this.legSin = LEGS.map(() => 0);

    this.lilies = LILY_LAYOUT.map(([fx, fy, fr, bloom, front], i) => ({
      x: fx * this.cols,
      y: fy * this.rows,
      front,
      phase: hash(i, 7) * Math.PI * 2,
      glyphs: makeLily(Math.max(7, fr * Math.max(this.cols, 110)), bloom, i * 13 + 5),
    }));
    this.rings = this.rings.filter((r) => r.strength < 1);
    this.layoutName();
    if (!this.running) this.frame(performance.now());
  }

  // Render the name with a heavy face offscreen and sample coverage per cell → bold ASCII letters.
  private layoutName() {
    if (!this.fontsReady || !this.cols) return;
    const S = 6;
    const W = this.cols * S, H = this.rows * S;
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const o = off.getContext('2d', { willReadFrequently: true })!;
    const lines = this.opts.name;
    o.textAlign = 'center';
    o.textBaseline = 'alphabetic';
    let fs = H;
    o.font = `900 ${fs}px "Inter Variable", sans-serif`;
    const widest = Math.max(...lines.map((l) => o.measureText(l).width));
    fs = Math.min((fs * W * (this.cols < 100 ? 0.92 : 0.78)) / widest, (H * 0.36) / lines.length / 0.78);
    o.font = `900 ${fs}px "Inter Variable", sans-serif`;
    const lh = fs * 0.86;
    const cy = H * 0.45;
    const top = cy - (lh * lines.length) / 2;
    o.fillStyle = '#000';
    lines.forEach((l, i) => o.fillText(l, W / 2, top + lh * (i + 1) - fs * 0.08));

    const img = o.getImageData(0, 0, W, H).data;
    const targets: Target[] = [];
    let r0 = Infinity, r1 = -1, c0 = Infinity, c1 = -1;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        let sum = 0;
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) sum += img[((r * S + y) * W + c * S + x) * 4 + 3];
        const cov = sum / (S * S * 255);
        if (cov < 0.25) continue;
        const h = hash(c, r, 99);
        // solid strokes are mostly the heaviest glyphs, so the letters read as thick type
        const ch = cov > 0.7 ? '#@#@S#%'[Math.floor(h * 7)] : cov > 0.45 ? '%S#?'[Math.floor(h * 4)] : '+*?'[Math.floor(h * 3)];
        targets.push({ c, r, ch });
        r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c);
      }
    }
    this.targets = targets;
    this.nameBox = { r0, r1, c0, c1 };
    this.subRow = r1 + 3;
    this.subCol = Math.round((this.cols - this.opts.subtitle.length * 2) / 2);
  }

  // ---------- state ----------
  private setState(s: State) {
    this.state = s;
    this.stateAt = this.t;
    this.opts.onState?.(s);
  }

  private toRest(burst: boolean) {
    this.particles = [];
    this.rings = [];
    this.revealR = 1e9;
    this.tx = this.cols + 10;
    this.subStart = burst ? this.t : -10;
    this.formEnd = this.t;
    this.setState('rest');
    if (burst) this.burst(0.45, 4);
    this.nextBurst = this.t + 2.5;
    if (!this.running) this.frame(performance.now());
  }

  private startForm() {
    // sources: points on the live ripples (the trail), sorted left → right
    const src: [number, number][] = [];
    for (const g of this.rings) {
      const R = g.speed * (this.t - g.born);
      const n = Math.max(6, Math.ceil(R * 3));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        src.push([g.x + Math.cos(a) * R, g.y + Math.sin(a) * R * 0.36]);
      }
    }
    if (!src.length) for (let i = 0; i < 200; i++) src.push([hash(i, 3) * this.cols, this.waterRow + (hash(i, 4) - 0.5) * 8]);
    src.sort((a, b) => a[0] - b[0]);
    const tg = [...this.targets].sort((a, b) => a.c - b.c);
    const span = this.nameBox.c1 - this.nameBox.c0 || 1;
    this.particles = tg.map((t, i) => {
      const j = Math.min(src.length - 1, Math.max(0, Math.floor((i / tg.length) * src.length + (hash(i, 5) - 0.5) * src.length * 0.15)));
      const [sx, sy] = src[j];
      return { sx, sy, t, delay: ((t.c - this.nameBox.c0) / span) * 0.6 + hash(i, 6) * 0.4, dur: 0.9 + hash(i, 8) * 0.6, arc: 2 + hash(i, 9) * 8 };
    });
    this.formStart = this.t;
    this.formEnd = this.t + this.particles.reduce((m, p) => Math.max(m, p.delay + p.dur), 0);
    this.subStart = this.formEnd - 0.2;
    this.setState('form');
  }

  private burst(dur: number, nBands: number) {
    this.burstUntil = this.t + dur;
    const { r0, r1 } = this.nameBox;
    this.bands = Array.from({ length: nBands }, () => {
      const a = r0 + Math.floor(Math.random() * (r1 - r0 + 1));
      const h = 1 + Math.floor(Math.random() * 4);
      const s = (1 + Math.floor(Math.random() * 5)) * (Math.random() < 0.5 ? -1 : 1);
      return { r0: a, r1: a + h, shift: s };
    });
  }

  // ---------- loop ----------
  private play() {
    if (this.running || !this.visible || document.hidden || !this.opts.animate) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private pause() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private onVisibility = () => (document.hidden ? this.pause() : this.play());

  private frame = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.opts.animate) this.t += dt;
    this.update(dt);
    this.compose();
    this.draw();
    if (this.running) this.raf = requestAnimationFrame(this.frame);
  };

  private update(dt: number) {
    const st = this.t - this.stateAt;
    const maxR = Math.hypot(this.cols, this.rows / 0.55);
    if (this.state === 'loading') {
      if (this.fontsReady && st > 1.0) {
        this.revealR = 0;
        this.tx = -this.art.w - 2;
        this.legSin = LEGS.map(() => 0);
        this.setState('reveal');
      }
    } else if (this.state === 'reveal') {
      this.revealR = ease(clamp01(st / 1.3)) * maxR;
      if (st > 1.3) {
        this.revealR = 1e9;
        this.setState('walk');
      }
    }
    if ((this.state === 'reveal' && this.t - this.stateAt > 0.9) || this.state === 'walk' || this.state === 'form') {
      const speed = (this.cols + this.art.w) / 8; // cross the screen in ~8 s
      this.tx += speed * dt;
      const phase = (this.tx / this.art.stride) * Math.PI * 2;
      this.art.legs.forEach((leg, i) => {
        const s = Math.sin(phase + leg.phase);
        // footfalls of the near-side legs drop rings (all four is too busy)
        if (i % 2 === 1 && this.legSin[i] < 0 && s >= 0 && this.tx + leg.to > 0 && this.tx + leg.from < this.cols) {
          const lx = this.tx + (leg.from + leg.to) / 2 + 1;
          this.rings.push({ x: lx, y: this.waterRow + 0.5, born: this.t, life: 3.8, speed: 6 + hash(i, this.t * 10) * 3, strength: 0.95 });
        }
        this.legSin[i] = s;
      });
      if (this.state === 'walk' && this.tx + this.art.w * 0.4 > this.cols) this.startForm();
      if (this.state === 'form' && this.t > this.formEnd && this.tx > this.cols) {
        this.particles = [];
        this.setState('rest');
        this.burst(0.45, 4);
        this.nextBurst = this.t + 2.5;
      }
    } else if (this.state === 'rest') {
      if (this.t > this.nextBurst) {
        const big = Math.random() < 0.35;
        this.burst(big ? 0.3 : 0.12, big ? 3 : 1);
        this.nextBurst = this.t + 2.2 + Math.random() * 2.8;
      }
    }
    this.rings = this.rings.filter((g) => this.t - g.born < g.life * (this.state === 'form' ? 0.85 : 1));
  }

  // ---------- compose ----------
  private revealed(x: number, y: number) {
    if (this.revealR >= 1e8) return true;
    const dx = x - this.cols / 2, dy = (y - this.rows / 2) / 0.55;
    return dx * dx + dy * dy <= this.revealR * this.revealR;
  }

  private set(c: number, r: number, ch: string, layer: number) {
    c = Math.round(c);
    r = Math.round(r);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows || ch === ' ' || !this.revealed(c, r)) return;
    const i = r * this.cols + c;
    this.grid[i] = ch;
    this.lays[i] = layer;
  }

  // free glyph at a fractional cell position; opaque layers knock out the water underneath
  private put(x: number, y: number, ch: string, layer: number) {
    if (ch === ' ' || x < -1 || y < -1 || x > this.cols || y > this.rows || !this.revealed(x, y)) return;
    const f = this.free[layer - 1];
    f.x.push(x);
    f.y.push(y);
    f.ch.push(ch);
    if (OPAQUE.has(layer)) {
      const c = Math.round(x), r = Math.round(y);
      if (c >= 0 && r >= 0 && c < this.cols && r < this.rows) {
        const i = r * this.cols + c;
        if (this.lays[i] === L.water) this.lays[i] = 0;
      }
    }
  }

  private compose() {
    this.lays.fill(0);
    for (const f of this.free) f.x.length = f.y.length = f.ch.length = 0;
    const t = this.t;
    if (this.state === 'loading') return this.composeLoader();

    // water: sparse drifting strokes, denser toward the viewer
    for (let r = 0; r < this.rows; r++) {
      const depth = r / this.rows;
      const drift = Math.floor(t * (0.3 + hash(r, 1) * 0.5) * (r % 2 ? 1 : -1));
      const dens = 0.02 + depth * 0.045;
      for (let c = 0; c < this.cols; c++) {
        const h = hash(Math.floor((c + drift) / 3), r, 3);
        if (h < dens) this.set(c, r, h < dens * 0.35 ? '~' : h < dens * 0.7 ? '-' : '.', L.water);
      }
    }

    for (const g of this.rings) {
      const age = t - g.born;
      const k = 1 - age / g.life;
      const R = g.speed * age;
      this.ring(g.x, g.y, R, k * g.strength, g.born);
      if (age > 0.35 && g.strength < 1) this.ring(g.x, g.y, R * 0.6, k * g.strength * 0.7, g.born + 1);
    }
    if (this.state === 'reveal') this.ring(this.cols / 2, this.rows / 2, this.revealR, 1, 0, 0.55);

    for (const ly of this.lilies) if (!ly.front) this.stampLily(ly);
    if (this.state === 'reveal' || this.state === 'walk' || this.state === 'form') this.stampTiger();
    for (const ly of this.lilies) if (ly.front) this.stampLily(ly);

    if (this.state === 'form') this.composeParticles();
    if (this.state === 'rest' || (this.state === 'form' && t > this.formEnd)) this.composeName();
    this.composeSubtitle();
  }

  private composeLoader() {
    const st = this.t - this.stateAt;
    const cx = this.cols / 2, cy = this.rows / 2;
    const fall = clamp01(st / 0.4);
    if (fall < 1) {
      this.put(cx, cy - (1 - ease(fall)) * 12, '.', L.ripple);
      return;
    }
    const a = st - 0.4;
    this.ring(cx, cy, 2 + a * 6, Math.max(0.25, 1 - a * 0.8), 0, 0.55);
    this.put(cx, cy, 'o', L.ripple);
    const p = this.fontsReady ? Math.min(1, a / 0.6) : Math.min(0.9, a / 2);
    const bar = '[' + '|'.repeat(Math.round(p * 10)).padEnd(10, ' ') + '] ' + String(Math.round(p * 100)).padStart(3, ' ');
    for (let i = 0; i < bar.length; i++) this.set(Math.round(cx) - 8 + i, Math.round(cy) + 7, bar[i], L.sub);
  }

  private ring(x: number, y: number, R: number, k: number, seed: number, ratio = 0.36) {
    if (R < 0.5 || k <= 0) return;
    const n = Math.ceil(Math.PI * 2 * R * 1.05) + 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (hash(i, seed * 977) < (1 - k) * 0.55) continue; // older rings break up
      const s = Math.sin(a);
      const ch = k > 0.35 && Math.abs(s) > 0.75 ? (s > 0 ? '~' : '-') : RAMP[1 + Math.round(k * 5)];
      this.put(x + Math.cos(a) * R, y + s * R * ratio, ch, L.ripple);
    }
  }

  private stampLily(ly: Lily) {
    // gentle float: drift + bob, pads lag behind the bloom
    const t = this.t;
    const bx = Math.sin(t * 0.35 + ly.phase) * 0.45;
    const by = Math.sin(t * 0.8 + ly.phase) * 0.22;
    const pad = ly.front ? L.fpad : L.pad, flower = ly.front ? L.fflower : L.flower;
    for (const g of ly.glyphs) {
      const lift = g.flower ? by * 1.6 : by;
      this.put(ly.x + g.dx + bx, ly.y + g.dy + lift, g.ch, g.flower ? flower : pad);
    }
  }

  private stampTiger() {
    const { rows, h, hip, water, legs } = this.art;
    const t = this.t;
    const phase = (this.tx / this.art.stride) * Math.PI * 2;
    const bob = Math.sin(phase * 2) * 0.18;
    const top = this.tigerTop + bob;
    const swing = Math.max(1.2, this.art.w * 0.035);
    const legAt = (c: number) => legs.find((l) => c >= l.from && c <= l.to);
    for (let r = 0; r < h; r++) {
      const row = rows[r];
      const under = r >= water;
      const wob = under ? Math.sin(t * 3 + r * 0.9) * 0.7 : 0;
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === ' ') continue;
        let shift = 0;
        if (r > hip) {
          const leg = legAt(c);
          if (leg) shift = swing * Math.sin(phase + leg.phase) * ((r - hip) / (h - hip));
        }
        if (under) {
          if (hash(c, r, 17) < 0.3) continue;
          this.put(this.tx + c + shift + wob, top + r, RAMP[Math.max(1, RAMP.indexOf(ch) - 3)], L.under);
        } else {
          this.put(this.tx + c + shift, top + r, ch, L.tiger);
        }
      }
    }
    // wake where the legs meet the water + a bow wave at the chest
    for (const leg of legs) {
      const cx = this.tx + (leg.from + leg.to) / 2 + swing * Math.sin(phase + leg.phase) * ((water - hip) / (h - hip));
      for (let k = -4; k <= 4; k++) if (hash(k, leg.from, 5) > 0.25) this.put(cx + k, this.waterRow + Math.sin(t * 6 + k) * 0.2, Math.abs(k) > 2 ? '-' : '~', L.ripple);
    }
    const bow = this.tx + legs[3].to + 1.5;
    ['~', ')', '~', '-', '-'].forEach((ch, k) => this.put(bow + k, this.waterRow - (k === 1 ? 0.6 : 0), ch, L.ripple));
  }

  private composeParticles() {
    const t = this.t;
    for (const p of this.particles) {
      const local = clamp01((t - this.formStart - p.delay) / p.dur);
      if (local <= 0) continue;
      const e = ease(local);
      const x = p.sx + (p.t.c - p.sx) * e;
      const y = p.sy + (p.t.r - p.sy) * e - Math.sin(Math.PI * e) * p.arc;
      if (local >= 1) this.set(p.t.c, p.t.r, p.t.ch, L.name);
      else if (local < 0.2) this.put(x, y, local < 0.1 ? '~' : '.', L.ripple);
      else this.put(x, y, local > 0.85 ? p.t.ch : RAMP[4 + Math.floor(hash(p.t.c, p.t.r, Math.floor(t * 20)) * 8)], L.name);
    }
  }

  private composeName() {
    const glitching = this.t < this.burstUntil;
    const tick = Math.floor(this.t * 24);
    const bandOf = (r: number) => (glitching ? this.bands.find((b) => r >= b.r0 && r <= b.r1) : undefined);
    if (glitching) {
      for (const tg of this.targets) {
        const b = bandOf(tg.r);
        if (!b) continue;
        this.set(tg.c + b.shift + 1, tg.r, tg.ch, L.ghostA);
        this.set(tg.c + b.shift - 1, tg.r, tg.ch, L.ghostB);
      }
    }
    for (const tg of this.targets) {
      const b = bandOf(tg.r);
      let ch = tg.ch;
      const h = hash(tg.c, tg.r, tick);
      if (b && h < 0.25) ch = '=/_|'[Math.floor(h * 16)];
      else if (h < 0.008) ch = RAMP[6 + (Math.floor(h * 1000) % 6)];
      this.set(tg.c + (b ? b.shift : 0), tg.r, ch, L.name);
    }
  }

  private composeSubtitle() {
    if (this.t < this.subStart) return;
    const txt = this.opts.subtitle;
    const tick = Math.floor(this.t * 20);
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (ch === ' ') continue;
      const lock = this.subStart + i * 0.025 + hash(i, 11) * 0.35;
      if (this.t < this.subStart + i * 0.012) continue;
      this.set(this.subCol + i * 2, this.subRow, this.t >= lock ? ch : RAMP[3 + Math.floor(hash(i, tick) * 9)], L.sub);
    }
  }

  // ---------- draw ----------
  private draw() {
    const { ctx, cell } = this;
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.pal.bg;
    ctx.fillRect(0, 0, this.cols * cell, this.rows * cell);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const half = cell / 2;
    for (let layer = 1; layer <= LAYERS.length; layer++) {
      const [color, alpha] = this.styles[layer];
      const [weight, size] = FONT[LAYERS[layer - 1]];
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.font = `${weight} ${Math.round(cell * size)}px "Geist Mono Variable", ui-monospace, monospace`;
      for (let i = 0; i < this.lays.length; i++) {
        if (this.lays[i] !== layer) continue;
        ctx.fillText(this.grid[i], (i % this.cols) * cell + half, ((i / this.cols) | 0) * cell + half + 0.5);
      }
      const f = this.free[layer - 1];
      for (let i = 0; i < f.ch.length; i++) ctx.fillText(f.ch[i], f.x[i] * cell + half, f.y[i] * cell + half + 0.5);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- input ----------
  private cellAt(e: PointerEvent): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    return [(e.clientX - rect.left) / this.cell - 0.5, (e.clientY - rect.top) / this.cell - 0.5];
  }

  private onPointerMove = (e: PointerEvent) => {
    if (!this.opts.animate || this.state === 'loading' || this.state === 'reveal') return;
    const [c, r] = this.cellAt(e);
    if (this.t - this.lastCursor > 0.09) {
      this.lastCursor = this.t;
      this.rings.push({ x: c, y: r, born: this.t, life: 1.6, speed: 5, strength: 0.55 });
    }
    const nb = this.nameBox;
    if (this.state === 'rest' && r >= nb.r0 && r <= nb.r1 && c >= nb.c0 && c <= nb.c1 && this.t > this.burstUntil + 0.25) this.burst(0.22, 2);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (!this.opts.animate) return;
    if (this.state !== 'rest') return this.skip();
    const [c, r] = this.cellAt(e);
    this.rings.push({ x: c, y: r, born: this.t, life: 2.6, speed: 9, strength: 0.95 });
  };

  private onKey = (e: KeyboardEvent) => {
    if (this.state !== 'rest' && ['Escape', 'Enter', ' '].includes(e.key) && this.visible) this.skip();
  };
}
