// The work shown on the landing grid and the case study pages.
// Copy comes from Manasvi's own project files (Figma "Case Studies" page). Two kinds of
// stand-in text, styled differently on the page until they're replaced:
//   "~…"  a draft I suggested to fill a gap (shown in gold)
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
        {
          id: 'reflection', nav: 'Reflection',
          heading: '[What I learned]',
          body: [
            '[Reflection: what worked, what you would test next, and what designing for voice taught you. Three short paragraphs.]',
            '~Next, I would test the Voiceflow agent with listeners, handle interruptions (“actually, something more upbeat”), and design how Miffy says it isn’t sure.',
          ],
        },
      ],
    },
  },
  {
    slug: 'camera-ai',
    title: 'Camera AI Chat Assistant',
    kind: '[category]',
    year: '[year]',
    status: 'live',
    summary:
      'Supporting users in taking film photos that align with their artistic vision and give them the most clear visuals once developing the film.',
    cs: {
      hero: 'Hero: the navy line-art Yashica Electro 35 GSN beside the final chat, “Let’s Shoot!” (WK11), or the lens illustration on #F9F9F9',
      hook: 'Supporting users in taking film photos that align with their artistic vision and give them the most clear visuals once developing the film.',
      facts: [['Role', '[role]'], ['Timeline', '[timeline]'], ['Course', '[course]'], ['Tools', '[tools]'], ['Type', 'AI agent, brand and UI']],
      overview: ['~An AI assistant built around one camera, the Yashica Electro 35 GSN. It teaches the technical side (light, shutter, aperture, the camera’s warning lights) while keeping the reason you shoot film in view: capturing the feeling, not just the facts.'],
      tldr: [
        { k: 'Agent goal', t: 'Technical: training the user to “see in bokeh.” Non-technical: storytelling, capturing the feeling over the facts.' },
        { k: 'Keyword', t: 'Atmospheric Precision' },
        { k: 'Principles', t: 'Visual clarity through simplistic design. Balance between feeling and fact. Continuity of atmosphere.' },
      ],
      heroes: ['Chat after use, a ten minute session (WK11)', 'Multi-media shared in chat: a photo breakdown (WK11)'],
      flow: [
        {
          id: 'object', nav: 'The object',
          heading: 'Yashica Electro 35 GSN',
          body: ['~A 1970s rangefinder with an f/1.7 lens and an aperture-priority meter that picks the shutter speed for you, plus two warning lights that most new owners don’t understand. The assistant is designed around those exact moments of confusion.'],
          blocks: [{ t: 'images', items: ['The camera (Object board)', 'Top plate line illustration'] }],
        },
        {
          id: 'brand', nav: 'Brand research',
          heading: 'Understanding the brand before designing for it',
          body: ['~Before any interface, I studied Yashica as a brand: what it stands for, who still shoots with it, and how it looks.'],
          blocks: [
            { t: 'cards', cols: 3, items: [{ k: 'A', t: 'Brand’s core mission, values, and history' }, { k: 'B', t: 'Target audience and customers' }, { k: 'C', t: 'Visual identity' }, { k: 'D', t: 'Brand personality' }, { k: 'E', t: 'Three keywords and emotions' }, { k: 'F', t: 'Six top competitors and a SWOT analysis' }] },
            { t: 'caption', text: 'Brand research boards: show two or three as images and the rest as a carousel.' },
          ],
        },
        {
          id: 'keywords', nav: 'Keywords',
          heading: 'Atmosphere and technical precision become atmospheric precision',
          blocks: [
            { t: 'cards', items: [
              { k: 'Keyword', t: 'Atmosphere', b: 'The pervading tone or mood of a place, situation, or work of art.' },
              { k: 'Keyword', t: 'Technical Precision', b: 'Performing tasks or making measurements with extremely high, verifiable exactness, detail, and consistency.' },
              { k: 'Keyword', t: 'Moody', b: 'Giving an impression of melancholy or mystery.' },
            ] },
            { t: 'quote', text: 'Atmospheric Precision: the practice of capturing and conveying the pervading tone or mood of a place, situation, or work of art with extremely high, verifiable exactness, detail, and consistency.' },
            { t: 'images', items: ['Keyword collage 1', 'Keyword collage 2', 'Keyword collage 3'] },
          ],
        },
        {
          id: 'studies', nav: 'Visual studies',
          heading: 'Testing the keyword through type, scale, image and shape',
          body: ['~Each study asked the same question with a different tool: what does atmospheric precision look like?'],
          blocks: [
            { t: 'cards', items: [{ k: 'Study', t: 'Meaning and type' }, { k: 'Study', t: 'Scale and type' }, { k: 'Study', t: 'Image and type' }, { k: 'Study', t: 'Shape and type' }] },
            { t: 'images', items: ['Type studies', 'Shape studies'] },
            { t: 'images', items: ['Grid studies: modular, column, manuscript', 'Composition studies: symmetrical, asymmetrical, radial, open and closed, static and dynamic'] },
          ],
        },
        {
          id: 'concepts', nav: 'Agent concepts',
          heading: 'Three personalities for the same agent',
          body: ['~I wrote each agent concept as a short conversation to hear how it would talk to someone holding the camera.'],
          blocks: [
            { t: 'images', items: ['Agent concept 1 and conversation sample', 'Agent concept 2 and conversation sample', 'Agent concept 3 and conversation sample'] },
            { t: 'images', items: ['UI concept 1 sketch', 'UI concept 2 sketch', 'UI concept 3 sketch'] },
            { t: 'cards', items: [{ k: 'Chosen direction', t: '[which concept moved forward, and why]' }] },
          ],
        },
        {
          id: 'structure', nav: 'Structure',
          heading: 'What the assistant needs to hold',
          blocks: [
            { t: 'cards', items: [
              { k: 'Homepage', t: 'New Chat, Suggested Topics, Film Techniques/Tips', b: 'Resume Session, Camera Specs' },
              { k: 'Chat interface', t: 'User Message Input, Chatbot Response, Media Attachments', b: 'Ask About This Photo, Back to Chat' },
              { k: 'History and uploads', t: 'Past Chats List, All Uploads, Filter by Roll/Date', b: 'Single Photo View, EXIF/Shot Notes' },
            ] },
            { t: 'images', items: ['Site map: Homepage, Chat Interface, History (WK8)'] },
            { t: 'caption', text: 'Manuscript and column grid' },
          ],
        },
        { bleed: 'Full-bleed: the photo breakdown conversation, “Shot this last night. The streetlights came out really bright…” (WK11)' },
        {
          id: 'iterations', nav: 'Iterations',
          heading: 'From an empty chat to a ten minute session',
          body: ['~I designed every screen in three states (first open, mid-conversation, and with photos shared) so the layout holds up as the conversation grows.'],
          blocks: [
            { t: 'images', items: ['First chat (empty): “Let’s Shoot!”', 'Chat after use, a ten minute session', 'Multi-media shared in chat'], tall: true },
            { t: 'images', items: ['Chat history: Recents such as “The weight of available light” and “f/1.7 in low light”', 'Suggested chats, discovery and browsing'] },
            { t: 'cards', items: [
              { k: 'User', t: 'I keep hearing about "half-pressing" the shutter. Does that actually matter on the GSN, or is it just a habit from digital cameras?' },
              { k: 'Assistant', t: 'It matters quite a bit here. The half-press is where the GSN does its thinking: the CdS meter reads the scene, the aperture-priority system selects a shutter speed…' },
            ] },
            { t: 'caption', text: 'WK7 to WK12: one before and after pair per round, with a line on what changed.' },
          ],
        },
        {
          id: 'design-system', nav: 'Design system',
          heading: 'A system that feels like the camera',
          blocks: [
            { t: 'swatches', items: ['#2A356F', '#EE1C26', '#F9F9F9', '#FCFDFF'], caption: 'Primary, secondary, background, surface' },
            { t: 'images', items: ['Type specimens', 'Icons: primary pressed, secondary unpressed', 'Grid: 4 columns, 5 rows, 20px margins, 20px gutter'] },
            { t: 'images', items: ['Components: primary visual, chat box, discovery cards', 'Discovery card: “How do I get my film developed without losing the shadows?”'] },
          ],
        },
        {
          id: 'reflection', nav: 'Reflection',
          heading: '[What I learned]',
          body: [
            '[Reflection: designing a brand-led AI agent, what the keyword process gave you, and what you would test next.]',
            '~Next, I would test the assistant with people shooting their first roll, and let it read a photo’s EXIF and shot notes to explain what happened.',
          ],
        },
      ],
    },
  },
  {
    slug: 'lookup',
    title: 'LookUP',
    kind: 'UI/UX Design Concept',
    year: '2024',
    status: 'live',
    summary:
      'Designing a way to leverage existing technology and human habits and transform them to give more positive impacts on the health.',
    cs: {
      hero: 'Hero: the tilted phone cascade on the teal to lime circle (Frame 50) without the text column, or a short clip of an AR memory appearing on a street',
      hook: 'Designing a way to leverage existing technology and human habits and transform them to give more positive impacts on the health.',
      facts: [['Role', '[role]'], ['Timeline', 'October to December 2024'], ['Team', '[team]'], ['Tools', '[tools]'], ['Type', 'Mobile app and AR concept']],
      overview: ['~LookUP is a social app that only works outside. Friends pin photos and memories to real places, and you have to go there (and look up) to see them in AR.'],
      tldr: [
        { k: 'Problem', t: 'Traditional social media has significant impact on the mental/physical health of adolescents, which is subsequently causing younger generations to be out of touch with the world around them.' },
        { k: 'Solution', t: '~Keep the habits people already have (sharing, scrolling, checking what friends did), but tie every post to a place so the feed pulls you outdoors.' },
        { k: 'Outcome', t: '[outcome: final concept, prototype, feedback]' },
      ],
      heroes: ['Explore: a map of friends’ pins (Frame 45)', 'View All Memories: AR memories on the street (Frame 45)'],
      flow: [
        {
          id: 'why', nav: 'Why it matters',
          heading: 'Teens spend hours on screens, and a few minutes outside can help',
          body: ['The huge increase in short-form media consumption across social media platforms is having significant impacts on the mental and physical health of adolescents. The diagnoses of chronic and mental health disorders is becoming more prevalent in younger children, and one of the biggest ways to fix this is to regulate problematic social media use (SMU) for the younger generations.'],
          blocks: [
            { t: 'stats', items: [
              { n: '95%', h: 'Of teens use social media', c: '95% of teens use social media for more than five hours a day, this can be extremely detrimental to mental health and can increase problems like cyberbullying and low self esteem' },
              { n: '12 to 15', h: 'Risk of developing mental health problems', c: 'Studies show that teens/pre-teens ages 12-15 who use social media for more than three hours a day are at twice the risk of developing chronic mental health issues' },
              { n: '5', h: 'Minutes a day in nature', c: 'The sympathetic nervous system (responsible for the fight or flight response) regulates after only 5 minutes in nature' },
              { n: '15', h: 'Studies across the world', c: '15 studies from 75 countries across the world have shown that young girls are at a higher risk of developing eating disorders or other chronic disorders from spending excess time on social media' },
            ] },
            { t: 'caption', text: 'Sources: National Library of Medicine Study, Mental Health Foundation Study, Berkeley University Study' },
          ],
        },
        {
          id: 'journey', nav: 'Users and journey',
          heading: 'Designing for how it feels to use, not just what it does',
          body: ['~I mapped the journey through the four main pages alongside what a teenager would be thinking and feeling at each step.'],
          blocks: [
            { t: 'cards', items: [
              { k: 'Login', t: 'Excitement and anticipation after downloading the app', b: 'Open app, go through splash screens, create user/password, enter other account information' },
              { k: 'Home', t: 'Satisfaction and usefulness when first navigating the app' },
              { k: 'Media', t: 'Nervouseness and anticipation to share their findings with friends' },
              { k: 'Explore', t: 'Curiousity when exploring new locations and features of the app', b: 'Feeling included and joyful when interacting with messages and pins left behind by their friends' },
            ] },
            { t: 'images', items: ['User journey and branding (Frame 47)'] },
            { t: 'cards', items: [{ k: 'Persona', t: '~Suggested: add one persona, a 14 to 17 year old. How long are they on their phone, where do they hang out, and what would get them outside?' }] },
          ],
        },
        {
          id: 'ideation', nav: 'Ideation',
          heading: 'Sketching the ways a place could hold a memory',
          blocks: [{ t: 'images', items: ['Ideation sketches (Frame 46)', 'Ideation sketches, detail'] }, { t: 'caption', text: '~One line per sketch on what was kept and what was dropped.' }],
        },
        {
          id: 'structure', nav: 'Structure',
          heading: 'Four places to go: Home, Media, Explore and Profile',
          blocks: [{ t: 'images', items: ['Site map (Frame 46)'] }, { t: 'images', items: ['[Wireframes, if any]', '[Wireframes]', '[Wireframes]'] }],
        },
        { bleed: 'Full-bleed: three final screens side by side, Explore, Your Pins and Beaches (Frame 45)' },
        {
          id: 'final-design', nav: 'Final design',
          heading: 'A feed of places, not posts',
          body: ['~Explore opens on a map of your friends’ pins. Your Pins, Recommended For You and Your Albums organise memories by place instead of by time.'],
          blocks: [
            { t: 'images', items: ['Explore: Search, Friends, Your Pins', 'Recommended For You', 'Your Albums: By The Seaside'], tall: true },
            { t: 'images', items: ['Map with emoji pins', 'Pin detail: Beaches, Pin 4'] },
          ],
        },
        {
          id: 'ar-flow', nav: 'AR flow',
          heading: 'Example UX flow: a social AR experience',
          body: ['~Walk past a pinned place and the memories your friends left there appear in AR. Open them to read the note, see the album and add your own.'],
          blocks: [
            { t: 'images', items: ['New Memories Shared: “Hermione has added to a memory collection with 3+ others”', 'Neil’s Coffee Shop: View all memories', 'View all memories inside: the note and photo album'], tall: true },
            { t: 'quote', text: '“Hi Guys!! I had so much fun during this visit to New York City, I was able to walk around all week and take photos in random places on the street…”' },
            { t: 'video', label: 'Prototype video: walking up to a pin and opening the AR memories [to record] (Frame 103)' },
          ],
        },
        {
          id: 'reflection', nav: 'Reflection',
          heading: '[What I learned]',
          body: [
            '[Reflection: designing for healthier habits, AR as a reason to go outside, and what you would test with teens.]',
            '~Next, I would run a usability test with five teens, add screen time insights, and design what happens when there are no pins nearby.',
          ],
        },
      ],
    },
  },
  {
    slug: 'vehicle-assistant',
    title: 'Emotionally Intelligent Vehicle Assistant',
    kind: 'Interaction Design 1',
    year: '2025',
    status: 'live',
    summary: 'An in-car assistant that notices when a drive is getting stressful and helps the driver stay calm.',
    cs: {
      hero: 'Hero: the driver’s point of view, dashboard and centre screen with the assistant’s purple orb saying “Good Morning ___, What can I help you with?” (User’s POV, Frame 12), or the title slide orb as a slow breathing loop',
      hook: '~An in-car assistant that notices when a drive is getting stressful and helps the driver stay calm, without asking for their attention.',
      facts: [['Role', '[role]'], ['Timeline', '[timeline], final presentation 12/11/2025'], ['Course', 'Interaction Design 1'], ['Tools', '[tools]'], ['Type', 'In-vehicle HMI and voice assistant']],
      overview: ['Current transportation assistance tools focus only on navigation and autonomy, ignoring the psychological and safety aspects of driving that significantly impact driver wellbeing and road safety. Daily commuters, new drivers, and long-distance travelers often [...]'],
      tldr: [
        { k: 'Problem', t: '~Assistants help you get somewhere, not get there calmly. Stress, road rage and fatigue go unnoticed until they affect safety.' },
        { k: 'Solution', t: '~MDC: passive stress detection, calming interventions that work with eyes on the road, and a summary after the drive.' },
        { k: 'Outcome', t: '[outcome: interactive prototype, feedback from the final review]' },
      ],
      heroes: ['Centre screen: Media, Navigation, Settings (final)', 'Assistant prompt: “Slow Down. Incoming school crossing zone.”'],
      flow: [
        {
          id: 'problem', nav: 'Problem',
          heading: 'Driving assistants help you get there, not get there calmly',
          body: ['Current transportation assistance tools focus only on navigation and autonomy, ignoring the psychological and safety aspects of driving that significantly impact driver wellbeing and road safety.'],
          blocks: [{ t: 'quote', text: '~How might a car notice how you’re feeling and help, without becoming one more thing to look at?' }],
        },
        {
          id: 'research', nav: 'Research',
          heading: 'What drivers told us they need',
          blocks: [
            { t: 'images', items: ['Competitive analysis of current assistants'] },
            { t: 'cards', items: [
              { k: 'Insight', t: 'Non-intrusive intervention', b: 'The user should delegate/request for all feedback before being given it' },
              { k: 'Insight', t: 'Straightforward interface', b: 'There should be an almost immediate understanding of the way the interface works' },
              { k: 'Insight', t: 'No prolonged audio feedback', b: 'Because it’s annoying' },
            ] },
            { t: 'caption', text: '~Suggested: add how these were gathered (interviews, a survey, observation) and how many people took part.' },
          ],
        },
        {
          id: 'personas', nav: 'Personas',
          heading: 'Three drivers, three kinds of stress',
          blocks: [{ t: 'cards', items: [
            { k: 'Maya, 19, college student', t: 'Driving experience: less than 1 year', b: 'Build confidence in challenging driving situations. Receive calm, supportive guidance without feeling patronized. Get emotional support after making mistakes.' },
            { k: 'Jason, 28, marketing manager', t: 'Driving experience: 10+ years', b: 'Quick de-escalation techniques for road rage moments. Stress management that doesn’t require active engagement. Tools that work passively without adding cognitive load.' },
            { k: 'Priya, 24, graphic designer', t: 'Driving experience: 5 years', b: 'Proactive alertness monitoring for longer drives. Subtle emotional check-ins that don’t distract. Support that helps maintain focus without becoming another task.' },
          ] }],
        },
        {
          id: 'hmw', nav: 'How might we',
          heading: 'From a brainstorm to four questions',
          blocks: [
            { t: 'cards', cols: 2, items: [
              { k: 'HMW', t: 'HMW provide calming interventions that don’t distract from the road?' },
              { k: 'HMW', t: 'HMW de-escalate road rage without requiring active engagement?' },
              { k: 'HMW', t: 'HMW provide different types of support for different driving situations?' },
              { k: 'HMW', t: 'HMW help drivers recover emotionally during or after [stressful moments]?' },
            ] },
            { t: 'images', items: ['How might we: the brainstorm wall, then the four chosen'] },
          ],
        },
        {
          id: 'scenarios', nav: 'Scenarios',
          heading: 'Two drives, start to finish',
          blocks: [
            { t: 'cards', items: [
              { k: 'Scenario', t: 'User experiencing stress during long-distance drive', b: 'Actor: Priya, graphic designer. Motivator: needs to visit family for the weekend. Intent: wants to stay calm and focused during a 4-hour drive. Action: uses MDC to monitor her stress levels and receive emotional support.' },
              { k: 'Scenario', t: 'User experiencing road rage during daily commute', b: 'Actor: Jason, marketing manager. Motivator: dealing with stressful traffic during work commute. Intent: wants to manage his anger before it escalates. Action: uses MDC to de-escalate road rage moments passively.' },
            ] },
            { t: 'images', items: ['Priya’s storyboard: sets a destination, gets subtle check-ins, a calming intervention, arrives calm', 'Jason’s storyboard: gets cut off, stress spikes, passive de-escalation, arrives in control'] },
          ],
        },
        {
          id: 'structure', nav: 'Structure',
          heading: 'Mapping the system before the screens',
          blocks: [{ t: 'images', items: ['User flows', 'Site map'] }],
        },
        { bleed: 'Full-bleed: the user’s point of view, the steering wheel in front of the cluster, road view and centre screen (Frame 12)' },
        {
          id: 'wireframes', nav: 'Wireframes',
          heading: 'Easy to view, easy to touch',
          body: [
            'Easy to view area: displays real time driving/navigation information.',
            'Easy to touch area: user is able to fluidly interact with the voice assistant and the physical media like music, settings, and navigation.',
          ],
          blocks: [
            { t: 'images', items: ['Section 1: cluster with warnings, speed and battery', 'Section 2: road view with lane guidance', 'Section 3: assistant prompts, “Good Morning ___, What can I help you with?”', 'Section 4: centre screen with Media, Navigation and Settings'] },
            { t: 'images', items: ['Wireframes 1', 'Wireframes 2', 'Wireframes 3'] },
          ],
        },
        {
          id: 'final-design', nav: 'Final design',
          heading: '~Calm by default',
          body: ['~A deep, dark interface with one living element: the assistant’s orb, which slows its breathing when it senses stress and invites the driver to breathe with it.'],
          blocks: [
            { t: 'images', items: ['Moodboard'] },
            { t: 'images', items: ['Final: home', 'Final: navigation', 'Final: media'] },
            { t: 'images', items: ['Final: breathing intervention', '[Final: summary after the drive, if designed]'] },
            { t: 'video', label: 'Interactive prototype: video walkthrough' },
          ],
        },
        {
          id: 'next', nav: 'Future work',
          heading: 'Where it goes next',
          body: ['[Reflection: what you learned about designing for attention and emotion in the car.]'],
          blocks: [
            { t: 'cards', items: [{ k: 'Future', t: 'More intentional responses through physical cameras and sensors' }, { k: 'Future', t: 'Possibly integrating with mobile device for quicker integration' }] },
          ],
        },
      ],
    },
  },
  { slug: 'swarm', title: 'SWARM', kind: 'Coming soon', year: '', status: 'soon', summary: '' },
  { slug: 'zephyr', title: 'Zephyr', kind: 'Coming soon', year: '', status: 'soon', summary: '' },
];
