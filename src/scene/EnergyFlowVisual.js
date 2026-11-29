import * as THREE from 'three';

/**
 * Animated 3D Electricity Flow Visualizer:
 * Renders sleek semi-transparent microgrid conduits and animated luminous energy pulses
 * flowing dynamically based on live SolarEngine power calculations:
 *   1. Rooftop Solar Array -> Smart Hybrid Inverter (DC Amber)
 *   2. Smart Inverter <-> 40 kWh Battery Wall (Emerald Charge / Amber Discharge)
 *   3. Smart Inverter -> Café Smart Appliances Bus (Electric Cyan AC)
 *   4. Smart Inverter <-> Exterior City Grid Pillar (Green Export / Coral Import)
 */
export class EnergyFlowVisual {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'EnergyFlowVisualGroup';
    scene.add(this.group);

    this.visible = true;
    this.particleDensity = 1.0;
    this.streams = {};

    this._buildStreams();
  }

  setParticleDensity(ratio) {
    this.particleDensity = Math.max(0.2, Math.min(1.0, ratio));
  }

  _createStream(key, pointsArr, colorHex, particleCount = 12, radius = 0.032) {
    const pts = pointsArr.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.15);

    // Subtle translucent conduit pipe
    const tubeGeo = new THREE.TubeGeometry(curve, 48, radius, 8, false);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.28,
      roughness: 0.2,
      metalness: 0.3
    });
    const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    this.group.add(tubeMesh);

    // Animated glowing energy orbs along curve
    const orbGeo = new THREE.SphereGeometry(radius * 2.15, 10, 10);
    const orbMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95
    });

    const orbs = [];
    for (let i = 0; i < particleCount; i++) {
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.userData.offset = i / particleCount;
      this.group.add(orb);
      orbs.push(orb);
    }

    this.streams[key] = {
      curve,
      tubeMat,
      orbMat,
      orbs,
      phase: 0
    };
  }

  _buildStreams() {
    // 1. Rooftop Solar Combiner -> down conduit -> Smart Hybrid Inverter (-5.3, 1.5, -4.8)
    this._createStream(
      'solarToInverter',
      [
        [3.0, 4.72, -1.3],
        [-1.5, 4.72, -3.5],
        [-5.3, 4.72, -4.8],
        [-5.3, 2.35, -4.8],
        [-5.3, 1.65, -4.8]
      ],
      0xfbbf24,
      16,
      0.036
    );

    // 2. Smart Inverter (-5.3, 1.6, -4.8) <-> Battery Storage Wall (-6.75, 2.15, -4.6)
    this._createStream(
      'inverterToBattery',
      [
        [-5.45, 1.75, -4.8],
        [-5.95, 2.32, -4.72],
        [-6.65, 2.32, -4.62],
        [-6.78, 2.12, -4.6]
      ],
      0x10b981,
      10,
      0.036
    );

    // 3. Smart Inverter -> Overhead Bus -> Barista Espresso & Robo-Barista (0.8, 1.5, -2.35)
    this._createStream(
      'inverterToBar',
      [
        [-5.1, 1.85, -4.8],
        [-5.1, 3.65, -4.8],
        [-3.2, 3.65, -2.4],
        [0.4, 3.65, -2.4],
        [0.4, 1.65, -2.4]
      ],
      0x38bdf8,
      14,
      0.030
    );

    // 4. Smart Inverter -> AI Kiosks (-2.7, 1.1, 3.3)
    this._createStream(
      'inverterToKiosk',
      [
        [-5.0, 3.65, -4.2],
        [-4.2, 3.65, 0.4],
        [-3.0, 3.65, 3.1],
        [-2.75, 1.75, 3.25]
      ],
      0x2dd4bf,
      11,
      0.026
    );

    // 5. Smart Inverter <-> Exterior City Grid Pillar (-9.4, 1.25, -4.8)
    this._createStream(
      'inverterToGrid',
      [
        [-5.55, 1.15, -4.85],
        [-7.6, 1.15, -4.85],
        [-8.3, 1.15, -4.85],
        [-9.35, 1.15, -4.85]
      ],
      0x22c55e,
      9,
      0.032
    );
  }

  setVisible(flag) {
    this.visible = flag;
    this.group.visible = flag;
  }

  _animateStream(key, powerKw, dt, colorHex, reverse = false) {
    const s = this.streams[key];
    if (!s) return;

    const absP = Math.abs(powerKw);
    const active = absP > 0.03;

    s.tubeMat.color.setHex(colorHex);
    s.tubeMat.emissive.setHex(colorHex);
    s.tubeMat.opacity = active ? Math.min(0.45, 0.16 + absP * 0.05) : 0.08;
    s.orbMat.color.setHex(colorHex);

    const speed = active ? Math.min(0.85, 0.14 + absP * 0.09) : 0;
    s.phase = (s.phase + dt * speed * (reverse ? -1 : 1) + 10) % 1;

    const visibleCount = Math.max(2, Math.round(s.orbs.length * this.particleDensity));
    for (let i = 0; i < s.orbs.length; i++) {
      const orb = s.orbs[i];
      const show = active && i < visibleCount;
      orb.visible = show;
      if (!show) continue;
      const u = ((i / visibleCount) + s.phase) % 1;
      s.curve.getPointAt(u, orb.position);
      const pulse = 0.85 + 0.3 * Math.sin(u * Math.PI * 4 + s.phase * 12);
      orb.scale.setScalar(pulse);
    }
  }

  update(dt, engine) {
    if (!this.visible) return;
    const t = engine.telemetry;

    // 1. Solar DC Flow
    this._animateStream('solarToInverter', t.dcPowerKw, dt, 0xfbbf24, false);

    // 2. Battery Charge (+) vs Discharge (-)
    const charging = t.batteryFlowKw >= 0;
    this._animateStream(
      'inverterToBattery',
      t.batteryFlowKw,
      dt,
      charging ? 0x10b981 : 0xf97316,
      !charging
    );

    // 3. Café Kitchen & Bar Appliances Load (Espresso, Grinder, Microwave, Griller, Blender, Fridge)
    const a = engine.appliances;
    const barLoad =
      (a.espresso ? a.espresso.currentKw : 0) +
      (a.coffeeGrinder ? a.coffeeGrinder.currentKw : 0) +
      (a.microwave ? a.microwave.currentKw : 0) +
      (a.sandwichGriller ? a.sandwichGriller.currentKw : 0) +
      (a.blender ? a.blender.currentKw : 0) +
      (a.refrigerator ? a.refrigerator.currentKw : 0);
    this._animateStream('inverterToBar', barLoad, dt, 0x38bdf8, false);

    // 4. Café Comfort, Lighting & IT Load (AC, 4 Ceiling Fans, 12 LEDs, Exhaust, Water Purifier, POS/Router)
    const facilityLoad =
      (a.airConditioner ? a.airConditioner.currentKw : 0) +
      (a.ceilingFans ? a.ceilingFans.currentKw : 0) +
      (a.ledLights ? a.ledLights.currentKw : 0) +
      (a.exhaustFan ? a.exhaustFan.currentKw : 0) +
      (a.waterPurifier ? a.waterPurifier.currentKw : 0) +
      (a.posRouter ? a.posRouter.currentKw : 0);
    this._animateStream('inverterToKiosk', facilityLoad, dt, 0x2dd4bf, false);

    // 5. City Grid Export (+) vs Import (-)
    const exporting = t.gridFlowKw >= 0;
    this._animateStream(
      'inverterToGrid',
      t.gridFlowKw,
      dt,
      exporting ? 0x22c55e : 0xf43f5e,
      !exporting
    );
  }
}
