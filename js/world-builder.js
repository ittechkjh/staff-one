/**
 * Seoul 3D Alley Maze World Builder (Three.js)
 * Builds realistic ground-level Korean neighborhood alleys:
 * - Multi-story brick & weathered concrete buildings forming real narrow alleys + wide main roads + secret shortcut archways
 * - Authentic Korean street props: AC outdoor units, overhead power lines, blue stools, A-frame signs (전자오락실, 사진관, 분식, 세탁소)
 * - Jumpable alley obstacles (cardboard boxes / stools) & glowing stamina drinks
 * - Animated 3D human runner characters (Player + 3 AI Rivals)
 */

window.SeoulWorld3D = (function () {
  // Cell size in 3D world meters
  const CELL = 7;

  /**
   * 3 Authentic Seoul Neighborhood Maze Maps (15 x 15 grid):
   * '#' = Multi-story Korean Building (solid)
   * '.' = Wide / Regular Neighborhood Alley
   * 'M' = Main Road (brighter, wider feel)
   * 'S' = Secret Shortcut Passage (narrow covered archway / stairs with glowing ⚡ 지름길 sign!)
   * 'P' = Start Alley Plaza
   * 'G' = Goal Plaza (with tall emerald sky-beam!)
   * 'O' = Jumpable Alley Obstacle (plastic stool / delivery boxes)
   * 'D' = Convenience Store Drink Pickup (+28% Stamina)
   */
  const COURSES = [
    {
      id: 'euljiro3d',
      name: '을지로·익선동 노포 골목',
      district: '서울 중구 · 오후 4시 노을',
      desc: '사진관·전자오락실 간판과 전깃줄이 얽힌 진짜 을지로 좁은 골목! 건물 사이 비밀 지름길(⚡)을 찾아 가장 먼저 골인하세요.',
      skyTop: 0xfb923c,
      skyFog: 0xd99b72,
      sunColor: 0xffd29d,
      grid: [
        '###############',
        '#M.M.M.M.M.M.G#',
        '#M###.###S###.#',
        '#M..O..#...D..#',
        '#M#.##.#.###.##',
        '#M#.#S...#..O.#',
        '#M#.#.##S##.#.#',
        '#M..D..#..D.#.#',
        '#M####.#.##.#.#',
        '#M.#...#S...#.#',
        '#M.#.##.###.#.#',
        '#M.O..D...O...#',
        '#M###S#####.#.#',
        '#P..........M.#',
        '###############'
      ]
    },
    {
      id: 'bukchon3d',
      name: '북촌·가회동 한옥 돌계단 골목',
      district: '서울 종로구 · 맑은 오후',
      desc: '붉은 벽돌과 한옥 담장이 이어진 미로 골목! 대로변으로 돌아가면 늦습니다. 담장 사이 비밀 지름길을 뚫어보세요!',
      skyTop: 0x60a5fa,
      skyFog: 0xcbd5e1,
      sunColor: 0xfff3d6,
      grid: [
        '###############',
        '#G..D..M.M.M.M#',
        '#.####.#.###.M#',
        '#..O...S...#.M#',
        '##.###.###.#.M#',
        '#D...#..O..#.M#',
        '#.##S#.###S#.M#',
        '#.#..#...#...M#',
        '#.#.####.#.##M#',
        '#...S..D.#..OM#',
        '###.##.###.##M#',
        '#..O...#...D.M#',
        '#.##.###S###.M#',
        '#P...........M#',
        '###############'
      ]
    },
    {
      id: 'yeonnam3d',
      name: '연남동·홍대 야경 미로 골목',
      district: '서울 마포구 · 네온 저녁',
      desc: '네온 간판이 켜진 연남동 저녁 골목길! 배달 박스 장애물을 점프로 넘고 시장 관통 지름길로 AI 라이벌을 제치세요.',
      skyTop: 0x1e293b,
      skyFog: 0x273449,
      sunColor: 0xfdba74,
      grid: [
        '###############',
        '#M.M.M.M.M.M.G#',
        '#M.###S###.##.#',
        '#M.D..O..#..D.#',
        '#M.##.##.#.##.#',
        '#M..#..S...#..#',
        '#M#.#.####S#.##',
        '#M#..O..#..D..#',
        '#M#####.#.###.#',
        '#M..D...S...#.#',
        '#M.##.#####.#.#',
        '#M.#..O...S...#',
        '#M.#.####.###.#',
        '#P..........M.#',
        '###############'
      ]
    }
  ];

  const SIGN_CATALOG = [
    { text: '사진관', sub: '증명·여권', bg: '#1e293b', fg: '#f8fafc' },
    { text: '전자오락실', sub: 'OPEN 24H', bg: '#fff7ed', fg: '#ea580c' },
    { text: '을지로분식', sub: '떡볶이·순대', bg: '#fef2f2', fg: '#dc2626' },
    { text: '행복세탁', sub: '드라이클리닝', bg: '#eff6ff', fg: '#2563eb' },
    { text: '동네슈퍼', sub: '아이스크림', bg: '#f0fdf4', fg: '#15803d' },
    { text: '만물철물', sub: '열쇠·공구', bg: '#fefce8', fg: '#a16207' },
    { text: '노포호프', sub: '생맥주', bg: '#1e1b4b', fg: '#facc15' }
  ];

  function gridToWorld(row, col) {
    return { x: col * CELL, z: row * CELL };
  }

  function worldToGrid(x, z) {
    return { row: Math.round(z / CELL), col: Math.round(x / CELL) };
  }

  function isWalkableCell(grid, r, c) {
    if (r < 0 || r >= grid.length || c < 0 || c >= grid[0].length) return false;
    return grid[r][c] !== '#';
  }

  // BFS shortest path on grid (with optional shortcut preference for AI personalities)
  function findGridPath(grid, startR, startC, goalR, goalC, shortcutWeight = 1.0, mainWeight = 1.0) {
    const H = grid.length;
    const W = grid[0].length;
    const dist = Array.from({ length: H }, () => Array(W).fill(Infinity));
    const prev = Array.from({ length: H }, () => Array(W).fill(null));
    const pq = [{ r: startR, c: startC, d: 0 }];
    dist[startR][startC] = 0;

    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

    while (pq.length > 0) {
      pq.sort((a, b) => a.d - b.d);
      const cur = pq.shift();
      if (cur.d > dist[cur.r][cur.c]) continue;
      if (cur.r === goalR && cur.c === goalC) break;

      for (const [dr, dc] of dirs) {
        const nr = cur.r + dr;
        const nc = cur.c + dc;
        if (!isWalkableCell(grid, nr, nc)) continue;
        const ch = grid[nr][nc];
        let cost = 1.0;
        if (ch === 'S') cost = 0.72 * shortcutWeight;
        else if (ch === 'M') cost = 0.92 * mainWeight;
        else if (ch === 'O') cost = 1.25;
        cost *= 0.94 + Math.random() * 0.12;

        if (cur.d + cost < dist[nr][nc]) {
          dist[nr][nc] = cur.d + cost;
          prev[nr][nc] = { r: cur.r, c: cur.c };
          pq.push({ r: nr, c: nc, d: cur.d + cost });
        }
      }
    }

    const path = [];
    let cr = goalR, cc = goalC;
    while (prev[cr][cc]) {
      path.unshift({ r: cr, c: cc, ...gridToWorld(cr, cc) });
      const p = prev[cr][cc];
      cr = p.r;
      cc = p.c;
    }
    return path;
  }

  // Animated 3D Human Runner Character
  function createRunnerMesh(shirtColor, pantsColor, isPlayer = false) {
    const root = new THREE.Group();

    // Shadow disc on ground
    const shMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.65, 16), shMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    root.add(shadow);

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // Torso (Hoodie)
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.85, 0.38),
      new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.65 })
    );
    torso.position.y = 1.35;
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Backpack
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.56, 0.22),
      new THREE.MeshStandardMaterial({ color: isPlayer ? 0x1e293b : 0x334155, roughness: 0.8 })
    );
    pack.position.set(0, 1.38, -0.26);
    pack.castShadow = true;
    bodyGroup.add(pack);

    // Head + Cap
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xf5cba7, roughness: 0.5 })
    );
    head.position.y = 2.02;
    head.castShadow = true;
    bodyGroup.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.285, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 })
    );
    hair.position.y = 2.04;
    bodyGroup.add(hair);

    // Arms (pivoted at shoulders)
    const makeLimb = (w, h, d, col, yOff) => {
      const piv = new THREE.Group();
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 })
      );
      mesh.position.y = yOff;
      mesh.castShadow = true;
      piv.add(mesh);
      return piv;
    };

    const leftArm = makeLimb(0.22, 0.68, 0.22, shirtColor, -0.3);
    leftArm.position.set(-0.46, 1.72, 0);
    bodyGroup.add(leftArm);

    const rightArm = makeLimb(0.22, 0.68, 0.22, shirtColor, -0.3);
    rightArm.position.set(0.46, 1.72, 0);
    bodyGroup.add(rightArm);

    // Legs (pivoted at hips)
    const leftLeg = makeLimb(0.26, 0.82, 0.28, pantsColor, -0.4);
    leftLeg.position.set(-0.19, 0.92, 0);
    bodyGroup.add(leftLeg);

    const rightLeg = makeLimb(0.26, 0.82, 0.28, pantsColor, -0.4);
    rightLeg.position.set(0.19, 0.92, 0);
    bodyGroup.add(rightLeg);

    // Floating overhead color beacon for AI rivals so you spot them down the alley!
    if (!isPlayer) {
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshBasicMaterial({ color: shirtColor })
      );
      beacon.position.y = 2.75;
      bodyGroup.add(beacon);
    }

    root.userData = { bodyGroup, leftArm, rightArm, leftLeg, rightLeg, animPhase: Math.random() * 6 };
    return root;
  }

  function buildWorld(scene, course) {
    const group = new THREE.Group();
    scene.add(group);

    const grid = course.grid;
    const H = grid.length;
    const W = grid[0].length;

    // Textures
    const brickTex1 = window.AlleyTextures.createBrickWallTexture('#8b4533', '#52443c');
    const brickTex2 = window.AlleyTextures.createBrickWallTexture('#6d4c41', '#423834');
    const concreteTex1 = window.AlleyTextures.createConcreteWallTexture('#969087');
    const concreteTex2 = window.AlleyTextures.createConcreteWallTexture('#7d8285');
    const asphaltTex = window.AlleyTextures.createAsphaltTexture();
    const shortcutSignTex = window.AlleyTextures.createKoreanSignTexture('⚡ 지름길', '#f97316', '#ffffff', 'SHORTCUT');

    const wallMats = [
      new THREE.MeshStandardMaterial({ map: concreteTex1, roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ map: brickTex1, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ map: concreteTex2, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ map: brickTex2, roughness: 0.92 })
    ];
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.95 });
    const acMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.5, metalness: 0.25 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
    const wireMat = new THREE.LineBasicMaterial({ color: 0x111827 });

    const signMats = SIGN_CATALOG.map(
      (s) =>
        new THREE.MeshStandardMaterial({
          map: window.AlleyTextures.createKoreanSignTexture(s.text, s.bg, s.fg, s.sub),
          emissive: course.id === 'yeonnam3d' ? new THREE.Color(s.bg) : new THREE.Color(0x000000),
          emissiveIntensity: course.id === 'yeonnam3d' ? 0.35 : 0.08,
          roughness: 0.4
        })
    );

    // Ground plane (cracked Korean alley asphalt)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(W * CELL + 40, H * CELL + 40),
      new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((W * CELL) / 2, 0, (H * CELL) / 2);
    ground.receiveShadow = true;
    group.add(ground);

    const obstacles = [];
    const pickups = [];
    const shortcuts = [];
    let startPos = { r: 13, c: 1, x: CELL, z: 13 * CELL };
    let goalPos = { r: 1, c: 13, x: 13 * CELL, z: CELL };

    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        const ch = grid[r][c];
        const { x, z } = gridToWorld(r, c);

        if (ch === '#') {
          // Multi-story Korean neighborhood building
          const bh = 7.5 + ((r * 7 + c * 13) % 5) * 2.1;
          const mat = wallMats[(r * 3 + c * 5) % wallMats.length];
          const bldg = new THREE.Mesh(new THREE.BoxGeometry(CELL - 0.15, bh, CELL - 0.15), mat);
          bldg.position.set(x, bh / 2, z);
          bldg.castShadow = true;
          bldg.receiveShadow = true;
          group.add(bldg);

          // Concrete roof parapet
          const roof = new THREE.Mesh(new THREE.BoxGeometry(CELL + 0.05, 0.35, CELL + 0.05), roofMat);
          roof.position.set(x, bh + 0.15, z);
          group.add(roof);

          // Add authentic Korean alley details on sides facing walkable alleys
          const faces = [
            { dr: 1, dc: 0, rotY: 0, dx: 0, dz: CELL / 2 },
            { dr: -1, dc: 0, rotY: Math.PI, dx: 0, dz: -CELL / 2 },
            { dr: 0, dc: 1, rotY: Math.PI / 2, dx: CELL / 2, dz: 0 },
            { dr: 0, dc: -1, rotY: -Math.PI / 2, dx: -CELL / 2, dz: 0 }
          ];

          faces.forEach((f, fi) => {
            if (!isWalkableCell(grid, r + f.dr, c + f.dc)) return;
            const hash = (r * 31 + c * 17 + fi * 7) % 10;

            // Korean storefront signboard
            if (hash < 4) {
              const sMat = signMats[(r + c + fi) % signMats.length];
              const sign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 0.18), sMat);
              sign.position.set(x + f.dx * 1.01, 3.3, z + f.dz * 1.01);
              sign.rotation.y = f.rotY;
              group.add(sign);
            }

            // Wall-mounted AC Outdoor Unit (에어컨 실외기)
            if (hash === 2 || hash === 5 || hash === 8) {
              const ac = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.45), acMat);
              ac.position.set(x + f.dx * 1.04, 4.8 + (hash % 2) * 1.8, z + f.dz * 1.04);
              ac.rotation.y = f.rotY;
              ac.castShadow = true;
              group.add(ac);
            }

            // Standing Korean A-frame sidewalk sign (전자오락실 입간판 느낌!)
            if (hash === 1) {
              const aSign = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.15, 0.12), signMats[(r + c) % signMats.length]);
              aSign.position.set(x + f.dx * 1.08, 0.58, z + f.dz * 1.08);
              aSign.rotation.y = f.rotY + 0.18;
              group.add(aSign);
            }
          });
        } else {
          // Walkable cell!
          if (ch === 'P') startPos = { r, c, x, z };
          if (ch === 'G') goalPos = { r, c, x, z };

          // Main road subtle center line marking
          if (ch === 'M') {
            const stripe = new THREE.Mesh(
              new THREE.PlaneGeometry(CELL * 0.9, CELL * 0.9),
              new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.92 })
            );
            stripe.rotation.x = -Math.PI / 2;
            stripe.position.set(x, 0.02, z);
            stripe.receiveShadow = true;
            group.add(stripe);
          }

          // Secret Shortcut Archway (좁은 지름길 아치 + 빛나는 ⚡ 지름길 표지 + 바닥 오렌지 가이드!)
          if (ch === 'S') {
            shortcuts.push({ r, c, x, z, discovered: false });
            const floorGlow = new THREE.Mesh(
              new THREE.PlaneGeometry(CELL * 0.82, CELL * 0.82),
              new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.28 })
            );
            floorGlow.rotation.x = -Math.PI / 2;
            floorGlow.position.set(x, 0.03, z);
            group.add(floorGlow);

            // Overhead bridge/archway covering shortcut
            const arch = new THREE.Mesh(new THREE.BoxGeometry(CELL, 1.8, CELL), roofMat);
            arch.position.set(x, 4.9, z);
            arch.castShadow = true;
            group.add(arch);

            // Glowing ⚡ 지름길 sign hanging under arch
            const sSignMat = new THREE.MeshBasicMaterial({ map: shortcutSignTex });
            const sign1 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 0.14), sSignMat);
            sign1.position.set(x, 3.6, z);
            if (!isWalkableCell(grid, r - 1, c) && !isWalkableCell(grid, r + 1, c)) {
              sign1.rotation.y = Math.PI / 2;
            }
            group.add(sign1);
          }

          // Jumpable Alley Obstacle (Blue Korean Plastic Stool + Cardboard Delivery Box)
          if (ch === 'O') {
            const obsGroup = new THREE.Group();
            const box = new THREE.Mesh(
              new THREE.BoxGeometry(1.5, 0.85, 1.0),
              new THREE.MeshStandardMaterial({ color: 0xc28e5c, roughness: 0.9 })
            );
            box.position.y = 0.42;
            box.castShadow = true;
            obsGroup.add(box);

            const stool = new THREE.Mesh(
              new THREE.BoxGeometry(0.65, 0.65, 0.65),
              new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 })
            );
            stool.position.set(1.15, 0.33, 0.2);
            stool.castShadow = true;
            obsGroup.add(stool);

            obsGroup.position.set(x, 0, z);
            group.add(obsGroup);
            obstacles.push({ x, z, radius: 1.35, mesh: obsGroup, hitCooldown: 0 });
          }

          // Convenience Store Stamina Drink Pickup (+28% Stamina)
          if (ch === 'D') {
            const can = new THREE.Mesh(
              new THREE.CylinderGeometry(0.32, 0.32, 0.95, 12),
              new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.25 })
            );
            can.position.set(x, 1.15, z);
            group.add(can);
            pickups.push({ x, z, mesh: can, active: true, respawnTimer: 0 });
          }

          // Overhead Korean Power Lines & Poles at intersections
          if ((r + c) % 4 === 0 && ch !== 'S') {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 8.5, 8), poleMat);
            pole.position.set(x + CELL * 0.42, 4.25, z + CELL * 0.42);
            group.add(pole);

            // Overhead diagonal wires across alley
            const pts = [
              new THREE.Vector3(x - CELL * 0.48, 6.8, z - CELL * 0.2),
              new THREE.Vector3(x, 6.2, z),
              new THREE.Vector3(x + CELL * 0.48, 7.1, z + CELL * 0.2)
            ];
            const wireGeo = new THREE.BufferGeometry().setFromPoints(pts);
            group.add(new THREE.Line(wireGeo, wireMat));
          }
        }
      }
    }

    // Goal Plaza Beacon (Tall Emerald Sky-Beam + Checkered Floor)
    const goalFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 0.12, 24),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.55 })
    );
    goalFloor.position.set(goalPos.x, 0.06, goalPos.z);
    group.add(goalFloor);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 2.2, 65, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.24, side: THREE.DoubleSide })
    );
    beam.position.set(goalPos.x, 32.5, goalPos.z);
    group.add(beam);

    return {
      group,
      startPos,
      goalPos,
      obstacles,
      pickups,
      shortcuts,
      beam
    };
  }

  return {
    CELL,
    COURSES,
    gridToWorld,
    worldToGrid,
    isWalkableCell,
    findGridPath,
    createRunnerMesh,
    buildWorld
  };
})();
