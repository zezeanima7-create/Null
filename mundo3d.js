(function () {
  'use strict';

  const host = document.getElementById('world3d');
  const button = document.getElementById('mode3dBtn');
  const map2d = document.getElementById('world');
  if (!host || !button || !map2d) return;

  let renderer, scene, camera, avatar, sea, seaBase, clock, frame = 0;
  let started = false, enabled = false;
  const keys = new Set();
  const moveButtons = new Map();
  const pickups = [];
  const remotePlayers = new Map();
  let multiplayerSocket = null;
  let multiplayerId = null;
  let lastNetworkSend = 0;
  const clouds = [];
  const speed = 10;
  const player = { x: 0, z: 8, moving: false };
  const THREE = window.THREE;

  function notify(message) {
    const toast = document.getElementById('toast');
    if (toast) {
      toast.textContent = message;
      toast.classList.add('show');
      setTimeout(() => toast.classList.remove('show'), 2200);
    }
  }

  function material(color, roughness = 0.82) {
    return new THREE.MeshStandardMaterial({ color, roughness });
  }

  function box(parent, w, h, d, color, x, y, z, mat = null) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || material(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function sphere(parent, r, color, x, y, z, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), material(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function makePalm(x, z, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.42, 5.8, 9),
      material(0x96613b)
    );
    trunk.position.y = 2.7;
    trunk.rotation.z = -0.08;
    trunk.castShadow = true;
    g.add(trunk);
    const top = new THREE.Group();
    top.position.y = 5.45;
    g.add(top);
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.72, 4.9, 7),
        material(i % 2 ? 0x258b58 : 0x39a966)
      );
      leaf.position.y = -1.85;
      leaf.rotation.z = Math.PI / 2 + (Math.PI * 2 * i / 7);
      leaf.rotation.x = 0.25;
      leaf.scale.set(0.55, 1, 1.25);
      leaf.castShadow = true;
      top.add(leaf);
    }
    scene.add(g);
  }

  function makeCloud(x, y, z, scale = 1) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.scale.setScalar(scale);
    const white = material(0xffffff, 1);
    [[0,0,0,1.4],[1.2,0.1,0.1,1],[-1.1,-0.1,0.1,0.9],[0.25,0.55,0,1.05]].forEach(p => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(p[3], 16, 12), white);
      m.position.set(p[0], p[1], p[2]);
      group.add(m);
    });
    scene.add(group);
    clouds.push({ group, x, z, drift: 0.25 + Math.random() * 0.2 });
  }


  // Cenário premium: detalhes de praia, cais, pedras, flores e iluminação.
  function makeCylinder(parent, top, bottom, height, color, x, y, z, segments = 12) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(top, bottom, height, segments),
      material(color)
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function makeLog(parent, x1, y1, z1, x2, y2, z2, radius, color) {
    const a = new THREE.Vector3(x1, y1, z1);
    const b = new THREE.Vector3(x2, y2, z2);
    const direction = new THREE.Vector3().subVectors(b, a);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.82, radius, direction.length(), 8),
      material(color)
    );
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function makeFlower(x, z, color, size = 1) {
    const group = new THREE.Group();
    group.position.set(x, 0.78, z);
    group.scale.setScalar(size);
    makeCylinder(group, 0.035, 0.05, 0.48, 0x347c43, 0, 0.22, 0, 7);
    const center = sphere(group, 0.12, 0xffd45c, 0, 0.52, 0, 1, 0.8, 1);
    center.castShadow = false;
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      const petal = sphere(group, 0.16, color, Math.cos(a) * 0.16, 0.53, Math.sin(a) * 0.16, 1.2, 0.7, 1);
      petal.castShadow = false;
    }
    scene.add(group);
  }

  function makeReed(x, z, height = 1) {
    const group = new THREE.Group();
    group.position.set(x, 0.72, z);
    for (let i = 0; i < 3; i++) {
      const stem = makeCylinder(group, 0.025, 0.04, height * (0.7 + i * 0.12), 0x47884b, (i - 1) * 0.13, height * 0.34, 0, 6);
      stem.rotation.z = (i - 1) * 0.16;
      const tip = sphere(group, 0.13, 0x8a6848, (i - 1) * 0.13, height * 0.72, 0, 0.7, 1.5, 0.7);
      tip.castShadow = false;
    }
    scene.add(group);
  }

  function makeDock() {
    const dock = new THREE.Group();
    dock.position.set(7.2, 0.48, 8.8);
    dock.rotation.y = -0.48;
    const wood = material(0x9b633b);
    for (let i = 0; i < 7; i++) {
      const plank = box(dock, 1.05, 0.18, 5.8, 0x9b633b, (i - 3) * 0.98, 0, 0, wood);
      plank.castShadow = true;
    }
    for (let x of [-2.8, 2.8]) {
      for (let z of [-2.3, 2.3]) {
        makeCylinder(dock, 0.16, 0.2, 1.5, 0x70452e, x, -0.55, z, 8);
      }
    }
    // Boias de segurança nas laterais do cais.
    [-2.2, 2.2].forEach((z, i) => {
      const buoy = new THREE.Mesh(
        new THREE.TorusGeometry(0.34, 0.12, 8, 18),
        material(i ? 0xffd45d : 0xff795e)
      );
      buoy.position.set(i ? 3.15 : -3.15, 0.35, z);
      buoy.rotation.x = Math.PI / 2;
      dock.add(buoy);
    });
    scene.add(dock);
  }

  function makeRockCluster(x, z, scale = 1) {
    const group = new THREE.Group();
    group.position.set(x, 0.65, z);
    group.scale.setScalar(scale);
    const shades = [0x71877d, 0x87958b, 0x5c756d, 0xa0a18a];
    for (let i = 0; i < 5; i++) {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.55 + (i % 3) * 0.2, 0),
        material(shades[i % shades.length])
      );
      rock.position.set(Math.sin(i * 2.4) * 0.72, (i % 2) * 0.24, Math.cos(i * 2.4) * 0.65);
      rock.rotation.set(i * 0.3, i * 0.7, i * 0.2);
      rock.scale.set(1.15, 0.72 + (i % 2) * 0.25, 0.9);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }
    scene.add(group);
  }

  function makeLantern(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0.75, z);
    makeCylinder(group, 0.12, 0.18, 1.6, 0x62452f, 0, 0.8, 0, 8);
    const cage = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.62, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x243b4b, metalness: 0.55, roughness: 0.35 })
    );
    cage.position.y = 1.75;
    group.add(cage);
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffd77a })
    );
    glow.position.y = 1.75;
    group.add(glow);
    const light = new THREE.PointLight(0xffc66e, 0.65, 7);
    light.position.y = 1.8;
    group.add(light);
    scene.add(group);
  }

  function makeBeachDetails() {
    // Faixa de areia com conchas e pequenas marcas naturais.
    for (let i = 0; i < 34; i++) {
      const a = i * 2.399;
      const r = 11.4 + (i % 4) * 0.65;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.82;
      if (x < -8 && z < -5) continue;
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.13 + (i % 3) * 0.035, 10, 8),
        material(i % 2 ? 0xf6dfb5 : 0xd9a7a0)
      );
      shell.position.set(x, 0.78, z);
      shell.scale.set(1.4, 0.45, 0.8);
      shell.rotation.y = a;
      shell.castShadow = false;
      scene.add(shell);
    }

    const flowerColors = [0xff8eb0, 0xffdf70, 0xc8a4ff, 0xffffff];
    for (let i = 0; i < 20; i++) {
      const a = i * 2.4;
      const r = 6.2 + (i % 4) * 1.1;
      makeFlower(Math.cos(a) * r, Math.sin(a) * r * 0.78, flowerColors[i % flowerColors.length], 0.65 + (i % 3) * 0.16);
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.1;
      const r = 9.5 + (i % 3);
      makeReed(Math.cos(a) * r, Math.sin(a) * r * 0.8, 0.8 + (i % 3) * 0.2);
    }
  }

  function makeIslandLandmarks() {
    makeDock();
    makeLantern(-8.2, 6.8);
    makeLantern(8.5, -6.4);
    makeRockCluster(-10.5, -2.5, 1.2);
    makeRockCluster(10.4, 3.2, 0.9);
    makeRockCluster(-2.5, 10.1, 0.8);
    makeBeachDetails();

    // Pequeno caminho de pedras até a cabana.
    for (let i = 0; i < 8; i++) {
      const stone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.48, 0.12, 8),
        material(0xb9aa8d)
      );
      stone.position.set(-1.8 + i * 0.55, 0.79, 5.2 - i * 0.72);
      stone.rotation.y = i * 0.4;
      stone.receiveShadow = true;
      scene.add(stone);
    }
  }

  function makeFarIsland(x, z, radius, tint, palmCount = 2) {
    const island = new THREE.Group();
    island.position.set(x, -0.7, z);
    const sand = new THREE.Mesh(new THREE.SphereGeometry(radius, 28, 18), material(0xd7bd83));
    sand.scale.set(1, 0.42, 0.82);
    sand.position.y = -0.2;
    island.add(sand);
    const green = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.78, 28, 16), material(tint));
    green.scale.set(1, 0.42, 0.82);
    green.position.y = 0.05;
    island.add(green);
    for (let i = 0; i < palmCount; i++) {
      const palm = new THREE.Group();
      palm.position.set((i - (palmCount - 1) / 2) * radius * 0.55, radius * 0.28, 0);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, radius * 0.72, 7), material(0x95613e));
      trunk.position.y = radius * 0.36;
      trunk.rotation.z = -0.1;
      palm.add(trunk);
      for (let j = 0; j < 5; j++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.32, radius * 0.65, 6), material(0x32945c));
        leaf.position.y = radius * 0.72;
        leaf.rotation.z = Math.PI / 2 + j * Math.PI * 2 / 5;
        palm.add(leaf);
      }
      island.add(palm);
    }
    scene.add(island);
  }

  function makeIsland() {
    const beach = new THREE.Mesh(
      new THREE.SphereGeometry(18, 48, 28),
      material(0xe6c27a)
    );
    beach.scale.set(1, 0.4, 0.83);
    beach.position.set(0, -0.3, 0);
    beach.receiveShadow = true;
    scene.add(beach);

    const grass = new THREE.Mesh(
      new THREE.SphereGeometry(15.3, 48, 24),
      material(0x3b9c59)
    );
    grass.scale.set(1, 0.43, 0.84);
    grass.position.set(0, 0.08, 0);
    grass.receiveShadow = true;
    scene.add(grass);

    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(12.8, 48),
      material(0x56b867)
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.7;
    scene.add(inner);

    for (let i = 0; i < 13; i++) {
      const a = i * Math.PI * 2 / 13;
      const radius = 10.7 + Math.sin(i * 2.1) * 1.5;
      makePalm(Math.cos(a) * radius, Math.sin(a) * radius, 0.75 + (i % 3) * 0.12);
    }

    // Cabana colorida no centro da ilha.
    box(scene, 4.2, 2.7, 3.6, 0xd9a35e, -4, 2.05, -2);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(3.2, 2.4, 4),
      material(0x9a4937)
    );
    roof.position.set(-4, 4.45, -2);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    scene.add(roof);
    box(scene, 0.9, 1.8, 0.14, 0x58351f, -4, 1.55, -3.83);

    // Pedras e arbustos.
    for (let i = 0; i < 18; i++) {
      const a = i * 2.399;
      const r = 7 + (i % 4) * 1.1;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (x < -7 && z < -5) continue;
      sphere(scene, 0.65 + (i % 3) * 0.16, i % 2 ? 0x66806b : 0x7b8879, x, 0.72, z, 1.3, 0.8, 1);
      if (i % 2 === 0) sphere(scene, 0.72, 0x31874c, x + 0.45, 1.15, z - 0.25, 1, 0.9, 1);
    }

    makeIslandLandmarks();

    // Pequenas ilhas ao longe.
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI * 2 / 7;
      const x = Math.cos(a) * (42 + (i % 2) * 8);
      const z = Math.sin(a) * (42 + (i % 2) * 8);
      const islet = new THREE.Mesh(
        new THREE.SphereGeometry(7 + (i % 3), 24, 14),
        material(0x4aa66b)
      );
      islet.scale.y = 0.4;
      islet.position.set(x, -1.1, z);
      scene.add(islet);
    }
    makeFarIsland(-48, -34, 9, 0x3e9c61, 3);
    makeFarIsland(53, -16, 7, 0x4a9b68, 2);
    makeFarIsland(-35, 48, 8, 0x438d59, 2);
  }


  function makeRemoteAvatar(data) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.25,1.55,.75), material(0xf0a34a));
    body.position.y=1.95; group.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1,1,.9), material(0xf2bd91));
    head.position.y=3.25; group.add(head);
    group.position.set(data.x,0,data.z);
    scene.add(group);
    return group;
  }

  function connectMultiplayer() {
    if (multiplayerSocket && multiplayerSocket.readyState <= 1) return;
    const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
    multiplayerSocket = new WebSocket(scheme + '//' + location.host + '/multiplayer');
    multiplayerSocket.addEventListener('open', () => notify('Conectado ao multiplayer.'));
    multiplayerSocket.addEventListener('message', event => {
      let data; try { data=JSON.parse(event.data); } catch (_) { return; }
      if (data.type === 'welcome') multiplayerId=data.id;
      if (data.type === 'players' && Array.isArray(data.players)) {
        const active = new Set();
        data.players.forEach(p => {
          if (p.id === multiplayerId) return;
          active.add(p.id);
          let entry=remotePlayers.get(p.id);
          if (!entry) { entry={group:makeRemoteAvatar(p),name:p.name}; remotePlayers.set(p.id,entry); }
          entry.group.position.set(p.x,0,p.z);
          entry.name=p.name;
        });
        for (const [id,entry] of remotePlayers) if (!active.has(id)) {
          scene.remove(entry.group); remotePlayers.delete(id);
        }
      }
    });
    multiplayerSocket.addEventListener('close', () => notify('Multiplayer desconectado.'));
    multiplayerSocket.addEventListener('error', () => notify('Não foi possível conectar ao multiplayer.'));
  }

  function makeAvatar() {
    avatar = new THREE.Group();
    const skin = material(0xf2bd91);
    const shirt = material(0x16a8b7);
    const pants = material(0x263a59);
    const dark = material(0x202635);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.65, 0.78), shirt);
    body.position.y = 2.0;
    body.castShadow = true;
    avatar.add(body);

    const head = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.02, 0.92), skin);
    head.position.y = 3.35;
    head.castShadow = true;
    avatar.add(head);

    const hair = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.25, 0.98), dark);
    hair.position.set(0, 3.91, 0);
    avatar.add(hair);

    const leftEye = sphere(avatar, 0.075, 0x17202b, -0.23, 3.45, 0.48, 1, 1, 0.35);
    const rightEye = sphere(avatar, 0.075, 0x17202b, 0.23, 3.45, 0.48, 1, 1, 0.35);
    leftEye.castShadow = rightEye.castShadow = false;

    const legs = [];
    [-0.38, 0.38].forEach(x => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.15, 0.54), pants);
      leg.position.set(x, 0.75, 0);
      leg.castShadow = true;
      avatar.add(leg);
      legs.push(leg);
    });
    const arms = [];
    [-0.94, 0.94].forEach(x => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.2, 0.42), shirt);
      arm.position.set(x, 2.05, 0);
      arm.castShadow = true;
      avatar.add(arm);
      arms.push(arm);
    });
    avatar.userData.legs = legs;
    avatar.userData.arms = arms;
    avatar.position.set(player.x, 0, player.z);
    scene.add(avatar);
  }

  function makePickup(x, z, color, type) {
    const group = new THREE.Group();
    group.position.set(x, 1.3, z);
    const orb = new THREE.Mesh(
      type === 'coin'
        ? new THREE.TorusGeometry(0.48, 0.16, 10, 24)
        : new THREE.SphereGeometry(0.52, 18, 14),
      new THREE.MeshStandardMaterial({
        color, emissive: color, emissiveIntensity: 0.22, metalness: type === 'coin' ? 0.55 : 0.05
      })
    );
    if (type === 'fruit') orb.scale.set(0.85, 1.15, 0.85);
    group.add(orb);
    const glow = new THREE.PointLight(color, 0.55, 4);
    group.add(glow);
    scene.add(group);
    pickups.push({ group, baseY: 1.3, phase: Math.random() * Math.PI * 2, orb });
  }

  function makeSea() {
    const geometry = new THREE.PlaneGeometry(240, 240, 44, 44);
    geometry.rotateX(-Math.PI / 2);
    seaBase = Float32Array.from(geometry.attributes.position.array);
    sea = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        color: 0x168eb9, roughness: 0.35, metalness: 0.12,
        transparent: true, opacity: 0.96
      })
    );
    sea.position.y = -1.2;
    sea.receiveShadow = true;
    scene.add(sea);
  }

  function init() {
    if (!THREE) {
      notify('O modo 3D não carregou. Verifique sua conexão e tente novamente.');
      return false;
    }
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x83d7ee);
    scene.fog = new THREE.Fog(0x83d7ee, 70, 175);

    camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 250);
    camera.position.set(0, 12, 22);

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch (error) {
      notify('Este navegador não conseguiu iniciar o modo 3D. Você ainda pode jogar no modo 2D.');
      return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xd9f5ff, 0x42734c, 1.45));
    const sun = new THREE.DirectionalLight(0xffedc8, 2.1);
    sun.position.set(-24, 38, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -35;
    sun.shadow.camera.right = 35;
    sun.shadow.camera.top = 35;
    sun.shadow.camera.bottom = -35;
    scene.add(sun);

    makeSea();
    makeIsland();
    makeAvatar();
    connectMultiplayer();

    makePickup(5.5, 2.5, 0xffd34e, 'coin');
    makePickup(-7.5, 4.0, 0x69e9ff, 'coin');
    makePickup(2.0, -7.0, 0xff598e, 'fruit');
    makePickup(9.5, -3.5, 0xffd34e, 'coin');

    makeCloud(-30, 22, -28, 2.4);
    makeCloud(24, 26, -36, 2);
    makeCloud(38, 19, 20, 1.8);

    clock = new THREE.Clock();
    resize();
    window.addEventListener('resize', resize);
    started = true;
    return true;
  }

  function resize() {
    if (!renderer || !camera) return;
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function setKey(code, down) {
    const key = code.toLowerCase();
    if (down) keys.add(key);
    else keys.delete(key);
  }

  window.addEventListener('keydown', e => {
    if (['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(e.key.toLowerCase())) {
      setKey(e.key, true);
    }
  });
  window.addEventListener('keyup', e => setKey(e.key, false));
  window.addEventListener('blur', () => keys.clear());

  document.querySelectorAll('[data-move]').forEach(btn => {
    const key = ({ up:'w', down:'s', left:'a', right:'d' })[btn.dataset.move];
    if (!key) return;
    const down = e => { e.preventDefault(); keys.add(key); };
    const up = e => { e.preventDefault(); keys.delete(key); };
    btn.addEventListener('pointerdown', down);
    ['pointerup','pointercancel','pointerleave'].forEach(type => btn.addEventListener(type, up));
  });

  function animate() {
    frame = requestAnimationFrame(animate);
    if (!enabled || !renderer) return;

    const dt = Math.min(clock.getDelta(), 0.04);
    const t = clock.elapsedTime;
    const xdir = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    const zdir = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    const length = Math.hypot(xdir, zdir);
    player.moving = length > 0;
    if (length) {
      player.x += (xdir / length) * speed * dt;
      player.z += (zdir / length) * speed * dt;
      player.x = Math.max(-13.2, Math.min(13.2, player.x));
      player.z = Math.max(-11.5, Math.min(11.5, player.z));
    }

    avatar.position.set(player.x, 0, player.z);
    if (length) avatar.rotation.y = Math.atan2(xdir, zdir);
    const swing = player.moving ? Math.sin(t * 12) * 0.52 : Math.sin(t * 2) * 0.035;
    avatar.userData.legs[0].rotation.x = swing;
    avatar.userData.legs[1].rotation.x = -swing;
    avatar.userData.arms[0].rotation.x = -swing * 0.75;
    avatar.userData.arms[1].rotation.x = swing * 0.75;
    avatar.position.y = player.moving ? Math.abs(Math.sin(t * 12)) * 0.08 : Math.sin(t * 2) * 0.035;

    if (multiplayerSocket && multiplayerSocket.readyState === WebSocket.OPEN && t - lastNetworkSend > 0.1) {
      multiplayerSocket.send(JSON.stringify({ type: 'move', x: player.x, z: player.z, name: 'Capitão Maré' }));
      lastNetworkSend = t;
    }

    // Ondas suaves, calculadas na malha para evitar shaders externos.
    const attr = sea.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const bx = seaBase[i * 3], bz = seaBase[i * 3 + 2];
      attr.array[i * 3 + 1] = Math.sin(bx * 0.11 + t * 1.15) * 0.18
        + Math.cos(bz * 0.095 - t) * 0.13;
    }
    attr.needsUpdate = true;
    sea.geometry.computeVertexNormals();

    pickups.forEach((p, i) => {
      p.group.position.y = p.baseY + Math.sin(t * 2.2 + p.phase) * 0.28;
      p.group.rotation.y += dt * (i % 2 ? -1.1 : 1.1);
    });
    clouds.forEach(c => {
      c.group.position.x = c.x + Math.sin(t * c.drift * 0.25) * 2;
    });

    const target = new THREE.Vector3(player.x, 2.2, player.z);
    const desired = new THREE.Vector3(player.x, 12.5, player.z + 19);
    camera.position.lerp(desired, 1 - Math.pow(0.001, dt));
    camera.lookAt(target);
    renderer.render(scene, camera);
  }

  button.addEventListener('click', () => {
    enabled = !enabled;
    if (enabled && !started && !init()) {
      enabled = false;
      return;
    }
    host.style.display = enabled ? 'block' : 'none';
    map2d.style.display = enabled ? 'none' : 'block';
    button.textContent = enabled ? '🗺️ Modo 2D' : '🌴 Modo 3D';
    button.setAttribute('aria-pressed', String(enabled));
    if (enabled) {
      resize();
      if (!frame) animate();
      notify('Modo 3D ativado. Use WASD, as setas ou os controles de toque.');
    } else {
      keys.clear();
      notify('Modo 2D ativado.');
    }
  });
})();
