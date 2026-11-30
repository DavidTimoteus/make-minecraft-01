// The screenshot scenes behind ?shot=cover|mine|crumble|title. Each builds a fresh isle from a fixed
// seed, plays the real rules forward (dig a shallow pit, stack a few blocks, let the rim fall), fills
// the HUD with the run's own numbers, points a camera, then raises window.__shotReady.
import { BLOCK, CRYSTALS, ISLAND } from './config.js';
import { MODE } from './game.js';

function refreshHud(game) {
  game.ui.showHud();
  game.ui.update(game.hudState());
}

function dig(game, x, y, z) {
  const id = game.world.dig(x, y, z);
  if (id !== BLOCK.AIR) game.renderer.markDirty(x, z);
}

function build(game, x, y, z, id) {
  if (game.world.get(x, y, z) !== BLOCK.AIR) return;
  game.world.set(x, y, z, id);
  game.renderer.markDirty(x, z);
}

function finishEdits(game) {
  game.renderer.markAllDirty();
  game.renderer.rebuildDirty(200);
}

/** Glimmer plumes above buried crystals: tall enough that a still frame shows the whole trail. */
function glimmer(game, points, per = 9) {
  points.forEach((point) => {
    const top = game.world.columnTop(point.x, point.z);
    if (top < 0) return;
    for (let i = 0; i < per; i += 1) {
      game.renderer.addMote(
        point.x + 0.2 + Math.random() * 0.6,
        top + 0.35 + Math.random() * 4.6,
        point.z + 0.2 + Math.random() * 0.6,
        1.3,
        16 + Math.random() * 8,
      );
    }
  });
}

function settle(frames = 8) {
  let left = frames;
  const tick = () => {
    left -= 1;
    if (left <= 0) {
      window.__shotReady = true;
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** The whole isle from a high three-quarter angle, with a worked quarry on its near slope. */
function stageCover(game) {
  game.newRun(90210);
  game.setMode(MODE.PLAY);
  const { world } = game;
  const cx = Math.round(ISLAND.center);
  const cz = Math.round(ISLAND.center);
  const qx = cx - 7;
  const qz = cz + 7;
  const top = world.columnTop(qx, qz);

  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dz = -1; dz <= 1; dz += 1) {
      dig(game, qx + dx, top, qz + dz);
      if (Math.abs(dx) + Math.abs(dz) < 2) dig(game, qx + dx, top - 1, qz + dz);
    }
  }
  build(game, qx + 2, top, qz, BLOCK.STONE);
  build(game, qx + 2, top + 1, qz, BLOCK.WOOD);
  build(game, qx + 2, top + 2, qz, BLOCK.STONE);
  build(game, qx + 3, top, qz + 1, BLOCK.SAND);

  game.player.placeOnGround(cx - 3.5, cz + 2.5);
  game.run.crystals = 3;
  game.run.placed = 6;
  game.run.mined = 27;
  game.run.elapsed = 68;
  game.run.strain = 0.38;
  game.run.inventory = { 2: 15, 3: 8, 4: 5, 5: 4, 6: 9 };
  game.run.selected = 1;
  game.run.hint = '3 crystals still buried — follow the glimmer';
  game.renderer.burstBreak(qx, top - 1, qz, BLOCK.STONE);
  glimmer(game, world.state.crystals.slice(0, 4), 8);
  for (let i = 0; i < 12; i += 1) {
    game.renderer.addMote(cx - 4 + Math.random() * 8, 28 + Math.random() * 3, cz - 4 + Math.random() * 8, 1.2, 14);
  }
  finishEdits(game);
  refreshHud(game);

  // The cover puts its HUD strip in the upper band so the whole picture reads in a 768x480 crop.
  document.body.classList.add('shot-cover');
  game.setCamera(game.lookCamera([cx - 31, 25, cz + 31], [cx, 16.5, cz], (52 * Math.PI) / 180));
  settle();
}

/** At the edge of a shallow pit, looking out past terrain and a tree to the crumbling rim and sky. */
function stageMine(game) {
  game.newRun(4242);
  game.setMode(MODE.PLAY);
  const { world } = game;
  const cx = ISLAND.center;
  const cz = ISLAND.center;
  // The tree with the most open ground around it, so no second crown crowds the camera.
  const tree = world.state.trees.reduce((best, t) => {
    const open = world.state.trees.reduce((near, other) => {
      if (other === t) return near;
      return Math.min(near, Math.hypot(other.x - t.x, other.z - t.z));
    }, 99);
    return !best || open > best.open ? { ...t, open } : best;
  }, null) || { x: Math.round(cx) + 10, z: Math.round(cz) - 3, top: 22, open: 9 };

  // Stand along the rim beside the tree so both the tree and the broken edge are in view ahead.
  const bearing = Math.atan2(tree.z + 0.5 - cz, tree.x + 0.5 - cx);
  const camA = bearing - 0.46;
  const camR = Math.hypot(tree.x + 0.5 - cx, tree.z + 0.5 - cz) - 6.2;
  const camX = cx + Math.cos(camA) * camR;
  const camZ = cz + Math.sin(camA) * camR;
  const pitA = bearing - 0.1;
  const px = Math.round(cx + Math.cos(pitA) * (camR + 3.2));
  const pz = Math.round(cz + Math.sin(pitA) * (camR + 3.2));
  const top = world.columnTop(px, pz);

  // A shallow pit, one to two blocks deep, with a small stair of placed blocks at its lip.
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dz = -1; dz <= 1; dz += 1) {
      dig(game, px + dx, top, pz + dz);
      if (Math.abs(dx) + Math.abs(dz) < 2) dig(game, px + dx, top - 1, pz + dz);
    }
  }
  build(game, px + 2, top, pz, BLOCK.STONE);
  build(game, px + 2, top + 1, pz, BLOCK.STONE);
  build(game, px + 2, top, pz + 1, BLOCK.SAND);

  game.player.placeOnGround(camX, camZ);
  game.run.crystals = 2;
  game.run.mined = 19;
  game.run.placed = 8;
  game.run.elapsed = 47;
  game.run.strain = 0.66;
  game.run.inventory = { 2: 6, 3: 9, 4: 2, 5: 3, 6: 11 };
  game.run.selected = 2;
  game.run.hint = '4 crystals still buried — follow the glimmer';

  // Two rings fall so the rim past the tree is broken and still shedding debris.
  game.triggerCrumble();
  game.triggerCrumble();
  game.renderer.burstBreak(px - 1, top, pz + 1, BLOCK.DIRT);
  game.renderer.burstBreak(px + 1, top - 1, pz, BLOCK.GRASS);
  glimmer(game, world.state.crystals.filter((c) => !c.taken).slice(0, 3), 7);
  finishEdits(game);

  game.ui.setMining(0.55);
  const eyeTop = world.columnTop(Math.floor(camX), Math.floor(camZ));
  const eye = [camX, eyeTop + 1.9, camZ];
  const aimA = bearing + 0.12;
  const aim = [cx + Math.cos(aimA) * (camR + 12), eye[1] - 3.4, cz + Math.sin(aimA) * (camR + 12)];
  game.setCamera(game.lookCamera(eye, aim, (72 * Math.PI) / 180));
  refreshHud(game);
  settle();
}

/** The twist at work: several rings gone, debris falling past the new cliff. */
function stageCrumble(game) {
  game.newRun(1337);
  game.setMode(MODE.PLAY);
  const { world } = game;
  const cx = Math.round(ISLAND.center);
  const cz = Math.round(ISLAND.center);

  for (let i = 0; i < 8; i += 1) game.triggerCrumble();

  const px = cx + 6;
  const pz = cz + 4;
  game.player.placeOnGround(px, pz);
  game.player.p.yaw = 0.9;
  game.player.p.pitch = -0.12;
  game.player.refreshCamera();

  game.run.crystals = 4;
  game.run.mined = 34;
  game.run.placed = 7;
  game.run.elapsed = 88;
  game.run.strain = 0.9;
  game.run.inventory = { 2: 4, 3: 10, 4: 1, 5: 2, 6: 8 };
  game.run.selected = 1;
  game.run.hint = 'The edge is falling away — keep moving';
  glimmer(game, world.state.crystals.filter((c) => !c.taken).slice(0, 3), 6);
  finishEdits(game);
  refreshHud(game);

  game.setCamera(game.lookCamera([cx + 34, 27, cz + 30], [cx + 3, 15, cz + 2], (52 * Math.PI) / 180));
  settle();
}

/** The title card over a large, bright, three-quarter view of the isle. */
function stageTitle(game) {
  game.newRun(90210);
  game.setMode(MODE.TITLE);
  game.ui.showTitle(12480);
  game.ui.els.hud.classList.add('hidden');
  glimmer(game, game.world.state.crystals.slice(0, 5), 6);
  finishEdits(game);
  const cx = ISLAND.center;
  game.setCamera(game.lookCamera([cx - 23, 29, cx + 25], [cx, 16.5, cx], (58 * Math.PI) / 180));
  settle();
}

export function stageShot(name, game) {
  document.body.classList.remove('shot-cover');
  if (name === 'cover') stageCover(game);
  else if (name === 'mine') stageMine(game);
  else if (name === 'crumble') stageCrumble(game);
  else stageTitle(game);
  window.__shotName = name;
  window.__crystalGoal = CRYSTALS;
}
