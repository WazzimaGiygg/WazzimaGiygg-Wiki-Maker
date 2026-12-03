export type WikiThemeId =
  | 'classic-slate'
  | 'archival-parchment'
  | 'botanical-atlas'
  | 'cobalt-monograph'
  | 'windows-1'
  | 'windows-95'
  | 'windows-me'
  | 'windows-xp'
  | 'windows-10'
  | 'android-alpha'
  | 'fandom'
  | 'google-material'
  | 'team-fortress-2'
  | 'stardew-valley'
  | 'wikidiota'
  | 'wikidot';

export type RgbTuple = [number, number, number];

export interface WikiThemePdfTokens {
  pageBg: RgbTuple;
  surfaceBg: RgbTuple;
  chipBg: RgbTuple;
  blockquoteBg: RgbTuple;
  codeBlockBg: RgbTuple;
  codeBlockText: RgbTuple;
  codeBlockBorder: RgbTuple;
  heading: RgbTuple;
  body: RgbTuple;
  muted: RgbTuple;
  border: RgbTuple;
  accent: RgbTuple;
  missingLink: RgbTuple;
}

export interface WikiThemeInstitutionMeta {
  organization: string;
  eraLabel: string;
  notice: string;
}

export interface WikiThemeDefinition {
  id: WikiThemeId;
  name: string;
  tagline: string;
  typographyLabel: string;
  editionLabel: string;
  institutionMeta?: WikiThemeInstitutionMeta;
  lightSwatches: [string, string, string];
  darkSwatches: [string, string, string];
  metaThemeColor: {
    light: string;
    dark: string;
  };
  pdf: {
    light: WikiThemePdfTokens;
    dark: WikiThemePdfTokens;
  };
}

export const DEFAULT_WIKI_THEME_ID: WikiThemeId = 'classic-slate';

/**
 * Extensible theme catalog registered inside the Wiki-site.
 * New themes added in future iterations only need an entry here and corresponding
 * CSS custom property overrides in src/index.css.
 */
export const WIKI_THEMES: WikiThemeDefinition[] = [
  {
    id: 'classic-slate',
    name: 'Editorial Classic',
    tagline: 'Neutral slate and pure white base paired with crisp technical blue.',
    typographyLabel: 'Bricolage Grotesque + Plus Jakarta Sans',
    editionLabel: 'Default theme',
    lightSwatches: ['bg-[#f8f9fa]', 'bg-[#ffffff]', 'bg-[#1d4ed8]'],
    darkSwatches: ['bg-[#0b0f17]', 'bg-[#0f1623]', 'bg-[#60a5fa]'],
    metaThemeColor: {
      light: '#1d4ed8',
      dark: '#0f1623',
    },
    pdf: {
      light: {
        pageBg: [255, 255, 255],
        surfaceBg: [248, 250, 252],
        chipBg: [241, 245, 249],
        blockquoteBg: [248, 250, 252],
        codeBlockBg: [15, 23, 42],
        codeBlockText: [226, 232, 240],
        codeBlockBorder: [226, 232, 240],
        heading: [15, 23, 42],
        body: [30, 41, 59],
        muted: [100, 116, 139],
        border: [226, 232, 240],
        accent: [29, 78, 216],
        missingLink: [146, 64, 14],
      },
      dark: {
        pageBg: [15, 22, 35],
        surfaceBg: [11, 15, 23],
        chipBg: [30, 41, 59],
        blockquoteBg: [17, 24, 39],
        codeBlockBg: [7, 10, 16],
        codeBlockText: [226, 232, 240],
        codeBlockBorder: [30, 41, 59],
        heading: [248, 250, 252],
        body: [203, 213, 225],
        muted: [148, 163, 184],
        border: [30, 41, 59],
        accent: [96, 165, 250],
        missingLink: [251, 191, 36],
      },
    },
  },
  {
    id: 'archival-parchment',
    name: 'Archival Parchment',
    tagline: 'Warm alabaster paper, charcoal ink, and terracotta accents for long-form reading.',
    typographyLabel: 'Playfair Display + Lora',
    editionLabel: 'Editorial Collection',
    lightSwatches: ['bg-[#f5f1e8]', 'bg-[#fbf9f5]', 'bg-[#9a3412]'],
    darkSwatches: ['bg-[#12100e]', 'bg-[#1b1815]', 'bg-[#fb923c]'],
    metaThemeColor: {
      light: '#9a3412',
      dark: '#1b1815',
    },
    pdf: {
      light: {
        pageBg: [251, 249, 245],
        surfaceBg: [242, 236, 224],
        chipBg: [235, 229, 217],
        blockquoteBg: [244, 239, 229],
        codeBlockBg: [28, 25, 23],
        codeBlockText: [245, 240, 230],
        codeBlockBorder: [223, 214, 197],
        heading: [28, 25, 23],
        body: [41, 37, 36],
        muted: [120, 113, 108],
        border: [223, 214, 197],
        accent: [154, 52, 18],
        missingLink: [146, 64, 14],
      },
      dark: {
        pageBg: [27, 24, 21],
        surfaceBg: [18, 16, 14],
        chipBg: [43, 37, 31],
        blockquoteBg: [35, 31, 27],
        codeBlockBg: [13, 11, 9],
        codeBlockText: [245, 240, 230],
        codeBlockBorder: [53, 46, 39],
        heading: [245, 240, 230],
        body: [214, 207, 194],
        muted: [168, 162, 158],
        border: [53, 46, 39],
        accent: [251, 146, 60],
        missingLink: [252, 211, 77],
      },
    },
  },
  {
    id: 'botanical-atlas',
    name: 'Botanical Atlas',
    tagline: 'Soft natural stone surfaces and forest green accents for encyclopedic knowledge bases.',
    typographyLabel: 'Bricolage Grotesque + Plus Jakarta Sans',
    editionLabel: 'Naturalia Collection',
    lightSwatches: ['bg-[#f3f7f4]', 'bg-[#fcfefd]', 'bg-[#15803d]'],
    darkSwatches: ['bg-[#08110c]', 'bg-[#0d1b13]', 'bg-[#4ade80]'],
    metaThemeColor: {
      light: '#15803d',
      dark: '#0d1b13',
    },
    pdf: {
      light: {
        pageBg: [252, 254, 253],
        surfaceBg: [236, 243, 238],
        chipBg: [225, 236, 229],
        blockquoteBg: [239, 246, 241],
        codeBlockBg: [15, 36, 25],
        codeBlockText: [236, 253, 245],
        codeBlockBorder: [207, 224, 212],
        heading: [15, 36, 25],
        body: [31, 58, 43],
        muted: [82, 112, 95],
        border: [207, 224, 212],
        accent: [21, 128, 61],
        missingLink: [180, 83, 9],
      },
      dark: {
        pageBg: [13, 27, 19],
        surfaceBg: [8, 17, 12],
        chipBg: [22, 46, 32],
        blockquoteBg: [19, 38, 27],
        codeBlockBg: [6, 12, 8],
        codeBlockText: [236, 253, 245],
        codeBlockBorder: [31, 59, 42],
        heading: [236, 253, 245],
        body: [187, 247, 208],
        muted: [134, 180, 152],
        border: [31, 59, 42],
        accent: [74, 222, 128],
        missingLink: [251, 191, 36],
      },
    },
  },
  {
    id: 'cobalt-monograph',
    name: 'Cobalt Monograph',
    tagline: 'Institutional technical aesthetic with geometric Outfit headings and deep indigo.',
    typographyLabel: 'Outfit + Plus Jakarta Sans',
    editionLabel: 'Technical Collection',
    lightSwatches: ['bg-[#f4f6fb]', 'bg-[#ffffff]', 'bg-[#4338ca]'],
    darkSwatches: ['bg-[#090c18]', 'bg-[#0f1428]', 'bg-[#818cf8]'],
    metaThemeColor: {
      light: '#4338ca',
      dark: '#0f1428',
    },
    pdf: {
      light: {
        pageBg: [255, 255, 255],
        surfaceBg: [238, 242, 250],
        chipBg: [228, 234, 248],
        blockquoteBg: [241, 244, 252],
        codeBlockBg: [15, 20, 40],
        codeBlockText: [224, 231, 255],
        codeBlockBorder: [213, 222, 240],
        heading: [15, 23, 42],
        body: [30, 41, 59],
        muted: [91, 104, 134],
        border: [213, 222, 240],
        accent: [67, 56, 202],
        missingLink: [180, 83, 9],
      },
      dark: {
        pageBg: [15, 20, 40],
        surfaceBg: [9, 12, 24],
        chipBg: [30, 38, 72],
        blockquoteBg: [22, 29, 56],
        codeBlockBg: [6, 8, 17],
        codeBlockText: [224, 231, 255],
        codeBlockBorder: [38, 48, 86],
        heading: [248, 250, 252],
        body: [199, 210, 254],
        muted: [148, 163, 204],
        border: [38, 48, 86],
        accent: [129, 140, 248],
        missingLink: [251, 191, 36],
      },
    },
  },
  {
    id: 'windows-1',
    name: 'Windows 1.0 (1985)',
    tagline:
      'Tiled windows without rounded corners, sharp black borders, crisp white paper, and classic EGA blue.',
    typographyLabel: 'IBM Plex Mono + IBM Plex Sans',
    editionLabel: 'Retro Collection',
    lightSwatches: ['bg-[#c6d3d6]', 'bg-[#ffffff]', 'bg-[#0000aa]'],
    darkSwatches: ['bg-[#04080e]', 'bg-[#0b1220]', 'bg-[#38bdf8]'],
    metaThemeColor: {
      light: '#0000aa',
      dark: '#0b1220',
    },
    pdf: {
      light: {
        pageBg: [255, 255, 255],
        surfaceBg: [232, 238, 240],
        chipBg: [216, 226, 230],
        blockquoteBg: [240, 245, 246],
        codeBlockBg: [0, 0, 0],
        codeBlockText: [255, 255, 255],
        codeBlockBorder: [0, 0, 0],
        heading: [0, 0, 0],
        body: [17, 24, 39],
        muted: [68, 80, 92],
        border: [0, 0, 0],
        accent: [0, 0, 170],
        missingLink: [170, 0, 0],
      },
      dark: {
        pageBg: [11, 18, 32],
        surfaceBg: [4, 8, 14],
        chipBg: [22, 34, 56],
        blockquoteBg: [15, 25, 44],
        codeBlockBg: [2, 5, 10],
        codeBlockText: [224, 242, 254],
        codeBlockBorder: [56, 189, 248],
        heading: [248, 250, 252],
        body: [219, 234, 254],
        muted: [148, 163, 184],
        border: [56, 189, 248],
        accent: [56, 189, 248],
        missingLink: [251, 191, 36],
      },
    },
  },
  {
    id: 'windows-95',
    name: 'Windows 95',
    tagline:
      'Classic teal desktop (#008080), 3D-beveled silver window frames, and navy title bars.',
    typographyLabel: 'Public Sans + IBM Plex Mono',
    editionLabel: 'Classic 95 Collection',
    lightSwatches: ['bg-[#008080]', 'bg-[#d4d0c8]', 'bg-[#000080]'],
    darkSwatches: ['bg-[#06262a]', 'bg-[#1a202c]', 'bg-[#60a5fa]'],
    metaThemeColor: {
      light: '#000080',
      dark: '#06262a',
    },
    pdf: {
      light: {
        pageBg: [255, 255, 255],
        surfaceBg: [226, 224, 217],
        chipBg: [212, 208, 200],
        blockquoteBg: [240, 239, 235],
        codeBlockBg: [17, 24, 39],
        codeBlockText: [241, 245, 249],
        codeBlockBorder: [128, 128, 128],
        heading: [0, 0, 0],
        body: [17, 24, 39],
        muted: [75, 85, 99],
        border: [128, 128, 128],
        accent: [0, 0, 128],
        missingLink: [168, 0, 0],
      },
      dark: {
        pageBg: [22, 27, 38],
        surfaceBg: [16, 21, 31],
        chipBg: [34, 43, 61],
        blockquoteBg: [26, 33, 49],
        codeBlockBg: [9, 13, 22],
        codeBlockText: [226, 232, 240],
        codeBlockBorder: [51, 65, 85],
        heading: [248, 250, 252],
        body: [216, 224, 236],
        muted: [148, 163, 184],
        border: [71, 85, 105],
        accent: [96, 165, 250],
        missingLink: [251, 191, 36],
      },
    },
  },
  {
    id: 'windows-me',
    name: 'Windows Millennium (Me)',
    tagline:
      'Windows Me (2000) steel-blue desktop (#3a6ea5), gradient navy-to-ice titlebars (#0a246a to #a6caf0), and refined 3D-beveled #d4d0c8 chrome.',
    typographyLabel: 'Public Sans + IBM Plex Mono',
    editionLabel: 'Millennium 2000 Collection',
    lightSwatches: ['bg-[#3a6ea5]', 'bg-[#d4d0c8]', 'bg-[#0a246a]'],
    darkSwatches: ['bg-[#0b1626]', 'bg-[#141e2e]', 'bg-[#5fa8f5]'],
    metaThemeColor: {
      light: '#0a246a',
      dark: '#141e2e',
    },
    pdf: {
      light: {
        pageBg: [255, 255, 255],
        surfaceBg: [235, 232, 224],
        chipBg: [217, 231, 247],
        blockquoteBg: [243, 245, 249],
        codeBlockBg: [15, 23, 42],
        codeBlockText: [241, 245, 249],
        codeBlockBorder: [128, 128, 128],
        heading: [10, 20, 40],
        body: [22, 30, 46],
        muted: [75, 85, 99],
        border: [128, 128, 128],
        accent: [10, 36, 106],
        missingLink: [168, 0, 0],
      },
      dark: {
        pageBg: [20, 30, 46],
        surfaceBg: [11, 22, 38],
        chipBg: [27, 45, 76],
        blockquoteBg: [18, 29, 48],
        codeBlockBg: [8, 13, 23],
        codeBlockText: [226, 234, 245],
        codeBlockBorder: [61, 79, 107],
        heading: [243, 247, 252],
        body: [211, 222, 237],
        muted: [147, 165, 191],
        border: [61, 79, 107],
        accent: [95, 168, 245],
        missingLink: [251, 191, 36],
      },
    },
  },
  {
    id: 'windows-xp',
    name: 'Windows XP (Luna)',
    tagline:
      'Royal blue Luna chrome (#0054e3), classic warm cream toolbars (#ece9d8), and softly rounded corners.',
    typographyLabel: 'DM Sans + Plus Jakarta Sans',
    editionLabel: 'Luna 2001 Collection',
    lightSwatches: ['bg-[#d6e5f5]', 'bg-[#ece9d8]', 'bg-[#0054e3]'],
    darkSwatches: ['bg-[#0c0f17]', 'bg-[#171c28]', 'bg-[#3b82f6]'],
    metaThemeColor: {
      light: '#0054e3',
      dark: '#171c28',
    },
    pdf: {
      light: {
        pageBg: [255, 255, 255],
        surfaceBg: [236, 233, 216],
        chipBg: [220, 235, 255],
        blockquoteBg: [244, 247, 252],
        codeBlockBg: [15, 23, 42],
        codeBlockText: [226, 232, 240],
        codeBlockBorder: [127, 157, 185],
        heading: [0, 34, 102],
        body: [24, 34, 48],
        muted: [74, 88, 110],
        border: [141, 178, 227],
        accent: [0, 84, 227],
        missingLink: [180, 83, 9],
      },
      dark: {
        pageBg: [23, 28, 40],
        surfaceBg: [12, 15, 23],
        chipBg: [30, 41, 66],
        blockquoteBg: [18, 24, 38],
        codeBlockBg: [8, 10, 16],
        codeBlockText: [226, 232, 240],
        codeBlockBorder: [43, 54, 77],
        heading: [248, 250, 252],
        body: [216, 226, 242],
        muted: [148, 163, 184],
        border: [59, 130, 246],
        accent: [96, 165, 250],
        missingLink: [251, 191, 36],
      },
    },
  },
  {
    id: 'windows-10',
    name: 'Windows 10 (Fluent)',
    tagline:
      'Flat Fluent design with Windows blue (#0078d4), neutral acrylic gray surfaces, crisp 2px corners, and graphite dark mode.',
    typographyLabel: 'Public Sans + Plus Jakarta Sans',
    editionLabel: 'Fluent 2015 Collection',
    lightSwatches: ['bg-[#f0f0f0]', 'bg-[#ffffff]', 'bg-[#0078d4]'],
    darkSwatches: ['bg-[#171717]', 'bg-[#202020]', 'bg-[#4cc2ff]'],
    metaThemeColor: {
      light: '#0078d4',
      dark: '#202020',
    },
    pdf: {
      light: {
        pageBg: [255, 255, 255],
        surfaceBg: [243, 243, 243],
        chipBg: [222, 236, 249],
        blockquoteBg: [247, 247, 247],
        codeBlockBg: [30, 30, 30],
        codeBlockText: [212, 212, 212],
        codeBlockBorder: [209, 209, 209],
        heading: [17, 17, 17],
        body: [38, 38, 38],
        muted: [89, 89, 89],
        border: [209, 209, 209],
        accent: [0, 120, 212],
        missingLink: [180, 83, 9],
      },
      dark: {
        pageBg: [32, 32, 32],
        surfaceBg: [23, 23, 23],
        chipBg: [35, 58, 79],
        blockquoteBg: [43, 43, 43],
        codeBlockBg: [18, 18, 18],
        codeBlockText: [224, 224, 224],
        codeBlockBorder: [61, 61, 61],
        heading: [245, 245, 245],
        body: [224, 224, 224],
        muted: [163, 163, 163],
        border: [61, 61, 61],
        accent: [76, 194, 255],
        missingLink: [251, 191, 36],
      },
    },
  },
  {
    id: 'fandom',
    name: 'Fandom (Desktop)',
    tagline:
      'Inspired by FandomDesktop: vibrant coral (#fa005a), deep plum dark mode (#130918), and crisp light reading cards.',
    typographyLabel: 'Outfit + Plus Jakarta Sans',
    editionLabel: 'Community Collection',
    lightSwatches: ['bg-[#f3eef6]', 'bg-[#ffffff]', 'bg-[#fa005a]'],
    darkSwatches: ['bg-[#130918]', 'bg-[#1e1126]', 'bg-[#ff4785]'],
    metaThemeColor: {
      light: '#c80048',
      dark: '#1e1126',
    },
    pdf: {
      light: {
        pageBg: [255, 255, 255],
        surfaceBg: [248, 245, 251],
        chipBg: [255, 228, 238],
        blockquoteBg: [248, 245, 251],
        codeBlockBg: [27, 14, 36],
        codeBlockText: [245, 233, 255],
        codeBlockBorder: [221, 210, 229],
        heading: [30, 13, 41],
        body: [45, 27, 56],
        muted: [107, 86, 120],
        border: [221, 210, 229],
        accent: [200, 0, 72],
        missingLink: [180, 83, 9],
      },
      dark: {
        pageBg: [30, 17, 38],
        surfaceBg: [19, 9, 24],
        chipBg: [67, 29, 58],
        blockquoteBg: [40, 24, 51],
        codeBlockBg: [12, 6, 16],
        codeBlockText: [245, 233, 255],
        codeBlockBorder: [67, 42, 84],
        heading: [250, 245, 255],
        body: [230, 220, 237],
        muted: [181, 158, 196],
        border: [67, 42, 84],
        accent: [255, 71, 133],
        missingLink: [251, 191, 36],
      },
    },
  },
  {
    id: 'google-material',
    name: 'Google (Material)',
    tagline:
      'Inspired by Google Workspace and Material 3: light tonal surfaces (#f0f4f9), Google blue (#1a73e8), #202124 ink, and a four-color top rule.',
    typographyLabel: 'DM Sans + Plus Jakarta Sans',
    editionLabel: 'Material Collection',
    lightSwatches: ['bg-[#f0f4f9]', 'bg-[#ffffff]', 'bg-[#1a73e8]'],
    darkSwatches: ['bg-[#131314]', 'bg-[#1e1f20]', 'bg-[#8ab4f8]'],
    metaThemeColor: {
      light: '#1a73e8',
      dark: '#1e1f20',
    },
    pdf: {
      light: {
        pageBg: [255, 255, 255],
        surfaceBg: [248, 250, 253],
        chipBg: [211, 227, 253],
        blockquoteBg: [248, 250, 253],
        codeBlockBg: [32, 33, 36],
        codeBlockText: [232, 234, 237],
        codeBlockBorder: [218, 220, 224],
        heading: [31, 31, 31],
        body: [60, 64, 67],
        muted: [95, 99, 104],
        border: [218, 220, 224],
        accent: [26, 115, 232],
        missingLink: [179, 38, 30],
      },
      dark: {
        pageBg: [30, 31, 32],
        surfaceBg: [19, 19, 20],
        chipBg: [0, 74, 119],
        blockquoteBg: [40, 41, 44],
        codeBlockBg: [14, 15, 16],
        codeBlockText: [232, 234, 237],
        codeBlockBorder: [60, 64, 67],
        heading: [227, 227, 227],
        body: [196, 199, 197],
        muted: [154, 160, 166],
        border: [60, 64, 67],
        accent: [138, 180, 248],
        missingLink: [242, 139, 130],
      },
    },
  },
  {
    id: 'wikidiota',
    name: 'Wikidiota (Parody)',
    tagline:
      'Parody encyclopedia under the Wikiomite Foundation during the Reign of Chronus — satirical editorial humor, crimson accents, and solemn serif headings.',
    typographyLabel: 'Fraunces + Plus Jakarta Sans',
    editionLabel: 'Wikiomite Foundation · Reign of Chronus',
    institutionMeta: {
      organization: 'Wikiomite Foundation',
      eraLabel: 'Reign of Chronus',
      notice:
        'Parody and satirical edition preserved in the Wikiomite Foundation annals during the Reign of Chronus.',
    },
    lightSwatches: ['bg-[#f6f2e9]', 'bg-[#ffffff]', 'bg-[#b91c1c]'],
    darkSwatches: ['bg-[#120e14]', 'bg-[#1b151e]', 'bg-[#f87171]'],
    metaThemeColor: {
      light: '#b91c1c',
      dark: '#1b151e',
    },
    pdf: {
      light: {
        pageBg: [255, 255, 255],
        surfaceBg: [239, 233, 218],
        chipBg: [254, 226, 226],
        blockquoteBg: [249, 245, 236],
        codeBlockBg: [28, 25, 23],
        codeBlockText: [245, 240, 232],
        codeBlockBorder: [214, 207, 192],
        heading: [28, 25, 23],
        body: [41, 37, 36],
        muted: [87, 83, 78],
        border: [214, 207, 192],
        accent: [185, 28, 28],
        missingLink: [180, 83, 9],
      },
      dark: {
        pageBg: [27, 21, 30],
        surfaceBg: [18, 14, 20],
        chipBg: [59, 32, 43],
        blockquoteBg: [37, 29, 42],
        codeBlockBg: [12, 9, 14],
        codeBlockText: [243, 236, 245],
        codeBlockBorder: [59, 45, 66],
        heading: [250, 245, 255],
        body: [231, 220, 232],
        muted: [184, 167, 189],
        border: [59, 45, 66],
        accent: [248, 113, 113],
        missingLink: [251, 191, 36],
      },
    },
  },
  {
    id: 'android-alpha',
    name: 'Android Alpha (2008)',
    tagline:
      'Early Android look (M3/1.0): Droid green status stripe (#a4c639), brushed steel, matte graphite, and beveled buttons.',
    typographyLabel: 'DM Sans + Plus Jakarta Sans',
    editionLabel: 'Mobile 2008 Collection',
    lightSwatches: ['bg-[#dfe3e8]', 'bg-[#ffffff]', 'bg-[#a4c639]'],
    darkSwatches: ['bg-[#111316]', 'bg-[#191c21]', 'bg-[#a4c639]'],
    metaThemeColor: {
      light: '#3f6b11',
      dark: '#191c21',
    },
    pdf: {
      light: {
        pageBg: [255, 255, 255],
        surfaceBg: [241, 244, 247],
        chipBg: [236, 252, 203],
        blockquoteBg: [244, 247, 249],
        codeBlockBg: [20, 24, 31],
        codeBlockText: [217, 249, 157],
        codeBlockBorder: [188, 197, 208],
        heading: [20, 24, 31],
        body: [34, 41, 51],
        muted: [82, 94, 110],
        border: [188, 197, 208],
        accent: [63, 107, 17],
        missingLink: [180, 83, 9],
      },
      dark: {
        pageBg: [25, 28, 33],
        surfaceBg: [17, 19, 22],
        chipBg: [39, 48, 32],
        blockquoteBg: [34, 38, 45],
        codeBlockBg: [12, 14, 17],
        codeBlockText: [217, 249, 157],
        codeBlockBorder: [52, 59, 70],
        heading: [243, 245, 247],
        body: [210, 216, 224],
        muted: [148, 159, 171],
        border: [52, 59, 70],
        accent: [164, 198, 57],
        missingLink: [251, 191, 36],
      },
    },
  },
  {
    id: 'team-fortress-2',
    name: 'Team Fortress 2',
    tagline:
      'Inspired by Mann Co. and Badlands (1968): aged cream paper, #25201d gunmetal, RED crimson (#b8383b), BLU slate (#5885a2), and Australium orange (#cf6a32).',
    typographyLabel: 'Oswald + Plus Jakarta Sans',
    editionLabel: 'Badlands 1968 Collection',
    lightSwatches: ['bg-[#e8dfcb]', 'bg-[#fbf7ed]', 'bg-[#b8383b]'],
    darkSwatches: ['bg-[#191614]', 'bg-[#25201d]', 'bg-[#cf6a32]'],
    metaThemeColor: {
      light: '#b8383b',
      dark: '#25201d',
    },
    pdf: {
      light: {
        pageBg: [251, 247, 237],
        surfaceBg: [242, 234, 216],
        chipBg: [253, 232, 228],
        blockquoteBg: [242, 234, 216],
        codeBlockBg: [35, 29, 25],
        codeBlockText: [245, 235, 214],
        codeBlockBorder: [197, 182, 153],
        heading: [35, 29, 25],
        body: [46, 38, 33],
        muted: [108, 93, 76],
        border: [197, 182, 153],
        accent: [184, 56, 59],
        missingLink: [140, 35, 38],
      },
      dark: {
        pageBg: [37, 32, 29],
        surfaceBg: [25, 22, 20],
        chipBg: [74, 42, 36],
        blockquoteBg: [47, 41, 37],
        codeBlockBg: [18, 16, 14],
        codeBlockText: [245, 235, 214],
        codeBlockBorder: [74, 64, 56],
        heading: [245, 235, 214],
        body: [223, 210, 188],
        muted: [168, 153, 132],
        border: [74, 64, 56],
        accent: [207, 106, 50],
        missingLink: [245, 185, 153],
      },
    },
  },
  {
    id: 'stardew-valley',
    name: 'Stardew Valley',
    tagline:
      'Inspired by Pelican Town: dialogue parchment (#fff8e1), timber framing (#b68453), Junimo green (#2f7a24), and Starfruit gold (#f5b82e) in dark mode.',
    typographyLabel: 'Pixelify Sans + Plus Jakarta Sans',
    editionLabel: 'Pelican Town Collection',
    lightSwatches: ['bg-[#efe0b9]', 'bg-[#fff8e1]', 'bg-[#2f7a24]'],
    darkSwatches: ['bg-[#13111c]', 'bg-[#1d192b]', 'bg-[#f5b82e]'],
    metaThemeColor: {
      light: '#2f7a24',
      dark: '#1d192b',
    },
    pdf: {
      light: {
        pageBg: [255, 248, 225],
        surfaceBg: [247, 235, 202],
        chipBg: [226, 244, 207],
        blockquoteBg: [247, 235, 202],
        codeBlockBg: [45, 27, 16],
        codeBlockText: [255, 248, 225],
        codeBlockBorder: [182, 132, 83],
        heading: [61, 35, 20],
        body: [74, 46, 27],
        muted: [122, 85, 57],
        border: [182, 132, 83],
        accent: [47, 122, 36],
        missingLink: [154, 52, 18],
      },
      dark: {
        pageBg: [29, 25, 43],
        surfaceBg: [19, 17, 28],
        chipBg: [54, 46, 78],
        blockquoteBg: [38, 33, 56],
        codeBlockBg: [15, 12, 22],
        codeBlockText: [253, 243, 209],
        codeBlockBorder: [72, 61, 99],
        heading: [253, 243, 209],
        body: [230, 218, 182],
        muted: [169, 155, 184],
        border: [72, 61, 99],
        accent: [245, 184, 46],
        missingLink: [251, 146, 60],
      },
    },
  },
  {
    id: 'wikidot',
    name: 'Wikidot (Sigma-9)',
    tagline:
      'Classic Wikidot Sigma-9 look: clean off-white canvas (#f4f4f4), burgundy top rule, crimson links (#990011), dashed quote boxes, and Black Highlighter dark mode.',
    typographyLabel: 'Public Sans + Plus Jakarta Sans',
    editionLabel: 'Classic Wiki Collection',
    lightSwatches: ['bg-[#f4f4f4]', 'bg-[#ffffff]', 'bg-[#990011]'],
    darkSwatches: ['bg-[#121012]', 'bg-[#1b181b]', 'bg-[#f05a67]'],
    metaThemeColor: {
      light: '#990011',
      dark: '#1b181b',
    },
    pdf: {
      light: {
        pageBg: [255, 255, 255],
        surfaceBg: [247, 245, 242],
        chipBg: [252, 232, 234],
        blockquoteBg: [247, 245, 242],
        codeBlockBg: [30, 27, 27],
        codeBlockText: [245, 242, 242],
        codeBlockBorder: [204, 204, 204],
        heading: [124, 10, 20],
        body: [51, 51, 51],
        muted: [89, 89, 89],
        border: [204, 204, 204],
        accent: [153, 0, 17],
        missingLink: [154, 52, 18],
      },
      dark: {
        pageBg: [27, 24, 27],
        surfaceBg: [18, 16, 18],
        chipBg: [72, 25, 30],
        blockquoteBg: [37, 33, 37],
        codeBlockBg: [11, 9, 11],
        codeBlockText: [243, 238, 240],
        codeBlockBorder: [61, 53, 58],
        heading: [243, 238, 240],
        body: [217, 208, 212],
        muted: [166, 152, 158],
        border: [61, 53, 58],
        accent: [240, 90, 103],
        missingLink: [251, 191, 36],
      },
    },
  },
];

const THEME_BY_ID = new Map<string, WikiThemeDefinition>(WIKI_THEMES.map((t) => [t.id, t]));

export function isRegisteredWikiThemeId(id?: string | null): id is WikiThemeId {
  return Boolean(id && THEME_BY_ID.has(id));
}

export function getWikiThemeById(id?: string | null): WikiThemeDefinition {
  if (id && THEME_BY_ID.has(id)) {
    return THEME_BY_ID.get(id)!;
  }
  return THEME_BY_ID.get(DEFAULT_WIKI_THEME_ID)!;
}
