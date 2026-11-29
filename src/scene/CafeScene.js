import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { WEATHER_PRESETS } from '../simulation/SolarEngine.js';

/**
 * Loads all 11 Draco-compressed Blender 5.3 GLB models, constructs the surrounding biophilic park plaza,
 * manages physically-based Day/Night sky & lighting, animates rooftop solar panel tilt,
 * battery SoC LED bar, and exposes raycastable clickable component groups.
 */
export class CafeScene {
  constructor(scene, robotController) {
    this.scene = scene;
    this.robotController = robotController;

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('./draco/');
    this.dracoLoader.setDecoderConfig({ type: 'wasm' });

    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(this.dracoLoader);

    this.interactiveRoots = [];     // Clickable 3D roots tagged with userData.componentId
    this.solarTiltNodes = [];       // All 18 rooftop SolarTiltAssembly pivot nodes
    this.ceilingFanRotors = [];     // All 4 animated Ceiling Fan rotors
    this.exhaustFanRotor = null;    // Animated Kitchen Exhaust Fan impeller
    this.ledBulbMaterials = [];     // Materials for the 12 ceiling LED bulbs
    this.batteryLedMesh = null;
    this.batteryLedBaseScaleY = 1;
    this.interiorLights = [];
    this.bollardEmissives = [];
    this.hoveredComponentId = null;

    this._buildSkyAndLighting();
    this._buildEnvironmentPlaza();
  }

  _buildSkyAndLighting() {
    // Procedural gradient Sky Dome Shader
    const skyGeo = new THREE.SphereGeometry(140, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x1e6091) },
        horizonColor: { value: new THREE.Color(0xb8e0f6) },
        sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
        sunGlowColor: { value: new THREE.Color(0xfff1c9) },
        sunGlowStrength: { value: 0.45 }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunGlowColor;
        uniform float sunGlowStrength;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.58));
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunGlowColor * pow(sunDot, 16.0) * sunGlowStrength;
          col += sunGlowColor * pow(sunDot, 180.0) * sunGlowStrength * 1.4;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);

    // Night Starfield
    const starCount = 450;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.15 + Math.random() * 0.85);
      const r = 115;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xe2f1ff,
      size: 0.75,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.scene.add(this.stars);

    // Visible Glowing Sun Orb
    this.sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
    );
    this.scene.add(this.sunOrb);

    // Fog
    this.scene.fog = new THREE.FogExp2(0xc8e4f5, 0.004);

    // Main Directional Sun / Moon Light with Shadows
    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 2.4);
    this.sunLight.position.set(18, 28, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    const d = 22;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    // Hemisphere Sky/Ground Fill Light
    this.hemiLight = new THREE.HemisphereLight(0xaad8ff, 0x3b4d36, 0.85);
    this.scene.add(this.hemiLight);

    // Warm Interior Architectural Lights (ramp up automatically at dusk/night)
    const interiorConfigs = [
      { pos: [1.2, 3.1, -2.1], color: 0xffd296, baseIntensity: 2.8, dist: 12 }, // Bar counter
      { pos: [2.4, 3.1, 2.4], color: 0xffdca8, baseIntensity: 2.4, dist: 13 },  // East seating
      { pos: [-2.2, 3.0, 2.6], color: 0xffe0b5, baseIntensity: 2.2, dist: 11 }, // Kiosks
      { pos: [-6.0, 3.0, -3.5], color: 0x67e8f9, baseIntensity: 2.1, dist: 9 }, // Microgrid Energy Room cyan glow
      { pos: [0.0, 3.6, 8.0], color: 0xffcf88, baseIntensity: 1.6, dist: 12 }   // Warm outdoor pergola patio glow
    ];
    for (const cfg of interiorConfigs) {
      const pt = new THREE.PointLight(cfg.color, cfg.baseIntensity, cfg.dist, 1.5);
      pt.position.set(...cfg.pos);
      pt.userData.baseIntensity = cfg.baseIntensity;
      this.scene.add(pt);
      this.interiorLights.push(pt);
    }
  }

  _buildEnvironmentPlaza() {
    // Lush Landscaped Park Ground
    const groundGeo = new THREE.CircleGeometry(95, 64);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x3b6238,
      roughness: 0.94,
      metalness: 0.0
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Architectural Permeable Stone Plaza around Café
    const plazaMat = new THREE.MeshStandardMaterial({
      color: 0x9ca39b,
      roughness: 0.84,
      metalness: 0.04
    });
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(26, 0.06, 28), plazaMat);
    plaza.position.set(0, 0.02, 2.5);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Entrance Stepping-Stone Promenade Walkway (+Z South)
    const stepMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cb, roughness: 0.75 });
    for (let i = 0; i < 6; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.05, 0.85), stepMat);
      step.position.set(0, 0.05, 11.2 + i * 1.35);
      step.receiveShadow = true;
      this.scene.add(step);
    }

    // Stylized Architectural Park Trees around Perimeter (shared geometries for minimal draw overhead)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.9 });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x2f6b34, roughness: 0.8 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x41823e, roughness: 0.78 });
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.4, 8);
    const canopyGeo1 = new THREE.DodecahedronGeometry(1.45, 1);
    const canopyGeo2 = new THREE.DodecahedronGeometry(1.05, 1);

    const treeCoords = [
      [-13.5, 8.5, 1.15], [-14.2, -3.0, 1.3], [-12.0, -10.5, 1.2],
      [13.8, 9.0, 1.25], [14.5, -1.5, 1.1], [12.5, -10.0, 1.35],
      [-4.5, -11.8, 1.05], [5.5, -12.0, 1.15], [11.5, 14.5, 1.0], [-11.5, 14.5, 1.1]
    ];
    for (const [tx, tz, sc] of treeCoords) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.2;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      const canopy1 = new THREE.Mesh(canopyGeo1, leafMat1);
      canopy1.position.set(0, 3.1, 0);
      canopy1.scale.set(1.15, 0.9, 1.15);
      canopy1.castShadow = true;
      tree.add(canopy1);

      const canopy2 = new THREE.Mesh(canopyGeo2, leafMat2);
      canopy2.position.set(0.5, 3.9, 0.3);
      canopy2.castShadow = true;
      tree.add(canopy2);

      tree.position.set(tx, 0, tz);
      tree.scale.setScalar(sc);
      this.scene.add(tree);
    }

    // Exterior Solar Path Bollards (auto-glow at night, shared geometries)
    const bollardBodyMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.4, metalness: 0.7 });
    const bollardPostGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.72, 10);
    const bollardLampGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.19, 10);
    const sharedBollardLampMat = new THREE.MeshStandardMaterial({
      color: 0xffe8a3,
      emissive: 0xffc44d,
      emissiveIntensity: 0.6
    });
    this.bollardEmissives.push(sharedBollardLampMat);

    const bollardPositions = [
      [-2.5, 11.2], [2.5, 11.2], [-2.5, 14.2], [2.5, 14.2],
      [-9.5, 7.5], [9.5, 7.5], [9.5, -2.5]
    ];
    for (const [bx, bz] of bollardPositions) {
      const post = new THREE.Mesh(bollardPostGeo, bollardBodyMat);
      post.position.set(bx, 0.38, bz);
      post.castShadow = true;
      this.scene.add(post);

      const lamp = new THREE.Mesh(bollardLampGeo, sharedBollardLampMat);
      lamp.position.set(bx, 0.63, bz);
      this.scene.add(lamp);
    }

    // Exterior Smart City Microgrid Connection Pillar (-9.5, 0, -4.85)
    const gridGroup = new THREE.Group();
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 1.72, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x26323d, roughness: 0.35, metalness: 0.72 })
    );
    pillar.position.y = 0.86;
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    gridGroup.add(pillar);

    const gridScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.24, 0.04),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 2.2
      })
    );
    gridScreen.position.set(0, 1.28, 0.24);
    gridGroup.add(gridScreen);
    gridGroup.position.set(-9.5, 0.04, -4.85);
    this._tagInteractive(gridGroup, 'smart_inverter');
    this.scene.add(gridGroup);
  }

  _loadGLB(filename) {
    return new Promise((resolve, reject) => {
      this.loader.load(
        `./models/${filename}`,
        (gltf) => {
          const root = gltf.scene;
          root.traverse((obj) => {
            if (obj.isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              const isGlassMesh = mats.length > 0 && mats.every((m) => m && m.transparent && m.opacity < 0.6);
              if (isGlassMesh) {
                obj.castShadow = false;
                mats.forEach((m) => { m.depthWrite = false; });
              }
            }
          });
          resolve(root);
        },
        undefined,
        (err) => reject(new Error(`Failed loading ${filename}: ${err.message || err}`))
      );
    });
  }

  _addBacklitCafeSign(parent) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 144;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0d1520';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle emerald glow underline
    const grad = ctx.createLinearGradient(80, 0, 944, 0);
    grad.addColorStop(0, '#10b981');
    grad.addColorStop(0.5, '#fbbf24');
    grad.addColorStop(1, '#10b981');

    // Sunburst emblem
    ctx.save();
    ctx.translate(108, 72);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 5;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Crisp illuminated architectural typography
    ctx.font = '800 66px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(251, 191, 36, 0.55)';
    ctx.shadowBlur = 14;
    ctx.fillText('SOLARIS AI CAFÉ', 175, 75);

    ctx.shadowBlur = 0;
    ctx.fillStyle = grad;
    ctx.fillRect(175, 114, 720, 5);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const signMat = new THREE.MeshBasicMaterial({ map: tex });
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.95, 0.54), signMat);
    signMesh.position.set(0, 4.72, 7.22);
    parent.add(signMesh);
  }

  _tagInteractive(root, componentId) {
    root.userData.componentId = componentId;
    root.traverse((child) => {
      child.userData.componentId = componentId;
    });
    this.interactiveRoots.push(root);
  }

  async loadAllModels(onProgress) {
    const assetFiles = [
      'cafe_building.glb',
      'solar_panel.glb',
      'battery_wall.glb',
      'smart_inverter.glb',
      'ai_kiosk.glb',
      'robo_barista.glb',
      'robo_server.glb',
      'smart_espresso.glb',
      'smart_fridge.glb',
      'cafe_table_set.glb',
      'indoor_planter.glb',
      'led_light.glb',
      'ceiling_fan.glb',
      'coffee_grinder.glb',
      'microwave.glb',
      'sandwich_griller.glb',
      'blender.glb',
      'water_purifier.glb',
      'pos_router.glb',
      'exhaust_fan.glb',
      'air_conditioner.glb'
    ];

    const loaded = {};
    let done = 0;
    await Promise.all(
      assetFiles.map(async (file) => {
        loaded[file] = await this._loadGLB(file);
        done += 1;
        if (onProgress) onProgress(done / assetFiles.length, file);
      })
    );

    // 1. Main Café Building Architecture
    const building = loaded['cafe_building.glb'];
    // Replace placeholder rectangular sign blocks with a crisp backlit "SOLARIS AI CAFÉ" architectural sign
    building.traverse((obj) => {
      if (obj.name && (obj.name.startsWith('SignLetterBlock_') || obj.name === 'SignEmblem')) {
        obj.visible = false;
      }
    });
    this._addBacklitCafeSign(building);
    this._tagInteractive(building, 'cafe_architecture');
    this.scene.add(building);

    // 2. Rooftop Solar Panel Array (18 Panels: 3 rows x 6 columns on roof Y = 4.52)
    const solarArrayGroup = new THREE.Group();
    solarArrayGroup.name = 'RooftopSolarArray';
    const xCols = [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5];
    const zRows = [-3.9, -1.35, 1.2];
    const panelTemplate = loaded['solar_panel.glb'];

    for (const zr of zRows) {
      for (const xc of xCols) {
        const panel = panelTemplate.clone(true);
        panel.position.set(xc, 4.52, zr);
        const tiltNode = panel.getObjectByName('SolarTiltAssembly');
        if (tiltNode) {
          this.solarTiltNodes.push(tiltNode);
        }
        solarArrayGroup.add(panel);
      }
    }
    this._tagInteractive(solarArrayGroup, 'solar_array');
    this.scene.add(solarArrayGroup);

    // 3. 40 kWh LiFePO4 Battery Wall (inside glass Microgrid Energy Room)
    const battery = loaded['battery_wall.glb'];
    battery.position.set(-6.78, 0.24, -4.60);
    battery.rotation.y = 0.22;
    this.batteryLedMesh = battery.getObjectByName('BatteryStatusLED');
    if (this.batteryLedMesh) {
      this.batteryLedBaseScaleY = this.batteryLedMesh.scale.y || 1;
    }
    this._tagInteractive(battery, 'battery_wall');
    this.scene.add(battery);

    // 4. Smart Hybrid MPPT Inverter (inside glass Microgrid Energy Room)
    const inverter = loaded['smart_inverter.glb'];
    inverter.position.set(-5.30, 0.24, -4.80);
    this._tagInteractive(inverter, 'smart_inverter');
    this.scene.add(inverter);

    // 5. AI Vision & Voice Ordering Kiosks (x2 near open entrance)
    const kiosk1 = loaded['ai_kiosk.glb'];
    kiosk1.position.set(-2.70, 0.22, 3.30);
    kiosk1.rotation.y = 0.48;
    this._tagInteractive(kiosk1, 'ai_kiosk');
    this.scene.add(kiosk1);

    const kiosk2 = loaded['ai_kiosk.glb'].clone(true);
    kiosk2.position.set(-3.65, 0.22, 1.65);
    kiosk2.rotation.y = 0.72;
    this._tagInteractive(kiosk2, 'ai_kiosk');
    this.scene.add(kiosk2);

    // 6. Smart Induction Espresso Machine (on Artisan Coffee Counter Y = 1.26)
    const espresso = loaded['smart_espresso.glb'];
    espresso.position.set(0.15, 1.26, -2.35);
    this._tagInteractive(espresso, 'smart_espresso');
    this.scene.add(espresso);

    // 7. 6-Axis Robotic Barista Arm (mounted beside espresso machine on counter)
    const roboBarista = loaded['robo_barista.glb'];
    roboBarista.position.set(1.55, 1.26, -2.35);
    this._tagInteractive(roboBarista, 'robo_barista');
    this.robotController.attachBarista(roboBarista);
    this.scene.add(roboBarista);

    // 8. Low-E Smart Display Fridge (right of main coffee bar)
    const fridge = loaded['smart_fridge.glb'];
    fridge.position.set(5.30, 0.22, -2.35);
    this._tagInteractive(fridge, 'smart_fridge');
    this.scene.add(fridge);

    // 9. Autonomous LIDAR Serving Robot (cruises interior aisles)
    const roboServer = loaded['robo_server.glb'];
    this._tagInteractive(roboServer, 'robo_server');
    this.robotController.attachServer(roboServer);
    this.scene.add(roboServer);

    // 10. Sustainable Oak Café Table Sets (4 Indoor + 3 Sunlit Patio)
    const tableTemplate = loaded['cafe_table_set.glb'];
    const tableConfigs = [
      // Indoor seating
      { pos: [-0.25, 0.22, 2.25], rotY: 0.15 },
      { pos: [3.15, 0.22, 2.65], rotY: -0.25 },
      { pos: [5.65, 0.22, 0.55], rotY: Math.PI / 2 },
      { pos: [5.65, 0.22, 3.65], rotY: Math.PI / 2 },
      // Outdoor south timber patio under pergola
      { pos: [-4.4, 0.17, 8.15], rotY: 0.1 },
      { pos: [0.0, 0.17, 8.15], rotY: 0.0 },
      { pos: [4.4, 0.17, 8.15], rotY: -0.1 }
    ];
    for (const tc of tableConfigs) {
      const tbl = tableTemplate.clone(true);
      tbl.position.set(...tc.pos);
      tbl.rotation.y = tc.rotY;
      this._tagInteractive(tbl, 'smart_table');
      this.scene.add(tbl);
    }

    // 11. Biophilic Hydroponic Herb & Air-Purifying Planter Towers
    const planterTemplate = loaded['indoor_planter.glb'];
    const planterPos = [
      [-6.85, 0.22, 4.65],
      [6.95, 0.22, -4.65],
      [6.95, 0.22, 4.75],
      [-3.40, 0.22, -4.75]
    ];
    for (const pp of planterPos) {
      const pl = planterTemplate.clone(true);
      pl.position.set(...pp);
      this._tagInteractive(pl, 'hydro_planter');
      this.scene.add(pl);
    }

    // ---------------- ALL REMAINING DATASHEET APPLIANCES ----------------

    // 12. Exactly 12 LED Lights (12 x 12W) in a clean 3x4 architectural ceiling grid
    const ledTemplate = loaded['led_light.glb'];
    const ledGroup = new THREE.Group();
    ledGroup.name = 'CafeLedLights12';
    const ledCols = [-3.2, -0.4, 2.4, 5.2];
    const ledRows = [-2.35, 0.55, 3.35];
    for (const lz of ledRows) {
      for (const lx of ledCols) {
        const fixture = ledTemplate.clone(true);
        fixture.position.set(lx, 3.88, lz);
        const bulb = fixture.getObjectByName('LedDiffuser');
        if (bulb && bulb.material && !this.ledBulbMaterials.includes(bulb.material)) {
          this.ledBulbMaterials.push(bulb.material);
        }
        ledGroup.add(fixture);
      }
    }
    this._tagInteractive(ledGroup, 'led_lights');
    this.scene.add(ledGroup);

    // 13. Exactly 4 Animated Ceiling Fans (4 x 65W) in a 2x2 ceiling grid
    const fanTemplate = loaded['ceiling_fan.glb'];
    const fanGroup = new THREE.Group();
    fanGroup.name = 'CafeCeilingFans4';
    const fanCoords = [
      [-1.8, 3.88, -0.8],
      [3.8, 3.88, -0.8],
      [-1.8, 3.88, 2.4],
      [3.8, 3.88, 2.4]
    ];
    for (const [fx, fy, fz] of fanCoords) {
      const fan = fanTemplate.clone(true);
      fan.position.set(fx, fy, fz);
      const rotor = fan.getObjectByName('FanBlades');
      if (rotor) this.ceilingFanRotors.push(rotor);
      fanGroup.add(fan);
    }
    this._tagInteractive(fanGroup, 'ceiling_fans');
    this.scene.add(fanGroup);

    // 14. Commercial 250W Burr Coffee Grinder (next to Espresso Machine on main counter)
    const grinder = loaded['coffee_grinder.glb'];
    grinder.position.set(-0.70, 1.26, -2.35);
    this._tagInteractive(grinder, 'coffee_grinder');
    this.scene.add(grinder);

    // 15. Commercial 1,200W Microwave Oven (on Back-Bar Credenza)
    const microwave = loaded['microwave.glb'];
    microwave.position.set(-0.65, 1.20, -5.18);
    this._tagInteractive(microwave, 'microwave');
    this.scene.add(microwave);

    // 16. Commercial 1,500W Sandwich Griller / Panini Press (on Back-Bar Credenza)
    const griller = loaded['sandwich_griller.glb'];
    griller.position.set(0.55, 1.20, -5.18);
    this._tagInteractive(griller, 'sandwich_griller');
    this.scene.add(griller);

    // 17. Commercial 500W Smoothie Blender (on Main Counter right of Robo-Barista)
    const blender = loaded['blender.glb'];
    blender.position.set(2.55, 1.26, -2.35);
    this._tagInteractive(blender, 'blender');
    this.scene.add(blender);

    // 18. Wall-Mounted 40W UV+RO Water Purifier (on Back-Bar Wall)
    const purifier = loaded['water_purifier.glb'];
    purifier.position.set(2.40, 1.85, -5.46);
    this._tagInteractive(purifier, 'water_purifier');
    this.scene.add(purifier);

    // 19. 60W POS Terminal & Dual-Antenna Wi-Fi Router (on West end of Main Counter)
    const posRouter = loaded['pos_router.glb'];
    posRouter.position.set(-1.60, 1.26, -2.25);
    this._tagInteractive(posRouter, 'pos_router');
    this.scene.add(posRouter);

    // 20. Commercial 100W Kitchen Exhaust Fan (mounted high on Back Wall above Griller)
    const exhaust = loaded['exhaust_fan.glb'];
    exhaust.position.set(0.55, 3.15, -5.52);
    this.exhaustFanRotor = exhaust.getObjectByName('ExhaustBlades');
    this._tagInteractive(exhaust, 'exhaust_fan');
    this.scene.add(exhaust);

    // 21. Commercial 1,500W Inverter Split Air Conditioner (mounted high on Back-East Wall)
    const acUnit = loaded['air_conditioner.glb'];
    acUnit.position.set(4.40, 3.15, -5.46);
    this._tagInteractive(acUnit, 'air_conditioner');
    this.scene.add(acUnit);

    // Free Draco WASM worker pool after all GLBs are decoded
    if (this.dracoLoader) {
      this.dracoLoader.dispose();
    }
  }

  update(dt, engine) {
    const t = engine.telemetry;
    const weatherPreset = WEATHER_PRESETS[engine.weather] || WEATHER_PRESETS.clear;

    // 1. Update Articulated Rooftop Solar Panel Tilt Angles smoothly
    const targetTiltRad = THREE.MathUtils.degToRad(engine.tiltDeg);
    for (const tiltNode of this.solarTiltNodes) {
      tiltNode.rotation.x += (targetTiltRad - tiltNode.rotation.x) * Math.min(1, dt * 8.0);
    }

    // 2. Update Battery Wall Status LED Bar (scale & color reflect live SoC%)
    if (this.batteryLedMesh) {
      const socFrac = Math.max(0.08, t.batterySocPct / 100);
      this.batteryLedMesh.scale.y = this.batteryLedBaseScaleY * socFrac;
      if (this.batteryLedMesh.material && this.batteryLedMesh.material.emissive) {
        if (t.batterySocPct > 55) {
          this.batteryLedMesh.material.emissive.setHex(0x10b981);
        } else if (t.batterySocPct > 25) {
          this.batteryLedMesh.material.emissive.setHex(0xf59e0b);
        } else {
          this.batteryLedMesh.material.emissive.setHex(0xef4444);
        }
      }
    }

    // 3. Dynamic Day / Night Cycle Sky, Sun, Moon & Interior Lighting
    const elev = t.sunElevationDeg;
    const sv = t.sunVector;

    // Normalized daylight factor (0 = deep night, 1 = full bright sun)
    const dayFactor = THREE.MathUtils.clamp((elev + 4) / 24, 0, 1);
    const goldenFactor = THREE.MathUtils.clamp(1 - Math.abs(elev - 6) / 14, 0, 1);
    const nightFactor = 1 - dayFactor;

    // Position Sun Orb & Directional Light
    const sunDist = 55;
    if (elev > -3) {
      this.sunLight.position.set(sv.x * 32, Math.max(4, sv.y * 36), sv.z * 32);
      this.sunOrb.visible = true;
      this.sunOrb.position.set(sv.x * sunDist, sv.y * sunDist, sv.z * sunDist);
    } else {
      // Soft moonlight from opposite sky arc at night
      this.sunLight.position.set(-16, 22, -14);
      this.sunOrb.visible = false;
    }

    // Sun Light Intensity & Color Temperature
    const sunColor = new THREE.Color(0xfff7ea)
      .lerp(new THREE.Color(0xff944d), goldenFactor * 0.72)
      .lerp(new THREE.Color(0x4a6fa5), nightFactor * 0.9);
    this.sunLight.color.copy(sunColor);
    const sunIntensity = (0.35 + dayFactor * 2.45 * weatherPreset.skyBrightness);
    this.sunLight.intensity = sunIntensity;

    // Sky Dome Gradient Colors
    const dayTop = new THREE.Color(0x1d6396).lerp(new THREE.Color(0x64748b), 1 - weatherPreset.skyBrightness);
    const dayHoriz = new THREE.Color(0xc2e5f8).lerp(new THREE.Color(0x94a3b8), 1 - weatherPreset.skyBrightness);
    const duskTop = new THREE.Color(0x28355b);
    const duskHoriz = new THREE.Color(0xf58c56);
    const nightTop = new THREE.Color(0x050b18);
    const nightHoriz = new THREE.Color(0x111d35);

    const topCol = nightTop.clone().lerp(dayTop, dayFactor).lerp(duskTop, goldenFactor * 0.55);
    const horizCol = nightHoriz.clone().lerp(dayHoriz, dayFactor).lerp(duskHoriz, goldenFactor * 0.65);

    this.skyMat.uniforms.topColor.value.copy(topCol);
    this.skyMat.uniforms.horizonColor.value.copy(horizCol);
    this.skyMat.uniforms.sunDir.value.set(sv.x, sv.y, sv.z).normalize();
    this.skyMat.uniforms.sunGlowStrength.value = Math.max(0.0, dayFactor * 0.55 * weatherPreset.skyBrightness);

    this.scene.fog.color.copy(horizCol);
    this.scene.fog.density = weatherPreset.fogDensity * (0.75 + nightFactor * 0.5);

    this.hemiLight.intensity = 0.25 + dayFactor * 0.72 * weatherPreset.skyBrightness;
    this.starMat.opacity = THREE.MathUtils.clamp((nightFactor - 0.35) * 1.4, 0, 0.92);

    // Warm Interior Café Lighting (driven by the 12 LED lights datasheet item) & Outdoor Solar Bollards
    const ledsActive = engine.appliances.ledLights && engine.appliances.ledLights.activeNow;
    const nightBoost = 0.48 + nightFactor * 1.48;
    for (const pt of this.interiorLights) {
      pt.intensity = ledsActive ? pt.userData.baseIntensity * nightBoost : 0.12;
    }
    for (const mat of this.ledBulbMaterials) {
      if (mat && 'emissiveIntensity' in mat) {
        mat.emissiveIntensity = ledsActive ? 4.2 : 0.15;
      }
    }
    for (const bm of this.bollardEmissives) {
      bm.emissiveIntensity = 0.2 + nightFactor * 3.8;
    }

    // Animate all 4 Ceiling Fans when active
    if (engine.appliances.ceilingFans && engine.appliances.ceilingFans.activeNow) {
      const spin = dt * 6.5;
      for (const rotor of this.ceilingFanRotors) {
        rotor.rotation.y += spin;
      }
    }

    // Animate Commercial Exhaust Fan impeller when active
    if (this.exhaustFanRotor && engine.appliances.exhaustFan && engine.appliances.exhaustFan.activeNow) {
      this.exhaustFanRotor.rotation.z += dt * 11.0;
    }
  }
}
