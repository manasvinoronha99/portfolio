// The lily pond: one square character grid drawn to <canvas>.
// Sequence: loader drop → pond reveal → tiger wades left → right leaving ripples →
// ripples fly into the bold ASCII name → rest (glitch bursts, cursor ripples).
// Function ids (F1…F12) refer to "LP 00" in the Figma file.

import { TIGER, HIP_ROW, WATER_ROW, LEGS } from './tiger';
import { PALETTES, type Layer, type Palette, type PaletteName } from './palettes';

const RAMP = ' .,:;+*?%S#@'; // same density ramp as the tiger drawing
const LAYERS: Layer[] = ['water', 'ripple', 'pad', 'flower', 'under', 'tiger', 'ghostB', 'ghostA', 'name', 'sub'];
const L = Object.fromEntries(LAYERS.map((l, i) => [l, i + 1])) as Record<Layer, number>;
const BOLD = new Set<number>([L.name, L.sub, L.ghostA, L.ghostB]);

const TIGER_W = Math.max(...TIGER.map((r) => r.length));
const TIGER_H = TIGER.length;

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
interface Cell { dx: number; dy: number; code: number; layer: number }
interface Lily { x: number; y: number; front: boolean; phase: number; cells: Cell[] }
interface Target { c: number; r: number; code: number }
interface Particle { sx: number; sy: number; t: Target; delay: number; dur: number; arc: number }
interface Band { r0: number; r1: number; shift: number }

function hash(a: number, b: number, c = 0): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const code = (ch: string) => ch.charCodeAt(0);
const rampCode = (d: number) => code(RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.round(d * (RAMP.length - 1))))]);
const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

// --- lily sprites: perspective pad + side-view water lily, shaded with the ramp ---------------
function makeLily(rx: number, flower: boolean, seed: number): Cell[] {
  const cells = new Map<string, Cell>();
  const ry = rx * 0.36;
  const notch = -Math.PI / 2 + (hash(seed, 1) - 0.5) * 2.4; // notch faces the viewer-ish
  for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) {
    for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
      const ex = dx / rx, ey = dy / ry;
      const e = Math.hypot(ex, ey);
      if (e > 1) continue;
      const a = Math.atan2(ey, ex);
      const da = Math.abs(((a - notch + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (da < 0.2 && e > 0.1) continue;
      let d = e > 0.86 ? 0.72 : 0.3 + 0.14 * Math.cos(a * 11) * e + (hash(dx, dy, seed) - 0.5) * 0.18;
      if (dy > ry * 0.55) d += 0.12; // near edge of the pad catches shadow
      cells.set(dx + ',' + dy, { dx, dy, code: rampCode(clamp01(d)), layer: L.pad });
    }
  }
  if (flower) {
    const by = -ry * 0.15;
    const petals: { a: number; len: number; w: number }[] = [];
    for (let k = -3; k <= 3; k++) {
      const len = rx * 0.62 * (1 - 0.13 * Math.abs(k));
      petals.push({ a: k * 0.36, len, w: len * 0.3 });
    }
    const span = Math.ceil(rx * 0.7);
    for (let dy = Math.floor(by - rx * 0.66); dy <= Math.ceil(by + 1); dy++) {
      for (let dx = -span; dx <= span; dx++) {
        let best = 0;
        for (const p of petals) {
          const px = dx, py = dy - by;
          const u = px * Math.sin(p.a) - py * Math.cos(p.a);
          const v = px * Math.cos(p.a) + py * Math.sin(p.a);
          if (u < 0 || u > p.len) continue;
          const w = p.w * Math.pow(Math.sin((Math.PI * u) / p.len), 0.75) + 0.35;
          if (Math.abs(v) > w) continue;
          const edge = Math.pow(Math.abs(v) / w, 2.2);
          best = Math.max(best, 0.42 + 0.55 * edge + (u > p.len * 0.82 ? 0.15 : 0));
        }
        if (best > 0) cells.set(dx + ',' + dy, { dx, dy, code: rampCode(clamp01(best)), layer: L.flower });
      }
    }
  }
  return [...cells.values()];
}

// Pond layout in relative units: x, y (0–1 of the grid), radius (fraction of cols), flower, in front of the tiger.
const LILY_LAYOUT: [number, number, number, boolean, boolean][] = [
  [0.08, 0.2, 0.055, true, false],
  [0.27, 0.15, 0.035, false, false],
  [0.45, 0.13, 0.03, true, false],
  [0.7, 0.17, 0.045, true, false],
  [0.9, 0.14, 0.04, false, false],
  [0.035, 0.52, 0.05, false, false],
  [0.975, 0.5, 0.045, true, false],
  [0.1, 0.93, 0.1, true, true],
  [0.36, 0.97, 0.07, false, true],
  [0.6, 0.94, 0.085, true, true],
  [0.88, 0.92, 0.11, true, true],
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
  private codes = new Uint16Array(0);
  private lays = new Uint8Array(0);
  private charCache: string[] = [];

  private state: State = 'loading';
  private t = 0; // seconds of animation time (pauses with the page)
  private stateAt = 0;
  private last = 0;
  private raf = 0;
  private running = false;
  private visible = true;
  private fontsReady = false;

  private lilies: Lily[] = [];
  private rings: Ring[] = [];
  private waterRow = 0;
  private tigerTop = 0;
  private tx = 0;
  private legSin = LEGS.map(() => 0);
  private revealR = 0;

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
    for (const l of LAYERS) this.styles[L[l]] = this.pal.layers[l];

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
    this.tx = -TIGER_W - 2;
    this.setState('walk');
  }

  get currentState() {
    return this.state;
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
        document.fonts.load('400 10px "Geist Mono Variable"'),
        document.fonts.load('700 10px "Geist Mono Variable"'),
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
    this.cell = rect.width < 700 ? 5 : Math.max(6, Math.min(12, Math.round(rect.width / 144)));
    this.cols = Math.ceil(rect.width / this.cell);
    this.rows = Math.ceil(rect.height / this.cell);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.codes = new Uint16Array(this.cols * this.rows);
    this.lays = new Uint8Array(this.cols * this.rows);

    this.waterRow = Math.round(this.rows * 0.66);
    this.tigerTop = this.waterRow - WATER_ROW;

    this.lilies = LILY_LAYOUT.map(([fx, fy, fr, flower, front], i) => ({
      x: Math.round(fx * this.cols),
      y: Math.round(fy * this.rows),
      front,
      phase: hash(i, 7) * Math.PI * 2,
      cells: makeLily(Math.max(4, fr * this.cols), flower, i + 1),
    }));
    this.rings = this.rings.filter((r) => r.strength < 1); // drop intro rings on resize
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
    const o = off.getContext('2d')!;
    const lines = this.opts.name;
    o.textAlign = 'center';
    o.textBaseline = 'alphabetic';
    let fs = H;
    o.font = `900 ${fs}px "Inter Variable", sans-serif`;
    const widest = Math.max(...lines.map((l) => o.measureText(l).width));
    fs = Math.min((fs * W * (this.cols < 100 ? 0.92 : 0.8)) / widest, (H * 0.36) / lines.length / 0.78);
    o.font = `900 ${fs}px "Inter Variable", sans-serif`;
    const lh = fs * 0.86;
    const cy = H * 0.46;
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
        if (cov < 0.2) continue;
        const h = hash(c, r, 99);
        const ch = cov > 0.8 ? '#@#S%#@'[Math.floor(h * 7)] : cov > 0.5 ? '%S?*'[Math.floor(h * 4)] : '+*;'[Math.floor(h * 3)];
        targets.push({ c, r, code: code(ch) });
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
      const age = this.t - g.born;
      const R = g.speed * age;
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
      return {
        sx, sy, t,
        delay: ((t.c - this.nameBox.c0) / span) * 0.55 + hash(i, 6) * 0.35,
        dur: 0.75 + hash(i, 8) * 0.55,
        arc: 2 + hash(i, 9) * 9,
      };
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
      const s = (1 + Math.floor(Math.random() * 6)) * (Math.random() < 0.5 ? -1 : 1);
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
        this.rings.push({ x: this.cols / 2, y: this.rows / 2, born: this.t, life: 1.1, speed: maxR / 1.1, strength: 1 });
        this.setState('reveal');
      }
    } else if (this.state === 'reveal') {
      this.revealR = ease(clamp01(st / 1.1)) * maxR;
      if (st > 0.8) {
        this.tx = -TIGER_W - 2;
        this.legSin = LEGS.map(() => 0);
        this.setState('walk');
      }
    } else if (this.state === 'walk' || this.state === 'form') {
      if (this.state === 'walk' && this.revealR < 1e8) this.revealR = st > 0.3 ? 1e9 : ease(clamp01((st + 0.8) / 1.1)) * maxR;
      const speed = (this.cols + TIGER_W) / 7.5; // cross the screen in ~7.5 s
      this.tx += speed * dt;
      const phase = (this.tx / 26) * Math.PI * 2;
      LEGS.forEach((leg, i) => {
        const s = Math.sin(phase + leg.phase);
        if (this.legSin[i] < 0 && s >= 0 && this.tx + leg.to > 0 && this.tx + leg.from < this.cols) {
          const lx = this.tx + (leg.from + leg.to) / 2 + 2;
          this.rings.push({ x: lx, y: this.waterRow + 1, born: this.t, life: 4, speed: 8 + hash(i, this.t * 10) * 3, strength: 0.95 });
        }
        this.legSin[i] = s;
      });
      if (this.state === 'walk' && this.tx + TIGER_W * 0.5 > this.cols) this.startForm();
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

  // ---------- compose the grid ----------
  private set(c: number, r: number, cd: number, layer: number) {
    c = Math.round(c);
    r = Math.round(r);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows || cd === 32) return;
    if (this.revealR < 1e8) {
      const dx = c - this.cols / 2, dy = (r - this.rows / 2) / 0.55;
      if (dx * dx + dy * dy > this.revealR * this.revealR) return;
    }
    const i = r * this.cols + c;
    this.codes[i] = cd;
    this.lays[i] = layer;
  }

  private compose() {
    this.lays.fill(0);
    const t = this.t;
    if (this.state === 'loading') return this.composeLoader();

    // water: sparse drifting strokes, denser toward the viewer
    for (let r = 0; r < this.rows; r++) {
      const depth = r / this.rows;
      const drift = Math.floor(t * (0.4 + hash(r, 1) * 0.8) * (r % 2 ? 1 : -1));
      const dens = 0.025 + depth * 0.05;
      for (let c = 0; c < this.cols; c++) {
        const seg = Math.floor((c + drift) / 3);
        const h = hash(seg, r, 3);
        if (h < dens) this.set(c, r, code(h < dens * 0.35 ? '~' : h < dens * 0.7 ? '-' : '.'), L.water);
      }
    }

    // ripples
    for (const g of this.rings) {
      const age = t - g.born;
      const k = 1 - age / g.life;
      const R = g.speed * age;
      this.ring(g.x, g.y, R, k * g.strength, g.born);
      if (age > 0.35 && g.strength < 1) this.ring(g.x, g.y, R * 0.6, k * g.strength * 0.7, g.born + 1);
    }
    if (this.state === 'reveal') this.ring(this.cols / 2, this.rows / 2, this.revealR, 1, 0, 0.55);

    // lilies behind the tiger
    for (const ly of this.lilies) if (!ly.front) this.stampLily(ly);
    if (this.state === 'walk' || this.state === 'form') this.stampTiger();
    for (const ly of this.lilies) if (ly.front) this.stampLily(ly);

    // name
    if (this.state === 'form') this.composeParticles();
    if (this.state === 'rest' || (this.state === 'form' && t > this.formEnd)) this.composeName();
    this.composeSubtitle();
  }

  private composeLoader() {
    const st = this.t - this.stateAt;
    const cx = Math.round(this.cols / 2), cy = Math.round(this.rows / 2);
    const fall = clamp01(st / 0.35);
    if (fall < 1) {
      this.set(cx, cy - Math.round((1 - ease(fall)) * 10), code('.'), L.ripple);
      return;
    }
    const a = st - 0.35;
    this.ring(cx, cy, 2 + a * 5, Math.max(0.2, 1 - a), 0, 0.55);
    this.set(cx, cy, code('o'), L.ripple);
    const p = this.fontsReady ? Math.min(1, a / 0.65) : Math.min(0.9, a / 2);
    const bar = '[' + '|'.repeat(Math.round(p * 10)).padEnd(10, ' ') + '] ' + String(Math.round(p * 100)).padStart(3, ' ');
    for (let i = 0; i < bar.length; i++) this.set(cx - 8 + i, cy + 7, code(bar[i]), L.sub);
  }

  private ring(x: number, y: number, R: number, k: number, seed: number, ratio = 0.36) {
    if (R < 0.5 || k <= 0) return;
    const n = Math.ceil(Math.PI * 2 * R * 1.15) + 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (hash(i, seed * 977) < (1 - k) * 0.55) continue; // older rings break up
      const s = Math.sin(a);
      const flat = Math.abs(s) > 0.75;
      const ch = k > 0.35 && flat ? (s > 0 ? '~' : '-') : RAMP[1 + Math.round(k * 5)];
      this.set(x + Math.cos(a) * R, y + s * R * ratio, code(ch), L.ripple);
    }
  }

  private stampLily(ly: Lily) {
    const bob = Math.sin(this.t * 0.7 + ly.phase) > 0.85 ? -1 : 0;
    const tick = Math.floor(this.t * 3);
    for (const cl of ly.cells) {
      let cd = cl.code;
      if (hash(cl.dx, cl.dy, tick + ly.phase * 100) < 0.025) cd = rampCode(clamp01(RAMP.indexOf(String.fromCharCode(cd)) / 11 + 0.09));
      this.set(ly.x + cl.dx, ly.y + cl.dy + (cl.layer === L.flower ? bob : 0), cd, cl.layer);
    }
  }

  private stampTiger() {
    const t = this.t;
    const phase = (this.tx / 26) * Math.PI * 2;
    const left = Math.round(this.tx);
    const top = this.tigerTop;
    for (let r = 0; r < TIGER_H; r++) {
      const row = TIGER[r];
      const under = r >= WATER_ROW;
      const wobble = under ? Math.round(Math.sin(t * 4 + r * 0.9)) : 0;
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === ' ') continue;
        let shift = 0;
        if (r > HIP_ROW) {
          const leg = LEGS.find((l) => c >= l.from && c <= l.to);
          if (leg) shift = Math.round(3.5 * Math.sin(phase + leg.phase) * ((r - HIP_ROW) / (TIGER_H - HIP_ROW)));
        }
        if (under) {
          if (hash(c, r, Math.floor(t * 8)) < 0.35) continue;
          const idx = Math.max(1, RAMP.indexOf(ch) - 3);
          this.set(left + c + shift + wobble, top + r, code(RAMP[idx]), L.under);
        } else {
          this.set(left + c + shift, top + r, code(ch), L.tiger);
        }
      }
    }
    // wake where the legs meet the water + a bow wave at the chest
    for (const leg of LEGS) {
      const cx = left + (leg.from + leg.to) / 2 + Math.round(3.5 * Math.sin(phase + leg.phase) * ((WATER_ROW - HIP_ROW) / (TIGER_H - HIP_ROW)));
      for (let k = -5; k <= 5; k++) if (hash(k, Math.floor(t * 6), leg.from) > 0.3) this.set(cx + k, this.waterRow, code(Math.abs(k) > 3 ? '-' : '~'), L.ripple);
    }
    const bow = left + LEGS[3].to + 2;
    ['~', ')', '~', '-', '-'].forEach((ch, k) => this.set(bow + k, this.waterRow - (k === 1 ? 1 : 0), code(ch), L.ripple));
  }

  private composeParticles() {
    const t = this.t;
    for (const p of this.particles) {
      const local = clamp01((t - this.formStart - p.delay) / p.dur);
      if (local <= 0) continue;
      const e = ease(local);
      const x = p.sx + (p.t.c - p.sx) * e;
      const y = p.sy + (p.t.r - p.sy) * e - Math.sin(Math.PI * e) * p.arc;
      let cd: number;
      let layer = L.name;
      if (local > 0.88) cd = p.t.code;
      else if (local < 0.25) { cd = code(local < 0.12 ? '~' : '.'); layer = L.ripple; }
      else cd = code(RAMP[4 + Math.floor(hash(p.t.c, p.t.r, Math.floor(t * 20)) * 8)]);
      this.set(x, y, cd, layer);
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
        this.set(tg.c + b.shift + 1, tg.r, tg.code, L.ghostA);
        this.set(tg.c + b.shift - 1, tg.r, tg.code, L.ghostB);
      }
    }
    for (const tg of this.targets) {
      const b = bandOf(tg.r);
      let cd = tg.code;
      const h = hash(tg.c, tg.r, tick);
      if (b && h < 0.25) cd = code('=/_|'[Math.floor(h * 16)]);
      else if (h < 0.012) cd = code(RAMP[6 + Math.floor(h * 400) % 6]);
      this.set(tg.c + (b ? b.shift : 0), tg.r, cd, L.name);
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
      const reveal = this.subStart + i * 0.012;
      if (this.t < reveal) continue;
      const shown = this.t >= lock ? ch : RAMP[3 + Math.floor(hash(i, tick) * 9)];
      this.set(this.subCol + i * 2, this.subRow, code(shown), L.sub);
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
    const fs = Math.round(cell * 0.92);
    for (let layer = 1; layer <= LAYERS.length; layer++) {
      const [color, alpha] = this.styles[layer];
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.font = `${BOLD.has(layer) ? 700 : 400} ${fs}px "Geist Mono Variable", ui-monospace, monospace`;
      for (let i = 0; i < this.lays.length; i++) {
        if (this.lays[i] !== layer) continue;
        const c = i % this.cols, r = (i / this.cols) | 0;
        const cd = this.codes[i];
        ctx.fillText(this.charCache[cd] ?? (this.charCache[cd] = String.fromCharCode(cd)), c * cell + cell / 2, r * cell + cell / 2 + 0.5);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---------- input ----------
  private cellAt(e: PointerEvent): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    return [(e.clientX - rect.left) / this.cell, (e.clientY - rect.top) / this.cell];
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
