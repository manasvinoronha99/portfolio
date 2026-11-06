// Water lilies in ASCII. Each lily is drawn as vector shapes on offscreen canvases, then
// converted cell by cell:
//  - pads are line art: outline cells get a direction character that follows the stroke
//    ( - _ | / \ ) and the inside gets a light : . fill
//  - blooms are shaded like the tiger: each petal is a bright filled shape mapped to the
//    density ramp, with thin dark gaps between petals so they read separately
// Shapes follow the reference photos: an irregular notched pad seen in perspective, and a
// rosette bloom of pointed petals in rings (outer ones lie flat, inner ones stand up),
// or a closed pointed bud.

export const RAMP = ' .,:;+*?%S#@';

export interface Glyph {
  dx: number; // cell offset from the pad centre
  dy: number;
  ch: string;
  flower: boolean;
}

export interface LilySpec {
  rx: number; // pad radius in cells
  aspect: number; // pad height / width (perspective)
  kind: 'pad' | 'bloom' | 'bud';
  seed: number;
}

const S = 8; // subsamples per cell
const SIN_E = 0.42; // how much of the water plane we see (view elevation)
const COS_E = 0.9;

function rand(seed: number) {
  let a = (seed * 9301 + 49297) % 233280;
  return () => {
    a = (a * 9301 + 49297) % 233280;
    return a / 233280;
  };
}

interface Shape { path: Path2D; flower: boolean; tone?: number }

function padPath(cx: number, cy: number, rx: number, ry: number, notch: number, gap: number, r: () => number) {
  const p = new Path2D();
  const a1 = r() * 6, a2 = r() * 6;
  p.moveTo(cx, cy);
  const n = 72;
  for (let i = 0; i <= n; i++) {
    const a = notch + gap + (i / n) * (Math.PI * 2 - 2 * gap);
    const k = 1 + 0.035 * Math.sin(3 * a + a1) + 0.025 * Math.sin(5 * a + a2);
    p.lineTo(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k);
  }
  p.closePath();
  return p;
}

// One petal in 3D: base at the centre, pointing along `theta` on the water plane, raised by `elev`.
function petal(cx: number, cy: number, theta: number, elev: number, len: number, wid: number) {
  const fwd = (x: number, y: number, z: number): [number, number] => [cx + x, cy + y * SIN_E - z * COS_E];
  const ux = Math.cos(theta) * Math.cos(elev), uy = Math.sin(theta) * Math.cos(elev), uz = Math.sin(elev);
  const px = -Math.sin(theta), py = Math.cos(theta);
  const b0 = len * 0.06;
  const [bx, by] = fwd(ux * b0, uy * b0, uz * b0);
  const [tx, ty] = fwd(ux * len, uy * len, uz * len);
  const m = len * 0.45;
  const [lx, ly] = fwd(ux * m + px * wid, uy * m + py * wid, uz * m);
  const [qx, qy] = fwd(ux * m - px * wid, uy * m - py * wid, uz * m);
  const p = new Path2D();
  p.moveTo(bx, by);
  p.quadraticCurveTo(lx, ly, tx, ty);
  p.quadraticCurveTo(qx, qy, bx, by);
  p.closePath();
  return { path: p, depth: uy * m }; // + toward the viewer
}

function bloom(cx: number, cy: number, R: number, r: () => number): Shape[] {
  // fewer, broader petals on small blooms so each one still resolves in the grid
  const rings =
    R >= 9
      ? [
          { n: 9, len: R, elev: 0.35, wid: 0.32 },
          { n: 7, len: R * 0.82, elev: 0.85, wid: 0.3 },
          { n: 5, len: R * 0.6, elev: 1.2, wid: 0.3 },
        ]
      : R >= 5.5
        ? [
            { n: 7, len: R, elev: 0.45, wid: 0.36 },
            { n: 5, len: R * 0.75, elev: 1.05, wid: 0.36 },
          ]
        : [{ n: 5, len: R, elev: 0.8, wid: 0.42 }];
  const petals: { path: Path2D; depth: number; tone: number }[] = [];
  rings.forEach((ring, k) => {
    const off = r() * Math.PI * 2 + k * 0.4;
    for (let i = 0; i < ring.n; i++) {
      const th = off + (i / ring.n) * Math.PI * 2 + (r() - 0.5) * 0.15;
      const p = petal(cx, cy, th, ring.elev + (r() - 0.5) * 0.12, ring.len * (0.92 + r() * 0.14), ring.len * ring.wid);
      // neighbouring petals alternate light/shade so each petal reads even at low resolution;
      // front and inner petals catch more light than the ones at the back
      const facing = Math.sin(th) * 0.5 + 0.5;
      const alt = (i + k) % 2 ? 0.22 : 0;
      petals.push({ ...p, tone: 0.72 + 0.16 * facing + (0.1 * k) / rings.length - alt });
    }
  });
  petals.sort((a, b) => a.depth - b.depth); // back petals first
  return petals.map((p) => ({ path: p.path, flower: true, tone: p.tone }));
}

function bud(cx: number, cy: number, R: number, r: () => number): Shape[] {
  const out: { path: Path2D; depth: number }[] = [];
  const off = r() * Math.PI;
  for (let i = 0; i < 4; i++) out.push(petal(cx, cy, off + (i / 4) * Math.PI * 2, 1.25, R, R * 0.34));
  out.push(petal(cx, cy, Math.PI / 2, 1.1, R * 0.85, R * 0.38)); // front sepal
  out.sort((a, b) => a.depth - b.depth);
  return out.map((p, i) => ({ path: p.path, flower: true, tone: 0.68 + i * 0.05 }));
}

/** Build one lily. Returns glyphs relative to the pad centre. */
export function makeLily(spec: LilySpec): Glyph[] {
  const r = rand(spec.seed);
  const rx = spec.rx, ry = rx * spec.aspect;
  const R = spec.kind === 'bloom' ? Math.max(6, rx * 0.85) : Math.max(5, rx * 0.65);
  const above = spec.kind === 'pad' ? 1 : R * 1.1;
  const wCells = Math.ceil(rx * 2.2 + 4);
  const top = Math.ceil(ry + above + 2);
  const hCells = top + Math.ceil(ry + 3);
  const cx = wCells / 2, cy = top;

  const shapes: Shape[] = [];
  const notch = r() * Math.PI * 2;
  shapes.push({ path: padPath(cx, cy, rx, ry, notch, 0.12 + r() * 0.12, r), flower: false });
  // the bloom sits a little behind the pad centre
  if (spec.kind === 'bloom') shapes.push(...bloom(cx + (r() - 0.5) * rx * 0.15, cy - ry * 0.12, R, r));
  if (spec.kind === 'bud') shapes.push(...bud(cx + (r() - 0.5) * rx * 0.3, cy - ry * 0.1, R, r));

  const canvas = () => {
    const c = document.createElement('canvas');
    c.width = wCells * S;
    c.height = hCells * S;
    const o = c.getContext('2d', { willReadFrequently: true })!;
    o.scale(S, S);
    o.lineJoin = 'round';
    o.lineCap = 'round';
    return o;
  };
  // lines: each shape erases what's behind it, then strokes its outline
  const lo = canvas();
  lo.fillStyle = '#fff';
  lo.fillRect(0, 0, wCells, hCells);
  // mask: which cells are inside a shape, and whether the top-most shape there is a petal
  const mo = canvas();
  // tone: petal brightness, with dark gaps along each petal edge
  const to = canvas();
  const gap = R < 7 ? 0.3 : 0.24;
  for (const sh of shapes) {
    lo.fillStyle = '#fff';
    lo.fill(sh.path);
    if (sh.flower) {
      const v = Math.round((sh.tone ?? 0.8) * 255);
      to.fillStyle = `rgb(${v},${v},${v})`;
      to.fill(sh.path);
      to.strokeStyle = 'rgb(20,20,20)';
      to.lineWidth = gap;
      to.stroke(sh.path);
    } else {
      lo.strokeStyle = '#000';
      lo.lineWidth = 0.6;
      lo.stroke(sh.path);
    }
    mo.fillStyle = sh.flower ? '#f00' : '#00f';
    mo.fill(sh.path);
    mo.strokeStyle = mo.fillStyle;
    mo.lineWidth = 0.6;
    mo.stroke(sh.path);
  }

  const W = wCells * S;
  const ld = lo.getImageData(0, 0, W, hCells * S).data;
  const md = mo.getImageData(0, 0, W, hCells * S).data;
  const td = to.getImageData(0, 0, W, hCells * S).data;
  const out: Glyph[] = [];
  for (let gy = 0; gy < hCells; gy++) {
    for (let gx = 0; gx < wCells; gx++) {
      let n = 0, mx = 0, my = 0, sxx = 0, syy = 0, sxy = 0, inside = 0, red = 0, tone = 0, tn = 0;
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const i = ((gy * S + y) * W + gx * S + x) * 4;
          if (md[i + 3] > 128) {
            inside++;
            if (md[i] > md[i + 2]) red++;
          }
          if (td[i + 3] > 128) {
            tone += td[i] / 255;
            tn++;
          }
          if (ld[i] < 110) {
            n++;
            mx += x; my += y;
            sxx += x * x; syy += y * y; sxy += x * y;
          }
        }
      }
      const flower = red > inside / 2;
      const dx = gx - cx + 0.5, dy = gy - cy + 0.5;
      if (flower) {
        if (tn < S * S * 0.3) continue;
        // brightness → ramp (lifted so petals read solid); thin slivers and gaps read dimmer
        const v = Math.pow((tone / tn) * (0.6 + 0.4 * (tn / (S * S))), 0.7);
        if (v > 0.2) out.push({ dx, dy, ch: RAMP[Math.max(3, Math.min(RAMP.length - 1, Math.round(v * (RAMP.length - 1))))], flower });
        continue;
      }
      if (n >= 5) {
        mx /= n; my /= n;
        const cxx = sxx / n - mx * mx, cyy = syy / n - my * my, cxy = sxy / n - mx * my;
        const spread = Math.sqrt((cxx - cyy) ** 2 + 4 * cxy * cxy) / (cxx + cyy + 1e-6); // 1 = a clean line
        const deg = (0.5 * Math.atan2(2 * cxy, cxx - cyy) * 180) / Math.PI; // y points down
        let ch: string;
        if (spread < 0.35) ch = '+'; // corners of the notch
        else if (Math.abs(deg) < 22) ch = my > S * 0.62 ? '_' : '-';
        else if (Math.abs(deg) > 68) ch = '|';
        else ch = deg < 0 ? '/' : '\\';
        out.push({ dx, dy, ch, flower });
      } else if (inside > S * S * 0.45) {
        out.push({ dx, dy, ch: (gx + gy) % 2 ? ':' : '.', flower });
      }
    }
  }
  return out;
}
