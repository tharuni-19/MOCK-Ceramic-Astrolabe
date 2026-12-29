const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const LOGICAL_WIDTH = 800;
const LOGICAL_HEIGHT = 600;
const VIEWPORT_PADDING = 24;
const WALL_THICKNESS = 28;

let dpr = window.devicePixelRatio || 1;
let scale = 1;
let lastTime = 0;
let elapsedTime = 0;

const keys = new Set();
const mouse = {
  x: LOGICAL_WIDTH / 2,
  y: LOGICAL_HEIGHT / 2,
  isDown: false,
};

const player = {
  x: LOGICAL_WIDTH / 2,
  y: LOGICAL_HEIGHT - 90,
  radius: 16,
  speed: 240,
  angle: -Math.PI / 2,
  pulse: 0,
  state: "idle", // "idle" | "walking"
  animTime: 0,
};

// Level 1: Frozen Archive — simple beginner library layout
const bookshelves = [
  { x: 280, y: 150, w: 100, h: 34, label: "Glacial Tomes" },
  { x: 450, y: 150, w: 100, h: 34, label: "Star Charts" },
  { x: 365, y: 340, w: 100, h: 34, label: "Frost Lore" },
];

// Record room (beginner drop-off zone)
const recordRooms = [
  { x: 44, y: 120, w: 150, h: 190, name: "Record Room A" },
];

// Designated collection point
const collectionPoints = [
  { x: 119, y: 223, radius: 34, name: "Drop-off A" },
];

// Easy record collection objectives (3 records)
const records = [
  { id: 1, x: 415, y: 115, color: "#56d4dd", state: "available" },
  { id: 2, x: 415, y: 260, color: "#d2a8ff", state: "available" },
  { id: 3, x: 240, y: 420, color: "#e3b341", state: "available" },
];

let deliveredCount = 0;

// Melting ice tiles (48x48 grid-aligned)
// States: "solid" -> "cracking" -> "melted" -> "refreezing" -> "solid"
const meltingTiles = [
  { x: 316, y: 230, size: 48, state: "solid", timer: 0, phase: 0 },
  { x: 460, y: 230, size: 48, state: "solid", timer: 0, phase: 1.1 },
];

// Glowing ice crystals
const crystals = [
  { x: 70, y: 70, size: 14, color: "#79c0ff", phase: 0 },
  { x: 730, y: 70, size: 14, color: "#d2a8ff", phase: 1.4 },
  { x: 70, y: 530, size: 16, color: "#56d4dd", phase: 2.2 },
  { x: 730, y: 530, size: 16, color: "#79c0ff", phase: 0.7 },
  { x: 400, y: 80, size: 15, color: "#a5d6ff", phase: 3.1 },
  { x: 120, y: 350, size: 12, color: "#d2a8ff", phase: 1.9 },
  { x: 680, y: 350, size: 12, color: "#56d4dd", phase: 2.8 },
];

// Drifting snow particles
const snowflakes = Array.from({ length: 90 }, () => ({
  x: Math.random() * LOGICAL_WIDTH,
  y: Math.random() * LOGICAL_HEIGHT,
  r: 1 + Math.random() * 2.5,
  speedY: 18 + Math.random() * 32,
  speedX: -10 + Math.random() * 20,
  alpha: 0.35 + Math.random() * 0.55,
}));

const SIGN_DIRECTIONS = [
  { dx: 1, dy: 0, angle: 0, label: "E" },
  { dx: 0, dy: 1, angle: Math.PI / 2, label: "S" },
  { dx: -1, dy: 0, angle: Math.PI, label: "W" },
  { dx: 0, dy: -1, angle: -Math.PI / 2, label: "N" },
];

const signs = [];
const SIGN_RADIUS = 18;
const SIGN_LIFETIME = 20; // seconds
let maxSigns = 5;
let signBudget = 8; // Total signs available to place in the level

let currentLevel = 1;
let currentLevelName = "Frozen Archive";
let unlockedLevel = 1;
let timeRemaining = 90; // seconds countdown timer
let gameState = "menu"; // "menu" | "playing" | "victory" | "gameover"
let totalScore = 0;
let campaignScore = 0;
let timeBonus = 0;

const nextLevelBtn = { x: 310, y: 382, w: 180, h: 40 };
const menuBtn = { x: 310, y: 432, w: 180, h: 36 };
const playL1Btn = { x: 260, y: 235, w: 280, h: 40 };
const playL2Btn = { x: 260, y: 285, w: 280, h: 40 };
const instrBtn = { x: 260, y: 340, w: 135, h: 36 };
const soundBtn = { x: 405, y: 340, w: 135, h: 36 };
const musicBtn = { x: 330, y: 386, w: 140, h: 34 };
const victoryParticles = [];
const movingBlockers = [];

let showInstructions = false;
let soundEnabled = true;
let musicEnabled = true;
let audioCtx = null;
let musicTimer = null;

function initAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  if (musicEnabled && !musicTimer) {
    startBackgroundMusic();
  }
}

function playTone(freq, duration, type = "sine", gainVal = 0.08) {
  if (!soundEnabled || !audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function playIceBreakSound() {
  playTone(140, 0.18, "sawtooth", 0.09);
  playTone(90, 0.24, "triangle", 0.07);
}

function playAgentStepSound() {
  playTone(520 + Math.random() * 80, 0.04, "sine", 0.015);
}

function startBackgroundMusic() {
  if (musicTimer || !audioCtx) return;
  const notes = [261.63, 329.63, 392.0, 493.88, 392.0, 329.63];
  let idx = 0;
  musicTimer = setInterval(() => {
    if (!musicEnabled || !audioCtx || audioCtx.state !== "running") return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(notes[idx % notes.length], audioCtx.currentTime);
    gain.gain.setValueAtTime(0.025, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.55);
    idx += 1;
  }, 600);
}

// Level 1: One moving library agent patrolling a simple loop
const libraryAgents = [
  {
    name: "Archivist",
    color: "#56d4dd",
    x: 225,
    y: 115,
    radius: 13,
    speed: 90,
    turnSpeed: 6,
    angle: 0,
    animTime: 0,
    waypointIndex: 1,
    path: [
      { x: 225, y: 115 },
      { x: 585, y: 115 },
      { x: 585, y: 270 },
      { x: 225, y: 270 },
    ],
  },
];

/**
 * Resize the canvas to fit the viewport while preserving aspect ratio
 * and handling high-DPI displays.
 */
function resizeCanvas() {
  dpr = window.devicePixelRatio || 1;
  const availWidth = Math.max(320, window.innerWidth - VIEWPORT_PADDING);
  const availHeight = Math.max(240, window.innerHeight - VIEWPORT_PADDING);

  scale = Math.min(availWidth / LOGICAL_WIDTH, availHeight / LOGICAL_HEIGHT);

  const displayWidth = Math.floor(LOGICAL_WIDTH * scale);
  const displayHeight = Math.floor(LOGICAL_HEIGHT * scale);

  canvas.style.width = `${displayWidth}px`;
  canvas.style.height = `${displayHeight}px`;
  canvas.width = Math.floor(displayWidth * dpr);
  canvas.height = Math.floor(displayHeight * dpr);
}

/**
 * Convert client pointer coordinates to logical canvas coordinates.
 * @param {number} clientX
 * @param {number} clientY
 */
function updateMousePosition(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  mouse.x = Math.max(0, Math.min(LOGICAL_WIDTH, (clientX - rect.left) / scale));
  mouse.y = Math.max(0, Math.min(LOGICAL_HEIGHT, (clientY - rect.top) / scale));
}

window.addEventListener("resize", resizeCanvas);

window.addEventListener("keydown", (e) => {
  keys.add(e.code);
  if (e.code === "Space" && gameState === "playing") {
    player.pulse = 1;
  }
  if (e.code === "Enter" && gameState === "victory") {
    startLevel(currentLevel >= 2 ? 1 : currentLevel + 1);
  }
  if (e.code === "Enter" && gameState === "gameover") {
    startLevel(currentLevel);
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
});

canvas.addEventListener("mousemove", (e) => {
  updateMousePosition(e.clientX, e.clientY);
});

canvas.addEventListener("mousedown", (e) => {
  initAudio();
  updateMousePosition(e.clientX, e.clientY);
  if (e.button === 0) {
    if (gameState === "menu") {
      if (showInstructions) {
        showInstructions = false;
        return;
      }
      if (
        mouse.x >= playL1Btn.x &&
        mouse.x <= playL1Btn.x + playL1Btn.w &&
        mouse.y >= playL1Btn.y &&
        mouse.y <= playL1Btn.y + playL1Btn.h
      ) {
        startLevel(1);
      } else if (
        unlockedLevel >= 2 &&
        mouse.x >= playL2Btn.x &&
        mouse.x <= playL2Btn.x + playL2Btn.w &&
        mouse.y >= playL2Btn.y &&
        mouse.y <= playL2Btn.y + playL2Btn.h
      ) {
        startLevel(2);
      } else if (
        mouse.x >= instrBtn.x &&
        mouse.x <= instrBtn.x + instrBtn.w &&
        mouse.y >= instrBtn.y &&
        mouse.y <= instrBtn.y + instrBtn.h
      ) {
        showInstructions = true;
      } else if (
        mouse.x >= soundBtn.x &&
        mouse.x <= soundBtn.x + soundBtn.w &&
        mouse.y >= soundBtn.y &&
        mouse.y <= soundBtn.y + soundBtn.h
      ) {
        soundEnabled = !soundEnabled;
      } else if (
        mouse.x >= musicBtn.x &&
        mouse.x <= musicBtn.x + musicBtn.w &&
        mouse.y >= musicBtn.y &&
        mouse.y <= musicBtn.y + musicBtn.h
      ) {
        musicEnabled = !musicEnabled;
      }
      return;
    }

    if (gameState === "victory" || gameState === "gameover") {
      if (
        mouse.x >= nextLevelBtn.x &&
        mouse.x <= nextLevelBtn.x + nextLevelBtn.w &&
        mouse.y >= nextLevelBtn.y &&
        mouse.y <= nextLevelBtn.y + nextLevelBtn.h
      ) {
        if (gameState === "gameover") {
          startLevel(currentLevel);
        } else {
          startLevel(currentLevel >= 2 ? 1 : currentLevel + 1);
        }
      } else if (
        mouse.x >= menuBtn.x &&
        mouse.x <= menuBtn.x + menuBtn.w &&
        mouse.y >= menuBtn.y &&
        mouse.y <= menuBtn.y + menuBtn.h
      ) {
        gameState = "menu";
      }
      return;
    }
    mouse.isDown = true;
    player.pulse = 1;
    handleSignClick(mouse.x, mouse.y);
  }
});

canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  updateMousePosition(e.clientX, e.clientY);
  removeSignAt(mouse.x, mouse.y);
});

/**
 * Find a sign at (x, y) within SIGN_RADIUS.
 * @param {number} x
 * @param {number} y
 * @returns {number} Index in signs array, or -1 if none.
 */
function findSignIndexAt(x, y) {
  return signs.findIndex((s) => Math.hypot(s.x - x, s.y - y) <= SIGN_RADIUS + 4);
}

/**
 * Place a new temporary sign or cycle an existing sign's direction.
 * @param {number} x
 * @param {number} y
 */
function handleSignClick(x, y) {
  const existingIdx = findSignIndexAt(x, y);
  if (existingIdx !== -1) {
    signs[existingIdx].dirIndex = (signs[existingIdx].dirIndex + 1) % SIGN_DIRECTIONS.length;
    signs[existingIdx].ttl = SIGN_LIFETIME;
    return;
  }

  // Avoid placing inside walls or bookshelves
  if (
    x < WALL_THICKNESS + SIGN_RADIUS ||
    x > LOGICAL_WIDTH - WALL_THICKNESS - SIGN_RADIUS ||
    y < WALL_THICKNESS + SIGN_RADIUS ||
    y > LOGICAL_HEIGHT - WALL_THICKNESS - SIGN_RADIUS
  ) {
    return;
  }
  for (const shelf of bookshelves) {
    if (
      x > shelf.x - SIGN_RADIUS &&
      x < shelf.x + shelf.w + SIGN_RADIUS &&
      y > shelf.y - SIGN_RADIUS &&
      y < shelf.y + shelf.h + SIGN_RADIUS
    ) {
      return;
    }
  }

  if (signs.length >= maxSigns || signBudget <= 0) {
    return;
  }

  signBudget -= 1;
  signs.push({
    x,
    y,
    dirIndex: 0,
    ttl: SIGN_LIFETIME,
  });
}

/**
 * Remove a sign at (x, y) if present.
 * @param {number} x
 * @param {number} y
 */
function removeSignAt(x, y) {
  const idx = findSignIndexAt(x, y);
  if (idx !== -1) {
    signs.splice(idx, 1);
    signBudget += 1;
  }
}

window.addEventListener("mouseup", () => {
  mouse.isDown = false;
});

/**
 * Resolve circle-vs-AABB collision so the player slides smoothly along shelves.
 * @param {{x:number, y:number, radius:number}} circle
 * @param {{x:number, y:number, w:number, h:number}} rect
 */
function resolveCircleRect(circle, rect) {
  const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.h));
  const dx = circle.x - closestX;
  const dy = circle.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq < circle.radius * circle.radius) {
    const dist = Math.sqrt(distSq) || 0.001;
    const overlap = circle.radius - dist;
    circle.x += (dx / dist) * overlap;
    circle.y += (dy / dist) * overlap;
  }
}

/**
 * Normalize an angle to [-PI, PI] for shortest-path rotation.
 * @param {number} a
 * @returns {number}
 */
function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Check whether a circle at (x, y) is blocked by walls or bookshelves.
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 * @returns {boolean}
 */
function isPositionBlocked(x, y, radius) {
  if (
    x < WALL_THICKNESS + radius ||
    x > LOGICAL_WIDTH - WALL_THICKNESS - radius ||
    y < WALL_THICKNESS + radius ||
    y > LOGICAL_HEIGHT - WALL_THICKNESS - radius
  ) {
    return true;
  }

  for (const shelf of bookshelves) {
    const closestX = Math.max(shelf.x, Math.min(x, shelf.x + shelf.w));
    const closestY = Math.max(shelf.y, Math.min(y, shelf.y + shelf.h));
    const dx = x - closestX;
    const dy = y - closestY;
    if (dx * dx + dy * dy < radius * radius) {
      return true;
    }
  }

  // Melted ice tiles are dangerous / inaccessible
  for (const tile of meltingTiles) {
    if (tile.state === "melted") {
      const closestX = Math.max(tile.x, Math.min(x, tile.x + tile.size));
      const closestY = Math.max(tile.y, Math.min(y, tile.y + tile.size));
      const dx = x - closestX;
      const dy = y - closestY;
      if (dx * dx + dy * dy < radius * radius) {
        return true;
      }
    }
  }

  // Moving blockers (Level 2+)
  for (const blocker of movingBlockers) {
    const closestX = Math.max(blocker.x, Math.min(x, blocker.x + blocker.w));
    const closestY = Math.max(blocker.y, Math.min(y, blocker.y + blocker.h));
    const dx = x - closestX;
    const dy = y - closestY;
    if (dx * dx + dy * dy < radius * radius) {
      return true;
    }
  }

  return false;
}

/**
 * Find a clear steering angle around blocked paths using lookahead probes.
 * @param {number} x
 * @param {number} y
 * @param {number} desiredAngle
 * @param {number} radius
 * @returns {number}
 */
function findClearAngle(x, y, desiredAngle, radius) {
  const lookahead = radius + 14;
  const offsets = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, (3 * Math.PI) / 4, -(3 * Math.PI) / 4, Math.PI];

  for (const offset of offsets) {
    const testAngle = desiredAngle + offset;
    const tx = x + Math.cos(testAngle) * lookahead;
    const ty = y + Math.sin(testAngle) * lookahead;
    if (!isPositionBlocked(tx, ty, radius)) {
      return testAngle;
    }
  }

  return desiredAngle + Math.PI;
}

/**
 * Update moving library agents along their predefined paths or sign redirects.
 * @param {number} dt
 */
function updateLibraryAgents(dt) {
  for (const agent of libraryAgents) {
    // Check if agent is over a temporary directional sign (or near one while blocked)
    const signDetectRadius = agent.isBlocked
      ? SIGN_RADIUS + agent.radius + 18
      : SIGN_RADIUS + agent.radius * 0.5;
    for (const sign of signs) {
      if (Math.hypot(agent.x - sign.x, agent.y - sign.y) <= signDetectRadius) {
        const dir = SIGN_DIRECTIONS[sign.dirIndex];
        agent.overrideDir = dir;
        agent.overrideTimer = 2.0;
        break;
      }
    }

    let desiredAngle;
    if (agent.overrideTimer > 0 && agent.overrideDir) {
      agent.overrideTimer -= dt;
      desiredAngle = agent.overrideDir.angle;
    } else {
      const target = agent.path[agent.waypointIndex];
      const dx = target.x - agent.x;
      const dy = target.y - agent.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 6) {
        agent.waypointIndex = (agent.waypointIndex + 1) % agent.path.length;
      }
      desiredAngle = Math.atan2(dy, dx);
    }

    // Detect if desired route is temporarily blocked by a moving blocker or obstacle
    const probeX = agent.x + Math.cos(desiredAngle) * (agent.radius + 18);
    const probeY = agent.y + Math.sin(desiredAngle) * (agent.radius + 18);
    agent.isBlocked = isPositionBlocked(probeX, probeY, agent.radius);

    // Avoid blocked paths (moving blockers, walls & bookshelves)
    const steeredAngle = findClearAngle(agent.x, agent.y, desiredAngle, agent.radius);
    const diff = normalizeAngle(steeredAngle - agent.angle);
    agent.angle += diff * Math.min(1, agent.turnSpeed * dt);

    agent.x += Math.cos(agent.angle) * agent.speed * dt;
    agent.y += Math.sin(agent.angle) * agent.speed * dt;

    // Keep inside arena boundaries and resolve any residual shelf contact
    agent.x = Math.max(
      WALL_THICKNESS + agent.radius,
      Math.min(LOGICAL_WIDTH - WALL_THICKNESS - agent.radius, agent.x)
    );
    agent.y = Math.max(
      WALL_THICKNESS + agent.radius,
      Math.min(LOGICAL_HEIGHT - WALL_THICKNESS - agent.radius, agent.y)
    );
    for (const shelf of bookshelves) {
      resolveCircleRect(agent, shelf);
    }
    for (const tile of meltingTiles) {
      if (tile.state === "melted") {
        resolveCircleRect(agent, { x: tile.x, y: tile.y, w: tile.size, h: tile.size });
      }
    }
    for (const blocker of movingBlockers) {
      resolveCircleRect(agent, blocker);
    }

    const prevAnim = agent.animTime;
    agent.animTime += dt * 8;
    if (Math.floor(prevAnim / Math.PI) !== Math.floor(agent.animTime / Math.PI)) {
      playAgentStepSound();
    }

    // Retrieve available records
    if (!agent.carryingRecord) {
      for (const rec of records) {
        if (rec.state === "available" && Math.hypot(agent.x - rec.x, agent.y - rec.y) <= agent.radius + 14) {
          rec.state = "carried";
          agent.carryingRecord = rec;
          break;
        }
      }
    } else {
      // Transport carried record with the agent
      agent.carryingRecord.x = agent.x;
      agent.carryingRecord.y = agent.y - 16;

      // Deliver to any designated collection point
      for (const cp of collectionPoints) {
        if (Math.hypot(agent.x - cp.x, agent.y - cp.y) <= cp.radius + agent.radius) {
          agent.carryingRecord.state = "delivered";
          agent.carryingRecord = null;
          deliveredCount += 1;
          break;
        }
      }
    }
  }
}

function triggerVictory() {
  gameState = "victory";
  unlockedLevel = Math.max(unlockedLevel, Math.min(2, currentLevel + 1));
  timeBonus = Math.floor(timeRemaining) * 10;
  totalScore = deliveredCount * 100 + timeBonus;
  campaignScore = currentLevel === 1 ? totalScore : campaignScore + totalScore;

  victoryParticles.length = 0;
  const colors = ["#56d4dd", "#d2a8ff", "#79c0ff", "#e3b341", "#f78166"];
  for (let i = 0; i < 60; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 180;
    victoryParticles.push({
      x: LOGICAL_WIDTH / 2,
      y: LOGICAL_HEIGHT / 2 - 40,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      r: 2.5 + Math.random() * 3.5,
      color: colors[i % colors.length],
      life: 1.5 + Math.random() * 1.5,
    });
  }
}

function startLevel(levelNum) {
  currentLevel = levelNum;
  gameState = "playing";
  timeRemaining = 90;
  deliveredCount = 0;
  signs.length = 0;
  victoryParticles.length = 0;

  player.x = LOGICAL_WIDTH / 2;
  player.y = LOGICAL_HEIGHT - 90;

  if (levelNum === 1) {
    currentLevelName = "Frozen Archive";
    maxSigns = 5;
    signBudget = 8;

    bookshelves.length = 0;
    bookshelves.push(
      { x: 280, y: 150, w: 100, h: 34, label: "Glacial Tomes" },
      { x: 450, y: 150, w: 100, h: 34, label: "Star Charts" },
      { x: 365, y: 340, w: 100, h: 34, label: "Frost Lore" }
    );

    recordRooms.length = 0;
    recordRooms.push({ x: 44, y: 120, w: 150, h: 190, name: "Record Room A" });

    collectionPoints.length = 0;
    collectionPoints.push({ x: 119, y: 223, radius: 34, name: "Drop-off A" });

    records.length = 0;
    records.push(
      { id: 1, x: 415, y: 115, color: "#56d4dd", state: "available" },
      { id: 2, x: 415, y: 260, color: "#d2a8ff", state: "available" },
      { id: 3, x: 240, y: 420, color: "#e3b341", state: "available" }
    );

    meltingTiles.length = 0;
    meltingTiles.push(
      { x: 316, y: 230, size: 48, state: "solid", timer: 0, phase: 0 },
      { x: 460, y: 230, size: 48, state: "solid", timer: 0, phase: 1.1 }
    );

    movingBlockers.length = 0;

    libraryAgents.length = 0;
    libraryAgents.push({
      name: "Archivist",
      color: "#56d4dd",
      x: 225,
      y: 115,
      radius: 13,
      speed: 90,
      turnSpeed: 6,
      angle: 0,
      animTime: 0,
      waypointIndex: 1,
      path: [
        { x: 225, y: 115 },
        { x: 585, y: 115 },
        { x: 585, y: 270 },
        { x: 225, y: 270 },
      ],
    });
  } else {
    currentLevelName = "Melting Library";
    maxSigns = 3; // Limited directional signs
    signBudget = 6; // Tight sign resource pool

    // Narrow passages
    bookshelves.length = 0;
    bookshelves.push(
      { x: 240, y: 130, w: 120, h: 34, label: "Glacial Tomes" },
      { x: 440, y: 130, w: 120, h: 34, label: "Star Charts" },
      { x: 240, y: 250, w: 120, h: 34, label: "Frost Lore" },
      { x: 440, y: 250, w: 120, h: 34, label: "Astrolabes" },
      { x: 340, y: 375, w: 120, h: 34, label: "Ancient Scrolls" }
    );

    recordRooms.length = 0;
    recordRooms.push(
      { x: 44, y: 95, w: 145, h: 185, name: "Record Room A" },
      { x: 611, y: 95, w: 145, h: 185, name: "Record Room B" }
    );

    collectionPoints.length = 0;
    collectionPoints.push(
      { x: 116, y: 196, radius: 32, name: "Drop-off A" },
      { x: 684, y: 196, radius: 32, name: "Drop-off B" }
    );

    records.length = 0;
    records.push(
      { id: 1, x: 400, y: 190, color: "#56d4dd", state: "available" },
      { id: 2, x: 200, y: 420, color: "#d2a8ff", state: "available" },
      { id: 3, x: 600, y: 420, color: "#e3b341", state: "available" },
      { id: 4, x: 400, y: 480, color: "#f78166", state: "available" },
      { id: 5, x: 145, y: 325, color: "#79c0ff", state: "available" }
    );

    meltingTiles.length = 0;
    meltingTiles.push(
      { x: 376, y: 175, size: 48, state: "cracking", timer: 1.0, phase: 0, meltRate: 1.6, disappearing: true },
      { x: 210, y: 310, size: 48, state: "solid", timer: 0, phase: 1.2, meltRate: 1.6, disappearing: true },
      { x: 542, y: 310, size: 48, state: "solid", timer: 0, phase: 2.1, meltRate: 1.6, disappearing: true },
      { x: 376, y: 430, size: 48, state: "cracking", timer: 1.5, phase: 0.7, meltRate: 1.6, disappearing: true }
    );

    // Moving ice blockers
    movingBlockers.length = 0;
    movingBlockers.push(
      { x: 376, y: 100, w: 48, h: 24, vx: 70, vy: 0, minX: 220, maxX: 530, minY: 100, maxY: 100 },
      { x: 220, y: 320, w: 28, h: 44, vx: 0, vy: 65, minX: 220, maxX: 220, minY: 295, maxY: 465 }
    );

    // Multiple agents on complex paths
    libraryAgents.length = 0;
    libraryAgents.push(
      {
        name: "Archivist",
        color: "#56d4dd",
        x: 210,
        y: 100,
        radius: 13,
        speed: 100,
        turnSpeed: 6,
        angle: 0,
        animTime: 0,
        waypointIndex: 1,
        path: [
          { x: 210, y: 100 },
          { x: 590, y: 100 },
          { x: 590, y: 300 },
          { x: 210, y: 300 },
        ],
      },
      {
        name: "Scribe",
        color: "#d2a8ff",
        x: 115,
        y: 315,
        radius: 13,
        speed: 90,
        turnSpeed: 5.5,
        angle: 0,
        animTime: 1.2,
        waypointIndex: 1,
        path: [
          { x: 115, y: 315 },
          { x: 115, y: 510 },
          { x: 315, y: 510 },
          { x: 315, y: 315 },
        ],
      },
      {
        name: "Keeper",
        color: "#e3b341",
        x: 685,
        y: 315,
        radius: 13,
        speed: 95,
        turnSpeed: 6,
        angle: Math.PI,
        animTime: 2.4,
        waypointIndex: 1,
        path: [
          { x: 685, y: 315 },
          { x: 485, y: 315 },
          { x: 485, y: 510 },
          { x: 685, y: 510 },
        ],
      }
    );
  }
}

/**
 * Update game state.
 * @param {number} dt - Delta time in seconds.
 */
function update(dt) {
  elapsedTime += dt;

  if (gameState === "menu" || gameState === "gameover") {
    return;
  }

  if (gameState === "victory") {
    for (const p of victoryParticles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      p.life -= dt;
    }
    return;
  }

  if (timeRemaining > 0 && deliveredCount < records.length) {
    timeRemaining = Math.max(0, timeRemaining - dt);
  }
  if (timeRemaining <= 0 && deliveredCount < records.length) {
    gameState = "gameover";
    return;
  }

  let dx = 0;
  let dy = 0;

  if (keys.has("ArrowLeft") || keys.has("KeyA")) dx -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) dx += 1;
  if (keys.has("ArrowUp") || keys.has("KeyW")) dy -= 1;
  if (keys.has("ArrowDown") || keys.has("KeyS")) dy += 1;

  if (dx !== 0 || dy !== 0) {
    player.state = "walking";
    if (dx !== 0 && dy !== 0) {
      const inv = 1 / Math.SQRT2;
      dx *= inv;
      dy *= inv;
    }
  } else {
    player.state = "idle";
  }

  player.animTime += dt * (player.state === "walking" ? 10 : 3);
  player.x += dx * player.speed * dt;
  player.y += dy * player.speed * dt;

  // Keep player inside frozen perimeter walls
  const minX = WALL_THICKNESS + player.radius;
  const maxX = LOGICAL_WIDTH - WALL_THICKNESS - player.radius;
  const minY = WALL_THICKNESS + player.radius;
  const maxY = LOGICAL_HEIGHT - WALL_THICKNESS - player.radius;

  player.x = Math.max(minX, Math.min(maxX, player.x));
  player.y = Math.max(minY, Math.min(maxY, player.y));

  for (const shelf of bookshelves) {
    resolveCircleRect(player, shelf);
  }

  // Prevent player from entering melted tiles or moving blockers
  for (const tile of meltingTiles) {
    if (tile.state === "melted") {
      resolveCircleRect(player, { x: tile.x, y: tile.y, w: tile.size, h: tile.size });
    }
  }
  for (const blocker of movingBlockers) {
    blocker.x += blocker.vx * dt;
    blocker.y += blocker.vy * dt;
    if (blocker.x < blocker.minX || blocker.x > blocker.maxX) {
      blocker.vx *= -1;
      blocker.x = Math.max(blocker.minX, Math.min(blocker.maxX, blocker.x));
    }
    if (blocker.y < blocker.minY || blocker.y > blocker.maxY) {
      blocker.vy *= -1;
      blocker.y = Math.max(blocker.minY, Math.min(blocker.maxY, blocker.y));
    }
    resolveCircleRect(player, blocker);
  }

  // Update melting tile state machine
  for (const tile of meltingTiles) {
    const playerOnTile =
      player.x > tile.x &&
      player.x < tile.x + tile.size &&
      player.y > tile.y &&
      player.y < tile.y + tile.size;

    const agentOnTile =
      currentLevel >= 2 &&
      libraryAgents.some(
        (a) => a.x > tile.x && a.x < tile.x + tile.size && a.y > tile.y && a.y < tile.y + tile.size
      );

    const rate = tile.meltRate || 1;
    const meltedDuration = tile.disappearing ? 8.0 : 5.0;

    if (tile.state === "solid") {
      if (playerOnTile || agentOnTile) {
        tile.state = "cracking";
        tile.timer = 0;
      }
    } else if (tile.state === "cracking") {
      tile.timer += dt * rate;
      if (tile.timer >= 3.0) {
        tile.state = "melted";
        tile.timer = 0;
        playIceBreakSound();
      }
    } else if (tile.state === "melted") {
      tile.timer += dt;
      if (tile.timer >= meltedDuration) {
        tile.state = "refreezing";
        tile.timer = 0;
      }
    } else if (tile.state === "refreezing") {
      tile.timer += dt;
      if (tile.timer >= 2.0) {
        tile.state = "solid";
        tile.timer = 0;
      }
    }
  }

  player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  player.pulse = Math.max(0, player.pulse - dt * 2.5);

  updateLibraryAgents(dt);

  // Update temporary sign lifetimes
  for (let i = signs.length - 1; i >= 0; i--) {
    signs[i].ttl -= dt;
    if (signs[i].ttl <= 0) {
      signs.splice(i, 1);
    }
  }

  if (deliveredCount >= records.length && gameState === "playing") {
    triggerVictory();
  }

  // Update snow particles
  for (const flake of snowflakes) {
    flake.y += flake.speedY * dt;
    flake.x += (flake.speedX + Math.sin(elapsedTime * 1.5 + flake.y * 0.02) * 8) * dt;

    if (flake.y > LOGICAL_HEIGHT) {
      flake.y = -4;
      flake.x = Math.random() * LOGICAL_WIDTH;
    }
    if (flake.x < 0) flake.x = LOGICAL_WIDTH;
    if (flake.x > LOGICAL_WIDTH) flake.x = 0;
  }
}

function drawIcyFloor() {
  const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  grad.addColorStop(0, "#0b192c");
  grad.addColorStop(0.5, "#102542");
  grad.addColorStop(1, "#0d1f36");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Ice tile grid
  ctx.strokeStyle = "rgba(165, 214, 255, 0.08)";
  ctx.lineWidth = 1;
  for (let x = WALL_THICKNESS; x <= LOGICAL_WIDTH - WALL_THICKNESS; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, WALL_THICKNESS);
    ctx.lineTo(x, LOGICAL_HEIGHT - WALL_THICKNESS);
    ctx.stroke();
  }
  for (let y = WALL_THICKNESS; y <= LOGICAL_HEIGHT - WALL_THICKNESS; y += 48) {
    ctx.beginPath();
    ctx.moveTo(WALL_THICKNESS, y);
    ctx.lineTo(LOGICAL_WIDTH - WALL_THICKNESS, y);
    ctx.stroke();
  }

  // Subtle frost cracks
  ctx.strokeStyle = "rgba(202, 232, 255, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(180, 440);
  ctx.lineTo(230, 465);
  ctx.lineTo(260, 505);
  ctx.moveTo(560, 180);
  ctx.lineTo(590, 220);
  ctx.lineTo(575, 260);
  ctx.stroke();
}

function drawMeltingTiles() {
  for (const tile of meltingTiles) {
    ctx.save();
    if (tile.state === "solid") {
      ctx.fillStyle = "rgba(121, 192, 255, 0.12)";
      ctx.strokeStyle = "rgba(165, 214, 255, 0.35)";
      ctx.lineWidth = 1;
      ctx.fillRect(tile.x, tile.y, tile.size, tile.size);
      ctx.strokeRect(tile.x, tile.y, tile.size, tile.size);
    } else if (tile.state === "cracking") {
      const warn = 0.45 + 0.45 * Math.sin(elapsedTime * 10 + tile.phase);
      ctx.fillStyle = `rgba(227, 179, 65, ${0.18 + warn * 0.2})`;
      ctx.strokeStyle = `rgba(247, 129, 102, ${0.5 + warn * 0.5})`;
      ctx.lineWidth = 2;
      ctx.fillRect(tile.x, tile.y, tile.size, tile.size);
      ctx.strokeRect(tile.x, tile.y, tile.size, tile.size);

      // Animated crack lines
      ctx.strokeStyle = "#f78166";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tile.x + 8, tile.y + 8);
      ctx.lineTo(tile.x + 24, tile.y + 22);
      ctx.lineTo(tile.x + 40, tile.y + 14);
      ctx.moveTo(tile.x + 24, tile.y + 22);
      ctx.lineTo(tile.x + 18, tile.y + 40);
      ctx.stroke();

      // Warning indicator & countdown bar
      const pct = Math.max(0, 1 - tile.timer / 3.0);
      ctx.fillStyle = "rgba(13, 17, 23, 0.75)";
      ctx.fillRect(tile.x + 6, tile.y + tile.size - 8, tile.size - 12, 4);
      ctx.fillStyle = "#f85149";
      ctx.fillRect(tile.x + 6, tile.y + tile.size - 8, (tile.size - 12) * pct, 4);

      ctx.fillStyle = "#f85149";
      ctx.font = "700 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", tile.x + tile.size / 2, tile.y + 15);
    } else if (tile.state === "melted") {
      ctx.fillStyle = "#06101e";
      ctx.strokeStyle = "#f85149";
      ctx.lineWidth = 2;
      ctx.fillRect(tile.x, tile.y, tile.size, tile.size);
      ctx.strokeRect(tile.x, tile.y, tile.size, tile.size);

      // Animated water ripple
      const ripple = (elapsedTime * 16 + tile.phase * 10) % 18;
      ctx.strokeStyle = "rgba(86, 212, 221, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(tile.x + tile.size / 2, tile.y + tile.size / 2, 4 + ripple, 0, Math.PI * 2);
      ctx.stroke();
    } else if (tile.state === "refreezing") {
      ctx.fillStyle = "rgba(86, 212, 221, 0.22)";
      ctx.strokeStyle = "#79c0ff";
      ctx.lineWidth = 1.5;
      ctx.fillRect(tile.x, tile.y, tile.size, tile.size);
      ctx.strokeRect(tile.x, tile.y, tile.size, tile.size);
    }
    ctx.restore();

    if (agent.isBlocked) {
      ctx.fillStyle = "#f85149";
      ctx.font = "700 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", agent.x, agent.y - agent.radius - 6);
    }
  }
}

function drawMovingBlockers() {
  for (const b of movingBlockers) {
    ctx.save();
    ctx.fillStyle = "#1f4e79";
    ctx.strokeStyle = "#79c0ff";
    ctx.lineWidth = 2;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeRect(b.x, b.y, b.w, b.h);

    // Frost diagonal sheen
    ctx.strokeStyle = "rgba(224, 244, 255, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(b.x + 4, b.y + b.h - 4);
    ctx.lineTo(b.x + b.w - 4, b.y + 4);
    ctx.stroke();
    ctx.restore();

    if (agent.isBlocked) {
      ctx.fillStyle = "#f85149";
      ctx.font = "700 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", agent.x, agent.y - agent.radius - 6);
    }
  }
}

function drawFrozenWalls() {
  ctx.fillStyle = "#1b3a5c";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, WALL_THICKNESS);
  ctx.fillRect(0, LOGICAL_HEIGHT - WALL_THICKNESS, LOGICAL_WIDTH, WALL_THICKNESS);
  ctx.fillRect(0, 0, WALL_THICKNESS, LOGICAL_HEIGHT);
  ctx.fillRect(LOGICAL_WIDTH - WALL_THICKNESS, 0, WALL_THICKNESS, LOGICAL_HEIGHT);

  // Frost rim highlight
  ctx.strokeStyle = "#79c0ff";
  ctx.lineWidth = 2;
  ctx.strokeRect(
    WALL_THICKNESS,
    WALL_THICKNESS,
    LOGICAL_WIDTH - WALL_THICKNESS * 2,
    LOGICAL_HEIGHT - WALL_THICKNESS * 2
  );
}

function drawRecordRooms() {
  for (const room of recordRooms) {
    // Translucent frosted floor rug
    ctx.fillStyle = "rgba(86, 212, 221, 0.08)";
    ctx.strokeStyle = "rgba(121, 192, 255, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.fillRect(room.x, room.y, room.w, room.h);
    ctx.strokeRect(room.x, room.y, room.w, room.h);

    // Record turntable / archive disc
    const rx = room.x + room.w / 2;
    const ry = room.y + room.h / 2 + 8;

    ctx.fillStyle = "#0d1117";
    ctx.strokeStyle = "#56d4dd";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rx, ry, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Grooves
    ctx.strokeStyle = "rgba(165, 214, 255, 0.25)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(rx, ry, 22, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#d2a8ff";
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();

    // Room label
    ctx.fillStyle = "#a5d6ff";
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(room.name, rx, room.y + 22);
  }
}

function drawBookshelves() {
  const spineColors = ["#58a6ff", "#d2a8ff", "#56d4dd", "#f78166", "#e3b341"];

  for (const shelf of bookshelves) {
    // Wooden/frosted frame
    ctx.fillStyle = "#2b2118";
    ctx.fillRect(shelf.x, shelf.y, shelf.w, shelf.h);

    // Book spines
    const bookWidth = 8;
    for (let bx = shelf.x + 6, i = 0; bx < shelf.x + shelf.w - 10; bx += bookWidth + 2, i++) {
      ctx.fillStyle = spineColors[i % spineColors.length];
      ctx.fillRect(bx, shelf.y + 6, bookWidth, shelf.h - 12);
    }

    // Snow/frost cap on top
    ctx.fillStyle = "rgba(224, 244, 255, 0.85)";
    ctx.fillRect(shelf.x - 2, shelf.y - 3, shelf.w + 4, 6);
  }
}

function drawCrystals() {
  for (const c of crystals) {
    const glow = 0.55 + 0.45 * Math.sin(elapsedTime * 2.5 + c.phase);
    const radius = c.size * (2.2 + glow * 0.6);

    const grad = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, radius);
    grad.addColorStop(0, c.color);
    grad.addColorStop(1, "rgba(121, 192, 255, 0)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Crystal shard polygon
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - c.size);
    ctx.lineTo(c.x + c.size * 0.6, c.y);
    ctx.lineTo(c.x, c.y + c.size * 0.8);
    ctx.lineTo(c.x - c.size * 0.6, c.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawSnow() {
  for (const flake of snowflakes) {
    ctx.fillStyle = `rgba(235, 248, 255, ${flake.alpha})`;
    ctx.beginPath();
    ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRecords() {
  for (const rec of records) {
    if (rec.state === "delivered") continue;

    ctx.save();
    ctx.translate(rec.x, rec.y);

    // Outer vinyl disc
    ctx.fillStyle = "#0d1117";
    ctx.strokeStyle = rec.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Center label
    ctx.fillStyle = rec.color;
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    if (agent.isBlocked) {
      ctx.fillStyle = "#f85149";
      ctx.font = "700 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", agent.x, agent.y - agent.radius - 6);
    }
  }
}

function drawSigns() {
  for (const sign of signs) {
    const dir = SIGN_DIRECTIONS[sign.dirIndex];
    const lifeRatio = Math.max(0, sign.ttl / SIGN_LIFETIME);

    ctx.save();
    ctx.translate(sign.x, sign.y);

    // Base plate
    ctx.fillStyle = "rgba(31, 111, 235, 0.25)";
    ctx.strokeStyle = "#79c0ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, SIGN_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Remaining lifetime arc
    ctx.strokeStyle = "#56d4dd";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, SIGN_RADIUS + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lifeRatio);
    ctx.stroke();

    // Directional arrow
    ctx.rotate(dir.angle);
    ctx.strokeStyle = "#ffffff";
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(7, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(3, -5);
    ctx.lineTo(3, 5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    if (agent.isBlocked) {
      ctx.fillStyle = "#f85149";
      ctx.font = "700 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", agent.x, agent.y - agent.radius - 6);
    }
  }
}

function drawLibraryAgents() {
  for (const agent of libraryAgents) {
    // Subtle patrol path
    ctx.strokeStyle = "rgba(165, 214, 255, 0.12)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    agent.path.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    const stride = Math.sin(agent.animTime) * 4;

    ctx.save();
    ctx.translate(agent.x, agent.y);

    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    ctx.beginPath();
    ctx.ellipse(0, agent.radius - 2, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(agent.angle);

    // Animated feet
    ctx.fillStyle = "#0d1117";
    ctx.beginPath();
    ctx.arc(stride, -6, 3.5, 0, Math.PI * 2);
    ctx.arc(-stride, 6, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Robe
    ctx.fillStyle = agent.color;
    ctx.strokeStyle = "#e6edf3";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, agent.radius - 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Direction indicator
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(agent.radius - 4, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    if (agent.isBlocked) {
      ctx.fillStyle = "#f85149";
      ctx.font = "700 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", agent.x, agent.y - agent.radius - 6);
    }
  }
}

function drawPlayerAndReticle() {
  // Aim line
  ctx.strokeStyle = "rgba(121, 192, 255, 0.3)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  ctx.lineTo(mouse.x, mouse.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Mouse reticle
  ctx.strokeStyle = mouse.isDown ? "#f78166" : "#d2a8ff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mouse.x, mouse.y, 9, 0, Math.PI * 2);
  ctx.stroke();

  // Player character (idle & walking animations)
  const bob =
    player.state === "walking"
      ? Math.abs(Math.sin(player.animTime)) * 3.5
      : Math.sin(player.animTime) * 1.5;
  const stride = player.state === "walking" ? Math.sin(player.animTime) * 6 : 0;

  ctx.save();
  ctx.translate(player.x, player.y);

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.ellipse(0, player.radius - 2, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(player.angle);

  if (player.pulse > 0) {
    ctx.strokeStyle = `rgba(86, 212, 221, ${player.pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, player.radius + (1 - player.pulse) * 24, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Animated feet
  ctx.fillStyle = "#0d1117";
  ctx.beginPath();
  ctx.arc(stride, -8, 4.5, 0, Math.PI * 2);
  ctx.arc(-stride, 8, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Cloak / body with bob
  ctx.fillStyle = "#1f6feb";
  ctx.strokeStyle = "#a5d6ff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, -bob * 0.3, player.radius - 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hood / head
  ctx.fillStyle = "#58a6ff";
  ctx.beginPath();
  ctx.arc(3, -bob * 0.3, 8, 0, Math.PI * 2);
  ctx.fill();

  // Direction lantern / staff tip
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(player.radius + 6, 0);
  ctx.stroke();

  ctx.restore();
}

function getFloorCondition() {
  const hasMelted = meltingTiles.some((t) => t.state === "melted");
  if (hasMelted) return { label: "Hazardous", color: "#f85149" };
  const hasCracking = meltingTiles.some((t) => t.state === "cracking");
  if (hasCracking) return { label: "Cracking", color: "#e3b341" };
  return { label: "Stable", color: "#56d4dd" };
}

function drawHUD() {
  const remainingSigns = Math.max(0, maxSigns - signs.length);
  const mins = Math.floor(timeRemaining / 60);
  const secs = Math.floor(timeRemaining % 60)
    .toString()
    .padStart(2, "0");
  const floor = getFloorCondition();
  const objectiveText =
    deliveredCount >= records.length
      ? "Objective: All records delivered!"
      : `Objective: Route agents to deliver records (${deliveredCount}/${records.length})`;

  ctx.save();
  ctx.fillStyle = "rgba(13, 17, 23, 0.82)";
  ctx.strokeStyle = "rgba(121, 192, 255, 0.35)";
  ctx.lineWidth = 1;
  ctx.fillRect(36, 34, LOGICAL_WIDTH - 72, 46);
  ctx.strokeRect(36, 34, LOGICAL_WIDTH - 72, 46);

  ctx.font = "600 13px system-ui, sans-serif";
  ctx.textAlign = "left";

  // Row 1: Level, Timer, Records, Remaining Signs, Floor Condition
  ctx.fillStyle = "#e6edf3";
  ctx.fillText(`Lv ${currentLevel}: ${currentLevelName}`, 48, 53);

  ctx.fillStyle = timeRemaining <= 15 ? "#f85149" : "#79c0ff";
  ctx.fillText(`Time: ${mins}:${secs}`, 210, 53);

  ctx.fillStyle = "#56d4dd";
  ctx.fillText(`Records: ${deliveredCount}/${records.length}`, 305, 53);

  ctx.fillStyle = "#d2a8ff";
  ctx.fillText(`Signs: ${remainingSigns}/${maxSigns} (Pool: ${signBudget})`, 415, 53);

  ctx.fillStyle = floor.color;
  ctx.fillText(`Floor: ${floor.label}`, 580, 53);

  // Row 2: Objective
  ctx.fillStyle = deliveredCount >= records.length ? "#56d4dd" : "#a5d6ff";
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillText(objectiveText, 48, 72);

  ctx.restore();
}

function drawVictoryScreen() {
  if (gameState !== "victory" && gameState !== "gameover") return;

  ctx.save();
  ctx.fillStyle = "rgba(13, 17, 23, 0.78)";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  if (gameState === "victory") {
    for (const p of victoryParticles) {
      if (p.life <= 0) continue;
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Score / Status card
  const cardX = 210;
  const cardY = 140;
  const cardW = 380;
  const cardH = 320;

  ctx.fillStyle = "#161b22";
  ctx.strokeStyle = gameState === "gameover" ? "#f85149" : "#56d4dd";
  ctx.lineWidth = 2.5;
  ctx.fillRect(cardX, cardY, cardW, cardH);
  ctx.strokeRect(cardX, cardY, cardW, cardH);

  ctx.textAlign = "center";
  if (gameState === "gameover") {
    ctx.fillStyle = "#f85149";
    ctx.font = "700 24px system-ui, sans-serif";
    ctx.fillText("Time's Up!", LOGICAL_WIDTH / 2, 195);

    ctx.fillStyle = "#e6edf3";
    ctx.font = "15px system-ui, sans-serif";
    ctx.fillText(
      `Delivered ${deliveredCount}/${records.length} records in ${currentLevelName}.`,
      LOGICAL_WIDTH / 2,
      250
    );
  } else {
    const isFinal = currentLevel >= 2;
    ctx.fillStyle = "#56d4dd";
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.fillText(
      isFinal ? "All Levels Complete!" : `Level ${currentLevel} Complete!`,
      LOGICAL_WIDTH / 2,
      185
    );

    ctx.fillStyle = "#e3b341";
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.fillText(
      isFinal ? `Campaign Score: ${campaignScore}` : `Level ${unlockedLevel} Unlocked!`,
      LOGICAL_WIDTH / 2,
      215
    );

    ctx.fillStyle = "#e6edf3";
    ctx.font = "15px system-ui, sans-serif";
    ctx.fillText(
      `Records Delivered: ${deliveredCount}/${records.length} (+${deliveredCount * 100})`,
      LOGICAL_WIDTH / 2,
      260
    );
    ctx.fillText(`Time Bonus: +${timeBonus}`, LOGICAL_WIDTH / 2, 290);

    ctx.fillStyle = "#79c0ff";
    ctx.font = "700 20px system-ui, sans-serif";
    ctx.fillText(`Level Score: ${totalScore}`, LOGICAL_WIDTH / 2, 335);
  }

  // Action button
  const hovering =
    mouse.x >= nextLevelBtn.x &&
    mouse.x <= nextLevelBtn.x + nextLevelBtn.w &&
    mouse.y >= nextLevelBtn.y &&
    mouse.y <= nextLevelBtn.y + nextLevelBtn.h;

  ctx.fillStyle = hovering ? "#388bfd" : "#1f6feb";
  ctx.strokeStyle = "#a5d6ff";
  ctx.lineWidth = 2;
  ctx.fillRect(nextLevelBtn.x, nextLevelBtn.y, nextLevelBtn.w, nextLevelBtn.h);
  ctx.strokeRect(nextLevelBtn.x, nextLevelBtn.y, nextLevelBtn.w, nextLevelBtn.h);

  ctx.fillStyle = "#ffffff";
  ctx.font = "600 16px system-ui, sans-serif";
  const btnLabel =
    gameState === "gameover"
      ? "Retry Level"
      : currentLevel >= 2
      ? "Play Again"
      : "Next Level →";
  ctx.fillText(btnLabel, LOGICAL_WIDTH / 2, nextLevelBtn.y + 26);

  // Main Menu button
  const menuHover =
    mouse.x >= menuBtn.x &&
    mouse.x <= menuBtn.x + menuBtn.w &&
    mouse.y >= menuBtn.y &&
    mouse.y <= menuBtn.y + menuBtn.h;
  ctx.fillStyle = menuHover ? "#30363d" : "#21262d";
  ctx.strokeStyle = "#8b949e";
  ctx.lineWidth = 1.5;
  ctx.fillRect(menuBtn.x, menuBtn.y, menuBtn.w, menuBtn.h);
  ctx.strokeRect(menuBtn.x, menuBtn.y, menuBtn.w, menuBtn.h);

  ctx.fillStyle = "#e6edf3";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("Main Menu", LOGICAL_WIDTH / 2, menuBtn.y + 23);

  ctx.restore();
}

function drawMenuScreen() {
  if (gameState !== "menu") return;

  ctx.save();
  ctx.fillStyle = "rgba(13, 17, 23, 0.85)";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  ctx.textAlign = "center";
  ctx.fillStyle = "#79c0ff";
  ctx.font = "700 32px system-ui, sans-serif";
  ctx.fillText("Ice Library", LOGICAL_WIDTH / 2, 170);

  ctx.fillStyle = "#a5d6ff";
  ctx.font = "15px system-ui, sans-serif";
  ctx.fillText("Redirect library agents to deliver records before the ice melts", LOGICAL_WIDTH / 2, 205);

  // Level 1 button
  const h1 =
    mouse.x >= playL1Btn.x &&
    mouse.x <= playL1Btn.x + playL1Btn.w &&
    mouse.y >= playL1Btn.y &&
    mouse.y <= playL1Btn.y + playL1Btn.h;
  ctx.fillStyle = h1 ? "#388bfd" : "#1f6feb";
  ctx.strokeStyle = "#a5d6ff";
  ctx.lineWidth = 2;
  ctx.fillRect(playL1Btn.x, playL1Btn.y, playL1Btn.w, playL1Btn.h);
  ctx.strokeRect(playL1Btn.x, playL1Btn.y, playL1Btn.w, playL1Btn.h);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.fillText("Level 1: Frozen Archive", LOGICAL_WIDTH / 2, playL1Btn.y + 28);

  // Level 2 button
  const l2Unlocked = unlockedLevel >= 2;
  const h2 =
    l2Unlocked &&
    mouse.x >= playL2Btn.x &&
    mouse.x <= playL2Btn.x + playL2Btn.w &&
    mouse.y >= playL2Btn.y &&
    mouse.y <= playL2Btn.y + playL2Btn.h;
  ctx.fillStyle = l2Unlocked ? (h2 ? "#388bfd" : "#1f6feb") : "#21262d";
  ctx.strokeStyle = l2Unlocked ? "#a5d6ff" : "#30363d";
  ctx.fillRect(playL2Btn.x, playL2Btn.y, playL2Btn.w, playL2Btn.h);
  ctx.strokeRect(playL2Btn.x, playL2Btn.y, playL2Btn.w, playL2Btn.h);
  ctx.fillStyle = l2Unlocked ? "#ffffff" : "#8b949e";
  ctx.fillText(
    l2Unlocked ? "Level 2: Melting Library" : "Level 2: Melting Library (Locked)",
    LOGICAL_WIDTH / 2,
    playL2Btn.y + 25
  );

  // Instructions & Sound buttons
  ctx.fillStyle = "#21262d";
  ctx.strokeStyle = "#79c0ff";
  ctx.lineWidth = 1.5;
  ctx.fillRect(instrBtn.x, instrBtn.y, instrBtn.w, instrBtn.h);
  ctx.strokeRect(instrBtn.x, instrBtn.y, instrBtn.w, instrBtn.h);
  ctx.fillStyle = "#e6edf3";
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.fillText("Instructions", instrBtn.x + instrBtn.w / 2, instrBtn.y + 22);

  ctx.fillStyle = "#21262d";
  ctx.strokeStyle = soundEnabled ? "#56d4dd" : "#f85149";
  ctx.fillRect(soundBtn.x, soundBtn.y, soundBtn.w, soundBtn.h);
  ctx.strokeRect(soundBtn.x, soundBtn.y, soundBtn.w, soundBtn.h);
  ctx.fillStyle = "#e6edf3";
  ctx.fillText(`SFX: ${soundEnabled ? "ON" : "OFF"}`, soundBtn.x + soundBtn.w / 2, soundBtn.y + 22);

  ctx.fillStyle = "#21262d";
  ctx.strokeStyle = musicEnabled ? "#d2a8ff" : "#f85149";
  ctx.fillRect(musicBtn.x, musicBtn.y, musicBtn.w, musicBtn.h);
  ctx.strokeRect(musicBtn.x, musicBtn.y, musicBtn.w, musicBtn.h);
  ctx.fillStyle = "#e6edf3";
  ctx.fillText(`Music: ${musicEnabled ? "ON" : "OFF"}`, musicBtn.x + musicBtn.w / 2, musicBtn.y + 21);

  if (showInstructions) {
    ctx.fillStyle = "rgba(13, 17, 23, 0.95)";
    ctx.strokeStyle = "#56d4dd";
    ctx.lineWidth = 2;
    ctx.fillRect(160, 150, 480, 290);
    ctx.strokeRect(160, 150, 480, 290);

    ctx.fillStyle = "#56d4dd";
    ctx.font = "700 20px system-ui, sans-serif";
    ctx.fillText("How to Play", LOGICAL_WIDTH / 2, 190);

    ctx.fillStyle = "#e6edf3";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("• Move: WASD or Arrow Keys", LOGICAL_WIDTH / 2, 235);
    ctx.fillText("• Left-Click: Place or Rotate Directional Sign", LOGICAL_WIDTH / 2, 265);
    ctx.fillText("• Right-Click: Remove Sign (refunds sign pool)", LOGICAL_WIDTH / 2, 295);
    ctx.fillText("• Goal: Redirect agents to deliver all records", LOGICAL_WIDTH / 2, 325);
    ctx.fillText("  to Record Rooms before the timer expires!", LOGICAL_WIDTH / 2, 350);

    ctx.fillStyle = "#a5d6ff";
    ctx.font = "13px system-ui, sans-serif";
    ctx.fillText("Click anywhere to close", LOGICAL_WIDTH / 2, 410);
  }

  ctx.restore();
}

/**
 * Render the current frame to the canvas.
 */
function render() {
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  drawIcyFloor();
  drawMeltingTiles();
  drawRecordRooms();
  drawBookshelves();
  drawMovingBlockers();
  drawCrystals();
  drawFrozenWalls();
  drawSigns();
  drawLibraryAgents();
  drawRecords();
  drawPlayerAndReticle();
  drawSnow();
  drawHUD();
  drawVictoryScreen();
  drawMenuScreen();
}

/**
 * Main animation loop.
 * @param {number} timestamp
 */
function gameLoop(timestamp) {
  const dt = lastTime ? Math.min(0.05, (timestamp - lastTime) / 1000) : 0;
  lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

resizeCanvas();
requestAnimationFrame(gameLoop);
