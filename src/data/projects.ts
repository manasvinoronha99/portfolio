// The work shown on the landing grid and the case study pages.
// Copy comes from Manasvi's own project files (Figma "Case Studies" page). Two kinds of
// stand-in text, styled differently on the page until they're replaced:
//   "~…"  a draft I suggested to fill a gap (shown as plain text)
//   "[…]" information only Manasvi has (shown in grey)
// Image blocks are labelled with the Figma frame they should come from.

export interface Card { k?: string; t: string; b?: string }
export type Block =
  | { t: 'cards'; cols?: number; items: Card[] }
  | { t: 'stats'; items: { n: string; h: string; c: string }[] }
  | { t: 'images'; items: string[]; tall?: boolean }
  | { t: 'video'; label: string }
  | { t: 'quote'; text: string }
  | { t: 'swatches'; items: string[]; caption?: string }
  | { t: 'subhead'; text: string }
  | { t: 'caption'; text: string };

export interface Section { id: string; nav: string; heading?: string; body?: string[]; blocks?: Block[] }
export type Flow = Section | { bleed: string };

export interface CaseStudy {
  hero: string;
  hook: string;
  facts: [string, string][];
  overview: string[];
  tldr: Card[];
  heroes: string[];
  flow: Flow[];
}

export interface Project {
  slug: string;
  title: string;
  kind: string; // discipline / type, shown in the tile's chips
  year: string;
  status: 'live' | 'soon';
  summary: string;
  cs?: CaseStudy;
}

export const isSection = (f: Flow): f is Section => 'id' in f;

// in the order the work grid reads, left to right; each case study's "Next project" follows it
export const PROJECTS: Project[] = [
  {
    slug: 'swarm',
    title: 'SWARM',
    kind: 'Smart Manufacturing System',
    year: '2026',
    status: 'live',
    summary: 'A smart manufacturing system for sustainable boating.',
    // hand-built page: src/pages/work/swarm.astro
  },
  {
    slug: 'vehicle-assistant',
    title: 'Kia EV9 HMI Concept',
    kind: 'Interaction Design 1',
    year: '2025',
    status: 'live',
    summary: 'An in-car assistant that notices when a drive is getting stressful and helps the driver stay calm.',
    // hand-built page: src/pages/work/vehicle-assistant.astro
  },
  {
    slug: 'zephyr',
    title: 'Zephyr',
    kind: 'AR Sailing Guidance',
    year: '2026',
    status: 'live',
    summary: 'AR glasses that help new sailors learn to sail and stay safe while they do it.',
    // hand-built page: src/pages/work/zephyr.astro
  },
  {
    slug: 'camera-ai',
    title: 'Yashica AI',
    kind: 'Interaction Design 2',
    year: '2025',
    status: 'live',
    summary:
      'Supporting users in taking film photos that align with their artistic vision and give them the most clear visuals once developing the film.',
    // hand-built page: src/pages/work/camera-ai.astro
  },
  {
    slug: 'lookup',
    title: 'LookUP',
    kind: 'UI/UX Design Concept',
    year: '2024',
    status: 'live',
    summary:
      'Designing a way to leverage existing technology and human habits and transform them to give more positive impacts on the health.',
    // hand-built page: src/pages/work/lookup.astro
  },
  {
    slug: 'miffy',
    title: 'Miffy VUI Concept',
    kind: 'Voice Interface Concept',
    year: '2025',
    status: 'live',
    summary:
      'An exploration of micro interactions between AI and humans that create an innovative, fluid UI for a future forward music discovery and streaming experience.',
    // hand-built page: src/pages/work/miffy.astro
  },
];
