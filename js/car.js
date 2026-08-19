/**
 * BLUR RACING - Vehicle 3D Model & Physics Engine
 * Handles driving physics, drifting, suspension roll, powerup inventory, damage & shield.
 */

const CAR_PRESETS = {
  apex: {
    id: 'apex',
    name: 'V8 APEX',
    class: 'BALANCED MUSCLE',
    color: 0xff3b00,
    neonColor: 0xffaa00,
    maxSpeed: 80,       // ~288 km/h
    acceleration: 48,
    handling: 3.2,
    driftGrip: 0.94,
    maxHealth: 120,
    shieldDuration: 6.0
  },
  viper: {
    id: 'viper',
    name: 'NEON VIPER',
    class: 'HYPER AGILITY',
    color: 0x00f0ff,
    neonColor: 0x00f0ff,
    maxSpeed: 88,       // ~316 km/h
    acceleration: 55,
    handling: 3.6,
    driftGrip: 0.90,
    maxHealth: 90,
    shieldDuration: 5.5
  },
  titan: {
    id: 'titan',
    name: 'TITAN BRAWLER',
    class: 'HEAVY ARMOR',
    color: 0xaf52de,
    neonColor: 0xff0055,
    maxSpeed: 72,       // ~260 km/h
    acceleration: 42,
    handling: 2.6,
    driftGrip: 0.96,
    maxHealth: 160,
    shieldDuration: 7.0
  },
  phantom: {
    id: 'phantom',
    name: 'PHANTOM GT',
    class: 'DRIFT SPECIALIST',
    color: 0x5856d6,
    neonColor: 0x00ff88,
    maxSpeed: 84,       // ~302 km/h
    acceleration: 50,
    handling: 3.4,
    driftGrip: 0.85,
    maxHealth: 100,
    shieldDuration: 6.0
  }
};

class Car {
  constructor(scene, particleSystem, presetKey = 'apex', isPlayer = false) {
    this.scene = scene;
    this.particleSystem = particleSystem;
    this.isPlayer = isPlayer;
    this.stats = { ...CAR_PRESETS[presetKey] };

    // Transform & Motion
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.heading = 0; // Yaw angle in radians
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;   // Forward speed

    // Controls input state
    this.throttle = 0; // -1 (reverse/brake) to 1 (full throttle)
    this.steering = 0; // -1 (left) to 1 (right)
    this.handbrake = false;

    // Drifting state
    this.isDrifting = false;
    this.driftAngle = 0;
    this.driftScore = 0;

    // Engine & Gear simulation
    this.gear = 1;
    this.rpm = 0.2; // 0.0 to 1.0

    // Combat & Power-Up state (Iconic Blur 3-slot inventory)
    this.slots = [null, null, null];
    this.activeSlot = 0;
    this.health = this.stats.maxHealth;
    this.isShielded = false;
    this.shieldTimer = 0;
    this.isNitroActive = false;
    this.nitroTimer = 0;
    this.isWrecked = false;
    this.respawnTimer = 0;
    this.lastSafePosition = new THREE.Vector3();
    this.lastSafeHeading = 0;

    // Race Progress
    this.currentLap = 1;
    this.checkpointIndex = 0;
    this.totalDistance = 0;
    this.racePosition = 1;

    // 3D Mesh hierarchy
    this.mesh = new THREE.Group();
    this.bodyMesh = null;
    this.wheels = [];
    this.shieldMesh = null;
    this.underglowLight = null;
    this.exhaustPipes = [];

    this.buildCarMesh();
    this.scene.add(this.mesh);
  }

  buildCarMesh() {
    const mainMat = new THREE.MeshStandardMaterial({
      color: this.stats.color,
      roughness: 0.15,
      metalness: 0.85
    });

    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x151820,
      roughness: 0.6,
      metalness: 0.4
    });

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x050d1a,
      roughness: 0.1,
      metalness: 0.9,
      transparent: true,
      opacity: 0.85
    });

    const neonMat = new THREE.MeshBasicMaterial({
      color: this.stats.neonColor
    });

    // 1. Lower Chassis
    const chassisGeo = new THREE.BoxGeometry(2.4, 0.6, 5.0);
    const chassis = new THREE.Mesh(chassisGeo, mainMat);
    chassis.position.y = 0.55;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.mesh.add(chassis);
    this.bodyMesh = chassis;

    // 2. Cabin / Cockpit Roof
    const cabinGeo = new THREE.BoxGeometry(2.0, 0.65, 2.6);
    const cabin = new THREE.Mesh(cabinGeo, glassMat);
    cabin.position.set(0, 1.05, -0.2);
    cabin.castShadow = true;
    this.mesh.add(cabin);

    // 3. Front Hood / Wedge
    const hoodGeo = new THREE.BoxGeometry(2.2, 0.35, 1.8);
    const hood = new THREE.Mesh(hoodGeo, mainMat);
    hood.position.set(0, 0.65, 1.6);
    hood.rotation.x = 0.08;
    hood.castShadow = true;
    this.mesh.add(hood);

    // 4. Rear Spoiler Wing
    const wingGeo = new THREE.BoxGeometry(2.4, 0.1, 0.6);
    const wing = new THREE.Mesh(wingGeo, carbonMat);
    wing.position.set(0, 1.35, -2.1);
    this.mesh.add(wing);

    const postGeo = new THREE.BoxGeometry(0.12, 0.5, 0.2);
    const postLeft = new THREE.Mesh(postGeo, carbonMat);
    postLeft.position.set(0.8, 1.1, -2.1);
    this.mesh.add(postLeft);

    const postRight = new THREE.Mesh(postGeo, carbonMat);
    postRight.position.set(-0.8, 1.1, -2.1);
    this.mesh.add(postRight);

    // 5. Headlights (Neon Cyan/White)
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const hlGeo = new THREE.BoxGeometry(0.5, 0.15, 0.15);
    const hlLeft = new THREE.Mesh(hlGeo, hlMat);
    hlLeft.position.set(0.85, 0.65, 2.5);
    this.mesh.add(hlLeft);

    const hlRight = new THREE.Mesh(hlGeo, hlMat);
    hlRight.position.set(-0.85, 0.65, 2.5);
    this.mesh.add(hlRight);

    // 6. Taillights (Neon Red)
    const tlMat = new THREE.MeshBasicMaterial({ color: 0xff0033 });
    const tlGeo = new THREE.BoxGeometry(2.2, 0.15, 0.15);
    const tl = new THREE.Mesh(tlGeo, tlMat);
    tl.position.set(0, 0.7, -2.5);
    this.mesh.add(tl);

    // 7. Neon Underglow Light & Plate
    const underglowGeo = new THREE.PlaneGeometry(2.2, 4.4);
    const underglowMat = new THREE.MeshBasicMaterial({
      color: this.stats.neonColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65
    });
    const underglow = new THREE.Mesh(underglowGeo, underglowMat);
    underglow.rotation.x = Math.PI / 2;
    underglow.position.y = 0.12;
    this.mesh.add(underglow);
    this.underglowLight = underglow;

    // 8. Wheels (4 dynamic rotating & steering cylinders)
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.38, 16);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4, metalness: 0.8 });

    const wheelPositions = [
      { x: 1.2, y: 0.42, z: 1.5, isFront: true },   // Front Right
      { x: -1.2, y: 0.42, z: 1.5, isFront: true },  // Front Left
      { x: 1.2, y: 0.42, z: -1.5, isFront: false }, // Rear Right
      { x: -1.2, y: 0.42, z: -1.5, isFront: false } // Rear Left
    ];

    this.wheels = [];
    wheelPositions.forEach((wp) => {
      const wheelHub = new THREE.Group();
      wheelHub.position.set(wp.x, wp.y, wp.z);

      const wheelMesh = new THREE.Mesh(wheelGeo, rimMat);
      wheelMesh.rotation.z = Math.PI / 2;
      wheelMesh.castShadow = true;
      wheelHub.add(wheelMesh);

      // Neon rim accent
      const rimAccentGeo = new THREE.TorusGeometry(0.35, 0.03, 6, 16);
      const rimAccent = new THREE.Mesh(rimAccentGeo, neonMat);
      rimAccent.rotation.y = Math.PI / 2;
      wheelHub.add(rimAccent);

      this.mesh.add(wheelHub);
      this.wheels.push({ hub: wheelHub, mesh: wheelMesh, isFront: wp.isFront });
    });

    // 9. Exhaust Pipes for Nitro
    this.exhaustPipes = [
      new THREE.Vector3(0.5, 0.4, -2.55),
      new THREE.Vector3(-0.5, 0.4, -2.55)
    ];

    // 10. Holographic Shield Bubble (Hidden until active)
    const shieldGeo = new THREE.SphereGeometry(3.2, 24, 18);
    const shieldMat = new THREE.MeshStandardMaterial({
      color: 0x5856d6,
      emissive: 0x5856d6,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.45,
      wireframe: true
    });
    this.shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    this.shieldMesh.position.y = 0.8;
    this.shieldMesh.visible = false;
    this.mesh.add(this.shieldMesh);
  }

  // Set position & heading
  spawn(position, heading) {
    this.position.copy(position);
    this.heading = heading;
    this.velocity.set(0, 0, 0);
    this.speed = 0;
    this.health = this.stats.maxHealth;
    this.isWrecked = false;
    this.isShielded = false;
    this.isNitroActive = false;
    this.slots = [null, null, null];
    this.activeSlot = 0;
    this.lastSafePosition.copy(position);
    this.lastSafeHeading = heading;
    this.updateTransform();
  }

  // --- POWER-UP INVENTORY MANAGEMENT ---

  pickupPowerup(type) {
    // Find first empty slot
    let emptyIdx = this.slots.findIndex(s => s === null);
    if (emptyIdx !== -1) {
      this.slots[emptyIdx] = type;
      return true;
    }
    return false;
  }

  cycleActiveSlot(direction = 1) {
    // Cycle between slots 0, 1, 2
    this.activeSlot = (this.activeSlot + direction + 3) % 3;
  }

  usePowerup(fireDirection = 'forward') {
    if (this.isWrecked) return null;
    const powerup = this.slots[this.activeSlot];
    if (!powerup) return null;

    // Remove from slot
    this.slots[this.activeSlot] = null;

    // Shift next available powerup if any
    if (this.slots[(this.activeSlot + 1) % 3]) {
      this.activeSlot = (this.activeSlot + 1) % 3;
    }

    return { type: powerup, direction: fireDirection };
  }

  activateNitro(duration = 3.0) {
    this.isNitroActive = true;
    this.nitroTimer = duration;
  }

  activateShield(duration = 6.0) {
    this.isShielded = true;
    this.shieldTimer = duration;
    this.shieldMesh.visible = true;
  }

  repairDamage(amount = 50) {
    this.health = Math.min(this.stats.maxHealth, this.health + amount);
  }

  takeDamage(amount, knockbackVec = null) {
    if (this.isShielded) {
      if (window.soundEngine) window.soundEngine.playShieldDeflect();
      return false; // Deflected by shield
    }

    this.health = Math.max(0, this.health - amount);

    if (knockbackVec) {
      this.velocity.add(knockbackVec);
    }

    if (this.health <= 0 && !this.isWrecked) {
      this.wreck();
    }

    return true;
  }

  wreck() {
    this.isWrecked = true;
    this.respawnTimer = 2.0;
    this.speed = 0;
    this.particleSystem.createExplosion(this.position, this.stats.color, 6);
    if (window.soundEngine) window.soundEngine.playExplosion();
  }

  respawn() {
    this.isWrecked = false;
    this.health = this.stats.maxHealth;
    this.position.copy(this.lastSafePosition);
    this.position.y += 1.0;
    this.heading = this.lastSafeHeading;
    this.velocity.set(0, 0, 0);
    this.speed = 10;
    this.activateShield(2.5); // Temporary respawn immunity shield
  }

  // --- VEHICLE DRIVING PHYSICS & SIMULATION ---

  updatePhysics(deltaTime, track) {
    if (this.isWrecked) {
      this.respawnTimer -= deltaTime;
      if (this.respawnTimer <= 0) {
        this.respawn();
      }
      return;
    }

    // Power-Up timers
    if (this.isShielded) {
      this.shieldTimer -= deltaTime;
      this.shieldMesh.rotation.y += deltaTime * 3;
      if (this.shieldTimer <= 0) {
        this.isShielded = false;
        this.shieldMesh.visible = false;
      }
    }

    if (this.isNitroActive) {
      this.nitroTimer -= deltaTime;
      if (this.nitroTimer <= 0) {
        this.isNitroActive = false;
      }
    }

    // 1. Throttle & Acceleration
    let targetMaxSpeed = this.stats.maxSpeed;
    let accelRate = this.stats.acceleration;

    if (this.isNitroActive) {
      targetMaxSpeed *= 1.35;
      accelRate *= 1.8;
    }

    if (this.throttle > 0) {
      this.speed += accelRate * this.throttle * deltaTime;
      if (this.speed > targetMaxSpeed) {
        this.speed -= 25 * deltaTime; // Gradual drag
      }
    } else if (this.throttle < 0) {
      // Reverse or Active Braking
      if (this.speed > 5) {
        this.speed -= 60 * deltaTime; // Strong brake
      } else {
        this.speed += accelRate * 0.4 * this.throttle * deltaTime;
        if (this.speed < -18) this.speed = -18;
      }
    } else {
      // Natural rolling resistance drag
      this.speed *= Math.pow(0.97, deltaTime * 60);
    }

    // 2. Steering & Drifting
    const speedRatio = Math.abs(this.speed) / this.stats.maxSpeed;
    let steerAmount = this.steering * this.stats.handling * deltaTime;

    // Drifting trigger (handbrake or high-speed sharp turn)
    if ((this.handbrake || (Math.abs(this.steering) > 0.8 && speedRatio > 0.5)) && Math.abs(this.speed) > 15) {
      this.isDrifting = true;
      this.driftAngle = THREE.MathUtils.lerp(this.driftAngle, -this.steering * 0.45, deltaTime * 5);
      this.speed *= Math.pow(this.stats.driftGrip, deltaTime * 60);
      this.driftScore += Math.floor(Math.abs(this.speed) * deltaTime * 10);
    } else {
      this.isDrifting = false;
      this.driftAngle = THREE.MathUtils.lerp(this.driftAngle, 0, deltaTime * 8);
    }

    // Steer heading
    if (Math.abs(this.speed) > 0.5) {
      const dirSign = this.speed >= 0 ? 1 : -1;
      this.heading -= steerAmount * dirSign * Math.min(1.2, speedRatio + 0.3);
    }

    // 3. Velocity & Forward Vector
    const forwardX = Math.sin(this.heading + this.driftAngle);
    const forwardZ = Math.cos(this.heading + this.driftAngle);

    this.velocity.x = forwardX * this.speed;
    this.velocity.z = forwardZ * this.speed;

    // Move position
    this.position.x += this.velocity.x * deltaTime;
    this.position.z += this.velocity.z * deltaTime;

    // 4. Track Boundary & Road Snap
    if (track) {
      const progress = track.getTrackProgress(this.position);
      this.checkpointIndex = progress.checkpointIndex;

      // Check lateral distance from road centerline
      const maxAllowedDist = track.trackWidth / 2;
      if (progress.distanceToCenter > maxAllowedDist) {
        // Hit track barrier - push gently back onto road without stopping forward momentum
        const lateralDir = this.position.clone().sub(progress.centerPoint);
        lateralDir.y = 0;
        if (lateralDir.lengthSq() > 0.001) {
          lateralDir.normalize();
          this.position.x = progress.centerPoint.x + lateralDir.x * (maxAllowedDist - 0.3);
          this.position.z = progress.centerPoint.z + lateralDir.z * (maxAllowedDist - 0.3);
        }
        this.speed *= 0.88; // Gentle wall scrape reduction
        this.takeDamage(3);
        this.particleSystem.createSparks(this.position, this.velocity, 6, 0x00f0ff);
        if (this.isPlayer && window.soundEngine) window.soundEngine.playImpact();
      } else {
        // Safe position on track
        this.lastSafePosition.copy(this.position);
        this.lastSafeHeading = this.heading;
      }

      // Height snap to track elevation
      this.position.y = THREE.MathUtils.lerp(this.position.y, progress.centerPoint.y, deltaTime * 12);
    }

    // 5. Visual Wheel Rotations & Suspension Pitch/Roll
    this.wheels.forEach((w) => {
      w.mesh.rotation.x += (this.speed * deltaTime) / 0.42; // Wheel rolling
      if (w.isFront) {
        w.hub.rotation.y = -this.steering * 0.45; // Steering angle
      }
    });

    // Suspension Body tilt
    const targetRoll = this.isDrifting ? -this.driftAngle * 0.4 : this.steering * speedRatio * 0.15;
    const targetPitch = this.throttle > 0 ? -0.04 : (this.throttle < 0 ? 0.06 : 0);
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, deltaTime * 8);
    this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, deltaTime * 8);

    // 6. Gear & RPM Calculation
    const normalizedSpeed = Math.min(1.0, Math.abs(this.speed) / this.stats.maxSpeed);
    this.gear = Math.min(6, Math.floor(normalizedSpeed * 5) + 1);
    this.rpm = (normalizedSpeed * 5) % 1.0;
    if (this.throttle > 0 && this.rpm < 0.25) this.rpm = 0.25;

    // 7. VFX & Particle Emission
    if (this.isNitroActive) {
      const fwd = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
      this.exhaustPipes.forEach((pipe) => {
        const pWorld = pipe.clone().applyEuler(new THREE.Euler(0, this.heading, 0)).add(this.position);
        this.particleSystem.createNitroFlame(pWorld, fwd, this.stats.neonColor);
      });
    }

    if (this.isDrifting) {
      // Rear tire sparks & smoke
      const rearLeft = this.position.clone().add(new THREE.Vector3(-1.2, 0, -1.5).applyEuler(new THREE.Euler(0, this.heading, 0)));
      const rearRight = this.position.clone().add(new THREE.Vector3(1.2, 0, -1.5).applyEuler(new THREE.Euler(0, this.heading, 0)));
      this.particleSystem.createTireSmoke(rearLeft, 1);
      this.particleSystem.createTireSmoke(rearRight, 1);
      this.particleSystem.createSparks(rearLeft, this.velocity, 2, 0xffaa00);
      this.particleSystem.createSparks(rearRight, this.velocity, 2, 0xffaa00);
    }

    // Damage smoke / fire particles
    if (this.health < this.stats.maxHealth * 0.5) {
      this.particleSystem.createDamageSmoke(this.position, this.health < this.stats.maxHealth * 0.25);
    }

    // 8. Player Audio update
    if (this.isPlayer && window.soundEngine) {
      window.soundEngine.updateCarSound(normalizedSpeed, this.rpm, this.isDrifting, this.throttle > 0);
    }

    this.updateTransform();
  }

  updateTransform() {
    this.mesh.position.copy(this.position);
    this.mesh.rotation.set(this.pitch, this.heading, this.roll, 'YXZ');
  }
}
