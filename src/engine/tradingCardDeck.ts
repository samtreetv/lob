// Trading Card Slide data model, colorful payload back themes, curated starter deck
// (4 instructional studio canvases + 4 Apple computing history Wiki, YouTube & Internet Archive cards with studio thumbnails),
// localStorage persistence, and offscreen Canvas snapshot & Horizon Mural renderers for TALON LOBBY.

import thumbAppleIi from '../assets/images/thumb_apple_ii_1797389687390.jpg';
import thumbAppleLisa from '../assets/images/thumb_apple_lisa_1797389684183.jpg';
import thumbKnowledgeNavigator from '../assets/images/thumb_knowledge_navigator_1797389684458.jpg';
import thumbNextComputer from '../assets/images/thumb_next_computer_1797389686625.jpg';

export type CardPayloadType = 'embed' | 'file' | 'canvas';
export type CardFrontTemplate = 'thumbnail' | 'data' | 'imagery';

export interface CardStatRow {
  label: string;
  value: string;
}

export interface CanvasPoint {
  x: number;
  y: number;
}

export type CanvasGroupColorId = 'purple' | 'rose' | 'amber' | 'mint' | 'blue';

export interface CanvasGroupColorSpec {
  id: CanvasGroupColorId;
  label: string;
  dotHex: string;
  inkHex: string;
  pillBgHex: string;
  strokeHex: string;
}

export const CANVAS_GROUP_COLORS: CanvasGroupColorSpec[] = [
  { id: 'purple', label: 'Violet', dotHex: '#a855f7', inkHex: '#7e22ce', pillBgHex: '#f1e4ff', strokeHex: '#a855f7' },
  { id: 'rose', label: 'Crimson', dotHex: '#ff2d55', inkHex: '#db1d45', pillBgHex: '#ffe2e9', strokeHex: '#ff2d55' },
  { id: 'amber', label: 'Amber', dotHex: '#ff9500', inkHex: '#c86a00', pillBgHex: '#ffedd5', strokeHex: '#ff9500' },
  { id: 'mint', label: 'Aqua', dotHex: '#00c7be', inkHex: '#0a8f88', pillBgHex: '#d4f7f4', strokeHex: '#00c7be' },
  { id: 'blue', label: 'Cobalt', dotHex: '#007aff', inkHex: '#0066ff', pillBgHex: '#d9ebff', strokeHex: '#007aff' },
];

export function resolveCanvasGroupColor(id?: string): CanvasGroupColorSpec {
  return CANVAS_GROUP_COLORS.find((c) => c.id === id) ?? CANVAS_GROUP_COLORS[4];
}

export interface CanvasInkStroke {
  id: string;
  kind: 'ink' | 'highlighter';
  color: string;
  groupColorId?: CanvasGroupColorId;
  width: number;
  points: CanvasPoint[];
}

export interface CanvasShapeItem {
  id: string;
  kind: 'rect' | 'ellipse' | 'line' | 'arrow';
  color: string;
  groupColorId?: CanvasGroupColorId;
  fill?: string;
  width: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface CanvasTextNoteItem {
  id: string;
  kind: 'note';
  x: number;
  y: number;
  width: number;
  text: string;
  bgColor: string;
  inkColor: string;
  groupColorId?: CanvasGroupColorId;
}

export interface CanvasTextBlockItem {
  id: string;
  kind: 'textblock';
  x: number;
  y: number;
  width: number;
  groupColorId: CanvasGroupColorId;
  heading: string;
  body: string;
  collapsed: boolean;
}

export interface CanvasImageItem {
  id: string;
  kind: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  src: string;
  caption?: string;
  groupColorId?: CanvasGroupColorId;
}

export type CanvasItem =
  | CanvasInkStroke
  | CanvasShapeItem
  | CanvasTextNoteItem
  | CanvasTextBlockItem
  | CanvasImageItem;

export interface CardCanvasData {
  background: string;
  items: CanvasItem[];
  guideHint?: string;
  snapshotDataUrl?: string;
}

export interface CardEmbedData {
  url: string;
  wikiUrl?: string;
  label: string;
  note: string;
}

export interface CardFileData {
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl?: string;
  textContent?: string;
}

export interface CardFrontData {
  eyebrow: string;
  title: string;
  subtitle: string;
  bodyText: string;
  imageSrc?: string;
  imageCaption?: string;
  stats: CardStatRow[];
  accentHex: string;
}

export interface TradingCardSlide {
  id: string;
  slotNumber: number;
  payloadType: CardPayloadType;
  template: CardFrontTemplate;
  front: CardFrontData;
  embed: CardEmbedData;
  file: CardFileData;
  canvas: CardCanvasData;
  revision: number;
  updatedAt: number;
}

export interface CardBackTheme {
  type: CardPayloadType;
  label: string;
  shortLabel: string;
  atlasSlot: number; // 54 = embed, 55 = file, 56 = canvas
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  inkHex: string;
  patternName: string;
}

export const CARD_BACK_THEMES: Record<CardPayloadType, CardBackTheme> = {
  embed: {
    type: 'embed',
    label: 'Video, Manual & Wiki',
    shortLabel: 'Embed',
    atlasSlot: 54,
    primaryHex: '#155d78',
    secondaryHex: '#2ea8c7',
    accentHex: '#b2f0f5',
    inkHex: '#f1fcfd',
    patternName: 'Aruba Reserve Banknote',
  },
  file: {
    type: 'file',
    label: 'File Capsule',
    shortLabel: 'File',
    atlasSlot: 55,
    primaryHex: '#4f3a78',
    secondaryHex: '#9c78c9',
    accentHex: '#f5d2e8',
    inkHex: '#fbf5ff',
    patternName: 'Opal Treasury Banknote',
  },
  canvas: {
    type: 'canvas',
    label: 'Live Canvas',
    shortLabel: 'Canvas',
    atlasSlot: 56,
    primaryHex: '#205e4d',
    secondaryHex: '#459e81',
    accentHex: '#c6f5de',
    inkHex: '#f2fbf6',
    patternName: 'Woodland Reserve Banknote',
  },
};

export const CARD_FRONT_TEMPLATES: {
  id: CardFrontTemplate;
  label: string;
  shortLabel: string;
  summary: string;
}[] = [
  {
    id: 'thumbnail',
    label: 'Main Thumbnail',
    shortLabel: 'Thumbnail',
    summary: 'Hero artwork frame with headline and caption',
  },
  {
    id: 'data',
    label: 'Text & Data',
    shortLabel: 'Text & Data',
    summary: 'Trading-card dossier with tabular stats and notes',
  },
  {
    id: 'imagery',
    label: 'Pure Imagery',
    shortLabel: 'Imagery',
    summary: 'Full-bleed visual study with minimal hairline margin',
  },
];

export const ARCHIVE_APPLE_PRESETS: { label: string; url: string }[] = [
  {
    label: 'Knowledge Navigator (1987 YouTube)',
    url: 'https://www.youtube.com/embed/-jiBLQyUi38?rel=0',
  },
  {
    label: 'Steve Jobs Unveils NeXT (1988 YouTube)',
    url: 'https://www.youtube.com/embed/92NNyd3m79I?rel=0',
  },
  {
    label: 'Apple Lisa Hardware Manual (1983 Archive)',
    url: 'https://archive.org/embed/Lisa_Hardware_Reference_Manual_1983-05-31_Apple',
  },
  {
    label: 'Apple Presents… Apple (1982 Archive)',
    url: 'https://archive.org/embed/ApplePresentsApple1982',
  },
  {
    label: 'Apple LisaWrite Packet (1983 Archive)',
    url: 'https://archive.org/embed/a-6-l-0144-lisa-write-1983_202105',
  },
  {
    label: 'Apple II Reference Manual (1979 Archive)',
    url: 'https://archive.org/embed/AppleIIRefMan',
  },
];

/** Converts standard YouTube or Internet Archive page links into clean embeddable iframe URLs */
export function normalizeEmbedUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return '';
    }
  }
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        const v = parsed.searchParams.get('v');
        if (v) return `https://www.youtube.com/embed/${v}?rel=0`;
      }
      if (parsed.pathname.startsWith('/shorts/')) {
        const id = parsed.pathname.split('/')[2];
        if (id) return `https://www.youtube.com/embed/${id}?rel=0`;
      }
    }
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (id) return `https://www.youtube.com/embed/${id}?rel=0`;
    }
    if (host === 'archive.org' && parsed.pathname.startsWith('/details/')) {
      const id = parsed.pathname.replace(/^\/details\//, '');
      if (id) return `https://archive.org/embed/${id}`;
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

/** Starter deck: 4 Instructional Canvases + 4 Apple History Cards (YouTube clips + 1983/1982 Archive Manuals + Studio Thumbnails) */
export function createStarterDeck(): TradingCardSlide[] {
  const now = Date.now();
  return [
    // ── 4 TYPED & SKETCHABLE STUDIO CANVASES ──
    {
      id: 'canvas-01',
      slotNumber: 1,
      payloadType: 'canvas',
      template: 'thumbnail',
      front: {
        eyebrow: '01 · Type & Group',
        title: 'Mathematics Demonstrations',
        subtitle: 'Color-grouped typing & nested notes',
        bodyText: 'Click anywhere to type a color-grouped block, click its curved tab to collapse, or right-click any color group to fork it into a new canvas.',
        stats: [
          { label: 'Mode', value: 'Type + Ink' },
          { label: 'Sync', value: 'Live P2P' },
        ],
        accentHex: '#007aff',
      },
      embed: { url: '', label: '', note: '' },
      file: { name: '', mimeType: '', sizeBytes: 0 },
      canvas: {
        background: '#ffffff',
        guideHint: 'Click anywhere to type · Right-click a color dot or group to split into a new canvas',
        items: [
          {
            id: 'c1-tb-1',
            kind: 'textblock',
            x: 68,
            y: 66,
            width: 520,
            groupColorId: 'blue',
            heading: 'Mathematics Demonstrations',
            body: '*+carti Medly+*\nTap the curved tab to collapse · Right-click any blue block or dot to spin this group into a new canvas',
            collapsed: false,
          },
          {
            id: 'c1-tb-2',
            kind: 'textblock',
            x: 68,
            y: 280,
            width: 460,
            groupColorId: 'mint',
            heading: 'Spatial Field Notes',
            body: 'Pick another dot on the left rail to start a second color group on this canvas.',
            collapsed: false,
          },
        ],
      },
      revision: 1,
      updatedAt: now,
    },
    {
      id: 'canvas-02',
      slotNumber: 2,
      payloadType: 'canvas',
      template: 'thumbnail',
      front: {
        eyebrow: '02 · Diagrams',
        title: 'Canvas 02 · Shapes',
        subtitle: 'Typed nodes + geometric diagrams',
        bodyText: 'Combine color-grouped headings with arrows, boxes, ovals, and freehand ink.',
        stats: [
          { label: 'Focus', value: 'Diagrams' },
          { label: 'Tools', value: 'Type · Shapes' },
        ],
        accentHex: '#00c7be',
      },
      embed: { url: '', label: '', note: '' },
      file: { name: '', mimeType: '', sizeBytes: 0 },
      canvas: {
        background: '#ffffff',
        guideHint: 'Switch tools on the right wing · Right-click any color dot on the left to fork a group',
        items: [
          {
            id: 'c2-tb-1',
            kind: 'textblock',
            x: 66,
            y: 60,
            width: 440,
            groupColorId: 'purple',
            heading: 'Signal Architecture',
            body: 'Sketch arrows & boxes directly beside your typed color groups.',
            collapsed: false,
          },
          {
            id: 'c2-rect-1',
            kind: 'rect',
            color: '#a855f7',
            groupColorId: 'purple',
            width: 4,
            x1: 110,
            y1: 290,
            x2: 330,
            y2: 430,
          },
          {
            id: 'c2-arrow-1',
            kind: 'arrow',
            color: '#007aff',
            groupColorId: 'blue',
            width: 4,
            x1: 350,
            y1: 360,
            x2: 530,
            y2: 360,
          },
          {
            id: 'c2-oval-1',
            kind: 'ellipse',
            color: '#00c7be',
            groupColorId: 'mint',
            width: 4,
            x1: 550,
            y1: 285,
            x2: 790,
            y2: 435,
          },
        ],
      },
      revision: 1,
      updatedAt: now,
    },
    {
      id: 'canvas-03',
      slotNumber: 3,
      payloadType: 'canvas',
      template: 'thumbnail',
      front: {
        eyebrow: '03 · Collage',
        title: 'Canvas 03 · Notes',
        subtitle: 'Multi-color ideas & placed imagery',
        bodyText: 'Group thoughts by color dot, drop images onto the sheet, and split any color into its own canvas card.',
        stats: [
          { label: 'Focus', value: 'Groups & Art' },
          { label: 'Export', value: 'PNG Ready' },
        ],
        accentHex: '#ff9500',
      },
      embed: { url: '', label: '', note: '' },
      file: { name: '', mimeType: '', sizeBytes: 0 },
      canvas: {
        background: '#ffffff',
        guideHint: 'Drop images onto the sheet or type multi-color sections',
        items: [
          {
            id: 'c3-tb-1',
            kind: 'textblock',
            x: 68,
            y: 66,
            width: 410,
            groupColorId: 'amber',
            heading: 'Drafting Queue',
            body: 'Drop images or screenshots directly onto this canvas.',
            collapsed: false,
          },
          {
            id: 'c3-tb-2',
            kind: 'textblock',
            x: 492,
            y: 230,
            width: 390,
            groupColorId: 'rose',
            heading: 'Highlight Reel',
            body: 'Right-click the crimson dot on the left to branch this section into its own canvas.',
            collapsed: false,
          },
        ],
      },
      revision: 1,
      updatedAt: now,
    },
    {
      id: 'canvas-04',
      slotNumber: 4,
      payloadType: 'canvas',
      template: 'thumbnail',
      front: {
        eyebrow: '04 · Horizon Mural',
        title: 'Canvas 04 · Sky',
        subtitle: 'Shift+Click to dock fixed in the horizon',
        bodyText: 'Shift+Click any card in 3D space to dock it to a fixed monumental point in the horizon. Click it once in the sky to edit live.',
        stats: [
          { label: 'Dock', value: 'Shift + Click' },
          { label: 'Slots', value: '6 Horizon' },
        ],
        accentHex: '#00c7be',
      },
      embed: { url: '', label: '', note: '' },
      file: { name: '', mimeType: '', sizeBytes: 0 },
      canvas: {
        background: '#ffffff',
        guideHint: 'Shift+Click cards to dock in fixed horizon slots · Fly to the outer edge to find the perimeter piano',
        items: [
          {
            id: 'c4-tb-1',
            kind: 'textblock',
            x: 68,
            y: 66,
            width: 500,
            groupColorId: 'mint',
            heading: 'Fixed Horizon Docking',
            body: 'Shift+Click any card to lock it to a fixed point on the sky horizon.\nClick a docked horizon mural once to glow & edit it live.',
            collapsed: false,
          },
          {
            id: 'c4-tb-2',
            kind: 'textblock',
            x: 68,
            y: 280,
            width: 470,
            groupColorId: 'blue',
            heading: 'Outer Perimeter Piano',
            body: 'Fly your orb (Arrows + Space) out to the very edge of the space to play the hidden perimeter piano ring.',
            collapsed: false,
          },
        ],
      },
      revision: 1,
      updatedAt: now,
    },

    // ── 4 APPLE HISTORY CARDS (YouTube Video Clips + 1983 Lisa & 1982 Apple Archive Manuals + Studio Thumbnails) ──
    {
      id: 'apple-lisa',
      slotNumber: 5,
      payloadType: 'embed',
      template: 'thumbnail',
      front: {
        eyebrow: '05 · Wiki · 1983 Manual',
        title: 'Apple Lisa',
        subtitle: '1983 GUI Workstation & Hardware Manual',
        bodyText:
          'Pioneering desktop workstation introducing overlapping windows, cooperative multitasking, and the Lisa Office System. Includes the 1983 Lisa Hardware Reference Manual on Internet Archive and Wikipedia dossier.',
        imageSrc: thumbAppleLisa,
        imageCaption: 'Apple Lisa 1983 Studio Archive Study',
        stats: [
          { label: 'Released', value: 'Jan 1983' },
          { label: 'CPU', value: '68000 · 5 MHz' },
          { label: 'Source', value: '1983 Archive' },
          { label: 'Wiki', value: 'Apple_Lisa' },
        ],
        accentHex: '#2563eb',
      },
      embed: {
        url: 'https://archive.org/embed/Lisa_Hardware_Reference_Manual_1983-05-31_Apple',
        wikiUrl: 'https://en.wikipedia.org/wiki/Apple_Lisa',
        label: 'Apple Lisa Hardware Reference Manual (1983 · Archive)',
        note: 'Internet Archive 1983 Apple Lisa hardware manual · Wikipedia linked.',
      },
      file: { name: '', mimeType: '', sizeBytes: 0 },
      canvas: { background: '#faf7f0', items: [] },
      revision: 1,
      updatedAt: now,
    },
    {
      id: 'knowledge-navigator',
      slotNumber: 6,
      payloadType: 'embed',
      template: 'thumbnail',
      front: {
        eyebrow: '06 · Wiki · YouTube Film',
        title: 'Knowledge Navigator',
        subtitle: '1987 Apple Concept Film & Spatial Agent',
        bodyText:
          'Apple’s 1987 vision film depicting a folding tablet interface, conversational research agent, and live video collaboration across documents. Streams via YouTube alongside its Wikipedia article.',
        imageSrc: thumbKnowledgeNavigator,
        imageCaption: '1987 Knowledge Navigator Dual-Screen Concept Study',
        stats: [
          { label: 'Year', value: '1987' },
          { label: 'Format', value: 'YouTube Clip' },
          { label: 'Concept', value: 'Spatial Agent' },
          { label: 'Wiki', value: 'Knowledge_Navigator' },
        ],
        accentHex: '#2563eb',
      },
      embed: {
        url: 'https://www.youtube.com/embed/-jiBLQyUi38?rel=0',
        wikiUrl: 'https://en.wikipedia.org/wiki/Knowledge_Navigator',
        label: 'Apple Knowledge Navigator (1987 · YouTube)',
        note: 'Original 1987 Apple Knowledge Navigator film via YouTube · Wikipedia linked.',
      },
      file: { name: '', mimeType: '', sizeBytes: 0 },
      canvas: { background: '#faf7f0', items: [] },
      revision: 1,
      updatedAt: now,
    },
    {
      id: 'next-computer',
      slotNumber: 7,
      payloadType: 'embed',
      template: 'thumbnail',
      front: {
        eyebrow: '07 · Wiki · YouTube Film',
        title: 'NeXT Computer',
        subtitle: '1988 Magnesium Cube & NeXTSTEP Unveiling',
        bodyText:
          'Magnesium-cased workstation engineered by NeXT Inc. featuring Display PostScript, optical storage, and the object-oriented NeXTSTEP environment. Streams Steve Jobs’ October 1988 unveiling on YouTube plus Wikipedia dossier.',
        imageSrc: thumbNextComputer,
        imageCaption: '1988 NeXT Cube & MegaPixel Display Study',
        stats: [
          { label: 'Released', value: 'Oct 1988' },
          { label: 'OS', value: 'NeXTSTEP' },
          { label: 'Format', value: 'YouTube Clip' },
          { label: 'Wiki', value: 'NeXT_Computer' },
        ],
        accentHex: '#2563eb',
      },
      embed: {
        url: 'https://www.youtube.com/embed/92NNyd3m79I?rel=0',
        wikiUrl: 'https://en.wikipedia.org/wiki/NeXT_Computer',
        label: 'Steve Jobs Unveils the NeXT Computer (1988 · YouTube)',
        note: 'October 12, 1988 San Francisco unveiling on YouTube · Switch to Wiki for full NeXT dossier.',
      },
      file: { name: '', mimeType: '', sizeBytes: 0 },
      canvas: { background: '#faf7f0', items: [] },
      revision: 1,
      updatedAt: now,
    },
    {
      id: 'apple-ii',
      slotNumber: 8,
      payloadType: 'embed',
      template: 'thumbnail',
      front: {
        eyebrow: '08 · Wiki · 1982 Manual',
        title: 'Apple II',
        subtitle: '1977 Classic & 1982 Apple Manual Packet',
        bodyText:
          'Steve Wozniak’s 8-bit personal computer featuring color graphics, Integer BASIC in ROM, and eight expansion slots. Embeds the 1982 Apple Presents… Apple manual packet on Internet Archive plus Wikipedia dossier.',
        imageSrc: thumbAppleIi,
        imageCaption: '1977 Apple II Studio Archive Study',
        stats: [
          { label: 'Released', value: 'Jun 1977' },
          { label: 'CPU', value: 'MOS 6502' },
          { label: 'Source', value: '1982 Archive' },
          { label: 'Wiki', value: 'Apple_II' },
        ],
        accentHex: '#2563eb',
      },
      embed: {
        url: 'https://archive.org/embed/ApplePresentsApple1982',
        wikiUrl: 'https://en.wikipedia.org/wiki/Apple_II',
        label: 'Apple Presents… Apple (1982 · Archive Manual)',
        note: 'Internet Archive 1982 Apple II manual & introductory packet · Wikipedia linked.',
      },
      file: { name: '', mimeType: '', sizeBytes: 0 },
      canvas: { background: '#faf7f0', items: [] },
      revision: 1,
      updatedAt: now,
    },
  ];
}

export function createBlankTradingCard(
  nextIndex: number,
  payloadType: CardPayloadType = 'canvas',
  template: CardFrontTemplate = 'thumbnail',
): TradingCardSlide {
  const theme = CARD_BACK_THEMES[payloadType];
  const padded = String(nextIndex).padStart(2, '0');
  return {
    id: `card-${Date.now().toString(36)}-${nextIndex}`,
    slotNumber: nextIndex,
    payloadType,
    template,
    front: {
      eyebrow: `${padded} · ${theme.shortLabel}`,
      title: payloadType === 'canvas' ? `Canvas ${padded}` : `Untitled ${theme.shortLabel} ${padded}`,
      subtitle: 'Tap text to edit this card',
      bodyText: 'Edit directly inside the floating widescreen card or place it onto the sky horizon.',
      stats: [
        { label: 'Type', value: theme.shortLabel },
        { label: 'Slot', value: `#${padded}` },
      ],
      accentHex: theme.secondaryHex,
    },
    embed: { url: '', wikiUrl: '', label: 'YouTube / Archive Embed', note: '' },
    file: { name: '', mimeType: '', sizeBytes: 0, textContent: '' },
    canvas: {
      background: '#ffffff',
      guideHint: 'Click anywhere to type · Right-click a color dot to split into a new canvas',
      items: [],
    },
    revision: 1,
    updatedAt: Date.now(),
  };
}

const DECK_STORAGE_KEY = 'talon-deck-v4';

export function loadPersistedDeck(): TradingCardSlide[] {
  try {
    const raw = window.localStorage.getItem(DECK_STORAGE_KEY);
    if (!raw) return createStarterDeck();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.front && parsed[0]?.payloadType) {
      return parsed as TradingCardSlide[];
    }
  } catch {
    // ignore corrupted localStorage
  }
  return createStarterDeck();
}

export function savePersistedDeck(deck: TradingCardSlide[]): void {
  try {
    window.localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(deck));
  } catch {
    // ignore storage quota errors
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Compresses an uploaded image File into a crisp JPEG Data URL suitable for atlas + P2P + HTML bake */
export function compressImageFileToDataUrl(
  file: File,
  maxEdge = 960,
  quality = 0.82,
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image data'));
      img.onload = () => {
        const scale = Math.min(1, maxEdge / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: String(reader.result || ''), width: w, height: h });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve({
          dataUrl: c.toDataURL('image/jpeg', quality),
          width: w,
          height: h,
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

/** Paints Canvas vector items onto any target CanvasRenderingContext2D of size (outW, outH) */
export function paintCanvasItemsToContext(
  ctx: CanvasRenderingContext2D,
  canvasData: CardCanvasData,
  outW: number,
  outH: number,
  loadedImages?: Map<string, HTMLImageElement>,
): void {
  const sx = outW / 960;
  const sy = outH / 640;

  ctx.fillStyle = canvasData.background || '#faf7f0';
  ctx.fillRect(0, 0, outW, outH);

  // Subtle drafting dot grid
  ctx.fillStyle = 'rgba(22, 28, 38, 0.08)';
  const stepX = Math.max(14, Math.round(32 * sx));
  const stepY = Math.max(14, Math.round(32 * sy));
  for (let gx = stepX; gx < outW; gx += stepX) {
    for (let gy = stepY; gy < outH; gy += stepY) {
      ctx.fillRect(gx, gy, 1.4, 1.4);
    }
  }

  ctx.save();
  ctx.scale(sx, sy);

  for (const item of canvasData.items) {
    if (item.kind === 'image') {
      const img = loadedImages?.get(item.src);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, item.x, item.y, item.width, item.height);
      } else {
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(item.x, item.y, item.width, item.height);
      }
    } else if (item.kind === 'ink' || item.kind === 'highlighter') {
      if (item.points.length < 2) continue;
      ctx.save();
      ctx.globalAlpha = item.kind === 'highlighter' ? 0.34 : 1;
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(item.points[0].x, item.points[0].y);
      for (let i = 1; i < item.points.length; i++) {
        ctx.lineTo(item.points[i].x, item.points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    } else if (item.kind === 'rect') {
      const x = Math.min(item.x1, item.x2);
      const y = Math.min(item.y1, item.y2);
      const w = Math.abs(item.x2 - item.x1);
      const h = Math.abs(item.y2 - item.y1);
      if (item.fill) {
        ctx.fillStyle = item.fill;
        ctx.fillRect(x, y, w, h);
      }
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.width;
      ctx.strokeRect(x, y, w, h);
    } else if (item.kind === 'ellipse') {
      const cx = (item.x1 + item.x2) / 2;
      const cy = (item.y1 + item.y2) / 2;
      const rx = Math.max(2, Math.abs(item.x2 - item.x1) / 2);
      const ry = Math.max(2, Math.abs(item.y2 - item.y1) / 2);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      if (item.fill) {
        ctx.fillStyle = item.fill;
        ctx.fill();
      }
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.width;
      ctx.stroke();
    } else if (item.kind === 'line' || item.kind === 'arrow') {
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(item.x1, item.y1);
      ctx.lineTo(item.x2, item.y2);
      ctx.stroke();
      if (item.kind === 'arrow') {
        const ang = Math.atan2(item.y2 - item.y1, item.x2 - item.x1);
        const head = 14 + item.width * 1.4;
        ctx.beginPath();
        ctx.moveTo(item.x2, item.y2);
        ctx.lineTo(
          item.x2 - head * Math.cos(ang - Math.PI / 6),
          item.y2 - head * Math.sin(ang - Math.PI / 6),
        );
        ctx.moveTo(item.x2, item.y2);
        ctx.lineTo(
          item.x2 - head * Math.cos(ang + Math.PI / 6),
          item.y2 - head * Math.sin(ang + Math.PI / 6),
        );
        ctx.stroke();
      }
    } else if (item.kind === 'textblock') {
      const col = resolveCanvasGroupColor(item.groupColorId);
      const heading = (item.heading || 'Untitled Group').trim();
      ctx.save();
      // Heading soft pastel pill (matching attached reference aesthetic)
      ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
      const headW = Math.min(item.width, Math.max(180, ctx.measureText(heading).width + 32));
      const headH = 44;
      ctx.fillStyle = col.pillBgHex;
      ctx.beginPath();
      ctx.roundRect(item.x, item.y, headW, headH, 10);
      ctx.fill();
      ctx.fillStyle = col.inkHex;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(heading.slice(0, 34), item.x + 14, item.y + headH * 0.52);

      // Curved connector drop tab beneath heading
      const tabY = item.y + headH + 8;
      ctx.fillStyle = col.pillBgHex;
      ctx.beginPath();
      ctx.roundRect(item.x, tabY, 18, item.collapsed ? 16 : 30, 8);
      ctx.fill();

      if (!item.collapsed && item.body && item.body.trim().length > 0) {
        const rawLines = item.body.split('\n').filter((l) => l.trim().length > 0);
        let by = tabY + 36;
        ctx.font = 'italic 500 21px "Plus Jakarta Sans", system-ui, sans-serif';
        for (const rawLine of rawLines.slice(0, 4)) {
          const lineW = Math.min(item.width, Math.max(120, ctx.measureText(rawLine).width + 28));
          ctx.fillStyle = col.pillBgHex;
          ctx.beginPath();
          ctx.roundRect(item.x, by, lineW, 34, 9);
          ctx.fill();
          ctx.fillStyle = col.inkHex;
          ctx.fillText(rawLine.slice(0, 44), item.x + 12, by + 18);
          by += 40;
        }
      }
      ctx.restore();
    } else if (item.kind === 'note') {
      const words = (item.text || 'Note').split(/\s+/);
      ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
      const lines: string[] = [];
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > item.width - 28 && line) {
          lines.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      const h = Math.max(82, lines.length * 24 + 30);
      ctx.fillStyle = item.bgColor || '#fef3c7';
      ctx.fillRect(item.x, item.y, item.width, h);
      ctx.strokeStyle = 'rgba(20, 24, 30, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(item.x, item.y, item.width, h);
      ctx.fillStyle = item.inkColor || '#181a20';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, item.x + 14, item.y + 15 + idx * 24);
      });
    }
  }

  ctx.restore();
}

/** Renders a card's Canvas vector items synchronously onto an offscreen canvas and returns a compact JPEG snapshot */
export function renderCanvasItemsToSnapshot(
  canvasData: CardCanvasData,
  loadedImages?: Map<string, HTMLImageElement>,
  outW = 480,
  outH = 340,
): string {
  const c = document.createElement('canvas');
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  paintCanvasItemsToContext(ctx, canvasData, outW, outH, loadedImages);
  return c.toDataURL('image/jpeg', 0.8);
}

/** Renders ANY Trading Card (live Canvas artwork, Archive/YouTube/Wiki poster, or File image/notes) onto a widescreen Sky Horizon texture */
export function renderCardToHorizonCanvas(
  slide: TradingCardSlide,
  loadedImages: Map<string, HTMLImageElement>,
  targetCanvas?: HTMLCanvasElement,
): HTMLCanvasElement {
  const w = 1024;
  const h = 640;
  const c = targetCanvas ?? document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const theme = CARD_BACK_THEMES[slide.payloadType];

  if (slide.payloadType === 'canvas') {
    paintCanvasItemsToContext(ctx, slide.canvas, w, h, loadedImages);
    if (slide.canvas.items.length === 0) {
      ctx.fillStyle = 'rgba(21, 143, 106, 0.72)';
      ctx.font = '600 26px "Fraunces", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${slide.front.title} · Sky Canvas`, w / 2, h / 2 - 14);
      ctx.fillStyle = 'rgba(22, 26, 34, 0.45)';
      ctx.font = '500 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Draw inside this card to paint directly across the horizon', w / 2, h / 2 + 22);
    }
    return c;
  }

  // Image file or card hero thumbnail
  const imgSrc =
    slide.front.imageSrc ||
    (slide.payloadType === 'file' && slide.file.mimeType.startsWith('image/')
      ? slide.file.dataUrl
      : undefined);
  const img = imgSrc ? loadedImages.get(imgSrc) : undefined;
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, 0, 0, w, h);
    const scrim = ctx.createLinearGradient(0, h * 0.55, 0, h);
    scrim.addColorStop(0, 'rgba(10,12,18,0)');
    scrim.addColorStop(1, 'rgba(10,12,18,0.82)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, h * 0.5, w, h * 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 44px "Fraunces", Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(slide.front.title, 48, h - 56);
    ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(slide.front.subtitle || theme.label, 48, h - 26);
    return c;
  }

  // Editorial Archival / Wiki / File Widescreen Sky Mural
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, theme.primaryHex);
  grad.addColorStop(0.58, theme.secondaryHex);
  grad.addColorStop(1, '#101522');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  for (let x = 64; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 64; y < h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  ctx.strokeStyle = theme.accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  ctx.fillStyle = theme.accentHex;
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText((slide.front.eyebrow || theme.label).toUpperCase(), 72, 74);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 62px "Fraunces", Georgia, serif';
  ctx.fillText(slide.front.title, 72, 118);

  ctx.fillStyle = 'rgba(255,255,255,0.84)';
  ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(slide.front.subtitle || slide.embed.label || '', 72, 200);

  ctx.fillStyle = 'rgba(244,248,255,0.78)';
  ctx.font = '400 21px "Plus Jakarta Sans", system-ui, sans-serif';
  const copy =
    slide.payloadType === 'file' && slide.file.textContent
      ? slide.file.textContent.slice(0, 260)
      : slide.front.bodyText || '';
  const words = copy.split(/\s+/).filter(Boolean);
  let line = '';
  let ly = 264;
  for (const word of words) {
    const cand = line ? `${line} ${word}` : word;
    if (ctx.measureText(cand).width > w - 160 && line) {
      ctx.fillText(line, 72, ly);
      ly += 30;
      line = word;
      if (ly > 440) break;
    } else {
      line = cand;
    }
  }
  if (line && ly <= 440) ctx.fillText(line, 72, ly);

  const stats = slide.front.stats.slice(0, 4);
  if (stats.length > 0) {
    const colW = (w - 144) / stats.length;
    stats.forEach((st, idx) => {
      const sx = 72 + idx * colW;
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.font = '600 14px "IBM Plex Mono", monospace';
      ctx.fillText(st.label.toUpperCase(), sx, h - 134);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 24px "IBM Plex Mono", monospace';
      ctx.fillText(st.value.slice(0, 14), sx, h - 106);
    });
  }

  return c;
}
