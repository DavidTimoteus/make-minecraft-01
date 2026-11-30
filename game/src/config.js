// Skybreak Isle: every tuned number lives here. Block ids index BLOCKS, whose entries name the
// atlas tiles for a cube's top, side and bottom face, its hardness, and whether it glows.

export const WORLD_SIZE = 48;
export const WORLD_HEIGHT = 56;
export const CHUNK = 16;

// The floating isle: a broad mossy dome on a long slate keel that narrows to a thin ragged rim.
export const ISLAND = {
  center: 24,
  edge: 16.6,
  wobble: 2.3,
  base: 21,
  peak: 5.5,
  thickness: 22,
  minDepth: 2.4,
};

export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  WOOD: 4,
  LEAF: 5,
  SAND: 6,
  CRYSTAL: 7,
  ANCHOR: 8,
  RUNE: 9,
  BEACON: 10,
};

// Atlas tiles, painted in gl.js: 0 moss top, 1 moss side, 2 loam, 3 slate, 4 deep slate,
// 5 dune, 6 bark, 7 bark rings, 8 frond, 9 crystal, 10 anchor, 11 rune, 12 beacon.
export const BLOCKS = [
  { name: 'Air', tiles: [0, 0, 0], hardness: 0, glow: 0, solid: false },
  { name: 'Moss', tiles: [0, 1, 2], hardness: 0.3, glow: 0, solid: true, drop: BLOCK.DIRT },
  { name: 'Loam', tiles: [2, 2, 2], hardness: 0.28, glow: 0, solid: true, drop: BLOCK.DIRT },
  { name: 'Slate', tiles: [3, 3, 4], hardness: 0.55, glow: 0, solid: true, drop: BLOCK.STONE },
  { name: 'Bark', tiles: [7, 6, 7], hardness: 0.42, glow: 0, solid: true, drop: BLOCK.WOOD },
  { name: 'Frond', tiles: [8, 8, 8], hardness: 0.18, glow: 0, solid: true, drop: BLOCK.LEAF },
  { name: 'Dune', tiles: [5, 5, 5], hardness: 0.27, glow: 0, solid: true, drop: BLOCK.SAND },
  { name: 'Sky Crystal', tiles: [9, 9, 9], hardness: 0.45, glow: 1, solid: true },
  { name: 'Anchor Stone', tiles: [10, 10, 10], hardness: 0.8, glow: 0.2, solid: true },
  { name: 'Rune Stone', tiles: [11, 11, 11], hardness: 0.8, glow: 0.95, solid: true },
  { name: 'Beacon', tiles: [12, 12, 12], hardness: 0.9, glow: 1, solid: true },
];

// The five block kinds the player carries, in hotbar order (keys 1 to 5).
export const HOTBAR = [BLOCK.DIRT, BLOCK.STONE, BLOCK.SAND, BLOCK.WOOD, BLOCK.LEAF];

export const PLAYER = {
  width: 0.62,
  height: 1.74,
  eye: 1.6,
  walk: 5.2,
  sprint: 7.6,
  jump: 8.6,
  gravity: 27,
  reach: 6.2,
};

// The twist: the rim sheds a thin ring of columns on a timer, and every block mined or placed
// outdoors adds strain, which shortens the timer. Greed speeds the crumble.
export const CRUMBLE = {
  firstDelay: 34,
  calmInterval: 11,
  strainedInterval: 3.4,
  step: 0.34,
  strainPerMine: 0.085,
  strainPerPlace: 0.13,
  strainCool: 0.05,
  failFraction: 0.4,
};

export const CRYSTALS = 6;
export const SPAWN = { x: 28.5, z: 29.5 };
export const BEST_KEY = 'skybreak-isle-best';

// A deep blue zenith with a pale warm horizon, so the sky has depth rather than a flat wash.
export const SKY = {
  zenith: [0.018, 0.07, 0.26],
  horizon: [0.62, 0.79, 0.95],
  sun: [1.0, 0.88, 0.68],
  fog: [0.72, 0.85, 0.97],
  fogNear: 62,
  fogFar: 230,
};
