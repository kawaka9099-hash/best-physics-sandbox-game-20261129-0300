// Toppleworks — the game loop, HUD wiring and toolbar.
// One clear job: own the frame loop, wire the DOM controls to the world, and
// keep the status line honest. Physics lives in physics.js, scenes in world.js.

import { WORLD, PARTS, CHALLENGES } from './config.js';
import { makeWorld, stepWorld } from './physics.js';
import { makeGameState, buildScene, updateGame, fireCannon } from './world.js';
import { render } from './render.js';
import { makeInput, bindInput, updateGhost, fireSelectedCannon } from './input.js';
import { buildShot } from './shots.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const scoreEl = document.getElementById('score');
const runBtn = document.getElementById('runBtn');
const resetBtn = document.getElementById('resetBtn');
const clearBtn = document.getElementById('clearBtn');
const fireBtn = document.getElementById('fireBtn');
const driveBtn = document.getElementById('driveBtn');
const soundBtn = document.getElementById('soundBtn');
const challengeSelect = document.getElementById('challenge');
const toolbarEl = document.getElementById('toolbar');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const isShot = !!shotName;

let world = makeWorld();
let state = makeGameState();
let input = makeInput();
let view = { ghost: null };
let accumulator = 0;
let lastTime = performance.now();
let soundOn = true;
let musicStarted = false;

function sfx(name, strength) {
  audio.ensureAudio();
  audio.playEffect(name, strength);
}

function showHint(text) {
  statusEl.textContent = text;
  state.messageUntil = 5;
}

// Build the toolbar buttons from the part catalogue.
function buildToolbar() {
  toolbarEl.innerHTML = '';
  const tools = [
    { id: 'place', label: 'Build', title: 'Place parts (click a part, then the yard)' },
    { id: 'grab', label: 'Grab (G)', title: 'Drag bodies while the world runs' },
    { id: 'delete', label: 'Delete', title: 'Click a part to remove it' },
    { id: 'weld', label: 'Weld', title: 'Click two parts to fuse them solid' },
    { id: 'rope', label: 'Rope', title: 'Click two parts to tie them with rope' },
    { id: 'cannon', label: 'Cannon', title: 'Drag to aim, press F or Fire to shoot' },
  ];
  for (const t of tools) {
    const btn = document.createElement('button');
    btn.className = 'tool-btn';
    btn.textContent = t.label;
    btn.title = t.title;
    btn.dataset.tool = t.id;
    btn.addEventListener('click', () => {
      input.tool = t.id;
      selectTool(t.id);
      audio.ensureAudio();
      audio.playEffect('click');
    });
    toolbarEl.appendChild(btn);
  }
  const sep = document.createElement('div');
  sep.className = 'toolbar-sep';
  toolbarEl.appendChild(sep);
  Object.entries(PARTS).forEach(([id, def], i) => {
    const btn = document.createElement('button');
    btn.className = 'part-btn';
    btn.dataset.part = id;
    btn.title = `${def.name} — press ${i + 1}`;
    btn.innerHTML = `<span class="part-icon">${def.icon}</span><span class="part-name">${def.name}</span><span class="part-key">${i + 1}</span>`;
    btn.addEventListener('click', () => {
      input.selectedPart = id;
      input.tool = 'place';
      selectPart(id);
      audio.ensureAudio();
      audio.playEffect('click');
    });
    toolbarEl.appendChild(btn);
  });
  const weld = document.createElement('label');
  weld.className = 'weld-toggle';
  weld.innerHTML = '<input type="checkbox" id="weldToggle"> Weld on place';
  weld.querySelector('input').addEventListener('change', (e) => {
    input.weldOnPlace = e.target.checked;
  });
  toolbarEl.appendChild(weld);
}

function selectTool(id) {
  document.querySelectorAll('.tool-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === id);
  });
  input.ropeFirst = null;
  input.weldFirst = null;
}

function selectPart(id) {
  document.querySelectorAll('.part-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.part === id);
  });
  selectTool('place');
}

function refreshHud() {
  scoreEl.textContent = `Score ${state.score}  •  Balls ${state.ballsFired}  •  Parts ${state.partsPlaced}`;
  runBtn.textContent = state.running ? '⏸ Pause (Space)' : '▶ Run (Space)';
  fireBtn.style.display = state.cannon ? '' : 'none';
  driveBtn.style.display = state.challengeId === 'bridge' ? '' : 'none';
  driveBtn.textContent = state.driveOn ? '■ Stop cart' : '▶ Drive cart';
  driveBtn.classList.toggle('active', state.driveOn);
  if (state.won) {
    statusEl.textContent = `${state.winText} Score ${state.score}. Press R to play again.`;
  } else if (state.messageUntil > 0 && state.message) {
    statusEl.textContent = state.message;
  } else if (state.running) {
    statusEl.textContent = 'World running — grab parts, fire the cannon, watch it fall.';
  } else {
    statusEl.textContent = 'Paused — build with the toolbar, then press Run.';
  }
}

function toggleRun() {
  audio.ensureAudio();
  state.running = !state.running;
  state.mode = state.running ? 'run' : 'build';
  if (state.running && !musicStarted) {
    musicStarted = true;
    audio.startMusic();
  }
  // Waking everything up when the world starts keeps built stacks honest.
  if (state.running) {
    for (const b of world.bodies) {
      if (!b.static) b.asleep = false;
    }
  }
  refreshHud();
}

function resetChallenge() {
  buildScene(world, state, state.challengeId);
  input.ropeFirst = null;
  input.weldFirst = null;
  refreshHud();
}

function clearPlaced() {
  const keep = world.bodies.filter((b) => b.static || b.userData.cart || b.label === 'ground');
  const placed = world.bodies.filter((b) => !keep.includes(b));
  for (const b of placed) {
    world.bodies = world.bodies.filter((x) => x !== b);
  }
  world.joints = world.joints.filter((j) => keep.includes(j.a) && keep.includes(j.b));
  state.partsPlaced = 0;
  refreshHud();
}

function onImpact(contact, speed) {
  const strength = Math.min(1, speed / 700);
  if (strength > 0.25) {
    audio.playEffect('impact', strength);
    if (strength > 0.7) state.shake = Math.max(state.shake, strength * 5);
  }
  if (strength > 0.55 && Math.random() < 0.3) audio.playCreak();
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (state.running && !state.won) {
    accumulator += dt;
    while (accumulator >= WORLD.step) {
      stepWorld(world, WORLD.step, onImpact);
      updateGame(world, state, WORLD.step, (n, s) => audio.playEffect(n, s));
      accumulator -= WORLD.step;
    }
  } else {
    // Even paused, particles and messages age so the scene stays alive.
    updateGame(world, state, dt, null);
  }
  updateGhost(world, input);
  view.ghost = input.ghost;
  render(ctx, world, state, view);
  refreshHud();
  requestAnimationFrame(frame);
}

function start() {
  buildToolbar();
  selectPart('block');
  selectTool('place');

  if (isShot) {
    const shot = buildShot(shotName);
    if (shot) {
      world = shot.world;
      state = shot.state;
      // Shots render one frozen frame: draw once, no loop needed, but the
      // loop also runs harmlessly and keeps particles visible.
      document.body.classList.add('shot');
      canvas.width = WORLD.width;
      canvas.height = WORLD.height;
      render(ctx, world, state, { ghost: null });
      return;
    }
  }

  canvas.width = WORLD.width;
  canvas.height = WORLD.height;
  buildScene(world, state, 'topple');

  bindInput(canvas, world, state, input, {
    onPlace: () => {},
    onDelete: () => {},
    onFire: () => {
      if (!state.running) toggleRun();
      fireSelectedCannon(world, state, (n, s) => audio.playEffect(n, s));
    },
    onToggleRun: toggleRun,
    onReset: resetChallenge,
    onClear: clearPlaced,
    onHint: showHint,
    onSelectPart: selectPart,
    onSelectTool: selectTool,
    sfx: (n, s) => audio.playEffect(n, s),
  });

  runBtn.addEventListener('click', () => {
    audio.ensureAudio();
    toggleRun();
  });
  resetBtn.addEventListener('click', () => {
    audio.ensureAudio();
    audio.playEffect('click');
    resetChallenge();
  });
  clearBtn.addEventListener('click', () => {
    audio.ensureAudio();
    audio.playEffect('click');
    clearPlaced();
  });
  fireBtn.addEventListener('click', () => {
    audio.ensureAudio();
    if (!state.running) toggleRun();
    fireSelectedCannon(world, state, (n, s) => audio.playEffect(n, s));
  });
  driveBtn.addEventListener('click', () => {
    audio.ensureAudio();
    audio.playEffect('click');
    state.driveOn = !state.driveOn;
    if (state.driveOn && !state.running) toggleRun();
    refreshHud();
  });
  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    audio.setSoundOn(soundOn);
    audio.setMusicOn(soundOn);
    soundBtn.textContent = soundOn ? '🔊 Sound on' : '🔇 Muted';
  });
  challengeSelect.addEventListener('change', () => {
    audio.ensureAudio();
    audio.playEffect('click');
    buildScene(world, state, challengeSelect.value);
    refreshHud();
  });

  // First click anywhere unlocks audio (browsers require a gesture).
  window.addEventListener('pointerdown', () => audio.ensureAudio(), { once: true });

  // A small handle for automated play-testing (and for curious players):
  // the live world and state, read-only from the console.
  window.__toppleworks = {
    get world() {
      return world;
    },
    get state() {
      return state;
    },
  };

  refreshHud();
  requestAnimationFrame(frame);
}

start();
