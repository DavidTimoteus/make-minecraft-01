// The renderer: a hand-written WebGL2 pipeline for the isle. It paints a deep gradient sky with
// drifting cloud, draws chunk meshes with baked light, and draws debris, crystal motes and the
// aimed block's outline from one small cube buffer. No library, no loaded image.
import { BLOCK, BLOCKS, CHUNK, SKY, WORLD_HEIGHT as H, WORLD_SIZE as W } from './config.js';
import { buildChunkMesh, chunkList } from './mesher.js';

const ATLAS_COLUMNS = 4;
const ATLAS_TILE = 16;
const ATLAS_SIZE = ATLAS_COLUMNS * ATLAS_TILE;

/* ---------------- small 4x4 matrix helpers, column-major for WebGL ---------------- */

export function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

export function viewMatrix(eye, forward, right, up) {
  return new Float32Array([
    right[0], up[0], -forward[0], 0,
    right[1], up[1], -forward[1], 0,
    right[2], up[2], -forward[2], 0,
    -(right[0] * eye[0] + right[1] * eye[1] + right[2] * eye[2]),
    -(up[0] * eye[0] + up[1] * eye[1] + up[2] * eye[2]),
    forward[0] * eye[0] + forward[1] * eye[1] + forward[2] * eye[2],
    1,
  ]);
}

/* ---------------- procedural pixel atlas ---------------- */

const hash = (x, y, seed = 0) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const speck = (x, y, cell, seed) => hash(Math.floor(x / cell), Math.floor(y / cell), seed);

const mossTop = (x, y) => {
  const n = speck(x, y, 2, 3) * 0.55 + hash(x, y, 7) * 0.45;
  const blade = hash(x, y, 19) > 0.9 ? 34 : 0;
  return [48 + n * 36, 112 + n * 66 + blade, 54 + n * 34, 255];
};

const painter = {
  mossTop,
  mossSide: (x, y) => (y < 4 + (hash(x, 0, 11) > 0.5 ? 1 : 0) ? mossTop(x, y) : painter.loam(x, y)),
  loam: (x, y) => {
    const n = speck(x, y, 2, 5) * 0.6 + hash(x, y, 13) * 0.4;
    return [100 + n * 42, 69 + n * 30, 47 + n * 20, 255];
  },
  slate: (x, y) => {
    const n = speck(x, y, 3, 23) * 0.6 + hash(x, y, 29) * 0.4;
    const vein = (x * 5 + y * 3) % 19 === 0 ? 22 : 0;
    const v = 84 + n * 34 + vein;
    return [v - 8, v, v + 14, 255];
  },
  deepSlate: (x, y) => {
    const n = speck(x, y, 2, 31) * 0.6 + hash(x, y, 37) * 0.4;
    const v = 46 + n * 24;
    return [v - 6, v + 2, v + 16, 255];
  },
  dune: (x, y) => {
    const n = speck(x, y, 2, 41) * 0.7 + hash(x, y, 43) * 0.3;
    return [206 - n * 24, 196 - n * 24, 168 - n * 22, 255];
  },
  bark: (x, y) => {
    const grain = (x * 7 + Math.floor(y / 4) * 5) % 13 < 2 ? -26 : 0;
    const n = speck(x, y, 2, 47) * 0.7;
    return [124 + n * 30 + grain, 86 + n * 24 + grain, 55 + n * 16 + grain, 255];
  },
  barkTop: (x, y) => {
    const d = Math.hypot(x - 7.5, y - 7.5);
    const ring = Math.sin(d * 1.9) * 16;
    return [156 + ring, 111 + ring, 70 + ring, 255];
  },
  frond: (x, y) => {
    const n = speck(x, y, 2, 53) * 0.8 + hash(x, y, 59) * 0.2;
    const hole = hash(x * 3 + 1, y * 7 + 2, 61) > 0.88;
    return [42 + n * 42, 128 + n * 66, 50 + n * 28, hole ? 0 : 255];
  },
  crystal: (x, y) => {
    const facet = Math.abs(x - 7.5) + Math.abs(y - 7.5);
    const shine = facet < 3.5 ? 40 : facet < 7.5 ? 18 : 0;
    const n = hash(x, y, 67) * 20;
    return [126 + shine + n, 232 + shine * 0.5, 250, 255];
  },
  anchor: (x, y) => {
    const n = speck(x, y, 2, 71) * 0.4;
    const runeLine = (x * 3 + y * 5) % 19 === 0;
    const boss = Math.hypot(x - 7.5, y - 7.5) < 1.5;
    if (boss) return [82, 224, 232, 255];
    if (runeLine) return [52, 138, 152, 255];
    return [26 + n * 16, 32 + n * 18, 46 + n * 20, 255];
  },
  rune: (x, y) => {
    const dx = Math.abs(x - 7.5);
    const dy = Math.abs(y - 7.5);
    const diamond = dx + dy < 4.4;
    const spark = dx < 0.8 && dy > 4.6 && dy < 6.6;
    if (diamond) return [196, 255, 255, 255];
    if (spark) return [96, 226, 234, 255];
    return [26 + hash(x, y, 73) * 10, 44 + hash(x, y, 79) * 12, 58 + hash(x, y, 83) * 14, 255];
  },
  beacon: (x, y) => {
    const d = Math.hypot(x - 7.5, y - 7.5);
    const core = d < 5.4 ? 44 : 10;
    return [255, 218 + core, 142 + core, 255];
  },
};

const TILE_PAINTERS = [
  painter.mossTop,
  painter.mossSide,
  painter.loam,
  painter.slate,
  painter.deepSlate,
  painter.dune,
  painter.bark,
  painter.barkTop,
  painter.frond,
  painter.crystal,
  painter.anchor,
  painter.rune,
  painter.beacon,
];

function buildAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(ATLAS_SIZE, ATLAS_SIZE);
  TILE_PAINTERS.forEach((paint, tile) => {
    const tx = (tile % ATLAS_COLUMNS) * ATLAS_TILE;
    const ty = Math.floor(tile / ATLAS_COLUMNS) * ATLAS_TILE;
    for (let y = 0; y < ATLAS_TILE; y += 1) {
      for (let x = 0; x < ATLAS_TILE; x += 1) {
        const [r, g, b, a] = paint(x, y);
        const i = ((ty + y) * ATLAS_SIZE + tx + x) * 4;
        image.data[i] = Math.max(0, Math.min(255, r));
        image.data[i + 1] = Math.max(0, Math.min(255, g));
        image.data[i + 2] = Math.max(0, Math.min(255, b));
        image.data[i + 3] = a;
      }
    }
  });
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/* ---------------- shaders ---------------- */

const BLOCK_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUV;
layout(location = 2) in float aTile;
layout(location = 3) in float aShade;
layout(location = 4) in float aGlow;
uniform mat4 uProj;
uniform mat4 uView;
uniform vec3 uCam;
out vec2 vUV;
out float vTile;
out float vShade;
out float vGlow;
out float vFog;
void main() {
  vUV = aUV;
  vTile = aTile;
  vShade = aShade;
  vGlow = aGlow;
  vFog = length(aPos - uCam);
  gl_Position = uProj * uView * vec4(aPos, 1.0);
}`;

const BLOCK_FS = `#version 300 es
precision highp float;
in vec2 vUV;
in float vTile;
in float vShade;
in float vGlow;
in float vFog;
uniform sampler2D uAtlas;
uniform float uTiles;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
out vec4 outColor;
void main() {
  float col = mod(vTile, uTiles);
  float row = floor(vTile / uTiles);
  vec2 local = (clamp(vUV, 0.0, 1.0) * 15.0 + 0.5) / 16.0;
  vec4 tex = texture(uAtlas, (vec2(col, row) + local) / uTiles);
  if (tex.a < 0.4) discard;
  vec3 lit = tex.rgb * vShade;
  lit += tex.rgb * vGlow * 0.7;
  float fog = smoothstep(uFogNear, uFogFar, vFog);
  outColor = vec4(mix(lit, uFogColor, fog * 0.85), 1.0);
}`;

const SKY_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec2 uTanFov;
uniform float uAspect;
out vec3 vDir;
void main() {
  vec2 p = aPos.xy;
  vDir = uForward + uRight * (p.x * uTanFov.x * uAspect) + uUp * (p.y * uTanFov.y);
  gl_Position = vec4(p, 0.9999, 1.0);
}`;

const SKY_FS = `#version 300 es
precision highp float;
in vec3 vDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uTime;
out vec4 outColor;

float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * vnoise(p); p *= 2.03; a *= 0.5; }
  return v;
}

void main() {
  vec3 dir = normalize(vDir);
  float h = max(dir.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.34));
  col = mix(col, uZenith * 0.72, smoothstep(0.55, 1.0, h));
  float sun = max(dot(dir, uSunDir), 0.0);
  col += uSunColor * pow(sun, 3600.0) * 4.0;
  col += uSunColor * pow(sun, 90.0) * 0.16;
  col += uSunColor * pow(sun, 12.0) * 0.05;
  if (dir.y > 0.01) {
    vec2 p = dir.xz / max(dir.y, 0.06) * 1.5 + vec2(uTime * 0.004, uTime * 0.0012);
    float cloud = fbm(p * 0.8);
    float mask = smoothstep(0.52, 0.78, cloud) * smoothstep(0.015, 0.2, dir.y);
    vec3 cloudCol = mix(vec3(0.98, 0.99, 1.0), vec3(1.0, 0.94, 0.86), pow(sun, 1.6));
    col = mix(col, cloudCol, mask * 0.8);
  }
  outColor = vec4(col, 1.0);
}`;

const LINE_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
uniform mat4 uProj;
uniform mat4 uView;
void main() { gl_Position = uProj * uView * vec4(aPos, 1.0); }`;

const LINE_FS = `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 outColor;
void main() { outColor = uColor; }`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader failed');
  return shader;
}

function link(gl, vs, fs) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'program failed');
  return program;
}

/* ---------------- cube template for debris and motes ---------------- */

const CUBE_FACES = [
  { n: [1, 0, 0], shade: 0.84 },
  { n: [-1, 0, 0], shade: 0.74 },
  { n: [0, 1, 0], shade: 1.0 },
  { n: [0, -1, 0], shade: 0.5 },
  { n: [0, 0, 1], shade: 0.9 },
  { n: [0, 0, -1], shade: 0.78 },
];

function faceCorners(n) {
  const axis = n[0] !== 0 ? 0 : n[1] !== 0 ? 1 : 2;
  const t1 = (axis + 1) % 3;
  const t2 = (axis + 2) % 3;
  const base = n.map((v) => (v > 0 ? 1 : 0));
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => {
    const c = base.slice();
    c[t1] = a;
    c[t2] = b;
    return c;
  });
}

const CUBE_TEMPLATE = CUBE_FACES.map((face) => ({ shade: face.shade, corners: faceCorners(face.n) }));
const CUBE_UVS = [[0, 1], [1, 1], [1, 0], [0, 0]];
const CUBE_INDICES = [];
for (let f = 0; f < 6; f += 1) CUBE_INDICES.push(f * 4, f * 4 + 1, f * 4 + 2, f * 4, f * 4 + 2, f * 4 + 3);

/* ---------------- the renderer ---------------- */

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('Skybreak Isle needs WebGL2');

  const blockProgram = link(gl, BLOCK_VS, BLOCK_FS);
  const skyProgram = link(gl, SKY_VS, SKY_FS);
  const lineProgram = link(gl, LINE_VS, LINE_FS);

  const blockAt = {
    proj: gl.getUniformLocation(blockProgram, 'uProj'),
    view: gl.getUniformLocation(blockProgram, 'uView'),
    cam: gl.getUniformLocation(blockProgram, 'uCam'),
    atlas: gl.getUniformLocation(blockProgram, 'uAtlas'),
    tiles: gl.getUniformLocation(blockProgram, 'uTiles'),
    fogColor: gl.getUniformLocation(blockProgram, 'uFogColor'),
    fogNear: gl.getUniformLocation(blockProgram, 'uFogNear'),
    fogFar: gl.getUniformLocation(blockProgram, 'uFogFar'),
  };
  const skyAt = {
    forward: gl.getUniformLocation(skyProgram, 'uForward'),
    right: gl.getUniformLocation(skyProgram, 'uRight'),
    up: gl.getUniformLocation(skyProgram, 'uUp'),
    tanFov: gl.getUniformLocation(skyProgram, 'uTanFov'),
    aspect: gl.getUniformLocation(skyProgram, 'uAspect'),
    zenith: gl.getUniformLocation(skyProgram, 'uZenith'),
    horizon: gl.getUniformLocation(skyProgram, 'uHorizon'),
    sunColor: gl.getUniformLocation(skyProgram, 'uSunColor'),
    sunDir: gl.getUniformLocation(skyProgram, 'uSunDir'),
    time: gl.getUniformLocation(skyProgram, 'uTime'),
  };
  const lineAt = {
    proj: gl.getUniformLocation(lineProgram, 'uProj'),
    view: gl.getUniformLocation(lineProgram, 'uView'),
    color: gl.getUniformLocation(lineProgram, 'uColor'),
  };

  const atlas = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, atlas);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buildAtlas());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const skyBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), gl.STATIC_DRAW);
  const skyVao = gl.createVertexArray();
  gl.bindVertexArray(skyVao);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const highlightVao = gl.createVertexArray();
  const highlightBuffer = gl.createBuffer();
  gl.bindVertexArray(highlightVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, highlightBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(24 * 3), gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const STRIDE = 8;
  const MAX_CUBES = 720;
  const cubeData = new Float32Array(MAX_CUBES * 24 * STRIDE);
  const cubesVao = gl.createVertexArray();
  const cubesBuffer = gl.createBuffer();
  const cubesIndex = gl.createBuffer();
  gl.bindVertexArray(cubesVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, cubesBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, cubeData.byteLength, gl.DYNAMIC_DRAW);
  bindLayout();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cubesIndex);
  const cubeIndices = new Uint32Array(MAX_CUBES * 36);
  for (let i = 0; i < MAX_CUBES; i += 1) {
    for (let k = 0; k < 36; k += 1) cubeIndices[i * 36 + k] = CUBE_INDICES[k] + i * 24;
  }
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cubeIndices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  function bindLayout() {
    const sizes = [3, 2, 1, 1, 1];
    let offset = 0;
    for (let i = 0; i < sizes.length; i += 1) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, sizes[i], gl.FLOAT, false, STRIDE * 4, offset * 4);
      offset += sizes[i];
    }
  }

  const chunks = new Map();
  const chunkKeys = chunkList();
  const dirty = new Set();
  let worldRef = null;

  function uploadChunk(cx, cz) {
    const key = `${cx},${cz}`;
    const mesh = buildChunkMesh(worldRef, cx, cz);
    let chunk = chunks.get(key);
    if (!chunk) {
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      const indexBuffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      bindLayout();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
      gl.bindVertexArray(null);
      chunk = { vao, buffer, indexBuffer, count: 0 };
      chunks.set(key, chunk);
    }
    const verts = mesh.positions.length / 3;
    const packed = new Float32Array(verts * STRIDE);
    for (let i = 0; i < verts; i += 1) {
      const o = i * STRIDE;
      packed[o] = mesh.positions[i * 3];
      packed[o + 1] = mesh.positions[i * 3 + 1];
      packed[o + 2] = mesh.positions[i * 3 + 2];
      packed[o + 3] = mesh.uvs[i * 2];
      packed[o + 4] = mesh.uvs[i * 2 + 1];
      packed[o + 5] = mesh.tiles[i];
      packed[o + 6] = mesh.shades[i];
      packed[o + 7] = mesh.glows[i];
    }
    gl.bindVertexArray(chunk.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, chunk.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, packed, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, chunk.indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    chunk.count = mesh.count;
  }

  function markDirty(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    const lx = x - cx * CHUNK;
    const lz = z - cz * CHUNK;
    dirty.add(`${cx},${cz}`);
    if (lx === 0) dirty.add(`${cx - 1},${cz}`);
    if (lx === CHUNK - 1) dirty.add(`${cx + 1},${cz}`);
    if (lz === 0) dirty.add(`${cx},${cz - 1}`);
    if (lz === CHUNK - 1) dirty.add(`${cx},${cz + 1}`);
  }

  function markAllDirty() {
    for (const key of chunkKeys) dirty.add(`${key.cx},${key.cz}`);
  }

  function setWorld(world) {
    for (const chunk of chunks.values()) {
      gl.deleteBuffer(chunk.buffer);
      gl.deleteBuffer(chunk.indexBuffer);
      gl.deleteVertexArray(chunk.vao);
    }
    chunks.clear();
    worldRef = world;
    for (const { cx, cz } of chunkKeys) uploadChunk(cx, cz);
    dirty.clear();
  }

  function rebuildDirty(limit = 3) {
    let built = 0;
    for (const key of Array.from(dirty)) {
      dirty.delete(key);
      const [cx, cz] = key.split(',').map(Number);
      if (cx < 0 || cz < 0 || cx * CHUNK >= W || cz * CHUNK >= W) continue;
      uploadChunk(cx, cz);
      built += 1;
      if (built >= limit) break;
    }
    return built;
  }

  let width = 1;
  let height = 1;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (w !== width || h !== height) {
      width = w;
      height = h;
      canvas.width = w;
      canvas.height = h;
    }
    return { width, height };
  }

  const SUN_DIR = (() => {
    const v = [-0.52, 0.4, -0.76];
    const len = Math.hypot(v[0], v[1], v[2]);
    return v.map((c) => c / len);
  })();

  function drawSky(camera, time) {
    const tanFov = Math.tan(camera.fov / 2);
    gl.useProgram(skyProgram);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.bindVertexArray(skyVao);
    gl.uniform3fv(skyAt.forward, camera.forward);
    gl.uniform3fv(skyAt.right, camera.right);
    gl.uniform3fv(skyAt.up, camera.up);
    gl.uniform2f(skyAt.tanFov, tanFov, tanFov);
    gl.uniform1f(skyAt.aspect, width / height);
    gl.uniform3fv(skyAt.zenith, SKY.zenith);
    gl.uniform3fv(skyAt.horizon, SKY.horizon);
    gl.uniform3fv(skyAt.sunColor, SKY.sun);
    gl.uniform3fv(skyAt.sunDir, SUN_DIR);
    gl.uniform1f(skyAt.time, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
  }

  function drawBlocks(camera, proj, view, particleCount) {
    gl.useProgram(blockProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.uniform1i(blockAt.atlas, 0);
    gl.uniform1f(blockAt.tiles, ATLAS_COLUMNS);
    gl.uniformMatrix4fv(blockAt.proj, false, proj);
    gl.uniformMatrix4fv(blockAt.view, false, view);
    gl.uniform3fv(blockAt.cam, camera.eye);
    gl.uniform3fv(blockAt.fogColor, SKY.fog);
    gl.uniform1f(blockAt.fogNear, SKY.fogNear);
    gl.uniform1f(blockAt.fogFar, SKY.fogFar);
    for (const chunk of chunks.values()) {
      if (chunk.count === 0) continue;
      gl.bindVertexArray(chunk.vao);
      gl.drawElements(gl.TRIANGLES, chunk.count, gl.UNSIGNED_INT, 0);
    }
    if (particleCount > 0) {
      gl.bindVertexArray(cubesVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, cubesBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, cubeData.subarray(0, particleCount * 24 * STRIDE));
      gl.drawElements(gl.TRIANGLES, particleCount * 36, gl.UNSIGNED_INT, 0);
    }
    gl.bindVertexArray(null);
  }

  function drawHighlight(hit, proj, view) {
    if (!hit) return;
    const e = 0.006;
    const x0 = hit.x - e;
    const y0 = hit.y - e;
    const z0 = hit.z - e;
    const x1 = hit.x + 1 + e;
    const y1 = hit.y + 1 + e;
    const z1 = hit.z + 1 + e;
    const v = new Float32Array([
      x0, y0, z0, x1, y0, z0, x1, y0, z0, x1, y0, z1,
      x1, y0, z1, x0, y0, z1, x0, y0, z1, x0, y0, z0,
      x0, y1, z0, x1, y1, z0, x1, y1, z0, x1, y1, z1,
      x1, y1, z1, x0, y1, z1, x0, y1, z1, x0, y1, z0,
      x0, y0, z0, x0, y1, z0, x1, y0, z0, x1, y1, z0,
      x1, y0, z1, x1, y1, z1, x0, y0, z1, x0, y1, z1,
    ]);
    gl.useProgram(lineProgram);
    gl.uniformMatrix4fv(lineAt.proj, false, proj);
    gl.uniformMatrix4fv(lineAt.view, false, view);
    gl.uniform4f(lineAt.color, 0.02, 0.06, 0.1, 0.92);
    gl.bindVertexArray(highlightVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, highlightBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, v);
    gl.drawArrays(gl.LINES, 0, 24);
    gl.bindVertexArray(null);
  }

  const particles = [];

  function addParticle(entry) {
    if (particles.length >= MAX_CUBES) particles.shift();
    particles.push(entry);
  }

  function burstBreak(x, y, z, id) {
    const tile = BLOCKS[id] ? BLOCKS[id].tiles[1] : 3;
    for (let i = 0; i < 11; i += 1) {
      addParticle({
        x: x + 0.5 + (Math.random() - 0.5) * 0.7,
        y: y + 0.5 + (Math.random() - 0.5) * 0.7,
        z: z + 0.5 + (Math.random() - 0.5) * 0.7,
        size: 0.14 + Math.random() * 0.12,
        tile,
        glow: 0,
        life: 0.55 + Math.random() * 0.4,
        vx: (Math.random() - 0.5) * 3.6,
        vy: 1.4 + Math.random() * 2.6,
        vz: (Math.random() - 0.5) * 3.6,
        gravity: true,
      });
    }
  }

  function burstPlace(x, y, z, id) {
    const tile = BLOCKS[id] ? BLOCKS[id].tiles[1] : 3;
    for (let i = 0; i < 8; i += 1) {
      addParticle({
        x: x + Math.random(),
        y: y + 0.04,
        z: z + Math.random(),
        size: 0.09 + Math.random() * 0.08,
        tile,
        glow: 0,
        life: 0.34 + Math.random() * 0.22,
        vx: (Math.random() - 0.5) * 2.2,
        vy: 1.7 + Math.random(),
        vz: (Math.random() - 0.5) * 2.2,
        gravity: true,
      });
    }
  }

  function burstCrumble(x, z, top) {
    for (let i = 0; i < 12; i += 1) {
      const y = Math.max(2, top - Math.floor(Math.random() * 6));
      const id = worldRef.get(x, y, z) || BLOCK.STONE;
      addParticle({
        x: x + 0.12 + Math.random() * 0.76,
        y: y + 0.2 + Math.random() * 0.8,
        z: z + 0.12 + Math.random() * 0.76,
        size: 0.44 + Math.random() * 0.5,
        tile: BLOCKS[id].tiles[1],
        glow: 0,
        life: 2.6 + Math.random() * 2,
        vx: (Math.random() - 0.5) * 1.5,
        vy: (Math.random() - 0.42) * 1.5,
        vz: (Math.random() - 0.5) * 1.5,
        gravity: true,
      });
    }
  }

  /** A bright crystal mote: larger and longer-lived than debris so it reads in a still frame. */
  function addMote(x, y, z, strength = 1, life = 3.4) {
    addParticle({
      x,
      y,
      z,
      size: (0.14 + Math.random() * 0.12) * strength,
      tile: 9,
      glow: 0.5,
      life,
      vx: (Math.random() - 0.5) * 0.18,
      vy: 0.3 + Math.random() * 0.4,
      vz: (Math.random() - 0.5) * 0.18,
      gravity: false,
    });
  }

  function addBeamMote(x, y, z) {
    addParticle({
      x,
      y,
      z,
      size: 0.12 + Math.random() * 0.14,
      tile: 12,
      glow: 0.6,
      life: 3,
      vx: (Math.random() - 0.5) * 0.3,
      vy: 2.6 + Math.random() * 1.5,
      vz: (Math.random() - 0.5) * 0.3,
      gravity: false,
    });
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.gravity) p.vy -= 15 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function packParticles() {
    let cursor = 0;
    let count = 0;
    for (const p of particles) {
      if (cursor + 24 * STRIDE > cubeData.length) break;
      const scale = p.life < 0.25 ? p.size * Math.max(0.08, p.life / 0.25) : p.size;
      for (const face of CUBE_TEMPLATE) {
        for (let c = 0; c < 4; c += 1) {
          const corner = face.corners[c];
          cubeData[cursor++] = p.x + corner[0] * scale;
          cubeData[cursor++] = p.y + corner[1] * scale;
          cubeData[cursor++] = p.z + corner[2] * scale;
          cubeData[cursor++] = CUBE_UVS[c][0];
          cubeData[cursor++] = CUBE_UVS[c][1];
          cubeData[cursor++] = p.tile;
          cubeData[cursor++] = face.shade;
          cubeData[cursor++] = p.glow;
        }
      }
      count += 1;
    }
    return count;
  }

  function render(scene) {
    const { camera, hit, time } = scene;
    resize();
    gl.viewport(0, 0, width, height);
    gl.clearColor(SKY.fog[0], SKY.fog[1], SKY.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawSky(camera, time);
    const proj = perspective(camera.fov, width / height, 0.06, 420);
    const view = viewMatrix(camera.eye, camera.forward, camera.right, camera.up);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    drawBlocks(camera, proj, view, packParticles());
    drawHighlight(hit, proj, view);
    gl.bindVertexArray(null);
  }

  return {
    gl,
    render,
    setWorld,
    markDirty,
    markAllDirty,
    rebuildDirty,
    burstBreak,
    burstPlace,
    burstCrumble,
    addMote,
    addBeamMote,
    updateParticles,
    clearParticles: () => particles.splice(0, particles.length),
    particleCount: () => particles.length,
    pendingDirty: () => dirty.size,
    resize,
  };
}
