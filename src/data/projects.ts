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

export const PROJECTS: Project[] = [
  {
    slug: 'miffy',
    title: 'Miffy',
    kind: 'Voice Interface Concept',
    year: '[year]',
    status: 'live',
    summary:
      'An exploration of micro interactions between AI and humans that create an innovative, fluid UI for a future forward music discovery and streaming experience.',
    cs: {
      hero: 'Hero: the bubble interface on black, “Miffy: Voice Interface Concept” cover (Frame 91), as a still or a slow loop of the bubbles drifting',
      hook: 'An exploration of micro interactions between AI and humans that create an innovative, fluid UI for a future forward music discovery and streaming experience.',
      facts: [['Role', '[role]'], ['Timeline', '[timeline]'], ['Team', '[team]'], ['Tools', 'Figma (AI), Voiceflow'], ['Type', 'Voice interface, conversational AI']],
      overview: ['~Miffy is a voice assistant for music. You talk to it the way you would ask a friend (“what song is this?”, “make me a playlist from this one”, “is The Weeknd playing near me?”), and the interface answers with floating bubbles instead of lists.'],
      tldr: [
        { k: 'Problem', t: '~Finding new music still means scrolling and searching. Voice assistants can play a song, but they can’t hold a conversation about music.' },
        { k: 'Solution', t: '~A conversational agent that remembers what you asked, paired with a bubble UI that reacts to every turn of the conversation.' },
        { k: 'Outcome', t: '[outcome: e.g. a working Voiceflow agent, the prototype, what testers said]' },
      ],
      heroes: ['Listening state: “Listening . . .” (Frame 71)', 'Your Library and Recent Conversations bubbles (Frame 87)'],
      flow: [
        {
          id: 'context', nav: 'Context',
          heading: '~Music discovery is a conversation, not a search bar.',
          body: ['~Streaming apps are built around search and endless lists. Voice assistants can start a song, but every question is answered on its own: there is no follow-up, no memory of what you just asked, and nothing on screen that shows the assistant is thinking with you.'],
          blocks: [{ t: 'cards', items: [{ k: 'Brief', t: '[the class brief or prompt this was made for]' }, { k: 'Constraint', t: '~Voice first. Every task has to work without touching the screen.' }] }],
        },
        {
          id: 'research', nav: 'Research',
          heading: '~What do people actually ask a music assistant?',
          body: ['~Suggested: a small study to ground the concept. Compare how Siri, Alexa and Spotify’s DJ handle the same three requests, and ask four or five friends to say out loud how they would ask for new music.'],
          blocks: [
            { t: 'images', items: ['Competitive analysis: Siri, Alexa, Google Assistant and Spotify DJ compared on follow-ups, memory, discovery and visual feedback [to make]'] },
            { t: 'cards', items: [{ k: 'Insight', t: '[insight]' }, { k: 'Insight', t: '[insight]' }, { k: 'Insight', t: '[insight]' }] },
          ],
        },
        {
          id: 'conversation', nav: 'Conversation design',
          heading: 'Mapping the paths a conversation can take',
          body: ['I experimented with the AI feature on Figma to generate conversational flows and also learn about how an AI agent delivers responses/outputs based on user prompts.'],
          blocks: [
            { t: 'cards', items: [{ k: 'Path 1', t: 'User asks for the AI to generate a new playlist' }, { k: 'Path 2', t: 'The user ask for song recommendations' }, { k: 'Path 3', t: 'The user ask for information on a specific artist' }] },
            { t: 'images', items: ['Conversation flows (Frame 68)'] },
            { t: 'subhead', text: 'Dialogue tables' },
            { t: 'cards', items: [
              { k: 'User', t: 'Include more songs by the artist currently playing.', b: 'Request is processed and Miffy adds songs to the playlist from the specified artist.' },
              { k: 'Miffy', t: 'Certainly! I’ve updated the playlist based on your request. Is there anything else you would like me to change?', b: 'Previous requests are acknowledged, allowing for a change in language.' },
              { k: 'User', t: 'Can you tell me what locations The Weeknd is playing at?', b: 'Miffy provides the upcoming concerts based on the User’s selection.' },
            ] },
          ],
        },
        {
          id: 'prototyping', nav: 'Prototyping',
          heading: 'Building a real agent to test the conversation',
          body: [
            'Using a tool called Voiceflow I created my own AI agent to simulate interactions between the user and the conversational AI.',
            'Conversation transcripts: I tested the AI’s knowledge and capability to produce answers on different topics by asking it to tell me the names of popular music genres, popular artists in each genre, popular songs by each [artist…]',
          ],
          blocks: [{ t: 'images', items: ['Voiceflow canvas: the agent’s blocks (Frame 86)', 'Transcript excerpts (Frame 86)'] }],
        },
        { bleed: 'Full-bleed: the conversation sequence, from “Hey Miffy, can you play my cleaning playlist?” to “Of course! playing your cleaning playlist...” (Frame 83)' },
        {
          id: 'visual-language', nav: 'Visual language',
          heading: 'Bubbles that breathe with the conversation',
          body: ['~Every response floats in as a bubble. Genres, albums and past conversations cluster together like the conversation itself, then drift apart when you move on.'],
          blocks: [
            { t: 'images', items: ['Moodboard (Frame 1)', 'Genre bubbles: Pop, Jazz, Funk, Latin, Indie'] },
            { t: 'swatches', items: ['#E490AB', '#D1B7FF', '#FDB357', '#FE5731'], caption: 'Final colors' },
          ],
        },
        {
          id: 'final-design', nav: 'Final design',
          heading: '~Ask, listen, discover',
          body: ['~Four moments carry the experience: asking what’s playing, building a playlist from it, getting recommendations, and finding concerts nearby.'],
          blocks: [
            { t: 'images', items: ['Recent Searches: Play Song, Play Full Album (Frame 71)', 'Recommended For You (Frame 91)'], tall: true },
            { t: 'images', items: ['Your Library (Frame 87)', 'Recently Played (Frame 88)', 'Concerts near me (Frame 71)'] },
            { t: 'video', label: 'Prototype video: a full conversation with voice and bubbles [to record]' },
          ],
        },
      ],
    },
  },
  {
    slug: 'camera-ai',
    title: 'Yashica AI',
    kind: '[category]',
    year: '[year]',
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
    slug: 'vehicle-assistant',
    title: 'Kia EV9 HMI Concept',
    kind: 'Interaction Design 1',
    year: '2025',
    status: 'live',
    summary: 'An in-car assistant that notices when a drive is getting stressful and helps the driver stay calm.',
    // hand-built page: src/pages/work/vehicle-assistant.astro
  },
  { slug: 'swarm', title: 'SWARM', kind: 'Coming soon', year: '', status: 'soon', summary: '' },
  { slug: 'zephyr', title: 'Zephyr', kind: 'Coming soon', year: '', status: 'soon', summary: '' },
];
