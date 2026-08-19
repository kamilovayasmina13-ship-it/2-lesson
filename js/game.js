/**
 * BLUR RACING - Main Game Engine
 * Orchestrates Scene, Camera, Physics, AI, Inputs, HUD, Minimap and Game Loop.
 */

class GameEngine {
  constructor() {
    this.canvas = document.getElementById('renderCanvas');
    this.state = 'MENU'; // MENU, COUNTDOWN, RACING, PAUSED, FINISHED
    this.selectedCarKey = 'apex';
    this.selectedDifficulty = 'pro';
    this.totalLaps = 3;

    // Three.js Core
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.clock = new THREE.Clock();

    // Game Entities
    this.track = null;
    this.particleSystem = null;
    this.powerupManager = null;
    this.playerCar = null;
    this.aiDrivers = [];
    this.allCars = [];

    // Camera settings
    this.cameraOffset = new THREE.Vector3(0, 3.6, -7.5);
    this.cameraLookOffset = new THREE.Vector3(0, 1.2, 8.0);
    this.currentFov = 65;
    this.screenShake = 0;
    this.rearviewActive = false;

    // Race Timing & Stats
    this.raceTime = 0;
    this.lapStartTime = 0;
    this.bestLapTime = Infinity;
    this.countdownTimer = 3;

    // Inputs
    this.keys = {};
    this.touchSteer = 0;
    this.touchGas = 0;

    // Minimap Canvas
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;

    this.initThree();
    this.initEvents();
    this.initUI();
    this.setupMenuShowcase();

    // Start render loop
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  initThree() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050814);
    this.scene.fog = new THREE.FogExp2(0x050814, 0.0025);

    this.camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.5, 1200);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0x223355, 0.9);
    this.scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xaaccff, 1.2);
    dirLight.position.set(100, 200, 50);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    this.scene.add(dirLight);

    // Systems
    this.particleSystem = new ParticleSystem(this.scene);
    this.powerupManager = new PowerupManager(this.scene, this.particleSystem);
    this.track = new RaceTrack(this.scene);

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  setupMenuShowcase() {
    if (this.playerCar) {
      this.scene.remove(this.playerCar.mesh);
    }
    this.playerCar = new Car(this.scene, this.particleSystem, this.selectedCarKey, true);
    this.playerCar.position.set(0, 0, 0);
    this.playerCar.updateTransform();

    this.camera.position.set(0, 3.5, -8.5);
    this.camera.lookAt(0, 0.8, 0);
  }

  startRace() {
    if (window.soundEngine) {
      window.soundEngine.init();
      window.soundEngine.resume();
      window.soundEngine.startMusic();
    }

    // Reset entities
    if (this.playerCar) this.scene.remove(this.playerCar.mesh);
    this.aiDrivers.forEach(ai => this.scene.remove(ai.car.mesh));
    this.aiDrivers = [];
    this.allCars = [];
    this.powerupManager.clearAll();

    // 1. Spawn Player
    this.playerCar = new Car(this.scene, this.particleSystem, this.selectedCarKey, true);
    this.allCars.push(this.playerCar);

    // 2. Spawn AI Rivals with diverse cars
    const aiPresets = ['viper', 'titan', 'phantom', 'apex', 'viper'];
    const startPoint = this.track.curve.getPointAt(0);
    const startTangent = this.track.curve.getTangentAt(0).normalize();
    const startNormal = new THREE.Vector3(0, 1, 0).cross(startTangent).normalize();
    const startHeading = Math.atan2(startTangent.x, startTangent.z);

    // Grid positions (2x3 starting grid)
    const gridOffsets = [
      { side: -3.5, back: 0 },    // Pole Position: Player
      { side: 3.5, back: -10 },   // AI 1
      { side: -3.5, back: -20 },  // AI 2
      { side: 3.5, back: -30 },   // AI 3
      { side: -3.5, back: -40 },  // AI 4
      { side: 3.5, back: -50 }    // AI 5
    ];

    // Place Player on Grid
    const playerStartPos = startPoint.clone()
      .addScaledVector(startNormal, gridOffsets[0].side)
      .addScaledVector(startTangent, gridOffsets[0].back);
    this.playerCar.spawn(playerStartPos, startHeading);

    // Place AIs on Grid
    for (let i = 0; i < 5; i++) {
      const preset = aiPresets[i % aiPresets.length];
      const aiCar = new Car(this.scene, this.particleSystem, preset, false);
      const aiStartPos = startPoint.clone()
        .addScaledVector(startNormal, gridOffsets[i + 1].side)
        .addScaledVector(startTangent, gridOffsets[i + 1].back);

      aiCar.spawn(aiStartPos, startHeading);
      this.allCars.push(aiCar);

      const driver = new AIDriver(aiCar, this.track, this.powerupManager, this.selectedDifficulty);
      this.aiDrivers.push(driver);
    }

    // Set State directly to RACING so the player can immediately drive!
    this.state = 'RACING';
    this.raceTime = 0;
    this.lapStartTime = 0;
    this.bestLapTime = Infinity;

    // Show HUD, Hide Menus
    document.getElementById('main-menu').classList.add('hidden');
    document.getElementById('car-select-menu').classList.add('hidden');
    document.getElementById('pause-menu').classList.add('hidden');
    document.getElementById('results-screen').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');

    this.showCombatFeedback('GO! GO! GO!', '#00ff88');
  }

  // --- INPUT HANDLING ---

  initEvents() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.key) this.keys[e.key.toLowerCase()] = true;

      // Handle direct key shortcuts (supports both EN and RU layouts)
      if (e.code === 'KeyQ' || e.key === 'q' || e.key === 'й' || e.key === 'Й') {
        if (this.playerCar) this.playerCar.cycleActiveSlot(-1);
      } else if (e.code === 'KeyE' || e.key === 'e' || e.key === 'у' || e.key === 'У') {
        if (this.playerCar) this.playerCar.cycleActiveSlot(1);
      } else if (e.code === 'Digit1' || e.key === '1') {
        if (this.playerCar) this.playerCar.activeSlot = 0;
      } else if (e.code === 'Digit2' || e.key === '2') {
        if (this.playerCar) this.playerCar.activeSlot = 1;
      } else if (e.code === 'Digit3' || e.key === '3') {
        if (this.playerCar) this.playerCar.activeSlot = 2;
      } else if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        this.firePlayerPowerup('forward');
      } else if (e.code === 'KeyB' || e.key === 'b' || e.key === 'и' || e.key === 'И') {
        this.firePlayerPowerup('backward');
      } else if (e.code === 'KeyC' || e.key === 'c' || e.key === 'с' || e.key === 'С') {
        this.rearviewActive = !this.rearviewActive;
      } else if (e.code === 'KeyR' || e.key === 'r' || e.key === 'к' || e.key === 'К') {
        if (this.playerCar && !this.playerCar.isWrecked) {
          this.playerCar.wreck();
        }
      } else if (e.code === 'Escape') {
        this.togglePause();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (e.key) this.keys[e.key.toLowerCase()] = false;
    });
  }

  firePlayerPowerup(direction = 'forward') {
    if (!this.playerCar || this.state !== 'RACING') return;
    const used = this.playerCar.usePowerup(direction);
    if (used) {
      const result = this.powerupManager.fire(this.playerCar, used.type, this.allCars, this.track, used.direction);
      if (result) {
        this.showCombatFeedback(`${result.name} ACTIVATED!`, result.color);
        this.triggerScreenShake(0.3);
      }
    }
  }

  updatePlayerInputs() {
    if (!this.playerCar || this.state !== 'RACING') {
      if (this.playerCar) {
        this.playerCar.throttle = 0;
        this.playerCar.steering = 0;
        this.playerCar.handbrake = false;
      }
      return;
    }

    // Steering (Support WASD, Arrows and Russian keyboard layout ФЫВА)
    let steer = 0;
    if (this.keys['KeyA'] || this.keys['ArrowLeft'] || this.keys['a'] || this.keys['ф'] || this.keys['Ф']) steer += 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight'] || this.keys['d'] || this.keys['в'] || this.keys['В']) steer -= 1;
    if (this.touchSteer !== 0) steer = this.touchSteer;
    this.playerCar.steering = steer;

    // Throttle / Brake
    let throttle = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp'] || this.keys['w'] || this.keys['ц'] || this.keys['Ц']) throttle += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown'] || this.keys['s'] || this.keys['ы'] || this.keys['Ы']) throttle -= 1;
    if (this.touchGas !== 0) throttle = this.touchGas;
    this.playerCar.throttle = throttle;

    // Handbrake / Drift
    this.playerCar.handbrake = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.keys['shift']);
  }

  // --- MAIN LOOP ---

  animate() {
    requestAnimationFrame(this.animate);
    const deltaTime = Math.min(this.clock.getDelta(), 0.1);

    if (this.state === 'MENU') {
      // Rotate car showcase in menu
      if (this.playerCar) {
        this.playerCar.heading += deltaTime * 0.6;
        this.playerCar.updateTransform();
      }
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'RACING') {
      this.raceTime += deltaTime;
      this.updatePlayerInputs();

      // 1. Update Cars Physics
      this.allCars.forEach(car => car.updatePhysics(deltaTime, this.track));

      // 2. Update AI Drivers
      this.aiDrivers.forEach(ai => ai.update(deltaTime, this.allCars));

      // 3. Update Weapons & Projectiles
      this.powerupManager.update(deltaTime, this.allCars);

      // 4. Update Particle VFX
      this.particleSystem.update(deltaTime);

      // 5. Update Track & Powerup Pods
      this.track.update(deltaTime);

      // 6. Handle Car vs Car Collisions
      this.resolveCarCollisions();

      // 7. Check Powerup Pod Pickups
      this.checkPodPickups();

      // 8. Calculate Race Positions & Laps
      this.updateRaceStandings();

      // 9. Update HUD & Minimap
      this.updateHUD();
      this.drawMinimap();
    }

    // Camera tracking & Dynamic FOV
    this.updateCamera(deltaTime);

    // Render Scene
    this.renderer.render(this.scene, this.camera);
  }

  updateCamera(deltaTime) {
    if (!this.playerCar) return;

    // Calculate desired position behind player car
    const yaw = this.playerCar.heading + (this.rearviewActive ? Math.PI : 0);
    const forwardVec = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const upVec = new THREE.Vector3(0, 1, 0);

    const desiredPos = this.playerCar.position.clone()
      .subScaledVector(forwardVec, this.rearviewActive ? -7.5 : 7.5)
      .addScaledVector(upVec, 3.4);

    // Smooth camera damping
    this.camera.position.lerp(desiredPos, deltaTime * 10);

    // Camera look target ahead of car
    const lookTarget = this.playerCar.position.clone()
      .addScaledVector(forwardVec, this.rearviewActive ? -8.0 : 8.0)
      .addScaledVector(upVec, 1.2);

    // Add screen shake
    if (this.screenShake > 0) {
      this.screenShake -= deltaTime * 2;
      this.camera.position.x += (Math.random() - 0.5) * this.screenShake * 0.8;
      this.camera.position.y += (Math.random() - 0.5) * this.screenShake * 0.8;
    }

    this.camera.lookAt(lookTarget);

    // Dynamic FOV speed expansion
    const speedRatio = Math.min(1.0, Math.abs(this.playerCar.speed) / this.playerCar.stats.maxSpeed);
    const targetFov = 65 + speedRatio * 18 + (this.playerCar.isNitroActive ? 12 : 0);
    this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, deltaTime * 6);
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
  }

  triggerScreenShake(intensity = 0.5) {
    this.screenShake = Math.max(this.screenShake, intensity);
  }

  // --- CAR VS CAR COLLISIONS ---

  resolveCarCollisions() {
    for (let i = 0; i < this.allCars.length; i++) {
      for (let j = i + 1; j < this.allCars.length; j++) {
        const c1 = this.allCars[i];
        const c2 = this.allCars[j];
        if (c1.isWrecked || c2.isWrecked) continue;

        const dist = c1.position.distanceTo(c2.position);
        const minDist = 3.2;

        if (dist < minDist && dist > 0.001) {
          const overlap = minDist - dist;
          const normal = c1.position.clone().sub(c2.position).normalize();

          // Separate cars
          c1.position.addScaledVector(normal, overlap * 0.5);
          c2.position.addScaledVector(normal, -overlap * 0.5);

          // Kinetic bump impulse
          const relSpeed = c1.speed - c2.speed;
          if (Math.abs(relSpeed) > 5) {
            c1.takeDamage(4);
            c2.takeDamage(4);
            this.particleSystem.createSparks(c1.position, normal, 8, 0xffcc00);
            if (c1.isPlayer || c2.isPlayer) {
              if (window.soundEngine) window.soundEngine.playImpact();
              this.triggerScreenShake(0.2);
            }
          }
        }
      }
    }
  }

  // --- POWER-UP POD PICKUP ---

  checkPodPickups() {
    this.track.powerupPods.forEach((pod) => {
      if (!pod.active) return;

      this.allCars.forEach((car) => {
        if (car.isWrecked) return;
        if (car.position.distanceTo(pod.pos) < 3.2) {
          const picked = car.pickupPowerup(pod.type);
          if (picked) {
            pod.active = false;
            pod.mesh.visible = false;
            pod.respawnTimer = 6.0; // 6s respawn pod

            if (car.isPlayer) {
              if (window.soundEngine) window.soundEngine.playPickup();
              this.showCombatFeedback(`ACQUIRED ${pod.type.toUpperCase()}!`, '#00f0ff');
            }
          }
        }
      });
    });
  }

  // --- STANDINGS & PROGRESS ---

  updateRaceStandings() {
    // Sort all cars by lap and checkpoint progress
    this.allCars.forEach((car) => {
      const progress = this.track.getTrackProgress(car.position);

      // Lap advancement detection
      if (car.checkpointIndex > this.track.checkpoints.length - 4 && progress.checkpointIndex < 3) {
        car.currentLap++;
        if (car.isPlayer) {
          const lapTime = this.raceTime - this.lapStartTime;
          this.lapStartTime = this.raceTime;
          if (lapTime < this.bestLapTime) this.bestLapTime = lapTime;

          if (car.currentLap > this.totalLaps) {
            this.finishRace();
          } else {
            this.showCombatFeedback(`LAP ${car.currentLap} / ${this.totalLaps}!`, '#00ff88');
          }
        }
      }

      car.checkpointIndex = progress.checkpointIndex;
      car.totalDistance = car.currentLap * 10000 + progress.checkpointIndex * 100 - progress.distanceToCenter;
    });

    // Sort descending
    const sorted = [...this.allCars].sort((a, b) => b.totalDistance - a.totalDistance);
    sorted.forEach((car, idx) => {
      car.racePosition = idx + 1;
    });
  }

  finishRace() {
    this.state = 'FINISHED';
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('results-screen').classList.remove('hidden');

    const finalPos = this.playerCar.racePosition;
    document.getElementById('final-pos-text').innerText = `${finalPos}${this.getSuffix(finalPos)} PLACE`;
    document.getElementById('final-pos-text').style.color = finalPos === 1 ? '#ffe600' : (finalPos <= 3 ? '#00f0ff' : '#ff0055');

    const m = Math.floor(this.raceTime / 60);
    const s = (this.raceTime % 60).toFixed(2);
    document.getElementById('final-time-text').innerText = `${m}:${s < 10 ? '0' : ''}${s}`;

    const bm = Math.floor(this.bestLapTime / 60);
    const bs = (this.bestLapTime % 60).toFixed(2);
    document.getElementById('best-lap-text').innerText = isFinite(this.bestLapTime) ? `${bm}:${bs < 10 ? '0' : ''}${bs}` : '--:--';
  }

  getSuffix(n) {
    if (n === 1) return 'ST';
    if (n === 2) return 'ND';
    if (n === 3) return 'RD';
    return 'TH';
  }

  // --- HUD & MINIMAP UPDATES ---

  updateHUD() {
    if (!this.playerCar) return;

    // 1. Position & Lap
    const posElem = document.getElementById('hud-pos');
    const lapElem = document.getElementById('hud-lap');
    if (posElem) posElem.innerText = this.playerCar.racePosition;
    if (lapElem) lapElem.innerText = `${Math.min(this.totalLaps, this.playerCar.currentLap)} / ${this.totalLaps}`;

    // 2. Speedometer (KM/H) & Gear
    const kmh = Math.round(Math.abs(this.playerCar.speed) * 3.6);
    const speedElem = document.getElementById('hud-speed');
    const gearElem = document.getElementById('hud-gear');
    if (speedElem) speedElem.innerText = kmh;
    if (gearElem) gearElem.innerText = `GEAR ${this.playerCar.gear}`;

    // 3. Health Bar
    const healthPercent = (this.playerCar.health / this.playerCar.stats.maxHealth) * 100;
    const healthFill = document.getElementById('health-fill');
    if (healthFill) {
      healthFill.style.width = `${healthPercent}%`;
      if (this.playerCar.isShielded) {
        healthFill.style.background = 'linear-gradient(90deg, #5856d6, #00f0ff)';
      } else if (healthPercent > 50) {
        healthFill.style.background = 'linear-gradient(90deg, #00ff88, #00f0ff)';
      } else if (healthPercent > 25) {
        healthFill.style.background = 'linear-gradient(90deg, #ff9500, #ffe600)';
      } else {
        healthFill.style.background = 'linear-gradient(90deg, #ff0055, #ff3b30)';
      }
    }

    // 4. Power-Up Inventory Slots (3 Slots)
    const slotIcons = {
      nitro: '⚡',
      shunt: '🔴',
      mine: '💣',
      shock: '🌩️',
      barge: '💥',
      shield: '🛡️',
      bolt: '🏹',
      repair: '🔧'
    };

    for (let i = 0; i < 3; i++) {
      const slotElem = document.getElementById(`powerup-slot-${i}`);
      const type = this.playerCar.slots[i];
      if (!slotElem) continue;

      slotElem.className = 'powerup-slot';
      if (i === this.playerCar.activeSlot) slotElem.classList.add('active');

      if (type) {
        slotElem.classList.add(`p-${type}`);
        slotElem.innerHTML = `
          <span class="slot-key">${i + 1}</span>
          <span class="slot-icon">${slotIcons[type] || '★'}</span>
          <span class="slot-name">${type}</span>
        `;
      } else {
        slotElem.classList.add('empty');
        slotElem.innerHTML = `
          <span class="slot-key">${i + 1}</span>
          <span class="slot-icon" style="opacity:0.2;">◈</span>
        `;
      }
    }
  }

  drawMinimap() {
    if (!this.minimapCtx || !this.track) return;
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;

    ctx.clearRect(0, 0, w, h);

    // Track bounds mapping to canvas
    const scale = 0.16;
    const cx = w / 2;
    const cy = h / 2;

    // Draw Track Line
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    this.track.minimapPoints.forEach((pt, i) => {
      const mx = cx + pt.x * scale;
      const my = cy + pt.z * scale;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.stroke();

    // Draw AI Rivals (Red / Orange dots)
    this.aiDrivers.forEach((ai) => {
      if (ai.car.isWrecked) return;
      const mx = cx + ai.car.position.x * scale;
      const my = cy + ai.car.position.z * scale;
      ctx.fillStyle = '#ff0055';
      ctx.beginPath();
      ctx.arc(mx, my, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw Active Mines
    this.powerupManager.mines.forEach((m) => {
      const mx = cx + m.position.x * scale;
      const my = cy + m.position.z * scale;
      ctx.fillStyle = '#ff9500';
      ctx.beginPath();
      ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw Player (Cyan Glowing Arrow)
    if (this.playerCar && !this.playerCar.isWrecked) {
      const px = cx + this.playerCar.position.x * scale;
      const py = cy + this.playerCar.position.z * scale;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-this.playerCar.heading);

      ctx.fillStyle = '#00ff88';
      ctx.shadowColor = '#00ff88';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4, 5);
      ctx.lineTo(0, 3);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  showCombatFeedback(text, color = '#00f0ff') {
    const container = document.getElementById('combat-feed');
    if (!container) return;
    container.innerHTML = '';
    const alert = document.createElement('div');
    alert.className = 'combat-alert';
    alert.style.color = color;
    alert.innerText = text;
    container.appendChild(alert);
    setTimeout(() => {
      if (alert.parentNode) alert.parentNode.removeChild(alert);
    }, 1400);
  }

  togglePause() {
    if (this.state === 'RACING') {
      this.state = 'PAUSED';
      document.getElementById('pause-menu').classList.remove('hidden');
    } else if (this.state === 'PAUSED') {
      this.state = 'RACING';
      document.getElementById('pause-menu').classList.add('hidden');
    }
  }

  // --- UI & BUTTON EVENT LISTENERS ---

  initUI() {
    // Menu Buttons
    document.getElementById('btn-quick-race').onclick = () => this.startRace();
    document.getElementById('btn-car-select').onclick = () => {
      document.getElementById('main-menu').classList.add('hidden');
      document.getElementById('car-select-menu').classList.remove('hidden');
    };
    document.getElementById('btn-car-back').onclick = () => {
      document.getElementById('car-select-menu').classList.add('hidden');
      document.getElementById('main-menu').classList.remove('hidden');
    };
    document.getElementById('btn-start-selected').onclick = () => this.startRace();

    // Car Carousel Select
    const carKeys = ['apex', 'viper', 'titan', 'phantom'];
    let curCarIdx = 0;

    const updateCarDisplay = () => {
      this.selectedCarKey = carKeys[curCarIdx];
      const stats = CAR_PRESETS[this.selectedCarKey];
      document.getElementById('car-name-display').innerText = stats.name;
      document.getElementById('car-class-display').innerText = stats.class;
      document.getElementById('stat-speed').style.width = `${(stats.maxSpeed / 85) * 100}%`;
      document.getElementById('stat-accel').style.width = `${(stats.acceleration / 45) * 100}%`;
      document.getElementById('stat-handling').style.width = `${(stats.handling / 3.6) * 100}%`;
      document.getElementById('stat-armor').style.width = `${(stats.maxHealth / 150) * 100}%`;
      this.setupMenuShowcase();
    };

    document.getElementById('btn-prev-car').onclick = () => {
      curCarIdx = (curCarIdx - 1 + carKeys.length) % carKeys.length;
      updateCarDisplay();
    };
    document.getElementById('btn-next-car').onclick = () => {
      curCarIdx = (curCarIdx + 1) % carKeys.length;
      updateCarDisplay();
    };

    // Difficulty buttons
    document.querySelectorAll('.diff-btn').forEach((btn) => {
      btn.onclick = (e) => {
        document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedDifficulty = btn.dataset.diff;
      };
    });

    // Pause & Results buttons
    document.getElementById('btn-resume').onclick = () => this.togglePause();
    document.getElementById('btn-restart').onclick = () => this.startRace();
    document.getElementById('btn-quit').onclick = () => {
      this.state = 'MENU';
      document.getElementById('pause-menu').classList.add('hidden');
      document.getElementById('hud').classList.add('hidden');
      document.getElementById('main-menu').classList.remove('hidden');
      if (window.soundEngine) {
        window.soundEngine.stopCarSound();
        window.soundEngine.stopMusic();
      }
      this.setupMenuShowcase();
    };
    document.getElementById('btn-race-again').onclick = () => this.startRace();
    document.getElementById('btn-results-menu').onclick = () => {
      document.getElementById('results-screen').classList.add('hidden');
      document.getElementById('main-menu').classList.remove('hidden');
      this.state = 'MENU';
      this.setupMenuShowcase();
    };

    // Audio Mute toggle button
    const muteBtn = document.getElementById('btn-toggle-sound');
    if (muteBtn) {
      muteBtn.onclick = () => {
        if (window.soundEngine) {
          const isMuted = window.soundEngine.toggleMute();
          muteBtn.innerText = isMuted ? 'UNMUTE AUDIO' : 'MUTE AUDIO';
        }
      };
    }

    // Touch controls for mobile/tablet
    const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    if (isTouch) {
      document.getElementById('touch-controls').style.display = 'flex';
      document.getElementById('touch-left').ontouchstart = () => this.touchSteer = 1;
      document.getElementById('touch-left').ontouchend = () => this.touchSteer = 0;
      document.getElementById('touch-right').ontouchstart = () => this.touchSteer = -1;
      document.getElementById('touch-right').ontouchend = () => this.touchSteer = 0;
      document.getElementById('touch-gas').ontouchstart = () => this.touchGas = 1;
      document.getElementById('touch-gas').ontouchend = () => this.touchGas = 0;
      document.getElementById('touch-brake').ontouchstart = () => this.touchGas = -1;
      document.getElementById('touch-brake').ontouchend = () => this.touchGas = 0;
      document.getElementById('touch-fire').ontouchstart = () => this.firePlayerPowerup('forward');
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.game = new GameEngine();
});
