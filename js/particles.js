/**
 * BLUR RACING - Particle & Visual Effects System
 * Handles tire smoke, drift sparks, nitro trails, explosions, shield orbs, and EMP shocks.
 */

class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.shockwaves = [];
    this.lightningArcs = [];

    // Shared geometries and materials for performance
    this.sparkGeo = new THREE.BoxGeometry(0.15, 0.15, 0.35);
    this.smokeGeo = new THREE.DodecahedronGeometry(0.4, 0);
  }

  // Create sparks on drift or wall impact
  createSparks(position, velocity, count = 8, color = 0xffaa00) {
    const mat = new THREE.MeshBasicMaterial({ color: color });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(position);

      const vel = new THREE.Vector3(
        velocity.x * 0.3 + (Math.random() - 0.5) * 6,
        Math.random() * 4 + 1.5,
        velocity.z * 0.3 + (Math.random() - 0.5) * 6
      );

      this.scene.add(mesh);
      this.particles.push({
        mesh: mesh,
        vel: vel,
        life: 0.25 + Math.random() * 0.35,
        maxLife: 0.6,
        scaleSpeed: -1.2,
        gravity: -15
      });
    }
  }

  // Tire smoke when drifting or burning out
  createTireSmoke(position, count = 2) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xcccccc,
      transparent: true,
      opacity: 0.4
    });

    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.smokeGeo, mat);
      mesh.position.set(
        position.x + (Math.random() - 0.5) * 0.4,
        position.y + 0.2,
        position.z + (Math.random() - 0.5) * 0.4
      );

      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 1.5,
        Math.random() * 2 + 0.5,
        (Math.random() - 0.5) * 1.5
      );

      this.scene.add(mesh);
      this.particles.push({
        mesh: mesh,
        vel: vel,
        life: 0.5 + Math.random() * 0.3,
        maxLife: 0.8,
        scaleSpeed: 2.2,
        fade: true,
        gravity: 1.0
      });
    }
  }

  // Nitro exhaust flame & neon cyan/green trail
  createNitroFlame(position, forwardVec, color = 0x00ff88) {
    const mat = new THREE.MeshBasicMaterial({ color: color });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.7), mat);
    mesh.position.copy(position);

    const vel = forwardVec.clone().multiplyScalar(-18).add(
      new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2)
    );

    this.scene.add(mesh);
    this.particles.push({
      mesh: mesh,
      vel: vel,
      life: 0.18,
      maxLife: 0.18,
      scaleSpeed: -3.0,
      gravity: 0
    });
  }

  // Massive Power-Up Explosion (Shunt / Mine / Barge impact)
  createExplosion(position, color = 0xff3b30, radius = 5) {
    // 1. Expanding Shockwave Ring
    const ringGeo = new THREE.RingGeometry(0.5, 1.5, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.copy(position);
    ring.position.y += 0.4;
    ring.rotation.x = -Math.PI / 2;
    this.scene.add(ring);

    this.shockwaves.push({
      mesh: ring,
      scale: 1,
      maxScale: radius * 3,
      speed: 24,
      opacity: 1.0
    });

    // 2. Fire & Debris chunks
    const chunkGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    const chunkMat = new THREE.MeshBasicMaterial({ color: color });

    for (let i = 0; i < 22; i++) {
      const mesh = new THREE.Mesh(chunkGeo, chunkMat);
      mesh.position.copy(position);

      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 14 + 6;
      const vel = new THREE.Vector3(
        Math.cos(angle) * speed,
        Math.random() * 10 + 4,
        Math.sin(angle) * speed
      );

      this.scene.add(mesh);
      this.particles.push({
        mesh: mesh,
        vel: vel,
        life: 0.6 + Math.random() * 0.4,
        maxLife: 1.0,
        scaleSpeed: -0.8,
        gravity: -20
      });
    }
  }

  // Barge Kinetic Wave (Expanding 360 purple dome)
  createBargeWave(position, color = 0xaf52de) {
    const ringGeo = new THREE.RingGeometry(1, 2.5, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(position.x, position.y + 0.5, position.z);
    ring.rotation.x = -Math.PI / 2;
    this.scene.add(ring);

    this.shockwaves.push({
      mesh: ring,
      scale: 1,
      maxScale: 18,
      speed: 28,
      opacity: 0.9
    });
  }

  // Damage Smoke / Fire when car is in critical health
  createDamageSmoke(position, isCritical = false) {
    const color = isCritical ? (Math.random() > 0.4 ? 0xff3b00 : 0x222222) : 0x333333;
    const mat = new THREE.MeshBasicMaterial({
      color: color,
      transparent: true,
      opacity: 0.7
    });
    const mesh = new THREE.Mesh(this.smokeGeo, mat);
    mesh.position.set(
      position.x + (Math.random() - 0.5) * 0.6,
      position.y + 0.5,
      position.z + (Math.random() - 0.5) * 0.6
    );

    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * 1.5,
      Math.random() * 3 + 2,
      (Math.random() - 0.5) * 1.5
    );

    this.scene.add(mesh);
    this.particles.push({
      mesh: mesh,
      vel: vel,
      life: 0.4 + Math.random() * 0.3,
      maxLife: 0.7,
      scaleSpeed: 1.5,
      fade: true,
      gravity: 2.0
    });
  }

  update(deltaTime) {
    // Update individual particle meshes
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= deltaTime;

      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        this.particles.splice(i, 1);
        continue;
      }

      // Physics integration
      p.vel.y += p.gravity * deltaTime;
      p.mesh.position.addScaledVector(p.vel, deltaTime);

      // Scale / Fade
      if (p.scaleSpeed) {
        const s = Math.max(0.01, p.mesh.scale.x + p.scaleSpeed * deltaTime);
        p.mesh.scale.set(s, s, s);
      }

      if (p.fade && p.mesh.material) {
        p.mesh.material.opacity = (p.life / p.maxLife) * 0.6;
      }
    }

    // Update Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.scale += sw.speed * deltaTime;
      sw.mesh.scale.set(sw.scale, sw.scale, 1);

      sw.opacity -= deltaTime * 1.5;
      sw.mesh.material.opacity = Math.max(0, sw.opacity);

      if (sw.scale >= sw.maxScale || sw.opacity <= 0) {
        this.scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.mesh.material.dispose();
        this.shockwaves.splice(i, 1);
      }
    }
  }
}
