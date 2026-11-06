// The tiger's skeleton: resamples the drawing, ties its characters to the leg bones, and
// poses the whole tiger for a point in the walk cycle. Framework-free so it can be tested
// on its own.

import { TIGER, WATER_ROW, LEGS, type LegRig } from './tiger';
import { RAMP } from './lily';
import { clamp01, ease, frac, smooth } from './math';

// One tiger character: which leg it belongs to (-1 = body), which bone (0 upper, 1 lower),
// how firmly it follows the leg (fades in below the hip) and the tail/head weights.
export interface Px { x: number; y: number; ch: string; leg: number; seg: number; w: number; tail: number; head: number }
export interface Art { rows: string[]; w: number; h: number; s: number; water: number; legs: LegRig[]; px: Px[] }

export const HALF = 6; // half a stride, in full-size tiger cells

// Resample the tiger drawing, keeping its tones (average density of the covered source cells)
// and its silhouette (coverage threshold).
export function scaleTiger(s: number): Art {
  const W = Math.max(...TIGER.map((r) => r.length)), H = TIGER.length;
  let rows = TIGER, w = W, h = H;
  if (s < 0.999) {
    w = Math.round(W * s);
    h = Math.round(H * s);
    rows = [];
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
  } else s = 1;
  const sc = (p: [number, number]): [number, number] => [p[0] * s, p[1] * s];
  const legs = LEGS.map((l) => ({ ...l, hip: sc(l.hip), knee: sc(l.knee), paw: sc(l.paw), reach: l.reach * s }));
  return { rows, w, h, s, water: Math.round(WATER_ROW * s), legs, px: rigTiger(rows, legs, s) };
}

function segDist(px: number, py: number, a: [number, number], b: [number, number]) {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const k = clamp01(((px - a[0]) * vx + (py - a[1]) * vy) / (vx * vx + vy * vy));
  return Math.hypot(px - a[0] - vx * k, py - a[1] - vy * k);
}

// Assign every character below the hips to the nearest leg bone. Stray marks under the belly
// that belong to no leg are dropped, so nothing floats along beside the tiger.
function rigTiger(rows: string[], legs: LegRig[], s: number): Px[] {
  const out: Px[] = [];
  const hipY = Math.min(...legs.map((l) => l.hip[1]));
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === ' ') continue;
      let leg = -1, seg = 0, best = Infinity;
      if (y > hipY) {
        legs.forEach((l, i) => {
          const d0 = segDist(x, y, l.hip, l.knee), d1 = segDist(x, y, l.knee, l.paw);
          if (Math.min(d0, d1) < best) {
            best = Math.min(d0, d1);
            leg = i;
            seg = d1 < d0 ? 1 : 0;
          }
        });
        if (best > 7 * s + 1) leg = -1;
      }
      const tailZone = x < 12 * s && y > 27 * s && y < 35 * s;
      if (leg < 0 && y > 38 * s && !tailZone) continue;
      const w = leg < 0 ? 0 : smooth(clamp01((y - legs[leg].hip[1] - 1) / (4 * s)));
      const tail = tailZone ? clamp01((y - 27 * s) / (7 * s)) : 0;
      const head = clamp01((x - 70 * s) / (12 * s)) * (y < 30 * s ? 1 : 0);
      out.push({ x, y, ch, leg, seg, w, tail, head });
    }
  });
  return out;
}

// Two-bone IK: the knee for a hip and paw, bending forward (front legs: wrist) or back (hind: hock).
function solveKnee(hx: number, hy: number, px: number, py: number, a: number, b: number, forward: boolean): [number, number] {
  const d = Math.max(Math.abs(a - b) + 0.01, Math.min(a + b - 0.01, Math.hypot(px - hx, py - hy)));
  const ang = Math.atan2(py - hy, px - hx);
  const alpha = Math.acos(clamp01((a * a + d * d - b * b) / (2 * a * d)));
  // y points down: turning the hip→paw direction anticlockwise on screen swings the joint forward
  const k = ang + (forward ? -alpha : alpha);
  return [hx + Math.cos(k) * a, hy + Math.sin(k) * a];
}

// Walk cycle for one paw, p in [0,1): planted (slides back relative to the body as it moves
// forward) for 65% of the cycle, then lifted and carried forward — high and slow, like a
// stalking cat placing each paw. Returns [paw offset (-1 back … 1 forward), lift (0…1)].
export const STANCE = 0.65;
export function foot(p: number): [number, number] {
  if (p < STANCE) return [1 - (2 * p) / STANCE, 0];
  const q = (p - STANCE) / (1 - STANCE);
  return [-1 + 2 * ease(q), Math.sin(Math.PI * Math.pow(q, 0.8))];
}


export interface TigerGlyph { x: number; y: number; ch: string; far: boolean; src: Px }

// Pose the tiger at walk-cycle position `cyc` (time `t` drives the tail). Returns glyphs in
// tiger-art coordinates, far-side leg glyphs already hidden where the body covers them.
// The body moves as one rigid piece with a low, gentle bob (the head stays level, eyes on the
// target). Each leg is posed by IK from where its paw should be; its two bones rotate about
// the hip and the knee. Moving parts are drawn by inverse mapping — every output cell looks
// up the drawing character that lands there — so rotated legs stay solid, with no gaps or
// doubled-up glyphs.
export function poseTiger(art: Art, cyc: number, t: number) {
  const { px, legs, s, w } = art;
  const A = HALF * s;
  const bob = 0.35 * s * Math.cos(4 * Math.PI * cyc); // down a little as each paw takes the weight
  const pose = legs.map((l) => {
    const [fx, fy] = foot(frac(cyc + l.phase));
    const a = Math.hypot(l.knee[0] - l.hip[0], l.knee[1] - l.hip[1]);
    const b = Math.hypot(l.paw[0] - l.knee[0], l.paw[1] - l.knee[1]);
    const hx = l.hip[0], hy = l.hip[1] + bob;
    const pawX = hx + l.reach + fx * A;
    const pawY = l.paw[1] - fy * (l.front ? 5.5 : 4) * s;
    const [kx, ky] = solveKnee(hx, hy, pawX, pawY, a, b, l.front);
    const du = Math.atan2(ky - hy, kx - hx) - Math.atan2(l.knee[1] - l.hip[1], l.knee[0] - l.hip[0]);
    const dl = Math.atan2(pawY - ky, pawX - kx) - Math.atan2(l.paw[1] - l.knee[1], l.paw[0] - l.knee[0]);
    return { hx, hy, kx, ky, du, dl, x: pawX, y: pawY, lift: fy, near: l.near };
  });

  // A moving part: its pixels, and where one of them lands for a given rotation weight.
  // Rotation about pivot (px0, py0) by angle·weight(src), then moved to (qx, qy).
  interface Part { pix: Px[]; px0: number; py0: number; qx: number; qy: number; angle: number; weight: (p: Px) => number; far: boolean }
  const parts: Part[] = [];
  const tailA = Math.sin(t * 1.3) * 0.22;
  parts.push({ pix: px.filter((p) => p.tail > 0), px0: 11 * s, py0: 27 * s, qx: 11 * s, qy: 27 * s + bob, angle: tailA, weight: (p) => p.tail, far: false });
  legs.forEach((l, i) => {
    const q = pose[i];
    const own = px.filter((p) => p.leg === i);
    const far = !l.near;
    parts.push({ pix: own.filter((p) => p.seg === 0), px0: l.hip[0], py0: l.hip[1], qx: q.hx, qy: q.hy, angle: q.du, weight: (p) => p.w, far });
    parts.push({ pix: own.filter((p) => p.seg === 1), px0: l.knee[0], py0: l.knee[1], qx: q.kx, qy: q.ky, angle: q.dl, weight: () => 1, far });
  });
  const moving = new Set(parts.flatMap((pt) => pt.pix));

  const out = new Map<number, TigerGlyph>();
  const key = (x: number, y: number) => Math.round(x) * 4096 + Math.round(y);
  // rigid body first; the head is held level against the bob
  for (const p of px) {
    if (moving.has(p)) continue;
    const y = p.y + bob * (1 - p.head);
    out.set(key(p.x, y), { x: p.x, y, ch: p.ch, far: false, src: p });
  }
  const lookup = new Map<number, Px>();
  for (const pt of parts) for (const p of pt.pix) lookup.set(p.y * (w + 1) + p.x, p);
  // near parts overwrite the body where they overlap; far parts only fill what's still empty
  for (const far of [false, true]) {
    for (const pt of parts) {
      if (pt.far !== far || !pt.pix.length) continue;
      const own = new Set(pt.pix);
      const fwd = (p: Px) => {
        const a = pt.angle * pt.weight(p), ox = p.x - pt.px0, oy = p.y - pt.py0;
        return [pt.qx + ox * Math.cos(a) - oy * Math.sin(a), pt.qy + ox * Math.sin(a) + oy * Math.cos(a)];
      };
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of pt.pix) {
        const [x, y] = fwd(p);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      // the output lattice moves with the body, so legs and body stay aligned
      for (let oy = Math.floor(y0 - bob) - 1; oy <= Math.ceil(y1 - bob) + 1; oy++) {
        for (let ox = Math.floor(x0) - 1; ox <= Math.ceil(x1) + 1; ox++) {
          const y = oy + bob;
          const k = key(ox, y);
          if (far && out.has(k)) continue;
          // invert the rotation; the weight depends on the source, so refine it twice
          let a = pt.angle, src: Px | undefined;
          for (let it = 0; it < 3; it++) {
            const dx = ox - pt.qx, dy = y - pt.qy;
            const sx = Math.round(pt.px0 + dx * Math.cos(a) + dy * Math.sin(a));
            const sy = Math.round(pt.py0 - dx * Math.sin(a) + dy * Math.cos(a));
            src = sx >= 0 && sy >= 0 && sx <= w ? lookup.get(sy * (w + 1) + sx) : undefined;
            if (!src || !own.has(src)) {
              src = undefined;
              if (it === 0) continue;
              break;
            }
            a = pt.angle * pt.weight(src);
          }
          if (src) out.set(k, { x: ox, y, ch: src.ch, far, src });
        }
      }
    }
  }
  return { glyphs: [...out.values()], paws: pose };
}
