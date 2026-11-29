// Toppleworks — screenshot scenes: deterministic staged moments of the game.
// One clear job: given ?shot=<name>, build a scene with the game's own spawn
// functions, run a fixed number of physics steps, and freeze it so a browser
// screenshot shows the real game at its best. These scenes are only ever
// used to take the entry's screenshots; normal play never reads them.

import { WORLD } from './config.js';
import { makeWorld, stepWorld, addJoint } from './physics.js';
import { makeGameState, buildScene, spawnPart, fireCannon, burst } from './world.js';

const STEPS = 1 / 60;

// Runs the world a fixed number of steps with no randomness beyond the seed.
function settle(world, state, steps, sfx) {
  for (let i = 0; i < steps; i++) {
    stepWorld(world, STEPS, () => {});
  }
}

export function buildShot(name) {
  const world = makeWorld();
  const state = makeGameState();

  if (name === 'cover') {
    // A busy yard: a half-built tower, balls mid-bounce, TNT and a cannon.
    buildScene(world, state, 'free');
    state.running = true;
    state.mode = 'run';
    spawnPart(world, 'block', 880, 420, 0.1);
    spawnPart(world, 'plank', 880, 380, -0.08);
    spawnPart(world, 'ball', 700, 300, 0);
    spawnPart(world, 'ball', 760, 200, 0);
    const b = spawnPart(world, 'ball', 420, 240, 0);
    b.vx = 260;
    b.vy = -320;
    settle(world, state, 55);
    state.message = 'Build it. Break it. Toppleworks.';
    state.messageUntil = 99;
    return { world, state };
  }

  if (name === 'collapse') {
    // The tower challenge, a cannonball already smashed into the middle of
    // the tower: blocks tilting and flying, gold crate still airborne.
    buildScene(world, state, 'topple');
    state.running = true;
    state.mode = 'run';
    state.cannon.angle = -0.28;
    // Three cannonballs into the wooden middle of the tower, one level
    // apart, so the upper half loses its support and comes down while the
    // gold crate is still falling.
    const shots = [
      { x: 700, y: 520, vx: 1150, vy: -40 },
      { x: 680, y: 450, vx: 1100, vy: -90 },
    ];
    for (const s of shots) {
      const ball = fireCannon(world, state, null);
      if (ball) {
        ball.x = s.x;
        ball.y = s.y;
        ball.vx = s.vx;
        ball.vy = s.vy;
      }
    }
    settle(world, state, 70);
    state.message = 'One good shot and the whole tower comes down.';
    state.messageUntil = 99;
    return { world, state };
  }

  if (name === 'bridge') {
    // A plank bridge over the chasm, welded plank-to-plank the way a player
    // builds it, the cart halfway across it.
    buildScene(world, state, 'bridge');
    state.running = true;
    state.mode = 'run';
    // Lay a bridge of planks and beams across the gap, each end resting on
    // solid ground, the middle welded together so it holds the cart.
    const gy = WORLD.groundY;
    const p1 = spawnPart(world, 'plank', 500, gy - 12, 0.01);
    const p2 = spawnPart(world, 'plank', 620, gy - 12, -0.01);
    const p3 = spawnPart(world, 'plank', 740, gy - 12, 0.01);
    if (p1 && p2) addJoint(world, 'weld', p1, p2, 60, 0, -60, 0);
    if (p2 && p3) addJoint(world, 'weld', p2, p3, 60, 0, -60, 0);
    settle(world, state, 30);
    // Drive the cart onto the bridge and freeze it mid-crossing: wheels sit
    // on the bridge deck (top at gy - 23), body pinned above them.
    state.driveOn = true;
    state.cart.body.x = 640;
    state.cart.body.y = 649;
    state.cart.wheelL.x = 610;
    state.cart.wheelL.y = 667;
    state.cart.wheelR.x = 710;
    state.cart.wheelR.y = 667;
    state.cart.body.vx = 160;
    state.cart.wheelL.vx = 160;
    state.cart.wheelR.vx = 160;
    settle(world, state, 14);
    state.message = 'Build the bridge, then drive the cart across.';
    state.messageUntil = 99;
    return { world, state };
  }

  if (name === 'result') {
    // The win moment: golden crate on the ground, banner and stars showing.
    buildScene(world, state, 'topple');
    state.running = true;
    state.mode = 'run';
    const g = state.goldCrate;
    if (g) {
      g.x = 820;
      g.y = WORLD.groundY - 32;
      g.vx = 0;
      g.vy = 0;
      g.angle = 0.3;
    }
    // Scatter a few toppled blocks around it.
    spawnPart(world, 'block', 700, WORLD.groundY - 32, 0.5);
    spawnPart(world, 'plank', 900, WORLD.groundY - 11, 0.15);
    spawnPart(world, 'ball', 600, WORLD.groundY - 26, 0);
    settle(world, state, 20);
    state.won = true;
    state.winText = 'Golden crate down!';
    state.stars = 3;
    state.score = 3250;
    state.ballsFired = 2;
    state.partsPlaced = 0;
    burst(state, 640, 300, 50, '#ffd23e', 400);
    burst(state, 640, 300, 30, '#58b368', 320);
    state.message = 'Three stars — two balls, one very good shot.';
    state.messageUntil = 99;
    return { world, state };
  }

  return null;
}

export const SHOT_NAMES = ['cover', 'collapse', 'bridge', 'result'];

export { addJoint };
