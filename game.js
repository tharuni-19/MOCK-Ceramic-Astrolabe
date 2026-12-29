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

// Frozen bookshelves (solid obstacles)
const bookshelves = [
  { x: 250, y: 120, w: 110, h: 36, label: "Glacial Tomes" },
  { x: 440, y: 120, w: 110, h: 36, label: "Star Charts" },
  { x: 250, y: 240, w: 110, h: 36, label: "Frost Lore" },
  { x: 440, y: 240, w: 110, h: 36, label: "Astrolabes" },
  { x: 345, y: 360, w: 110, h: 36, label: "Ancient Scrolls" },
];

// Record rooms (left and right alcoves)
const recordRooms = [
  { x: 44, y: 90, w: 150, h: 190, name: "Record Room A" },
  { x: 606, y: 90, w: 150, h: 190, name: "Record Room B" },
];

// Designated collection points inside the record rooms
const collectionPoints = [
  { x: 119, y: 193, radius: 34, name: "Drop-off A" },
  { x: 681, y: 193, radius: 34, name: "Drop-off B" },
];

// Collectible library records
const records = [
  { id: 1, x: 400, y: 190, color: "#56d4dd", state: "available" },
  { id: 2, x: 200, y: 420, color: "#d2a8ff", state: "available" },
  { id: 3, x: 600, y: 420, color: "#e3b341", state: "available" },
  { id: 4, x: 400, y: 480, color: "#f78166", state: "available" },
  { id: 5, x: 150, y: 310, color: "#79c0ff", state: "available" },
];

let deliveredCount = 0;

// Melting ice tiles (48x48 grid-aligned)
// States: "solid" -> "cracking" -> "melted" -> "refreezing" -> "solid"
const meltingTiles = [
  { x: 316, y: 180, size: 48, state: "solid", timer: 0, phase: 0 },
  { x: 436, y: 180, size: 48, state: "cracking", timer: 2.0, phase: 1.1 },
  { x: 220, y: 316, size: 48, state: "solid", timer: 0, phase: 2.2 },
  { x: 532, y: 316, size: 48, state: "solid", timer: 0, phase: 0.7 },
  { x: 376, y: 420, size: 48, state: "solid", timer: 0, phase: 1.8 },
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
const MAX_SIGNS = 5;

let currentLevel = 1;
let timeRemaining = 90; // seconds countdown timer

// Moving library agents patrolling predefined paths
const libraryAgents = [
  {
    name: "Archivist",
    color: "#56d4dd",
    x: 215,
    y: 95,
    radius: 13,
    speed: 95,
    turnSpeed: 6,
    angle: 0,
    animTime: 0,
    waypointIndex: 1,
    path: [
      { x: 215, y: 95 },
      { x: 585, y: 95 },
      { x: 585, y: 295 },
      { x: 215, y: 295 },
    ],
  },
  {
    name: "Scribe",
    color: "#d2a8ff",
    x: 115,
    y: 310,
    radius: 13,
    speed: 85,
    turnSpeed: 5.5,
    angle: 0,
    animTime: 1.2,
    waypointIndex: 1,
    path: [
      { x: 115, y: 310 },
      { x: 115, y: 500 },
      { x: 310, y: 500 },
      { x: 310, y: 310 },
    ],
  },
  {
    name: "Keeper",
    color: "#e3b341",
    x: 685,
    y: 310,
    radius: 13,
    speed: 90,
    turnSpeed: 6,
    angle: Math.PI,
    animTime: 2.4,
    waypointIndex: 1,
    path: [
      { x: 685, y: 310 },
      { x: 490, y: 310 },
      { x: 490, y: 500 },
      { x: 685, y: 500 },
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
  if (e.code === "Space") {
    player.pulse = 1;
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
});

canvas.addEventListener("mousemove", (e) => {
  updateMousePosition(e.clientX, e.clientY);
});

canvas.addEventListener("mousedown", (e) => {
  updateMousePosition(e.clientX, e.clientY);
  if (e.button === 0) {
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

  if (signs.length >= MAX_SIGNS) {
    return;
  }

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
    // Check if agent is over a temporary directional sign (supports chaining)
    for (const sign of signs) {
      if (Math.hypot(agent.x - sign.x, agent.y - sign.y) <= SIGN_RADIUS + agent.radius * 0.5) {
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

    // Avoid blocked paths (walls & bookshelves)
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

    agent.animTime += dt * 8;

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

/**
 * Update game state.
 * @param {number} dt - Delta time in seconds.
 */
function update(dt) {
  elapsedTime += dt;
  if (timeRemaining > 0 && deliveredCount < records.length) {
    timeRemaining = Math.max(0, timeRemaining - dt);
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

  // Prevent player from entering melted tiles
  for (const tile of meltingTiles) {
    if (tile.state === "melted") {
      resolveCircleRect(player, { x: tile.x, y: tile.y, w: tile.size, h: tile.size });
    }
  }

  // Update melting tile state machine
  for (const tile of meltingTiles) {
    const playerOnTile =
      player.x > tile.x &&
      player.x < tile.x + tile.size &&
      player.y > tile.y &&
      player.y < tile.y + tile.size;

    if (tile.state === "solid") {
      if (playerOnTile) {
        tile.state = "cracking";
        tile.timer = 0;
      }
    } else if (tile.state === "cracking") {
      tile.timer += dt;
      if (tile.timer >= 3.0) {
        tile.state = "melted";
        tile.timer = 0;
      }
    } else if (tile.state === "melted") {
      tile.timer += dt;
      if (tile.timer >= 5.0) {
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
  const remainingSigns = Math.max(0, MAX_SIGNS - signs.length);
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
  ctx.fillText(`Level ${currentLevel}`, 48, 53);

  ctx.fillStyle = timeRemaining <= 15 ? "#f85149" : "#79c0ff";
  ctx.fillText(`Time: ${mins}:${secs}`, 128, 53);

  ctx.fillStyle = "#56d4dd";
  ctx.fillText(`Records: ${deliveredCount}/${records.length}`, 235, 53);

  ctx.fillStyle = "#d2a8ff";
  ctx.fillText(`Signs Left: ${remainingSigns}/${MAX_SIGNS}`, 365, 53);

  ctx.fillStyle = floor.color;
  ctx.fillText(`Floor: ${floor.label}`, 505, 53);

  // Row 2: Objective
  ctx.fillStyle = deliveredCount >= records.length ? "#56d4dd" : "#a5d6ff";
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillText(objectiveText, 48, 72);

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
  drawCrystals();
  drawFrozenWalls();
  drawSigns();
  drawLibraryAgents();
  drawRecords();
  drawPlayerAndReticle();
  drawSnow();
  drawHUD();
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
