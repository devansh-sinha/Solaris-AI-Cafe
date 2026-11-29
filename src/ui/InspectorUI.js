import { COMPONENT_REGISTRY, TOUR_ORDER } from '../simulation/ComponentRegistry.js';

/**
 * Interactive Component Inspector Drawer.
 * Opens smoothly when any 3D component is clicked, displaying live telemetry,
 * engineering specs, sustainability impact, interactive action buttons, and guided tour controls.
 */
export class InspectorUI {
  constructor(engine, callbacks) {
    this.engine = engine;
    this.callbacks = callbacks;
    this.activeComponentId = null;

    this.panel = document.getElementById('inspector-panel');
    this.badge = document.getElementById('insp-badge');
    this.title = document.getElementById('insp-title');
    this.summary = document.getElementById('insp-summary');
    this.liveGrid = document.getElementById('insp-live-grid');
    this.specsList = document.getElementById('insp-specs-list');
    this.sustainText = document.getElementById('insp-sustain');
    this.actionsWrap = document.getElementById('insp-actions');
    this.tourIndexEl = document.getElementById('insp-tour-index');

    document.getElementById('btn-insp-close').addEventListener('click', () => this.close());
    document.getElementById('btn-tour-prev').addEventListener('click', () => this.stepTour(-1));
    document.getElementById('btn-tour-next').addEventListener('click', () => this.stepTour(1));
  }

  open(componentId) {
    const info = COMPONENT_REGISTRY[componentId];
    if (!info) return;
    this.activeComponentId = componentId;

    this.badge.textContent = info.category;
    this.badge.style.background = `${info.badgeColor}24`;
    this.badge.style.color = info.badgeColor;
    this.badge.style.borderColor = `${info.badgeColor}66`;

    this.title.textContent = info.name;
    this.summary.textContent = info.summary;
    this.sustainText.textContent = info.sustainability;

    // Static Engineering Specs
    this.specsList.innerHTML = info.specs
      .map(
        (s) => `
          <div class="spec-row">
            <span class="spec-label">${s.label}</span>
            <span class="spec-val">${s.value}</span>
          </div>`
      )
      .join('');

    const tourPos = TOUR_ORDER.indexOf(componentId);
    this.tourIndexEl.textContent = tourPos >= 0
      ? `${tourPos + 1} / ${TOUR_ORDER.length}`
      : '';

    this._renderActions(info);
    this.updateLiveMetrics();

    this.panel.classList.add('open');
  }

  close() {
    this.activeComponentId = null;
    this.panel.classList.remove('open');
  }

  stepTour(delta) {
    const idx = this.activeComponentId ? TOUR_ORDER.indexOf(this.activeComponentId) : -1;
    const nextIdx = (idx + delta + TOUR_ORDER.length) % TOUR_ORDER.length;
    const nextId = TOUR_ORDER[nextIdx];
    if (this.callbacks.onSelectComponent) {
      this.callbacks.onSelectComponent(nextId);
    }
  }

  _renderActions(info) {
    this.actionsWrap.innerHTML = '';
    if (!info.actions || info.actions.length === 0) return;

    for (const act of info.actions) {
      const btn = document.createElement('button');
      btn.className = 'insp-action-btn';
      btn.textContent = act.label(this.engine);
      btn.addEventListener('click', () => {
        this._handleAction(info, act.id);
        this._renderActions(info);
        this.updateLiveMetrics();
      });
      this.actionsWrap.appendChild(btn);
    }
  }

  _handleAction(info, actionId) {
    if (actionId === 'toggleAppliance' && info.applianceKey) {
      this.engine.toggleAppliance(info.applianceKey);
    } else if (actionId === 'runAppliance' && info.applianceKey) {
      this.engine.triggerApplianceRun(info.applianceKey, 12.0);
    } else if (actionId === 'toggleAutoTrack') {
      this.engine.autoTrackTilt = !this.engine.autoTrackTilt;
    } else if (actionId === 'togglePanels') {
      this.engine.panelsEnabled = !this.engine.panelsEnabled;
    } else if (actionId === 'toggleEcoMode') {
      this.engine.ecoMode = !this.engine.ecoMode;
    } else if (actionId === 'boostCharge') {
      this.engine.batteryEnergyKwh = Math.min(
        this.engine.batteryCapacityKwh,
        this.engine.batteryEnergyKwh + this.engine.batteryCapacityKwh * 0.15
      );
    } else if (actionId === 'placeOrder') {
      if (this.callbacks.onPlaceOrder) this.callbacks.onPlaceOrder();
    } else if (actionId === 'dispatchRobot') {
      if (this.callbacks.onDispatchRobot) this.callbacks.onDispatchRobot();
    }
  }

  updateLiveMetrics() {
    if (!this.activeComponentId) return;
    const info = COMPONENT_REGISTRY[this.activeComponentId];
    if (!info || !info.getLiveMetrics) return;

    const metrics = info.getLiveMetrics(this.engine);
    this.liveGrid.innerHTML = metrics
      .map(
        (m) => `
          <div class="live-metric-card">
            <div class="lm-label">${m.label}</div>
            <div class="lm-val" ${m.accent ? `style="color:${m.accent}"` : ''}>${m.value}</div>
          </div>`
      )
      .join('');
  }
}
