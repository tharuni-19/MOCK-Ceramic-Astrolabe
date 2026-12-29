const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const LOGICAL_WIDTH = 800;
const LOGICAL_HEIGHT = 600;
const VIEWPORT_PADDING = 24;

let dpr = window.devicePixelRatio || 1;
let scale = 1;
let lastTime = 0;

const keys = new Set();
const mouse = {
  x: LOGICAL_WIDTH / 2,
  y: LOGICAL_HEIGHT / 2,
  isDown: false,
};

const player = {
  x: LOGICAL_WIDTH / 2,
  y: LOGICAL_HEIGHT / 2,
  radius: 22,
  speed: 260,
  angle: 0,
  pulse: 0,
};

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
  mouse.isDown = true;
  player.pulse = 1;
});

window.addEventListener("mouseup", () => {
  mouse.isDown = false;
});

/**
 * Update game state.
 * @param {number} dt - Delta time in seconds.
 */
function update(dt) {
  let dx = 0;
  let dy = 0;

  if (keys.has("ArrowLeft") || keys.has("KeyA")) dx -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) dx += 1;
  if (keys.has("ArrowUp") || keys.has("KeyW")) dy -= 1;
  if (keys.has("ArrowDown") || keys.has("KeyS")) dy += 1;

  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }

  player.x = Math.max(
    player.radius,
    Math.min(LOGICAL_WIDTH - player.radius, player.x + dx * player.speed * dt)
  );
  player.y = Math.max(
    player.radius,
    Math.min(LOGICAL_HEIGHT - player.radius, player.y + dy * player.speed * dt)
  );

  player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  player.pulse = Math.max(0, player.pulse - dt * 2.5);
}

/**
 * Render the current frame to the canvas.
 */
function render() {
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Background grid
  ctx.strokeStyle = "#21262d";
  ctx.lineWidth = 1;
  for (let x = 0; x <= LOGICAL_WIDTH; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, LOGICAL_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= LOGICAL_HEIGHT; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(LOGICAL_WIDTH, y);
    ctx.stroke();
  }

  // Aim line from player to mouse
  ctx.strokeStyle = "rgba(88, 166, 255, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  ctx.lineTo(mouse.x, mouse.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Mouse reticle
  ctx.strokeStyle = mouse.isDown ? "#f78166" : "#d2a8ff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mouse.x, mouse.y, 10, 0, Math.PI * 2);
  ctx.stroke();

  // Player astrolabe orb
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  if (player.pulse > 0) {
    ctx.strokeStyle = `rgba(247, 129, 102, ${player.pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, player.radius + (1 - player.pulse) * 24, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = "#1f6feb";
  ctx.strokeStyle = "#58a6ff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Direction indicator
  ctx.strokeStyle = "#e6edf3";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(player.radius + 8, 0);
  ctx.stroke();

  ctx.restore();

  // HUD
  ctx.fillStyle = "#e6edf3";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(
    `Resolution: ${LOGICAL_WIDTH}x${LOGICAL_HEIGHT} | Scale: ${scale.toFixed(2)} | DPR: ${dpr}`,
    16,
    28
  );
  ctx.fillStyle = "#8b949e";
  ctx.font = "13px system-ui, sans-serif";
  ctx.fillText("Move: WASD / Arrows | Aim: Mouse | Pulse: Click / Space", 16, 48);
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
