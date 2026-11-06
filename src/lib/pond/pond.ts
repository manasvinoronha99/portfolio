// The lily pond, drawn to <canvas> as characters on a square grid.
// Sequence: plain field → lilies bloom in → tiger wades left → right leaving a wake →
// the wake rises into the bold ASCII name → rest (glitch bursts, cursor ripples).
// Function ids (F1…F12) refer to "LP 00" in the Figma file.
//
// Two kinds of glyphs:
//  - grid glyphs snap to cells (water, name, subtitle): crisp, and the name glitches by whole cells
//  - free glyphs sit at fractional positions (ripples, lilies, tiger, rising letters): smooth motion

import { TIGER, HIP_ROW, WATER_ROW, LEGS } from './tiger';
import { makeLily, RAMP, type Glyph, type LilySpec } from './lily';
import { PALETTES, type Layer, type Palette, type PaletteName } from './palettes';

// Draw order. Front lilies get their own layers so they sit in front of the tiger.
type DrawLayer = Layer | 'fpad' | 'fflower';
const LAYERS: DrawLayer[] = ['water', 'ripple', 'pad', 'flower', 'under', 'tiger', 'fpad', 'fflower', 'ghostB', 'ghostA', 'name', 'sub'];
const L = Object.fromEntries(LAYERS.map((l, i) => [l, i + 1])) as Record<DrawLayer, number>;
// font weight + size (× cell) per layer
const FONT: Record<DrawLayer, [number, number]> = {
  water: [500, 0.9], ripple: [600, 0.95], pad: [600, 0.95], flower: [700, 1], under: [600, 1],
  tiger: [700, 1.05], fpad: [600, 0.95], fflower: [700, 1], ghostB: [800, 1.1], ghostA: [800, 1.1],
  name: [800, 1.1], sub: [700, 1],
};
const OPAQUE = new Set([L.pad, L.flower, L.tiger, L.fpad, L.fflower]);

type State = 'waiting' | 'bloom' | 'walk' | 'form' | 'rest';

export interface PondOptions {
  palette?: PaletteName;
  name?: string[]; // lines of the big ASCII name
  subtitle?: string;
  intro?: boolean; // false → start at rest (return visits, reduced motion)
  animate?: boolean; // false → draw one static frame (prefers-reduced-motion)
  onState?: (s: State) => void;
}

interface Ring { x: number; y: number; born: number; life: number; speed: number; strength: number }
interface Lily { x: number; y: number; front: boolean; phase: number; delay: number; glyphs: (Glyph & { at: number })[] }
type PlacedSpec = LilySpec & { x: number; y: number };
interface Target { c: number; r: number; ch: string }
interface Particle { sx: number; sy: number; t: Target; delay: number; dur: number; arc: number }
interface Band { r0: number; r1: number; shift: number }
interface Art { rows: string[]; w: number; h: number; hip: number; water: number; legs: typeof LEGS }

const BLOOM_TIME = 3.2; // lilies emerge over this long, then the tiger walks in
const WALK_TIME = 9; // seconds to cross the pond

function hash(a: number, b: number, c = 0): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const frac = (x: number) => x - Math.floor(x);

// Resample the tiger drawing, keeping its tones (average density of the covered source cells)
// and its silhouette (coverage threshold).
function scaleTiger(s: number): Art {
  const W = Math.max(...TIGER.map((r) => r.length)), H = TIGER.length;
  if (s >= 0.999) return { rows: TIGER, w: W, h: H, hip: HIP_ROW, water: WATER_ROW, legs: LEGS };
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
    legs: LEGS.map((l) => ({ ...l, from: Math.floor(l.from * s), to: Math.ceil(l.to * s) })),
  };
}

// Walk cycle for one foot, p in [0,1): stance (planted, slides back relative to the body) for
// 60% of the cycle, then a quick eased swing forward with a lift.
// Returns [foot offset (-1…1), lift (0…1), knee fold (0…1)].
const STANCE = 0.6;
function foot(p: number): [number, number, number] {
  if (p < STANCE) return [1 - (2 * p) / STANCE, 0, 0];
  const q = (p - STANCE) / (1 - STANCE);
  return [-1 + 2 * ease(q), Math.sin(Math.PI * q), Math.sin(Math.PI * Math.min(1, q * 1.25))];
}

function rng(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

  private state: State = 'waiting';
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
  private bloomAt = -100; // when the lilies started emerging
  private waterRow = 0;
  private tigerTop = 0;
  private tx = -1e4;
  private half = 2; // half stride, in tiger cells
  private ts = 0.62; // tiger glyph spacing (fraction of a cell): a finer grid for more detail
  private footPrev = LEGS.map(() => 0);
  private wakeFrom = Infinity; // left-most x the wake reached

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
    else this.setState('waiting');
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
    this.startWalk();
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
    // ~140 columns on desktop; phones get a finer grid so the name keeps enough resolution
    this.cell = rect.width < 700 ? 6 : Math.max(8, Math.min(13, Math.round(rect.width / 140)));
    this.cols = Math.ceil(rect.width / this.cell);
    this.rows = Math.ceil(rect.height / this.cell);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.grid = new Array(this.cols * this.rows).fill(' ');
    this.lays = new Uint8Array(this.cols * this.rows);

    // tiger ≈ a third of the pond width (phones: 70%), drawn on its own finer grid
    const W = Math.max(...TIGER.map((r) => r.length));
    this.ts = this.cols < 100 ? 0.75 : 0.62;
    this.art = scaleTiger(Math.min(1, (this.cols * (this.cols < 100 ? 0.7 : 0.33)) / this.ts / W));
    this.half = this.art.w * 0.15;
    this.waterRow = Math.round(this.rows * 0.64);
    this.tigerTop = this.waterRow - this.art.water * this.ts;
    this.layoutLilies();
    this.rings = this.rings.filter((r) => r.strength < 1);
    this.layoutName();
    if (!this.running) this.frame(performance.now());
  }

  // Scatter pads, blooms and buds around the edges, keeping the centre clear for the name and
  // the tiger's path. Bigger toward the bottom (closer to the viewer). Lilies lower on screen
  // cover the ones behind them.
  private layoutLilies() {
    const r = rng(7);
    const { cols, rows } = this;
    const phone = cols < 100;
    const unit = Math.max(cols, 110) / 140;
    const clear = { x0: cols * 0.1, x1: cols * 0.9, y0: rows * 0.22, y1: rows * 0.74 };
    const want = phone ? 12 : 24;
    const specs: PlacedSpec[] = [];
    for (let tries = 0; tries < 2000 && specs.length < want; tries++) {
      const x = (r() * 1.1 - 0.05) * cols, y = (r() * 1.1 - 0.04) * rows;
      const depth = clamp01(y / rows);
      const rx = (6 + depth * 12) * unit * (0.7 + r() * 0.6) * (phone ? 0.8 : 1);
      const aspect = 0.3 + r() * 0.14;
      const ry = rx * aspect;
      const roll = r();
      const bloomOdds = rx > 11 ? 0.6 : 0.35; // big foreground lilies are mostly in flower
      const kind: LilySpec['kind'] = roll < bloomOdds ? 'bloom' : roll < bloomOdds + 0.14 ? 'bud' : 'pad';
      const top = y - ry - (kind === 'pad' ? 0 : rx * 0.75);
      if (x + rx > clear.x0 && x - rx < clear.x1 && y + ry > clear.y0 && top < clear.y1) continue;
      // neighbours may overlap a little (clusters), but not stack
      if (specs.some((s) => ((s.x - x) / (s.rx + rx)) ** 2 + ((s.y - y) / (s.rx * s.aspect + ry)) ** 2 < 0.62)) continue;
      specs.push({ x, y, rx, aspect, kind, seed: tries + 11 });
    }
    specs.sort((a, b) => a.y - b.y);

    const built = specs.map((sp) => makeLily(sp));
    const owner = new Map<number, number>();
    built.forEach((gl, i) => {
      for (const g of gl) owner.set(Math.round(specs[i].x + g.dx) * 4096 + Math.round(specs[i].y + g.dy), i);
    });
    const order = specs.map((_, i) => i).sort(() => r() - 0.5);
    this.lilies = specs.map((sp, i) => {
      const glyphs = built[i]
        .filter((g) => owner.get(Math.round(sp.x + g.dx) * 4096 + Math.round(sp.y + g.dy)) === i)
        .map((g) => {
          // pads spread outward from the centre, then the bloom grows upward
          const radial = Math.hypot(g.dx / sp.rx, g.dy / (sp.rx * sp.aspect));
          const at = g.flower ? 0.45 + clamp01(-g.dy / (sp.rx * 0.8)) * 0.6 : radial * 0.5;
          return { ...g, at: at + hash(g.dx, g.dy, i) * 0.12 };
        });
      return { x: sp.x, y: sp.y, front: sp.y > this.waterRow + 2, phase: r() * Math.PI * 2, delay: (order.indexOf(i) / specs.length) * 2.2, glyphs };
    });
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
    const cy = H * 0.46; // name + subtitle sit in the middle of the pond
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

  private startWalk() {
    this.tx = -this.art.w * this.ts - 3;
    this.footPrev = this.art.legs.map(() => 0);
    this.wakeFrom = Infinity;
    this.setState('walk');
  }

  private toRest(burst: boolean) {
    this.particles = [];
    this.rings = [];
    this.bloomAt = -100;
    this.tx = this.cols + 10;
    this.subStart = burst ? this.t : -10;
    this.formEnd = this.t;
    this.setState('rest');
    if (burst) this.burst(0.45, 4);
    this.nextBurst = this.t + 2.5;
    if (!this.running) this.frame(performance.now());
  }

  // The name rises out of the whole wake: sources spread along the trail from where the
  // tiger entered to where it left, matched left → right to the letters above them.
  private startForm() {
    const x0 = Math.max(0, Math.min(this.wakeFrom, this.cols * 0.05)), x1 = this.cols;
    const tg = [...this.targets].sort((a, b) => a.c - b.c || a.r - b.r);
    const span = this.nameBox.c1 - this.nameBox.c0 || 1;
    this.particles = tg.map((t, i) => {
      const u = (t.c - this.nameBox.c0) / span;
      const sx = x0 + (x1 - x0) * clamp01(u + (hash(i, 5) - 0.5) * 0.08);
      const sy = this.waterRow + 0.5 + (hash(i, 4) - 0.5) * 3;
      return { sx, sy, t, delay: u * 0.5 + hash(i, 6) * 0.45, dur: 1.0 + hash(i, 8) * 0.5, arc: 1 + hash(i, 9) * 3 };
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
    if (this.state === 'waiting') {
      if (this.fontsReady && st > 0.6) {
        this.bloomAt = this.t;
        this.setState('bloom');
      }
    } else if (this.state === 'bloom') {
      if (st > BLOOM_TIME) this.startWalk();
    } else if (this.state === 'walk' || this.state === 'form') {
      const speed = (this.cols + this.art.w * this.ts) / WALK_TIME;
      this.tx += speed * dt;
      const stride = ((2 * this.half) / STANCE) * this.ts; // body travel per cycle, so planted feet don't slide
      this.art.legs.forEach((leg, i) => {
        const p = frac(this.tx / stride + leg.phase);
        // a near-side foot touching down drops a ring
        if (leg.near && p < this.footPrev[i] && this.tx + leg.to * this.ts > 0 && this.tx + leg.from * this.ts < this.cols) {
          const fx = this.tx + ((leg.from + leg.to) / 2 + this.half) * this.ts;
          this.wakeFrom = Math.min(this.wakeFrom, fx);
          this.rings.push({ x: fx, y: this.waterRow + 0.5, born: this.t, life: 5, speed: 5 + hash(i, this.t * 10) * 2.5, strength: 0.95 });
        }
        this.footPrev[i] = p;
      });
      if (this.state === 'walk' && this.tx + this.art.w * this.ts * 0.55 > this.cols) this.startForm();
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
    this.rings = this.rings.filter((g) => this.t - g.born < g.life);
  }

  // ---------- compose ----------
  private set(c: number, r: number, ch: string, layer: number) {
    c = Math.round(c);
    r = Math.round(r);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows || ch === ' ') return;
    const i = r * this.cols + c;
    this.grid[i] = ch;
    this.lays[i] = layer;
  }

  // free glyph at a fractional cell position; opaque layers knock out the water underneath
  private put(x: number, y: number, ch: string, layer: number) {
    if (ch === ' ' || x < -1 || y < -1 || x > this.cols || y > this.rows) return;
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
    if (this.state === 'waiting') return; // plain field
    const t = this.t;
    const grown = clamp01((t - this.bloomAt) / 2.5); // water texture fades in with the lilies

    // water: sparse drifting strokes, denser toward the viewer
    for (let r = 0; r < this.rows; r++) {
      const depth = r / this.rows;
      const drift = Math.floor(t * (0.3 + hash(r, 1) * 0.5) * (r % 2 ? 1 : -1));
      const dens = (0.02 + depth * 0.045) * grown;
      for (let c = 0; c < this.cols; c++) {
        const h = hash(Math.floor((c + drift) / 3), r, 3);
        if (h < dens) this.set(c, r, h < dens * 0.35 ? '~' : h < dens * 0.7 ? '-' : '.', L.water);
      }
    }

    for (const g of this.rings) {
      const age = t - g.born;
      const k = 1 - age / g.life;
      const R = g.speed * Math.pow(age, 0.8);
      this.ring(g.x, g.y, R, k * g.strength, g.born);
      if (age > 0.4 && g.strength < 1) this.ring(g.x, g.y, R * 0.6, k * g.strength * 0.7, g.born + 1);
    }

    for (const ly of this.lilies) if (!ly.front) this.stampLily(ly);
    if (this.state === 'walk' || this.state === 'form') this.stampTiger();
    for (const ly of this.lilies) if (ly.front) this.stampLily(ly);

    if (this.state === 'form') this.composeParticles();
    if (this.state === 'rest' || (this.state === 'form' && t > this.formEnd)) this.composeName();
    this.composeSubtitle();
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
    const t = this.t;
    const age = t - this.bloomAt - ly.delay; // seconds since this lily started to emerge
    if (age <= 0) return;
    const bx = Math.sin(t * 0.35 + ly.phase) * 0.45;
    const by = Math.sin(t * 0.8 + ly.phase) * 0.22;
    const pad = ly.front ? L.fpad : L.pad, flower = ly.front ? L.fflower : L.flower;
    const tick = Math.floor(t * 18);
    for (const g of ly.glyphs) {
      const local = age - g.at * 1.1;
      if (local <= 0) continue;
      // emerging glyphs flicker through the ramp for a moment, then settle; blooms rise into place
      const ch = local < 0.18 ? RAMP[2 + Math.floor(hash(g.dx, g.dy, tick) * 6)] : g.ch;
      const rise = g.flower ? (1 - easeOut(clamp01(local / 0.5))) * 1.2 : 0;
      const lift = g.flower ? by * 1.6 : by;
      this.put(ly.x + g.dx + bx, ly.y + g.dy + lift + rise, ch, g.flower ? flower : pad);
    }
  }

  private stampTiger() {
    const { rows, w, h, hip, water, legs } = this.art;
    const t = this.t, ts = this.ts;
    const stride = (2 * this.half) / STANCE;
    const cyc = this.tx / ts / stride;
    const legAt = (c: number) => legs.find((l) => c >= l.from && c <= l.to);
    // body roll: the hips rise with the rear-near stance, the shoulders with the front-near
    const pr = frac(cyc + legs[1].phase), pf = frac(cyc + legs[3].phase);
    const roll = h * 0.012;
    const hipsY = -roll * Math.cos(4 * Math.PI * pr);
    const shouldersY = -roll * Math.cos(4 * Math.PI * pf);
    const headY = h * 0.015 * Math.sin(2 * Math.PI * pf + 0.8);
    const lift = h * 0.1;
    const legLen = h - hip;
    const at = (x: number, y: number): [number, number] => [this.tx + x * ts, this.tigerTop + y * ts];
    for (let r = 0; r < h; r++) {
      const row = rows[r];
      const under = r >= water;
      const wob = under ? Math.sin(t * 3 + r * 0.9) * 0.8 : 0;
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === ' ') continue;
        const u = c / w;
        let dx = 0;
        let dy = hipsY * (1 - u) + shouldersY * u;
        if (u > 0.8 && r < h * 0.5) dy += headY * ((u - 0.8) / 0.2);
        if (u < 0.14 && r > h * 0.5) {
          const k = 1 - u / 0.14; // tail sways, more at the tip
          dy += Math.sin(t * 2.2 + c * 0.35) * h * 0.02 * k;
          dx += Math.cos(t * 1.6) * h * 0.012 * k;
        }
        if (r > hip) {
          const leg = legAt(c);
          if (leg) {
            // two-segment leg: the whole leg swings from the hip; below the knee it folds back
            // during the swing (paw trails, then reaches forward) and lifts clear of the water
            const [fx, fy, fold] = foot(frac(cyc + leg.phase));
            const k = (r - hip) / legLen; // 0 at the hip, 1 at the paw
            const below = Math.max(0, k - 0.45) / 0.55;
            dx += fx * this.half * k - fold * this.half * 0.9 * below;
            dy -= fy * lift * below * below + fold * lift * 0.35 * below;
          }
        }
        if (under) {
          if (hash(c, r, 17) < 0.3) continue;
          const [x, y] = at(c + dx + wob, r + dy);
          this.put(x, y, RAMP[Math.max(1, RAMP.indexOf(ch) - 3)], L.under);
        } else {
          const [x, y] = at(c + dx, r + dy);
          this.put(x, y, ch, L.tiger);
        }
      }
    }
    // wake where each leg breaks the surface + a bow wave at the chest
    for (const leg of legs) {
      const [fx] = foot(frac(cyc + leg.phase));
      const k = (water - hip) / legLen;
      const cx = this.tx + ((leg.from + leg.to) / 2 + fx * this.half * k) * ts;
      for (let j = -3; j <= 3; j++) if (hash(j, leg.from, 5) > 0.25) this.put(cx + j, this.waterRow + Math.sin(t * 5 + j) * 0.15, Math.abs(j) > 1 ? '-' : '~', L.ripple);
    }
    const front = legs[3];
    const bow = this.tx + ((front.from + front.to) / 2 + this.half) * ts + 2; // just ahead of the front paws
    ['~', ')', '~', '-'].forEach((ch, k) => this.put(bow + k, this.waterRow - (k === 1 ? 0.6 : 0), ch, L.ripple));
  }

  private composeParticles() {
    const t = this.t;
    for (const p of this.particles) {
      const local = clamp01((t - this.formStart - p.delay) / p.dur);
      if (local <= 0) continue;
      if (local >= 1) {
        this.set(p.t.c, p.t.r, p.t.ch, L.name);
        continue;
      }
      const e = ease(local);
      const x = p.sx + (p.t.c - p.sx) * e;
      const y = p.sy + (p.t.r - p.sy) * e - Math.sin(Math.PI * e) * p.arc;
      if (local < 0.3) this.put(x, y, local < 0.15 ? '~' : '-', L.ripple);
      else this.put(x, y, local < 0.6 && hash(p.t.c, p.t.r, Math.floor(t * 12)) < 0.4 ? RAMP[5 + Math.floor(hash(p.t.r, p.t.c) * 6)] : p.t.ch, L.name);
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
      const scale = layer === L.tiger || layer === L.under ? this.ts : 1;
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.font = `${weight} ${(cell * size * scale).toFixed(1)}px "Geist Mono Variable", ui-monospace, monospace`;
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
    if (!this.opts.animate || this.state === 'waiting') return;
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
