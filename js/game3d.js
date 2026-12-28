/**
 * 서울 골목길 3D 런너 (SEOUL ALLEY RUN 3D) - 3rd-Person Ground-Level 3D Race Engine
 */

(function () {
  const LS_BEST_KEY = 'seoul_alley3d_best_v1';

  const AI_PROFILES = [
    { id: 'ai_delivery', name: '배달의 고수', emoji: '🛵', hex: '#f97316', shirt: 0xf97316, pants: 0x1e293b, speed: 9.8, scW: 0.65, mainW: 1.1 },
    { id: 'ai_runner', name: '강남 러너', emoji: '⚡', hex: '#06b6d4', shirt: 0x06b6d4, pants: 0x0f172a, speed: 10.1, scW: 1.2, mainW: 0.75 },
    { id: 'ai_local', name: '동네 토박이', emoji: '🧭', hex: '#a855f7', shirt: 0xa855f7, pants: 0x334155, speed: 9.5, scW: 0.8, mainW: 0.95 }
  ];

  const state = {
    renderer: null,
    scene: null,
    camera: null,
    world: null,
    courseIdx: 0,
    course: null,
    running: false,
    finished: false,
    startTimeMs: 0,
    elapsedSec: 0,
    soundOn: true,
    keys: {},
    touchInput: { up: false, down: false, left: false, right: false, dash: false },
    player: null,
    rivals: [],
    shortcutsUsed: 0,
    rafId: null,
    lastMs: 0,
    bestTimes: loadBest()
  };

  function loadBest() {
    try { return JSON.parse(localStorage.getItem(LS_BEST_KEY) || '{}'); } catch { return {}; }
  }
  function saveBest() {
    try { localStorage.setItem(LS_BEST_KEY, JSON.stringify(state.bestTimes)); } catch {}
  }

  // Web Audio Synth SFX
  let audioCtx = null;
  function playTone(freq, dur = 0.1, type = 'sine', vol = 0.08) {
    if (!state.soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      g.gain.setValueAtTime(vol, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch {}
  }

  function showToast(msg) {
    const el = document.getElementById('event-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window.__alley3dToast);
    window.__alley3dToast = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const d = Math.floor((sec % 1) * 10);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
  }

  function initThree() {
    const canvas = document.getElementById('game-canvas');
    state.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    state.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    state.renderer.setSize(window.innerWidth, window.innerHeight);
    state.renderer.shadowMap.enabled = true;
    state.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    state.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    state.renderer.toneMappingExposure = 1.08;

    state.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.2, 220);

    window.addEventListener('resize', () => {
      if (!state.renderer || !state.camera) return;
      state.camera.aspect = window.innerWidth / window.innerHeight;
      state.camera.updateProjectionMatrix();
      state.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  function isPositionClear(x, z, radius = 0.72) {
    const grid = state.course.grid;
    const CELL = window.SeoulWorld3D.CELL;
    const checks = [
      [x - radius, z - radius],
      [x + radius, z - radius],
      [x - radius, z + radius],
      [x + radius, z + radius]
    ];
    for (const [cx, cz] of checks) {
      const r = Math.round(cz / CELL);
      const c = Math.round(cx / CELL);
      if (!window.SeoulWorld3D.isWalkableCell(grid, r, c)) return false;
    }
    return true;
  }

  function animateRunner(mesh, speed, dt, isJumping = false) {
    const u = mesh.userData;
    if (!u) return;
    if (isJumping) {
      u.leftLeg.rotation.x = 0.65;
      u.rightLeg.rotation.x = -0.55;
      u.leftArm.rotation.x = -0.8;
      u.rightArm.rotation.x = -0.8;
      return;
    }
    if (speed > 0.3) {
      u.animPhase += dt * (speed * 1.15);
      const sw = Math.sin(u.animPhase) * 0.85;
      u.leftLeg.rotation.x = sw;
      u.rightLeg.rotation.x = -sw;
      u.leftArm.rotation.x = -sw * 0.9;
      u.rightArm.rotation.x = sw * 0.9;
      u.bodyGroup.position.y = Math.abs(Math.sin(u.animPhase * 2)) * 0.11;
    } else {
      u.leftLeg.rotation.x *= 0.85;
      u.rightLeg.rotation.x *= 0.85;
      u.leftArm.rotation.x *= 0.85;
      u.rightArm.rotation.x *= 0.85;
      u.bodyGroup.position.y = 0;
    }
  }

  function loadCourse(idx) {
    cancelAnimationFrame(state.rafId);
    state.courseIdx = idx;
    state.course = window.SeoulWorld3D.COURSES[idx];
    state.running = false;
    state.finished = false;
    state.elapsedSec = 0;
    state.shortcutsUsed = 0;

    state.scene = new THREE.Scene();
    state.scene.background = new THREE.Color(state.course.skyTop);
    state.scene.fog = new THREE.FogExp2(state.course.skyFog, 0.0155);

    // Golden-hour Korean afternoon sunlight + warm shadows (matching uploaded photo!)
    const hemi = new THREE.HemisphereLight(0xfff1e0, 0x3b3532, 0.85);
    state.scene.add(hemi);

    const sun = new THREE.DirectionalLight(state.course.sunColor, 1.55);
    sun.position.set(85, 72, 35);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 220;
    const d = 70;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    state.scene.add(sun);

    state.world = window.SeoulWorld3D.buildWorld(state.scene, state.course);

    // Spawn Player 3D Character
    const sp = state.world.startPos;
    const playerMesh = window.SeoulWorld3D.createRunnerMesh(0x2563eb, 0x0f172a, true);
    playerMesh.position.set(sp.x, 0, sp.z);
    state.scene.add(playerMesh);

    // Initial facing toward first open alley direction
    const initYaw = Math.PI / 2; // facing +X (right down the start alley)
    state.player = {
      name: '나 (플레이어)',
      emoji: '🏃',
      isPlayer: true,
      x: sp.x,
      y: 0,
      z: sp.z,
      vy: 0,
      yaw: initYaw,
      speed: 0,
      stamina: 100,
      slowTimer: 0,
      finishTime: null,
      mesh: playerMesh
    };

    // Spawn 3 Animated 3D AI Rivals
    state.rivals = AI_PROFILES.map((prof, i) => {
      const mesh = window.SeoulWorld3D.createRunnerMesh(prof.shirt, prof.pants, false);
      const ox = (i - 1) * 0.9;
      const oz = (i % 2 === 0 ? -0.7 : 0.7);
      mesh.position.set(sp.x + ox, 0, sp.z + oz);
      state.scene.add(mesh);

      const path = window.SeoulWorld3D.findGridPath(
        state.course.grid,
        sp.r,
        sp.c,
        state.world.goalPos.r,
        state.world.goalPos.c,
        prof.scW,
        prof.mainW
      );
      return {
        ...prof,
        isPlayer: false,
        x: sp.x + ox,
        z: sp.z + oz,
        yaw: initYaw,
        path,
        stepIdx: 0,
        shortcutsUsed: 0,
        finishTime: null,
        mesh
      };
    });

    document.getElementById('hud-course-name').textContent = state.course.name;
    document.getElementById('hud-district').textContent = state.course.district;
    document.getElementById('hud-timer').textContent = '00:00.0';

    updateCamera(1);
    drawMinimap();
    updateHud();
    state.renderer.render(state.scene, state.camera);
  }

  function triggerJump() {
    if (!state.running || !state.player) return;
    if (state.player.y <= 0.02) {
      state.player.vy = 9.2;
      playTone(520, 0.09, 'triangle', 0.08);
    }
  }

  function updateCamera(alpha = 0.16) {
    const p = state.player;
    if (!p || !state.camera) return;

    const camDist = 6.2;
    const camHeight = 3.4;
    const backX = p.x - Math.sin(p.yaw) * camDist;
    const backZ = p.z - Math.cos(p.yaw) * camDist;

    // Pull camera slightly closer if behind a narrow alley wall
    let desiredX = backX;
    let desiredZ = backZ;
    if (!isPositionClear(desiredX, desiredZ, 0.35)) {
      desiredX = p.x - Math.sin(p.yaw) * 3.1;
      desiredZ = p.z - Math.cos(p.yaw) * 3.1;
    }

    state.camera.position.x += (desiredX - state.camera.position.x) * alpha;
    state.camera.position.y += (p.y + camHeight - state.camera.position.y) * alpha;
    state.camera.position.z += (desiredZ - state.camera.position.z) * alpha;

    const lookX = p.x + Math.sin(p.yaw) * 5.5;
    const lookZ = p.z + Math.cos(p.yaw) * 5.5;
    state.camera.lookAt(lookX, p.y + 1.55, lookZ);
  }

  function drawMinimap() {
    const canvas = document.getElementById('minimap-canvas');
    if (!canvas || !state.course || !state.player) return;
    const ctx = canvas.getContext('2d');
    const grid = state.course.grid;
    const H = grid.length;
    const W = grid[0].length;
    const cellPx = canvas.width / W;
    const CELL = window.SeoulWorld3D.CELL;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        const ch = grid[r][c];
        if (ch === '#') ctx.fillStyle = '#1e293b';
        else if (ch === 'M') ctx.fillStyle = '#475569';
        else if (ch === 'S') ctx.fillStyle = '#f97316';
        else if (ch === 'G') ctx.fillStyle = '#10b981';
        else if (ch === 'P') ctx.fillStyle = '#3b82f6';
        else ctx.fillStyle = '#64748b';
        ctx.fillRect(c * cellPx, r * cellPx, cellPx - 0.5, cellPx - 0.5);
      }
    }

    // AI Rivals dots
    state.rivals.forEach((ai) => {
      const mx = (ai.x / CELL + 0.5) * cellPx;
      const mz = (ai.z / CELL + 0.5) * cellPx;
      ctx.fillStyle = ai.hex;
      ctx.beginPath();
      ctx.arc(mx, mz, 3.8, 0, Math.PI * 2);
      ctx.fill();
    });

    // Player dot + facing direction ray
    const px = (state.player.x / CELL + 0.5) * cellPx;
    const pz = (state.player.z / CELL + 0.5) * cellPx;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.lineTo(px + Math.sin(state.player.yaw) * 10, pz + Math.cos(state.player.yaw) * 10);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(px, pz, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function updateHud() {
    const gp = state.world.goalPos;
    const all = [state.player, ...state.rivals]
      .map((r) => ({
        r,
        dist: r.finishTime !== null ? 0 : Math.round(Math.hypot(gp.x - r.x, gp.z - r.z))
      }))
      .sort((a, b) => {
        if (a.r.finishTime !== null && b.r.finishTime !== null) return a.r.finishTime - b.r.finishTime;
        if (a.r.finishTime !== null) return -1;
        if (b.r.finishTime !== null) return 1;
        return a.dist - b.dist;
      });

    const standEl = document.getElementById('hud-standings');
    if (standEl) {
      standEl.innerHTML = all
        .map(
          (item, i) => `
        <div class="flex items-center justify-between gap-2 px-2 py-1 rounded-lg ${item.r.isPlayer ? 'bg-blue-500/30 border border-blue-400/60' : ''}">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="font-mono-num text-[11px] font-black ${i === 0 ? 'text-amber-400' : 'text-slate-400'}">${i + 1}위</span>
            <span>${item.r.emoji}</span>
            <span class="font-bold truncate ${item.r.isPlayer ? 'text-white' : 'text-slate-300'}">${item.r.name}</span>
          </div>
          <span class="font-mono-num text-[11px] font-extrabold ${item.r.finishTime !== null ? 'text-emerald-400' : 'text-slate-300'}">
            ${item.r.finishTime !== null ? formatTime(item.r.finishTime) : `${item.dist}m`}
          </span>
        </div>`
        )
        .join('');
    }

    const pDist = Math.round(Math.hypot(gp.x - state.player.x, gp.z - state.player.z));
    document.getElementById('hud-timer').textContent = formatTime(state.elapsedSec);
    document.getElementById('hud-dist').textContent = `${pDist} m`;
    document.getElementById('hud-shortcuts').textContent = `${state.shortcutsUsed}회`;
    document.getElementById('hud-stamina-text').textContent = `${Math.round(state.player.stamina)}%`;
    document.getElementById('hud-stamina-bar').style.width = `${state.player.stamina}%`;
  }

  function showResultModal() {
    state.running = false;
    state.finished = true;

    const gp = state.world.goalPos;
    const ranked = [state.player, ...state.rivals]
      .map((r) => ({
        r,
        dist: r.finishTime !== null ? 0 : Math.round(Math.hypot(gp.x - r.x, gp.z - r.z))
      }))
      .sort((a, b) => {
        if (a.r.finishTime !== null && b.r.finishTime !== null) return a.r.finishTime - b.r.finishTime;
        if (a.r.finishTime !== null) return -1;
        if (b.r.finishTime !== null) return 1;
        return a.dist - b.dist;
      });

    const rank = ranked.findIndex((x) => x.r.isPlayer) + 1;
    const cid = state.course.id;
    let isRecord = false;
    if (rank === 1 && state.player.finishTime !== null) {
      if (!state.bestTimes[cid] || state.player.finishTime < state.bestTimes[cid]) {
        state.bestTimes[cid] = state.player.finishTime;
        saveBest();
        isRecord = true;
      }
      playTone(523, 0.12, 'triangle', 0.12);
      setTimeout(() => playTone(659, 0.12, 'triangle', 0.12), 110);
      setTimeout(() => playTone(784, 0.25, 'triangle', 0.12), 220);
    }

    document.getElementById('res-trophy').textContent = rank === 1 ? '🏆' : rank === 2 ? '🥈' : '🥉';
    document.getElementById('res-title').textContent = rank === 1 ? '1위 골목길 챔피언!' : `${rank}위 완주!`;
    document.getElementById('res-subtitle').textContent = `${state.course.name} · ${formatTime(state.player.finishTime || state.elapsedSec)} · 지름길 ${state.shortcutsUsed}회 통과${isRecord ? ' · 🎉 신기록!' : ''}`;

    document.getElementById('res-podium').innerHTML = ranked
      .map(
        (item, idx) => `
      <div class="flex items-center justify-between px-3.5 py-2.5 rounded-xl border ${item.r.isPlayer ? 'bg-blue-500/20 border-blue-400' : 'bg-slate-900 border-slate-800'}">
        <div class="flex items-center gap-2">
          <span class="font-mono-num text-sm font-black ${idx === 0 ? 'text-amber-400' : 'text-slate-400'}">${idx + 1}위</span>
          <span>${item.r.emoji}</span>
          <span class="text-xs font-extrabold text-white">${item.r.name}</span>
        </div>
        <span class="font-mono-num text-xs font-black ${item.r.finishTime !== null ? 'text-emerald-400' : 'text-slate-400'}">
          ${item.r.finishTime !== null ? formatTime(item.r.finishTime) : `남은 ${item.dist}m`}
        </span>
      </div>`
      )
      .join('');

    document.getElementById('result-modal')?.classList.remove('hidden');
  }

  function gameLoop(nowMs) {
    if (!state.running) return;
    const dt = Math.min(0.06, (nowMs - state.lastMs) / 1000);
    state.lastMs = nowMs;
    state.elapsedSec = (nowMs - state.startTimeMs) / 1000;

    const p = state.player;
    const k = state.keys;
    const t = state.touchInput;

    // 1. Player Steering & Running Physics
    const turnSpeed = 2.65;
    if (k['KeyA'] || k['ArrowLeft'] || t.left) p.yaw += turnSpeed * dt;
    if (k['KeyD'] || k['ArrowRight'] || t.right) p.yaw -= turnSpeed * dt;

    const moveFwd = (k['KeyW'] || k['ArrowUp'] || t.up ? 1 : 0) - (k['KeyS'] || k['ArrowDown'] || t.down ? 0.65 : 0);
    const wantsDash = (k['ShiftLeft'] || k['ShiftRight'] || t.dash) && moveFwd > 0 && p.stamina > 2;

    if (wantsDash) {
      p.stamina = Math.max(0, p.stamina - 34 * dt);
    } else {
      p.stamina = Math.min(100, p.stamina + 15 * dt);
    }

    if (p.slowTimer > 0) p.slowTimer = Math.max(0, p.slowTimer - dt);

    const baseSpd = 10.6;
    const speedMult = (wantsDash ? 1.58 : 1.0) * (p.slowTimer > 0 ? 0.52 : 1.0);
    const targetSpd = moveFwd * baseSpd * speedMult;
    p.speed += (targetSpd - p.speed) * Math.min(1, dt * 11);

    // Wall-sliding collision (separate X and Z axes so player glides along narrow alleys!)
    const dx = Math.sin(p.yaw) * p.speed * dt;
    const dz = Math.cos(p.yaw) * p.speed * dt;
    if (isPositionClear(p.x + dx, p.z)) p.x += dx;
    if (isPositionClear(p.x, p.z + dz)) p.z += dz;

    // Jump gravity
    if (p.y > 0 || p.vy !== 0) {
      p.vy -= 26 * dt;
      p.y += p.vy * dt;
      if (p.y <= 0) {
        p.y = 0;
        p.vy = 0;
      }
    }

    p.mesh.position.set(p.x, p.y, p.z);
    p.mesh.rotation.y = p.yaw;
    animateRunner(p.mesh, Math.abs(p.speed), dt, p.y > 0.15);

    // Sprint FOV kick for exhilarating speed feel
    const targetFov = wantsDash ? 74 : 64;
    state.camera.fov += (targetFov - state.camera.fov) * Math.min(1, dt * 8);
    state.camera.updateProjectionMatrix();

    // 2. Shortcut Detection, Obstacles & Pickups
    state.world.shortcuts.forEach((sc) => {
      if (!sc.discovered && Math.hypot(p.x - sc.x, p.z - sc.z) < 2.8) {
        sc.discovered = true;
        state.shortcutsUsed++;
        p.stamina = Math.min(100, p.stamina + 12);
        playTone(880, 0.12, 'triangle', 0.1);
        setTimeout(() => playTone(1174, 0.15, 'triangle', 0.1), 80);
        showToast('⚡ 비밀 지름길 돌파! 스태미나 +12% 보너스!');
      }
    });

    state.world.obstacles.forEach((obs) => {
      if (obs.hitCooldown > 0) obs.hitCooldown -= dt;
      const dist = Math.hypot(p.x - obs.x, p.z - obs.z);
      if (dist < obs.radius && obs.hitCooldown <= 0) {
        if (p.y > 0.72) {
          obs.hitCooldown = 1.5;
          p.stamina = Math.min(100, p.stamina + 10);
          playTone(740, 0.08, 'sine', 0.07);
          showToast('🔥 장애물 점프 회피! (+10% 스태미나)');
        } else {
          obs.hitCooldown = 1.4;
          p.slowTimer = 1.1;
          playTone(180, 0.15, 'sawtooth', 0.08);
          showToast('💥 골목 장애물 충돌! Space로 뛰어넘으세요!');
        }
      }
    });

    state.world.pickups.forEach((pk) => {
      if (pk.active) {
        pk.mesh.rotation.y += dt * 2.5;
        pk.mesh.position.y = 1.1 + Math.sin(nowMs * 0.005) * 0.18;
        if (Math.hypot(p.x - pk.x, p.z - pk.z) < 1.8) {
          pk.active = false;
          pk.mesh.visible = false;
          pk.respawnTimer = 14;
          p.stamina = Math.min(100, p.stamina + 30);
          playTone(980, 0.12, 'triangle', 0.09);
          showToast('🥤 편의점 이온음료 획득! 스태미나 +30%!');
        }
      } else {
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) {
          pk.active = true;
          pk.mesh.visible = true;
        }
      }
    });

    // Goal check for Player
    if (Math.hypot(p.x - state.world.goalPos.x, p.z - state.world.goalPos.z) < 3.4) {
      p.finishTime = state.elapsedSec;
      showResultModal();
      return;
    }

    // 3. Update 3D AI Rivals
    state.rivals.forEach((ai) => {
      if (ai.finishTime !== null) return;
      if (ai.stepIdx >= ai.path.length) {
        ai.finishTime = state.elapsedSec;
        showToast(`⚠️ ${ai.name}이(가) 먼저 골인했습니다!`);
        return;
      }
      const tgt = ai.path[ai.stepIdx];
      const adx = tgt.x - ai.x;
      const adz = tgt.z - ai.z;
      const d = Math.hypot(adx, adz);
      if (d < 0.8) {
        ai.stepIdx++;
      } else {
        const spd = ai.speed * (0.94 + Math.sin(nowMs * 0.002 + ai.stepIdx) * 0.08);
        ai.x += (adx / d) * spd * dt;
        ai.z += (adz / d) * spd * dt;
        ai.yaw = Math.atan2(adx, adz);
        ai.mesh.position.set(ai.x, 0, ai.z);
        ai.mesh.rotation.y = ai.yaw;
        animateRunner(ai.mesh, spd, dt, false);
      }
    });

    // Goal beam pulse
    if (state.world.beam) {
      state.world.beam.rotation.y += dt * 0.7;
    }

    updateCamera(Math.min(1, dt * 9));
    drawMinimap();
    updateHud();
    state.renderer.render(state.scene, state.camera);
    state.rafId = requestAnimationFrame(gameLoop);
  }

  function startCountdownAndRace() {
    document.getElementById('lobby-modal')?.classList.add('hidden');
    document.getElementById('result-modal')?.classList.add('hidden');
    loadCourse(state.courseIdx);

    const overlay = document.getElementById('countdown-overlay');
    const numEl = document.getElementById('countdown-num');
    overlay?.classList.remove('hidden');

    const seq = ['3', '2', '1', 'GO!'];
    let i = 0;
    const tick = () => {
      if (numEl) numEl.textContent = seq[i];
      playTone(i === 3 ? 880 : 440, i === 3 ? 0.22 : 0.1, 'triangle', 0.1);
      i++;
      if (i < seq.length) setTimeout(tick, 620);
      else {
        setTimeout(() => {
          overlay?.classList.add('hidden');
          state.running = true;
          state.startTimeMs = performance.now();
          state.lastMs = state.startTimeMs;
          state.rafId = requestAnimationFrame(gameLoop);
        }, 380);
      }
    };
    tick();
  }

  function renderLobbyCourses() {
    const list = document.getElementById('lobby-course-list');
    if (!list) return;
    list.innerHTML = window.SeoulWorld3D.COURSES.map((c, idx) => {
      const best = state.bestTimes[c.id];
      const active = idx === state.courseIdx;
      return `
        <button type="button" data-cidx="${idx}"
          class="text-left p-3.5 rounded-2xl border transition-all ${active ? 'bg-orange-500/15 border-orange-400 shadow-lg' : 'bg-slate-900 border-slate-800 hover:border-slate-600'}">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] font-extrabold text-orange-400">${c.district}</span>
            ${best ? `<span class="font-mono-num text-[10px] font-bold text-emerald-400">🏆 ${formatTime(best)}</span>` : ''}
          </div>
          <div class="text-sm font-black text-white mb-1">${c.name}</div>
          <p class="text-[11px] text-slate-400 leading-snug">${c.desc}</p>
        </button>`;
    }).join('');

    list.querySelectorAll('[data-cidx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.courseIdx = parseInt(btn.getAttribute('data-cidx'), 10);
        loadCourse(state.courseIdx);
        renderLobbyCourses();
      });
    });
  }

  function bindEvents() {
    document.getElementById('btn-start-race')?.addEventListener('click', startCountdownAndRace);
    document.getElementById('btn-retry-course')?.addEventListener('click', startCountdownAndRace);
    document.getElementById('btn-next-course')?.addEventListener('click', () => {
      state.courseIdx = (state.courseIdx + 1) % window.SeoulWorld3D.COURSES.length;
      startCountdownAndRace();
    });

    document.getElementById('btn-open-lobby')?.addEventListener('click', () => {
      state.running = false;
      cancelAnimationFrame(state.rafId);
      renderLobbyCourses();
      document.getElementById('lobby-modal')?.classList.remove('hidden');
    });

    document.getElementById('btn-sound')?.addEventListener('click', () => {
      state.soundOn = !state.soundOn;
      const icon = document.getElementById('icon-sound');
      if (icon) icon.setAttribute('data-lucide', state.soundOn ? 'volume-2' : 'volume-x');
      if (window.lucide) window.lucide.createIcons();
    });

    window.addEventListener('keydown', (e) => {
      state.keys[e.code] = true;
      if (e.code === 'Space') {
        e.preventDefault();
        triggerJump();
      }
    });
    window.addEventListener('keyup', (e) => {
      state.keys[e.code] = false;
    });

    // On-screen Touch & Mouse Hold Buttons
    const bindHold = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); state.touchInput[key] = true; el.classList.add('active'); });
      const off = () => { state.touchInput[key] = false; el.classList.remove('active'); };
      el.addEventListener('pointerup', off);
      el.addEventListener('pointerleave', off);
      el.addEventListener('pointercancel', off);
    };
    bindHold('ctrl-up', 'up');
    bindHold('ctrl-down', 'down');
    bindHold('ctrl-left', 'left');
    bindHold('ctrl-right', 'right');
    bindHold('btn-dash', 'dash');
    document.getElementById('btn-jump')?.addEventListener('pointerdown', (e) => { e.preventDefault(); triggerJump(); });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initThree();
    loadCourse(0);
    renderLobbyCourses();
    bindEvents();
    if (window.lucide) window.lucide.createIcons();
  });
})();
