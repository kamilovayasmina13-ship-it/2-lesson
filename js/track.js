/**
 * BLUR RACING - Track & Environment Generator
 * Generates closed 3D racing circuit with neon barriers, tunnels, city skyline, and powerup pods.
 */

class RaceTrack {
  constructor(scene) {
    this.scene = scene;
    this.trackWidth = 24;
    this.curveResolution = 300;
    this.curve = null;
    this.trackMesh = null;
    this.barriers = [];
    this.powerupPods = [];
    this.checkpoints = [];
    this.totalLength = 0;
    this.minimapPoints = [];
    this.neonSigns = [];

    this.createCurve();
    this.buildTrackMesh();
    this.buildBarriers();
    this.buildTunnel();
    this.buildCitySkyline();
    this.buildCheckpoints();
    this.buildPowerupPods();
  }

  createCurve() {
    // A high-speed dynamic circuit with chicanes, hairpins, long straights and banked curves
    const rawPoints = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(80, 0, -120),
      new THREE.Vector3(200, 2, -260),
      new THREE.Vector3(380, 5, -280),
      new THREE.Vector3(520, 8, -160),
      new THREE.Vector3(560, 4, 20),
      new THREE.Vector3(450, 0, 180),
      new THREE.Vector3(300, -2, 280),
      new THREE.Vector3(120, 0, 360),
      new THREE.Vector3(-100, 3, 380),
      new THREE.Vector3(-300, 6, 260),
      new THREE.Vector3(-420, 2, 80),
      new THREE.Vector3(-400, 0, -120),
      new THREE.Vector3(-280, 0, -260),
      new THREE.Vector3(-120, 0, -150)
    ];

    this.curve = new THREE.CatmullRomCurve3(rawPoints, true, 'catmullrom', 0.5);
    this.totalLength = this.curve.getLength();

    // Cache minimap 2D points
    this.minimapPoints = [];
    for (let i = 0; i <= 100; i++) {
      const p = this.curve.getPointAt(i / 100);
      this.minimapPoints.push({ x: p.x, z: p.z });
    }
  }

  buildTrackMesh() {
    const points = this.curve.getPoints(this.curveResolution);
    const geometry = new THREE.BufferGeometry();
    const vertices = [];
    const uvs = [];
    const normals = [];
    const indices = [];

    const halfW = this.trackWidth / 2;

    for (let i = 0; i <= this.curveResolution; i++) {
      const t = i / this.curveResolution;
      const point = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const normal = new THREE.Vector3().crossVectors(tangent, up).normalize();

      // Left edge
      const leftPt = new THREE.Vector3().addVectors(point, normal.clone().multiplyScalar(halfW));
      // Right edge
      const rightPt = new THREE.Vector3().addVectors(point, normal.clone().multiplyScalar(-halfW));

      vertices.push(leftPt.x, leftPt.y + 0.05, leftPt.z);
      vertices.push(rightPt.x, rightPt.y + 0.05, rightPt.z);

      uvs.push(0, t * 60);
      uvs.push(1, t * 60);

      normals.push(0, 1, 0);
      normals.push(0, 1, 0);

      if (i < this.curveResolution) {
        const i1 = i * 2;
        const i2 = i * 2 + 1;
        const i3 = (i + 1) * 2;
        const i4 = (i + 1) * 2 + 1;

        indices.push(i1, i2, i3);
        indices.push(i2, i4, i3);
      }
    }

    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setIndex(indices);

    // Procedural Dark Asphalt Texture with Neon Grid Lines
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Dark asphalt base
    ctx.fillStyle = '#0a0d14';
    ctx.fillRect(0, 0, 512, 512);

    // Road grain
    for (let j = 0; j < 3000; j++) {
      const lum = Math.floor(Math.random() * 20 + 10);
      ctx.fillStyle = `rgb(${lum},${lum + 5},${lum + 12})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }

    // Side Neon Curbs
    ctx.fillStyle = '#00f0ff';
    ctx.fillRect(0, 0, 24, 512);
    ctx.fillStyle = '#ff0055';
    ctx.fillRect(512 - 24, 0, 24, 512);

    // Yellow / White Center Dashed Line
    ctx.fillStyle = '#ffe600';
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(252, y + 10, 8, 44);
    }

    const roadTexture = new THREE.CanvasTexture(canvas);
    roadTexture.wrapS = THREE.RepeatWrapping;
    roadTexture.wrapT = THREE.RepeatWrapping;
    roadTexture.repeat.set(1, 100);

    const roadMaterial = new THREE.MeshStandardMaterial({
      map: roadTexture,
      roughness: 0.5,
      metalness: 0.3
    });

    this.trackMesh = new THREE.Mesh(geometry, roadMaterial);
    this.trackMesh.receiveShadow = true;
    this.scene.add(this.trackMesh);

    // Ground plane / Cyberpunk Grid floor
    const groundGeo = new THREE.PlaneGeometry(2400, 2400, 80, 80);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x030610,
      roughness: 0.9,
      metalness: 0.1,
      wireframe: false
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.5;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Start / Finish Line Banner & Gantry
    this.buildStartFinishLine();
  }

  buildStartFinishLine() {
    const startPoint = this.curve.getPointAt(0);
    const tangent = this.curve.getTangentAt(0).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const normal = new THREE.Vector3().crossVectors(tangent, up).normalize();

    // Arch Gantry
    const gantryGroup = new THREE.Group();

    // Pillars
    const pillarGeo = new THREE.BoxGeometry(1.5, 12, 1.5);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.8, roughness: 0.2 });

    const pLeft = new THREE.Mesh(pillarGeo, pillarMat);
    pLeft.position.set(normal.x * 14, 6, normal.z * 14);
    gantryGroup.add(pLeft);

    const pRight = new THREE.Mesh(pillarGeo, pillarMat);
    pRight.position.set(-normal.x * 14, 6, -normal.z * 14);
    gantryGroup.add(pRight);

    // Top Crossbar
    const barGeo = new THREE.BoxGeometry(30, 2.5, 2);
    const bar = new THREE.Mesh(barGeo, pillarMat);
    bar.position.set(0, 11, 0);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), normal);
    gantryGroup.add(bar);

    // Glowing Holographic "START / FINISH" Banner
    const bannerCanvas = document.createElement('canvas');
    bannerCanvas.width = 512;
    bannerCanvas.height = 128;
    const bCtx = bannerCanvas.getContext('2d');
    bCtx.fillStyle = '#ff0055';
    bCtx.fillRect(0, 0, 512, 128);
    bCtx.fillStyle = '#00f0ff';
    bCtx.font = 'bold 44px Orbitron, sans-serif';
    bCtx.textAlign = 'center';
    bCtx.textBaseline = 'middle';
    bCtx.fillText('★ BLUR GRAND PRIX ★', 256, 64);

    const bannerTex = new THREE.CanvasTexture(bannerCanvas);
    const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex, transparent: true, opacity: 0.95 });
    const bannerMesh = new THREE.Mesh(new THREE.PlaneGeometry(22, 3), bannerMat);
    bannerMesh.position.set(0, 10.5, 0.5);
    bannerMesh.quaternion.copy(bar.quaternion);
    gantryGroup.add(bannerMesh);

    // Checkered Finish decal on track
    const checkCanvas = document.createElement('canvas');
    checkCanvas.width = 256;
    checkCanvas.height = 128;
    const cCtx = checkCanvas.getContext('2d');
    const sq = 32;
    for (let x = 0; x < 256; x += sq) {
      for (let y = 0; y < 128; y += sq) {
        cCtx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#ffffff' : '#000000';
        cCtx.fillRect(x, y, sq, sq);
      }
    }
    const checkTex = new THREE.CanvasTexture(checkCanvas);
    const checkMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(this.trackWidth - 1, 6),
      new THREE.MeshBasicMaterial({ map: checkTex, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    checkMesh.rotation.x = -Math.PI / 2;
    checkMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    checkMesh.position.set(startPoint.x, startPoint.y + 0.1, startPoint.z);
    this.scene.add(checkMesh);

    gantryGroup.position.copy(startPoint);
    this.scene.add(gantryGroup);
  }

  buildBarriers() {
    const samples = 180;
    const halfW = this.trackWidth / 2 + 0.8;

    const barrierGeo = new THREE.BoxGeometry(1.2, 2.2, 5);
    const neonMatCyan = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.6,
      roughness: 0.2
    });
    const neonMatPink = new THREE.MeshStandardMaterial({
      color: 0xff0055,
      emissive: 0xff0055,
      emissiveIntensity: 0.6,
      roughness: 0.2
    });

    for (let i = 0; i < samples; i++) {
      const t = i / samples;
      const pt = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const normal = new THREE.Vector3().crossVectors(tangent, up).normalize();

      // Left Barrier
      const bLeft = new THREE.Mesh(barrierGeo, (i % 2 === 0) ? neonMatCyan : neonMatPink);
      const leftPos = new THREE.Vector3().addVectors(pt, normal.clone().multiplyScalar(halfW));
      bLeft.position.set(leftPos.x, leftPos.y + 1.1, leftPos.z);
      bLeft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      this.scene.add(bLeft);
      this.barriers.push({ pos: bLeft.position, radius: 2.5 });

      // Right Barrier
      const bRight = new THREE.Mesh(barrierGeo, (i % 2 === 0) ? neonMatPink : neonMatCyan);
      const rightPos = new THREE.Vector3().addVectors(pt, normal.clone().multiplyScalar(-halfW));
      bRight.position.set(rightPos.x, rightPos.y + 1.1, rightPos.z);
      bRight.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      this.scene.add(bRight);
      this.barriers.push({ pos: bRight.position, radius: 2.5 });

      // Neon Chevrons on major curves
      if (i % 15 === 0) {
        this.addChevronSign(pt, normal, tangent, halfW + 3);
      }
    }
  }

  addChevronSign(pt, normal, tangent, offset) {
    const signGroup = new THREE.Group();
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 4),
      new THREE.MeshBasicMaterial({
        color: 0xffcc00,
        side: THREE.DoubleSide
      })
    );
    signGroup.add(signMesh);
    const signPos = new THREE.Vector3().addVectors(pt, normal.clone().multiplyScalar(offset));
    signGroup.position.set(signPos.x, signPos.y + 4, signPos.z);
    signGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    this.scene.add(signGroup);
    this.neonSigns.push(signGroup);
  }

  buildTunnel() {
    // Tunnel section between t = 0.35 and t = 0.50
    const tunnelGroup = new THREE.Group();
    const ringSegments = 24;
    const ringGeo = new THREE.TorusGeometry(16, 0.8, 8, 24, Math.PI);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.8
    });

    for (let i = 0; i < ringSegments; i++) {
      const t = 0.35 + (i / ringSegments) * 0.15;
      const pt = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(pt.x, pt.y, pt.z);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      ring.rotation.z = Math.PI / 2;
      tunnelGroup.add(ring);
    }
    this.scene.add(tunnelGroup);
  }

  buildCitySkyline() {
    const cityGroup = new THREE.Group();
    const buildingGeo = new THREE.BoxGeometry(1, 1, 1);

    const bMat1 = new THREE.MeshStandardMaterial({ color: 0x080e1e, roughness: 0.3, metalness: 0.8 });
    const bMat2 = new THREE.MeshStandardMaterial({ color: 0x120a22, roughness: 0.3, metalness: 0.8 });

    // Procedural neon windows
    for (let i = 0; i < 90; i++) {
      const angle = (i / 90) * Math.PI * 2;
      const radius = 280 + Math.random() * 320;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      const width = 25 + Math.random() * 40;
      const depth = 25 + Math.random() * 40;
      const height = 60 + Math.random() * 180;

      const building = new THREE.Mesh(buildingGeo, (i % 2 === 0) ? bMat1 : bMat2);
      building.scale.set(width, height, depth);
      building.position.set(x, height / 2, z);
      cityGroup.add(building);

      // Glowing antenna / rooftop neon edge
      if (Math.random() > 0.4) {
        const roofLight = new THREE.Mesh(
          new THREE.BoxGeometry(width * 0.9, 2, depth * 0.9),
          new THREE.MeshBasicMaterial({
            color: (Math.random() > 0.5) ? 0x00f0ff : 0xff0055
          })
        );
        roofLight.position.set(x, height + 1, z);
        cityGroup.add(roofLight);
      }
    }
    this.scene.add(cityGroup);
  }

  buildCheckpoints() {
    // 120 dense checkpoints around circuit for high-precision racing progress and collision
    this.checkpoints = [];
    const count = 120;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const point = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const normal = new THREE.Vector3().crossVectors(tangent, up).normalize();

      this.checkpoints.push({
        index: i,
        t: t,
        point: point,
        tangent: tangent,
        normal: normal,
        radius: this.trackWidth / 2
      });
    }
  }

  buildPowerupPods() {
    // 12 powerup clusters placed strategically on track
    const podTValues = [0.08, 0.16, 0.25, 0.33, 0.42, 0.52, 0.60, 0.70, 0.78, 0.88, 0.95];
    this.powerupPods = [];

    // All 8 Blur Powerup Types:
    const types = ['nitro', 'shunt', 'mine', 'shock', 'barge', 'shield', 'bolt', 'repair'];

    const podColors = {
      nitro: 0x00ff66,
      shunt: 0xff3b30,
      mine: 0xff9500,
      shock: 0x00c7ff,
      barge: 0xaf52de,
      shield: 0x5856d6,
      bolt: 0xffcc00,
      repair: 0x34c759
    };

    podTValues.forEach((t, podIndex) => {
      const pt = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const normal = new THREE.Vector3().crossVectors(tangent, up).normalize();

      // 3 pods across track width (left, center, right)
      const offsets = [-6, 0, 6];

      offsets.forEach((offset, subIdx) => {
        const type = types[(podIndex * 3 + subIdx) % types.length];
        const color = podColors[type];

        const podGroup = new THREE.Group();

        // Glowing Diamond / Holographic Icon
        const iconGeo = new THREE.OctahedronGeometry(1.4, 0);
        const iconMat = new THREE.MeshStandardMaterial({
          color: color,
          emissive: color,
          emissiveIntensity: 1.0,
          roughness: 0.1,
          metalness: 0.9,
          wireframe: false
        });
        const iconMesh = new THREE.Mesh(iconGeo, iconMat);
        podGroup.add(iconMesh);

        // Ground halo disc
        const haloGeo = new THREE.RingGeometry(1.6, 2.2, 16);
        const haloMat = new THREE.MeshBasicMaterial({
          color: color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.6
        });
        const haloMesh = new THREE.Mesh(haloGeo, haloMat);
        haloMesh.rotation.x = -Math.PI / 2;
        haloMesh.position.y = -1.2;
        podGroup.add(haloMesh);

        const pos = new THREE.Vector3().addVectors(pt, normal.clone().multiplyScalar(offset));
        podGroup.position.set(pos.x, pos.y + 1.8, pos.z);

        this.scene.add(podGroup);

        this.powerupPods.push({
          mesh: podGroup,
          iconMesh: iconMesh,
          type: type,
          pos: podGroup.position,
          active: true,
          respawnTimer: 0,
          baseY: pos.y + 1.8
        });
      });
    });
  }

  update(deltaTime) {
    // Animate powerup pods (spin and bobbing)
    const time = performance.now() * 0.003;
    for (let pod of this.powerupPods) {
      if (!pod.active) {
        pod.respawnTimer -= deltaTime;
        if (pod.respawnTimer <= 0) {
          pod.active = true;
          pod.mesh.visible = true;
        }
      } else {
        pod.iconMesh.rotation.y += deltaTime * 2.5;
        pod.iconMesh.rotation.x += deltaTime * 1.5;
        pod.mesh.position.y = pod.baseY + Math.sin(time + pod.pos.x) * 0.35;
      }
    }
  }

  // Get accurate track centerline projection and lateral distance
  getTrackProgress(position) {
    const N = this.checkpoints.length;
    let closestCp = 0;
    let minCpDistSq = Infinity;

    for (let i = 0; i < N; i++) {
      const dx = position.x - this.checkpoints[i].point.x;
      const dz = position.z - this.checkpoints[i].point.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minCpDistSq) {
        minCpDistSq = dSq;
        closestCp = i;
      }
    }

    // Check adjacent segments (prev to curr, curr to next)
    const iNext = (closestCp + 1) % N;
    const iPrev = (closestCp - 1 + N) % N;

    const proj1 = this.projectOnSegment(position, this.checkpoints[closestCp].point, this.checkpoints[iNext].point);
    const proj2 = this.projectOnSegment(position, this.checkpoints[iPrev].point, this.checkpoints[closestCp].point);

    const d1Sq = (position.x - proj1.x) ** 2 + (position.z - proj1.z) ** 2;
    const d2Sq = (position.x - proj2.x) ** 2 + (position.z - proj2.z) ** 2;

    const bestProj = d1Sq < d2Sq ? proj1 : proj2;
    const lateralDist = Math.sqrt(Math.min(d1Sq, d2Sq));

    return {
      checkpointIndex: closestCp,
      distanceToCenter: lateralDist,
      centerPoint: bestProj,
      checkpoint: this.checkpoints[closestCp]
    };
  }

  projectOnSegment(p, a, b) {
    const abX = b.x - a.x;
    const abZ = b.z - a.z;
    const apX = p.x - a.x;
    const apZ = p.z - a.z;
    const abLenSq = abX * abX + abZ * abZ;

    if (abLenSq === 0) return a.clone();

    let t = (apX * abX + apZ * abZ) / abLenSq;
    t = Math.max(0, Math.min(1, t));

    return new THREE.Vector3(
      a.x + t * abX,
      a.y + t * (b.y - a.y),
      a.z + t * abZ
    );
  }
}
