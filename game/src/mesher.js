// The mesher: turns a 16x16 column of the isle into triangles, one quad per visible block face,
// with face light and corner ambient occlusion baked into a shade value. That is enough to read
// the isle as solid rock without a light, a shadow map or a second pass.
import { BLOCK, BLOCKS, CHUNK, WORLD_HEIGHT as H, WORLD_SIZE as W } from './config.js';

const AIR = BLOCK.AIR;

// One face of a cube: outward normal, the two axes its corners run along, and its baked light.
const FACES = [
  { n: [1, 0, 0], u: 2, v: 1, shade: 0.84 },
  { n: [-1, 0, 0], u: 2, v: 1, shade: 0.74 },
  { n: [0, 1, 0], u: 0, v: 2, shade: 1.0 },
  { n: [0, -1, 0], u: 0, v: 2, shade: 0.44 },
  { n: [0, 0, 1], u: 0, v: 1, shade: 0.92 },
  { n: [0, 0, -1], u: 0, v: 1, shade: 0.78 },
];

const AO = [0.55, 0.72, 0.87, 1.0];
const CORNERS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/** Build a chunk's vertices and indices; each vertex is position, uv, tile, shade and glow. */
export function buildChunkMesh(world, chunkX, chunkZ) {
  const positions = [];
  const uvs = [];
  const tiles = [];
  const shades = [];
  const glows = [];
  const indices = [];
  let vert = 0;

  const x0 = chunkX * CHUNK;
  const z0 = chunkZ * CHUNK;
  const x1 = Math.min(W, x0 + CHUNK);
  const z1 = Math.min(W, z0 + CHUNK);

  for (let z = z0; z < z1; z += 1) {
    for (let x = x0; x < x1; x += 1) {
      for (let y = 0; y < H; y += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const block = BLOCKS[id];
        for (const face of FACES) {
          const nx = x + face.n[0];
          const ny = y + face.n[1];
          const nz = z + face.n[2];
          if (world.solid(nx, ny, nz)) continue;
          const tile = face.n[1] > 0 ? block.tiles[0] : face.n[1] < 0 ? block.tiles[2] : block.tiles[1];
          const base = vert;
          for (let c = 0; c < 4; c += 1) {
            const [su, sv] = CORNERS[c];
            const corner = [0, 0, 0];
            corner[face.u] = su;
            corner[face.v] = sv;
            // Probe the two neighbouring cells and the diagonal in front of this face for occlusion.
            const ou = [0, 0, 0];
            ou[face.u] = su === 1 ? 1 : -1;
            const ov = [0, 0, 0];
            ov[face.v] = sv === 1 ? 1 : -1;
            const sideA = world.solid(nx + ou[0], ny + ou[1], nz + ou[2]) ? 1 : 0;
            const sideB = world.solid(nx + ov[0], ny + ov[1], nz + ov[2]) ? 1 : 0;
            const diagonal = world.solid(nx + ou[0] + ov[0], ny + ou[1] + ov[1], nz + ou[2] + ov[2]) ? 1 : 0;
            const level = sideA && sideB ? 0 : 3 - (sideA + sideB + diagonal);
            positions.push(
              x + corner[0] + (face.n[0] > 0 ? 1 : 0),
              y + corner[1] + (face.n[1] > 0 ? 1 : 0),
              z + corner[2] + (face.n[2] > 0 ? 1 : 0),
            );
            uvs.push(su, 1 - sv);
            tiles.push(tile);
            shades.push(face.shade * AO[level]);
            glows.push(block.glow);
            vert += 1;
          }
          indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    tiles: new Float32Array(tiles),
    shades: new Float32Array(shades),
    glows: new Float32Array(glows),
    indices: new Uint32Array(indices),
    count: indices.length,
  };
}

/** Every chunk coordinate the isle is cut into. */
export function chunkList() {
  const columns = Math.ceil(W / CHUNK);
  const list = [];
  for (let cz = 0; cz < columns; cz += 1) {
    for (let cx = 0; cx < columns; cx += 1) list.push({ cx, cz });
  }
  return list;
}
