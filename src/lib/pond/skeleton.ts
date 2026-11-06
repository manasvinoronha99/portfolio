// A 2D skeletal tiger in side view, animated procedurally over a normalized gait cycle.
// Units are centimetres, x forward (the tiger faces +x), y up, ground at y = 0.
// Posed relative to the body: the caller moves the body forward by `stride` per cycle, which
// is exactly what keeps planted paws fixed on the ground.
//
// Bones (approximate adult tiger proportions):
//   spine    sacrum → lumbar → thoracic → withers (4 points, 3 segments)
//   neck     withers → mid-neck → atlas;  head  atlas → nose (+ jaw)
//   tail     5 segments hanging in a low J, following the hips with a delay
//   front    scapula top → shoulder → elbow → wrist → toe  (elbow points back)
//   hind     pelvis → hip → stifle → hock → toe            (stifle points forward)
// Feet are digitigrade: the last segment (metacarpus / metatarsus + paw) is posed by angle,
// and the upper two bones are solved with 2-bone IK to reach it.

export type Vec = [number, number];
export type LegId = 'LH' | 'LF' | 'RH' | 'RF';

export interface GaitParams {
  stride: number; // cm the body travels per cycle
  duty: number; // fraction of the cycle each paw is on the ground
  liftFront: number; // toe clearance during swing, cm
  liftHind: number;
  bob: number; // vertical body bob, cm
  headCounter: number; // 0 = head rides the bob, 1 = head held still, >1 = moves against it
  tailLag: number; // cycle delay per tail segment
  crouch: number; // 0 = upright walk, 1 = low stalk
}

// Tuned in the /rig debug view.
export const DEFAULT_GAIT: GaitParams = {
  stride: 70,
  duty: 0.56,
  liftFront: 10,
  liftHind: 9,
  bob: 1.1,
  headCounter: 1.2,
  tailLag: 0.08,
  crouch: 0.25,
};
export const CYCLE_TIME = 1.6 / 1.35; // seconds per gait cycle (the 1.35× speed picked in /rig)

// Lateral-sequence walk: LH, LF, RH, RF, a quarter cycle apart. The tiger faces right, so we
// see its right side: the R legs are near, the L legs far.
export const LEGS: { id: LegId; front: boolean; near: boolean; offset: number }[] = [
  { id: 'LH', front: false, near: false, offset: 0 },
  { id: 'LF', front: true, near: false, offset: 0.25 },
  { id: 'RH', front: false, near: true, offset: 0.5 },
  { id: 'RF', front: true, near: true, offset: 0.75 },
];

// rest skeleton
const SACRUM: Vec = [0, 88];
export const SPINE_REST: Vec[] = [SACRUM, [32, 91], [64, 91], [96, 93]];
const HIP_FROM_SACRUM: Vec = [3, -9];
const SCAPULA: Vec = [6, -27]; // scapula top (at the withers) → shoulder joint
const FRONT = { upper: 28, lower: 31, foot: 12, neutral: 4, touch: 5, lift: 25, fold: -85 }; // humerus, radius, metacarpus+paw; foot angles in degrees
const HIND = { upper: 30, lower: 32, foot: 26, neutral: 12, touch: 15, lift: 30, fold: -12 }; // femur, tibia, metatarsus+paw
const NECK_BASE: Vec = [6, -2]; // from the withers
export const ATLAS_REST: Vec = [126, 74]; // head carried low, below the line of the back
export const NOSE: Vec = [31, -11]; // from the atlas
const JAW: Vec = [10, -13];
const TAIL_SEG = 17;
const TAIL_REST = [196, 214, 232, 240, 222]; // segment directions, degrees (180 = straight back): low, tip curling out
const TAIL_SWAY = [2, 3.5, 5, 7, 10]; // degrees

const rad = (d: number) => (d * Math.PI) / 180;
const frac = (x: number) => x - Math.floor(x);
const smooth = (x: number) => x * x * (3 - 2 * x);
const easeInOut = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]];
const rot = (v: Vec, a: number): Vec => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
const polar = (len: number, deg: number): Vec => [len * Math.cos(rad(deg)), len * Math.sin(rad(deg))];

export interface LegPose {
  id: LegId;
  front: boolean;
  near: boolean;
  joints: Vec[]; // girdle anchor, shoulder|hip, elbow|stifle, wrist|hock, toe
  stance: boolean;
  phase: number; // 0 = touch-down, `duty` = lift-off
  overreach: number; // cm the IK target was out of reach (0 when the pose is valid)
}

export interface TigerPose {
  spine: Vec[];
  neck: Vec[];
  head: Vec[]; // atlas, nose, jaw
  tail: Vec[];
  legs: LegPose[];
}

// 2-bone IK: the middle joint for a chain from `a` to `c`. bend +1 swings the joint forward
// (stifle), -1 backward (elbow). Returns the joint, where the chain really ends, and how far
// short of the target it fell.
export function ik(a: Vec, c: Vec, l1: number, l2: number, bend: 1 | -1): { mid: Vec; end: Vec; short: number } {
  const dx = c[0] - a[0], dy = c[1] - a[1];
  const want = Math.hypot(dx, dy);
  const d = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, want));
  const ang = Math.atan2(dy, dx);
  const alpha = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const mid = add(a, [l1 * Math.cos(ang + bend * alpha), l1 * Math.sin(ang + bend * alpha)]);
  const k = Math.atan2(c[1] - mid[1], c[0] - mid[0]);
  return { mid, end: add(mid, [l2 * Math.cos(k), l2 * Math.sin(k)]), short: Math.max(0, want - d) };
}

// Where a paw is, relative to its girdle's rest x, at leg phase p: planted and sliding back
// (relative to the body) during stance, lifted and arced forward during swing. Also the foot
// angle (degrees from vertical, + = toe ahead of the wrist/hock): during stance the heel lifts
// as the leg goes back; in swing the paw folds back, then reaches forward to land.
function paw(p: number, g: GaitParams, leg: typeof FRONT, lift: number) {
  const half = (g.stride * g.duty) / 2;
  if (p < g.duty) {
    const q = p / g.duty;
    return { x: leg.neutral + half - 2 * half * q, y: 0, foot: lerp(leg.touch, leg.lift, q), q };
  }
  const q = (p - g.duty) / (1 - g.duty);
  const foot = q < 0.4 ? lerp(leg.lift, leg.fold, smooth(q / 0.4)) : lerp(leg.fold, leg.touch, smooth((q - 0.4) / 0.6));
  return { x: leg.neutral - half + 2 * half * easeInOut(q), y: lift * Math.sin(Math.PI * Math.pow(q, 0.8)), foot, q };
}

/** Pose the tiger at gait-cycle time t (any real number; one cycle per unit). */
export function poseSkeleton(t: number, g: GaitParams = DEFAULT_GAIT): TigerPose {
  // each girdle rises twice per cycle as weight passes over its legs; the two are half a
  // bump apart, so the back gently pitches as well as bobbing
  const low = -g.crouch * 9;
  const hipBob = (tt: number) => low + g.bob * Math.cos(4 * Math.PI * (tt - 0.1));
  const shBob = (tt: number) => low * 1.2 + g.bob * Math.cos(4 * Math.PI * (tt - 0.35));
  const hb = hipBob(t), sb = shBob(t);
  const spine = SPINE_REST.map((p) => add(p, [0, lerp(hb, sb, p[0] / SPINE_REST[3][0]) + Math.sin((Math.PI * p[0]) / 96) * -0.6 * g.crouch]));
  const withers = spine[3];

  const legs: LegPose[] = LEGS.map((l) => {
    const p = frac(t - l.offset);
    const spec = l.front ? FRONT : HIND;
    const pw = paw(p, g, spec, l.front ? g.liftFront : g.liftHind);
    const stance = p < g.duty;
    // far legs attach a touch higher and further back, so the pairs don't sit exactly on top
    // of each other
    const shift: Vec = l.near ? [0, 0] : [-2, 1.5];
    let anchor: Vec, prox: Vec, restX: number;
    if (l.front) {
      // the scapula swings with the leg, and its top rides up while the leg carries weight
      // (the shoulder-blade roll of a stalking cat)
      const swing = (pw.x - spec.neutral) / ((g.stride * g.duty) / 2);
      const top = add(add(withers, shift), [0, stance ? 2.2 * Math.sin(Math.PI * pw.q) * (0.5 + g.crouch) : 0]);
      anchor = top;
      prox = add(top, rot(SCAPULA, rad(12 * swing)));
      restX = SPINE_REST[3][0] + SCAPULA[0];
    } else {
      anchor = add(spine[0], shift);
      prox = add(anchor, HIP_FROM_SACRUM);
      restX = SACRUM[0] + HIP_FROM_SACRUM[0];
    }
    const toe: Vec = [restX + shift[0] + pw.x, pw.y];
    const foot = rad(pw.foot);
    const distal: Vec = [toe[0] - spec.foot * Math.sin(foot), toe[1] + spec.foot * Math.cos(foot)];
    const s = ik(prox, distal, spec.upper, spec.lower, l.front ? -1 : 1);
    const footDir = Math.atan2(toe[1] - distal[1], toe[0] - distal[0]);
    const realToe: Vec = add(s.end, [spec.foot * Math.cos(footDir), spec.foot * Math.sin(footDir)]);
    return { id: l.id, front: l.front, near: l.near, joints: [anchor, prox, s.mid, s.end, realToe], stance, phase: p, overreach: s.short };
  });

  // neck and head: the head moves against the bob, so it reads level and locked on
  const atlas = add(ATLAS_REST, [0, sb * (1 - g.headCounter) + low * 0.5]);
  const base = add(withers, NECK_BASE);
  const neckMid: Vec = [(base[0] + atlas[0]) / 2, (base[1] + atlas[1]) / 2 + 2.5];
  const pitch = rad(-2 * (sb - low * 1.2) * (g.headCounter - 1)); // a small nod against the bob
  const head = [atlas, add(atlas, rot(NOSE, pitch)), add(atlas, rot(JAW, pitch))];

  // tail: each segment swings with the gait and follows the hips' bob, a little later than
  // the segment before it
  const tail: Vec[] = [add(spine[0], [-3, -1])];
  TAIL_REST.forEach((a, i) => {
    const lag = g.tailLag * (i + 1);
    const deg = a + TAIL_SWAY[i] * Math.sin(2 * Math.PI * (t - lag)) - 2.2 * (hipBob(t - lag) - low) * (i + 1) * 0.5;
    tail.push(add(tail[i], polar(TAIL_SEG, deg)));
  });

  return { spine, neck: [base, neckMid, atlas], head, tail, legs };
}

/** Stance intervals of each leg within one cycle, for a gait diagram. */
export function stanceBars(g: GaitParams = DEFAULT_GAIT) {
  return LEGS.map((l) => ({ id: l.id, start: l.offset, end: l.offset + g.duty }));
}
