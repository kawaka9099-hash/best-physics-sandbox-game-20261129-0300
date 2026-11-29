// Toppleworks — the world: scenes, challenges, goals and scoring.
// One clear job: build starting scenes from parts, watch the win conditions
// and keep the score. It never draws and never reads input.

import { WORLD, MATERIALS, PARTS, CHALLENGES } from './config.js';
import { makeBody, makeWorld, addBody, addJoint, explode } from './physics.js';
import { makeRng } from './random.js';

export function makeGameState() {
  return {
    challengeId: 'topple',
    running: false,
    mode: 'build', // 'build' | 'run'
    score: 0,
    ballsFired: 0,
    partsPlaced: 0,
    timeRunning: 0,
    won: false,
    winText: '',
    stars: 0,
    message: '',
    messageUntil: 0,
    shake: 0,
    cart: null,
    cannon: null,
    flag: null,
    goldCrate: null,
    towerTopY: 0,
    driveOn: false,
    particles: [],
    floatingTexts: [],
  };
}

function groundBody(world, x, y, w, h) {
  const b = makeBody({
    kind: 'box',
    material: MATERIALS.stone,
    materialName: 'stone',
    x,
    y,
    w,
    h,
    static: true,
    label: 'ground',
  });
  b.color = '#8a6b46';
  b.dark = '#6b5236';
  return addBody(world, b);
}

function spawnPart(world, partId, x, y, angle = 0, extra = {}) {
  const def = PARTS[partId];
  if (!def) return null;
  const mat = MATERIALS[def.material];
  const body = makeBody({
    kind: def.kind,
    material: mat,
    materialName: def.material,
    x,
    y,
    angle,
    w: def.w,
    h: def.h,
    r: def.r,
    label: def.name,
    userData: { partId, tnt: partId === 'tnt', ...extra },
  });
  return addBody(world, body);
}

// ---- starting scenes ----

export function buildScene(world, state, challengeId) {
  world.bodies.length = 0;
  world.joints.length = 0;
  world.contacts = [];
  world.time = 0;
  state.challengeId = challengeId;
  state.running = false;
  state.mode = 'build';
  state.score = 0;
  state.ballsFired = 0;
  state.partsPlaced = 0;
  state.timeRunning = 0;
  state.won = false;
  state.winText = '';
  state.stars = 0;
  state.shake = 0;
  state.cart = null;
  state.cannon = null;
  state.flag = null;
  state.goldCrate = null;
  state.driveOn = false;
  state.particles.length = 0;
  state.floatingTexts.length = 0;
  state.message = CHALLENGES[challengeId].blurb;
  state.messageUntil = 8;

  // Floor in two slabs so the bridge challenge has a real chasm.
  if (challengeId === 'bridge') {
    groundBody(world, 280, WORLD.groundY + 40, 560, 80);
    groundBody(world, 1000, WORLD.groundY + 40, 560, 80);
  } else {
    groundBody(world, WORLD.width / 2, WORLD.groundY + 40, WORLD.width, 80);
  }
  // Side walls keep runaway balls in play.
  groundBody(world, -20, WORLD.height / 2, 40, WORLD.height);
  groundBody(world, WORLD.width + 20, WORLD.height / 2, 40, WORLD.height);

  if (challengeId === 'topple') buildToppleScene(world, state);
  if (challengeId === 'bridge') buildBridgeScene(world, state);
  if (challengeId === 'free') buildFreeScene(world, state);
}

function buildToppleScene(world, state) {
  // A wobbly tower of planks and blocks on a platform, golden crate on top.
  const baseX = 960;
  const gy = WORLD.groundY;
  spawnPart(world, 'stone', baseX, gy - 36, 0);
  spawnPart(world, 'stone', baseX - 76, gy - 36, 0);
  spawnPart(world, 'stone', baseX + 76, gy - 36, 0);
  const plankY = gy - 72 - 11;
  spawnPart(world, 'plank', baseX, plankY, 0);
  let y = plankY - 11;
  const rng = makeRng(20261129);
  for (let level = 0; level < 4; level++) {
    const wobble = (rng() - 0.5) * 10;
    spawnPart(world, 'block', baseX - 34 + wobble, y - 32, (rng() - 0.5) * 0.06);
    spawnPart(world, 'block', baseX + 34 + wobble, y - 32, (rng() - 0.5) * 0.06);
    y -= 64;
    spawnPart(world, 'plank', baseX + wobble, y - 11, (rng() - 0.5) * 0.05);
    y -= 22;
  }
  state.towerTopY = y;
  const gold = spawnPart(world, 'block', baseX, y - 32, 0, { gold: true });
  gold.material = 'gold';
  gold.color = MATERIALS.gold.color;
  gold.dark = MATERIALS.gold.dark;
  gold.userData.partId = 'block';
  state.goldCrate = gold;
  // A couple of loose balls to play with.
  spawnPart(world, 'ball', 420, gy - 26, 0);
  spawnPart(world, 'ball', 520, gy - 26, 0);
  state.cannon = makeCannon(world, 150, gy - 30);
}

export function makeCannon(world, x, y) {
  const base = makeBody({
    kind: 'box',
    material: MATERIALS.steel,
    materialName: 'steel',
    x,
    y,
    w: 70,
    h: 46,
    static: true,
    label: 'Cannon',
  });
  base.color = '#4a5568';
  base.dark = '#2d3748';
  addBody(world, base);
  return { x, y: y - 20, angle: -0.35, base };
}

function buildBridgeScene(world, state) {
  const gy = WORLD.groundY;
  // The cart: a plank body with two wheels pinned to it.
  const cartBody = spawnPart(world, 'plank', 250, gy - 40, 0, { cart: true });
  cartBody.w = 150;
  cartBody.userData.partId = 'plank';
  const wheelL = spawnPart(world, 'wheel', 200, gy - 30, 0, { cart: true });
  const wheelR = spawnPart(world, 'wheel', 300, gy - 30, 0, { cart: true });
  addJoint(world, 'pin', cartBody, wheelL, -50, 18, 0, 0);
  addJoint(world, 'pin', cartBody, wheelR, 50, 18, 0, 0);
  state.cart = { body: cartBody, wheelL, wheelR };
  state.flag = { x: 1120, y: gy };
  // A starter pile of planks and beams behind the cart, off the road: the
  // cart drives right from x 250, so nothing may block the way to the gap.
  spawnPart(world, 'plank', 120, gy - 11, 0.1);
  spawnPart(world, 'plank', 120, gy - 34, -0.08);
  spawnPart(world, 'beam', 120, gy - 56, 0.05);
  spawnPart(world, 'beam', 120, gy - 78, -0.04);
  spawnPart(world, 'block', 60, gy - 32, 0);
  state.cannon = null;
}

function buildFreeScene(world, state) {
  const gy = WORLD.groundY;
  const rng = makeRng(777);
  // A small starter tower and scattered props so the yard is not empty.
  for (let i = 0; i < 3; i++) {
    spawnPart(world, 'block', 880 + (rng() - 0.5) * 8, gy - 32 - i * 64, (rng() - 0.5) * 0.05);
  }
  spawnPart(world, 'plank', 880, gy - 205, 0);
  spawnPart(world, 'ball', 300, gy - 26, 0);
  spawnPart(world, 'ball', 700, gy - 26, 0);
  spawnPart(world, 'tnt', 620, gy - 28, 0);
  spawnPart(world, 'wheel', 500, gy - 30, 0);
  state.cannon = makeCannon(world, 150, gy - 30);
}

// ---- actions ----

export function fireCannon(world, state, sfx) {
  if (!state.cannon) return null;
  const c = state.cannon;
  const speed = WORLD.cannonSpeed;
  // An iron cannonball, not a rubber ball: heavy and barely bouncy, so its
  // momentum goes into the tower instead of rebounding off it.
  const ball = makeBody({
    kind: 'circle',
    material: MATERIALS.steel,
    materialName: 'steel',
    x: c.x + Math.cos(c.angle) * 60,
    y: c.y + Math.sin(c.angle) * 60,
    r: 26,
    label: 'Cannonball',
    userData: { cannonball: true },
  });
  ball.restitution = 0.15;
  ball.color = '#3d4451';
  ball.dark = '#23272f';
  addBody(world, ball);
  ball.vx = Math.cos(c.angle) * speed;
  ball.vy = Math.sin(c.angle) * speed;
  state.ballsFired++;
  state.shake = Math.max(state.shake, 7);
  if (sfx) sfx('boom');
  burst(state, c.x + Math.cos(c.angle) * 70, c.y + Math.sin(c.angle) * 70, 14, '#ffb020', 260);
  return ball;
}

export function detonate(world, state, tntBody, sfx) {
  const x = tntBody.x;
  const y = tntBody.y;
  world.bodies = world.bodies.filter((b) => b !== tntBody);
  world.joints = world.joints.filter((j) => j.a !== tntBody && j.b !== tntBody);
  explode(world, x, y, 260, 900, () => {});
  state.shake = Math.max(state.shake, 16);
  burst(state, x, y, 40, '#ff7a1a', 520);
  burst(state, x, y, 24, '#ffd23e', 380);
  burst(state, x, y, 16, '#5a5a5a', 200);
  if (sfx) sfx('explode');
  addFloatText(state, x, y - 40, 'BOOM!', '#ff5a2a');
}

export function burst(state, x, y, count, color, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 120,
      life: 0.5 + Math.random() * 0.5,
      maxLife: 1,
      size: 2 + Math.random() * 5,
      color,
    });
  }
}

export function addFloatText(state, x, y, text, color) {
  state.floatingTexts.push({ x, y, text, color, life: 1.4 });
}

// ---- goals ----

export function checkGoals(world, state, sfx) {
  if (state.won) return;
  if (state.challengeId === 'topple' && state.goldCrate) {
    const g = state.goldCrate;
    // Down means off the tower and at rest on the rubble or the ground: the
    // crate starts at y ~354, so past y 520 the tower's top half is gone.
    if (g.y > 520 && Math.abs(g.vy) < 60 && Math.abs(g.av) < 1.5) {
      winChallenge(state, 'Golden crate down!', sfx);
    }
  }
  if (state.challengeId === 'bridge' && state.cart && state.flag) {
    if (state.cart.body.x > state.flag.x - 40) {
      winChallenge(state, 'The cart made it across!', sfx);
    }
  }
}

function winChallenge(state, text, sfx) {
  state.won = true;
  state.winText = text;
  const par = CHALLENGES[state.challengeId].par;
  let stars = 1;
  if (state.challengeId === 'topple' && state.ballsFired <= par.balls) stars = 3;
  else if (state.challengeId === 'topple' && state.ballsFired <= par.balls + 3) stars = 2;
  if (state.challengeId === 'bridge' && state.partsPlaced <= par.parts) stars = 3;
  else if (state.challengeId === 'bridge' && state.partsPlaced <= par.parts + 4) stars = 2;
  if (state.challengeId === 'free') stars = 3;
  state.stars = stars;
  state.score = stars * 1000 + Math.max(0, 500 - state.ballsFired * 25 - state.partsPlaced * 20);
  burst(state, WORLD.width / 2, 300, 60, '#ffd23e', 420);
  burst(state, WORLD.width / 2, 300, 40, '#58b368', 360);
  if (sfx) sfx('win');
}

export function updateGame(world, state, dt, sfx) {
  if (state.running) state.timeRunning += dt;
  state.shake = Math.max(0, state.shake - dt * 30);
  if (state.messageUntil > 0) state.messageUntil -= dt;

  // Drive the cart: spin its wheels while the drive switch is on. Wheels
  // roll to the right, so they spin clockwise on screen: positive av. Keep
  // the whole cart awake while driving, or the body would fall asleep
  // mid-push and the spinning wheels would spin in place.
  if (state.driveOn && state.cart && state.running) {
    state.cart.body.asleep = false;
    state.cart.wheelL.av = 7;
    state.cart.wheelR.av = 7;
    state.cart.wheelL.asleep = false;
    state.cart.wheelR.asleep = false;
  }

  // TNT pops when it is hit hard.
  for (const c of world.contacts) {
    const tnt = [c.a, c.b].find((b) => b.userData && b.userData.tnt);
    if (!tnt) continue;
    const other = tnt === c.a ? c.b : c.a;
    const rel = Math.hypot(other.vx - tnt.vx, other.vy - tnt.vy);
    if (rel > 260) {
      detonate(world, state, tnt, sfx);
      break;
    }
  }

  // Sweep up bodies that fell out of the world.
  const gone = world.bodies.filter((b) => b.userData && b.userData.fellOut && !b.static);
  for (const b of gone) {
    world.bodies = world.bodies.filter((x) => x !== b);
    world.joints = world.joints.filter((j) => j.a !== b && j.b !== b);
    if (b === state.goldCrate) state.goldCrate = null;
  }

  // Particles and floating text age out.
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 600 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const t of state.floatingTexts) {
    t.life -= dt;
    t.y -= 40 * dt;
  }
  state.floatingTexts = state.floatingTexts.filter((t) => t.life > 0);

  checkGoals(world, state, sfx);
}

export { spawnPart, makeWorld };
