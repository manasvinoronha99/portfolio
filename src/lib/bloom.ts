// ASCII flowers drawn as contour lines, after Nigina's "ASCII Graphic v.12": each flower is a
// rosette of petals, and only its contours are drawn, cell by cell, in two characters: 8 for the
// outlines (the petal edge and a second line just inside it, the ring round the centre) and 1 for
// the fainter lines (a vein ring, the seams between petals, the stippled centre). Flowers in
// front hide the ones behind. They bloom open (grow and unfurl) and then breathe slightly.
// The intro sentence can be kept clear: no cells are drawn inside `keep`.

export interface Flower {
  u: number; // centre, as a fraction of the canvas width / height
  v: number;
  r: number; // radius, as a fraction of the canvas height
  petals: number;
  rot: number; // radians
  squash: number; // height / width, a little perspective
  seed: number;
  delay: number; // seconds before it starts to bloom
}

// front to back
export const FLOWERS: Flower[] = [
  { u: 0.14, v: 0.3, r: 0.29, petals: 6, rot: 0.3, squash: 0.92, seed: 1, delay: 0 },
  { u: 0.88, v: 0.7, r: 0.31, petals: 7, rot: 1.1, squash: 0.88, seed: 2, delay: 0.25 },
  { u: 0.86, v: 0.2, r: 0.22, petals: 5, rot: 0.8, squash: 0.95, seed: 3, delay: 0.5 },
  { u: 0.07, v: 0.82, r: 0.24, petals: 6, rot: 2.0, squash: 0.9, seed: 4, delay: 0.4 },
  { u: 0.64, v: 0.92, r: 0.17, petals: 5, rot: 0.2, squash: 0.85, seed: 5, delay: 0.8 },
  { u: 0.33, v: 0.94, r: 0.15, petals: 6, rot: 1.5, squash: 0.9, seed: 6, delay: 1.0 },
  { u: 0.6, v: 0.06, r: 0.13, petals: 5, rot: 0.6, squash: 0.9, seed: 7, delay: 1.1 },
  { u: 0.3, v: 0.05, r: 0.11, petals: 6, rot: 2.4, squash: 0.95, seed: 8, delay: 1.2 },
];

export interface Rect { x0: number; y0: number; x1: number; y1: number }

const BLOOM = 1.8; // seconds to open
const TAU = Math.PI * 2;
const ease = (k: number) => 1 - (1 - k) ** 3;
const hash = (i: number, j: number, s: number) => {
  const x = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453;
  return x - Math.floor(x);
};

export class Bloom {
  private ctx: CanvasRenderingContext2D;
  private cw = 6.6; // cell width / height in css px (set from the font in resize)
  private chH = 13;
  private cols = 0;
  private rows = 0;
  private w = 0;
  private h = 0;
  private lens: number[][];

  private font = 14;

  constructor(private canvas: HTMLCanvasElement, private flowers: Flower[] = FLOWERS) {
    this.ctx = canvas.getContext('2d')!;
    // each petal is a slightly different length
    this.lens = flowers.map((f) => Array.from({ length: f.petals }, (_, k) => 0.8 + 0.24 * hash(k, f.seed, 3)));
  }

  resize(w: number, h: number) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (Math.round(w * dpr) !== this.canvas.width || Math.round(h * dpr) !== this.canvas.height) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.w = w;
    this.h = h;
    const c = this.ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // the characters scale with the canvas: big on the full-screen landing, small in the card
    this.font = Math.max(9, Math.min(14, 6 + h / 100));
    c.font = `${this.font}px "IBM Plex Mono", ui-monospace, monospace`;
    c.textBaseline = 'top';
    this.cw = c.measureText('8').width;
    this.chH = this.font * 1.15;
    this.cols = Math.ceil(w / this.cw);
    this.rows = Math.ceil(h / this.chH);
  }

  /** t: seconds since the bloom started (a large t draws them fully open) */
  draw(t: number, keep: Rect | null, breathe: boolean) {
    const { ctx: c, cols, rows, cw, chH: ch, w, h } = this;
    c.clearRect(0, 0, w, h);
    const occ = new Uint8Array(cols * rows); // cells already covered by a flower in front
    const kx0 = keep ? Math.floor(keep.x0 / cw) - 1 : -1, kx1 = keep ? Math.ceil(keep.x1 / cw) + 1 : -1;
    const ky0 = keep ? Math.floor(keep.y0 / ch) - 1 : -1, ky1 = keep ? Math.ceil(keep.y1 / ch) : -1;
    const ink: [number, number, string][] = [];

    this.flowers.forEach((f, fi) => {
      const g = ease(Math.min(1, Math.max(0, (t - f.delay) / BLOOM)));
      if (g <= 0) return;
      const br = breathe ? 1 + 0.014 * Math.sin(t * 0.9 + f.seed * 7) : 1;
      // sized by the height, but never too small in a short, wide card
      const R = f.r * Math.max(h, w * 0.22) * (0.1 + 0.9 * g) * br;
      const rot = f.rot - (1 - g) * 0.9 + (breathe ? 0.035 * Math.sin(t * 0.35 + f.seed * 3) : 0);
      const cx = f.u * w, cy = f.v * h;
      const seg = TAU / f.petals;
      const lens = this.lens[fi];
      const i0 = Math.max(0, Math.floor((cx - R * 1.1) / cw)), i1 = Math.min(cols - 1, Math.ceil((cx + R * 1.1) / cw));
      const j0 = Math.max(0, Math.floor((cy - R * 1.1) / ch)), j1 = Math.min(rows - 1, Math.ceil((cy + R * 1.1) / ch));
      const bw = i1 - i0 + 2, bh = j1 - j0 + 2;
      if (bw <= 1 || bh <= 1) return;
      const F = new Float32Array(bw * bh);
      const P = new Int16Array(bw * bh);
      for (let jj = 0; jj < bh; jj++) {
        for (let ii = 0; ii < bw; ii++) {
          const x = (i0 + ii + 0.5) * cw - cx, y = ((j0 + jj + 0.5) * ch - cy) / f.squash;
          const r = Math.hypot(x, y);
          let phi = Math.atan2(y, x) - rot;
          phi = ((phi % TAU) + TAU) % TAU;
          const idx = Math.floor(phi / seg);
          const local = phi / seg - idx - 0.5; // -0.5 … 0.5 across the petal
          const shape = Math.max(0, 1 - (2 * Math.abs(local)) ** 2) ** 0.55;
          const prof = 0.3 + 0.7 * lens[idx] * shape + 0.03 * Math.sin(phi * 5 + f.seed);
          F[jj * bw + ii] = r / (R * prof);
          P[jj * bw + ii] = idx;
        }
      }
      // the petal edge, one line inside it, and the ring round the centre
      const LEVELS: [number, string][] = [[1, '8'], [0.8, '1'], [0.22, '8']];
      for (let jj = 1; jj < bh - 1; jj++) {
        for (let ii = 1; ii < bw - 1; ii++) {
          const i = i0 + ii, j = j0 + jj;
          if (i >= cols || j >= rows) continue;
          const k = j * cols + i;
          if (occ[k]) continue;
          if (i >= kx0 && i <= kx1 && j >= ky0 && j <= ky1) continue;
          const v = F[jj * bw + ii], vr = F[jj * bw + ii + 1], vd = F[(jj + 1) * bw + ii];
          const vl = F[jj * bw + ii - 1], vu = F[(jj - 1) * bw + ii];
          let chr = '';
          // the cell on the inside of the line takes it; checking all four neighbours keeps
          // diagonal stretches continuous
          for (const [L, s] of LEVELS) {
            if (v <= L && (vr > L || vd > L || vl > L || vu > L)) { chr = s; break; }
          }
          // the seams between petals, out from the centre ring
          if (!chr && v < 0.75 && v > 0.24) {
            const p = P[jj * bw + ii];
            if (p !== P[jj * bw + ii + 1] || p !== P[(jj + 1) * bw + ii]) chr = '1';
          }
          // a stippled centre, and a little grain inside the petals
          if (!chr && v < 0.16 && hash(i, j, f.seed) < 0.3) chr = hash(i, j, f.seed + 9) < 0.5 ? '1' : '8';
          if (chr) ink.push([i, j, chr]);
        }
      }
      // this flower now hides the ones behind it
      for (let jj = 0; jj < bh; jj++) for (let ii = 0; ii < bw; ii++) {
        const i = i0 + ii, j = j0 + jj;
        if (i < cols && j < rows && F[jj * bw + ii] < 1) occ[j * cols + i] = 1;
      }
    });

    for (const [i, j, chr] of ink) {
      c.fillStyle = chr === '8' ? 'rgba(17,17,17,0.9)' : 'rgba(17,17,17,0.62)';
      c.fillText(chr, i * cw, j * ch);
    }
  }
}

// Split-flap text: every letter starts a few places back in the alphabet and flips forward one
// place at a time until it lands, so mid-way the line reads as an evenly shifted cipher; digits
// and punctuation flicker through symbols. Letters start flipping left to right.
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SYM = '0123456789+%&#/';

export function splitFlap(el: HTMLElement, text: string, { stagger = 22, tick = 55 } = {}) {
  el.textContent = '';
  const cells: { span: HTMLSpanElement; target: string; steps: number; start: number }[] = [];
  let i = 0;
  for (const ch of text) {
    if (ch === '\n') { el.append(document.createElement('br')); continue; }
    const span = document.createElement('span');
    span.setAttribute('aria-hidden', 'true');
    el.append(span);
    if (ch === ' ') { span.textContent = ' '; continue; }
    const steps = 5 + Math.floor(Math.random() * 10);
    const start = i++ * stagger;
    cells.push({ span, target: ch, steps, start });
  }
  const show = (c: (typeof cells)[number], left: number) => {
    const a = ABC.indexOf(c.target);
    c.span.textContent = left <= 0 ? c.target : a >= 0 ? ABC[(a - left + 26 * 4) % 26] : SYM[Math.floor(Math.random() * SYM.length)];
  };
  cells.forEach((c) => show(c, c.steps));
  return new Promise<void>((done) => {
    const t0 = performance.now();
    const step = () => {
      const t = performance.now() - t0;
      let busy = false;
      for (const c of cells) {
        const left = c.steps - Math.max(0, Math.floor((t - c.start) / tick));
        show(c, left);
        if (left > 0) busy = true;
      }
      if (busy) setTimeout(step, tick / 2);
      else done();
    };
    step();
  });
}
