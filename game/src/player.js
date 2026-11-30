// The player: a small upright box that walks the isle under gravity, resolves its collisions one
// axis at a time, owns the first-person camera and reports whether a cell would be placed inside it.
import { PLAYER } from './config.js';

const EPS = 0.0015;
const HALF = PLAYER.width / 2;

export function createPlayer(world, spawn) {
  const p = {
    x: spawn.x,
    y: 34,
    z: spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 2.4,
    pitch: -0.16,
    onGround: false,
    bob: 0,
    walked: 0,
  };

  const forward = [0, 0, 0];
  const right = [0, 0, 0];
  const up = [0, 0, 0];

  function bounds() {
    return {
      minX: p.x - HALF,
      maxX: p.x + HALF,
      minY: p.y,
      maxY: p.y + PLAYER.height,
      minZ: p.z - HALF,
      maxZ: p.z + HALF,
    };
  }

  function placeOnGround(x, z) {
    p.x = x;
    p.z = z;
    const top = world.columnTop(Math.floor(x), Math.floor(z));
    p.y = top < 0 ? 34 : top + 1.02;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.onGround = top >= 0;
  }

  /** Move along one axis, then push back out of every solid cell the body now overlaps. */
  function moveAxis(axis, delta) {
    if (delta === 0) return false;
    if (axis === 0) p.x += delta;
    else if (axis === 1) p.y += delta;
    else p.z += delta;
    const b = bounds();
    const x0 = Math.floor(b.minX + EPS);
    const x1 = Math.floor(b.maxX - EPS);
    const y0 = Math.floor(b.minY + EPS);
    const y1 = Math.floor(b.maxY - EPS);
    const z0 = Math.floor(b.minZ + EPS);
    const z1 = Math.floor(b.maxZ - EPS);
    let hitEdge = false;
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) {
          if (!world.solid(x, y, z)) continue;
          let face;
          if (axis === 0) face = delta > 0 ? x - HALF - EPS : x + 1 + HALF + EPS;
          else if (axis === 1) face = delta > 0 ? y - PLAYER.height - EPS : y + 1 + EPS;
          else face = delta > 0 ? z - HALF - EPS : z + 1 + HALF + EPS;
          if (!hitEdge) {
            hitEdge = true;
            if (axis === 0) p.x = face;
            else if (axis === 1) p.y = face;
            else p.z = face;
            continue;
          }
          if (axis === 1) {
            p.y = delta > 0 ? Math.min(p.y, face) : Math.max(p.y, face);
          } else if (axis === 0) {
            p.x = delta > 0 ? Math.min(p.x, face) : Math.max(p.x, face);
          } else {
            p.z = delta > 0 ? Math.min(p.z, face) : Math.max(p.z, face);
          }
        }
      }
    }
    if (hitEdge) {
      if (axis === 0) p.vx = 0;
      if (axis === 1) {
        if (delta < 0) p.onGround = true;
        p.vy = 0;
      }
      if (axis === 2) p.vz = 0;
    }
    return hitEdge;
  }

  /** Walk horizontally, and step up a single block rather than stopping at every terrace. */
  function stepAxis(axis, delta) {
    const start = { x: p.x, y: p.y, z: p.z, vx: p.vx, vz: p.vz };
    if (!moveAxis(axis, delta) || !p.onGround) return;
    const stuck = { x: p.x, y: p.y, z: p.z, vx: p.vx, vz: p.vz };
    p.x = start.x;
    p.y = start.y + 1.02;
    p.z = start.z;
    p.vx = start.vx;
    p.vz = start.vz;
    if (moveAxis(axis, delta)) {
      p.x = stuck.x;
      p.y = stuck.y;
      p.z = stuck.z;
      p.vx = stuck.vx;
      p.vz = stuck.vz;
    } else {
      p.vy = 0;
    }
  }

  function refreshCamera() {
    const cp = Math.cos(p.pitch);
    forward[0] = Math.sin(p.yaw) * cp;
    forward[1] = Math.sin(p.pitch);
    forward[2] = -Math.cos(p.yaw) * cp;
    right[0] = Math.cos(p.yaw);
    right[1] = 0;
    right[2] = Math.sin(p.yaw);
    up[0] = right[1] * forward[2] - right[2] * forward[1];
    up[1] = right[2] * forward[0] - right[0] * forward[2];
    up[2] = right[0] * forward[1] - right[1] * forward[0];
  }

  function update(dt, move) {
    const speed = move.sprint ? PLAYER.sprint : PLAYER.walk;
    let wx = 0;
    let wz = 0;
    if (move.forward) {
      wx += Math.sin(p.yaw);
      wz -= Math.cos(p.yaw);
    }
    if (move.back) {
      wx -= Math.sin(p.yaw);
      wz += Math.cos(p.yaw);
    }
    if (move.left) {
      wx -= Math.cos(p.yaw);
      wz -= Math.sin(p.yaw);
    }
    if (move.right) {
      wx += Math.cos(p.yaw);
      wz += Math.sin(p.yaw);
    }
    const length = Math.hypot(wx, wz);
    if (length > 0) {
      wx = (wx / length) * speed;
      wz = (wz / length) * speed;
    }
    const grip = p.onGround ? 16 : 4.5;
    p.vx += (wx - p.vx) * Math.min(1, grip * dt);
    p.vz += (wz - p.vz) * Math.min(1, grip * dt);

    if (move.jump && p.onGround) {
      p.vy = PLAYER.jump;
      p.onGround = false;
    }
    p.vy = Math.max(-42, p.vy - PLAYER.gravity * dt);

    p.onGround = false;
    moveAxis(1, p.vy * dt);
    stepAxis(0, p.vx * dt);
    stepAxis(2, p.vz * dt);

    const pace = Math.hypot(p.vx, p.vz);
    p.bob += pace * dt * 1.8;
    p.walked += pace * dt;
    refreshCamera();
  }

  function eye() {
    const sway = p.onGround ? Math.sin(p.bob * 4.4) * Math.min(0.045, Math.hypot(p.vx, p.vz) * 0.006) : 0;
    return [p.x, p.y + PLAYER.eye + sway, p.z];
  }

  function intersectsBlock(x, y, z) {
    const b = bounds();
    return b.maxX > x + EPS && b.minX < x + 1 - EPS && b.maxY > y + EPS && b.minY < y + 1 - EPS && b.maxZ > z + EPS && b.minZ < z + 1 - EPS;
  }

  function camera() {
    return { eye: eye(), forward: forward.slice(), right: right.slice(), up: up.slice(), fov: (74 * Math.PI) / 180 };
  }

  refreshCamera();
  return { p, update, camera, placeOnGround, intersectsBlock, bounds, refreshCamera };
}
