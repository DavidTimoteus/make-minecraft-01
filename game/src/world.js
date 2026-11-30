// The block world: a seeded floating isle (mossy dome, long tapering slate keel, a narrow dune rim,
// bark trees, six buried sky crystals and a rune-ringed summit altar), block edits, a DDA ray for
// mining and placing, and the twist: every crumble pass takes a thin ring off the isle's edge.
import { BLOCK, BLOCKS, CRUMBLE, CRYSTALS, ISLAND, WORLD_HEIGHT as H, WORLD_SIZE as W } from './config.js';
import { fbm2, makeRng, noise2 } from './random.js';

const AIR = BLOCK.AIR;

export function createWorld(seed) {
  const rng = makeRng(seed);
  const blocks = new Uint8Array(W * H * W);
  const columnMap = new Uint8Array(W * W);
  const index = (x, y, z) => (y * W + z) * W + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < W;

  const state = {
    seed,
    shrink: 0,
    columnsAlive: 0,
    initialColumns: 0,
    crystals: [],
    taken: 0,
    trees: [],
    pad: { x: W / 2, z: W / 2, ground: 0, y: 0, inner: [] },
    beaconLit: false,
  };

  const get = (x, y, z) => (inside(x, y, z) ? blocks[index(x, y, z)] : AIR);
  const set = (x, y, z, id) => {
    if (inside(x, y, z)) blocks[index(x, y, z)] = id;
  };
  const solid = (x, y, z) => BLOCKS[get(x, y, z)].solid;

  /** The isle's wobbly rim in a cell's direction, and how far the cell is from the centre. */
  function silhouette(x, z) {
    const dx = x + 0.5 - ISLAND.center;
    const dz = z + 0.5 - ISLAND.center;
    const angle = Math.atan2(dz, dx);
    const wobble = (fbm2(Math.cos(angle) * 1.9 + 4.2, Math.sin(angle) * 1.9 + 8.7, seed) - 0.5) * 2 * ISLAND.wobble;
    const edge = ISLAND.edge + wobble + Math.sin(angle * 2.7 + 1.1) * 0.7;
    return { d: Math.hypot(dx, dz), edge };
  }

  /** The top block height of a column: a rounded summit falling gently to the rim. */
  function surfaceAt(x, z) {
    const { d, edge } = silhouette(x, z);
    if (d < 2.6) return Math.round(ISLAND.base + ISLAND.peak);
    const t = Math.min(1, d / Math.max(1, edge));
    const roll = (noise2(x * 0.21 + 7.4, z * 0.21 + 2.8, seed + 9) - 0.5) * 1.2;
    return Math.round(ISLAND.base + ISLAND.peak * Math.pow(1 - t, 1.45) + roll);
  }

  function topOf(x, z) {
    for (let y = H - 1; y > 0; y -= 1) if (solid(x, y, z)) return y;
    return -1;
  }

  function generate() {
    blocks.fill(AIR);
    columnMap.fill(0);
    state.shrink = 0;
    state.crystals = [];
    state.trees = [];
    state.taken = 0;
    state.beaconLit = false;
    state.columnsAlive = 0;
    state.initialColumns = 0;

    // The body: every column inside the rim gets a mossy cap, a loam skin and a long slate keel
    // that tapers from a deep spine under the summit to a thin lip at the rim.
    for (let z = 0; z < W; z += 1) {
      for (let x = 0; x < W; x += 1) {
        const { d, edge } = silhouette(x, z);
        if (d > edge + 0.25) continue;
        const top = surfaceAt(x, z);
        const t = Math.min(1, d / Math.max(1, edge));
        const keel = ISLAND.minDepth + ISLAND.thickness * Math.pow(1 - t, 2.05);
        const flare = 0.82 + noise2(x * 0.19 + 1.7, z * 0.19 + 5.3, seed + 21) * 0.42;
        const ragged = (noise2(x * 0.41 + 3.1, z * 0.41 + 6.4, seed + 33) - 0.5) * 2.8;
        const bottom = Math.max(1, Math.round(top - keel * flare + ragged));
        const rim = d > edge - 0.75;
        for (let y = bottom; y <= top; y += 1) {
          let id = BLOCK.STONE;
          if (y === top) id = rim ? BLOCK.SAND : BLOCK.GRASS;
          else if (y >= top - 1) id = rim ? BLOCK.SAND : BLOCK.DIRT;
          else if (y >= top - 3) id = BLOCK.DIRT;
          set(x, y, z, id);
        }
        columnMap[z * W + x] = 1;
        state.columnsAlive += 1;
      }
    }
    state.initialColumns = state.columnsAlive;

    // A flat summit plateau with the altar set into it: a dark anchor ring with a cyan rune ring
    // just inside it and a one-block socket at its centre for the beacon.
    const cx = Math.round(ISLAND.center);
    const cz = Math.round(ISLAND.center);
    const padTop = surfaceAt(cx, cz);
    for (let dz = -3; dz <= 3; dz += 1) {
      for (let dx = -3; dx <= 3; dx += 1) {
        for (let y = padTop + 1; y < padTop + 10; y += 1) set(cx + dx, y, cz + dz, AIR);
        for (let y = padTop - 3; y < padTop; y += 1) {
          if (!solid(cx + dx, y, cz + dz)) set(cx + dx, y, cz + dz, BLOCK.STONE);
        }
      }
    }
    const inner = [];
    for (let dz = -2; dz <= 2; dz += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const r = Math.hypot(dx, dz);
        let id = BLOCK.STONE;
        if (dx === 0 && dz === 0) id = AIR;
        else if (r < 1.55) id = BLOCK.RUNE;
        else if (r < 2.45) id = BLOCK.ANCHOR;
        set(cx + dx, padTop, cz + dz, id);
        if (dx === 0 && dz === 0) {
          set(cx, padTop - 1, cz, BLOCK.ANCHOR);
          inner.push({ x: cx + dx, z: cz + dz });
        }
      }
    }
    state.pad = { x: cx, z: cz, ground: padTop - 1, y: padTop, inner };

    // Six sky crystals, buried under the moss at six bearings, never on the summit itself.
    for (let i = 0; i < CRYSTALS; i += 1) {
      const angle = (i / CRYSTALS) * Math.PI * 2 + 0.35 + (rng() - 0.5) * 0.5;
      const radius = 6.5 + rng() * 6.0;
      const x = Math.round(ISLAND.center + Math.cos(angle) * radius);
      const z = Math.round(ISLAND.center + Math.sin(angle) * radius);
      const top = topOf(x, z);
      if (top < 0) continue;
      let y = top - (2 + Math.floor(rng() * 3));
      while (y > 2 && get(x, y, z) !== BLOCK.STONE) y -= 1;
      if (y <= 2) y = Math.max(2, top - 4);
      set(x, y, z, BLOCK.CRYSTAL);
      state.crystals.push({ x, y, z, taken: false });
    }

    // A few bark trees with airy 3x3x2 frond crowns and a single cap block, so they read as leaf
    // clusters rather than solid green cubes.
    let planted = 0;
    for (let attempt = 0; attempt < 90 && planted < 7; attempt += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = 6.0 + rng() * 8.5;
      const x = Math.round(ISLAND.center + Math.cos(angle) * radius);
      const z = Math.round(ISLAND.center + Math.sin(angle) * radius);
      if (Math.hypot(x + 0.5 - ISLAND.center, z + 0.5 - ISLAND.center) < 5.2) continue;
      const top = topOf(x, z);
      if (top < 0 || get(x, top, z) !== BLOCK.GRASS) continue;
      if (state.trees.some((tree) => Math.abs(tree.x - x) < 4 && Math.abs(tree.z - z) < 4)) continue;
      const trunk = 3 + Math.floor(rng() * 2);
      for (let k = 1; k <= trunk; k += 1) set(x, top + k, z, BLOCK.WOOD);
      const crown = top + trunk;
      for (let dy = 0; dy <= 1; dy += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if (dx === 0 && dz === 0 && dy === 0) continue;
            if (Math.abs(dx) === 1 && Math.abs(dz) === 1) {
              if (dy === 0) continue;
              if (rng() < 0.55) continue;
            } else if (rng() < 0.18) {
              continue;
            }
            if (get(x + dx, crown + dy, z + dz) === AIR) set(x + dx, crown + dy, z + dz, BLOCK.LEAF);
          }
        }
      }
      if (get(x, crown + 2, z) === AIR) set(x, crown + 2, z, BLOCK.LEAF);
      state.trees.push({ x, z, top, crown });
      planted += 1;
    }
  }

  function columnTop(x, z) {
    return topOf(x, z);
  }

  function isColumnAlive(x, z) {
    return inside(x, 0, z) && columnMap[z * W + x] === 1;
  }

  /** Remove one block; returns its id, or AIR when the cell is empty or protected. */
  function dig(x, y, z) {
    const id = get(x, y, z);
    if (id === AIR || id === BLOCK.ANCHOR || id === BLOCK.RUNE || id === BLOCK.BEACON) return AIR;
    set(x, y, z, AIR);
    return id;
  }

  /**
   * Push the rim in by `step` and empty every column that now sits outside it. Returns the fallen
   * columns so the renderer can drop their blocks as debris.
   */
  function crumble(step) {
    state.shrink += step;
    const fallen = [];
    for (let z = 0; z < W; z += 1) {
      for (let x = 0; x < W; x += 1) {
        if (!columnMap[z * W + x]) continue;
        const { d, edge } = silhouette(x, z);
        if (d < edge - state.shrink) continue;
        const top = topOf(x, z);
        columnMap[z * W + x] = 0;
        state.columnsAlive -= 1;
        if (top >= 0) fallen.push({ x, z, top });
        for (let y = 0; y < H; y += 1) blocks[index(x, y, z)] = AIR;
      }
    }
    return fallen;
  }

  /** March a ray through the grid: the first solid cell it enters and the face it came through. */
  function raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const stepZ = dz > 0 ? 1 : -1;
    const invX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const invY = dy === 0 ? Infinity : Math.abs(1 / dy);
    const invZ = dz === 0 ? Infinity : Math.abs(1 / dz);
    let tx = dx === 0 ? Infinity : (dx > 0 ? x + 1 - ox : ox - x) * invX;
    let ty = dy === 0 ? Infinity : (dy > 0 ? y + 1 - oy : oy - y) * invY;
    let tz = dz === 0 ? Infinity : (dz > 0 ? z + 1 - oz : oz - z) * invZ;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    if (solid(x, y, z)) return { x, y, z, nx: 0, ny: 1, nz: 0, id: get(x, y, z) };
    for (let guard = 0; guard < 512; guard += 1) {
      if (tx < ty && tx < tz) {
        if (tx > maxDist) return null;
        x += stepX;
        tx += invX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (ty < tz) {
        if (ty > maxDist) return null;
        y += stepY;
        ty += invY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        if (tz > maxDist) return null;
        z += stepZ;
        tz += invZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
      const id = get(x, y, z);
      if (BLOCKS[id].solid) return { x, y, z, nx, ny, nz, id };
    }
    return null;
  }

  generate();

  return {
    state,
    size: W,
    height: H,
    get,
    set,
    solid,
    dig,
    crumble,
    raycast,
    columnTop,
    surfaceAt,
    silhouette,
    isColumnAlive,
    generate,
    crumbleInterval(strain) {
      return CRUMBLE.calmInterval + (CRUMBLE.strainedInterval - CRUMBLE.calmInterval) * Math.min(1, Math.max(0, strain));
    },
  };
}
