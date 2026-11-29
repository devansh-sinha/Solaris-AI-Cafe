import * as THREE from 'three';

/**
 * Adaptive Graphics Quality Manager for Cross-Platform Desktop & Mobile WebGL.
 * Automatically selects an optimal starting tier based on device capability and
 * dynamically adjusts pixel ratio, shadow maps, and particle density to preserve smooth FPS.
 */
export const QUALITY_TIERS = {
  high: {
    id: 'high',
    label: 'High',
    maxDpr: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    particleRatio: 1.0
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    maxDpr: 1.35,
    shadows: true,
    shadowMapSize: 1024,
    particleRatio: 0.65
  },
  low: {
    id: 'low',
    label: 'Low',
    maxDpr: 1.0,
    shadows: false,
    shadowMapSize: 512,
    particleRatio: 0.35
  }
};

export class QualityManager {
  constructor(renderer, cafeScene, energyFlow, onQualityChange) {
    this.renderer = renderer;
    this.cafeScene = cafeScene;
    this.energyFlow = energyFlow;
    this.onQualityChange = onQualityChange;

    this.mode = 'auto'; // 'auto' | 'high' | 'medium' | 'low'
    this.isMobile = this._detectMobile();
    this.currentTier = this._detectInitialTier();

    // Rolling FPS monitor for dynamic auto-adaptation
    this.frameCount = 0;
    this.sampleElapsed = 0;
    this.currentFps = 60;
    this.lowFpsStreak = 0;
    this.highFpsStreak = 0;

    this.applyTier(this.currentTier);
  }

  _detectMobile() {
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const smallViewport = Math.min(window.innerWidth, window.innerHeight) <= 820;
    const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    return Boolean(coarse || uaMobile || (smallViewport && navigator.maxTouchPoints > 0));
  }

  _detectInitialTier() {
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    if (this.isMobile) {
      return (cores >= 6 && mem >= 4) ? 'medium' : 'low';
    }
    if (cores <= 2 || mem <= 2) return 'medium';
    return 'high';
  }

  setMode(mode) {
    if (!['auto', 'high', 'medium', 'low'].includes(mode)) return;
    this.mode = mode;
    this.lowFpsStreak = 0;
    this.highFpsStreak = 0;
    if (mode === 'auto') {
      this.applyTier(this._detectInitialTier());
    } else {
      this.applyTier(mode);
    }
  }

  applyTier(tierKey) {
    const cfg = QUALITY_TIERS[tierKey] || QUALITY_TIERS.medium;
    this.currentTier = cfg.id;

    // 1. Adaptive Pixel Ratio
    const targetDpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);

    // 2. Adaptive Shadows
    this.renderer.shadowMap.enabled = cfg.shadows;
    if (this.cafeScene && this.cafeScene.sunLight) {
      const sun = this.cafeScene.sunLight;
      sun.castShadow = cfg.shadows;
      if (cfg.shadows && sun.shadow.mapSize.width !== cfg.shadowMapSize) {
        sun.shadow.mapSize.set(cfg.shadowMapSize, cfg.shadowMapSize);
        if (sun.shadow.map) {
          sun.shadow.map.dispose();
          sun.shadow.map = null;
        }
      }
    }

    // 3. Adaptive Energy Flow Particle Density
    if (this.energyFlow && typeof this.energyFlow.setParticleDensity === 'function') {
      this.energyFlow.setParticleDensity(cfg.particleRatio);
    }

    if (this.onQualityChange) {
      this.onQualityChange({
        mode: this.mode,
        tier: this.currentTier,
        fps: Math.round(this.currentFps),
        dpr: Number(targetDpr.toFixed(2)),
        shadows: cfg.shadows
      });
    }
  }

  update(dt) {
    if (document.hidden || dt <= 0 || dt > 0.5) return;

    this.frameCount += 1;
    this.sampleElapsed += dt;

    if (this.sampleElapsed >= 2.0) {
      this.currentFps = this.frameCount / this.sampleElapsed;
      this.frameCount = 0;
      this.sampleElapsed = 0;

      if (this.mode === 'auto') {
        if (this.currentFps < 26) {
          this.lowFpsStreak += 1;
          this.highFpsStreak = 0;
          if (this.lowFpsStreak >= 2) {
            this.lowFpsStreak = 0;
            if (this.currentTier === 'high') this.applyTier('medium');
            else if (this.currentTier === 'medium') this.applyTier('low');
          }
        } else if (this.currentFps > 54) {
          this.highFpsStreak += 1;
          this.lowFpsStreak = 0;
          if (this.highFpsStreak >= 4) {
            this.highFpsStreak = 0;
            if (this.currentTier === 'low') this.applyTier('medium');
            else if (this.currentTier === 'medium' && !this.isMobile) this.applyTier('high');
          }
        } else {
          this.lowFpsStreak = 0;
          this.highFpsStreak = 0;
        }
      }

      if (this.onQualityChange) {
        const cfg = QUALITY_TIERS[this.currentTier];
        this.onQualityChange({
          mode: this.mode,
          tier: this.currentTier,
          fps: Math.round(this.currentFps),
          dpr: Number(this.renderer.getPixelRatio().toFixed(2)),
          shadows: cfg.shadows
        });
      }
    }
  }
}
