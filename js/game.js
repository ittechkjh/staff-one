/**
 * 서울 골목길 레이스 (SEOUL ALLEY RUN) - 3D Photorealistic Satellite Edition (MapLibre GL JS)
 * Features:
 * - High-res real Seoul Aerial Satellite Photography (Esri World Imagery) + Place Labels
 * - 3D Tilted 58° Chase Camera with smooth directional bearing rotation (like 3D Navigation / GTA!)
 * - 1-click View Mode Switcher: 🛰 실사 3D / 🛰 실사 탑뷰 / 🗺 도로 지도 (OSM)
 * - Glowing WebGL GeoJSON paths for main roads, neighborhood alleys, and secret shortcuts
 * - 3 AI rivals with distinct personalities, stamina boost, alley events & Web Audio SFX
 */

(function () {
  const LS_BEST_KEY = 'seoul_alley_best_v1';

  const AI_PROFILES = [
    { id: 'ai_delivery', name: '배달의 고수', emoji: '🛵', color: '#f97316', baseSpeed: 40, shortcutPref: 0.62, mainPref: 1.12 },
    { id: 'ai_runner', name: '강남 러너', emoji: '⚡', color: '#06b6d4', baseSpeed: 42, shortcutPref: 1.15, mainPref: 0.78 },
    { id: 'ai_local', name: '동네 토박이', emoji: '🧭', color: '#a855f7', baseSpeed: 39, shortcutPref: 0.80, mainPref: 0.95 }
  ];

  const state = {
    map: null,
    mapReady: false,
    viewMode: 'sat3d', // 'sat3d' | 'sat2d' | 'osm'
    courseIdx: 0,
    course: null,
    adj: {},
    choiceMarkers: [],
    landmarkMarkers: [],
    racers: [],
    discoveredShortcuts: new Set(),
    totalShortcuts: 0,
    running: false,
    finished: false,
    startTimeMs: 0,
    elapsedSec: 0,
    boosting: false,
    followPlayer: true,
    targetBearing: 0,
    currentBearing: 0,
    soundOn: true,
    rafId: null,
    lastFrameMs: 0,
    bestTimes: loadBestTimes()
  };

  function loadBestTimes() {
    try {
      return JSON.parse(localStorage.getItem(LS_BEST_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function saveBestTimes() {
    try {
      localStorage.setItem(LS_BEST_KEY, JSON.stringify(state.bestTimes));
    } catch {}
  }

  // Web Audio Synth SFX
  let audioCtx = null;
  function playTone(freq, dur = 0.12, type = 'sine', vol = 0.08) {
    if (!state.soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(vol, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch {}
  }

  function showToast(msg) {
    const el = document.getElementById('event-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window.__raceToastTimer);
    window.__raceToastTimer = setTimeout(() => el.classList.remove('show'), 2500);
  }

  function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Compass bearing (0 = North, 90 = East, 180 = South, 270 = West)
  function computeBearing(lat1, lng1, lat2, lng2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const toDeg = (r) => (r * 180) / Math.PI;
    const dLng = toRad(lng2 - lng1);
    const y = Math.sin(dLng) * Math.cos(toRad(lat2));
    const x =
      Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
      Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  function lerpAngle(cur, target, alpha) {
    let diff = ((target - cur + 540) % 360) - 180;
    return (cur + diff * alpha + 360) % 360;
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const d = Math.floor((sec % 1) * 10);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
  }

  function buildGraph(course) {
    const adj = {};
    Object.keys(course.nodes).forEach((id) => { adj[id] = []; });
    let shortcutCount = 0;

    course.edges.forEach((e, idx) => {
      const a = course.nodes[e.from];
      const b = course.nodes[e.to];
      if (!a || !b) return;
      const dist = Math.round(haversineMeters(a.lat, a.lng, b.lat, b.lng));
      const edgeKey = `edge_${idx}`;
      if (e.type === 'shortcut') shortcutCount++;

      const baseInfo = {
        key: edgeKey,
        type: e.type,
        label: e.label,
        dist,
        staminaCost: e.staminaCost || 0,
        speedMult: e.speedMult || (e.type === 'main' ? 1.08 : 0.96)
      };
      adj[e.from].push({ ...baseInfo, to: e.to });
      adj[e.to].push({ ...baseInfo, to: e.from });
    });

    state.adj = adj;
    state.totalShortcuts = shortcutCount;
  }

  function computeAiPath(startId, goalId, profile) {
    const dist = {};
    const prev = {};
    const visited = new Set();
    Object.keys(state.course.nodes).forEach((id) => { dist[id] = Infinity; });
    dist[startId] = 0;

    while (true) {
      let u = null;
      let best = Infinity;
      for (const id of Object.keys(dist)) {
        if (!visited.has(id) && dist[id] < best) {
          best = dist[id];
          u = id;
        }
      }
      if (!u || u === goalId) break;
      visited.add(u);

      for (const edge of state.adj[u] || []) {
        let mult = 1.0;
        if (edge.type === 'shortcut') mult = profile.shortcutPref;
        else if (edge.type === 'main') mult = profile.mainPref;
        const weight = (edge.dist / edge.speedMult) * mult * (0.94 + Math.random() * 0.14);
        if (dist[u] + weight < dist[edge.to]) {
          dist[edge.to] = dist[u] + weight;
          prev[edge.to] = { from: u, edge };
        }
      }
    }

    const path = [];
    let cur = goalId;
    while (prev[cur]) {
      path.unshift(prev[cur].edge);
      cur = prev[cur].from;
    }
    return path;
  }

  function buildRoutesGeoJson() {
    if (!state.course) return { type: 'FeatureCollection', features: [] };
    const features = state.course.edges.map((e, i) => {
      const a = state.course.nodes[e.from];
      const b = state.course.nodes[e.to];
      const key = `edge_${i}`;
      const discovered = e.type === 'shortcut' && state.discoveredShortcuts.has(key);
      return {
        type: 'Feature',
        properties: {
          key,
          roadType: e.type,
          discovered: discovered ? 1 : 0
        },
        geometry: {
          type: 'LineString',
          coordinates: [
            [a.lng, a.lat],
            [b.lng, b.lat]
          ]
        }
      };
    });
    return { type: 'FeatureCollection', features };
  }

  function refreshRouteSource() {
    if (!state.mapReady || !state.map) return;
    const src = state.map.getSource('seoul-routes');
    if (src) src.setData(buildRoutesGeoJson());
  }

  function applyViewMode(mode) {
    state.viewMode = mode;
    document.querySelectorAll('#view-mode-bar [data-vmode]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-vmode') === mode);
    });
    if (!state.mapReady || !state.map) return;

    const showSat = mode === 'sat3d' || mode === 'sat2d';
    state.map.setLayoutProperty('layer-esri-sat', 'visibility', showSat ? 'visible' : 'none');
    state.map.setLayoutProperty('layer-esri-labels', 'visibility', showSat ? 'visible' : 'none');
    state.map.setLayoutProperty('layer-osm', 'visibility', mode === 'osm' ? 'visible' : 'none');

    if (mode === 'sat3d') {
      state.map.easeTo({ pitch: 58, zoom: 17.4, bearing: state.currentBearing, duration: 550 });
    } else if (mode === 'sat2d') {
      state.map.easeTo({ pitch: 0, zoom: 16.4, bearing: 0, duration: 500 });
    } else {
      state.map.easeTo({ pitch: 0, zoom: 16.0, bearing: 0, duration: 500 });
    }
  }

  function initMap() {
    const startCourse = window.SEOUL_COURSES[0];
    state.map = new maplibregl.Map({
      container: 'map',
      center: [startCourse.center[1], startCourse.center[0]],
      zoom: 17.2,
      pitch: 58,
      bearing: 0,
      maxPitch: 68,
      antialias: true,
      style: {
        version: 8,
        sources: {
          'esri-sat': {
            type: 'raster',
            tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
            tileSize: 256,
            maxzoom: 19,
            attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics'
          },
          'esri-labels': {
            type: 'raster',
            tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'],
            tileSize: 256,
            maxzoom: 19
          },
          'osm-map': {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            maxzoom: 19,
            attribution: '&copy; OpenStreetMap contributors'
          },
          'seoul-routes': {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] }
          }
        },
        layers: [
          { id: 'layer-esri-sat', type: 'raster', source: 'esri-sat', layout: { visibility: 'visible' } },
          { id: 'layer-esri-labels', type: 'raster', source: 'esri-labels', layout: { visibility: 'visible' } },
          { id: 'layer-osm', type: 'raster', source: 'osm-map', layout: { visibility: 'none' } },
          // Neon Main Roads
          {
            id: 'route-main',
            type: 'line',
            source: 'seoul-routes',
            filter: ['==', ['get', 'roadType'], 'main'],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#38bdf8', 'line-width': 7, 'line-opacity': 0.55 }
          },
          // Neighborhood Alleys
          {
            id: 'route-alley',
            type: 'line',
            source: 'seoul-routes',
            filter: ['==', ['get', 'roadType'], 'alley'],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#fde047', 'line-width': 5.5, 'line-opacity': 0.78 }
          },
          // Hidden Secret Shortcuts (subtle dotted)
          {
            id: 'route-shortcut-hidden',
            type: 'line',
            source: 'seoul-routes',
            filter: ['all', ['==', ['get', 'roadType'], 'shortcut'], ['==', ['get', 'discovered'], 0]],
            layout: { 'line-cap': 'round' },
            paint: { 'line-color': '#fb923c', 'line-width': 4, 'line-opacity': 0.45, 'line-dasharray': [2, 2.5] }
          },
          // Discovered Secret Shortcuts (bright glowing orange-rose)
          {
            id: 'route-shortcut-found',
            type: 'line',
            source: 'seoul-routes',
            filter: ['all', ['==', ['get', 'roadType'], 'shortcut'], ['==', ['get', 'discovered'], 1]],
            layout: { 'line-cap': 'round' },
            paint: { 'line-color': '#f97316', 'line-width': 7.5, 'line-opacity': 0.96, 'line-dasharray': [2.5, 1.5] }
          }
        ]
      }
    });

    state.map.on('load', () => {
      state.mapReady = true;
      loadCourse(state.courseIdx);
      applyViewMode(state.viewMode);
    });

    state.map.on('dragstart', () => {
      state.followPlayer = false;
    });
  }

  function clearMarkers() {
    state.choiceMarkers.forEach((m) => m.remove());
    state.choiceMarkers = [];
    state.landmarkMarkers.forEach((m) => m.remove());
    state.landmarkMarkers = [];
    state.racers.forEach((r) => {
      if (r.marker) r.marker.remove();
    });
    state.racers = [];
  }

  function createHtmlMarker(lng, lat, html, onClick = null) {
    const el = document.createElement('div');
    el.innerHTML = html;
    const node = el.firstElementChild;
    if (onClick) {
      node.addEventListener('click', (e) => {
        e.stopPropagation();
        onClick();
      });
    }
    return new maplibregl.Marker({ element: node, anchor: 'center' }).setLngLat([lng, lat]).addTo(state.map);
  }

  function loadCourse(idx) {
    state.courseIdx = idx;
    state.course = window.SEOUL_COURSES[idx];
    state.discoveredShortcuts = new Set();
    state.running = false;
    state.finished = false;
    state.elapsedSec = 0;
    state.boosting = false;
    state.followPlayer = true;
    cancelAnimationFrame(state.rafId);

    buildGraph(state.course);
    clearMarkers();

    const sNode = state.course.nodes[state.course.startNode];
    const gNode = state.course.nodes[state.course.goalNode];
    state.targetBearing = computeBearing(sNode.lat, sNode.lng, gNode.lat, gNode.lng);
    state.currentBearing = state.viewMode === 'sat3d' ? state.targetBearing : 0;

    if (state.mapReady) {
      refreshRouteSource();
      state.map.jumpTo({
        center: [sNode.lng, sNode.lat],
        zoom: state.viewMode === 'sat3d' ? 17.4 : 16.2,
        pitch: state.viewMode === 'sat3d' ? 58 : 0,
        bearing: state.currentBearing
      });
    }

    // Start & Goal Landmarks
    state.landmarkMarkers.push(
      createHtmlMarker(sNode.lng, sNode.lat, `<div class="landmark-pin landmark-start" style="margin-bottom:46px">🚩 출발 · ${sNode.name}</div>`),
      createHtmlMarker(gNode.lng, gNode.lat, `<div class="landmark-pin landmark-goal" style="margin-bottom:46px">🏁 목표 · ${gNode.name}</div>`)
    );

    const makeRacer = (r) =>
      createHtmlMarker(
        r.lng,
        r.lat,
        `<div class="racer-pin">
          <div class="racer-avatar" id="avatar-${r.id}" style="background:${r.color}">${r.emoji}</div>
          <div class="racer-tag">${r.name}</div>
        </div>`
      );

    const player = {
      id: 'player',
      name: '나 (플레이어)',
      emoji: '🏃',
      color: '#2563eb',
      isPlayer: true,
      baseSpeed: 42,
      currentNode: state.course.startNode,
      targetEdge: null,
      progress: 0,
      lat: sNode.lat,
      lng: sNode.lng,
      stamina: 100,
      shortcutsUsed: 0,
      finishTime: null
    };
    player.marker = makeRacer(player);
    state.racers.push(player);

    AI_PROFILES.forEach((prof, i) => {
      const ai = {
        id: prof.id,
        name: prof.name,
        emoji: prof.emoji,
        color: prof.color,
        isPlayer: false,
        baseSpeed: prof.baseSpeed,
        currentNode: state.course.startNode,
        targetEdge: null,
        progress: 0,
        lat: sNode.lat + (i - 1) * 0.00004,
        lng: sNode.lng + (i - 1) * 0.00004,
        aiPath: computeAiPath(state.course.startNode, state.course.goalNode, prof),
        aiStep: 0,
        shortcutsUsed: 0,
        finishTime: null
      };
      ai.marker = makeRacer(ai);
      state.racers.push(ai);
    });

    document.getElementById('hud-course-name').textContent = state.course.name;
    document.getElementById('hud-district').textContent = state.course.district;
    document.getElementById('hud-timer').textContent = '00:00.0';
    document.getElementById('hud-shortcuts').textContent = `0 / ${state.totalShortcuts}`;
    document.getElementById('hud-current-loc').textContent = `현재 위치: ${sNode.name}`;
    updateHud();
  }

  function revealAdjacentShortcuts(nodeId) {
    const edges = state.adj[nodeId] || [];
    let newlyFound = null;
    edges.forEach((e) => {
      if (e.type === 'shortcut' && !state.discoveredShortcuts.has(e.key)) {
        state.discoveredShortcuts.add(e.key);
        newlyFound = e;
      }
    });
    if (newlyFound) {
      refreshRouteSource();
      playTone(880, 0.14, 'triangle', 0.1);
      setTimeout(() => playTone(1174, 0.16, 'triangle', 0.1), 90);
      showToast(`비밀 지름길 발견! ${newlyFound.label} (${newlyFound.dist}m)`);
    }
  }

  function getPlayerChoices() {
    const player = state.racers[0];
    if (!player || player.targetEdge || player.finishTime !== null) return [];
    const edges = state.adj[player.currentNode] || [];
    const goal = state.course.nodes[state.course.goalNode];
    return [...edges].sort((a, b) => {
      if (a.to === state.course.goalNode) return -1;
      if (b.to === state.course.goalNode) return 1;
      const na = state.course.nodes[a.to];
      const nb = state.course.nodes[b.to];
      return haversineMeters(na.lat, na.lng, goal.lat, goal.lng) - haversineMeters(nb.lat, nb.lng, goal.lat, goal.lng);
    });
  }

  function clearChoicePins() {
    state.choiceMarkers.forEach((m) => m.remove());
    state.choiceMarkers = [];
    const bot = document.getElementById('bottom-choices');
    if (bot) bot.innerHTML = '';
  }

  function renderPlayerChoices() {
    clearChoicePins();
    if (!state.running || state.finished) return;
    const choices = getPlayerChoices();
    const bot = document.getElementById('bottom-choices');

    choices.forEach((edge, idx) => {
      const targetNode = state.course.nodes[edge.to];
      const isGoal = edge.to === state.course.goalNode;
      const isSc = edge.type === 'shortcut';
      const pillClass = isGoal ? 'goal' : isSc ? 'shortcut' : '';
      const shortName = targetNode.name.replace(' (GOAL)', '');

      const m = createHtmlMarker(
        targetNode.lng,
        targetNode.lat,
        `<div class="choice-pin">
          <div class="choice-pill ${pillClass}">
            <span>[${idx + 1}]</span>
            <span>${isSc ? '⚡ ' : isGoal ? '🏁 ' : ''}${shortName}</span>
            <span class="opacity-85">${edge.dist}m</span>
          </div>
        </div>`,
        () => choosePlayerEdge(edge)
      );
      state.choiceMarkers.push(m);

      if (bot) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `px-3 py-2 rounded-xl text-xs font-extrabold text-white border transition-transform active:scale-95 flex items-center gap-1.5 shadow-lg ${
          isGoal
            ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-300'
            : isSc
            ? 'bg-gradient-to-r from-orange-500 to-rose-600 hover:from-orange-400 hover:to-rose-500 border-amber-300'
            : 'bg-slate-900/95 hover:bg-blue-600 border-slate-600'
        }`;
        btn.innerHTML = `<span class="font-mono-num px-1.5 py-0.5 rounded bg-black/30 text-[10px]">${idx + 1}</span>
          <span>${isSc ? '⚡ ' : isGoal ? '🏁 ' : ''}${shortName}</span>
          <span class="font-mono-num text-[10px] opacity-85">${edge.dist}m${isSc ? ` · 체력-${edge.staminaCost}` : ''}</span>`;
        btn.addEventListener('click', () => choosePlayerEdge(edge));
        bot.appendChild(btn);
      }
    });
  }

  function choosePlayerEdge(edge) {
    const player = state.racers[0];
    if (!state.running || !player || player.targetEdge || player.finishTime !== null) return;

    if (edge.type === 'shortcut') {
      if (player.stamina < edge.staminaCost) {
        playTone(220, 0.14, 'sawtooth', 0.08);
        showToast(`스태미나 부족! (${edge.staminaCost}% 필요 · 잠시 숨 고르기 후 진입 가능)`);
        return;
      }
      player.stamina = Math.max(0, player.stamina - edge.staminaCost);
      player.shortcutsUsed++;
      playTone(660, 0.1, 'triangle', 0.09);
      showToast(`${edge.label} 돌파 중!`);
    } else {
      playTone(440, 0.06, 'sine', 0.05);
    }

    const fromNode = state.course.nodes[player.currentNode];
    const toNode = state.course.nodes[edge.to];
    state.targetBearing = computeBearing(fromNode.lat, fromNode.lng, toNode.lat, toNode.lng);

    player.targetEdge = edge;
    player.progress = 0;
    clearChoicePins();
  }

  // Screen-relative WASD/Arrows steering (automatically accounts for 3D camera bearing!)
  function chooseByDirection(screenUp, screenRight) {
    const player = state.racers[0];
    const choices = getPlayerChoices();
    if (!player || choices.length === 0) return;

    const bearingRad = ((state.viewMode === 'sat3d' ? state.currentBearing : 0) * Math.PI) / 180;
    // Rotate screen vector into world (North=dLat, East=dLng)
    const dLat = screenUp * Math.cos(bearingRad) - screenRight * Math.sin(bearingRad);
    const dLng = screenUp * Math.sin(bearingRad) + screenRight * Math.cos(bearingRad);

    const cur = state.course.nodes[player.currentNode];
    let bestEdge = null;
    let bestDot = -Infinity;

    choices.forEach((edge) => {
      const nxt = state.course.nodes[edge.to];
      const vy = nxt.lat - cur.lat;
      const vx = nxt.lng - cur.lng;
      const mag = Math.hypot(vx, vy) || 1;
      const dot = (vy / mag) * dLat + (vx / mag) * dLng;
      if (dot > bestDot) {
        bestDot = dot;
        bestEdge = edge;
      }
    });
    if (bestEdge && bestDot > 0.25) choosePlayerEdge(bestEdge);
  }

  function updateHud() {
    const goal = state.course.nodes[state.course.goalNode];
    const ranked = [...state.racers]
      .map((r) => ({
        r,
        rem: r.finishTime !== null ? 0 : Math.round(haversineMeters(r.lat, r.lng, goal.lat, goal.lng))
      }))
      .sort((a, b) => {
        if (a.r.finishTime !== null && b.r.finishTime !== null) return a.r.finishTime - b.r.finishTime;
        if (a.r.finishTime !== null) return -1;
        if (b.r.finishTime !== null) return 1;
        return a.rem - b.rem;
      });

    const standEl = document.getElementById('hud-standings');
    if (standEl) {
      standEl.innerHTML = ranked
        .map(
          (item, i) => `
        <div class="flex items-center justify-between gap-2 px-2 py-1 rounded-lg ${item.r.isPlayer ? 'bg-blue-500/25 border border-blue-400/50' : ''}">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="font-mono-num text-[11px] font-black ${i === 0 ? 'text-amber-400' : 'text-slate-400'}">${i + 1}위</span>
            <span>${item.r.emoji}</span>
            <span class="font-bold truncate ${item.r.isPlayer ? 'text-white' : 'text-slate-300'}">${item.r.name}</span>
          </div>
          <span class="font-mono-num text-[11px] font-extrabold ${item.r.finishTime !== null ? 'text-emerald-400' : 'text-slate-300'} whitespace-nowrap">
            ${item.r.finishTime !== null ? formatTime(item.r.finishTime) : `${item.rem}m`}
          </span>
        </div>
      `
        )
        .join('');
    }

    const player = state.racers[0];
    if (player) {
      const pRem = player.finishTime !== null ? 0 : Math.round(haversineMeters(player.lat, player.lng, goal.lat, goal.lng));
      document.getElementById('hud-timer').textContent = formatTime(state.elapsedSec);
      document.getElementById('hud-dist').textContent = `${pRem} m`;
      document.getElementById('hud-shortcuts').textContent = `${state.discoveredShortcuts.size} / ${state.totalShortcuts}`;
      document.getElementById('hud-stamina-text').textContent = `${Math.round(player.stamina)}%`;
      document.getElementById('hud-stamina-bar').style.width = `${player.stamina}%`;
      const mob = document.getElementById('hud-mobile-stats');
      if (mob) mob.textContent = `${formatTime(state.elapsedSec)} · ${pRem}m`;
    }
  }

  function showResultModal() {
    state.running = false;
    state.finished = true;
    clearChoicePins();

    const goal = state.course.nodes[state.course.goalNode];
    const ranked = [...state.racers]
      .map((r) => ({
        r,
        rem: r.finishTime !== null ? 0 : Math.round(haversineMeters(r.lat, r.lng, goal.lat, goal.lng))
      }))
      .sort((a, b) => {
        if (a.r.finishTime !== null && b.r.finishTime !== null) return a.r.finishTime - b.r.finishTime;
        if (a.r.finishTime !== null) return -1;
        if (b.r.finishTime !== null) return 1;
        return a.rem - b.rem;
      });

    const playerRank = ranked.findIndex((x) => x.r.isPlayer) + 1;
    const player = state.racers[0];
    const cid = state.course.id;
    let newRecord = false;
    if (playerRank === 1 && player.finishTime !== null) {
      if (!state.bestTimes[cid] || player.finishTime < state.bestTimes[cid]) {
        state.bestTimes[cid] = player.finishTime;
        saveBestTimes();
        newRecord = true;
      }
      playTone(523, 0.12, 'triangle', 0.12);
      setTimeout(() => playTone(659, 0.12, 'triangle', 0.12), 110);
      setTimeout(() => playTone(784, 0.25, 'triangle', 0.12), 220);
    }

    document.getElementById('res-trophy').textContent = playerRank === 1 ? '🏆' : playerRank === 2 ? '🥈' : '🥉';
    document.getElementById('res-title').textContent = playerRank === 1 ? '1위 서울 골목길 제패!' : `${playerRank}위 완주!`;
    document.getElementById('res-subtitle').textContent = `${state.course.name} · 완주 ${formatTime(player.finishTime || state.elapsedSec)} · 지름길 ${player.shortcutsUsed}회 활용${newRecord ? ' · 🎉 신기록 달성!' : ''}`;

    document.getElementById('res-podium').innerHTML = ranked
      .map(
        (item, idx) => `
      <div class="flex items-center justify-between px-3.5 py-2.5 rounded-xl border ${item.r.isPlayer ? 'bg-blue-500/20 border-blue-400' : 'bg-slate-900 border-slate-800'}">
        <div class="flex items-center gap-2">
          <span class="font-mono-num text-sm font-black ${idx === 0 ? 'text-amber-400' : 'text-slate-400'}">${idx + 1}위</span>
          <span class="text-base">${item.r.emoji}</span>
          <div>
            <div class="text-xs font-extrabold text-white">${item.r.name}</div>
            <div class="text-[10px] text-slate-400">지름길 ${item.r.shortcutsUsed}회 사용</div>
          </div>
        </div>
        <span class="font-mono-num text-xs font-black ${item.r.finishTime !== null ? 'text-emerald-400' : 'text-slate-400'}">
          ${item.r.finishTime !== null ? formatTime(item.r.finishTime) : `남은 ${item.rem}m`}
        </span>
      </div>
    `
      )
      .join('');

    document.getElementById('result-modal')?.classList.remove('hidden');
  }

  function gameLoop(nowMs) {
    if (!state.running) return;
    const dt = Math.min(0.1, (nowMs - state.lastFrameMs) / 1000);
    state.lastFrameMs = nowMs;
    state.elapsedSec = (nowMs - state.startTimeMs) / 1000;

    const player = state.racers[0];

    const isBoostActive = state.boosting && player.targetEdge && player.stamina > 2;
    if (isBoostActive) {
      player.stamina = Math.max(0, player.stamina - 36 * dt);
    } else {
      player.stamina = Math.min(100, player.stamina + 16 * dt);
    }
    document.getElementById('avatar-player')?.classList.toggle('boosting', isBoostActive);

    state.racers.forEach((r) => {
      if (r.finishTime !== null) return;

      if (!r.isPlayer && !r.targetEdge) {
        if (r.aiStep < r.aiPath.length) {
          r.targetEdge = r.aiPath[r.aiStep++];
          r.progress = 0;
          if (r.targetEdge.type === 'shortcut') r.shortcutsUsed++;
        } else {
          r.finishTime = state.elapsedSec;
          return;
        }
      }

      if (!r.targetEdge) return;

      const fromNode = state.course.nodes[r.currentNode];
      const toNode = state.course.nodes[r.targetEdge.to];
      let speed = r.baseSpeed * r.targetEdge.speedMult;
      if (r.isPlayer && isBoostActive) speed *= 1.65;

      const stepDist = speed * dt;
      r.progress += stepDist / Math.max(10, r.targetEdge.dist);

      if (r.progress >= 1) {
        r.currentNode = r.targetEdge.to;
        r.lat = toNode.lat;
        r.lng = toNode.lng;
        r.targetEdge = null;
        r.progress = 0;

        if (r.isPlayer) {
          document.getElementById('hud-current-loc').textContent = `현재 위치: ${toNode.name}`;
          revealAdjacentShortcuts(r.currentNode);

          if (r.currentNode !== state.course.goalNode && Math.random() < 0.28) {
            r.stamina = Math.min(100, r.stamina + 22);
            showToast('🥤 동네 편의점 발견! 스태미나 +22% 회복!');
          }

          if (r.currentNode === state.course.goalNode) {
            r.finishTime = state.elapsedSec;
            showResultModal();
            return;
          } else {
            renderPlayerChoices();
          }
        } else if (r.currentNode === state.course.goalNode) {
          r.finishTime = state.elapsedSec;
          showToast(`⚠️ ${r.name}이(가) 먼저 목표 지점에 도착했습니다!`);
        }
      } else {
        r.lat = fromNode.lat + (toNode.lat - fromNode.lat) * r.progress;
        r.lng = fromNode.lng + (toNode.lng - fromNode.lng) * r.progress;
      }

      r.marker.setLngLat([r.lng, r.lat]);
    });

    // Smooth 3D Chase Camera following Player & rotating toward running direction
    if (state.followPlayer && player && state.mapReady) {
      if (state.viewMode === 'sat3d') {
        state.currentBearing = lerpAngle(state.currentBearing, state.targetBearing, Math.min(1, dt * 3.2));
        state.map.jumpTo({
          center: [player.lng, player.lat],
          bearing: state.currentBearing,
          pitch: 58
        });
      } else {
        state.map.setCenter([player.lng, player.lat]);
      }
    }

    updateHud();
    if (state.running) {
      state.rafId = requestAnimationFrame(gameLoop);
    }
  }

  function startCountdownAndRace() {
    document.getElementById('lobby-modal')?.classList.add('hidden');
    document.getElementById('result-modal')?.classList.add('hidden');
    loadCourse(state.courseIdx);

    const overlay = document.getElementById('countdown-overlay');
    const numEl = document.getElementById('countdown-num');
    overlay?.classList.remove('hidden');

    const seq = ['3', '2', '1', 'GO!'];
    let idx = 0;

    const tick = () => {
      if (numEl) numEl.textContent = seq[idx];
      playTone(idx === 3 ? 880 : 440, idx === 3 ? 0.22 : 0.1, 'triangle', 0.1);
      idx++;
      if (idx < seq.length) {
        setTimeout(tick, 650);
      } else {
        setTimeout(() => {
          overlay?.classList.add('hidden');
          state.running = true;
          state.startTimeMs = performance.now();
          state.lastFrameMs = state.startTimeMs;
          revealAdjacentShortcuts(state.course.startNode);
          renderPlayerChoices();
          state.rafId = requestAnimationFrame(gameLoop);
        }, 420);
      }
    };
    tick();
  }

  function renderLobbyCourses() {
    const list = document.getElementById('lobby-course-list');
    if (!list) return;
    list.innerHTML = window.SEOUL_COURSES.map((c, idx) => {
      const best = state.bestTimes[c.id];
      const active = idx === state.courseIdx;
      return `
        <button type="button" data-cidx="${idx}"
          class="text-left p-3.5 rounded-2xl border transition-all ${active ? 'bg-orange-500/15 border-orange-400 shadow-lg shadow-orange-500/10' : 'bg-slate-900 border-slate-800 hover:border-slate-600'}">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] font-extrabold text-orange-400">${c.district}</span>
            ${best ? `<span class="font-mono-num text-[10px] font-bold text-emerald-400">🏆 ${formatTime(best)}</span>` : ''}
          </div>
          <div class="text-sm font-black text-white mb-1">${c.name}</div>
          <div class="text-[10px] font-bold text-amber-300 mb-1.5">${c.difficulty}</div>
          <p class="text-[11px] text-slate-400 leading-snug line-clamp-3">${c.description}</p>
        </button>
      `;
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

    document.querySelectorAll('#view-mode-bar [data-vmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyViewMode(btn.getAttribute('data-vmode'));
      });
    });

    document.getElementById('btn-open-lobby')?.addEventListener('click', () => {
      state.running = false;
      cancelAnimationFrame(state.rafId);
      renderLobbyCourses();
      document.getElementById('lobby-modal')?.classList.remove('hidden');
    });

    document.getElementById('btn-retry-course')?.addEventListener('click', startCountdownAndRace);

    document.getElementById('btn-next-course')?.addEventListener('click', () => {
      state.courseIdx = (state.courseIdx + 1) % window.SEOUL_COURSES.length;
      startCountdownAndRace();
    });

    document.getElementById('btn-center-me')?.addEventListener('click', () => {
      state.followPlayer = true;
      const p = state.racers[0];
      if (p && state.mapReady) state.map.easeTo({ center: [p.lng, p.lat], duration: 300 });
      showToast('내 위치 3D 카메라 추적 ON');
    });

    document.getElementById('btn-sound')?.addEventListener('click', () => {
      state.soundOn = !state.soundOn;
      const icon = document.getElementById('icon-sound');
      if (icon) icon.setAttribute('data-lucide', state.soundOn ? 'volume-2' : 'volume-x');
      if (window.lucide) window.lucide.createIcons();
    });

    const boostBtn = document.getElementById('btn-boost');
    const setBoost = (on) => {
      state.boosting = on;
      boostBtn?.classList.toggle('active', on);
    };
    boostBtn?.addEventListener('pointerdown', () => setBoost(true));
    window.addEventListener('pointerup', () => setBoost(false));

    window.addEventListener('keydown', (e) => {
      if (!state.running) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setBoost(true);
        return;
      }
      if (['1', '2', '3', '4'].includes(e.key)) {
        const choices = getPlayerChoices();
        const edge = choices[parseInt(e.key, 10) - 1];
        if (edge) choosePlayerEdge(edge);
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') chooseByDirection(1, 0);
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') chooseByDirection(-1, 0);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') chooseByDirection(0, 1);
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') chooseByDirection(0, -1);
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') setBoost(false);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initMap();
    renderLobbyCourses();
    bindEvents();
    if (window.lucide) window.lucide.createIcons();
  });
})();
