import * as THREE from 'three';
import { SolarEngine } from './simulation/SolarEngine.js';
import { CAMERA_PRESETS, COMPONENT_REGISTRY, TOUR_ORDER } from './simulation/ComponentRegistry.js';
import { CameraController } from './scene/CameraController.js';
import { CafeScene } from './scene/CafeScene.js';
import { EnergyFlowVisual } from './scene/EnergyFlowVisual.js';
import { RobotController } from './scene/RobotController.js';
import { QualityManager } from './scene/QualityManager.js';
import { DashboardUI } from './ui/DashboardUI.js';
import { InspectorUI } from './ui/InspectorUI.js';
import { TouchControlsUI } from './ui/TouchControlsUI.js';

/**
 * Solaris AI Café — Cross-Platform Desktop & Mobile 3D Simulation Bootstrap
 */
class SustainableCafeApp {
  constructor() {
    this.canvas = document.getElementById('cafe-canvas');
    this.tooltip = document.getElementById('hover-tooltip');
    this.loadingOverlay = document.getElementById('loading-overlay');
    this.loadingBar = document.getElementById('loading-bar-fill');
    this.loadingText = document.getElementById('loading-status');

    // Graceful WebGL capability check
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: window.innerWidth > 900,
        powerPreference: 'high-performance'
      });
    } catch (err) {
      if (this.loadingText) {
        this.loadingText.textContent = 'WebGL is unavailable on this browser/device. Please enable hardware acceleration.';
      }
      throw err;
    }

    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Scene & Responsive Camera
    this.scene = new THREE.Scene();
    const initFov = window.innerWidth < 768 ? 56 : 48;
    this.camera = new THREE.PerspectiveCamera(initFov, window.innerWidth / window.innerHeight, 0.15, 240);

    // Core Subsystems
    this.engine = new SolarEngine();
    this.cameraCtrl = new CameraController(this.camera, this.canvas);
    this.cameraCtrl.setImmediate(CAMERA_PRESETS.exterior.pos, CAMERA_PRESETS.exterior.target);

    this.robotCtrl = new RobotController();
    this.cafeScene = new CafeScene(this.scene, this.robotCtrl);
    this.energyFlow = new EnergyFlowVisual(this.scene);

    // UI Controllers
    this.dashboard = new DashboardUI(this.engine, {
      onToggleFlows: (visible) => this.energyFlow.setVisible(visible),
      onSelectCameraPreset: (presetKey) => this.goToPreset(presetKey),
      onSelectComponent: (compId) => this.selectComponent(compId),
      onPlaceOrder: () => this.placeOrder('Dashboard AI Order'),
      onQualityModeChange: (mode) => this.qualityMgr.setMode(mode),
      onExpandMobile: () => this.inspector.close()
    });

    this.inspector = new InspectorUI(this.engine, {
      onSelectComponent: (compId) => this.selectComponent(compId),
      onPlaceOrder: () => this.placeOrder('Inspector Order'),
      onDispatchRobot: () => {
        this.engine.triggerCoffeeOrder('Table Summon');
        this.robotCtrl.dispatchDelivery();
      }
    });

    this.touchControls = new TouchControlsUI(this.cameraCtrl);

    // Adaptive Graphics Quality Manager
    this.qualityMgr = new QualityManager(
      this.renderer,
      this.cafeScene,
      this.energyFlow,
      (qInfo) => this.dashboard.updateQualityStatus(qInfo)
    );

    // Raycasting & Multi-Touch Safe Pointer State
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.activePointers = new Set();
    this.multiTouchGesture = false;
    this.pointerDownPos = { x: 0, y: 0 };
    this.uiRefreshAcc = 0;
    this.clock = new THREE.Clock();
    this.loaded = false;
    this.contextLost = false;

    this._bindEvents();
    this._exposeDebugHandle();
    this._start();
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.fov = w < 768 ? 56 : 48;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    });

    // Save battery when background tab is inactive
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        this.clock.getDelta();
      }
    });

    // WebGL Context Loss Resilience (especially important on mobile Safari/Chrome)
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.qualityMgr.applyTier(this.qualityMgr.currentTier);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.activePointers.add(e.pointerId);
      if (this.activePointers.size > 1) {
        this.multiTouchGesture = true;
      } else {
        this.multiTouchGesture = false;
        this.pointerDownPos.x = e.clientX;
        this.pointerDownPos.y = e.clientY;
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        this._handleHover(e);
      }
    });

    const handlePointerEnd = (e) => {
      const wasSingleTap = !this.multiTouchGesture && this.activePointers.size === 1;
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size === 0) {
        this.multiTouchGesture = false;
      }

      if (e.type === 'pointerup' && wasSingleTap && (e.pointerType !== 'mouse' || e.button === 0)) {
        const tapThreshold = e.pointerType === 'touch' ? 12 : 6;
        const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
        if (moved < tapThreshold) {
          const hitId = this._pickComponent(e.clientX, e.clientY);
          if (hitId) {
            this.selectComponent(hitId);
          }
        }
      }
    };

    this.canvas.addEventListener('pointerup', handlePointerEnd);
    this.canvas.addEventListener('pointercancel', handlePointerEnd);

    // Guided Tour Launch Button
    const tourBtn = document.getElementById('btn-start-tour');
    if (tourBtn) {
      tourBtn.addEventListener('click', () => {
        this.selectComponent(TOUR_ORDER[0]);
      });
    }

    // Keyboard shortcuts (Escape closes inspector, 1-5 camera presets)
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
      if (e.key === 'Escape') this.inspector.close();
      if (e.key === '1') this.goToPreset('exterior');
      if (e.key === '2') this.goToPreset('interior');
      if (e.key === '3') this.goToPreset('rooftop');
      if (e.key === '4') this.goToPreset('energyRoom');
      if (e.key === '5') this.goToPreset('barista');
    });
  }

  _isGlassObject(obj) {
    if (!obj || !obj.material) return false;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    return mats.length > 0 && mats.every((m) => m && m.transparent && m.opacity < 0.45);
  }

  _pickComponent(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.cafeScene.interactiveRoots, true);

    let buildingFallback = null;
    for (const hit of hits) {
      const cid = hit.object.userData.componentId;
      if (!cid) continue;
      const isGlass = this._isGlassObject(hit.object);
      if (cid === 'cafe_architecture') {
        if (!buildingFallback && !isGlass) buildingFallback = cid;
        continue;
      }
      return cid;
    }
    return buildingFallback;
  }

  _handleHover(e) {
    if (!this.loaded) return;
    const cid = this._pickComponent(e.clientX, e.clientY);
    if (cid && COMPONENT_REGISTRY[cid]) {
      this.canvas.style.cursor = 'pointer';
      const info = COMPONENT_REGISTRY[cid];
      this.tooltip.textContent = `${info.name} — Click to Inspect`;
      this.tooltip.style.left = `${e.clientX + 14}px`;
      this.tooltip.style.top = `${e.clientY - 12}px`;
      this.tooltip.classList.add('visible');
    } else {
      this.canvas.style.cursor = 'grab';
      this.tooltip.classList.remove('visible');
    }
  }

  selectComponent(componentId) {
    const info = COMPONENT_REGISTRY[componentId];
    if (!info) return;

    if (window.innerWidth <= 900) {
      this.dashboard.setCollapsed(true);
    }

    if (componentId === 'robo_server') {
      const botPos = this.robotCtrl.getServerWorldPosition();
      this.cameraCtrl.focusOn(
        [botPos.x + 2.1, botPos.y + 1.45, botPos.z + 2.2],
        [botPos.x, botPos.y + 0.72, botPos.z],
        1.05
      );
    } else {
      this.cameraCtrl.focusOn(info.cameraPos, info.targetPos, 1.15);
    }

    this.inspector.open(componentId);
  }

  goToPreset(presetKey) {
    const preset = CAMERA_PRESETS[presetKey];
    if (!preset) return;
    this.cameraCtrl.focusOn(preset.pos, preset.target, 1.1);
  }

  placeOrder(source = 'AI Kiosk') {
    this.engine.triggerCoffeeOrder(source);
    this.robotCtrl.dispatchDelivery();
    this.dashboard.render();
    this.inspector.updateLiveMetrics();
  }

  async _start() {
    try {
      await this.cafeScene.loadAllModels((frac, filename) => {
        if (this.loadingBar) this.loadingBar.style.width = `${Math.round(frac * 100)}%`;
        if (this.loadingText) this.loadingText.textContent = `Loading optimized 3D asset: ${filename}`;
      });
      this.loaded = true;
      this.dashboard.render();
      if (this.loadingOverlay) {
        this.loadingOverlay.classList.add('hidden');
      }
      this._animate();
    } catch (err) {
      console.error('Failed to initialize Sustainable Café simulation:', err);
      if (this.loadingText) {
        this.loadingText.textContent = `Error loading 3D assets: ${err.message}`;
      }
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    if (document.hidden || this.contextLost) return;

    const dt = Math.min(this.clock.getDelta(), 0.08);

    this.qualityMgr.update(dt);
    this.engine.update(dt);
    this.cafeScene.update(dt, this.engine);
    this.robotCtrl.update(dt, this.engine);
    this.energyFlow.update(dt, this.engine);
    this.cameraCtrl.update(dt);

    // Throttle DOM telemetry updates to ~6 Hz for silky-smooth 60 FPS WebGL
    this.uiRefreshAcc += dt;
    if (this.uiRefreshAcc >= 0.16) {
      this.uiRefreshAcc = 0;
      this.dashboard.render();
      this.inspector.updateLiveMetrics();
    }

    this.renderer.render(this.scene, this.camera);
  }

  _exposeDebugHandle() {
    window.__CAFE_SIM__ = {
      isLoaded: () => this.loaded,
      engine: this.engine,
      qualityMgr: this.qualityMgr,
      cameraCtrl: this.cameraCtrl,
      selectComponent: (id) => this.selectComponent(id),
      goToPreset: (key) => this.goToPreset(key),
      setCameraImmediate: (pos, target) => this.cameraCtrl.setImmediate(pos, target),
      placeOrder: () => this.placeOrder('Automated Test'),
      closeInspector: () => this.inspector.close(),
      getComponentIds: () => Object.keys(COMPONENT_REGISTRY),
      getSceneStats: () => {
        let meshes = 0;
        this.scene.traverse((o) => { if (o.isMesh) meshes++; });
        return {
          meshes,
          drawCalls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
          interactiveRoots: this.cafeScene.interactiveRoots.length,
          solarPanels: this.cafeScene.solarTiltNodes.length,
          quality: {
            mode: this.qualityMgr.mode,
            tier: this.qualityMgr.currentTier,
            isMobile: this.qualityMgr.isMobile,
            dpr: this.renderer.getPixelRatio()
          },
          telemetry: { ...this.engine.telemetry }
        };
      }
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new SustainableCafeApp();
});
