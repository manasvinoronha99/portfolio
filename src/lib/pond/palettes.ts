// Colorways from the Figma LP set. Each layer is [color, alpha].
export type Layer = 'water' | 'ripple' | 'pad' | 'flower' | 'tiger' | 'under' | 'name' | 'sub' | 'ghostA' | 'ghostB';

export interface Palette {
  bg: string;
  ink: string; // DOM text drawn over the pond (nav, cue, buttons)
  layers: Record<Layer, [string, number]>;
}

export const PALETTES = {
  // A · Red pond
  red: {
    bg: '#D42A1F',
    ink: '#0A0A0A',
    layers: {
      water: ['#0A0A0A', 0.28],
      ripple: ['#0A0A0A', 0.85],
      pad: ['#0A0A0A', 0.8],
      flower: ['#0A0A0A', 1],
      tiger: ['#0A0A0A', 1],
      under: ['#0A0A0A', 0.45],
      name: ['#0A0A0A', 1],
      sub: ['#0A0A0A', 1],
      ghostA: ['#F2F2EF', 0.95],
      ghostB: ['#4A0804', 0.9],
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
