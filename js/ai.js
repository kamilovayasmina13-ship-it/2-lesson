/**
 * BLUR RACING - AI Driver & Combat Behavior
 * Drives along racing lines, avoids collisions, hunts powerups and uses weapons tactically.
 */

class AIDriver {
  constructor(car, track, powerupManager, difficulty = 'pro') {
    this.car = car;
    this.track = track;
    this.powerupManager = powerupManager;
    this.difficulty = difficulty;

    // AI personality & lane preference (-6 to +6 from center)
    this.targetLaneOffset = (Math.random() - 0.5) * 10;
    this.aggression = difficulty === 'hardcore' ? 0.9 : (difficulty === 'pro' ? 0.7 : 0.4);
    this.reactionTime = difficulty === 'hardcore' ? 0.1 : (difficulty === 'pro' ? 0.2 : 0.4);
    this.combatCooldown = Math.random() * 2;
  }

  update(deltaTime, allCars) {
    if (this.car.isWrecked) return;

    this.combatCooldown -= deltaTime;

    // 1. Navigation along track curve
    const progress = this.track.getTrackProgress(this.car.position);
    const cpCount = this.track.checkpoints.length;

    // Look-ahead target checkpoint (look 3 checkpoints ahead for smooth steering)
    const lookAheadIndex = (progress.checkpointIndex + 3) % cpCount;
    const targetCp = this.track.checkpoints[lookAheadIndex];

    // Desired position on track with lane offset
    const targetPos = targetCp.point.clone().add(
      targetCp.normal.clone().multiplyScalar(this.targetLaneOffset)
    );

    // Vector to target point
    const toTarget = targetPos.clone().sub(this.car.position);
    const targetAngle = Math.atan2(toTarget.x, toTarget.z);

    // Calculate heading difference
    let angleDiff = targetAngle - this.car.heading;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

    // Steer towards target
    this.car.steering = THREE.MathUtils.clamp(angleDiff * 2.2, -1, 1);

    // 2. Throttle & Braking logic
    const sharpTurn = Math.abs(angleDiff) > 0.6;
    if (sharpTurn) {
      this.car.throttle = 0.6;
      this.car.handbrake = Math.abs(angleDiff) > 1.0; // Drift into sharp hairpins
    } else {
      this.car.throttle = 1.0;
      this.car.handbrake = false;
    }

    // 3. Power-up Hunting (Steer slightly towards available power-up pods)
    for (let pod of this.track.powerupPods) {
      if (pod.active && this.car.position.distanceTo(pod.pos) < 30) {
        const toPod = pod.pos.clone().sub(this.car.position);
        const fwd = new THREE.Vector3(Math.sin(this.car.heading), 0, Math.cos(this.car.heading));
        if (fwd.dot(toPod.normalize()) > 0.5) {
          const sideOffset = pod.pos.clone().sub(targetCp.point).dot(targetCp.normal);
          this.targetLaneOffset = sideOffset;
          break;
        }
      }
    }

    // 4. Tactical Combat AI
    if (this.combatCooldown <= 0) {
      this.evaluateTacticalCombat(allCars);
      this.combatCooldown = 0.8 + Math.random() * (1.2 / this.aggression);
    }
  }

  evaluateTacticalCombat(allCars) {
    // Check if AI has any power-ups
    const hasPowerup = this.car.slots.some(s => s !== null);
    if (!hasPowerup) return;

    // Find nearest cars in front and behind
    let carAhead = null;
    let carBehind = null;
    let closestAheadDist = Infinity;
    let closestBehindDist = Infinity;
    let nearbyCarCount = 0;

    allCars.forEach((other) => {
      if (other === this.car || other.isWrecked) return;
      const toOther = other.position.clone().sub(this.car.position);
      const dist = toOther.length();
      const fwd = new THREE.Vector3(Math.sin(this.car.heading), 0, Math.cos(this.car.heading));
      const dot = fwd.dot(toOther.clone().normalize());

      if (dist < 12) nearbyCarCount++;

      if (dot > 0.3 && dist < closestAheadDist) {
        closestAheadDist = dist;
        carAhead = other;
      } else if (dot < -0.3 && dist < closestBehindDist) {
        closestBehindDist = dist;
        carBehind = other;
      }
    });

    // Cycle through inventory to find best weapon for situation
    for (let slotIdx = 0; slotIdx < 3; slotIdx++) {
      const type = this.car.slots[slotIdx];
      if (!type) continue;

      let shouldUse = false;
      let direction = 'forward';

      // Low health -> use Repair immediately
      if (type === 'repair' && this.car.health < this.car.stats.maxHealth * 0.6) {
        shouldUse = true;
      }

      // Under attack or nearby cluster -> Shield
      else if (type === 'shield' && (this.car.health < this.car.stats.maxHealth * 0.5 || nearbyCarCount >= 2)) {
        shouldUse = true;
      }

      // Crowded pack -> Barge!
      else if (type === 'barge' && nearbyCarCount >= 2) {
        shouldUse = true;
      }

      // Target in front -> Shunt or Bolt
      else if ((type === 'shunt' || type === 'bolt') && carAhead && closestAheadDist < 100) {
        shouldUse = true;
        direction = 'forward';
      }

      // Car close behind -> Mine
      else if (type === 'mine' && carBehind && closestBehindDist < 25) {
        shouldUse = true;
      }

      // Straight stretch or trailing -> Nitro
      else if (type === 'nitro' && Math.abs(this.car.steering) < 0.2) {
        shouldUse = true;
      }

      // Shock when in pack
      else if (type === 'shock' && this.car.racePosition > 1) {
        shouldUse = true;
      }

      if (shouldUse) {
        this.car.activeSlot = slotIdx;
        const used = this.car.usePowerup(direction);
        if (used) {
          this.powerupManager.fire(this.car, used.type, allCars, this.track, used.direction);
        }
        break;
      }
    }
  }
}
