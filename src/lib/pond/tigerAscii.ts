// Rasterizes the posed tiger skeleton (skeleton.ts) into ASCII.
// Each bone gets a thick filled shape (torso with haunch and chest, neck, head, tapered legs
// and paws, tail), drawn offscreen at S×S subsamples per character cell. Then per cell:
//  - edge cells get a character that follows the outline ( - _ / \ | )
//  - inside the torso, neck and head the characters come from Manasvi's hand-drawn tiger
//    (tiger.ts), mapped from the skeleton's rest pose, so the texture is hers
//  - legs and tail use the same characters, with stripes across the legs and rings on the tail
//  - far-side legs use a lighter set ( . , : ; + ) so near and far legs read apart

import { TIGER } from './tiger';
import { NOSE, SPINE_REST, type TigerPose, type Vec } from './skeleton';
import { hash } from './math';

export interface TigerCell { i: number; j: number; ch: string; far: boolean; y: number }

// the box (cm, relative to the body) the raster covers: tail tip → nose, ground → ears
export const BOX = { x0: -112, x1: 182, y0: -4, y1: 112 };
const S = 4; // subsamples per cell side

const enum Part { Torso = 1, Neck, Head, Tail, NearFront, NearHind, FarFront, FarHind }
const SAMPLED = new Set<number>([Part.Torso, Part.Neck, Part.Head]); // texture from the drawing
const FAR = new Set<number>([Part.FarFront, Part.FarHind]);

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]];
const rot = (v: Vec, a: number): Vec => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
const lerpV = (a: Vec, b: Vec, k: number): Vec => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

// drawing texture lookup; out of range or blank → undefined
function drawn(ax: number, ay: number): string | undefined {
  const row = TIGER[Math.round(ay)];
  const ch = row?.[Math.round(ax)];
  return ch && ch !== ' ' ? ch : undefined;
}

function fur(i: number, j: number) {
  const h = hash(i, j, 77);
  return h < 0.25 ? '?' : h < 0.45 ? '%' : h < 0.6 ? '*' : h < 0.72 ? '+' : h < 0.84 ? 'S' : h < 0.93 ? '#' : ';';
}

export class TigerRaster {
  readonly cols: number;
  readonly rows: number;
  private ctx: CanvasRenderingContext2D;
  private stripes: CanvasRenderingContext2D;

  constructor(readonly cellCm: number) {
    this.cols = Math.ceil((BOX.x1 - BOX.x0) / cellCm);
    this.rows = Math.ceil((BOX.y1 - BOX.y0) / cellCm);
    const make = () => {
      const c = document.createElement('canvas');
      c.width = this.cols * S;
      c.height = this.rows * S;
      const o = c.getContext('2d', { willReadFrequently: true })!;
      const k = S / cellCm; // px per cm; y flipped so +y is up
      o.setTransform(k, 0, 0, -k, -BOX.x0 * k, BOX.y1 * k);
      o.lineCap = o.lineJoin = 'round';
      return o;
    };
    this.ctx = make();
    this.stripes = make();
  }

  /** cm (body frame) of a cell centre */
  cm(i: number, j: number): Vec {
    return [BOX.x0 + (i + 0.5) * this.cellCm, BOX.y1 - (j + 0.5) * this.cellCm];
  }

  render(pose: TigerPose): TigerCell[] {
    const { ctx, stripes } = this;
    for (const o of [ctx, stripes]) {
      o.save();
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.clearRect(0, 0, o.canvas.width, o.canvas.height);
      o.restore();
    }
    const fill = (part: Part, draw: (o: CanvasRenderingContext2D) => void) => {
      ctx.fillStyle = `rgb(${part * 16},0,0)`;
      ctx.beginPath();
      draw(ctx);
      ctx.fill();
    };
    // a tapered capsule from a (radius r0) to b (radius r1)
    const capsule = (o: CanvasRenderingContext2D, a: Vec, b: Vec, r0: number, r1: number) => {
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      o.moveTo(a[0] + r0 * Math.cos(ang + Math.PI / 2), a[1] + r0 * Math.sin(ang + Math.PI / 2));
      o.arc(a[0], a[1], r0, ang + Math.PI / 2, ang + (3 * Math.PI) / 2);
      o.arc(b[0], b[1], r1, ang - Math.PI / 2, ang + Math.PI / 2);
      o.closePath();
    };
    const circle = (o: CanvasRenderingContext2D, c: Vec, r: number) => {
      o.moveTo(c[0] + r, c[1]);
      o.arc(c[0], c[1], r, 0, Math.PI * 2);
    };
    const stripe = (a: Vec, dir: Vec, half: number, w: number) => {
      stripes.lineWidth = w;
      stripes.beginPath();
      stripes.moveTo(a[0] - dir[0] * half, a[1] - dir[1] * half);
      stripes.lineTo(a[0] + dir[0] * half, a[1] + dir[1] * half);
      stripes.stroke();
    };
    stripes.strokeStyle = '#fff';

    const legShape = (l: TigerPose['legs'][number], part: Part) => {
      const [, prox, mid, dist, toe] = l.joints;
      const big = l.front ? [12, 8.5, 7.5, 6, 5.5] : [16, 9, 7, 5, 4.4];
      fill(part, (o) => capsule(o, prox, mid, big[0], big[1]));
      fill(part, (o) => capsule(o, mid, dist, big[2], big[3]));
      fill(part, (o) => capsule(o, dist, toe, big[4], 4.6));
      // the paw: a pad that sits on the toe point
      const d = sub(toe, dist), n = Math.hypot(d[0], d[1]) || 1;
      fill(part, (o) => circle(o, add(toe, [(d[0] / n) * 2.5, (d[1] / n) * 2.5 + 3.2]), 5.6));
      if (!l.near) return;
      // stripes across the upper and lower leg
      for (const [a, b, ks] of [[prox, mid, [0.35, 0.65]], [mid, dist, [0.45]]] as const) {
        const v = sub(b, a), m = Math.hypot(v[0], v[1]) || 1;
        for (const k of ks) stripe(lerpV(a, b, k), [-v[1] / m, v[0] / m], 9, 2.2);
      }
    };

    // far legs first: everything near is drawn over them
    for (const l of pose.legs) if (!l.near) legShape(l, l.front ? Part.FarFront : Part.FarHind);

    // tail, tapering, with rings
    const tl = pose.tail;
    for (let k = 0; k < tl.length - 1; k++) {
      const r0 = 5.6 - k * 0.6, r1 = 5.6 - (k + 1) * 0.6;
      fill(Part.Tail, (o) => capsule(o, tl[k], tl[k + 1], r0, r1));
      if (k > 0) {
        const v = sub(tl[k + 1], tl[k]), m = Math.hypot(v[0], v[1]) || 1;
        stripe(lerpV(tl[k], tl[k + 1], 0.5), [-v[1] / m, v[0] / m], 6, 3);
      }
    }

    // torso: along the spine, 4 cm over it and down to the belly (deep at the chest, tucked
    // at the waist), plus a round haunch and chest
    const sp = pose.spine;
    const depth = (u: number) => (u < 0.45 ? 34 - (u / 0.45) * 4 : 30 + ((u - 0.45) / 0.4) * 12);
    const top: Vec[] = [], bottom: Vec[] = [];
    for (let k = 0; k <= 18; k++) {
      const u = k / 18, f = u * (sp.length - 1), s0 = Math.min(sp.length - 2, Math.floor(f));
      const p = lerpV(sp[s0], sp[s0 + 1], f - s0);
      const v = sub(sp[s0 + 1], sp[s0]), m = Math.hypot(v[0], v[1]) || 1;
      const nrm: Vec = [-v[1] / m, v[0] / m];
      top.push(add(p, [nrm[0] * 6, nrm[1] * 6]));
      bottom.push(add(p, [-nrm[0] * Math.min(42, depth(u)), -nrm[1] * Math.min(42, depth(u))]));
    }
    fill(Part.Torso, (o) => {
      [...top, ...bottom.reverse()].forEach((p, k) => (k ? o.lineTo(p[0], p[1]) : o.moveTo(p[0], p[1])));
      o.closePath();
      circle(o, add(sp[0], [-2, -13]), 19);
      circle(o, add(sp[3], [3, -21]), 20);
    });

    // near legs over the body
    for (const l of pose.legs) if (l.near) legShape(l, l.front ? Part.NearFront : Part.NearHind);

    // neck (thick, with the throat) and head
    const [base, , atlas] = pose.neck;
    fill(Part.Neck, (o) => {
      capsule(o, add(base, [0, -9]), atlas, 13, 11.5);
      capsule(o, add(base, [0, -20]), add(atlas, [0, -6]), 12, 9); // throat
    });
    const pitch = Math.atan2(pose.head[1][1] - atlas[1], pose.head[1][0] - atlas[0]) - Math.atan2(NOSE[1], NOSE[0]);
    const H = (v: Vec) => add(atlas, rot(v, pitch));
    fill(Part.Head, (o) => {
      circle(o, H([10, 0]), 14);
      capsule(o, H([15, -4]), H([25, -7]), 9.5, 7.5); // short, broad muzzle
      circle(o, H([2, 14]), 4.8); // ear
    });

    return this.cells(pose, atlas, pitch);
  }

  private cells(pose: TigerPose, atlas: Vec, pitch: number): TigerCell[] {
    const W = this.cols * S;
    const md = this.ctx.getImageData(0, 0, W, this.rows * S).data;
    const sd = this.stripes.getImageData(0, 0, W, this.rows * S).data;
    // how far each spine point has bobbed, to undo it before sampling the drawing
    const bob = pose.spine.map((p, k) => p[1] - SPINE_REST[k][1]);
    const bobAt = (x: number) => {
      const xs = SPINE_REST.map((p) => p[0]);
      if (x <= xs[0]) return bob[0];
      for (let k = 1; k < xs.length; k++) if (x <= xs[k]) return bob[k - 1] + ((bob[k] - bob[k - 1]) * (x - xs[k - 1])) / (xs[k] - xs[k - 1]);
      return bob[bob.length - 1];
    };
    const out: TigerCell[] = [];
    const counts = new Uint8Array(16);
    for (let j = 0; j < this.rows; j++) {
      for (let i = 0; i < this.cols; i++) {
        counts.fill(0);
        let near = 0, far = 0, gx = 0, gy = 0, stripe = 0;
        for (let y = 0; y < S; y++) {
          for (let x = 0; x < S; x++) {
            const k = ((j * S + y) * W + i * S + x) * 4;
            if (md[k + 3] < 128) continue;
            const part = Math.max(1, Math.min(8, Math.round(md[k] / 16))) as Part;
            counts[part]++;
            if (FAR.has(part)) far++;
            else {
              near++;
              gx += x - (S - 1) / 2;
              gy += y - (S - 1) / 2;
              if (sd[k] > 128) stripe++;
            }
          }
        }
        const n = S * S;
        if (near / n >= 0.2) {
          let part = Part.Torso;
          for (let p = 1; p <= 8; p++) if (!FAR.has(p) && counts[p] > counts[part]) part = p;
          const [cx, cy] = this.cm(i, j);
          let ch: string;
          if (near / n < 0.45) {
            // outline: direction of the edge (perpendicular to where the inside is)
            const deg = ((Math.atan2(gy, gx) * 180) / Math.PI + 90 + 360) % 180;
            ch = deg < 22.5 || deg >= 157.5 ? (gy < 0 ? '_' : '-') : deg < 67.5 ? '\\' : deg < 112.5 ? '|' : '/';
          } else if (!SAMPLED.has(part) && stripe / near > 0.4) {
            ch = hash(i, j, 5) < 0.5 ? ':' : ';';
          } else if (SAMPLED.has(part)) {
            let a: string | undefined;
            if (part === Part.Head) {
              const l = rot(sub([cx, cy], atlas), -pitch);
              a = drawn(68 + (l[0] + 2) * 0.667, (12 - l[1]) * 0.71);
            } else {
              const ry = cy - bobAt(cx);
              a = drawn(10 + (cx + 18) * 0.463, 6 + (95 - ry) * 0.676);
            }
            ch = a ?? fur(i, j);
          } else ch = fur(i, j);
          out.push({ i, j, ch, far: false, y: cy });
        } else if (far / n >= 0.3) {
          const h = hash(i, j, 9);
          const ch = far / n < 0.6 ? (h < 0.5 ? '.' : ',') : h < 0.4 ? ':' : h < 0.75 ? ';' : '+';
          out.push({ i, j, ch, far: true, y: this.cm(i, j)[1] });
        }
      }
    }
    return out;
  }
}
