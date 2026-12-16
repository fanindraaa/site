// Canvas accepts concrete colours. Keep palettes here to avoid CSS reads during animation.
export const maskInk = 'rgba(0, 0, 0, 1)';
export const maskClear = 'rgba(0, 0, 0, 0)';
export const film = {
  dustLight: '255, 250, 240',
  dustDark: '18, 14, 10',
  hair: '16, 12, 9',
  scratchLight: '255, 252, 245',
  scratchDark: '14, 11, 8',
  ribbon: '255, 255, 255',
};

export const smokeStamps: Array<{ seed: number; rgb: [number, number, number] }> = [
  { seed: 1.7, rgb: [32, 52, 108] }, // Deep nitro cobalt mist
  { seed: 7.3, rgb: [38, 86, 178] }, // Electric cryogenic vapor
  { seed: 13.9, rgb: [42, 58, 96] }, // Cool steel-blue exhaust haze
  { seed: 21.4, rgb: [54, 108, 204] }, // Luminous azure pressure mist
];

// Each stop pairs its position and RGB channels with an opacity multiplier.
export const trailStops = {
  nitroCore: [
    [0, '23, 65, 204', 0],
    [0.22, '36, 91, 255', 0.48],
    [0.60, '46, 138, 255', 0.92],
    [0.89, '92, 198, 255', 1],
    [1, '186, 232, 255', 0.85],
  ],
  cobaltJet: [
    [0, '18, 52, 178', 0],
    [0.24, '36, 91, 255', 0.52],
    [0.64, '56, 122, 255', 0.94],
    [0.90, '112, 176, 255', 1],
    [1, '164, 214, 255', 0.78],
  ],
  cyanPlasma: [
    [0, '14, 108, 214', 0],
    [0.26, '24, 148, 255', 0.48],
    [0.66, '56, 189, 255', 0.90],
    [0.91, '128, 224, 255', 1],
    [1, '210, 244, 255', 0.80],
  ],
  deepCobalt: [
    [0, '12, 34, 128', 0],
    [0.28, '23, 65, 204', 0.50],
    [0.66, '36, 91, 255', 0.90],
    [0.90, '82, 128, 255', 0.98],
    [1, '126, 174, 255', 0.70],
  ],
} as const;

export const glow = {
  outerStart: 'rgba(36, 91, 255, 0)',
  outerEnd: 'rgba(120, 210, 255, 0)',
  coreStart: 'rgba(0, 163, 255, 0)',
  coreEnd: 'rgba(214, 245, 255, 0)',
  blue: '36, 91, 255',
  sky: '56, 152, 255',
  cyan: '42, 168, 255',
  ice: '148, 224, 255',
};

export const PELLET_COLORS = [
  { fill: '#C85A4A', rim: 'rgba(122, 46, 36, 0.50)' }, // muted red
  { fill: '#D9AD4E', rim: 'rgba(136, 98, 28, 0.50)' }, // warm yellow
  { fill: '#638BAE', rim: 'rgba(54, 82, 110, 0.50)' }, // soft blue
  { fill: '#A87440', rim: 'rgba(90, 56, 26, 0.50)' },  // earthy brown
  { fill: '#6E9A69', rim: 'rgba(56, 86, 52, 0.50)' },  // sage green
  { fill: '#D47F8E', rim: 'rgba(128, 62, 76, 0.50)' }, // soft pink
];

export const pond = {
  lightRing: '245, 250, 249',
  darkRing: '56, 94, 92',
  pelletShadow: '38, 56, 54',
  waterShadow: '32, 54, 52',
  glint: '232, 244, 242',
  koiShadow: 'rgba(20, 44, 42, 0.82)',
  pelletLight: 'rgba(244, 230, 200, 0.55)',
  reflection: 'rgba(176, 206, 205, 0.15)',
  depth: 'rgba(34, 64, 62, 0.14)',
};
