(function () {
  'use strict';

  const host = document.getElementById('world3d');
  const modeButton = document.getElementById('mode3dBtn');
  const map2d = document.getElementById('world');
  if (!host || !modeButton || !map2d || window.MemeOcean3D) return;
  window.MemeOcean3D = true;

  let THREE = window.THREE;
  const WORLD = { minX: -112, maxX: 112, minZ: -112, maxZ: 138 };
  const player = { x: 0, z: 18, yaw: Math.PI, moving: false, y: 0, vy: 0, onGround: true };
  const input = { x: 0, z: 0, jump: false };
  const keys = new Set();
  const remotes = new Map();
  const pickups = [];
  const enemies = [];
  const effects = [];
  const clouds = [];
  let attackCooldown = 0, powerCooldown = 0, attackSwing = 0;
  const savedProfile = window.MemeOceanCore ? window.MemeOceanCore.snapshot() : null;
  let selectedFruit = savedProfile ? savedProfile.inventory.selectedFruit : 'gomu';
  let fruitInventory = savedProfile ? savedProfile.inventory.fruits.slice() : ['gomu'];
  let playerXP = savedProfile ? savedProfile.progression.xp : 0;
  let playerCoins = savedProfile ? savedProfile.progression.coins : 0;
  let playerLevel = savedProfile ? savedProfile.progression.level : 1;
  let questKills = 0;

  function syncCoreProgress() {
    if (!window.MemeOceanCore) return;
    const profile = window.MemeOceanCore.snapshot();
    playerXP = profile.progression.xp;
    playerCoins = profile.progression.coins;
    playerLevel = profile.progression.level;
    fruitInventory = profile.inventory.fruits.slice();
    selectedFruit = profile.inventory.selectedFruit;
  }
  const fruitCatalog = {
    gomu: { name: 'Gomu Gomu no Mi', alias: 'Rubber', color: 0xe7b94d, damage: 38, range: 9, cooldown: 2600, description: 'Poder elástico: golpes de longo alcance.' },
    mera: { name: 'Mera Mera no Mi', alias: 'Flame', color: 0xff6538, damage: 48, range: 8, cooldown: 3200, description: 'Explosão de chamas em área.' },
    goro: { name: 'Goro Goro no Mi', alias: 'Rumble', color: 0xffe45c, damage: 56, range: 7, cooldown: 3900, description: 'Descarga elétrica concentrada.' },
    hie: { name: 'Hie Hie no Mi', alias: 'Ice', color: 0x8de8ff, damage: 34, range: 8, cooldown: 2400, description: 'Onda congelante de energia.' },
    yami: { name: 'Yami Yami no Mi', alias: 'Dark', color: 0x7050a8, damage: 42, range: 10, cooldown: 3000, description: 'Onda sombria que se expande.' },
    pika: { name: 'Pika Pika no Mi', alias: 'Light', color: 0xfff2a1, damage: 44, range: 11, cooldown: 2800, description: 'Rajada veloz de luz.' }
  };

  let scene, camera, renderer, clock;
  let avatar, rig, sea, seaBase;
  let enabled = false, started = false, raf = 0;
  let cameraYaw = 0, cameraPitch = 0.24;
  let lastSend = 0, multiplayerSocket = null, multiplayerId = null;
  let joystickPointer = null, lookPointer = null;
  let messageTimer = 0;
  let lastInteract = 0;
  const speed = 12.5;

  const style = document.createElement('style');
  style.id = 'meme-ocean-3d-style';
  style.textContent = [
    '#world3d.mo3d-full{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;height:100dvh!important;max-height:none!important;min-height:0!important;aspect-ratio:auto!important;display:block!important;z-index:9999!important;border:0!important;border-radius:0!important;overflow:hidden!important;background:#79c7f2!important}',
    '#world3d.mo3d-full canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;display:block!important;touch-action:none!important}',
    '.mo3d-ui{position:absolute;inset:0;z-index:3;pointer-events:none;color:#fff;font-family:Arial,sans-serif;text-shadow:0 2px 4px #132638;user-select:none}',
    '.mo3d-ui button{pointer-events:auto;color:#fff;background:#102333b8;border:1px solid #ffffff75;border-radius:12px;font-weight:800;text-shadow:0 1px 3px #000;padding:10px 13px;backdrop-filter:blur(7px);touch-action:none}',
    '.mo3d-head{position:absolute;top:calc(10px + env(safe-area-inset-top));left:12px;right:12px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px}',
    '.mo3d-title{background:#102333a8;border:1px solid #ffffff45;border-radius:12px;padding:9px 13px;font-size:12px;letter-spacing:1px}',
    '.mo3d-title b{display:block;font-size:16px;letter-spacing:.5px;color:#ffe4a0;margin-bottom:2px}',
    '.mo3d-exit{font-size:12px}',
    '.mo3d-controls{position:absolute;left:18px;bottom:calc(18px + env(safe-area-inset-bottom));width:128px;height:128px;border-radius:50%;border:2px solid #ffffff65;background:#10233348;pointer-events:auto;touch-action:none}',
    '.mo3d-knob{position:absolute;width:52px;height:52px;left:36px;top:36px;border-radius:50%;background:#ffffffb9;border:2px solid #fff;box-shadow:0 3px 14px #0005;pointer-events:none}',
    '.mo3d-actions{position:absolute;right:18px;bottom:calc(22px + env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:flex-end;gap:10px}',
    '.mo3d-action{min-width:86px;min-height:58px;font-size:12px!important}',
    '.mo3d-action.primary{background:#247f9dcc;border-color:#a5f4f0}',
    '.mo3d-message{position:absolute;left:50%;bottom:calc(160px + env(safe-area-inset-bottom));transform:translateX(-50%);padding:9px 15px;border-radius:10px;background:#102333d9;font-size:13px;opacity:0;transition:opacity .18s;white-space:nowrap}',
    '.mo3d-message.show{opacity:1}',
    '.mo3d-hint{position:absolute;left:50%;top:calc(68px + env(safe-area-inset-top));transform:translateX(-50%);font-size:11px;background:#10233370;border-radius:8px;padding:6px 10px;white-space:nowrap}',
    '.mo3d-rotate{display:none;position:absolute;inset:0;background:#071a2ceF;z-index:8;align-items:center;justify-content:center;text-align:center;padding:30px;font-size:20px;font-weight:800}',
    '@media (orientation:portrait) and (pointer:coarse){.mo3d-rotate{display:none}}',
    '@media (pointer:fine){.mo3d-controls{opacity:.32;width:100px;height:100px}.mo3d-knob{width:42px;height:42px;left:27px;top:27px}.mo3d-actions{opacity:.85}}'
  ].join('\n');
  document.head.appendChild(style);

  function mat(color, options) {
    return new THREE.MeshLambertMaterial(Object.assign({ color: color }, options || {}));
  }
  function addBox(parent, w, h, d, color, x, y, z, materialOverride) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materialOverride || mat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function addSphere(parent, radius, color, x, y, z, sx, sy, sz, segments) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, segments || 12, Math.max(8, (segments || 12) >> 1)), mat(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx || 1, sy || 1, sz || 1);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function addCylinder(parent, top, bottom, height, color, x, y, z, sides) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, sides || 10), mat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function addCone(parent, radius, height, color, x, y, z, sides) {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, height, sides || 7), mat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function smooth(a, b, v) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function islandField(x, z) {
    const a = Math.hypot(x / 72, z / 63);
    const b = Math.hypot((x - 48) / 43, (z + 8) / 42);
    const c = Math.hypot((x + 49) / 34, (z + 12) / 35);
    return Math.min(a, b, c) + Math.sin(x * 0.16) * 0.025 + Math.cos(z * 0.13) * 0.022;
  }
  function terrainHeight(x, z) {
    const field = islandField(x, z);
    if (field > 1.08) return -7;
    const coast = smooth(1.08, 0.70, field);
    const mountain = Math.exp(-((x + 34) * (x + 34) + (z + 26) * (z + 26)) / 650) * 17;
    const hill = Math.exp(-((x - 42) * (x - 42) + (z + 10) * (z + 10)) / 1250) * 5;
    const low = 0.65 + Math.sin(x * 0.11) * 0.25 + Math.cos(z * 0.10) * 0.2;
    return -1.7 + coast * (2.6 + low + mountain + hill);
  }
  function seeded(i) {
    const n = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function makeOcean() {
    const width = 720, depth = 820, sx = 72, sz = 82;
    const geo = new THREE.PlaneGeometry(width, depth, sx, sz);
    geo.rotateX(-Math.PI / 2);
    seaBase = Float32Array.from(geo.attributes.position.array);
    const waterMat = new THREE.MeshLambertMaterial({ color: 0x218fca, transparent: true, opacity: 0.98 });
    sea = new THREE.Mesh(geo, waterMat);
    sea.position.set(0, -1.45, 10);
    sea.receiveShadow = true;
    scene.add(sea);

    // Reflexos largos e discretos sobre a superfície do mar.
    for (let i = 0; i < 22; i++) {
      const patch = new THREE.Mesh(
        new THREE.CircleGeometry(1 + seeded(i) * 2.4, 16),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0x78d4e8 : 0xb0ebee, transparent: true, opacity: 0.045, depthWrite: false })
      );
      patch.rotation.x = -Math.PI / 2;
      patch.position.set((seeded(i + 30) - 0.5) * 260, -1.38, (seeded(i + 60) - 0.5) * 280);
      patch.scale.set(2.4 + seeded(i + 90) * 2.4, 1, 0.55 + seeded(i + 120) * 0.6);
      scene.add(patch);
    }
  }

  function makeTerrain() {
    const nx = 124, nz = 138;
    const minX = -126, maxX = 126, minZ = -130, maxZ = 150;
    const positions = [], colors = [], indices = [];
    const color = new THREE.Color();
    const vertexField = [];
    for (let iz = 0; iz <= nz; iz++) {
      const z = minZ + (maxZ - minZ) * iz / nz;
      for (let ix = 0; ix <= nx; ix++) {
        const x = minX + (maxX - minX) * ix / nx;
        const field = islandField(x, z);
        const y = terrainHeight(x, z);
        positions.push(x, y, z);
        vertexField.push(field);
        const noise = Math.sin(x * 0.31) * Math.cos(z * 0.23);
        if (field > 0.91) color.set(0xe8d39b);
        else if (y > 10.5) color.set(noise > 0 ? 0x92928a : 0x777f78);
        else if (Math.abs(x) < 22 && Math.abs(z) < 20) color.set(noise > 0.1 ? 0xb7a77f : 0xa99a75);
        else if (field > 0.80) color.set(noise > 0.2 ? 0x63ac59 : 0x75b85f);
        else color.set(noise > 0.15 ? 0x36894c : 0x459d52);
        colors.push(color.r, color.g, color.b);
      }
    }
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iz * (nx + 1) + ix;
        const b = a + 1;
        const c = a + nx + 1;
        const d = c + 1;
        const centerField = (vertexField[a] + vertexField[b] + vertexField[c] + vertexField[d]) * 0.25;
        if (centerField > 1.075) continue;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    ground.receiveShadow = true;
    ground.castShadow = true;
    scene.add(ground);

    // Pequenas formações rochosas na transição da praia.
    for (let i = 0; i < 36; i++) {
      const angle = i * 2.399;
      const radius = 56 + (i % 5) * 7;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius * 0.88;
      if (islandField(x, z) > 1.03 || Math.abs(x) < 25 && Math.abs(z) < 22) continue;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 + seeded(i) * 0.8, 0), mat(i % 2 ? 0x7d877e : 0x969587));
      rock.position.set(x, terrainHeight(x, z) + 0.25, z);
      rock.scale.set(1.4, 0.8, 1.1);
      rock.rotation.set(seeded(i + 2), seeded(i + 3), seeded(i + 4));
      addSolid(x, z, 1.35);
      rock.castShadow = true;
      scene.add(rock);
    }
  }

  const solidObjects = [];
  function addSolid(x, z, radius) { solidObjects.push({ x, z, radius }); }
  function collidesWithWorld(x, z) {
    for (const item of solidObjects) if (Math.hypot(x - item.x, z - item.z) < item.radius + 0.72) return true;
    return false;
  }
  function makePalm(x, z, scale) {
    addSolid(x, z, 1.05 * (scale || 1));
    const y = terrainHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.scale.setScalar(scale || 1);
    const trunk = addCylinder(group, 0.25, 0.42, 5.8, 0x805333, 0, 2.8, 0, 7);
    trunk.rotation.z = -0.08;
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI * 2 / 7;
      const leaf = addCone(group, 0.62, 4.8, i % 2 ? 0x247c48 : 0x329b55, Math.sin(a) * 1.35, 5.3, Math.cos(a) * 1.35, 6);
      leaf.rotation.z = Math.cos(a) * 0.95;
      leaf.rotation.x = Math.sin(a) * 0.95;
      leaf.scale.set(0.72, 1, 1.0);
    }
    addSphere(group, 0.48, 0x438b45, 0, 5.4, 0, 1.2, 0.8, 1.2, 8);
    scene.add(group);
  }

  function makeTree(x, z, scale, tone) {
    addSolid(x, z, 0.9 * (scale || 1));
    const y = terrainHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.scale.setScalar(scale || 1);
    addCylinder(group, 0.24, 0.38, 3.6, 0x795032, 0, 1.8, 0, 7);
    addCone(group, 2.35, 4.4, tone || 0x2c8347, 0, 4.4, 0, 7);
    addCone(group, 1.75, 3.2, 0x3d9b51, 0, 5.7, 0, 7);
    scene.add(group);
  }

  function makeHouse(x, z, variant) {
    addSolid(x, z, 4.7);
    const y = terrainHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    const wallColor = [0xc28c55, 0xd3b477, 0x9f754d, 0xc7a06c][variant % 4];
    const roofColor = [0x9a4938, 0x654b3d, 0x3b5661][variant % 3];
    addBox(group, 8, 5.2, 7, wallColor, 0, 2.6, 0);
    const roof = addCone(group, 6.4, 3.6, roofColor, 0, 6.6, 0, 4);
    roof.rotation.y = Math.PI / 4;
    addBox(group, 1.25, 2.5, 0.16, 0x53351f, 0, 1.25, 3.58);
    for (const side of [-2.35, 2.35]) {
      addBox(group, 1.15, 1.15, 0.15, 0x77c5d8, side, 3.15, 3.6);
      addBox(group, 1.35, 0.13, 0.2, 0x63432a, side, 3.15, 3.72);
      addBox(group, 0.12, 1.3, 0.2, 0x63432a, side, 3.15, 3.72);
    }
    scene.add(group);
  }

  function makeLamp(x, z) {
    const y = terrainHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    addCylinder(group, 0.14, 0.2, 3.8, 0x533b2b, 0, 1.9, 0, 8);
    addBox(group, 0.95, 0.85, 0.95, 0x263c47, 0, 3.9, 0);
    addSphere(group, 0.22, 0xffdd90, 0, 3.9, 0, 1, 1, 1, 10);
    const light = new THREE.PointLight(0xffcc77, 0.7, 10);
    light.position.set(0, 4, 0);
    group.add(light);
    scene.add(group);
  }

  function makeTown() {
    // Praça central e caminho de pedra.
    addBox(scene, 28, 0.22, 24, 0xb4a27c, 0, terrainHeight(0, 0) + 0.12, 0);
    for (let i = 0; i < 9; i++) {
      const z = 14 + i * 3.4;
      const stone = addBox(scene, 4.8, 0.16, 2.7, 0xc8b58d, 0, terrainHeight(0, z) + 0.15, z);
      stone.rotation.y = (i % 3 - 1) * 0.06;
    }
    makeHouse(-20, -10, 0);
    makeHouse(18, -14, 1);
    makeHouse(-22, 16, 2);
    makeHouse(21, 17, 3);
    makeHouse(-2, -30, 0);
    makeHouse(29, 1, 1);
    for (const p of [[-30, -22], [29, -25], [-31, 27], [31, 27], [0, -38]]) makeLamp(p[0], p[1]);

    // Muralha baixa e torres decorativas em volta do povoado.
    const wallMat = mat(0x9d8c70);
    const sections = [
      [-31, -8, 1.1, 21], [31, -8, 1.1, 21],
      [-15, -30, 29, 1.1], [15, 30, 29, 1.1]
    ];
    sections.forEach(s => {
      const wall = addBox(scene, s[2], 2.2, s[3], 0x98866d, s[0], terrainHeight(s[0], s[1]) + 1.1, s[1], wallMat);
      wall.castShadow = true;
    });
    for (const p of [[-31, -30], [31, -30], [-31, 30], [31, 30]]) {
      addCylinder(scene, 1.2, 1.4, 7.5, 0x8e653f, p[0], terrainHeight(p[0], p[1]) + 3.7, p[1], 8);
      addCone(scene, 1.9, 2.4, 0x9a4736, p[0], terrainHeight(p[0], p[1]) + 8.4, p[1], 5);
    }
  }

  function makeDockAndLighthouse() {
    // Píer de madeira com pilares visíveis na água.
    const dockZ = 66;
    for (let i = 0; i < 8; i++) {
      addBox(scene, 7.2, 0.38, 3.1, i % 2 ? 0x98653d : 0xa87547, 0, 0.45, 47 + i * 3.2);
    }
    for (const x of [-3, 3]) {
      for (let z = 48; z <= 70; z += 6) addCylinder(scene, 0.2, 0.25, 2.4, 0x69472e, x, -0.4, z, 8);
      addCylinder(scene, 0.12, 0.12, 1.2, 0x765034, x, 1.1, 48, 8);
    }
    for (let i = 0; i < 4; i++) {
      const post = addCylinder(scene, 0.12, 0.13, 1.1, 0x6e4930, -3, 1.0, 52 + i * 5.5, 8);
      post.position.x = i % 2 ? 3 : -3;
    }

    // Farol alto na ponta da enseada.
    const lx = 70, lz = -18, ly = terrainHeight(lx, lz);
    addCylinder(scene, 2.2, 3.2, 13, 0xe9e1cb, lx, ly + 6.5, lz, 12);
    addCylinder(scene, 2.6, 2.4, 1.1, 0x9d4638, lx, ly + 13.2, lz, 12);
    addCylinder(scene, 1.9, 1.9, 1.4, 0x324956, lx, ly + 14.2, lz, 10);
    addCone(scene, 2.8, 2.7, 0x923e35, lx, ly + 16.2, lz, 8);
    const beacon = new THREE.PointLight(0xffe4a0, 1.1, 55);
    beacon.position.set(lx, ly + 14, lz);
    scene.add(beacon);
  }

  function makeMountainAndVegetation() {
    const peakX = -36, peakZ = -28, baseY = terrainHeight(peakX, peakZ);
    addCone(scene, 17, 28, 0x687768, peakX, baseY + 11, peakZ, 7);
    addCone(scene, 10, 18, 0x7d8b7d, peakX + 5, baseY + 8, peakZ + 3, 6);
    addCone(scene, 7, 13, 0xd5d5cc, peakX - 3, baseY + 13, peakZ - 4, 6);
    for (let i = 0; i < 44; i++) {
      const x = -66 + seeded(i + 210) * 132;
      const z = -70 + seeded(i + 270) * 125;
      if (islandField(x, z) > 0.89) continue;
      if (Math.abs(x) < 34 && Math.abs(z) < 37) continue;
      if (x > 55 && z < 8) continue;
      if (i % 3 === 0) makePalm(x, z, 0.62 + seeded(i + 330) * 0.45);
      else makeTree(x, z, 0.65 + seeded(i + 330) * 0.55, i % 2 ? 0x2d8147 : 0x368c4c);
    }
    for (let i = 0; i < 12; i++) {
      const x = -70 + seeded(i + 400) * 140;
      const z = -80 + seeded(i + 470) * 130;
      if (islandField(x, z) > 0.9) continue;
      const y = terrainHeight(x, z);
      addSphere(scene, 0.55 + seeded(i + 510), 0x8e978d, x, y + 0.45, z, 1.5, 0.8, 1.15, 8);
    }
  }

  function makeBoat() {
    const boat = new THREE.Group();
    boat.position.set(14, -0.4, 72);
    boat.rotation.y = -0.18;
    addBox(boat, 4.2, 0.55, 10, 0x794b2d, 0, 0, 0);
    addBox(boat, 3.1, 0.45, 7.7, 0xa66c3d, 0, 0.28, 0);
    addCylinder(boat, 0.14, 0.18, 6.2, 0x67432a, 0, 3.3, -0.4, 8);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 5.2), new THREE.MeshLambertMaterial({ color: 0xf2e4bd, side: THREE.DoubleSide }));
    sail.position.set(0, 4.2, -0.35);
    sail.rotation.y = Math.PI / 2;
    boat.add(sail);
    scene.add(boat);
  }

  function makeCloud(x, y, z, scale) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.scale.setScalar(scale || 1);
    const cloudMat = mat(0xffffff);
    [[0, 0, 0, 1.5], [1.25, 0.05, 0, 1], [-1.2, -0.05, 0, 0.95], [0.25, 0.55, 0, 1.1]].forEach(p => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(p[3], 12, 9), cloudMat);
      mesh.position.set(p[0], p[1], p[2]);
      group.add(mesh);
    });
    scene.add(group);
    clouds.push({ group: group, x: x, phase: scale || 1 });
  }

  function makeCharacter(shirtColor, pantsColor, skinColor, isLocal) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.position.y = 1.95;
    root.add(body);
    const shirt = mat(shirtColor);
    const pants = mat(pantsColor);
    const skin = mat(skinColor);
    const dark = mat(0x292a31);
    const torso = addBox(body, 1.35, 1.7, 0.82, shirt, 0, 0, 0);
    const neck = addBox(body, 0.38, 0.38, 0.38, skin, 0, 1.0, 0);
    const head = addBox(body, 1.06, 1.02, 0.94, skin, 0, 1.72, 0);
    if (!isLocal) addBox(body, 1.13, 0.22, 1.02, dark, 0, 2.23, 0);
    addBox(body, 0.16, 0.15, 0.08, 0x252525, -0.23, 1.76, 0.5);
    addBox(body, 0.16, 0.15, 0.08, 0x252525, 0.23, 1.76, 0.5);
    addBox(body, 0.34, 0.07, 0.08, 0x252525, 0, 1.47, 0.51);

    const arms = [], legs = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.93, 0.52, 0);
      body.add(arm);
      addBox(arm, 0.4, 1.22, 0.46, skin, 0, -0.48, 0);
      addBox(arm, 0.38, 0.34, 0.4, skin, 0, -1.15, 0);
      arms.push(arm);

      const leg = new THREE.Group();
      leg.position.set(side * 0.37, -0.83, 0);
      body.add(leg);
      addBox(leg, 0.49, 1.15, 0.55, pants, 0, -0.48, 0);
      addBox(leg, 0.55, 0.34, 0.8, 0x3c302b, 0, -1.13, 0.13);
      legs.push(leg);
    }
    // Pequeno lenço e faixa no cabelo para destacar o avatar sem usar assets externos.
    if (!isLocal) {
      addBox(body, 1.18, 0.16, 1.0, 0xe2a84d, 0, 2.17, 0);
      addBox(body, 0.28, 0.35, 0.22, 0xe2a84d, -0.57, 1.95, -0.08);
    }
    root.userData.body = body;
    root.userData.arms = arms;
    root.userData.legs = legs;
    root.userData.baseY = 0;
    return root;
  }

  function makeNameTag(name) {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(8,25,39,.72)';
    ctx.beginPath(); ctx.roundRect(8, 7, 240, 50, 13); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 25px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(String(name || 'Aventureiro').slice(0, 16), 128, 40);
    const texture = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
    sprite.scale.set(4.1, 1.02, 1);
    sprite.position.y = 4.65;
    return sprite;
  }

  function makeLocalAvatar() {
    avatar = makeCharacter(0x2479d8, 0x27a447, 0xffd83d, true);
    avatar.position.set(player.x, 0, player.z);
    scene.add(avatar);
    rig = avatar.userData;
  }
  function makeRemoteAvatar(data) {
    const group = makeCharacter(0x2479d8, 0x27a447, 0xffd83d, false);
    group.position.set(data.x, 0, data.z);
    group.add(makeNameTag(data.name));
    scene.add(group);
    return { group: group, targetX: data.x, targetZ: data.z };
  }

  function makeEnemy(x, z, name, color, hp) {
    const group = makeCharacter(color, 0x343d4c, 0xd9a77f, false);
    group.position.set(x, terrainHeight(x, z), z);
    group.scale.setScalar(1.05);
    group.add(makeNameTag(name));
    scene.add(group);
    enemies.push({ group: group, x: x, z: z, homeX: x, homeZ: z, hp: hp, maxHp: hp, alive: true, hit: 0, phase: x * 0.13 + z });
  }

  function makeCombatIsland() {
    makeEnemy(-13, 31, 'Bandido da Praia', 0xa75d3f, 70);
    makeEnemy(17, 35, 'Pirata Novato', 0x4b719d, 85);
    makeEnemy(30, -4, 'Guarda da Vila', 0x8b6846, 100);
    makeEnemy(-34, 5, 'Ladrão do Mar', 0x7c5c9b, 90);
  }

  function showDamage(enemy, amount) {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff2a6';
    ctx.strokeStyle = '#542c26';
    ctx.lineWidth = 6;
    ctx.font = 'bold 42px Arial';
    ctx.textAlign = 'center';
    ctx.strokeText('-' + amount, 64, 46);
    ctx.fillText('-' + amount, 64, 46);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }));
    sprite.position.set(enemy.group.position.x, enemy.group.position.y + 5.8, enemy.group.position.z);
    sprite.scale.set(2.3, 1.15, 1);
    scene.add(sprite);
    effects.push({ object: sprite, life: 0.8, maxLife: 0.8, vy: 1.7 });
  }

  function damageEnemies(range, damage, knockback, frontOnly) {
    let hits = 0;
    enemies.forEach(enemy => {
      if (!enemy.alive) return;
      const dx = enemy.group.position.x - player.x;
      const dz = enemy.group.position.z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance > range) return;
      if (frontOnly && (dx * Math.sin(player.yaw) + dz * Math.cos(player.yaw)) < 0.15) return;
      enemy.hp = Math.max(0, enemy.hp - damage);
      enemy.hit = 0.28;
      enemy.group.position.x += (dx / (distance || 1)) * knockback;
      enemy.group.position.z += (dz / (distance || 1)) * knockback;
      showDamage(enemy, damage);
      hits++;
      if (enemy.hp <= 0) {
        enemy.alive = false;
        scene.remove(enemy.group);
        questKills += 1;
        if (window.MemeOceanCore) {
          window.MemeOceanCore.enemyDefeated(false);
          syncCoreProgress();
        } else {
          playerXP += 25; playerCoins += 15;
          if (playerXP >= playerLevel * 100) { playerXP -= playerLevel * 100; playerLevel++; }
        }
        notify3d('Derrotado! +25 XP · +15 moedas · ' + questKills + '/3 piratas');
        if (questKills >= 3) {
          if (window.MemeOceanCore) {
            unlockFruit('gomu');
            const equipment = window.MemeOceanCore.profile.inventory.equipment;
            if (!equipment.includes('starter_sword')) equipment.push('starter_sword');
            window.MemeOceanCore.save();
            swordUnlocked = true;
            const swordButton = ui && ui.querySelector('[data-act="sword"]');
            if (swordButton) swordButton.style.display = 'block';
            syncCoreProgress();
          } else {
            playerCoins += 100;
            playerXP += 75;
          }
          questKills = 0;
          notify3d('MISSÃO CONCLUÍDA! Fruta Gomu e espada desbloqueadas.');
        }
      }
    });
    if (!hits) notify3d('Nenhum inimigo ao alcance.');
    return hits;
  }

  function punchAttack() {
    if (!enabled || !rig) return;
    const now = performance.now();
    if (now < attackCooldown) return;
    attackCooldown = now + 430;
    attackSwing = 0.24;
    const arm = rig.arms[1];
    arm.rotation.x = -2.15;
    arm.rotation.z = -0.18;
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.5, 0.52), mat(0xffd83d));
    fist.position.set(player.x + Math.sin(player.yaw) * 1.05, player.y + 2.35, player.z + Math.cos(player.yaw) * 1.05);
    fist.rotation.y = player.yaw;
    scene.add(fist);
    effects.push({ object: fist, life: 0.16, maxLife: 0.16, swing: true });
    damageEnemies(3.6, 12, 0.55, true);
  }

  function swordAttack() {
    if (!enabled || !rig) return;
    const now = performance.now();
    if (now < attackCooldown) return;
    attackCooldown = now + 520;
    attackSwing = 0.32;
    rig.arms[1].rotation.x = -1.8;
    rig.arms[1].rotation.z = -0.8;
    const blade = new THREE.Group();
    const sword = addBox(blade, 0.16, 2.4, 0.22, 0xcbdce7, 0, 1.25, 0);
    addBox(blade, 0.75, 0.16, 0.3, 0xd5a64a, 0, 0.15, 0);
    blade.position.set(player.x + Math.sin(player.yaw) * 1.0, player.y + 2.4, player.z + Math.cos(player.yaw) * 1.0);
    blade.rotation.z = -0.35;
    blade.rotation.y = player.yaw;
    scene.add(blade);
    effects.push({ object: blade, life: 0.22, maxLife: 0.22, vy: 0, swing: true });
    damageEnemies(5.3, 24, 1.2);
  }

  function fruitPower() {
    if (!enabled || !rig) return;
    if (!fruitInventory.includes(selectedFruit)) { notify3d('Complete a missão de combate para desbloquear sua primeira fruta.'); return; }
    const fruit = fruitCatalog[selectedFruit] || fruitCatalog.gomu;
    const now = performance.now();
    if (now < powerCooldown) { notify3d('Poder recarregando...'); return; }
    powerCooldown = now + fruit.cooldown;

    const dx = Math.sin(player.yaw);
    const dz = Math.cos(player.yaw);
    const px = player.x;
    const pz = player.z;
    const py = player.y + 1.8;
    const groundY = terrainHeight(px, pz) + 0.22;
    const color = fruit.color;

    function addSkillMesh(mesh, life, options) {
      scene.add(mesh);
      effects.push(Object.assign({ object: mesh, life: life, maxLife: life }, options || {}));
      return mesh;
    }
    function addBeam(x1, y1, z1, x2, y2, z2, radius, life, beamColor) {
      const from = new THREE.Vector3(x1, y1, z1);
      const to = new THREE.Vector3(x2, y2, z2);
      const direction = to.clone().sub(from);
      const length = direction.length();
      if (length < 0.05) return;
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.55, radius, length, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: beamColor || color, transparent: true, opacity: 0.9, depthWrite: false })
      );
      mesh.position.copy(from.add(to).multiplyScalar(0.5));
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
      addSkillMesh(mesh, life, { spin: 0.35 });
    }
    function addRing(x, y, z, radius, life, ringColor) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.09, 8, 32),
        new THREE.MeshBasicMaterial({ color: ringColor || color, transparent: true, opacity: 0.88, depthWrite: false })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, y, z);
      addSkillMesh(ring, life, { expand: true, spin: 1.5 });
    }
    function addOrb(x, y, z, radius, life, orbColor) {
      const orb = new THREE.Mesh(
        new THREE.IcosahedronGeometry(radius, 1),
        new THREE.MeshBasicMaterial({ color: orbColor || color, transparent: true, opacity: 0.88, wireframe: true })
      );
      orb.position.set(x, y, z);
      addSkillMesh(orb, life, { expand: true, spin: 4 });
    }

    if (selectedFruit === 'gomu') {
      // Um anel elástico avança como um chicote de energia.
      for (let i = 0; i < 5; i++) {
        const distance = 2.2 + i * 1.45;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.72 - i * 0.055, 0.11, 8, 24),
          new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.92, depthWrite: false })
        );
        ring.position.set(px + dx * distance, py, pz + dz * distance);
        ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(dx, 0, dz));
        addSkillMesh(ring, 0.48, { vx: dx * 1.8, vz: dz * 1.8, spin: 5 });
      }
      addRing(px + dx * 6, groundY, pz + dz * 6, 1.1, 0.55);
    } else if (selectedFruit === 'mera') {
      // Núcleo de fogo com pequenas chamas ascendentes.
      addOrb(px + dx * 4, py + 0.4, pz + dz * 4, 1.05, 0.62, 0xff9a45);
      for (let i = 0; i < 14; i++) {
        const angle = i * Math.PI * 2 / 14;
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.22 + (i % 3) * 0.07, 1.1 + (i % 4) * 0.2, 6),
          new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff4b27 : 0xffcf5b, transparent: true, opacity: 0.9 })
        );
        flame.position.set(px + dx * 4 + Math.cos(angle) * 1.45, py + Math.sin(angle) * 0.45, pz + dz * 4 + Math.sin(angle) * 1.45);
        addSkillMesh(flame, 0.58, { vy: 1.8 + (i % 3) * 0.35, spin: 2 });
      }
      addRing(px + dx * 4, groundY, pz + dz * 4, 1.4, 0.62, 0xff8b3d);
    } else if (selectedFruit === 'goro') {
      // Descargas ramificadas em zigue-zague.
      for (let branch = -1; branch <= 1; branch++) {
        const sideX = Math.cos(player.yaw) * branch * 1.8;
        const sideZ = -Math.sin(player.yaw) * branch * 1.8;
        let lastX = px, lastZ = pz;
        for (let step = 1; step <= 4; step++) {
          const distance = step * 2.35;
          const nextX = px + dx * distance + sideX * (step / 4) + (step % 2 ? 0.55 : -0.55);
          const nextZ = pz + dz * distance + sideZ * (step / 4) + (step % 2 ? -0.55 : 0.55);
          addBeam(lastX, py, lastZ, nextX, py + (step % 2 ? 0.75 : -0.25), nextZ, 0.12, 0.32, 0xfff27a);
          lastX = nextX; lastZ = nextZ;
        }
      }
      addOrb(px + dx * 3, py, pz + dz * 3, 0.62, 0.42, 0xfff27a);
    } else if (selectedFruit === 'hie') {
      // Cristais de gelo surgem em linha e deixam um círculo congelado.
      for (let i = 1; i <= 6; i++) {
        const distance = i * 1.35;
        const spike = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.52 + (i % 2) * 0.18, 0),
          new THREE.MeshBasicMaterial({ color: i % 2 ? 0xb8f5ff : 0x67cfff, transparent: true, opacity: 0.9 })
        );
        spike.position.set(px + dx * distance, groundY + 0.8, pz + dz * distance);
        spike.rotation.set(0.35, i * 0.6, 0.4);
        addSkillMesh(spike, 0.8, { vy: 0.25, spin: 0.8 });
      }
      addRing(px + dx * 4, groundY, pz + dz * 4, 1.6, 0.8, 0xa7f2ff);
    } else if (selectedFruit === 'yami') {
      // Vórtice escuro com órbitas que se fecham no centro.
      addOrb(px + dx * 3.2, py, pz + dz * 3.2, 1.35, 0.82, 0x33204f);
      for (let i = 0; i < 4; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.1 + i * 0.38, 0.075, 8, 36),
          new THREE.MeshBasicMaterial({ color: i % 2 ? 0x9b79d5 : 0x49316f, transparent: true, opacity: 0.82 })
        );
        ring.position.set(px + dx * 3.2, py + i * 0.18, pz + dz * 3.2);
        ring.rotation.set(i * 0.4, 0, i * 0.55);
        addSkillMesh(ring, 0.9, { expand: true, spin: i % 2 ? -3 : 3 });
      }
    } else if (selectedFruit === 'pika') {
      // Feixe luminoso reto acompanhado por flashes laterais.
      addBeam(px, py, pz, px + dx * 12, py + 0.1, pz + dz * 12, 0.34, 0.42, 0xfff6bd);
      addBeam(px + Math.cos(player.yaw) * 0.55, py, pz - Math.sin(player.yaw) * 0.55,
        px + dx * 11, py, pz + dz * 11, 0.12, 0.34, 0xffe16b);
      addOrb(px + dx * 10, py, pz + dz * 10, 0.72, 0.38, 0xffffff);
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        const spark = new THREE.Mesh(new THREE.TetrahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: 0xfff6bd }));
        spark.position.set(px + dx * 8 + Math.cos(angle) * 0.9, py + Math.sin(angle) * 0.9, pz + dz * 8 + Math.sin(angle) * 0.9);
        addSkillMesh(spark, 0.35, { vx: Math.cos(angle) * 2, vy: Math.sin(angle) * 2, vz: Math.sin(angle) * 2 });
      }
    }

    const hits = damageEnemies(fruit.range, fruit.damage, selectedFruit === 'yami' ? 1.1 : 2.2);
    notify3d(fruit.name + ' — ' + fruit.alias + ': ' + fruit.description + (hits ? ' Acertou ' + hits + ' alvo(s).' : ''));
  }

  function cycleFruit() {
    const owned = fruitInventory.filter(name => fruitCatalog[name]); if (!owned.length) return;
    const index = owned.indexOf(selectedFruit); selectedFruit = owned[(index + 1) % owned.length];
    if (window.MemeOceanCore) window.MemeOceanCore.selectFruit(selectedFruit);
    notify3d(fruitCatalog[selectedFruit].name + ' equipada — ' + fruitCatalog[selectedFruit].alias);
    if (uiFruit) uiFruit.textContent = 'FRUTA: ' + fruitCatalog[selectedFruit].alias.toUpperCase();
  }

  function unlockFruit(name) {
    if (!fruitCatalog[name] || fruitInventory.includes(name)) return false;
    if (window.MemeOceanCore) window.MemeOceanCore.unlockFruit(name);
    else fruitInventory.push(name);
    syncCoreProgress();
    notify3d('Nova fruta: ' + fruitCatalog[name].name + ' (' + fruitCatalog[name].alias + ')! Toque FRUTA para equipar.');
    return true;
  }

  function updateCombat(dt, t) {
    if (attackSwing > 0) {
      attackSwing = Math.max(0, attackSwing - dt);
      if (!attackSwing) {
        rig.arms[1].rotation.x = 0;
        rig.arms[1].rotation.z = 0;
      }
    }
    enemies.forEach(enemy => {
      if (!enemy.alive) return;
      enemy.hit = Math.max(0, enemy.hit - dt);
      const distance = Math.hypot(enemy.group.position.x - player.x, enemy.group.position.z - player.z);
      if (distance > 4.8) {
        enemy.group.position.x += (enemy.homeX - enemy.group.position.x) * Math.min(1, dt * 1.5);
        enemy.group.position.z += (enemy.homeZ - enemy.group.position.z) * Math.min(1, dt * 1.5);
      }
      enemy.group.rotation.y = Math.atan2(player.x - enemy.group.position.x, player.z - enemy.group.position.z);
      enemy.group.position.y = terrainHeight(enemy.group.position.x, enemy.group.position.z) + Math.sin(t * 2 + enemy.phase) * 0.035;
      enemy.group.userData.body.position.y = 1.95 + (enemy.hit ? 0.16 : 0);
    });
    for (let i = effects.length - 1; i >= 0; i--) {
      const fx = effects[i];
      fx.life -= dt;
      if (fx.expand) {
        const progress = 1 - Math.max(0, fx.life) / fx.maxLife;
        const scale = 1 + progress * (fx.object.isTorus ? 9 : 5);
        fx.object.scale.setScalar(scale);
        if (fx.object.material) fx.object.material.opacity = Math.max(0, 1 - progress);
      }
      if (fx.vy) fx.object.position.y += fx.vy * dt;
      if (fx.vx) fx.object.position.x += fx.vx * dt;
      if (fx.vz) fx.object.position.z += fx.vz * dt;
      if (fx.spin) fx.object.rotation.y += fx.spin * dt;
      if (fx.swing) fx.object.rotation.x += dt * 7;
      if (fx.life <= 0) {
        scene.remove(fx.object);
        if (fx.object.geometry) fx.object.geometry.dispose();
        if (fx.object.material) fx.object.material.dispose();
        effects.splice(i, 1);
      }
    }
  }

  function makePickup(x, z, kind) {
    const group = new THREE.Group();
    group.position.set(x, terrainHeight(x, z) + 1.35, z);
    const color = kind === 'fruit' ? 0xf06c93 : 0xffd14e;
    const orb = new THREE.Mesh(
      kind === 'fruit' ? new THREE.DodecahedronGeometry(0.62, 0) : new THREE.TorusGeometry(0.48, 0.15, 9, 20),
      new THREE.MeshLambertMaterial({ color: color, emissive: 0x000000, emissiveIntensity: 0 })
    );
    group.add(orb);
    // Sem luz pontual em cada pickup: remove halos fortes no cenário.
    scene.add(group);
    pickups.push({ group: group, x: x, z: z, kind: kind, phase: x * 0.23 + z * 0.17, active: true });
  }

  function buildWorld() {
    makeOcean();
    makeTerrain();
    makeMountainAndVegetation();
    makeTown();
    makeDockAndLighthouse();
    makeBoat();

    makeCloud(-95, 33, -85, 3.2);
    makeCloud(72, 38, -110, 2.5);
    makeCloud(110, 30, 58, 2.2);
    makeCloud(-72, 29, 98, 2.6);

    makeLocalAvatar();
    makeCombatIsland();
    makePickup(7, 19, 'coin');
    makePickup(24, 12, 'coin');
    makePickup(-24, 8, 'coin');
  }

  function notify3d(text) {
    if (!uiMessage) return;
    uiMessage.textContent = text;
    uiMessage.classList.add('show');
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => uiMessage.classList.remove('show'), 1800);
  }

  let ui, uiMessage, joystick, joystickKnob, rotateHint, uiFruit;
  function makeUI() {
    if (ui) return;
    ui = document.createElement('div');
    ui.className = 'mo3d-ui';
    ui.innerHTML =
      '<div class="mo3d-head"><div class="mo3d-title"><b>MEME OCEAN</b>ILHA DO COMEÇO · EXPLORAÇÃO</div></div>' +
      '<div class="mo3d-hint">WASD: mover · J: espada · Q: poder · arraste para olhar</div>' +
      '<div class="mo3d-controls"><div class="mo3d-knob"></div></div>' +
      '<div class="mo3d-actions"><button class="mo3d-action primary" data-act="attack">SOCO</button><button class="mo3d-action" data-act="sword" style="display:none">ESPADA</button><button class="mo3d-action" data-act="jump">PULAR</button><button class="mo3d-action" data-act="interact">PEGAR</button><button class="mo3d-action" data-act="camera">CÂMERA</button></div>' +
      '<div class="mo3d-message"></div><div class="mo3d-rotate">GIRE O CELULAR PARA A HORIZONTAL<br>PARA JOGAR EM 3D</div>';
    host.appendChild(ui);
    ui.querySelector('[data-act="jump"]').addEventListener('pointerdown', e => { e.preventDefault(); input.jump = true; });
    ui.querySelector('[data-act="jump"]').addEventListener('pointerup', () => { input.jump = false; });
    ui.querySelector('[data-act="jump"]').addEventListener('pointercancel', () => { input.jump = false; });
    ui.querySelector('[data-act="interact"]').addEventListener('click', interact);
    ui.querySelector('[data-act="attack"]').addEventListener('pointerdown', e => { e.preventDefault(); punchAttack(); });
    ui.querySelector('[data-act="sword"]').addEventListener('pointerdown', e => { e.preventDefault(); if (swordUnlocked) swordAttack(); });
    ui.querySelector('[data-act="camera"]').addEventListener('click', () => { cameraYaw = 0; cameraPitch = 0.24; notify3d('Câmera centralizada.'); });
    joystick = ui.querySelector('.mo3d-controls');
    joystickKnob = ui.querySelector('.mo3d-knob');
    uiMessage = ui.querySelector('.mo3d-message');
    const swordButton = ui.querySelector('[data-act="sword"]');
    if (swordButton && swordUnlocked) swordButton.style.display = 'block';

    joystick.addEventListener('pointerdown', e => {
      e.preventDefault();
      joystickPointer = e.pointerId;
      joystick.setPointerCapture(e.pointerId);
      updateJoystick(e);
    });
    joystick.addEventListener('pointermove', e => {
      if (e.pointerId === joystickPointer) updateJoystick(e);
    });
    const releaseStick = e => {
      if (e.pointerId !== joystickPointer) return;
      joystickPointer = null;
      input.x = 0; input.z = 0;
      joystickKnob.style.transform = 'translate(0px,0px)';
    };
    joystick.addEventListener('pointerup', releaseStick);
    joystick.addEventListener('pointercancel', releaseStick);
    rotateHint = ui.querySelector('.mo3d-hint');
  }

  function updateJoystick(e) {
    const rect = joystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const max = rect.width * 0.31;
    const dx = e.clientX - cx, dy = e.clientY - cy;
    const len = Math.hypot(dx, dy);
    const scale = len > max ? max / len : 1;
    const x = dx * scale, y = dy * scale;
    joystickKnob.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    input.x = x / max;
    input.z = y / max;
  }

  function connectMultiplayer() {
    if (multiplayerSocket && multiplayerSocket.readyState <= 1) return;
    if (!('WebSocket' in window)) { notify3d('Multiplayer não está disponível neste navegador.'); return; }
    const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
    try {
      multiplayerSocket = new WebSocket(scheme + '//' + location.host + '/multiplayer');
    } catch (err) {
      notify3d('Não foi possível iniciar o multiplayer.');
      return;
    }
    multiplayerSocket.addEventListener('open', () => notify3d('Conectado ao oceano multiplayer.'));
    multiplayerSocket.addEventListener('message', event => {
      let data;
      try { data = JSON.parse(event.data); } catch (_) { return; }
      if (data.type === 'welcome') multiplayerId = data.id;
      if (data.type !== 'players' || !Array.isArray(data.players)) return;
      const active = new Set();
      data.players.forEach(p => {
        if (!p || p.id === multiplayerId || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return;
        active.add(p.id);
        let entry = remotes.get(p.id);
        if (!entry) {
          entry = makeRemoteAvatar(p);
          remotes.set(p.id, entry);
        }
        entry.targetX = p.x;
        entry.targetZ = p.z;
      });
      for (const [id, entry] of remotes) {
        if (!active.has(id)) {
          scene.remove(entry.group);
          remotes.delete(id);
        }
      }
    });
    multiplayerSocket.addEventListener('close', () => {
      if (enabled) notify3d('Multiplayer desconectado.');
    });
    multiplayerSocket.addEventListener('error', () => {
      if (enabled) notify3d('Sem conexão multiplayer. O modo solo continua disponível.');
    });
  }

  function createScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x79c7f2);
    scene.fog = new THREE.Fog(0x79c7f2, 105, 310);

    camera = new THREE.PerspectiveCamera(66, 1, 0.1, 800);
    camera.position.set(0, 8, 12);

    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.15));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xe8f7ff, 0x6c7655, 0.72));
    const sun = new THREE.DirectionalLight(0xffefd0, 0.92);
    sun.position.set(-55, 90, 42);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -105;
    sun.shadow.camera.right = 105;
    sun.shadow.camera.top = 105;
    sun.shadow.camera.bottom = -105;
    sun.shadow.bias = -0.0004;
    scene.add(sun);

    buildWorld();
    makeUI();
    clock = new THREE.Clock();
    resize();
    window.addEventListener('resize', resize);
    connectMultiplayer();
  }

  function resize() {
    if (!renderer || !camera) return;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function onLookStart(e) {
    if (!enabled || !renderer || e.clientX < window.innerWidth * 0.38) return;
    if (e.target.closest && e.target.closest('.mo3d-ui')) return;
    lookPointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  function onLookMove(e) {
    if (!lookPointer || e.pointerId !== lookPointer.id) return;
    const dx = e.clientX - lookPointer.x;
    const dy = e.clientY - lookPointer.y;
    lookPointer.x = e.clientX;
    lookPointer.y = e.clientY;
    cameraYaw -= dx * 0.006;
    cameraPitch = clamp(cameraPitch + dy * 0.003, -0.05, 0.72);
  }
  function onLookEnd(e) {
    if (lookPointer && e.pointerId === lookPointer.id) lookPointer = null;
  }

  function readKeyboard() {
    let x = input.x, z = input.z;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (keys.has('w') || keys.has('arrowup')) z -= 1;
    if (keys.has('s') || keys.has('arrowdown')) z += 1;
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    return { x: x, z: z };
  }

  function movePlayer(dt) {
    const axis = readKeyboard();
    const moving = Math.hypot(axis.x, axis.z) > 0.08;
    player.moving = moving;
    if (moving) {
      const sin = Math.sin(cameraYaw), cos = Math.cos(cameraYaw);
      const dx = axis.x * cos + axis.z * sin;
      const dz = -axis.x * sin + axis.z * cos;
      const nextX = clamp(player.x + dx * speed * dt, WORLD.minX, WORLD.maxX);
      const nextZ = clamp(player.z + dz * speed * dt, WORLD.minZ, WORLD.maxZ);
      const nextField = islandField(nextX, nextZ);
      const nextGround = terrainHeight(nextX, nextZ);
      const currentGround = terrainHeight(player.x, player.z);
      // Colisão por heightfield: o mesmo relevo que desenha a ilha sustenta o personagem.
      // A borda e os degraus íngremes bloqueiam o movimento em vez de deixar atravessar o cenário.
      if (nextField < 1.055 && nextGround > -1.2 && nextGround - currentGround < 1.05 && !collidesWithWorld(nextX, nextZ)) {
        player.x = nextX;
        player.z = nextZ;
      }
      player.yaw = Math.atan2(dx, dz);
    }
    const floorY = terrainHeight(player.x, player.z);
    if (input.jump && player.onGround) {
      player.vy = 8.2;
      player.onGround = false;
    }
    if (!player.onGround || player.vy > 0) {
      player.y += player.vy * dt;
      player.vy -= 22 * dt;
    }
    if (player.y <= floorY) {
      player.y = floorY;
      player.vy = 0;
      player.onGround = true;
    } else {
      player.onGround = false;
    }
    avatar.position.set(player.x, player.y, player.z);
    avatar.rotation.y += Math.atan2(Math.sin(player.yaw - avatar.rotation.y), Math.cos(player.yaw - avatar.rotation.y)) * Math.min(1, dt * 12);
    const t = clock.elapsedTime;
    const swing = moving ? Math.sin(t * 11) * 0.55 : Math.sin(t * 2) * 0.025;
    rig.legs[0].rotation.x = swing;
    rig.legs[1].rotation.x = -swing;
    rig.arms[0].rotation.x = -swing * 0.7;
    rig.arms[1].rotation.x = swing * 0.7;
    rig.body.rotation.z = moving ? Math.sin(t * 11) * 0.035 : 0;
    rig.body.position.y = 1.95 + (moving && player.onGround ? Math.abs(Math.sin(t * 11)) * 0.08 : 0);
  }
  function updateCamera(dt) {
    const distance = 10.8;
    const horizontal = Math.cos(cameraPitch) * distance;
    const offsetX = Math.sin(cameraYaw) * horizontal;
    const offsetZ = Math.cos(cameraYaw) * horizontal;
    const desired = new THREE.Vector3(player.x + offsetX, player.y + 4.2 + Math.sin(cameraPitch) * distance, player.z + offsetZ);
    camera.position.lerp(desired, 1 - Math.pow(0.001, dt));
    camera.lookAt(player.x, player.y + 2.2, player.z);
  }

  function updateWater(t) {
    const attr = sea.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const x = seaBase[i * 3], z = seaBase[i * 3 + 2];
      attr.array[i * 3 + 1] = Math.sin(x * 0.055 + t * 0.85) * 0.16 + Math.cos(z * 0.06 - t * 0.7) * 0.12;
    }
    attr.needsUpdate = true;
    sea.geometry.computeVertexNormals();
  }

  function updatePickups(t, dt) {
    pickups.forEach(p => {
      if (!p.active) return;
      p.group.position.y = terrainHeight(p.x, p.z) + 1.35 + Math.sin(t * 2.1 + p.phase) * 0.25;
      p.group.rotation.y += dt * 0.9;
    });
  }

  function interact() {
    const now = performance.now();
    if (now - lastInteract < 350) return;
    lastInteract = now;
    let nearest = null, best = 4.2;
    pickups.forEach(p => {
      if (!p.active) return;
      const d = Math.hypot(player.x - p.x, player.z - p.z);
      if (d < best) { best = d; nearest = p; }
    });
    if (!nearest) {
      notify3d('Chegue perto de um brilho para coletar.');
      return;
    }
    nearest.active = false;
    scene.remove(nearest.group);
    if (nearest.kind === 'fruit') {
      const choices = Object.keys(fruitCatalog).filter(name => !fruitInventory.includes(name));
      if (choices.length) {
        unlockFruit(choices[Math.floor(Math.random() * choices.length)]);
      } else {
        if (window.MemeOceanCore) { window.MemeOceanCore.addCoins(40); syncCoreProgress(); }
        else playerCoins += 40;
        notify3d('Fruta repetida: +40 moedas!');
      }
    } else {
      if (window.MemeOceanCore) { window.MemeOceanCore.collectCoins(10); syncCoreProgress(); }
      else playerCoins += 10;
      notify3d('Moeda coletada! +10 moedas.');
    }
  }

  function updateRemotePlayers(dt) {
    for (const entry of remotes.values()) {
      entry.group.position.x += (entry.targetX - entry.group.position.x) * Math.min(1, dt * 12);
      entry.group.position.z += (entry.targetZ - entry.group.position.z) * Math.min(1, dt * 12);
    }
  }

  function sendPosition(t) {
    if (!multiplayerSocket || multiplayerSocket.readyState !== WebSocket.OPEN || t - lastSend < 0.1) return;
    multiplayerSocket.send(JSON.stringify({ type: 'move', x: player.x, z: player.z, name: 'Capitão Maré' }));
    lastSend = t;
  }

  function animate() {
    if (!enabled) return;
    raf = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.04);
    const t = clock.elapsedTime;
    movePlayer(dt);
    updateCamera(dt);
    updateWater(t);
    updatePickups(t, dt);
    updateCombat(dt, t);
    updateRemotePlayers(dt);
    clouds.forEach(c => { c.group.position.x = c.x + Math.sin(t * 0.08 + c.phase) * 3; });
    sendPosition(t);
    renderer.render(scene, camera);
  }

  const onKeyDown = e => {
    const key = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
    keys.add(key);
    if (key === ' ' || key === 'space') input.jump = true;
    if (key === 'e') interact();
    if (key === 'j' || key === 'f') punchAttack();
  };
  const onKeyUp = e => {
    const key = e.key.toLowerCase();
    keys.delete(key);
    if (key === ' ' || key === 'space') input.jump = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointermove', onLookMove);
  window.addEventListener('pointerup', onLookEnd);
  window.addEventListener('pointercancel', onLookEnd);

  function activate() {
    if (!THREE) {
      const toast = document.getElementById('toast');
      if (toast) { toast.textContent = 'Three.js não carregou. Confira a internet e tente novamente.'; toast.classList.add('show'); }
      return false;
    }
    if (!started) {
      try { createScene(); started = true; }
      catch (err) {
        console.error('[Meme Ocean 3D]', err);
        const toast = document.getElementById('toast');
        if (toast) { toast.textContent = 'Não foi possível iniciar o 3D neste aparelho.'; toast.classList.add('show'); }
        return false;
      }
    }
    enabled = true;
    host.classList.add('mo3d-full');
    host.style.display = 'block';
    map2d.style.display = 'none';
    document.body.style.overflow = 'hidden';
    modeButton.textContent = '🌊 Modo 2D';
    modeButton.setAttribute('aria-pressed', 'true');
    resize();
    if (renderer.domElement.setPointerCapture) renderer.domElement.addEventListener('pointerdown', onLookStart);
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        const request = document.documentElement.requestFullscreen();
        if (request && request.catch) request.catch(() => {});
      }
    } catch (_) {}
    clock.getDelta();
    animate();
    notify3d('Use o direcional para andar e arraste a tela para olhar ao redor.');
    return true;
  }

  function deactivate() {
    enabled = false;
    cancelAnimationFrame(raf);
    keys.clear();
    input.x = 0; input.z = 0; input.jump = false;
    joystickPointer = null; lookPointer = null;
    host.classList.remove('mo3d-full');
    host.style.display = 'none';
    map2d.style.display = 'block';
    document.body.style.overflow = '';
    modeButton.textContent = '🌴 Modo 3D';
    modeButton.setAttribute('aria-pressed', 'false');
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  modeButton.addEventListener('click', () => { if (!enabled) activate(); });
  host.style.display = 'block';
  map2d.style.display = 'none';
  // Inicialização resiliente: o script pode ser carregado depois do evento load.
  let threeLoadStarted = false;
  function loadThreeFallback() {
    if (window.THREE) { THREE = window.THREE; return Promise.resolve(true); }
    if (threeLoadStarted) return new Promise(resolve => {
      const check = () => window.THREE ? (THREE = window.THREE, resolve(true)) : window.setTimeout(check, 250);
      check();
    });
    threeLoadStarted = true;
    const sources = [
      'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js',
      'https://unpkg.com/three@0.128.0/build/three.min.js'
    ];
    return new Promise(resolve => {
      let index = 0;
      const next = () => {
        if (window.THREE) { THREE = window.THREE; resolve(true); return; }
        if (index >= sources.length) { resolve(false); return; }
        const script = document.createElement('script');
        script.src = sources[index++];
        script.onload = () => { THREE = window.THREE; resolve(!!THREE); };
        script.onerror = next;
        document.head.appendChild(script);
      };
      next();
    });
  }
  async function boot3D() {
    if (enabled) return;
    host.style.display = 'block';
    host.style.minHeight = '100vh';
    map2d.style.display = 'none';
    if (!THREE) {
      const status = document.getElementById('toast');
      if (status) { status.textContent = 'Preparando o mundo 3D...'; status.classList.add('show'); }
      const loaded = await loadThreeFallback();
      if (!loaded) {
        if (status) status.textContent = 'Não foi possível carregar o motor 3D. Verifique a conexão e recarregue.';
        return;
      }
    }
    const start = () => {
      const ok = activate();
      if (!ok) { host.style.display = 'block'; map2d.style.display = 'none'; }
    };
    if (window.requestAnimationFrame) window.requestAnimationFrame(start);
    else window.setTimeout(start, 80);
  }
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    window.setTimeout(boot3D, 180);
  } else {
    document.addEventListener('DOMContentLoaded', () => window.setTimeout(boot3D, 180), { once: true });
  }
  window.addEventListener('pageshow', () => {
    if (!enabled) window.setTimeout(boot3D, 180);
  });
})();