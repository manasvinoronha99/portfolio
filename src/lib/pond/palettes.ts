// Colorways from the Figma LP set. Each layer is [color, alpha].
export type Layer = 'water' | 'ripple' | 'pad' | 'flower' | 'tiger' | 'under' | 'name' | 'sub' | 'ghostA' | 'ghostB';

export interface Palette {
  bg: string;
  ink: string; // DOM text drawn over the pond (nav, cue, buttons)
  layers: Record<Layer, [string, number]>;
}

export const PALETTES = {
  // A · Red pond — light glyphs on a saturated field (high contrast, like the cross-stitch ref)
  red: {
    bg: '#C42B1C',
    ink: '#FFF1E6',
    layers: {
      water: ['#FFE3D6', 0.32],
      ripple: ['#FFF1E6', 0.85],
      pad: ['#FFE3D6', 0.8],
      flower: ['#FFFFFF', 1],
      tiger: ['#FFF4EC', 1],
      under: ['#FFE3D6', 0.42],
      name: ['#FFF8F2', 1],
      sub: ['#FFF1E6', 1],
      ghostA: ['#120302', 0.85],
      ghostB: ['#FF9C86', 0.9],
    },
  },
  // A2 · Ember — glowing coral glyphs on near-black maroon (like the lily ref)
  ember: {
    bg: '#1E0503',
    ink: '#FF6A52',
    layers: {
      water: ['#FF5A42', 0.3],
      ripple: ['#FF6A52', 0.85],
      pad: ['#E8432E', 0.85],
      flower: ['#FF8A72', 1],
      tiger: ['#FF6A52', 1],
      under: ['#FF5A42', 0.4],
      name: ['#FF735C', 1],
      sub: ['#FF6A52', 1],
      ghostA: ['#FFE6DC', 0.9],
      ghostB: ['#8A1A0C', 0.9],
    },
  },
  // B · Painted pond
  painted: {
    bg: '#2E3A2C',
    ink: '#F1E8D6',
    layers: {
      water: ['#8FA487', 0.4],
      ripple: ['#A9BFA0', 0.8],
      pad: ['#7E9670', 1],
      flower: ['#EBA9BC', 1],
      tiger: ['#E08A3C', 1],
      under: ['#E08A3C', 0.35],
      name: ['#F1E8D6', 1],
      sub: ['#F1E8D6', 1],
      ghostA: ['#EBA9BC', 0.9],
      ghostB: ['#E08A3C', 0.8],
    },
  },
  // C · Paper pond
  paper: {
    bg: '#F2F2EF',
    ink: '#111111',
    layers: {
      water: ['#9A9A94', 0.6],
      ripple: ['#8A8A85', 1],
      pad: ['#B9B9B4', 1],
      flower: ['#C8352B', 1],
      tiger: ['#111111', 1],
      under: ['#111111', 0.3],
      name: ['#111111', 1],
      sub: ['#111111', 1],
      ghostA: ['#C8352B', 0.9],
      ghostB: ['#9A9A94', 0.8],
    },
  },
} satisfies Record<string, Palette>;

export type PaletteName = keyof typeof PALETTES;
