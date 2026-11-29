import * as THREE from 'three';

/**
 * Animates the 6-Axis Robotic Barista Arm and the Autonomous LIDAR Serving Robot.
 * Connects live café coffee orders to realistic brewing & table-delivery cycles.
 */
export class RobotController {
  constructor() {
    this.baristaRoot = null;
    this.baristaJoints = {};

    this.serverRoot = null;
    this.serverLidar = null;

    // Collision-free interior café delivery loop (Y = 0.22 interior floor)
    this.waypoints = [
      new THREE.Vector3(2.35, 0.22, -0.75), // Barista counter pickup station
      new THREE.Vector3(1.55, 0.22, 0.85),  // Central aisle
      new THREE.Vector3(0.95, 0.22, 2.25),  // Indoor Table 1
      new THREE.Vector3(2.15, 0.22, 2.95),  // Indoor Table 2
      new THREE.Vector3(4.35, 0.22, 1.45),  // East Window Table 3
      new THREE.Vector3(3.85, 0.22, -0.55)  // Return lane
    ];

    this.currentWpIndex = 0;
    this.pauseTimer = 1.5;
    this.cruiseSpeed = 1.05;
    this.time = 0;
    this.autoOrderTimer = 12.0; // Periodic ambient orders so the café stays lively
  }

  attachBarista(root) {
    this.baristaRoot = root;
    this.baristaJoints = {
      turret: root.getObjectByName('BaristaTurret'),
      upper: root.getObjectByName('BaristaUpperArm'),
      fore: root.getObjectByName('BaristaForearm'),
      wrist: root.getObjectByName('BaristaWrist')
    };
  }

  attachServer(root) {
    this.serverRoot = root;
    this.serverLidar = root.getObjectByName('RobotLidar');
    this.serverRoot.position.copy(this.waypoints[0]);
  }

  dispatchDelivery() {
    // Advance immediately to next delivery waypoint
    this.pauseTimer = 0;
    this.currentWpIndex = (this.currentWpIndex + 1) % this.waypoints.length;
  }

  getServerWorldPosition(outVec = new THREE.Vector3()) {
    if (this.serverRoot) {
      return outVec.copy(this.serverRoot.position);
    }
    return outVec.set(2.0, 0.85, 0.4);
  }

  update(dt, engine) {
    const safeDt = Math.min(dt, 0.08);
    this.time += safeDt;

    // Trigger periodic background AI order when café is operating
    if (engine.appliances.kiosks.enabled && engine.appliances.espresso.enabled) {
      this.autoOrderTimer -= safeDt;
      if (this.autoOrderTimer <= 0) {
        this.autoOrderTimer = 26.0;
        engine.triggerCoffeeOrder('Auto-Guest AI Kiosk');
        this.dispatchDelivery();
      }
    }

    // 1. Animate 6-Axis Robotic Barista Arm
    if (this.baristaRoot && engine.appliances.roboBarista.enabled) {
      const busy = engine.appliances.roboBarista.activeTimer > 0;
      const speed = busy ? 2.4 : 0.75;
      const amp = busy ? 1.0 : 0.35;
      const t = this.time * speed;

      if (this.baristaJoints.turret) {
        // Swing smoothly between espresso machine (-X) and pickup counter (+X)
        this.baristaJoints.turret.rotation.y = Math.sin(t * 0.7) * 0.85 * amp;
      }
      if (this.baristaJoints.upper) {
        this.baristaJoints.upper.rotation.x = Math.sin(t * 1.1) * 0.24 * amp;
      }
      if (this.baristaJoints.fore) {
        this.baristaJoints.fore.rotation.x = -0.15 + Math.cos(t * 1.3) * 0.26 * amp;
      }
      if (this.baristaJoints.wrist) {
        this.baristaJoints.wrist.rotation.z = Math.sin(t * 1.9) * 0.45 * amp;
      }
    }

    // 2. Animate Autonomous LIDAR Serving Robot
    if (this.serverRoot && engine.appliances.roboServer.enabled) {
      // Spin 360° LIDAR dome continuously
      if (this.serverLidar) {
        this.serverLidar.rotation.y += safeDt * 5.2;
      }

      if (this.pauseTimer > 0) {
        this.pauseTimer -= safeDt;
        // Subtle friendly idle hover micro-bob
        this.serverRoot.position.y = 0.22 + Math.sin(this.time * 4.0) * 0.004;
      } else {
        const target = this.waypoints[this.currentWpIndex];
        const pos = this.serverRoot.position;
        const dx = target.x - pos.x;
        const dz = target.z - pos.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.08) {
          this.currentWpIndex = (this.currentWpIndex + 1) % this.waypoints.length;
          // Pause longer at guest tables & pickup counter
          this.pauseTimer = (this.currentWpIndex === 0 || this.currentWpIndex === 2 || this.currentWpIndex === 4)
            ? 2.8
            : 0.4;
        } else {
          const speedBoost = engine.appliances.roboServer.activeTimer > 0 ? 1.32 : 0.85;
          const step = Math.min(dist, this.cruiseSpeed * speedBoost * safeDt);
          pos.x += (dx / dist) * step;
          pos.z += (dz / dist) * step;
          pos.y = 0.22;

          // Smoothly rotate robot face (+Z front in Three.js after Blender -Y export) toward heading
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - this.serverRoot.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.serverRoot.rotation.y += diff * Math.min(1, safeDt * 5.5);
        }
      }
    }
  }
}
