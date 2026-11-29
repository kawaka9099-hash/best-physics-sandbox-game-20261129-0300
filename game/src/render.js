// Toppleworks — canvas rendering: sky, hills, materials, joints, particles.
// One clear job: draw the world, the ghost preview and the effects. It never
// steps physics and never reads input.

import { WORLD, PALETTE } from './config.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function woodGrain(ctx, b, rngSeed) {
  // A few darker streaks along the wood, seeded by the body id so they are stable.
  ctx.save();
  ctx.strokeStyle = 'rgba(90, 55, 15, 0.28)';
  ctx.lineWidth = 2;
  const lines = 3;
  for (let i = 0; i < lines; i++) {
    const off = ((rngSeed * 37 + i * 53) % 100) / 100;
    const y = -b.h / 2 + 6 + off * (b.h - 12);
    ctx.beginPath();
    ctx.moveTo(-b.w / 2 + 5, y);
    ctx.bezierCurveTo(-b.w / 6, y + 3, b.w / 6, y - 3, b.w / 2 - 5, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  ctx.fillStyle = b.color;
  ctx.strokeStyle = b.dark;
  ctx.lineWidth = 3;
  if (b.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Hub + spoke so rolling is visible.
    ctx.beginPath();
    ctx.arc(0, 0, b.r * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = b.dark;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(b.r * 0.85, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    const hw = b.w / 2;
    const hh = b.h / 2;
    roundRect(ctx, -hw, -hh, b.w, b.h, Math.min(6, hh));
    ctx.fill();
    ctx.stroke();
    if (b.material === 'wood') woodGrain(ctx, b, b.id);
    if (b.material === 'steel') {
      // Rivets at the corners.
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (const [rx, ry] of [[-hw + 8, -hh + 7], [hw - 8, -hh + 7], [-hw + 8, hh - 7], [hw - 8, hh - 7]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (b.material === 'stone') {
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      for (let i = 0; i < 5; i++) {
        const sx = ((b.id * 31 + i * 47) % 100) / 100;
        const sy = ((b.id * 17 + i * 29) % 100) / 100;
        ctx.beginPath();
        ctx.arc(-hw + 8 + sx * (b.w - 16), -hh + 8 + sy * (b.h - 16), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (b.userData && b.userData.gold) {
      // The golden crate: a star so the goal reads at a glance.
      ctx.fillStyle = '#fff3b0';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 1);
    }
    if (b.userData && b.userData.tnt) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', 0, 1);
    }
  }
  ctx.restore();
}

function drawBackground(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(1, PALETTE.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 317 + time * 12) % (WORLD.width + 240)) - 120;
    const cy = 70 + i * 34;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34, cy + 6, 36, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 36, cy + 7, 32, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rolling hills.
  ctx.fillStyle = PALETTE.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, WORLD.groundY);
  for (let x = 0; x <= WORLD.width; x += 40) {
    ctx.lineTo(x, WORLD.groundY - 60 - Math.sin(x * 0.004) * 40);
  }
  ctx.lineTo(WORLD.width, WORLD.groundY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.hillNear;
  ctx.beginPath();
  ctx.moveTo(0, WORLD.groundY);
  for (let x = 0; x <= WORLD.width; x += 40) {
    ctx.lineTo(x, WORLD.groundY - 22 - Math.sin(x * 0.006 + 2) * 18);
  }
  ctx.lineTo(WORLD.width, WORLD.groundY);
  ctx.closePath();
  ctx.fill();
}

function drawGround(ctx, world) {
  for (const b of world.bodies) {
    if (!b.static || b.label !== 'ground') continue;
    const hw = b.w / 2;
    const hh = b.h / 2;
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(b.x - hw, b.y - hh, b.w, b.h);
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(b.x - hw, b.y - hh, b.w, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let x = b.x - hw + 14; x < b.x + hw; x += 46) {
      ctx.fillRect(x, b.y - hh + 16, 4, 22);
    }
  }
  // The chasm, if the floor has a gap: only the two floor slabs count, not
  // the side walls (same label, different height and position). The gap runs
  // from the left slab's right edge to the right slab's left edge.
  const floors = world.bodies.filter(
    (b) => b.static && b.label === 'ground' && b.h < 200 && b.w < WORLD.width,
  );
  if (floors.length === 2) {
    const left = Math.min(...floors.map((f) => f.x + f.w / 2));
    const right = Math.max(...floors.map((f) => f.x - f.w / 2));
    const grad = ctx.createLinearGradient(0, WORLD.groundY, 0, WORLD.height);
    grad.addColorStop(0, PALETTE.chasm);
    grad.addColorStop(1, '#1d150d');
    ctx.fillStyle = grad;
    ctx.fillRect(left, WORLD.groundY, right - left, WORLD.height - WORLD.groundY);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('▼ chasm ▼', (left + right) / 2, WORLD.groundY + 60);
  }
}

function drawCannon(ctx, cannon) {
  if (!cannon) return;
  // The base: a squat carriage under the barrel pivot, matching the static
  // base body the physics uses (70 wide, 46 tall, centred on the cannon).
  ctx.save();
  ctx.translate(cannon.x, cannon.y);
  ctx.fillStyle = '#4a5568';
  ctx.strokeStyle = '#2d3748';
  ctx.lineWidth = 3;
  roundRect(ctx, -34, -23, 68, 46, 8);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-20, 23, 9, 0, Math.PI * 2);
  ctx.arc(20, 23, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#2d3748';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(cannon.x, cannon.y);
  ctx.rotate(cannon.angle);
  ctx.fillStyle = '#4a5568';
  ctx.strokeStyle = '#2d3748';
  ctx.lineWidth = 3;
  roundRect(ctx, 0, -13, 74, 26, 10);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(72, 0, 15, 0, Math.PI * 2);
  ctx.fillStyle = '#2d3748';
  ctx.fill();
  ctx.restore();
  // Aim dots: a short dotted arc so the player can judge the shot.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 1; i <= 8; i++) {
    const t = i * 0.09;
    const px = cannon.x + Math.cos(cannon.angle) * 90 + Math.cos(cannon.angle) * WORLD.cannonSpeed * t;
    const py = cannon.y + Math.sin(cannon.angle) * 90 + Math.sin(cannon.angle) * WORLD.cannonSpeed * t + 0.5 * WORLD.gravity * t * t;
    if (py > WORLD.groundY) break;
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawJoints(ctx, world) {
  for (const j of world.joints) {
    if (j.broken) continue;
    const a = j.a;
    const b = j.b;
    const c1 = Math.cos(a.angle);
    const s1 = Math.sin(a.angle);
    const ax = a.x + j.ax * c1 - j.ay * s1;
    const ay = a.y + j.ax * s1 + j.ay * c1;
    const c2 = Math.cos(b.angle);
    const s2 = Math.sin(b.angle);
    const bx = b.x + j.bx * c2 - j.by * s2;
    const by = b.y + j.bx * s2 + j.by * c2;
    if (j.type === 'rope') {
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      const sag = Math.max(0, j.rest - Math.hypot(bx - ax, by - ay)) * 0.4;
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag, bx, by);
      ctx.stroke();
    } else {
      ctx.strokeStyle = j.type === 'weld' ? '#ffb020' : '#e8e8e8';
      ctx.lineWidth = j.type === 'weld' ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.fillStyle = j.type === 'weld' ? '#ffb020' : '#fff';
      ctx.beginPath();
      ctx.arc(ax, ay, 4, 0, Math.PI * 2);
      ctx.arc(bx, by, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFlag(ctx, flag, time) {
  if (!flag) return;
  ctx.save();
  ctx.translate(flag.x, flag.y);
  ctx.strokeStyle = '#5a4632';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -120);
  ctx.stroke();
  const wave = Math.sin(time * 5) * 6;
  ctx.fillStyle = '#58b368';
  ctx.beginPath();
  ctx.moveTo(0, -120);
  ctx.quadraticCurveTo(28, -116 + wave, 52, -108 + wave);
  ctx.lineTo(52, -84 + wave);
  ctx.quadraticCurveTo(28, -92 + wave, 0, -96);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★', 26, -96 + wave * 0.4);
  ctx.restore();
}

function drawGhost(ctx, ghost) {
  if (!ghost || !ghost.part) return;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(ghost.x, ghost.y);
  ctx.rotate(ghost.angle);
  ctx.fillStyle = ghost.valid ? '#58b368' : '#e2574c';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  if (ghost.part.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, ghost.part.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    roundRect(ctx, -ghost.part.w / 2, -ghost.part.h / 2, ghost.part.w, ghost.part.h, 4);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawEffects(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const t of state.floatingTexts) {
    ctx.globalAlpha = Math.min(1, t.life);
    ctx.font = 'bold 30px sans-serif';
    ctx.fillStyle = t.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 4;
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

export function render(ctx, world, state, view) {
  ctx.save();
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);
  if (state.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawBackground(ctx, world.time);
  drawGround(ctx, world);
  drawFlag(ctx, state.flag, world.time);
  for (const b of world.bodies) {
    if (b.static) continue;
    drawBody(ctx, b);
  }
  drawJoints(ctx, world);
  drawCannon(ctx, state.cannon);
  drawGhost(ctx, view.ghost);
  drawEffects(ctx, state);
  // Sleeping bodies get a faint "z" so the player sees the stack has settled.
  ctx.restore();

  // Win banner.
  if (state.won) {
    ctx.save();
    ctx.fillStyle = 'rgba(20,24,32,0.72)';
    roundRect(ctx, WORLD.width / 2 - 260, 150, 520, 190, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★ ' + state.winText, WORLD.width / 2, 210);
    ctx.fillStyle = '#ffd23e';
    ctx.font = '34px sans-serif';
    ctx.fillText('★'.repeat(state.stars) + '☆'.repeat(3 - state.stars), WORLD.width / 2, 258);
    ctx.fillStyle = '#fff';
    ctx.font = '20px sans-serif';
    ctx.fillText(`Score ${state.score}   •   Balls ${state.ballsFired}   •   Parts ${state.partsPlaced}`, WORLD.width / 2, 300);
    ctx.restore();
  }
}
