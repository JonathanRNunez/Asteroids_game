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
    shield: { color: '#6fd3ff', label: 'SHIELD', weight: 26 },
    triple: { color: '#c08cff', label: 'TRIPLE SHOT', weight: 24 },
    rapid: { color: '#ffc45c', label: 'RAPID FIRE', weight: 24 },
    laser: { color: '#8cf7ff', label: 'LASER', weight: 14 },
    slow: { color: '#7fa8ff', label: 'SLOW TIME', weight: 12 },
    magnet: { color: '#ff8fd4', label: 'MAGNET', weight: 12 },
    bomb: { color: '#ff9a5c', label: 'BOMB', weight: 6 },
    life: { color: '#7dffa8', label: 'EXTRA LIFE', weight: 8 },
  };

  const POWERUP_RADIUS = 12;
  const POWERUP_LIFE = 12;
  const BUFF_TIME = 10;
  const LASER_TIME = 8;
  const SLOW_TIME = 6;
  const MAGNET_TIME = 10;
  const DROP_CHANCE = 0.1;
  const DROP_PITY = 18;
  const DROP_GAP = 4;

  const SLOW_SCALE = 0.4;
  const MAGNET_RANGE = 170;
  const MAGNET_PULL = 260;
  const BOMB_RING_SPEED = 900;
  const LASER_PIERCE = 3;

  const COMBO_WINDOW = 3;
  const COMBO_STEP = 4;
  const COMBO_MAX = 5;

  const UFO = {
    radius: 15,
    hp: 2,
    speed: 95,
    score: 300,
    fireEvery: 1.8,
    bulletSpeed: 280,
    bulletLife: 2.2,
    spawnFromWave: 2,
    spawnFirst: 14,
    spawnStep: 0.8,
    spawnMin: 7,
  };

  const BOSS = {
    every: 5,
    radius: 46,
    coreR: 18,
    hpBase: 70,
    hpStep: 20,
    speed: 55,
    drift: 0.6,
    entryY: 130,
    minY: 112,
    score: 2000,
    burstEvery: 3.5,
    burstCount: 8,
    burstMax: 16,
    burstSpeed: [90, 150],
    bodyDamage: 1,
    coreDamage: 3,
    bombDamage: 15,
    deathBlasts: 3,
    coreOpenTime: 2.5,
    coreCycleTime: 7.0,
  };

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

  // Variants only appear from HAZARD.fromWave (phase C). Children always spawn normal.
  const ASTEROID_VARIANTS = {
    normal: { scoreScale: 1, splits: 0 },
    crystal: {
      scoreScale: 1.5,
      splits: 3,
      stroke: '#6ff2ff',
      fill: 'rgba(14, 58, 70, 0.62)',
      color: '#6ff2ff',
    },
    armored: {
      scoreScale: 2,
      hp: 2,
      splits: 0,
      stroke: '#c6d4e4',
      fill: 'rgba(34, 44, 60, 0.75)',
      color: '#c6d4e4',
    },
  };

  // Each variant starts near 10 % on wave 3 and grows slowly, capped at 22 %.
  const VARIANT_CHANCE = { base: 0.1, step: 0.01, max: 0.22 };

  const HAZARD = {
    fromWave: 3,
    chance: 0.35,
    radius: 240,
    horizon: 26,
    force: 300,
    curve: 1.6,
    duration: 18,
    ejectGap: 46,
    ejectSpeed: 240,
    minFromCenter: 270,
    minFromShip: 200,
    particleCount: 34,
  };

  const COMET = {
    radius: 12,
    score: 150,
    speed: [260, 340],
    perWave: [1, 2],
    firstDelay: [2, 5],
    delay: [2.5, 5.5],
    margin: 70,
    trailEvery: 0.025,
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
    let drone = null;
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

    // Low gravitational drone while the well is alive.
    function setHazard(on) {
      const c = context();
      if (!c) return;
      if (on && !muted) {
        if (!drone) {
          const osc = c.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = 46;
          const filter = c.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 160;
          const gain = c.createGain();
          gain.gain.value = 0.05;
          osc.connect(filter).connect(gain).connect(c.destination);
          osc.start();
          drone = { osc, gain };
        }
      } else if (drone) {
        const dying = drone;
        drone = null;
        try {
          dying.gain.setTargetAtTime(0.0001, c.currentTime, 0.12);
          dying.osc.stop(c.currentTime + 0.5);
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
      ufoWarning() {
        blip(320, 920, 0.35, 'sawtooth', 0.05);
      },
      ufoHit() {
        blip(720, 480, 0.06, 'square', 0.04);
      },
      ufoExplode() {
        burst(0.5, 0.16, 1500, 80);
        blip(240, 55, 0.35, 'sawtooth', 0.07);
      },
      enemyShot() {
        blip(420, 140, 0.12, 'square', 0.045);
      },
      bomb() {
        blip(180, 40, 0.45, 'sawtooth', 0.09);
        burst(0.55, 0.15, 1400, 60);
      },
      bossSpawn() {
        blip(120, 260, 0.6, 'sawtooth', 0.12);
        burst(0.8, 0.3, 1600, 90);
      },
      bossHit() {
        blip(320, 180, 0.12, 'square', 0.05);
      },
      bossCore() {
        blip(520, 880, 0.25, 'sine', 0.08);
      },
      bossDie() {
        blip(150, 40, 0.8, 'sawtooth', 0.15);
        burst(0.9, 0.4, 2000, 120);
      },
      hazardWarn() {
        blip(190, 62, 0.55, 'sawtooth', 0.06);
        burst(0.6, 0.09, 480, 60);
      },
      hazardCollapse() {
        blip(90, 32, 0.6, 'sine', 0.08);
        burst(0.6, 0.07, 320, 50);
      },
      cometWhoosh() {
        burst(0.35, 0.05, 1200, 200);
      },
      hazardStart() {
        setHazard(true);
      },
      hazardStop() {
        setHazard(false);
      },
      comboUp(level) {
        const base = 500 + level * 60;
        blip(base, base * 1.5, 0.09, 'square', 0.045);
      },
      setThrust,
      toggleMute() {
        muted = !muted;
        if (muted) {
          setThrust(false);
          setHazard(false);
        }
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
  let ufos = [];
  let enemyBullets = [];
  let boss = null;
  let bossBlasts = [];
  let bombRings = [];
  let modifier = null; // null | 'gravity' | 'meteor'
  let hazard = null;
  let holeParticles = [];
  let comets = [];
  let cometTimer = 0;
  let cometBudget = 0;
  let ufoTimer = 0;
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
  const DEV = window.location.hash === '#dev';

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
  function variantChance() {
    if (wave < HAZARD.fromWave) return 0;
    const steps = wave - HAZARD.fromWave;
    return Math.min(VARIANT_CHANCE.max, VARIANT_CHANCE.base + steps * VARIANT_CHANCE.step);
  }

  function pickAsteroidVariant() {
    const chance = variantChance();
    if (chance <= 0) return 'normal';
    const roll = Math.random();
    if (roll < chance) return 'crystal';
    if (roll < chance * 2) return 'armored';
    return 'normal';
  }

  function makeAsteroid(x, y, size, variant) {
    const def = ASTEROID[size];
    const angle = rand(0, TAU);
    const speed = rand(def.speed[0], def.speed[1]);
    const verts = randInt(def.verts[0], def.verts[1]);
    const shape = [];
    for (let i = 0; i < verts; i++) shape.push(rand(0.74, 1.14));
    const type = variant || pickAsteroidVariant();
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
      variant: type,
      hp: type === 'armored' ? ASTEROID_VARIANTS.armored.hp : 1,
      cracked: false,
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
      buffs: { triple: 0, rapid: 0, laser: 0, slow: 0, magnet: 0 },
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
      if (type === 'bomb' && asteroids.length === 0 && !boss) continue;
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
    } else if (p.type === 'laser') {
      ship.buffs.laser = LASER_TIME;
    } else if (p.type === 'slow') {
      ship.buffs.slow = SLOW_TIME;
    } else if (p.type === 'magnet') {
      ship.buffs.magnet = MAGNET_TIME;
    } else if (p.type === 'bomb') {
      detonateBomb();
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
    const magnet = ship && ship.alive && ship.buffs.magnet > 0;
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];

      if (magnet) {
        const dx = wrapDelta(ship.x - p.x, W);
        const dy = wrapDelta(ship.y - p.y, H);
        const dist = Math.hypot(dx, dy);
        if (dist > 2 && dist < MAGNET_RANGE) {
          const pull = MAGNET_PULL * (1 - dist / MAGNET_RANGE);
          p.vx += (dx / dist) * pull * dt;
          p.vy += (dy / dist) * pull * dt;
          const drag = Math.exp(-1.8 * dt);
          p.vx *= drag;
          p.vy *= drag;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      p.life -= dt;
      wrap(p, p.r + 2);
      if (p.life <= 0) powerups.splice(i, 1);
    }
  }

  // ------------------------------------------------------------- bomb / boss
  function detonateBomb() {
    bombRings.push({ x: ship.x, y: ship.y, r: 8, life: 0.55, maxLife: 0.55 });
    for (let i = asteroids.length - 1; i >= 0; i--) {
      const a = asteroids[i];
      score += Math.round(ASTEROID[a.size].score * 0.5);
      explode(a.x, a.y, a.r, false, ASTEROID[a.size].stroke);
      asteroids.splice(i, 1);
    }
    for (let i = comets.length - 1; i >= 0; i--) {
      const c = comets[i];
      score += Math.round(COMET.score * 0.5);
      explode(c.x, c.y, c.r + 8, true, '#ffb35c');
      comets.splice(i, 1);
    }
    enemyBullets.length = 0;
    if (boss) damageBoss(BOSS.bombDamage);
    shake = Math.max(shake, 10);
    Sound.bomb();
  }

  function spawnBoss() {
    const tier = Math.max(1, Math.round(wave / BOSS.every));
    const maxHp = BOSS.hpBase + (tier - 1) * BOSS.hpStep;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const verts = randInt(10, 13);
    const shape = [];
    for (let i = 0; i < verts; i++) shape.push(rand(0.82, 1.12));
    boss = {
      x: W / 2,
      y: -BOSS.radius - 20,
      vx: dir * BOSS.speed * BOSS.drift,
      vy: BOSS.speed * 1.6,
      entering: true,
      hp: maxHp,
      maxHp,
      r: BOSS.radius,
      angle: rand(0, TAU),
      spin: rand(0.25, 0.5) * (Math.random() < 0.5 ? 1 : -1),
      verts,
      shape,
      burstTimer: 2.2,
      coreTimer: 0,
      coreOpen: false,
      flash: 0,
    };
    showToast('CORE WARDEN INCOMING', '#ff5cf0');
    Sound.bossSpawn();
  }

  function damageBoss(amount) {
    if (!boss) return;
    boss.hp -= amount;
    boss.flash = 0.15;
    shake = Math.max(shake, 4);
    Sound.bossHit();
    if (boss.hp > 0) return;

    const x = boss.x;
    const y = boss.y;
    const r = boss.r;
    score += BOSS.score;
    addCombo();
    killsSinceDrop = 0;
    dropCooldown = DROP_GAP;
    for (let i = 0; i < BOSS.deathBlasts; i++) {
      bossBlasts.push({
        x: x + rand(-r * 0.35, r * 0.35),
        y: y + rand(-r * 0.35, r * 0.35),
        r: r * (1 + i * 0.35),
        delay: i * 0.18,
        shake: 6 + i * 4,
        color: '#ff5cf0',
      });
    }
    Sound.bossDie();
    shake = Math.max(shake, 14);
    spawnPowerup(x - 22, y);
    spawnPowerup(x + 22, y);
    for (let i = asteroids.length - 1; i >= 0; i--) {
      if (!asteroids[i].bossFrag) continue;
      const frag = asteroids[i];
      asteroids.splice(i, 1);
      explode(frag.x, frag.y, frag.r, false, '#ff5cf0');
    }
    boss = null;
  }

  function updateBoss(dt) {
    if (!boss) return;
    boss.flash = Math.max(0, boss.flash - dt);
    boss.angle += boss.spin * dt;

    if (boss.entering) {
      boss.y += boss.vy * dt;
      if (boss.y >= BOSS.entryY) {
        boss.y = BOSS.entryY;
        boss.vy = BOSS.speed * 0.4;
        boss.entering = false;
      }
    } else {
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      const pad = 14;
      const minX = boss.r + pad;
      const maxX = W - boss.r - pad;
      const minY = Math.max(BOSS.minY, boss.r + pad);
      const maxY = H - boss.r - pad;
      if (boss.x < minX) {
        boss.x = minX;
        boss.vx = Math.abs(boss.vx);
      } else if (boss.x > maxX) {
        boss.x = maxX;
        boss.vx = -Math.abs(boss.vx);
      }
      if (boss.y < minY) {
        boss.y = minY;
        boss.vy = Math.abs(boss.vy);
      } else if (boss.y > maxY) {
        boss.y = maxY;
        boss.vy = -Math.abs(boss.vy);
      }
    }

    // The core only accepts serious damage while it is exposed.
    boss.coreTimer += dt;
    const wasOpen = boss.coreOpen;
    boss.coreOpen = boss.coreTimer % BOSS.coreCycleTime < BOSS.coreOpenTime;
    if (boss.coreOpen && !wasOpen) Sound.bossCore();

    boss.burstTimer -= dt;
    if (boss.burstTimer <= 0) {
      boss.burstTimer = BOSS.burstEvery;
      let live = 0;
      for (const a of asteroids) if (a.bossFrag) live++;
      const count = Math.min(BOSS.burstCount, BOSS.burstMax - live);
      for (let i = 0; i < count; i++) {
        const frag = makeAsteroid(boss.x, boss.y, 1, 'normal');
        const angle = (i / count) * TAU + rand(-0.1, 0.1);
        const speed = rand(BOSS.burstSpeed[0], BOSS.burstSpeed[1]);
        frag.vx = Math.cos(angle) * speed;
        frag.vy = Math.sin(angle) * speed;
        frag.bossFrag = true;
        asteroids.push(frag);
      }
      if (count > 0) Sound.enemyShot();
    }
  }

  function updateBossBlasts(dt) {
    for (let i = bossBlasts.length - 1; i >= 0; i--) {
      const b = bossBlasts[i];
      b.delay -= dt;
      if (b.delay > 0) continue;
      explode(b.x, b.y, b.r, true, b.color);
      Sound.explosion(2);
      shake = Math.max(shake, b.shake);
      bossBlasts.splice(i, 1);
    }
  }

  function drawBoss() {
    if (!boss) return;
    const lifeFrac = clamp(boss.hp / boss.maxHp, 0, 1);
    const hitFlash = boss.flash > 0;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (boss.coreOpen ? 0.2 : 0.09) + 0.04 * Math.sin(time * 5);
    ctx.fillStyle = '#ff5cf0';
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, boss.r * 1.3, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(boss.x, boss.y);
    ctx.rotate(boss.angle);

    ctx.beginPath();
    for (let i = 0; i < boss.verts; i++) {
      const a = (i / boss.verts) * TAU;
      const r = boss.r * boss.shape[i];
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = hitFlash ? 'rgba(255, 240, 255, 0.5)' : 'rgba(66, 18, 62, 0.8)';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = hitFlash ? '#ffffff' : '#ff5cf0';
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 154, 245, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, boss.r * 0.62, 0.2, 2.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, boss.r * 0.62, 3.4, 5.2);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      ctx.moveTo(Math.cos(a) * boss.r * 0.66, Math.sin(a) * boss.r * 0.66);
      ctx.lineTo(Math.cos(a) * boss.r * 0.9, Math.sin(a) * boss.r * 0.9);
    }
    ctx.stroke();

    if (lifeFrac < 0.6) {
      const cracks = lifeFrac < 0.3 ? 5 : 3;
      ctx.strokeStyle = 'rgba(255, 230, 255, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i < cracks; i++) {
        const a = (i / cracks) * TAU + 0.5;
        ctx.moveTo(Math.cos(a) * boss.r * 0.3, Math.sin(a) * boss.r * 0.3);
        ctx.lineTo(Math.cos(a + 0.22) * boss.r * 0.6, Math.sin(a + 0.22) * boss.r * 0.6);
        ctx.lineTo(Math.cos(a + 0.08) * boss.r * 0.88, Math.sin(a + 0.08) * boss.r * 0.88);
      }
      ctx.stroke();
    }
    ctx.restore();

    const pulse = 0.5 + 0.5 * Math.sin(time * (boss.coreOpen ? 9 : 3.5));
    const coreR = BOSS.coreR * (boss.coreOpen ? 1 : 0.45) * (0.9 + pulse * 0.12);
    ctx.save();
    ctx.translate(boss.x, boss.y);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = boss.coreOpen ? 'rgba(255, 196, 92, 0.28)' : 'rgba(255, 92, 240, 0.07)';
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 2.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = boss.coreOpen ? '#ffc45c' : '#5c2258';
    ctx.shadowBlur = boss.coreOpen ? 22 : 4;
    ctx.shadowColor = boss.coreOpen ? '#ffc45c' : 'rgba(255, 92, 240, 0.6)';
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, TAU);
    ctx.fill();
    if (boss.coreOpen) {
      ctx.strokeStyle = 'rgba(255, 236, 190, ' + (0.35 + pulse * 0.5) + ')';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 5 + pulse * 4, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function updateBombRings(dt) {
    for (let i = bombRings.length - 1; i >= 0; i--) {
      const ring = bombRings[i];
      ring.r += BOMB_RING_SPEED * dt;
      ring.life -= dt;
      if (ring.life <= 0) bombRings.splice(i, 1);
    }
  }

  // -------------------------------------------------------- hazards / comets
  function spawnHazard() {
    let x = W / 2;
    let y = H / 2;
    for (let i = 0; i < 80; i++) {
      x = rand(HAZARD.radius * 0.35, W - HAZARD.radius * 0.35);
      y = rand(HAZARD.radius * 0.35, H - HAZARD.radius * 0.35);
      const fromCenter = Math.hypot(x - W / 2, y - H / 2);
      const fromShip = ship ? Math.hypot(x - ship.x, y - ship.y) : Infinity;
      if (fromCenter >= HAZARD.minFromCenter && fromShip >= HAZARD.minFromShip) break;
    }
    hazard = { x, y, life: HAZARD.duration, angle: rand(0, TAU) };
    holeParticles = [];
    for (let i = 0; i < HAZARD.particleCount; i++) {
      holeParticles.push({
        angle: rand(0, TAU),
        dist: rand(HAZARD.horizon + 6, HAZARD.radius * 0.95),
        spin: rand(0.5, 1.4),
        fall: rand(14, 34),
        size: rand(1, 2.4),
        alpha: rand(0.35, 0.9),
      });
    }
    showToast('GRAVITY WELL', '#b48cff');
    Sound.hazardWarn();
    Sound.hazardStart();
  }

  function hazardPull(x, y) {
    if (!hazard) return null;
    const dx = hazard.x - x;
    const dy = hazard.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > HAZARD.radius || dist < 0.001) return null;
    const falloff = 1 - dist / HAZARD.radius;
    const accel = HAZARD.force * HAZARD.curve * falloff * falloff;
    return { ax: (dx / dist) * accel, ay: (dy / dist) * accel, dist };
  }

  function swallowShip() {
    if (ship.shield) {
      ship.shield = false;
      const angle = Math.atan2(ship.y - hazard.y, ship.x - hazard.x);
      const dist = HAZARD.horizon + HAZARD.ejectGap;
      ship.x = hazard.x + Math.cos(angle) * dist;
      ship.y = hazard.y + Math.sin(angle) * dist;
      ship.vx = Math.cos(angle) * HAZARD.ejectSpeed;
      ship.vy = Math.sin(angle) * HAZARD.ejectSpeed;
      ship.invuln = 1.6;
      explode(hazard.x, hazard.y, 20, false, POWERUP.shield.color);
      Sound.shieldBreak();
      shake = 8;
    } else {
      killShip();
    }
  }

  function updateHazard(dt, worldDt) {
    if (!hazard) return;
    hazard.life -= dt;
    hazard.angle += 0.7 * dt;

    for (const p of holeParticles) {
      p.angle += p.spin * worldDt;
      p.dist -= p.fall * worldDt;
      if (p.dist < HAZARD.horizon + 4) {
        p.dist = HAZARD.radius * rand(0.6, 0.95);
        p.angle = rand(0, TAU);
      }
    }

    if (ship && ship.alive) {
      const pull = hazardPull(ship.x, ship.y);
      if (pull) {
        ship.vx += pull.ax * dt;
        ship.vy += pull.ay * dt;
        if (pull.dist <= HAZARD.horizon) swallowShip();
      }
    }

    for (let i = asteroids.length - 1; i >= 0; i--) {
      const a = asteroids[i];
      const pull = hazardPull(a.x, a.y);
      if (!pull) continue;
      a.vx += pull.ax * worldDt;
      a.vy += pull.ay * worldDt;
      if (pull.dist <= HAZARD.horizon) {
        explode(a.x, a.y, a.r, false, '#b48cff');
        asteroids.splice(i, 1);
        shake = Math.min(8, shake + 1.5);
        Sound.explosion(a.size);
      }
    }

    for (let i = ufos.length - 1; i >= 0; i--) {
      const u = ufos[i];
      const pull = hazardPull(u.x, u.y);
      if (!pull) continue;
      u.pullVX += pull.ax * worldDt;
      u.pullVY += pull.ay * worldDt;
      if (pull.dist <= HAZARD.horizon) destroyUfo(i, false);
    }

    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      const pull = hazardPull(p.x, p.y);
      if (!pull) continue;
      p.vx += pull.ax * worldDt;
      p.vy += pull.ay * worldDt;
      if (pull.dist <= HAZARD.horizon) {
        explode(p.x, p.y, 8, false, POWERUP[p.type].color);
        powerups.splice(i, 1);
      }
    }

    if (hazard.life <= 0) {
      hazard = null;
      holeParticles = [];
      showToast('GRAVITY WELL COLLAPSED', '#b48cff');
      Sound.hazardStop();
      Sound.hazardCollapse();
    }
  }

  function spawnComet() {
    const speed = rand(COMET.speed[0], COMET.speed[1]);
    const side = randInt(0, 3);
    let x;
    let y;
    let angle;
    if (side === 0) {
      x = -30;
      y = rand(H * 0.15, H * 0.85);
      angle = rand(-0.3, 0.3);
    } else if (side === 1) {
      x = W + 30;
      y = rand(H * 0.15, H * 0.85);
      angle = Math.PI + rand(-0.3, 0.3);
    } else if (side === 2) {
      x = rand(W * 0.15, W * 0.85);
      y = -30;
      angle = Math.PI / 2 + rand(-0.3, 0.3);
    } else {
      x = rand(W * 0.15, W * 0.85);
      y = H + 30;
      angle = -Math.PI / 2 + rand(-0.3, 0.3);
    }
    comets.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      r: COMET.radius,
      trail: 0,
    });
    Sound.cometWhoosh();
  }

  function updateComets(dt, worldDt) {
    if (modifier === 'meteor' && cometBudget > 0 && ship.alive) {
      cometTimer -= dt;
      if (cometTimer <= 0) {
        spawnComet();
        cometBudget--;
        cometTimer = rand(COMET.delay[0], COMET.delay[1]);
      }
    }

    for (let i = comets.length - 1; i >= 0; i--) {
      const c = comets[i];
      c.x += c.vx * worldDt;
      c.y += c.vy * worldDt;
      const m = COMET.margin;
      if (c.x < -m || c.x > W + m || c.y < -m || c.y > H + m) {
        comets.splice(i, 1);
        continue;
      }

      c.trail -= worldDt;
      if (c.trail <= 0) {
        c.trail = COMET.trailEvery;
        const back = c.angle + Math.PI;
        particles.push({
          x: c.x + Math.cos(back) * c.r * 0.8,
          y: c.y + Math.sin(back) * c.r * 0.8,
          vx: Math.cos(back) * rand(20, 70) + rand(-10, 10),
          vy: Math.sin(back) * rand(20, 70) + rand(-10, 10),
          life: rand(0.2, 0.45),
          maxLife: 0.45,
          size: rand(1, 2.6),
          color: Math.random() < 0.5 ? '#ffb35c' : '#ff6b3d',
        });
      }
    }
  }

  function resetUfoTimer() {
    if (wave < UFO.spawnFromWave) {
      ufoTimer = Infinity;
      return;
    }
    ufoTimer = Math.max(
      UFO.spawnMin,
      UFO.spawnFirst - (wave - UFO.spawnFromWave) * UFO.spawnStep
    );
  }

  function ufoCooldown() {
    ufoTimer = Math.max(ufoTimer, 1.5);
  }

  function spawnUfo() {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const baseY = rand(100, H - 100);
    ufos.push({
      x: dir === 1 ? -30 : W + 30,
      y: baseY,
      baseY,
      vx: dir * UFO.speed,
      age: 0,
      phase: rand(0, TAU),
      amp: rand(15, 45),
      r: UFO.radius,
      hp: UFO.hp,
      fire: 1.2,
      flash: 0,
      trail: 0,
      pullVX: 0,
      pullVY: 0,
    });
    showToast('HOSTILE SIGNAL', '#ff8f7a');
    Sound.ufoWarning();
  }

  function updateUfos(dt, worldDt) {
    if (wave >= UFO.spawnFromWave && ship.alive) {
      ufoTimer -= dt;
      if (ufoTimer <= 0 && ufos.length === 0) spawnUfo();
    }

    for (let i = ufos.length - 1; i >= 0; i--) {
      const u = ufos[i];
      u.age += worldDt;
      u.x += (u.vx + u.pullVX) * worldDt;
      u.baseY += u.pullVY * worldDt;
      u.pullVX *= Math.exp(-0.7 * worldDt);
      u.pullVY *= Math.exp(-0.7 * worldDt);
      u.y = u.baseY + Math.sin(u.age * 1.5 + u.phase) * u.amp;
      if (u.flash > 0) u.flash -= dt;

      u.trail -= worldDt;
      if (u.trail <= 0) {
        u.trail = 0.08;
        particles.push({
          x: u.x - Math.sign(u.vx) * u.r,
          y: u.y,
          vx: -u.vx * 0.12 + rand(-12, 12),
          vy: rand(-12, 12),
          life: rand(0.18, 0.32),
          maxLife: 0.32,
          size: rand(1, 2),
          color: '#ff8f7a',
        });
      }

      if (u.x < -80 || u.x > W + 80 || u.y < -80 || u.y > H + 80) {
        ufos.splice(i, 1);
        ufoCooldown();
        continue;
      }

      u.fire -= worldDt;
      if (u.fire <= 0 && ship.alive && u.x > 0 && u.x < W) {
        u.fire = UFO.fireEvery * rand(0.85, 1.15);
        const dx = wrapDelta(ship.x - u.x, W);
        const dy = wrapDelta(ship.y - u.y, H);
        const aim = Math.atan2(dy, dx) + rand(-0.1, 0.1);
        enemyBullets.push({
          x: u.x,
          y: u.y,
          vx: Math.cos(aim) * UFO.bulletSpeed,
          vy: Math.sin(aim) * UFO.bulletSpeed,
          life: UFO.bulletLife,
        });
        Sound.enemyShot();
      }
    }
  }

  function updateEnemyBullets(dt) {
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const b = enemyBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      wrap(b, 3);
      if (b.life <= 0) enemyBullets.splice(i, 1);
    }
  }

  function destroyUfo(index, withScore) {
    const u = ufos[index];
    ufos.splice(index, 1);
    explode(u.x, u.y, u.r + 8, true, '#ff8f7a');
    Sound.ufoExplode();
    shake = Math.min(10, shake + 4);
    if (withScore) {
      score += UFO.score * comboMultiplier();
      addCombo();
      spawnPowerup(u.x, u.y);
      killsSinceDrop = 0;
      dropCooldown = DROP_GAP;
    }
    ufoCooldown();
  }

  // --------------------------------------------------------------- game flow
  function initMenu() {
    state = 'menu';
    bullets = [];
    particles = [];
    asteroids = [];
    powerups = [];
    ufos = [];
    enemyBullets = [];
    boss = null;
    bossBlasts = [];
    bombRings = [];
    modifier = null;
    hazard = null;
    holeParticles = [];
    comets = [];
    cometTimer = 0;
    cometBudget = 0;
    Sound.hazardStop();
    ufoTimer = 0;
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
    ufos = [];
    enemyBullets = [];
    boss = null;
    bossBlasts = [];
    bombRings = [];
    modifier = null;
    hazard = null;
    holeParticles = [];
    comets = [];
    cometTimer = 0;
    cometBudget = 0;
    Sound.hazardStop();
    ufoTimer = 0;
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
    boss = null;
    modifier = null;
    hazard = null;
    holeParticles = [];
    comets.length = 0;
    cometTimer = 0;
    cometBudget = 0;
    Sound.hazardStop();
    if (wave % BOSS.every === 0) {
      spawnBoss();
    } else {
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
      if (wave >= HAZARD.fromWave && Math.random() < HAZARD.chance) {
        modifier = Math.random() < 0.5 ? 'gravity' : 'meteor';
        if (modifier === 'gravity') {
          spawnHazard();
        } else {
          cometBudget = randInt(COMET.perWave[0], COMET.perWave[1]);
          cometTimer = rand(COMET.firstDelay[0], COMET.firstDelay[1]);
          showToast('METEOR SHOWER', '#ffb35c');
        }
      }
    }
    resetUfoTimer();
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
    const pierce = ship.buffs.laser > 0 ? LASER_PIERCE : 0;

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
        pierce,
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
    const vdef = ASTEROID_VARIANTS[asteroid.variant];
    asteroids.splice(index, 1);
    score += Math.round(def.score * vdef.scoreScale * comboMultiplier());
    addCombo();
    explode(asteroid.x, asteroid.y, asteroid.r, false, vdef.color || def.stroke);
    shake = Math.min(8, shake + asteroid.size * 1.6);
    Sound.explosion(asteroid.size);
    maybeDropPowerup(asteroid.x, asteroid.y);
    if (asteroid.size > 1 && asteroid.variant !== 'armored') {
      const splits = asteroid.variant === 'crystal' ? vdef.splits : 2;
      for (let i = 0; i < splits; i++) {
        const child = makeAsteroid(asteroid.x, asteroid.y, asteroid.size - 1, 'normal');
        child.vx += asteroid.vx * 0.45;
        child.vy += asteroid.vy * 0.45;
        asteroids.push(child);
      }
    }
  }

  // Armoured rocks soak one hit and crack before breaking.
  function hitAsteroid(index) {
    const asteroid = asteroids[index];
    if (asteroid.variant === 'armored' && asteroid.hp > 1) {
      asteroid.hp--;
      asteroid.cracked = true;
      explode(asteroid.x, asteroid.y, asteroid.r * 0.6, false, ASTEROID_VARIANTS.armored.color);
      shake = Math.min(6, shake + 1.2);
      Sound.ufoHit();
      return;
    }
    destroyAsteroid(index);
  }

  function killShip() {
    ship.alive = false;
    ship.thrusting = false;
    lives--;
    ship.shield = false;
    ship.buffs.triple = 0;
    ship.buffs.rapid = 0;
    ship.buffs.laser = 0;
    ship.buffs.slow = 0;
    ship.buffs.magnet = 0;
    breakCombo();
    explode(ship.x, ship.y, 16, true);
    shake = 9;
    Sound.explosion(2);
    Sound.setThrust(false);
    respawnTimer = 1.5;
  }

  function damageShip() {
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
    Sound.hazardStop();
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
        damageShip();
      }

      for (let j = bullets.length - 1; j >= 0; j--) {
        const b = bullets[j];
        if (hit(b.x, b.y, 2, a.x, a.y, a.r)) {
          if (b.pierce > 0) {
            b.pierce--;
            if (b.pierce === 0) bullets.splice(j, 1);
          } else {
            bullets.splice(j, 1);
          }
          hitAsteroid(i);
          break;
        }
      }
    }

    for (let i = comets.length - 1; i >= 0; i--) {
      const c = comets[i];
      // Comets cross without wrapping, so their collisions use real distance.
      if (ship.alive && ship.invuln <= 0 && Math.hypot(ship.x - c.x, ship.y - c.y) <= SHIP.radius + c.r) {
        damageShip();
        explode(c.x, c.y, c.r + 6, true, '#ffb35c');
        comets.splice(i, 1);
        continue;
      }

      for (let j = bullets.length - 1; j >= 0; j--) {
        const b = bullets[j];
        if (Math.hypot(b.x - c.x, b.y - c.y) <= 2 + c.r) {
          bullets.splice(j, 1);
          score += COMET.score * comboMultiplier();
          addCombo();
          explode(c.x, c.y, c.r + 8, true, '#ffb35c');
          Sound.explosion(1);
          comets.splice(i, 1);
          break;
        }
      }
    }

    for (let k = ufos.length - 1; k >= 0; k--) {
      const u = ufos[k];

      if (ship.alive && ship.invuln <= 0 && hit(ship.x, ship.y, SHIP.radius, u.x, u.y, u.r)) {
        damageShip();
        destroyUfo(k, false);
        continue;
      }

      for (let j = bullets.length - 1; j >= 0; j--) {
        const b = bullets[j];
        if (hit(b.x, b.y, 2, u.x, u.y, u.r)) {
          bullets.splice(j, 1);
          u.hp--;
          u.flash = 0.12;
          if (u.hp <= 0) {
            destroyUfo(k, true);
          } else {
            explode(u.x, u.y, 8, false, '#ff8f7a');
            Sound.ufoHit();
          }
          break;
        }
      }
    }

    // The boss ignores the wrap-around plane: it keeps its distance honestly.
    if (boss) {
      const bossDist = Math.hypot(ship.x - boss.x, ship.y - boss.y);
      if (ship.alive && ship.invuln <= 0 && bossDist <= SHIP.radius + boss.r) damageShip();

      for (let j = bullets.length - 1; j >= 0; j--) {
        const b = bullets[j];
        const dist = Math.hypot(b.x - boss.x, b.y - boss.y);
        if (dist > boss.r) continue;
        const coreHit = boss.coreOpen && dist <= BOSS.coreR + 2;
        bullets.splice(j, 1);
        damageBoss(coreHit ? BOSS.coreDamage : BOSS.bodyDamage);
        if (coreHit) explode(b.x, b.y, 6, false, '#ffc45c');
        if (!boss) break;
      }
    }

    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      if (ship.alive && hit(ship.x, ship.y, SHIP.radius + 2, p.x, p.y, p.r)) {
        powerups.splice(i, 1);
        collectPowerup(p);
      }
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const b = enemyBullets[i];
      if (ship.alive && ship.invuln <= 0 && hit(ship.x, ship.y, SHIP.radius - 1, b.x, b.y, 3)) {
        enemyBullets.splice(i, 1);
        damageShip();
      }
    }
  }

  function update(dt) {
    time += dt;
    shake = Math.max(0, shake - dt * 40);

    if (state === 'paused') return;

    updateParticles(dt);
    updateBombRings(dt);
    updateBossBlasts(dt);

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
    const worldDt = ship.buffs.slow > 0 ? dt * SLOW_SCALE : dt;
    updateShip(dt);
    updateBullets(dt);
    updateHazard(dt, worldDt);
    updateAsteroids(worldDt);
    updateUfos(dt, worldDt);
    updateEnemyBullets(worldDt);
    updatePowerups(dt);
    updateBoss(dt);
    updateComets(dt, worldDt);
    collide();

    if (fireCooldown > 0) fireCooldown -= dt;
    if (waveBanner > 0) waveBanner -= dt;
    if (dropCooldown > 0) dropCooldown -= dt;

    if (ship.buffs.triple > 0) ship.buffs.triple = Math.max(0, ship.buffs.triple - dt);
    if (ship.buffs.rapid > 0) ship.buffs.rapid = Math.max(0, ship.buffs.rapid - dt);
    if (ship.buffs.laser > 0) ship.buffs.laser = Math.max(0, ship.buffs.laser - dt);
    if (ship.buffs.slow > 0) ship.buffs.slow = Math.max(0, ship.buffs.slow - dt);
    if (ship.buffs.magnet > 0) ship.buffs.magnet = Math.max(0, ship.buffs.magnet - dt);

    if (combo.timer > 0) {
      combo.timer -= dt;
      if (combo.timer <= 0) {
        combo.timer = 0;
        combo.streak = 0;
      }
    }

    if (toast.life > 0) toast.life -= dt;

    if (!boss && asteroids.length === 0 && ship.alive) {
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
      const vdef = ASTEROID_VARIANTS[a.variant];
      const stroke = a.cracked ? '#ff9a7a' : vdef.stroke || def.stroke;
      const fill = a.cracked ? 'rgba(58, 34, 30, 0.7)' : vdef.fill || def.fill;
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
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = menu ? 1.2 : a.variant === 'armored' ? 2.2 : 1.6;
        ctx.strokeStyle = stroke;
        ctx.stroke();

        if (a.variant === 'crystal') {
          ctx.strokeStyle = 'rgba(120, 246, 255, 0.55)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let i = 0; i < 3; i++) {
            const angle = (i / 3) * TAU + 0.5;
            ctx.moveTo(Math.cos(angle) * a.r * 0.15, Math.sin(angle) * a.r * 0.15);
            ctx.lineTo(Math.cos(angle) * a.r * 0.88, Math.sin(angle) * a.r * 0.88);
          }
          ctx.stroke();
        } else if (a.variant === 'armored') {
          ctx.strokeStyle = a.cracked
            ? 'rgba(255, 154, 122, 0.8)'
            : 'rgba(198, 212, 228, 0.55)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(0, 0, a.r * 0.6, 0, TAU);
          ctx.stroke();
          if (a.cracked) {
            ctx.beginPath();
            for (let i = 0; i < 3; i++) {
              const angle = (i / 3) * TAU + 0.4;
              ctx.moveTo(Math.cos(angle) * a.r * 0.25, Math.sin(angle) * a.r * 0.25);
              ctx.lineTo(Math.cos(angle + 0.18) * a.r * 0.7, Math.sin(angle + 0.18) * a.r * 0.7);
            }
            ctx.stroke();
          }
        }
        ctx.restore();
      });
    }
  }

  function drawHazard() {
    if (!hazard) return;
    const x = hazard.x;
    const y = hazard.y;
    const grad = ctx.createRadialGradient(x, y, HAZARD.horizon, x, y, HAZARD.radius);
    grad.addColorStop(0, 'rgba(120, 80, 220, 0.26)');
    grad.addColorStop(0.45, 'rgba(90, 60, 190, 0.08)');
    grad.addColorStop(1, 'rgba(60, 40, 140, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, HAZARD.radius, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(hazard.angle);
    const colors = ['rgba(196, 140, 255, 0.55)', 'rgba(255, 196, 92, 0.35)', 'rgba(120, 180, 255, 0.35)'];
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = colors[i];
      ctx.lineWidth = 2 - i * 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, HAZARD.horizon + 10 + i * 7, i * 1.7, i * 1.7 + Math.PI * 1.15);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(220, 235, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, HAZARD.horizon + 3, 0, TAU);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of holeParticles) {
      const px = x + Math.cos(p.angle) * p.dist;
      const py = y + Math.sin(p.angle) * p.dist;
      ctx.globalAlpha = p.alpha * (0.35 + 0.65 * (1 - p.dist / HAZARD.radius));
      ctx.fillStyle = '#d9c2ff';
      ctx.fillRect(px - p.size / 2, py - p.size / 2, p.size, p.size);
    }
    ctx.restore();

    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(x, y, HAZARD.horizon, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 160, 255, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, HAZARD.horizon + 1, 0, TAU);
    ctx.stroke();
  }

  function drawHazardVignette() {
    if (!hazard) return;
    const pulse = 0.05 + 0.02 * Math.sin(time * 2.4);
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.72);
    g.addColorStop(0, 'rgba(80, 40, 140, 0)');
    g.addColorStop(1, 'rgba(70, 30, 130, ' + (0.16 + pulse) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function drawComets() {
    if (!comets.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const c of comets) {
      const cos = Math.cos(c.angle);
      const sin = Math.sin(c.angle);
      ctx.strokeStyle = 'rgba(255, 150, 60, 0.35)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x - cos * 34, c.y - sin * 34);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 220, 160, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x - cos * 18, c.y - sin * 18);
      ctx.stroke();
      ctx.fillStyle = '#fff4dd';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawUfos() {
    for (const u of ufos) {
      around(u.x, u.y, u.r + 10, (x, y) => {
        ctx.save();
        ctx.translate(x, y);
        const color = u.flash > 0 ? '#ffffff' : '#ff8f7a';

        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.18 + 0.06 * Math.sin(time * 6);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, u.r + 6, (u.r + 6) * 0.45, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-u.r, 0);
        ctx.lineTo(-u.r * 0.55, -u.r * 0.42);
        ctx.lineTo(u.r * 0.55, -u.r * 0.42);
        ctx.lineTo(u.r, 0);
        ctx.lineTo(u.r * 0.55, u.r * 0.42);
        ctx.lineTo(-u.r * 0.55, u.r * 0.42);
        ctx.closePath();
        ctx.fillStyle = 'rgba(46, 16, 22, 0.75)';
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, -u.r * 0.42, u.r * 0.42, Math.PI, 0);
        ctx.stroke();

        ctx.fillStyle = color;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.arc(i * u.r * 0.45, u.r * 0.12, 1.4, 0, TAU);
          ctx.fill();
        }

        ctx.restore();
      });
    }
  }

  function drawEnemyBullets() {
    if (!enemyBullets.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const b of enemyBullets) {
      around(b.x, b.y, 6, (x, y) => {
        ctx.fillStyle = 'rgba(255, 90, 90, 0.28)';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffd0c4';
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, TAU);
        ctx.fill();
      });
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawBombRings() {
    if (!bombRings.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const ring of bombRings) {
      const alpha = clamp(ring.life / ring.maxLife, 0, 1);
      ctx.globalAlpha = alpha * 0.8;
      ctx.strokeStyle = '#ffb35c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.25;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r * 0.92, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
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
    } else if (type === 'laser') {
      for (let i = -1; i <= 1; i++) {
        ctx.moveTo(-4.5, i * 3.2);
        ctx.lineTo(4.5, i * 3.2);
      }
    } else if (type === 'slow') {
      ctx.arc(0, 0, 4.5, 0, TAU);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -3);
      ctx.moveTo(0, 0);
      ctx.lineTo(2.6, 1.2);
    } else if (type === 'magnet') {
      ctx.arc(0, 1, 4.2, Math.PI, 0);
      ctx.moveTo(-4.2, 1);
      ctx.lineTo(-4.2, 4);
      ctx.moveTo(4.2, 1);
      ctx.lineTo(4.2, 4);
    } else if (type === 'bomb') {
      ctx.arc(0, 1, 4, 0, TAU);
      ctx.moveTo(2.6, -2.4);
      ctx.lineTo(4.6, -4.4);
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
      if (b.pierce > 0) {
        const ang = Math.atan2(b.vy, b.vx);
        const len = 16;
        const cx = Math.cos(ang);
        const cy = Math.sin(ang);
        around(b.x, b.y, len, (x, y) => {
          ctx.strokeStyle = 'rgba(140, 247, 255, 0.35)';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(x - cx * len, y - cy * len);
          ctx.lineTo(x + cx * len, y + cy * len);
          ctx.stroke();
          ctx.strokeStyle = '#eaffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x - cx * len, y - cy * len);
          ctx.lineTo(x + cx * len, y + cy * len);
          ctx.stroke();
        });
        continue;
      }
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

    if (boss) {
      const frac = clamp(boss.hp / boss.maxHp, 0, 1);
      const barW = 240;
      const barX = W / 2 - barW / 2;
      const barY = 55;

      ctx.font = '700 10px "Courier New", monospace';
      ctx.fillStyle = boss.coreOpen ? '#ffc45c' : 'rgba(255, 92, 240, 0.9)';
      ctx.fillText('CORE WARDEN', W / 2, 40);

      ctx.fillStyle = 'rgba(255, 92, 240, 0.16)';
      ctx.fillRect(barX, barY, barW, 6);
      ctx.fillStyle = boss.flash > 0 ? '#ffffff' : boss.coreOpen ? '#ffc45c' : '#ff5cf0';
      ctx.fillRect(barX, barY, barW * frac, 6);
      ctx.strokeStyle = 'rgba(255, 160, 245, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(barX + 0.5, barY + 0.5, barW - 1, 5);

      ctx.save();
      ctx.translate(barX + barW + 11, barY + 3);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = boss.coreOpen ? '#ffc45c' : 'rgba(255, 92, 240, 0.35)';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    }

    ctx.textAlign = 'right';
    ctx.font = '400 12px "Courier New", monospace';
    ctx.fillStyle = 'rgba(140, 165, 200, 0.8)';
    ctx.fillText('LIVES', W - 24, 22);
    for (let i = 0; i < Math.max(0, lives); i++) {
      drawShipIcon(W - 30 - i * 20, 50);
    }

    let buffX = 24;
    for (const type of ['triple', 'rapid', 'laser', 'slow', 'magnet']) {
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

    if (DEV) {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.font = '400 11px "Courier New", monospace';
      ctx.fillStyle = 'rgba(255, 212, 121, 0.7)';
      ctx.fillText('DEV', W - 24, H - 34);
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
    if (wave % BOSS.every === 0) {
      spacedText('CORE WARDEN', W / 2, 174, 14, 6, '#ff5cf0');
    } else if (modifier === 'gravity') {
      spacedText('GRAVITY WELL', W / 2, 174, 14, 6, '#b48cff');
    } else if (modifier === 'meteor') {
      spacedText('METEOR SHOWER', W / 2, 174, 14, 6, '#ffb35c');
    }
    ctx.restore();
  }

  function drawToast() {
    if (toast.life <= 0) return;
    const alpha = clamp(toast.life / 0.35, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    spacedText(toast.text, W / 2, 202, 16, 4, toast.color);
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
    drawBombRings();
    drawHazard();
    drawAsteroids();
    drawBoss();
    drawComets();
    drawUfos();
    drawPowerups();
    drawBullets();
    if (ship && ship.alive) drawShip();
    drawEnemyBullets();
    ctx.restore();

    drawHazardVignette();

    if (state === 'playing' && ship.buffs.slow > 0) {
      ctx.fillStyle = 'rgba(80, 140, 255, 0.05)';
      ctx.fillRect(0, 0, W, H);
    }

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
      Sound.hazardStop();
    } else if (state === 'paused') {
      state = 'playing';
      if (hazard) Sound.hazardStart();
    }
  }

  window.addEventListener('keydown', (e) => {
    if (BLOCKED.has(e.code)) e.preventDefault();
    Sound.unlock();
    keys.add(e.code);
    if (e.repeat) return;

    if (DEV && state === 'playing') {
      if (e.code === 'Digit1') {
        spawnUfo();
        return;
      }
      if (e.code === 'Digit2') {
        asteroids.length = 0;
        if (boss) {
          boss = null;
        } else {
          spawnBoss();
        }
        return;
      }
      if (e.code === 'Digit3') {
        if (hazard) {
          hazard = null;
          holeParticles = [];
          Sound.hazardStop();
          showToast('GRAVITY WELL COLLAPSED', '#b48cff');
        } else {
          modifier = 'gravity';
          spawnHazard();
        }
        return;
      }
      if (e.code === 'Digit4') {
        spawnPowerup(ship.x, ship.y);
        return;
      }
      if (e.code === 'Digit5') {
        asteroids.length = 0;
        boss = null;
        bossBlasts.length = 0;
        hazard = null;
        holeParticles = [];
        comets.length = 0;
        Sound.hazardStop();
        waveDelay = 0;
        return;
      }
    }

    if (e.code === 'Enter') handleEnter();
    else if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
    else if (e.code === 'KeyM') {
      const muted = Sound.toggleMute();
      if (!muted && state === 'playing' && hazard) Sound.hazardStart();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (BLOCKED.has(e.code)) e.preventDefault();
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    Sound.setThrust(false);
    Sound.hazardStop();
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
