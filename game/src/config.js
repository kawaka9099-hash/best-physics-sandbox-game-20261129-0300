// Toppleworks — configuration: world size, materials, part catalogue, challenges.
// One clear job: every tunable number for the game lives here, nowhere else.

export const WORLD = {
  width: 1280,
  height: 800,
  groundY: 720,
  gravity: 1500, // px / s^2, tuned so blocks feel weighty at this scale
  step: 1 / 60, // fixed physics timestep
  maxBodies: 220,
  cannonSpeed: 1400, // px/s: far enough to reach the tower from the cannon
  airDrag: 0.12, // per-second linear damping
  angularDrag: 0.25,
};

// Materials: density, friction and bounce shape how a part feels.
export const MATERIALS = {
  wood: { density: 0.0016, friction: 0.55, restitution: 0.08, color: '#c98f4e', dark: '#a06a2e', label: 'Wood' },
  steel: { density: 0.0042, friction: 0.35, restitution: 0.12, color: '#8fa3b8', dark: '#5f7387', label: 'Steel' },
  stone: { density: 0.005, friction: 0.8, restitution: 0.02, color: '#9a938a', dark: '#6f6862', label: 'Stone' },
  rubber: { density: 0.0012, friction: 0.9, restitution: 0.72, color: '#e2574c', dark: '#a83a32', label: 'Rubber' },
  gold: { density: 0.0022, friction: 0.4, restitution: 0.2, color: '#f2c230', dark: '#b8891a', label: 'Gold' },
  tnt: { density: 0.0016, friction: 0.5, restitution: 0.05, color: '#c23b2e', dark: '#7e2318', label: 'TNT' },
};

// Parts the player can place from the toolbar.
export const PARTS = {
  block: { name: 'Wood Block', kind: 'box', material: 'wood', w: 64, h: 64, icon: '■' },
  plank: { name: 'Wood Plank', kind: 'box', material: 'wood', w: 150, h: 22, icon: '▬' },
  beam: { name: 'Steel Beam', kind: 'box', material: 'steel', w: 170, h: 18, icon: '▬' },
  stone: { name: 'Stone Block', kind: 'box', material: 'stone', w: 72, h: 72, icon: '■' },
  ball: { name: 'Bouncy Ball', kind: 'circle', material: 'rubber', r: 26, icon: '●' },
  wheel: { name: 'Wheel', kind: 'circle', material: 'rubber', r: 30, icon: '◉' },
  tnt: { name: 'TNT Crate', kind: 'box', material: 'tnt', w: 56, h: 56, icon: '✹' },
  rope: { name: 'Rope', kind: 'rope', material: 'wood', icon: '∿' },
};

// Challenges: each is a goal plus its own starting scene.
export const CHALLENGES = {
  topple: {
    id: 'topple',
    title: 'Tower Topple',
    blurb: 'The golden crate sits on a wobbly tower. Fire the cannon and knock it to the ground.',
    par: { balls: 6, parts: 0 },
  },
  bridge: {
    id: 'bridge',
    title: 'Bridge Run',
    blurb: 'A cart waits at the chasm. Build a bridge, then drive it to the flag on the far side.',
    par: { balls: 0, parts: 10 },
  },
  free: {
    id: 'free',
    title: 'Free Build',
    blurb: 'An open yard, every part, a cannon and TNT. Build something tall — then knock it down.',
    par: { balls: 99, parts: 99 },
  },
};

export const PALETTE = {
  skyTop: '#7ec3ee',
  skyBottom: '#dceffb',
  hillFar: '#a8d08d',
  hillNear: '#7fb069',
  ground: '#8a6b46',
  groundTop: '#a5825a',
  chasm: '#3d2f22',
  uiPanel: '#20242bd9',
  uiText: '#f4f1e8',
  accent: '#ffb020',
  accentDark: '#d18a00',
  danger: '#e2574c',
  ok: '#58b368',
};
