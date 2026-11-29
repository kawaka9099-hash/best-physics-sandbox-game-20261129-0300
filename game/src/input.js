// Toppleworks — input: mouse, touch and keyboard, the toolbar and the ghost.
// One clear job: turn pointer and key events into game actions (place a part,
// grab a body, aim and fire the cannon, weld, rope, delete). It never steps
// physics and never draws.

import { PARTS } from './config.js';
import { bodyAt, wakeNeighbours, addJoint } from './physics.js';
import { spawnPart, fireCannon } from './world.js';
import { makeBody, addBody } from './physics.js';
import { MATERIALS } from './config.js';

export function makeInput() {
  return {
    selectedPart: 'block',
    tool: 'place', // 'place' | 'grab' | 'delete' | 'weld' | 'rope'
    weldOnPlace: false,
    mouse: { x: 0, y: 0, down: false },
    ghost: null,
    grabbed: null,
    grabOffset: { x: 0, y: 0 },
    ropeFirst: null,
    weldFirst: null,
    rotateAngle: 0,
  };
}

export function pointerToWorld(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = 1280 / rect.width;
  const scaleY = 800 / rect.height;
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
  };
}

function ghostValid(world, input, x, y) {
  const part = PARTS[input.selectedPart];
  if (!part || part.kind === 'rope') return false;
  if (x < 40 || x > 1240 || y < 40 || y > 700) return false;
  return true;
}

export function updateGhost(world, input) {
  if (input.tool !== 'place') {
    input.ghost = null;
    return;
  }
  const part = PARTS[input.selectedPart];
  if (!part || part.kind === 'rope') {
    input.ghost = null;
    return;
  }
  input.ghost = {
    part,
    x: input.mouse.x,
    y: input.mouse.y,
    angle: input.rotateAngle,
    valid: ghostValid(world, input, input.mouse.x, input.mouse.y),
  };
}

export function bindInput(canvas, world, state, input, hooks) {
  const { onPlace, onDelete, onFire, onToggleRun, onReset, onClear, sfx } = hooks;

  function pos(e) {
    return pointerToWorld(canvas, e.clientX, e.clientY);
  }

  canvas.addEventListener('pointerdown', (e) => {
    const p = pos(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = true;
    canvas.setPointerCapture(e.pointerId);

    if (input.tool === 'place') {
      const part = PARTS[input.selectedPart];
      if (part && part.kind === 'rope') {
        input.tool = 'rope';
      } else if (input.ghost && input.ghost.valid) {
        placePart(world, state, input, p.x, p.y, sfx);
        if (onPlace) onPlace();
      } else if (sfx) {
        sfx('denied');
      }
      return;
    }

    if (input.tool === 'grab') {
      const b = bodyAt(world, p.x, p.y);
      if (b) {
        input.grabbed = b;
        input.grabOffset = { x: b.x - p.x, y: b.y - p.y };
        b.asleep = false;
        wakeNeighbours(world, b);
      }
      return;
    }

    if (input.tool === 'delete') {
      const b = bodyAt(world, p.x, p.y);
      if (b && !b.userData.cart) {
        world.bodies = world.bodies.filter((x) => x !== b);
        world.joints = world.joints.filter((j) => j.a !== b && j.b !== b);
        if (onDelete) onDelete(b);
        if (sfx) sfx('pop');
      }
      return;
    }

    if (input.tool === 'rope') {
      const b = bodyAt(world, p.x, p.y);
      if (!b) return;
      if (!input.ropeFirst) {
        input.ropeFirst = b;
        hooks.onHint('Rope: click a second part to tie it.');
      } else if (b !== input.ropeFirst) {
        addJoint(world, 'rope', input.ropeFirst, b, 0, 0, 0, 0);
        if (sfx) sfx('pop');
        hooks.onHint('Rope tied.');
        input.ropeFirst = null;
      }
      return;
    }

    if (input.tool === 'weld') {
      const b = bodyAt(world, p.x, p.y);
      if (!b) return;
      if (!input.weldFirst) {
        input.weldFirst = b;
        hooks.onHint('Weld: click a second part to fuse it.');
      } else if (b !== input.weldFirst) {
        addJoint(world, 'weld', input.weldFirst, b, 0, 0, 0, 0);
        if (sfx) sfx('pop');
        hooks.onHint('Parts welded together.');
        input.weldFirst = null;
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = pos(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    updateGhost(world, input);
    if (input.grabbed) {
      const b = input.grabbed;
      // A soft spring pulls the body toward the pointer.
      const tx = p.x + input.grabOffset.x;
      const ty = p.y + input.grabOffset.y;
      b.vx += (tx - b.x) * 0.12;
      b.vy += (ty - b.y) * 0.12;
      b.vx *= 0.82;
      b.vy *= 0.82;
      b.asleep = false;
    }
  });

  canvas.addEventListener('pointerup', () => {
    input.mouse.down = false;
    input.grabbed = null;
  });

  canvas.addEventListener('pointerleave', () => {
    input.mouse.down = false;
    input.grabbed = null;
  });

  // Cannon aiming: dragging on the canvas while the cannon tool is active
  // rotates the barrel (fire with F or the Fire button).
  canvas.addEventListener('pointerdown', (e) => {
    if (input.tool !== 'cannon' || !state.cannon) return;
    const p = pos(e);
    const c = state.cannon;
    c.angle = Math.atan2(p.y - c.y, p.x - c.x);
    c.angle = Math.max(-1.5, Math.min(0.1, c.angle));
  });
  canvas.addEventListener('pointermove', (e) => {
    if (input.tool !== 'cannon' || !state.cannon || !input.mouse.down) return;
    const p = pos(e);
    const c = state.cannon;
    c.angle = Math.atan2(p.y - c.y, p.x - c.x);
    c.angle = Math.max(-1.5, Math.min(0.1, c.angle));
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8'];
    const partIds = Object.keys(PARTS);
    if (keys.includes(e.key)) {
      const idx = Number(e.key) - 1;
      if (partIds[idx]) {
        input.selectedPart = partIds[idx];
        input.tool = 'place';
        hooks.onSelectPart(partIds[idx]);
        if (sfx) sfx('click');
      }
      return;
    }
    if (e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      if (onToggleRun) onToggleRun();
    } else if (e.key === 'r' || e.key === 'R') {
      if (onReset) onReset();
    } else if (e.key === 'f' || e.key === 'F') {
      if (onFire) onFire();
    } else if (e.key === 'q' || e.key === 'Q') {
      input.rotateAngle -= Math.PI / 12;
      updateGhost(world, input);
    } else if (e.key === 'e' || e.key === 'E') {
      input.rotateAngle += Math.PI / 12;
      updateGhost(world, input);
    } else if (e.key === 'g' || e.key === 'G') {
      input.tool = 'grab';
      hooks.onSelectTool('grab');
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      const b = bodyAt(world, input.mouse.x, input.mouse.y);
      if (b && !b.userData.cart) {
        world.bodies = world.bodies.filter((x) => x !== b);
        if (onDelete) onDelete(b);
      }
    } else if (e.key === 'Escape') {
      input.tool = 'place';
      input.ropeFirst = null;
      input.weldFirst = null;
      hooks.onSelectTool('place');
    }
  });
}

function placePart(world, state, input, x, y, sfx) {
  const part = PARTS[input.selectedPart];
  const body = spawnPart(world, input.selectedPart, x, y, input.rotateAngle);
  if (!body) return;
  body.asleep = !state.running; // placed parts hang still while building
  state.partsPlaced++;
  wakeNeighbours(world, body);
  if (input.weldOnPlace) {
    // Fuse to the nearest touching part, if any.
    for (const other of world.bodies) {
      if (other === body || other.static) continue;
      const d = Math.hypot(other.x - body.x, other.y - body.y);
      const reach = (part.kind === 'circle' ? part.r : Math.hypot(part.w, part.h) / 2) +
        (other.kind === 'circle' ? other.r : Math.hypot(other.w, other.h) / 2);
      if (d < reach * 0.9) {
        addJoint(world, 'weld', body, other, 0, 0, 0, 0);
        break;
      }
    }
  }
  if (sfx) sfx('pop');
}

export function fireSelectedCannon(world, state, sfx) {
  if (!state.cannon) return;
  if (state.challengeId === 'topple' && state.ballsFired >= 9) {
    return;
  }
  fireCannon(world, state, sfx);
}

export { makeBody, addBody, MATERIALS };
