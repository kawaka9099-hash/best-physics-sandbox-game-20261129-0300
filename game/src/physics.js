// Toppleworks — a small 2D rigid-body engine written from scratch.
// Circles and boxes, SAT collision, sequential impulses with friction and
// restitution, distance / pin / weld joints, and sleeping bodies so tall
// stacks settle instead of jittering. No library, no copied code.

import { WORLD } from './config.js';

const SLEEP_SPEED = 14; // px/s below which a body starts falling asleep
const SLEEP_TIME = 0.6; // seconds of calm before a body sleeps
const REST_THRESHOLD = 90; // impact speed below which restitution is ignored
const SLOP = 0.5; // allowed penetration before correction pushes back
const CORRECTION = 0.35; // fraction of penetration corrected per step

let nextBodyId = 1;
let nextJointId = 1;

export function makeBody(opts) {
  const material = opts.material;
  const area =
    opts.kind === 'circle'
      ? Math.PI * opts.r * opts.r
      : opts.w * opts.h;
  const mass = opts.static ? 0 : Math.max(0.5, area * material.density);
  const inertia =
    opts.kind === 'circle'
      ? 0.5 * mass * opts.r * opts.r
      : (mass * (opts.w * opts.w + opts.h * opts.h)) / 12;
  return {
    id: nextBodyId++,
    kind: opts.kind,
    x: opts.x,
    y: opts.y,
    vx: 0,
    vy: 0,
    angle: opts.angle || 0,
    av: 0,
    w: opts.w || 0,
    h: opts.h || 0,
    r: opts.r || 0,
    mass,
    invMass: opts.static ? 0 : 1 / mass,
    inertia,
    invInertia: opts.static ? 0 : 1 / inertia,
    static: !!opts.static,
    friction: material.friction,
    restitution: material.restitution,
    material: opts.materialName,
    color: material.color,
    dark: material.dark,
    label: opts.label || '',
    asleep: false,
    sleepTimer: 0,
    userData: opts.userData || {},
  };
}

export function makeWorld() {
  return { bodies: [], joints: [], contacts: [], time: 0 };
}

export function addBody(world, body) {
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.joints = world.joints.filter((j) => j.a !== body && j.b !== body);
}

// A joint links two anchor points on two bodies.
// type: 'pin' (fixed distance), 'rope' (max distance only), 'weld' (pin + angle lock).
export function addJoint(world, type, a, b, ax, ay, bx, by) {
  const rest = Math.hypot(b.x + bx - (a.x + ax), b.y + by - (a.y + ay));
  const joint = {
    id: nextJointId++,
    type,
    a,
    b,
    ax,
    ay,
    bx,
    by,
    rest,
    restAngle: b.angle - a.angle,
    broken: false,
  };
  world.joints.push(joint);
  return joint;
}

export function removeJoint(world, joint) {
  world.joints = world.joints.filter((j) => j !== joint);
}

function toWorld(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function toLocal(body, wx, wy) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = wx - body.x;
  const dy = wy - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

export function boxCorners(body) {
  const hw = body.w / 2;
  const hh = body.h / 2;
  return [
    toWorld(body, -hw, -hh),
    toWorld(body, hw, -hh),
    toWorld(body, hw, hh),
    toWorld(body, -hw, hh),
  ];
}

function applyImpulse(body, ix, iy, px, py) {
  if (body.invMass === 0 || body.asleep) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.av += body.invInertia * (rx * iy - ry * ix);
}

// Effective inverse mass/inertia: a sleeping body behaves as a static one
// until something wakes it, so contacts and joints never silently charge a
// sleeping body with velocity it cannot spend while asleep.
function effInvMass(body) {
  return body.asleep ? 0 : body.invMass;
}

function effInvInertia(body) {
  return body.asleep ? 0 : body.invInertia;
}

function pointVelocity(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.av * ry, y: body.vy + body.av * rx };
}

// ---- collision detection ----

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (dist >= min || dist === 0) return [];
  const nx = dx / dist;
  const ny = dy / dist;
  return [
    {
      a,
      b,
      nx,
      ny,
      pen: min - dist,
      px: a.x + nx * (a.r - (min - dist) / 2),
      py: a.y + ny * (a.r - (min - dist) / 2),
    },
  ];
}

function collideCircleBox(circle, box) {
  const local = toLocal(box, circle.x, circle.y);
  const hw = box.w / 2;
  const hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, local.x));
  const cy = Math.max(-hh, Math.min(hh, local.y));
  let dx = local.x - cx;
  let dy = local.y - cy;
  let dist = Math.hypot(dx, dy);
  let inside = false;
  if (dist === 0) {
    // Centre inside the box: push out along the shallowest axis.
    inside = true;
    const px = hw - Math.abs(local.x);
    const py = hh - Math.abs(local.y);
    if (px < py) {
      dx = local.x >= 0 ? 1 : -1;
      dy = 0;
      dist = px;
    } else {
      dx = 0;
      dy = local.y >= 0 ? 1 : -1;
      dist = py;
    }
  }
  if (!inside && dist >= circle.r) return [];
  const inv = dist === 0 ? 0 : 1 / dist;
  // (lnx, lny) points from the box toward the circle centre; the contact
  // normal must point from A (the circle) toward B (the box), so negate it.
  const lnx = -dx * inv;
  const lny = -dy * inv;
  const c = Math.cos(box.angle);
  const s = Math.sin(box.angle);
  const nx = lnx * c - lny * s;
  const ny = lnx * s + lny * c;
  const pen = inside ? dist + circle.r : circle.r - dist;
  return [
    {
      a: circle,
      b: box,
      nx,
      ny,
      pen,
      px: circle.x + nx * (circle.r - pen / 2),
      py: circle.y + ny * (circle.r - pen / 2),
    },
  ];
}

function projectOnto(corners, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function collideBoxBox(a, b) {
  const ca = boxCorners(a);
  const cb = boxCorners(b);
  const axes = [];
  for (const ang of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
    axes.push({ x: Math.cos(ang), y: Math.sin(ang) });
  }
  let bestPen = Infinity;
  let bestAxis = null;
  for (const ax of axes) {
    const pa = projectOnto(ca, ax.x, ax.y);
    const pb = projectOnto(cb, ax.x, ax.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return [];
    if (overlap < bestPen) {
      bestPen = overlap;
      bestAxis = ax;
    }
  }
  // Face the axis from A towards B.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact points: every corner of either box that lies inside the other
  // one — a face contact gets two points, which is what keeps a plank from
  // rocking on a single point when it rests on an edge. (A midpoint between
  // far support points would do that: for a box on the ground it can sit
  // hundreds of pixels off-centre and the solver then spins the box instead
  // of holding it up.)
  const points = [];
  for (const p of ca) {
    const l = toLocal(b, p.x, p.y);
    if (Math.abs(l.x) <= b.w / 2 + 1 && Math.abs(l.y) <= b.h / 2 + 1) points.push(p);
  }
  for (const p of cb) {
    const l = toLocal(a, p.x, p.y);
    if (Math.abs(l.x) <= a.w / 2 + 1 && Math.abs(l.y) <= a.h / 2 + 1) points.push(p);
  }
  // Drop near-duplicates (the same corner found from both sides).
  const unique = points.filter(
    (p, i) => points.findIndex((q) => Math.hypot(p.x - q.x, p.y - q.y) < 4) === i,
  );
  const use = unique.length > 0 ? unique.slice(0, 4) : [{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }];
  return use.map((p) => ({ a, b, nx, ny, pen: bestPen, px: p.x, py: p.y }));
}

function collide(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') return collideCircleCircle(a, b);
  if (a.kind === 'circle' && b.kind === 'box') return collideCircleBox(a, b);
  if (a.kind === 'box' && b.kind === 'circle') {
    return collideCircleBox(b, a).map((c) => ({
      a,
      b,
      nx: -c.nx,
      ny: -c.ny,
      pen: c.pen,
      px: c.px,
      py: c.py,
    }));
  }
  return collideBoxBox(a, b);
}

// ---- solver ----

function solveContact(c, dt) {
  const { a, b } = c;
  if (a.invMass === 0 && b.invMass === 0) return;
  const va = pointVelocity(a, c.px, c.py);
  const vb = pointVelocity(b, c.px, c.py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const vn = rvx * c.nx + rvy * c.ny;
  const rax = c.px - a.x;
  const ray = c.py - a.y;
  const rbx = c.px - b.x;
  const rby = c.py - b.y;
  const raCn = rax * c.ny - ray * c.nx;
  const rbCn = rbx * c.ny - rby * c.nx;
  const massSum =
    effInvMass(a) + effInvMass(b) + effInvInertia(a) * raCn * raCn + effInvInertia(b) * rbCn * rbCn;
  if (massSum === 0) return;

  // Normal impulse with restitution on a real impact.
  const rest = Math.max(a.restitution, b.restitution);
  const targetVn = vn < -REST_THRESHOLD ? -vn * rest : 0;
  let jn = (targetVn - vn) / massSum;
  const jnOld = c.jn || 0;
  const jnNew = Math.max(0, jnOld + jn);
  jn = jnNew - jnOld;
  c.jn = jnNew;
  applyImpulse(a, -jn * c.nx, -jn * c.ny, c.px, c.py);
  applyImpulse(b, jn * c.nx, jn * c.ny, c.px, c.py);

  // Friction (Coulomb), clamped to the normal impulse so far.
  const va2 = pointVelocity(a, c.px, c.py);
  const vb2 = pointVelocity(b, c.px, c.py);
  const rvx2 = vb2.x - va2.x;
  const rvy2 = vb2.y - va2.y;
  let tx = -c.ny;
  let ty = c.nx;
  let vt = rvx2 * tx + rvy2 * ty;
  const raCt = rax * ty - ray * tx;
  const rbCt = rbx * ty - rby * tx;
  const massT =
    effInvMass(a) + effInvMass(b) + effInvInertia(a) * raCt * raCt + effInvInertia(b) * rbCt * rbCt;
  if (massT > 0) {
    let jt = -vt / massT;
    const mu = Math.sqrt(a.friction * b.friction);
    const maxFriction = mu * c.jn;
    jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
    applyImpulse(a, -jt * tx, -jt * ty, c.px, c.py);
    applyImpulse(b, jt * tx, jt * ty, c.px, c.py);
  }
  void dt;
}

function solveJoint(j) {
  const { a, b } = j;
  if (a.invMass === 0 && b.invMass === 0) return;
  const wa = toWorld(a, j.ax, j.ay);
  const wb = toWorld(b, j.bx, j.by);
  let dx = wb.x - wa.x;
  let dy = wb.y - wa.y;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const nx = dx / dist;
  const ny = dy / dist;
  if (j.type === 'rope' && dist <= j.rest) return; // slack rope does nothing
  // Positional correction along the line between the anchors.
  const error = dist - j.rest;
  const totalInv = effInvMass(a) + effInvMass(b);
  if (totalInv === 0) return;
  const correction = error * 0.7;
  a.x += nx * correction * (effInvMass(a) / totalInv);
  a.y += ny * correction * (effInvMass(a) / totalInv);
  b.x -= nx * correction * (effInvMass(b) / totalInv);
  b.y -= ny * correction * (effInvMass(b) / totalInv);
  // Kill the separating velocity along the line so the joint holds.
  const va = pointVelocity(a, wa.x, wa.y);
  const vb = pointVelocity(b, wb.x, wb.y);
  const vn = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
  const rax = wa.x - a.x;
  const ray = wa.y - a.y;
  const rbx = wb.x - b.x;
  const rby = wb.y - b.y;
  const raCn = rax * ny - ray * nx;
  const rbCn = rbx * ny - rby * nx;
  const massSum =
    effInvMass(a) + effInvMass(b) + effInvInertia(a) * raCn * raCn + effInvInertia(b) * rbCn * rbCn;
  if (massSum > 0) {
    const impulse = -vn / massSum;
    applyImpulse(a, -impulse * nx, -impulse * ny, wa.x, wa.y);
    applyImpulse(b, impulse * nx, impulse * ny, wb.x, wb.y);
  }
  if (j.type === 'weld') {
    // Hold the relative angle too.
    let angleError = (b.angle - a.angle - j.restAngle) % (Math.PI * 2);
    if (angleError > Math.PI) angleError -= Math.PI * 2;
    if (angleError < -Math.PI) angleError += Math.PI * 2;
    const totalAng = effInvInertia(a) + effInvInertia(b);
    if (totalAng > 0) {
      a.angle += angleError * 0.7 * (effInvInertia(a) / totalAng);
      b.angle -= angleError * 0.7 * (effInvInertia(b) / totalAng);
      const avgAv = (a.av * effInvInertia(a) + b.av * effInvInertia(b)) / totalAng;
      if (!a.asleep) a.av = avgAv;
      if (!b.asleep) b.av = avgAv;
    }
  }
}

function wake(body) {
  body.asleep = false;
  body.sleepTimer = 0;
}

export function wakeNeighbours(world, body) {
  for (const other of world.bodies) {
    if (other.asleep && Math.hypot(other.x - body.x, other.y - body.y) < 220) {
      wake(other);
    }
  }
}

export function stepWorld(world, dt, onImpact) {
  world.time += dt;
  const bodies = world.bodies;

  // Integrate forces.
  for (const b of bodies) {
    if (b.static || b.asleep) continue;
    b.vy += WORLD.gravity * dt;
    const drag = Math.max(0, 1 - WORLD.airDrag * dt);
    b.vx *= drag;
    b.vy *= drag;
    b.av *= Math.max(0, 1 - WORLD.angularDrag * dt);
  }

  // Fresh contacts each step.
  world.contacts = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let k = i + 1; k < bodies.length; k++) {
      const a = bodies[i];
      const b = bodies[k];
      if (a.static && b.static) continue;
      if (a.asleep && b.asleep) continue;
      // Cheap bounding-circle reject.
      const ra = a.kind === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
      const rb = b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
      if (Math.abs(a.x - b.x) > ra + rb || Math.abs(a.y - b.y) > ra + rb) continue;
      const found = collide(a, b);
      for (const c of found) {
        c.jn = 0;
        world.contacts.push(c);
        // A resting touch never wakes a sleeping body; only a real hit does.
        // (Waking on every touch would keep a settled stack awake forever.)
        const va0 = pointVelocity(a, c.px, c.py);
        const vb0 = pointVelocity(b, c.px, c.py);
        const approach = Math.abs((vb0.x - va0.x) * c.nx + (vb0.y - va0.y) * c.ny);
        if (approach > 60) {
          if (a.asleep) wake(a);
          if (b.asleep) wake(b);
        }
        if (onImpact && approach > 60) onImpact(c, approach);
      }
    }
  }

  // Solve contacts, then joints, several rounds for stable stacks.
  for (let iter = 0; iter < 8; iter++) {
    for (const c of world.contacts) solveContact(c, dt);
  }
  for (let iter = 0; iter < 8; iter++) {
    for (const j of world.joints) {
      if (!j.broken) solveJoint(j);
    }
  }

  // Integrate positions and push overlapping bodies apart.
  for (const b of bodies) {
    if (b.static || b.asleep) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.av * dt;
  }
  for (const c of world.contacts) {
    const pen = Math.max(0, c.pen - SLOP);
    if (pen <= 0) continue;
    const totalInv = effInvMass(c.a) + effInvMass(c.b);
    if (totalInv === 0) continue;
    const push = (pen * CORRECTION) / totalInv;
    c.a.x -= c.nx * push * effInvMass(c.a);
    c.a.y -= c.ny * push * effInvMass(c.a);
    c.b.x += c.nx * push * effInvMass(c.b);
    c.b.y += c.ny * push * effInvMass(c.b);
  }

  // Sleep calm bodies; wake any that drifted out of bounds.
  for (const b of bodies) {
    if (b.static) continue;
    const speed = Math.hypot(b.vx, b.vy) + Math.abs(b.av) * 30;
    if (speed < SLEEP_SPEED) {
      b.sleepTimer += dt;
      if (b.sleepTimer > SLEEP_TIME) {
        b.asleep = true;
        b.vx = 0;
        b.vy = 0;
        b.av = 0;
      }
    } else {
      b.sleepTimer = 0;
    }
    if (b.y > WORLD.height + 400 || b.x < -600 || b.x > WORLD.width + 600) {
      b.userData.fellOut = true;
    }
  }
}

// Point query: topmost dynamic body under a point (for grabbing / deleting).
export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.static) continue;
    if (b.kind === 'circle') {
      if (Math.hypot(x - b.x, y - b.y) <= b.r) return b;
    } else {
      const local = toLocal(b, x, y);
      if (Math.abs(local.x) <= b.w / 2 && Math.abs(local.y) <= b.h / 2) return b;
    }
  }
  return null;
}

export function explode(world, x, y, radius, power, onBoom) {
  for (const b of world.bodies) {
    if (b.static) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < radius) {
      const fall = 1 - dist / radius;
      const f = (power * fall) / Math.max(1, b.mass * 0.02);
      b.vx += (dx / dist) * f;
      b.vy += (dy / dist) * f - power * fall * 0.25;
      b.av += (Math.random() - 0.5) * 6 * fall;
      wake(b);
    }
  }
  if (onBoom) onBoom(x, y, radius);
}
