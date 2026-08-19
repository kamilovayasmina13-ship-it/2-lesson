/**
 * BLUR RACING - Weapons & Power-Ups Manager
 * Implements Shunt, Nitro, Mine, Bolt, Shock, Barge, Shield and Repair.
 */

class PowerupManager {
  constructor(scene, particleSystem) {
    this.scene = scene;
    this.particleSystem = particleSystem;

    this.shunts = [];
    this.mines = [];
    this.bolts = [];
    this.shocks = [];

    // Projectile Geometries
    this.shuntGeo = new THREE.SphereGeometry(1.0, 16, 16);
    this.shuntMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xff3b30,
      emissiveIntensity: 1.5
    });

    this.boltGeo = new THREE.CylinderGeometry(0.2, 0.2, 2.5, 8);
    this.boltMat = new THREE.MeshBasicMaterial({ color: 0xffe600 });
  }

  // Execute power-up usage
  fire(userCar, powerupType, allCars, track, fireDirection = 'forward') {
    const fwdSign = fireDirection === 'forward' ? 1 : -1;
    const forwardVec = new THREE.Vector3(Math.sin(userCar.heading) * fwdSign, 0, Math.cos(userCar.heading) * fwdSign);

    switch (powerupType) {
      case 'nitro':
        userCar.activateNitro(3.2);
        if (window.soundEngine) window.soundEngine.playNitro();
        return { name: 'NITRO', color: '#00ff66' };

      case 'shield':
        userCar.activateShield(userCar.stats.shieldDuration);
        if (window.soundEngine) window.soundEngine.playShield();
        return { name: 'SHIELD', color: '#5856d6' };

      case 'repair':
        userCar.repairDamage(50);
        this.particleSystem.createSparks(userCar.position, new THREE.Vector3(0, 5, 0), 20, 0x00ff88);
        if (window.soundEngine) window.soundEngine.playRepair();
        return { name: 'REPAIR', color: '#34c759' };

      case 'shunt':
        this.spawnShunt(userCar, allCars, fireDirection);
        if (window.soundEngine) window.soundEngine.playShuntFire();
        return { name: 'SHUNT', color: '#ff3b30' };

      case 'mine':
        this.spawnMine(userCar);
        if (window.soundEngine) window.soundEngine.playMineDrop();
        return { name: 'MINE', color: '#ff9500' };

      case 'bolt':
        this.spawnBolts(userCar, forwardVec);
        if (window.soundEngine) window.soundEngine.playBolt();
        return { name: 'BOLT', color: '#ffcc00' };

      case 'shock':
        this.spawnShock(allCars, track);
        if (window.soundEngine) window.soundEngine.playShock();
        return { name: 'SHOCK', color: '#00c7ff' };

      case 'barge':
        this.triggerBarge(userCar, allCars);
        if (window.soundEngine) window.soundEngine.playBarge();
        return { name: 'BARGE', color: '#af52de' };
    }
  }

  // --- SHUNT (Homing Missile) ---
  spawnShunt(userCar, allCars, direction = 'forward') {
    // Find target car ahead (or behind)
    let target = null;
    let closestDist = Infinity;

    allCars.forEach((other) => {
      if (other === userCar || other.isWrecked) return;
      const toOther = other.position.clone().sub(userCar.position);
      const fwd = new THREE.Vector3(Math.sin(userCar.heading), 0, Math.cos(userCar.heading));
      const dot = fwd.dot(toOther.normalize());

      if (direction === 'forward' && dot > 0.3) {
        const dist = userCar.position.distanceTo(other.position);
        if (dist < closestDist && dist < 180) {
          closestDist = dist;
          target = other;
        }
      } else if (direction === 'backward' && dot < -0.3) {
        const dist = userCar.position.distanceTo(other.position);
        if (dist < closestDist && dist < 120) {
          closestDist = dist;
          target = other;
        }
      }
    });

    const mesh = new THREE.Mesh(this.shuntGeo, this.shuntMat);
    const startPos = userCar.position.clone().add(
      new THREE.Vector3(0, 1.2, direction === 'forward' ? 3.5 : -3.5).applyEuler(new THREE.Euler(0, userCar.heading, 0))
    );
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    const fwdSign = direction === 'forward' ? 1 : -1;
    const initialVel = new THREE.Vector3(
      Math.sin(userCar.heading) * fwdSign * 90,
      0,
      Math.cos(userCar.heading) * fwdSign * 90
    );

    this.shunts.push({
      mesh: mesh,
      user: userCar,
      target: target,
      velocity: initialVel,
      heading: userCar.heading,
      life: 5.0,
      damage: 35
    });
  }

  // --- MINE (Proximity Trap) ---
  spawnMine(userCar) {
    const mineGroup = new THREE.Group();

    const coreGeo = new THREE.CylinderGeometry(0.8, 1.2, 0.5, 12);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x222222,
      roughness: 0.3,
      metalness: 0.8
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    mineGroup.add(core);

    const lightGeo = new THREE.SphereGeometry(0.4, 8, 8);
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xff9500 });
    const light = new THREE.Mesh(lightGeo, lightMat);
    light.position.y = 0.4;
    mineGroup.add(light);

    // Drop behind car
    const dropPos = userCar.position.clone().add(
      new THREE.Vector3(0, 0.3, -3.5).applyEuler(new THREE.Euler(0, userCar.heading, 0))
    );
    mineGroup.position.copy(dropPos);
    this.scene.add(mineGroup);

    this.mines.push({
      mesh: mineGroup,
      lightMesh: light,
      user: userCar,
      position: mineGroup.position,
      armTimer: 0.4,
      life: 25.0,
      radius: 3.2,
      damage: 40
    });
  }

  // --- BOLT (Triple Laser) ---
  spawnBolts(userCar, forwardVec) {
    const offsets = [-0.6, 0, 0.6];
    offsets.forEach((offset, idx) => {
      setTimeout(() => {
        if (!userCar || userCar.isWrecked) return;
        const mesh = new THREE.Mesh(this.boltGeo, this.boltMat);
        const startPos = userCar.position.clone().add(
          new THREE.Vector3(offset, 0.8, 2.5).applyEuler(new THREE.Euler(0, userCar.heading, 0))
        );
        mesh.position.copy(startPos);
        mesh.rotation.x = Math.PI / 2;
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forwardVec.clone().normalize());
        this.scene.add(mesh);

        this.bolts.push({
          mesh: mesh,
          user: userCar,
          velocity: forwardVec.clone().normalize().multiplyScalar(140),
          life: 1.8,
          damage: 15
        });
      }, idx * 70);
    });
  }

  // --- SHOCK (EMP Storm Ahead of Leader) ---
  spawnShock(allCars, track) {
    // Find race leader
    let leader = allCars[0];
    allCars.forEach((c) => {
      if (c.racePosition === 1) leader = c;
    });

    // Place 3 electro shock domes ahead of leader on track
    const leaderProgress = track.getTrackProgress(leader.position);
    const cpIndex = leaderProgress.checkpointIndex;

    for (let i = 1; i <= 3; i++) {
      const targetCp = (cpIndex + i * 3) % track.checkpoints.length;
      const pt = track.checkpoints[targetCp].point;

      const domeGeo = new THREE.SphereGeometry(7, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
      const domeMat = new THREE.MeshBasicMaterial({
        color: 0x00c7ff,
        wireframe: true,
        transparent: true,
        opacity: 0.6
      });
      const dome = new THREE.Mesh(domeGeo, domeMat);
      dome.position.set(pt.x, pt.y, pt.z);
      this.scene.add(dome);

      this.shocks.push({
        mesh: dome,
        position: dome.position,
        radius: 7.0,
        life: 8.0,
        damage: 25
      });
    }
  }

  // --- BARGE (Kinetic Shockwave Blast) ---
  triggerBarge(userCar, allCars) {
    this.particleSystem.createBargeWave(userCar.position, 0xaf52de);

    // Deflect nearby missiles / mines
    for (let i = this.shunts.length - 1; i >= 0; i--) {
      const s = this.shunts[i];
      if (s.user !== userCar && s.mesh.position.distanceTo(userCar.position) < 14) {
        this.particleSystem.createExplosion(s.mesh.position, 0xaf52de, 4);
        this.scene.remove(s.mesh);
        this.shunts.splice(i, 1);
      }
    }

    // Blast away other cars
    allCars.forEach((other) => {
      if (other === userCar || other.isWrecked) return;
      const dist = userCar.position.distanceTo(other.position);
      if (dist < 13) {
        const pushDir = other.position.clone().sub(userCar.position).normalize();
        const force = (1 - dist / 13) * 45;
        other.takeDamage(28, pushDir.multiplyScalar(force));
        this.particleSystem.createSparks(other.position, pushDir, 16, 0xaf52de);
      }
    });
  }

  // --- UPDATE ALL ACTIVE PROJECTILES & HAZARDS ---

  update(deltaTime, allCars) {
    // 1. Update Shunts (Homing Missiles)
    for (let i = this.shunts.length - 1; i >= 0; i--) {
      const s = this.shunts[i];
      s.life -= deltaTime;

      if (s.life <= 0) {
        this.particleSystem.createExplosion(s.mesh.position, 0xff3b30, 4);
        this.scene.remove(s.mesh);
        this.shunts.splice(i, 1);
        continue;
      }

      // Homing steer towards target
      if (s.target && !s.target.isWrecked) {
        const toTarget = s.target.position.clone().sub(s.mesh.position).normalize();
        s.velocity.lerp(toTarget.multiplyScalar(95), deltaTime * 6);
      }

      s.mesh.position.addScaledVector(s.velocity, deltaTime);
      s.mesh.rotation.y += deltaTime * 8;

      // Check collision with cars
      let hit = false;
      for (let car of allCars) {
        if (car === s.user || car.isWrecked) continue;
        if (s.mesh.position.distanceTo(car.position) < 3.2) {
          const knockback = s.velocity.clone().normalize().multiplyScalar(35);
          knockback.y = 12; // Throw car up into the air
          car.takeDamage(s.damage, knockback);
          this.particleSystem.createExplosion(car.position, 0xff3b30, 6);
          if (window.soundEngine) window.soundEngine.playExplosion();
          hit = true;
          break;
        }
      }

      if (hit) {
        this.scene.remove(s.mesh);
        this.shunts.splice(i, 1);
      }
    }

    // 2. Update Mines
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      m.life -= deltaTime;
      if (m.armTimer > 0) m.armTimer -= deltaTime;

      // Pulse neon light
      const pulse = (Math.sin(performance.now() * 0.01) + 1) * 0.5;
      m.lightMesh.scale.set(1 + pulse * 0.4, 1 + pulse * 0.4, 1 + pulse * 0.4);

      if (m.life <= 0) {
        this.scene.remove(m.mesh);
        this.mines.splice(i, 1);
        continue;
      }

      if (m.armTimer <= 0) {
        let triggered = false;
        for (let car of allCars) {
          if (car.isWrecked) continue;
          if (m.position.distanceTo(car.position) < m.radius) {
            const knockback = new THREE.Vector3((Math.random() - 0.5) * 10, 15, (Math.random() - 0.5) * 10);
            car.takeDamage(m.damage, knockback);
            this.particleSystem.createExplosion(m.position, 0xff9500, 7);
            if (window.soundEngine) window.soundEngine.playExplosion();
            triggered = true;
            break;
          }
        }

        if (triggered) {
          this.scene.remove(m.mesh);
          this.mines.splice(i, 1);
        }
      }
    }

    // 3. Update Bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= deltaTime;

      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
        continue;
      }

      b.mesh.position.addScaledVector(b.velocity, deltaTime);

      let hit = false;
      for (let car of allCars) {
        if (car === b.user || car.isWrecked) continue;
        if (b.mesh.position.distanceTo(car.position) < 2.5) {
          const knockback = b.velocity.clone().normalize().multiplyScalar(15);
          car.takeDamage(b.damage, knockback);
          this.particleSystem.createSparks(car.position, b.velocity, 12, 0xffe600);
          if (window.soundEngine) window.soundEngine.playImpact();
          hit = true;
          break;
        }
      }

      if (hit) {
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }

    // 4. Update Shocks
    for (let i = this.shocks.length - 1; i >= 0; i--) {
      const sh = this.shocks[i];
      sh.life -= deltaTime;

      sh.mesh.rotation.y += deltaTime * 2;
      sh.mesh.material.opacity = (sh.life / 8.0) * 0.7;

      if (sh.life <= 0) {
        this.scene.remove(sh.mesh);
        this.shocks.splice(i, 1);
        continue;
      }

      // Check if cars are inside shock dome
      for (let car of allCars) {
        if (car.isWrecked) continue;
        if (sh.position.distanceTo(car.position) < sh.radius) {
          car.takeDamage(sh.damage * deltaTime * 2);
          car.speed *= Math.pow(0.5, deltaTime * 4); // Severe EMP slow down
          this.particleSystem.createSparks(car.position, new THREE.Vector3(0, 3, 0), 2, 0x00c7ff);
        }
      }
    }
  }

  clearAll() {
    this.shunts.forEach(s => this.scene.remove(s.mesh));
    this.mines.forEach(m => this.scene.remove(m.mesh));
    this.bolts.forEach(b => this.scene.remove(b.mesh));
    this.shocks.forEach(sh => this.scene.remove(sh.mesh));
    this.shunts = [];
    this.mines = [];
    this.bolts = [];
    this.shocks = [];
  }
}
