// The work shown on the landing grid and the case study pages.
// Copy comes from Manasvi's own project files (Figma "Case Studies" page); anything not in
// those files stays a [bracketed] placeholder.

export type TileKind = 'orbs' | 'breath' | 'phones' | 'lens' | 'ascii';

export interface Project {
  slug: string;
  title: string;
  kind: string; // discipline / type, shown under the tile
  year: string;
  status: 'live' | 'soon';
  tile: TileKind;
  summary: string;
  timeline?: string;
  sections?: { heading: string; body: string }[];
}

export const PROJECTS: Project[] = [
  {
    slug: 'miffy',
    title: 'Miffy',
    kind: 'Voice Interface Concept',
    year: '[year]',
    status: 'live',
    tile: 'orbs',
    summary:
      'An exploration of micro interactions between AI and humans that create an innovative, fluid UI for a future forward music discovery and streaming experience.',
  },
  {
    slug: 'camera-ai',
    title: 'Camera AI Chat Assistant',
    kind: '[category]',
    year: '[year]',
    status: 'live',
    tile: 'lens',
    summary:
      'Supporting users in taking film photos that align with their artistic vision and give them the most clear visuals once developing the film.',
    sections: [
      {
        heading: 'Keyword: Atmospheric Precision',
        body: 'The practice of capturing and conveying the pervading tone or mood of a place, situation, or work of art with extremely high, verifiable exactness, detail, and consistency.',
      },
      {
        heading: 'Principles',
        body: 'Visual clarity through simplistic design. Balance between feeling and fact. Continuity of atmosphere.',
      },
    ],
  },
  {
    slug: 'lookup',
    title: 'LookUP',
    kind: 'UI/UX Design Concept',
    year: '2024',
    status: 'live',
    tile: 'phones',
    timeline: 'October 2024 – December 2024',
    summary:
      'Designing a way to leverage existing technology and human habits and transform them to give more positive impacts on the health.',
    sections: [
      {
        heading: 'Project Brief',
        body: 'The huge increase in short-form media consumption across social media platforms is having significant impacts on the mental and physical health of adolescents. The diagnoses of chronic and mental health disorders is becoming more prevalent in younger children, and one of the biggest ways to fix this is to regulate problematic social media use (SMU) for the younger generations. In a new technological era, its guaranteed that younger generations will spend most of their time on the screen, which is why this project provides a solution in which technology is leveraged to bring people closer to the outside world and combat the negative mental health impacts of traditional social media.',
      },
      {
        heading: 'Problems',
        body: 'Traditional social media has significant impact on the mental/physical health of adolescents, which is subsequently causing younger generations to be out of touch with the world around them.',
      },
      {
        heading: 'Goals',
        body: 'Designing a way to leverage existing technology and human habits and transform them to give more positive impacts on the health.',
      },
    ],
  },
  {
    slug: 'vehicle-assistant',
    title: 'Emotionally Intelligent Vehicle Assistant',
    kind: 'Interaction Design 1',
    year: '2025',
    status: 'live',
    tile: 'breath',
    summary: '[one-line summary]',
  },
  { slug: 'swarm', title: 'SWARM', kind: 'Coming soon', year: '', status: 'soon', tile: 'ascii', summary: '' },
  { slug: 'zephyr', title: 'Zephyr', kind: 'Coming soon', year: '', status: 'soon', tile: 'ascii', summary: '' },
];
