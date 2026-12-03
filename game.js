/* Asteroids — vanilla JS + Canvas. Zero dependencies, zero build. */
(() => {
  'use strict';

  // --------------------------------------------------------------- constants
  const W = 800;
  const H = 600;
  const TAU = Math.PI * 2;

  const SHIP = {
    turn: 3.9,
    thrust: 340,
    drag: 0.35,
    maxSpeed: 430,
    radius: 10,
    fireDelay: 0.15,
    bulletSpeed: 560,
    bulletLife: 1,
    maxBullets: 5,
    invuln: 2.2,
  };

  const POWERUP = {
    shield: { color: '#6fd3ff', label: 'SHIELD', weight: 30 },
    triple: { color: '#c08cff', label: 'TRIPLE SHOT', weight: 30 },
    rapid: { color: '#ffc45c', label: 'RAPID FIRE', weight: 30 },
    life: { color: '#7dffa8', label: 'EXTRA LIFE', weight: 10 },
  };

  const POWERUP_RADIUS = 12;
  const POWERUP_LIFE = 12;
  const BUFF_TIME = 10;
  const DROP_CHANCE = 0.1;
  const DROP_PITY = 18;
  const DROP_GAP = 4;

  const COMBO_WINDOW = 3;
  const COMBO_STEP = 4;
  const COMBO_MAX = 5;

  const ASTEROID = {
    3: {
      radius: 38,
      score: 20,
      speed: [28, 62],
      verts: [9, 12],
      stroke: '#8fb0dd',
      fill: 'rgba(24, 38, 64, 0.7)',
    },
    2: {
      radius: 22,
      score: 50,
      speed: [45, 90],
      verts: [8, 11],
      stroke: '#b48cff',
      fill: 'rgba(48, 32, 78, 0.65)',
    },
    1: {
      radius: 12,
      score: 100,
      speed: [65, 125],
      verts: [7, 10],
      stroke: '#ffb35c',
      fill: 'rgba(76, 48, 20, 0.6)',
    },
  };

  // ------------------------------------------------------------------- utils
  const rand = (min, max) => min + Math.random() * (max - min);
  const randInt = (min, max) => Math.floor(rand(min, max + 1));
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function wrap(o, margin) {
    if (o.x < -margin) o.x += W + 2 * margin;
    else if (o.x > W + margin) o.x -= W + 2 * margin;
    if (o.y < -margin) o.y += H + 2 * margin;
    else if (o.y > H + margin) o.y -= H + 2 * margin;
  }

  // Draw an entity at the edges of the world too, so wrapping looks seamless.
  function around(x, y, r, draw) {
    const xs = [x];
    const ys = [y];
    if (x < r) xs.push(x + W);
    else if (x > W - r) xs.push(x - W);
    if (y < r) ys.push(y + H);
    else if (y > H - r) ys.push(y - H);
    for (const px of xs) {
      for (const py of ys) draw(px, py);
    }
  }

  // Shortest distance on a wrapping (toroidal) plane, so collisions also work
  // when the two objects are on opposite sides of the screen edge.
  const wrapDelta = (d, size) => (d > size / 2 ? d - size : d < -size / 2 ? d + size : d);

  const hit = (ax, ay, ar, bx, by, br) => {
    const dx = wrapDelta(ax - bx, W);
    const dy = wrapDelta(ay - by, H);
    const r = ar + br;
    return dx * dx + dy * dy <= r * r;
  };

  // ------------------------------------------------------------------ canvas
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const BG = ctx.createRadialGradient(W / 2, H * 0.45, 40, W / 2, H * 0.5, 640);
  BG.addColorStop(0, '#0a1226');
  BG.addColorStop(0.65, '#05080f');
  BG.addColorStop(1, '#020308');

  // ------------------------------------------------------------------- audio
  // Tiny synthesizer: no audio files, no dependencies.
  const Sound = (() => {
    let ac = null;
    let noiseBuffer = null;
    let thrust = null;
    let muted = false;

    function context() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ac = new AC();
        } catch (e) {
          return null;
        }
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      return ac;
    }

    function noise(c) {
      if (!noiseBuffer) {
        noiseBuffer = c.createBuffer(1, Math.floor(c.sampleRate * 0.7), c.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      return noiseBuffer;
    }

    function blip(freq, freq2, dur, type, vol, delay) {
      const c = context();
      if (!c || muted) return;
      const t = c.currentTime + (delay || 0);
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(Math.max(1, freq), t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freq2), t + dur);
      gain.gain.setValueAtTime(Math.max(0.0001, vol), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(c.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }

    function burst(dur, vol, from, to) {
      const c = context();
      if (!c || muted) return;
      const t = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = noise(c);
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(20, from), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
      const gain = c.createGain();
      gain.gain.setValueAtTime(Math.max(0.0001, vol), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter).connect(gain).connect(c.destination);
      src.start(t);
      src.stop(t + dur + 0.02);
    }

    function setThrust(on) {
      const c = context();
      if (!c) return;
      if (on && !muted) {
        if (!thrust) {
          const src = c.createBufferSource();
          src.buffer = noise(c);
          src.loop = true;
          const filter = c.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 320;
          const gain = c.createGain();
          gain.gain.value = 0.045;
          src.connect(filter).connect(gain).connect(c.destination);
          src.start();
          thrust = { src, gain };
        }
      } else if (thrust) {
        const dying = thrust;
        thrust = null;
        try {
          dying.gain.setTargetAtTime(0.0001, c.currentTime, 0.03);
          dying.src.stop(c.currentTime + 0.12);
        } catch (e) {
          /* already stopped */
        }
      }
    }

    return {
      unlock() {
        context();
      },
      shoot() {
        blip(780, 180, 0.08, 'square', 0.055);
      },
      explosion(size) {
        burst(0.16 + size * 0.13, 0.14 + size * 0.04, 900 + size * 350, 70);
      },
      wave() {
        blip(620, 620, 0.08, 'square', 0.05, 0);
        blip(880, 880, 0.1, 'square', 0.05, 0.1);
      },
      gameOver() {
        blip(392, 392, 0.2, 'triangle', 0.08, 0);
        blip(311, 311, 0.2, 'triangle', 0.08, 0.2);
        blip(196, 98, 0.7, 'triangle', 0.08, 0.4);
      },
      pickup(type) {
        if (type === 'life') {
          blip(523, 523, 0.1, 'triangle', 0.07, 0);
          blip(659, 659, 0.1, 'triangle', 0.07, 0.1);
          blip(784, 784, 0.18, 'triangle', 0.07, 0.2);
        } else {
          blip(660, 990, 0.12, 'triangle', 0.06);
        }
      },
      shieldBreak() {
        blip(300, 90, 0.25, 'sawtooth', 0.08);
        burst(0.25, 0.12, 900, 90);
      },
      comboUp(level) {
        const base = 500 + level * 60;
        blip(base, base * 1.5, 0.09, 'square', 0.045);
      },
      setThrust,
      toggleMute() {
        muted = !muted;
        if (muted) setThrust(false);
        return muted;
      },
      isMuted: () => muted,
    };
  })();

  // -------------------------------------------------------------------- state
  let state = 'menu'; // menu | playing | paused | gameover
  let ship = null;
  let bullets = [];
  let asteroids = [];
  let particles = [];
  let powerups = [];
  let killsSinceDrop = 0;
  let dropCooldown = 0;
  let score = 0;
  let lives = 3;
  let wave = 0;
  let highScore = loadHighScore();
  let fireCooldown = 0;
  let respawnTimer = 0;
  let waveDelay = 0;
  let waveBanner = 0;
  let shake = 0;
  let enterLock = 0;
  let time = 0;
  let newBest = false;

  const combo = { streak: 0, timer: 0 };
  const toast = { text: '', color: '#fff', life: 0, maxLife: 1.2 };

  const stars = [];
  for (let i = 0; i < 140; i++) {
    stars.push({
      x: rand(0, W),
      y: rand(0, H),
      r: rand(0.6, 1.8),
      a: rand(0.12, 0.75),
      tw: rand(0, TAU),
      sp: rand(0.5, 2.2),
    });
  }

  // ------------------------------------------------------------ persistence
  function loadHighScore() {
    try {
      return Number(localStorage.getItem('asteroids.high')) || 0;
    } catch (e) {
      return 0;
    }
  }

  function saveHighScore() {
    try {
      localStorage.setItem('asteroids.high', String(highScore));
    } catch (e) {
      /* storage blocked: ignore */
    }
  }

  // ---------------------------------------------------------------- entities
  function makeAsteroid(x, y, size) {
    const def = ASTEROID[size];
    const angle = rand(0, TAU);
    const speed = rand(def.speed[0], def.speed[1]);
    const verts = randInt(def.verts[0], def.verts[1]);
    const shape = [];
    for (let i = 0; i < verts; i++) shape.push(rand(0.74, 1.14));
    return {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle: rand(0, TAU),
      spin: rand(-1.4, 1.4),
      size,
      r: def.radius,
      verts,
      shape,
    };
  }

  function spawnShip() {
    ship = {
      x: W / 2,
      y: H / 2,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      alive: true,
      invuln: SHIP.invuln,
      thrusting: false,
      shield: false,
      buffs: { triple: 0, rapid: 0 },
    };
  }

  function emitThrust() {
    const back = ship.angle + Math.PI;
    for (let i = 0; i < 2; i++) {
      const a = back + rand(-0.5, 0.5);
      const speed = rand(60, 160);
      particles.push({
        x: ship.x - Math.cos(ship.angle) * 12,
        y: ship.y - Math.sin(ship.angle) * 12,
        vx: ship.vx * 0.4 + Math.cos(a) * speed,
        vy: ship.vy * 0.4 + Math.sin(a) * speed,
        life: rand(0.18, 0.4),
        maxLife: 0.4,
        size: rand(1, 2.5),
        color: Math.random() < 0.5 ? '#ffb347' : '#ff6b3d',
      });
    }
  }

  function explode(x, y, radius, big, tint) {
    const count = Math.floor(radius * (big ? 2.2 : 1.6));
    const spark = tint || '#9fc4ff';
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const speed = rand(30, 40 + radius * 7);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: rand(0.3, 0.9),
        maxLife: 0.9,
        size: rand(1, 2.6),
        color: Math.random() < 0.6 ? spark : '#ffffff',
      });
    }
  }

  // --------------------------------------------------------------- power-ups
  function comboMultiplier() {
    return Math.min(COMBO_MAX, 1 + Math.floor(combo.streak / COMBO_STEP));
  }

  function addCombo() {
    const before = comboMultiplier();
    combo.streak++;
    combo.timer = COMBO_WINDOW;
    const after = comboMultiplier();
    if (after > before) {
      Sound.comboUp(after);
      showToast('COMBO x' + after, '#ffd479');
    }
  }

  function breakCombo() {
    combo.streak = 0;
    combo.timer = 0;
  }

  function showToast(text, color) {
    toast.text = text;
    toast.color = color;
    toast.life = toast.maxLife;
  }

  function pickPowerupType() {
    const entries = [];
    let total = 0;
    for (const type of Object.keys(POWERUP)) {
      if (type === 'life' && lives >= 5) continue;
      const weight = POWERUP[type].weight;
      entries.push([type, weight]);
      total += weight;
    }
    let roll = Math.random() * total;
    for (const [type, weight] of entries) {
      roll -= weight;
      if (roll <= 0) return type;
    }
    return entries[0][0];
  }

  function spawnPowerup(x, y) {
    const angle = rand(0, TAU);
    const speed = rand(18, 34);
    powerups.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle: rand(0, TAU),
      spin: rand(-1.2, 1.2),
      type: pickPowerupType(),
      life: POWERUP_LIFE,
      r: POWERUP_RADIUS,
    });
  }

  function maybeDropPowerup(x, y) {
    if (killsSinceDrop < DROP_PITY) killsSinceDrop++;
    if (dropCooldown > 0 || powerups.length > 0) return;
    const forced = killsSinceDrop >= DROP_PITY;
    if (!forced && Math.random() >= DROP_CHANCE) return;
    killsSinceDrop = 0;
    dropCooldown = DROP_GAP;
    spawnPowerup(x, y);
  }

  function collectPowerup(p) {
    const def = POWERUP[p.type];
    let message = def.label;

    if (p.type === 'shield') {
      if (ship.shield) {
        score += 100;
        message = 'SHIELD +100';
      } else {
        ship.shield = true;
      }
    } else if (p.type === 'triple') {
      ship.buffs.triple = BUFF_TIME;
    } else if (p.type === 'rapid') {
      ship.buffs.rapid = BUFF_TIME;
    } else if (p.type === 'life') {
      lives = Math.min(5, lives + 1);
    }

    addCombo();

    for (let i = 0; i < 16; i++) {
      const angle = rand(0, TAU);
      const speed = rand(40, 170);
      particles.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: rand(0.25, 0.6),
        maxLife: 0.6,
        size: rand(1, 2.4),
        color: def.color,
      });
    }

    Sound.pickup(p.type);
    showToast(message, def.color);
    shake = Math.min(6, shake + 1.5);
  }

  function updatePowerups(dt) {
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      p.life -= dt;
      wrap(p, p.r + 2);
      if (p.life <= 0) powerups.splice(i, 1);
    }
  }

  // --------------------------------------------------------------- game flow
  function initMenu() {
    state = 'menu';
    bullets = [];
    particles = [];
    asteroids = [];
    powerups = [];
    killsSinceDrop = 0;
    dropCooldown = 0;
    breakCombo();
    toast.life = 0;
    spawnShip();
    ship.alive = false;
    for (let i = 0; i < 7; i++) {
      asteroids.push(makeAsteroid(rand(0, W), rand(0, H), randInt(2, 3)));
    }
  }

  function startGame() {
    score = 0;
    lives = 3;
    wave = 0;
    bullets = [];
    particles = [];
    asteroids = [];
    powerups = [];
    killsSinceDrop = 0;
    dropCooldown = 0;
    breakCombo();
    toast.life = 0;
    newBest = false;
    enterLock = 0;
    fireCooldown = 0;
    spawnShip();
    state = 'playing';
    nextWave();
  }

  function nextWave() {
    wave++;
    waveBanner = 2;
    waveDelay = 1.6;
    const count = Math.min(3 + wave, 11);
    for (let i = 0; i < count; i++) {
      let x;
      let y;
      let guard = 0;
      do {
        x = rand(0, W);
        y = rand(0, H);
      } while (Math.hypot(x - W / 2, y - H / 2) < 180 && ++guard < 40);
      asteroids.push(makeAsteroid(x, y, 3));
    }
    Sound.wave();
  }

  function currentFireDelay() {
    const triple = ship.buffs.triple > 0;
    const rapid = ship.buffs.rapid > 0;
    if (triple && rapid) return 0.12;
    if (triple) return 0.18;
    if (rapid) return 0.07;
    return SHIP.fireDelay;
  }

  function currentMaxBullets() {
    if (ship.buffs.triple > 0) return 9;
    if (ship.buffs.rapid > 0) return 7;
    return SHIP.maxBullets;
  }

  function shoot() {
    const maxBullets = currentMaxBullets();
    if (bullets.length >= maxBullets) return;
    fireCooldown = currentFireDelay();

    const noseX = ship.x + Math.cos(ship.angle) * 16;
    const noseY = ship.y + Math.sin(ship.angle) * 16;
    const spread = ship.buffs.triple > 0 ? [-0.21, 0, 0.21] : [0];

    for (const offset of spread) {
      if (bullets.length >= maxBullets) break;
      const angle = ship.angle + offset;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      bullets.push({
        x: noseX,
        y: noseY,
        vx: cos * SHIP.bulletSpeed + ship.vx * 0.25,
        vy: sin * SHIP.bulletSpeed + ship.vy * 0.25,
        life: SHIP.bulletLife,
      });
    }

    for (let i = 0; i < (ship.buffs.triple > 0 ? 3 : 4); i++) {
      const a = ship.angle + rand(-0.25, 0.25);
      particles.push({
        x: noseX,
        y: noseY,
        vx: Math.cos(a) * rand(40, 140),
        vy: Math.sin(a) * rand(40, 140),
        life: rand(0.1, 0.25),
        maxLife: 0.25,
        size: rand(1, 2),
        color: '#bcd8ff',
      });
    }
    Sound.shoot();
  }

  function destroyAsteroid(index) {
    const asteroid = asteroids[index];
    const def = ASTEROID[asteroid.size];
    asteroids.splice(index, 1);
    score += def.score * comboMultiplier();
    addCombo();
    explode(asteroid.x, asteroid.y, asteroid.r, false, def.stroke);
    shake = Math.min(8, shake + asteroid.size * 1.6);
    Sound.explosion(asteroid.size);
    maybeDropPowerup(asteroid.x, asteroid.y);
    if (asteroid.size > 1) {
      for (let i = 0; i < 2; i++) {
        const child = makeAsteroid(asteroid.x, asteroid.y, asteroid.size - 1);
        child.vx += asteroid.vx * 0.45;
        child.vy += asteroid.vy * 0.45;
        asteroids.push(child);
      }
    }
  }

  function killShip() {
    ship.alive = false;
    ship.thrusting = false;
    lives--;
    ship.shield = false;
    ship.buffs.triple = 0;
    ship.buffs.rapid = 0;
    breakCombo();
    explode(ship.x, ship.y, 16, true);
    shake = 9;
    Sound.explosion(2);
    Sound.setThrust(false);
    respawnTimer = 1.5;
  }

  function respawnShip() {
    spawnShip();
    fireCooldown = 0;
  }

  function gameOver() {
    newBest = score > highScore;
    if (newBest) {
      highScore = score;
      saveHighScore();
    }
    state = 'gameover';
    enterLock = 0.9;
    Sound.gameOver();
  }

  // ------------------------------------------------------------------ update
  function updateShip(dt) {
    if (!ship.alive) {
      Sound.setThrust(false);
      return;
    }

    const turn =
      (keys.has('ArrowLeft') || keys.has('KeyA') ? -1 : 0) +
      (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0);
    ship.angle += turn * SHIP.turn * dt;

    const thrusting = keys.has('ArrowUp') || keys.has('KeyW');
    ship.thrusting = thrusting;
    if (thrusting) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
      emitThrust();
    }

    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;

    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    wrap(ship, SHIP.radius + 4);

    if (ship.invuln > 0) ship.invuln -= dt;

    if (keys.has('Space') && fireCooldown <= 0) shoot();

    Sound.setThrust(thrusting);
  }

  function updateBullets(dt) {
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      wrap(b, 2);
      if (b.life <= 0) bullets.splice(i, 1);
    }
  }

  function updateAsteroids(dt) {
    for (const a of asteroids) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.angle += a.spin * dt;
      wrap(a, a.r);
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const drag = Math.exp(-1.6 * dt);
      p.vx *= drag;
      p.vy *= drag;
    }
  }

  function collide() {
    for (let i = asteroids.length - 1; i >= 0; i--) {
      const a = asteroids[i];

      if (ship.alive && ship.invuln <= 0 && hit(ship.x, ship.y, SHIP.radius, a.x, a.y, a.r)) {
        if (ship.shield) {
          ship.shield = false;
          ship.invuln = 1.2;
          explode(ship.x, ship.y, 12, false, POWERUP.shield.color);
          Sound.shieldBreak();
          shake = 6;
        } else {
          killShip();
        }
      }

      for (let j = bullets.length - 1; j >= 0; j--) {
        const b = bullets[j];
        if (hit(b.x, b.y, 2, a.x, a.y, a.r)) {
          bullets.splice(j, 1);
          destroyAsteroid(i);
          break;
        }
      }
    }

    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      if (ship.alive && hit(ship.x, ship.y, SHIP.radius + 2, p.x, p.y, p.r)) {
        powerups.splice(i, 1);
        collectPowerup(p);
      }
    }
  }

  function update(dt) {
    time += dt;
    shake = Math.max(0, shake - dt * 40);

    if (state === 'paused') return;

    updateParticles(dt);

    if (state === 'menu') {
      updateAsteroids(dt);
      return;
    }

    if (state === 'gameover') {
      updateAsteroids(dt);
      enterLock = Math.max(0, enterLock - dt);
      return;
    }

    // playing
    updateShip(dt);
    updateBullets(dt);
    updateAsteroids(dt);
    updatePowerups(dt);
    collide();

    if (fireCooldown > 0) fireCooldown -= dt;
    if (waveBanner > 0) waveBanner -= dt;
    if (dropCooldown > 0) dropCooldown -= dt;

    if (ship.buffs.triple > 0) ship.buffs.triple = Math.max(0, ship.buffs.triple - dt);
    if (ship.buffs.rapid > 0) ship.buffs.rapid = Math.max(0, ship.buffs.rapid - dt);

    if (combo.timer > 0) {
      combo.timer -= dt;
      if (combo.timer <= 0) {
        combo.timer = 0;
        combo.streak = 0;
      }
    }

    if (toast.life > 0) toast.life -= dt;

    if (asteroids.length === 0 && ship.alive) {
      waveDelay -= dt;
      if (waveDelay <= 0) nextWave();
    }

    if (!ship.alive) {
      respawnTimer -= dt;
      if (respawnTimer <= 0) {
        if (lives > 0) respawnShip();
        else gameOver();
      }
    }
  }

  // ------------------------------------------------------------------ render
  function drawBackground() {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    for (const s of stars) {
      const alpha = s.a * (0.65 + 0.35 * Math.sin(time * s.sp + s.tw));
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.fillStyle = '#cfe3ff';
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles() {
    ctx.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      const t = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawAsteroids() {
    const menu = state === 'menu';
    for (const a of asteroids) {
      const def = ASTEROID[a.size];
      around(a.x, a.y, a.r + 4, (x, y) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a.angle);
        ctx.globalAlpha = menu ? 0.5 : 1;
        ctx.beginPath();
        for (let i = 0; i < a.verts; i++) {
          const angle = (i / a.verts) * TAU;
          const radius = a.r * a.shape[i];
          const px = Math.cos(angle) * radius;
          const py = Math.sin(angle) * radius;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = def.fill;
        ctx.fill();
        ctx.lineWidth = menu ? 1.2 : 1.6;
        ctx.strokeStyle = def.stroke;
        ctx.stroke();
        ctx.restore();
      });
    }
  }

  function strokePowerupGlyph(type) {
    ctx.beginPath();
    if (type === 'shield') {
      ctx.arc(0, 0, 4.5, 0, TAU);
    } else if (type === 'triple') {
      for (let i = -1; i <= 1; i++) {
        ctx.moveTo(i * 3.5, -4.5);
        ctx.lineTo(i * 3.5, 4.5);
      }
    } else if (type === 'rapid') {
      ctx.moveTo(-4.5, -4.5);
      ctx.lineTo(0, 0);
      ctx.lineTo(-4.5, 4.5);
      ctx.moveTo(0.5, -4.5);
      ctx.lineTo(5, 0);
      ctx.lineTo(0.5, 4.5);
    } else {
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.moveTo(0, -4);
      ctx.lineTo(0, 4);
    }
    ctx.stroke();
  }

  function drawPowerups() {
    for (const p of powerups) {
      const def = POWERUP[p.type];
      if (p.life < 3 && Math.floor(time * 10) % 2 === 0) continue;

      around(p.x, p.y, p.r + 6, (x, y) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.angle);

        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = def.color;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';

        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (i / 6) * TAU;
          const px = Math.cos(angle) * 11;
          const py = Math.sin(angle) * 11;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(6, 12, 22, 0.88)';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = def.color;
        ctx.stroke();

        ctx.rotate(-p.angle);
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        strokePowerupGlyph(p.type);

        ctx.restore();
      });
    }
  }

  function drawBullets() {
    if (!bullets.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const b of bullets) {
      around(b.x, b.y, 3, (x, y) => {
        ctx.fillStyle = 'rgba(160, 215, 255, 0.3)';
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, TAU);
        ctx.fill();
      });
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawShip() {
    const blink = ship.invuln > 0 && Math.floor(time * 14) % 2 === 0;
    around(ship.x, ship.y, 20, (x, y) => {
      ctx.save();
      ctx.translate(x, y);

      if (ship.shield) {
        const pulse = 21 + Math.sin(time * 5) * 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, pulse, 0, TAU);
        ctx.strokeStyle = 'rgba(111, 211, 255, 0.7)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, pulse + 3, 0, TAU);
        ctx.strokeStyle = 'rgba(111, 211, 255, 0.18)';
        ctx.lineWidth = 4;
        ctx.stroke();
      } else if (ship.invuln > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, 21, 0, TAU);
        ctx.strokeStyle = 'rgba(110, 190, 255, 0.3)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      if (!blink) {
        ctx.rotate(ship.angle);

        if (ship.thrusting) {
          const flame = rand(10, 20);
          ctx.beginPath();
          ctx.moveTo(-8, 5.5);
          ctx.lineTo(-9 - flame, 0);
          ctx.lineTo(-8, -5.5);
          ctx.closePath();
          ctx.fillStyle = '#ff9a3c';
          ctx.fill();
        }

        ctx.beginPath();
        ctx.moveTo(17, 0);
        ctx.lineTo(-11, 10);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-11, -10);
        ctx.closePath();
        ctx.fillStyle = 'rgba(90, 150, 230, 0.12)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#e8f4ff';
        ctx.stroke();
      }

      ctx.restore();
    });
  }

  function drawShipIcon(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 2);
    ctx.scale(0.55, 0.55);
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-11, 10);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-11, -10);
    ctx.closePath();
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#cfe2ff';
    ctx.stroke();
    ctx.restore();
  }

  function drawHud() {
    if (state === 'menu') return;

    ctx.save();
    ctx.textBaseline = 'top';

    ctx.textAlign = 'left';
    ctx.font = '700 18px "Courier New", monospace';
    ctx.fillStyle = 'rgba(215, 232, 255, 0.92)';
    ctx.fillText('SCORE ' + String(score).padStart(6, '0'), 24, 22);

    ctx.font = '400 12px "Courier New", monospace';
    ctx.fillStyle = 'rgba(140, 165, 200, 0.8)';
    ctx.fillText('BEST ' + String(highScore).padStart(6, '0'), 24, 46);

    const multiplier = comboMultiplier();
    if (multiplier > 1) {
      ctx.font = '700 16px "Courier New", monospace';
      ctx.fillStyle = '#ffd479';
      ctx.fillText('COMBO x' + multiplier, 24, 68);
      const frac = clamp(combo.timer / COMBO_WINDOW, 0, 1);
      ctx.fillStyle = 'rgba(255, 212, 121, 0.2)';
      ctx.fillRect(24, 90, 96, 3);
      ctx.fillStyle = 'rgba(255, 212, 121, 0.9)';
      ctx.fillRect(24, 90, 96 * frac, 3);
    }

    ctx.textAlign = 'center';
    ctx.font = '700 14px "Courier New", monospace';
    ctx.fillStyle = 'rgba(160, 190, 230, 0.85)';
    ctx.fillText('WAVE ' + wave, W / 2, 24);

    ctx.textAlign = 'right';
    ctx.font = '400 12px "Courier New", monospace';
    ctx.fillStyle = 'rgba(140, 165, 200, 0.8)';
    ctx.fillText('LIVES', W - 24, 22);
    for (let i = 0; i < Math.max(0, lives); i++) {
      drawShipIcon(W - 30 - i * 20, 50);
    }

    let buffX = 24;
    for (const type of ['triple', 'rapid']) {
      const remaining = ship.buffs[type];
      if (remaining <= 0) continue;
      const def = POWERUP[type];

      ctx.save();
      ctx.translate(buffX, H - 40);
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-1, -1, 26, 22);
      ctx.translate(12, 10);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      strokePowerupGlyph(type);
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '400 11px "Courier New", monospace';
      ctx.fillStyle = def.color;
      ctx.fillText(Math.ceil(remaining) + 's', buffX + 32, H - 29);
      buffX += 70;
    }

    if (Sound.isMuted()) {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.font = '400 11px "Courier New", monospace';
      ctx.fillStyle = 'rgba(140, 165, 200, 0.7)';
      ctx.fillText('MUTED', W - 24, H - 18);
    }

    ctx.restore();
  }

  function spacedText(text, cx, y, size, spacing, color, weight) {
    ctx.save();
    ctx.font = `${weight || '700'} ${size}px "Courier New", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    const chars = [...text];
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((sum, w) => sum + w, 0) + spacing * (chars.length - 1);
    let x = cx - total / 2;
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], x, y);
      x += widths[i] + spacing;
    }
    ctx.restore();
  }

  const blinkAlpha = (now, speed) => 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(now * (speed || 2.5)));

  function drawMenu(now) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.58)';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.shadowColor = 'rgba(90, 160, 255, 0.6)';
    ctx.shadowBlur = 22;
    spacedText('ASTEROIDS', W / 2, 178, 64, 14, '#eaf4ff');
    ctx.restore();

    ctx.strokeStyle = 'rgba(90, 140, 220, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 190, 222);
    ctx.lineTo(W / 2 + 190, 222);
    ctx.stroke();

    spacedText('VANILLA CANVAS · ZERO DEPENDENCIES', W / 2, 250, 12, 3, '#6f88ad', '400');

    ctx.globalAlpha = blinkAlpha(now, 2.6);
    spacedText('PRESS ENTER TO START', W / 2, 340, 18, 5, '#dbe9ff');
    ctx.globalAlpha = 1;

    const lines = [
      '\u2190 \u2192  /  A D      ROTATE',
      '\u2191  /  W            THRUST',
      'SPACE                FIRE',
      'P  PAUSE        M  MUTE',
    ];
    lines.forEach((line, i) => {
      spacedText(line, W / 2, 412 + i * 28, 13, 2, '#8fa8c8', '400');
    });

    spacedText('COLLECT CAPSULES · CHAIN KILLS FOR COMBO', W / 2, 532, 11, 2, '#6f88ad', '400');
    spacedText('BEST ' + String(highScore).padStart(6, '0'), W / 2, 560, 13, 3, '#5f7695', '400');
  }

  function drawPause() {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.62)';
    ctx.fillRect(0, 0, W, H);
    spacedText('PAUSED', W / 2, 276, 46, 12, '#dbe9ff');
    spacedText('PRESS P TO RESUME', W / 2, 344, 14, 4, '#8fa8c8', '400');
  }

  function drawGameOver(now) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.72)';
    ctx.fillRect(0, 0, W, H);

    spacedText('GAME OVER', W / 2, 214, 54, 10, '#ff8f7a');
    spacedText('SCORE ' + String(score).padStart(6, '0'), W / 2, 308, 20, 4, '#dbe9ff');
    spacedText('BEST ' + String(highScore).padStart(6, '0'), W / 2, 344, 14, 3, '#8fa8c8', '400');

    if (newBest) {
      ctx.globalAlpha = blinkAlpha(now, 5);
      spacedText('NEW RECORD', W / 2, 380, 13, 4, '#ffd479');
      ctx.globalAlpha = 1;
    }

    if (enterLock <= 0) {
      ctx.globalAlpha = blinkAlpha(now, 2.4);
      spacedText('PRESS ENTER TO PLAY AGAIN', W / 2, 476, 16, 4, '#dbe9ff');
      ctx.globalAlpha = 1;
    }
  }

  function drawWaveBanner() {
    let alpha = 1;
    const elapsed = 2 - waveBanner;
    if (elapsed < 0.35) alpha = elapsed / 0.35;
    else if (waveBanner < 0.55) alpha = waveBanner / 0.55;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    spacedText('WAVE ' + wave, W / 2, 150, 30, 8, '#cfe2ff');
    ctx.restore();
  }

  function drawToast() {
    if (toast.life <= 0) return;
    const alpha = clamp(toast.life / 0.35, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    spacedText(toast.text, W / 2, 196, 16, 4, toast.color);
    ctx.restore();
  }

  function drawOverlays(now) {
    if (state === 'menu') {
      drawMenu(now);
      return;
    }
    if (state === 'paused') {
      drawPause();
      return;
    }
    if (state === 'gameover') {
      drawGameOver(now);
      return;
    }
    if (waveBanner > 0) drawWaveBanner();
    drawToast();
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#03050b';
    ctx.fillRect(0, 0, W, H);
    drawBackground();

    ctx.save();
    if (shake > 0.2) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    drawParticles();
    drawAsteroids();
    drawPowerups();
    drawBullets();
    if (ship && ship.alive) drawShip();
    ctx.restore();

    drawHud();
    drawOverlays(time);
  }

  // ------------------------------------------------------------------- input
  const keys = new Set();
  const BLOCKED = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

  function handleEnter() {
    Sound.unlock();
    if (state === 'menu') startGame();
    else if (state === 'gameover' && enterLock <= 0) startGame();
  }

  function togglePause() {
    if (state === 'playing') {
      state = 'paused';
      Sound.setThrust(false);
    } else if (state === 'paused') {
      state = 'playing';
    }
  }

  window.addEventListener('keydown', (e) => {
    if (BLOCKED.has(e.code)) e.preventDefault();
    Sound.unlock();
    keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'Enter') handleEnter();
    else if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
    else if (e.code === 'KeyM') Sound.toggleMute();
  });

  window.addEventListener('keyup', (e) => {
    if (BLOCKED.has(e.code)) e.preventDefault();
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    Sound.setThrust(false);
    if (state === 'playing') state = 'paused';
  });

  // -------------------------------------------------------------------- loop
  let lastTime = 0;

  function frame(ts) {
    if (!lastTime) lastTime = ts;
    let dt = (ts - lastTime) / 1000;
    lastTime = ts;
    dt = Math.min(dt, 0.05);

    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  initMenu();
  requestAnimationFrame(frame);
})();
