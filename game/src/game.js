// The run itself: mining and placing, the strain that hurries the crumble, rings of the isle falling
// away, crystal pickups, the summit beacon win and the two ways to lose. It also owns the cameras:
// the first-person one, the title orbit and whatever a screenshot scene asks to hold.
import { BLOCK, BLOCKS, CRUMBLE, CRYSTALS, HOTBAR, ISLAND, PLAYER, SPAWN } from './config.js';
import { createPlayer } from './player.js';
import { createWorld } from './world.js';

export const MODE = { TITLE: 'title', PLAY: 'play', END: 'end' };

function lookCamera(eye, target, fov) {
  const forward = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const length = Math.hypot(forward[0], forward[1], forward[2]) || 1;
  forward[0] /= length;
  forward[1] /= length;
  forward[2] /= length;
  const right = [-forward[2], 0, forward[0]];
  const rl = Math.hypot(right[0], right[1], right[2]) || 1;
  right[0] /= rl;
  right[1] = 0;
  right[2] /= rl;
  const up = [
    right[1] * forward[2] - right[2] * forward[1],
    right[2] * forward[0] - right[0] * forward[2],
    right[0] * forward[1] - right[1] * forward[0],
  ];
  return { eye, forward, right, up, fov };
}

const HINT_START = 'Six sky crystals are buried in the isle — follow the glimmer';

export function createGame({ renderer, ui, audio, input }) {
  let world = null;
  let player = null;
  let mode = MODE.TITLE;
  let seed = 1;
  let cameraOverride = null;
  let time = 0;
  let mineTarget = null;
  let mineProgress = 0;
  let digClock = 0;
  let moteClock = 0;
  let stepClock = 0;
  let crumblePaused = false;
  let ended = false;

  const run = {
    crystals: 0,
    score: 0,
    mined: 0,
    placed: 0,
    inventory: {},
    selected: 0,
    strain: 0,
    crumbleTimer: CRUMBLE.firstDelay,
    elapsed: 0,
    hint: HINT_START,
  };

  function resetRun() {
    run.crystals = 0;
    run.score = 0;
    run.mined = 0;
    run.placed = 0;
    run.inventory = {};
    for (const id of HOTBAR) run.inventory[id] = 0;
    run.selected = 0;
    run.strain = 0;
    run.crumbleTimer = CRUMBLE.firstDelay;
    run.elapsed = 0;
    run.hint = HINT_START;
    mineTarget = null;
    mineProgress = 0;
    digClock = 0;
    moteClock = 0;
    stepClock = 0;
    crumblePaused = false;
    ended = false;
  }

  /** Build a fresh isle and set the player down on it, facing the summit. */
  function newRun(nextSeed) {
    seed = nextSeed >>> 0;
    world = createWorld(seed);
    player = createPlayer(world, SPAWN);
    player.placeOnGround(SPAWN.x, SPAWN.z);
    player.p.yaw = Math.atan2(ISLAND.center - SPAWN.x, SPAWN.z - ISLAND.center);
    player.p.pitch = -0.05;
    player.refreshCamera();
    resetRun();
    renderer.clearParticles();
    renderer.setWorld(world);
    return world;
  }

  function startRun(nextSeed) {
    newRun(nextSeed);
    mode = MODE.PLAY;
    cameraOverride = null;
    input.clear();
    ui.showHud();
    ui.update(hudState());
    audio.unlock();
    input.lock();
  }

  function islandPercent() {
    if (!world) return 100;
    return (world.state.columnsAlive / Math.max(1, world.state.initialColumns)) * 100;
  }

  function computeScore() {
    return Math.round(run.crystals * 900 + run.placed * 20 + islandPercent() * 6 + run.elapsed * 1.5);
  }

  function hudState() {
    return {
      crystals: run.crystals,
      islandPct: islandPercent(),
      score: computeScore(),
      strain: run.strain,
      selected: run.selected,
      inventory: run.inventory,
      hint: run.hint,
    };
  }

  function aim() {
    if (!player || !world) return null;
    const camera = player.camera();
    return world.raycast(camera.eye[0], camera.eye[1], camera.eye[2], camera.forward[0], camera.forward[1], camera.forward[2], PLAYER.reach);
  }

  function toast(text) {
    ui.toast(text);
  }

  function endRun(win, title, reason, tip) {
    if (ended) return;
    ended = true;
    mode = MODE.END;
    cameraOverride = null;
    mineProgress = 0;
    run.score = computeScore();
    audio[win ? 'win' : 'fail']();
    input.unlock();
    ui.setMining(0);
    ui.showEnd({ win, title, reason, crystals: run.crystals, score: run.score, island: Math.round(islandPercent()), tip });
  }

  function breakBlock(hit) {
    const id = world.dig(hit.x, hit.y, hit.z);
    if (id === BLOCK.AIR) return;
    run.mined += 1;
    renderer.markDirty(hit.x, hit.z);
    if (id === BLOCK.CRYSTAL) {
      const crystal = world.state.crystals.find((c) => !c.taken && c.x === hit.x && c.y === hit.y && c.z === hit.z);
      if (crystal) crystal.taken = true;
      run.crystals += 1;
      run.strain = Math.min(1, run.strain + CRUMBLE.strainPerMine * 2);
      renderer.burstBreak(hit.x, hit.y, hit.z, id);
      for (let i = 0; i < 18; i += 1) {
        renderer.addMote(hit.x + Math.random(), hit.y + 0.4 + Math.random() * 1.6, hit.z + Math.random(), 1.5, 3);
      }
      audio.crystal();
      if (run.crystals >= CRYSTALS) {
        run.hint = 'All six! Set a block in the summit rune ring to raise the beacon';
        toast('Six crystals — light the summit ring!');
        const pad = world.state.pad;
        for (let i = 0; i < 30; i += 1) {
          renderer.addMote(pad.x + 0.2 + Math.random() * 0.8, pad.y + Math.random() * 4, pad.z + 0.2 + Math.random() * 0.8, 1.4, 4);
        }
      } else {
        run.hint = `${CRYSTALS - run.crystals} crystals still buried — follow the glimmer`;
        toast(`Sky crystal ${run.crystals} of ${CRYSTALS}`);
      }
    } else {
      const drop = BLOCKS[id].drop || id;
      run.inventory[drop] = (run.inventory[drop] || 0) + 1;
      run.strain = Math.min(1, run.strain + CRUMBLE.strainPerMine);
      renderer.burstBreak(hit.x, hit.y, hit.z, id);
      audio.breakBlock();
    }
  }

  function placeBlock(hit) {
    const id = HOTBAR[run.selected];
    if ((run.inventory[id] || 0) <= 0) {
      audio.warn();
      toast('You have none of that block');
      return;
    }
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    if (world.get(x, y, z) !== BLOCK.AIR) return;
    if (player.intersectsBlock(x, y, z)) return;
    const pad = world.state.pad;
    const onPad = Math.abs(x - pad.x) <= 1 && Math.abs(z - pad.z) <= 1 && y >= pad.y && y <= pad.y + 2;
    if (onPad && run.crystals < CRYSTALS) {
      audio.warn();
      toast(`${CRYSTALS - run.crystals} crystals still missing`);
      return;
    }
    world.set(x, y, z, id);
    run.inventory[id] -= 1;
    run.placed += 1;
    run.strain = Math.min(1, run.strain + CRUMBLE.strainPerPlace);
    renderer.markDirty(x, z);
    renderer.burstPlace(x, y, z, id);
    audio.place();
    if (onPad) {
      world.set(x, y, z, BLOCK.BEACON);
      world.state.beaconLit = true;
      renderer.markDirty(x, z);
      for (let i = 0; i < 110; i += 1) renderer.addBeamMote(x + Math.random(), y + Math.random() * 12, z + Math.random());
      endRun(true, 'The beacon burns', 'Your beacon catches the sky and the isle holds — for now.', 'Every crystal found, one last build, and the edge lost the race.');
    }
  }

  function triggerCrumble() {
    const fallen = world.crumble(CRUMBLE.step);
    if (fallen.length === 0) return;
    audio.crumble();
    for (const column of fallen) {
      renderer.markDirty(column.x, column.z);
      renderer.burstCrumble(column.x, column.z, column.top);
    }
    toast('The rim gives way');
    if (run.crystals < CRYSTALS) run.hint = 'The edge is falling away — keep moving';
  }

  function update(dt) {
    time += dt;
    if (mode !== MODE.PLAY || !world) {
      if (mode === MODE.END) renderer.updateParticles(dt);
      return;
    }
    if (!player) return;

    const mouse = input.take();
    player.p.yaw += mouse.dx * 0.0024;
    player.p.pitch = Math.max(-1.45, Math.min(1.45, player.p.pitch - mouse.dy * 0.0024));

    for (const code of input.takePressed()) {
      if (code.startsWith('Digit')) {
        const picked = Number(code.slice(5)) - 1;
        if (picked >= 0 && picked < HOTBAR.length) {
          run.selected = picked;
          audio.ui();
        }
      } else if (code === 'KeyM') {
        const muted = audio.toggleMute();
        toast(muted ? 'Sound off' : 'Sound on');
      } else if (code === 'KeyR') {
        startRun((Math.random() * 1e9) | 0);
        return;
      }
    }

    const before = player.p.walked;
    player.update(dt, input.move());
    if (player.p.walked - before > 0 && player.p.onGround) {
      stepClock -= dt;
      if (stepClock <= 0) {
        stepClock = 0.34;
        audio.step();
      }
    }
    run.elapsed += dt;
    run.strain = Math.max(0, run.strain - CRUMBLE.strainCool * dt);

    const hit = aim();
    const targetKey = hit ? `${hit.x},${hit.y},${hit.z}` : null;
    if (targetKey !== mineTarget) {
      mineTarget = targetKey;
      mineProgress = 0;
    }

    if (hit && mouse.left) {
      const hardness = Math.max(0.12, BLOCKS[hit.id].hardness);
      mineProgress += dt / hardness;
      digClock -= dt;
      if (digClock <= 0) {
        digClock = 0.15;
        audio.dig();
      }
      if (mineProgress >= 1) {
        breakBlock(hit);
        mineProgress = 0;
        mineTarget = null;
      }
    } else {
      mineProgress = 0;
      digClock = 0;
    }
    ui.setMining(mineProgress);

    if (mouse.clickRight && hit) placeBlock(hit);
    if (mode === MODE.END) return;

    if (!crumblePaused) {
      run.crumbleTimer -= dt;
      if (run.crumbleTimer <= 0) {
        triggerCrumble();
        run.crumbleTimer = world.crumbleInterval(run.strain);
      }
    }

    // Buried crystals send a thin glimmer of motes up through the moss above them.
    moteClock -= dt;
    if (moteClock <= 0) {
      moteClock = 0.14;
      const left = world.state.crystals.filter((crystal) => !crystal.taken);
      if (left.length > 0) {
        const crystal = left[(Math.random() * left.length) | 0];
        const top = world.columnTop(crystal.x, crystal.z);
        if (top >= 0) {
          renderer.addMote(crystal.x + 0.25 + Math.random() * 0.5, top + 0.7 + Math.random() * 2.2, crystal.z + 0.25 + Math.random() * 0.5, 1.15, 2.8);
        }
      }
      if (run.crystals >= CRYSTALS) {
        const pad = world.state.pad;
        renderer.addBeamMote(pad.x + 0.15 + Math.random() * 0.7, pad.y + Math.random() * 3.4, pad.z + 0.15 + Math.random() * 0.7);
      }
    }

    renderer.updateParticles(dt);
    renderer.rebuildDirty(2);

    if (player.p.y < -2) {
      endRun(false, 'The isle broke away', 'You stepped into the open sky and fell.', 'Keep to the middle, and watch the rim.');
      return;
    }
    if (islandPercent() < CRUMBLE.failFraction * 100) {
      endRun(false, 'The isle is too small', 'The crumble ate the ground out from under the run.', 'Mine less, move faster, and raise the beacon sooner.');
      return;
    }

    run.score = computeScore();
    ui.update(hudState());
  }

  function camera() {
    if (cameraOverride) return cameraOverride;
    if (mode === MODE.TITLE || !player) {
      const angle = time * 0.05;
      const eye = [ISLAND.center + Math.cos(angle) * 30, 32, ISLAND.center + Math.sin(angle) * 30];
      return lookCamera(eye, [ISLAND.center, 15.5, ISLAND.center], (56 * Math.PI) / 180);
    }
    return player.camera();
  }

  function render() {
    renderer.render({ camera: camera(), hit: mode === MODE.PLAY ? aim() : null, time });
  }

  /** Advance only visuals: the screenshot scenes stage a frame and then hold it. */
  function animate(dt) {
    time += dt;
    renderer.updateParticles(dt);
    renderer.rebuildDirty(64);
  }

  /** Aim the player at a world point, keeping their feet where they are. */
  function lookAtPlayer(x, y, z) {
    const eye = player.camera().eye;
    const dx = x - eye[0];
    const dy = y - eye[1];
    const dz = z - eye[2];
    player.p.yaw = Math.atan2(dx, -dz);
    player.p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    player.refreshCamera();
  }

  const debug = {
    teleport(x, y, z) {
      player.p.x = x;
      player.p.y = y;
      player.p.z = z;
      player.p.vx = 0;
      player.p.vy = 0;
      player.p.vz = 0;
      player.refreshCamera();
    },
    look(yaw, pitch) {
      player.p.yaw = yaw;
      player.p.pitch = pitch;
      player.refreshCamera();
    },
    lookAt: lookAtPlayer,
    pauseCrumble(value = true) {
      crumblePaused = value;
    },
    forceCrumble() {
      triggerCrumble();
    },
    columnsAlive() {
      return { alive: world.state.columnsAlive, initial: world.state.initialColumns };
    },
    crystals() {
      return world.state.crystals.map((c) => ({ ...c }));
    },
    pad() {
      return { ...world.state.pad, inner: world.state.pad.inner.map((c) => ({ ...c })) };
    },
    surfaceTop(x, z) {
      return world.columnTop(x, z);
    },
  };

  return {
    run,
    ui,
    audio,
    renderer,
    debug,
    get mode() {
      return mode;
    },
    get world() {
      return world;
    },
    get player() {
      return player;
    },
    get seed() {
      return seed;
    },
    newRun,
    startRun,
    update,
    render,
    animate,
    camera,
    aim,
    breakBlock,
    placeBlock,
    triggerCrumble,
    islandPercent,
    computeScore,
    lookCamera,
    setCamera(override) {
      cameraOverride = override;
    },
    setMode(next) {
      mode = next;
    },
    setHint(text) {
      run.hint = text;
      ui.update(hudState());
    },
    finish(win, title, reason, tip) {
      endRun(win, title, reason, tip);
    },
    hudState,
    lookAtPlayer,
  };
}
