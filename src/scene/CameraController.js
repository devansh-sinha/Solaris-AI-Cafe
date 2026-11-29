import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Cross-Platform Camera Controller (Desktop + Touch Mobile):
 * - Desktop: WASD / Arrow keys (planar), Q/E (vertical), Shift (sprint), Mouse Orbit/Pan/Zoom
 * - Mobile/Touch: 1-finger Orbit, 2-finger Pinch-Zoom & Pan, plus virtual touch joystick movement
 * - Cinematic cubic ease-in-out focus zoom to any clicked/tapped 3D component or preset
 */
export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 1.0;
    this.controls.maxDistance = 52.0;
    this.controls.panSpeed = 0.85;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.95;

    // Mobile-native multi-touch gesture mapping
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN
    };

    this.keys = new Set();
    this.moveSpeed = 7.2;

    // Continuous analog movement vector from virtual touch joystick (-1..+1)
    this.virtualMove = { x: 0, z: 0, y: 0 };

    // Cinematic transition state
    this.transition = null;

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
      const code = e.code;
      if ([
        'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE',
        'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
        'ShiftLeft', 'ShiftRight'
      ].includes(code)) {
        this.keys.add(code);
        this.transition = null;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.virtualMove.x = 0;
      this.virtualMove.z = 0;
      this.virtualMove.y = 0;
    });

    // Cancel cinematic transition if user drags, pinches, or zooms manually
    this.controls.addEventListener('start', () => {
      this.transition = null;
    });
  }

  setVirtualMove(x, z, y = 0) {
    this.virtualMove.x = x;
    this.virtualMove.z = z;
    this.virtualMove.y = y;
    if (Math.abs(x) > 0.02 || Math.abs(z) > 0.02 || Math.abs(y) > 0.02) {
      this.transition = null;
    }
  }

  setImmediate(posArr, targetArr) {
    this.transition = null;
    this.camera.position.set(posArr[0], posArr[1], posArr[2]);
    this.controls.target.set(targetArr[0], targetArr[1], targetArr[2]);
    this.controls.update();
  }

  focusOn(posArr, targetArr, durationSec = 1.15) {
    this.transition = {
      startPos: this.camera.position.clone(),
      endPos: new THREE.Vector3(posArr[0], posArr[1], posArr[2]),
      startTarget: this.controls.target.clone(),
      endTarget: new THREE.Vector3(targetArr[0], targetArr[1], targetArr[2]),
      elapsed: 0,
      duration: Math.max(0.25, durationSec)
    };
  }

  update(dt) {
    const safeDt = Math.min(dt, 0.08);
    const hasVirtual =
      Math.abs(this.virtualMove.x) > 0.01 ||
      Math.abs(this.virtualMove.z) > 0.01 ||
      Math.abs(this.virtualMove.y) > 0.01;

    if (this.transition) {
      this.transition.elapsed += safeDt;
      const rawT = Math.min(1, this.transition.elapsed / this.transition.duration);
      const t = rawT < 0.5
        ? 4 * rawT * rawT * rawT
        : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

      this.camera.position.lerpVectors(this.transition.startPos, this.transition.endPos, t);
      this.controls.target.lerpVectors(this.transition.startTarget, this.transition.endTarget, t);

      if (rawT >= 1) {
        this.transition = null;
      }
    } else if (this.keys.size > 0 || hasVirtual) {
      const sprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) ? 1.85 : 1.0;
      const dist = this.moveSpeed * sprint * safeDt;

      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      if (forward.lengthSq() < 1e-5) forward.set(0, 0, -1);
      forward.normalize();

      const right = new THREE.Vector3().crossVectors(forward, THREE.Object3D.DEFAULT_UP).normalize();
      const delta = new THREE.Vector3();

      // Keyboard input
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) delta.addScaledVector(forward, dist);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) delta.addScaledVector(forward, -dist);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) delta.addScaledVector(right, dist);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) delta.addScaledVector(right, -dist);
      if (this.keys.has('KeyE')) delta.y += dist * 0.75;
      if (this.keys.has('KeyQ')) delta.y -= dist * 0.75;

      // Touch virtual joystick input
      if (hasVirtual) {
        delta.addScaledVector(right, this.virtualMove.x * dist * 0.85);
        delta.addScaledVector(forward, -this.virtualMove.z * dist * 0.85);
        delta.y += this.virtualMove.y * dist * 0.65;
      }

      this.camera.position.add(delta);
      this.controls.target.add(delta);

      // Keep camera within comfortable walkable/flyable envelope
      this.camera.position.y = Math.max(0.65, Math.min(28.0, this.camera.position.y));
      this.controls.target.y = Math.max(0.3, Math.min(24.0, this.controls.target.y));
      this.camera.position.x = Math.max(-34, Math.min(34, this.camera.position.x));
      this.camera.position.z = Math.max(-34, Math.min(34, this.camera.position.z));
    }

    this.controls.update();
  }
}
