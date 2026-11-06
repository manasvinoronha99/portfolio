// Water lilies as ASCII line art. Each lily is drawn as vector shapes (perspective pad +
// side-view bloom) on offscreen canvases, then converted cell by cell:
//  - outline cells get a direction character that follows the stroke ( - _ | / \ )
//  - inside cells get a light fill ( . for petals, : for the pad )
// Line-art ASCII stays readable at small sizes where density shading turns into blobs.

export const RAMP = ' .,:;+*?%S#@';

export interface Glyph {
  dx: number; // cell offset from the pad centre
  dy: number;
  ch: string;
  flower: boolean;
}

const S = 8; // subsamples per cell

function rand(seed: number) {
  let a = seed * 9301 + 49297;
  return () => {
    a = (a * 9301 + 49297) % 233280;
    return a / 233280;
  };
}

interface Shape { path: Path2D; fill: number; flower: boolean }

function petalPath(bx: number, by: number, angle: number, len: number, wid: number) {
  const dx = Math.sin(angle), dy = -Math.cos(angle);
  const px = Math.cos(angle), py = Math.sin(angle);
  const tx = bx + dx * len, ty = by + dy * len;
  const mx = bx + dx * len * 0.42, my = by + dy * len * 0.42;
  const p = new Path2D();
  p.moveTo(bx, by);
  p.quadraticCurveTo(mx + px * wid, my + py * wid, tx, ty);
  p.quadraticCurveTo(mx - px * wid, my - py * wid, bx, by);
  p.closePath();
  return p;
}

function padShapes(cx: number, cy: number, rx: number, ry: number, notch: number): Shape {
  const path = new Path2D();
  path.moveTo(cx, cy);
  path.ellipse(cx, cy, rx, ry, 0, notch + 0.22, notch - 0.22 + Math.PI * 2);
  path.closePath();
  return { path, fill: 0.3, flower: false };
}

function bloomShapes(bx: number, by: number, L: number, r: () => number): Shape[] {
  const W = L * 0.34;
  const out: Shape[] = [];
  const add = (a: number, len: number, w: number, y = 0) => out.push({ path: petalPath(bx, by + y, a, len, w), fill: 0.1, flower: true });
  for (const a of [-0.62, 0.62]) add(a + (r() - 0.5) * 0.08, L * 0.92, W); // back pair
  add(0, L * 1.05, W * 0.9, -L * 0.03); // tall centre
  for (const a of [-1.25, 1.25]) add(a + (r() - 0.5) * 0.08, L * 0.7, W, L * 0.06); // spreading sides
  for (const a of [-0.3, 0.3]) add(a, L * 0.6, W * 1.05, L * 0.12); // front pair
  return out;
}

/** Build one lily: pad radius `rx` in cells, optional bloom. Returns glyphs relative to the pad centre. */
export function makeLily(rx: number, bloom: boolean, seed: number): Glyph[] {
  const r = rand(seed);
  const ry = rx * 0.34;
  const L = rx * 0.72;
  const wCells = Math.ceil(rx * 2 + 4);
  const top = Math.ceil(ry + (bloom ? L + 2 : 2));
  const hCells = top + Math.ceil(ry + 2);
  const cx = wCells / 2, cy = top;
  const notch = Math.PI / 2 + (r() - 0.5) * 1.4; // notch faces the viewer
  const shapes: Shape[] = [padShapes(cx, cy, rx, ry, notch)];
  if (bloom) shapes.push(...bloomShapes(cx, cy - ry * 0.2, L, rand(seed + 7)));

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
  for (const sh of shapes) {
    lo.fillStyle = '#fff';
    lo.fill(sh.path);
    lo.strokeStyle = '#000';
    lo.lineWidth = 0.55;
    lo.stroke(sh.path);
    mo.fillStyle = sh.flower ? '#f00' : '#00f';
    mo.fill(sh.path);
    mo.strokeStyle = mo.fillStyle;
    mo.lineWidth = 0.55;
    mo.stroke(sh.path);
  }

  const W = wCells * S;
  const ld = lo.getImageData(0, 0, W, hCells * S).data;
  const md = mo.getImageData(0, 0, W, hCells * S).data;
  const out: Glyph[] = [];
  for (let gy = 0; gy < hCells; gy++) {
    for (let gx = 0; gx < wCells; gx++) {
      let n = 0, mx = 0, my = 0, sxx = 0, syy = 0, sxy = 0, inside = 0, red = 0;
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const i = ((gy * S + y) * W + gx * S + x) * 4;
          if (md[i + 3] > 128) {
            inside++;
            if (md[i] > md[i + 2]) red++;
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
      if (n >= 5) {
        mx /= n; my /= n;
        const cxx = sxx / n - mx * mx, cyy = syy / n - my * my, cxy = sxy / n - mx * my;
        const spread = Math.sqrt((cxx - cyy) ** 2 + 4 * cxy * cxy) / (cxx + cyy + 1e-6); // 1 = a clean line
        const deg = (0.5 * Math.atan2(2 * cxy, cxx - cyy) * 180) / Math.PI; // y points down
        let ch: string;
        if (spread < 0.35) ch = n > 30 ? '@' : '*'; // junction / tip
        else if (Math.abs(deg) < 22) ch = my > S * 0.62 ? '_' : '-';
        else if (Math.abs(deg) > 68) ch = '|';
        else ch = deg < 0 ? '/' : '\\';
        out.push({ dx, dy, ch, flower });
      } else if (inside > S * S * 0.45) {
        out.push({ dx, dy, ch: flower ? '.' : (gx + gy) % 2 ? ':' : '.', flower });
      }
    }
  }
  return out;
}
