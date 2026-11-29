/**
 * Mobile / Touch Virtual Joystick & Altitude Controller.
 * Enables effortless 3D free-roaming walk & fly navigation on phones and tablets
 * alongside native 1-finger orbit and 2-finger pinch-zoom gestures.
 */
export class TouchControlsUI {
  constructor(cameraController) {
    this.cameraCtrl = cameraController;
    this.container = document.getElementById('touch-controls');
    this.pad = document.getElementById('touch-joy-pad');
    this.knob = document.getElementById('touch-joy-knob');
    this.btnUp = document.getElementById('btn-elev-up');
    this.btnDown = document.getElementById('btn-elev-down');
    this.btnToggle = document.getElementById('btn-toggle-touch-pad');

    this.activePointerId = null;
    this.centerX = 0;
    this.centerY = 0;
    this.maxRadius = 34;
    this.joyX = 0;
    this.joyZ = 0;
    this.elevY = 0;

    if (!this.container || !this.pad || !this.knob) return;

    const isTouchLike =
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      window.innerWidth <= 900;

    if (isTouchLike) {
      this.container.classList.add('visible');
    }

    this._bindJoystick();
    this._bindAltitude();

    if (this.btnToggle) {
      this.btnToggle.addEventListener('click', () => {
        this.container.classList.toggle('visible');
      });
    }
  }

  _pushVector() {
    this.cameraCtrl.setVirtualMove(this.joyX, this.joyZ, this.elevY);
  }

  _bindJoystick() {
    const startDrag = (e) => {
      if (this.activePointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      this.activePointerId = e.pointerId;
      this.pad.setPointerCapture(e.pointerId);
      const rect = this.pad.getBoundingClientRect();
      this.centerX = rect.left + rect.width / 2;
      this.centerY = rect.top + rect.height / 2;
      this._updateKnob(e.clientX, e.clientY);
    };

    const moveDrag = (e) => {
      if (e.pointerId !== this.activePointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this._updateKnob(e.clientX, e.clientY);
    };

    const endDrag = (e) => {
      if (e.pointerId !== this.activePointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.activePointerId = null;
      this.joyX = 0;
      this.joyZ = 0;
      this.knob.style.transform = 'translate(0px, 0px)';
      this._pushVector();
    };

    this.pad.addEventListener('pointerdown', startDrag);
    this.pad.addEventListener('pointermove', moveDrag);
    this.pad.addEventListener('pointerup', endDrag);
    this.pad.addEventListener('pointercancel', endDrag);
  }

  _updateKnob(clientX, clientY) {
    let dx = clientX - this.centerX;
    let dy = clientY - this.centerY;
    const dist = Math.hypot(dx, dy);
    if (dist > this.maxRadius) {
      dx = (dx / dist) * this.maxRadius;
      dy = (dy / dist) * this.maxRadius;
    }
    this.knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    this.joyX = dx / this.maxRadius;
    this.joyZ = dy / this.maxRadius;
    this._pushVector();
  }

  _bindAltitude() {
    const bindHold = (btn, val) => {
      if (!btn) return;
      const onDown = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.elevY = val;
        this._pushVector();
      };
      const onUp = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.elevY = 0;
        this._pushVector();
      };
      btn.addEventListener('pointerdown', onDown);
      btn.addEventListener('pointerup', onUp);
      btn.addEventListener('pointerleave', onUp);
      btn.addEventListener('pointercancel', onUp);
    };
    bindHold(this.btnUp, 1);
    bindHold(this.btnDown, -1);
  }
}
