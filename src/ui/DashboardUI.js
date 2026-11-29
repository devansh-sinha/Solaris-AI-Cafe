import { APPLIANCE_DATASHEET } from '../simulation/SolarEngine.js';

/**
 * Live Energy Dashboard & Simulation Controls UI.
 * Displays real-time solar power, café load, battery SoC, grid exchange,
 * rolling SVG telemetry chart, interactive 12-appliance datasheet (26.03 kWh/day),
 * Day/Night controls, Weather, Panel Tilt, and Adaptive Graphics controls.
 */
export class DashboardUI {
  constructor(engine, callbacks) {
    this.engine = engine;
    this.callbacks = callbacks;

    this.el = {
      timeDisplay: document.getElementById('sim-time-display'),
      sunElevDisplay: document.getElementById('sim-sun-elev'),
      timeSlider: document.getElementById('time-slider'),
      btnPlayPause: document.getElementById('btn-play-pause'),
      btnSpeed: document.getElementById('btn-speed'),

      valSolar: document.getElementById('kpi-solar'),
      valLoad: document.getElementById('kpi-load'),
      valBattery: document.getElementById('kpi-battery'),
      valBatteryFlow: document.getElementById('kpi-battery-flow'),
      batteryBarFill: document.getElementById('battery-bar-fill'),
      valGrid: document.getElementById('kpi-grid'),
      valSelfSuff: document.getElementById('kpi-self-suff'),
      valCo2: document.getElementById('kpi-co2'),
      valSavings: document.getElementById('kpi-savings'),
      valPoa: document.getElementById('kpi-poa'),
      valOrderStatus: document.getElementById('order-status-pill'),

      chartSolarPath: document.getElementById('chart-solar-path'),
      chartSolarArea: document.getElementById('chart-solar-area'),
      chartLoadPath: document.getElementById('chart-load-path'),

      tiltSlider: document.getElementById('tilt-slider'),
      tiltValue: document.getElementById('tilt-value'),
      chkAutoTrack: document.getElementById('chk-auto-track'),
      chkEcoMode: document.getElementById('chk-eco-mode'),
      chkFlowLines: document.getElementById('chk-flow-lines'),
      btnOrder: document.getElementById('btn-trigger-order'),
      btnToggleDash: document.getElementById('btn-toggle-dash'),
      dashBody: document.getElementById('dashboard-body'),
      dashMiniSummary: document.getElementById('dash-mini-summary'),
      qualitySelect: document.getElementById('quality-select'),
      qualityBadge: document.getElementById('quality-badge'),
      applianceList: document.getElementById('appliance-sheet-list'),
      applianceTotalKwh: document.getElementById('appliance-total-kwh'),
      applianceActiveBadge: document.getElementById('appliance-active-badge'),
      btnToggleSheet: document.getElementById('btn-toggle-sheet'),
      sheetWrap: document.getElementById('appliance-sheet-wrap')
    };

    this.speeds = [0.25, 0.75, 2.0];
    this.speedLabels = ['1×', '3×', '8×'];
    this.speedIndex = 0;
    this.isDraggingTime = false;
    this.sheetRowEls = {};

    // Auto-collapse dashboard on compact mobile viewports so 3D viewport stays unobstructed
    if (window.innerWidth <= 900 && this.el.dashBody) {
      this.el.dashBody.classList.add('collapsed');
      if (this.el.btnToggleDash) this.el.btnToggleDash.textContent = '+';
    }

    this._buildApplianceSheet();
    this._bindControls();
  }

  _buildApplianceSheet() {
    if (!this.el.applianceList) return;
    this.el.applianceList.innerHTML = '';

    for (const item of APPLIANCE_DATASHEET) {
      const row = document.createElement('div');
      row.className = 'app-row';
      row.dataset.key = item.key;

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = true;
      chk.title = `Toggle ${item.name}`;
      chk.addEventListener('click', (e) => e.stopPropagation());
      chk.addEventListener('change', () => {
        this.engine.appliances[item.key].enabled = chk.checked;
        if (!chk.checked) this.engine.appliances[item.key].activeTimer = 0;
        this.engine.update(0.001);
        this.render();
      });

      const dot = document.createElement('span');
      dot.className = 'app-dot';

      const nameWrap = document.createElement('div');
      nameWrap.className = 'app-name-wrap';
      nameWrap.innerHTML = `<span class="app-name">${item.name}</span><span class="app-meta">${item.qty}×${item.unitPowerW}W · ${item.hoursPerDay}h</span>`;

      const rightWrap = document.createElement('div');
      rightWrap.className = 'app-right';
      const liveW = document.createElement('span');
      liveW.className = 'app-live-w';
      liveW.textContent = '0 W';
      const kwh = document.createElement('span');
      kwh.className = 'app-kwh';
      kwh.textContent = `${item.dailyKwh.toFixed(2)} kWh`;
      rightWrap.appendChild(liveW);
      rightWrap.appendChild(kwh);

      row.appendChild(chk);
      row.appendChild(dot);
      row.appendChild(nameWrap);
      row.appendChild(rightWrap);

      row.addEventListener('click', () => {
        if (this.callbacks.onSelectComponent) {
          this.callbacks.onSelectComponent(item.componentId);
        }
      });

      this.el.applianceList.appendChild(row);
      this.sheetRowEls[item.key] = { row, chk, dot, liveW, kwh };
    }

    if (this.el.btnToggleSheet && this.el.sheetWrap) {
      this.el.btnToggleSheet.addEventListener('click', () => {
        const collapsed = this.el.sheetWrap.classList.toggle('collapsed');
        this.el.btnToggleSheet.textContent = collapsed ? 'Show' : 'Hide';
      });
    }
  }

  setCollapsed(flag) {
    if (!this.el.dashBody) return;
    this.el.dashBody.classList.toggle('collapsed', flag);
    if (this.el.btnToggleDash) this.el.btnToggleDash.textContent = flag ? '+' : '−';
  }

  updateQualityStatus(info) {
    if (!this.el.qualityBadge) return;
    const tierCap = info.tier.charAt(0).toUpperCase() + info.tier.slice(1);
    const prefix = info.mode === 'auto' ? `Auto (${tierCap})` : tierCap;
    this.el.qualityBadge.textContent = `${prefix} · ${info.fps} FPS`;
  }

  _bindControls() {
    // Time-of-Day Slider
    this.el.timeSlider.addEventListener('pointerdown', () => { this.isDraggingTime = true; });
    this.el.timeSlider.addEventListener('pointerup', () => { this.isDraggingTime = false; });
    this.el.timeSlider.addEventListener('input', (e) => {
      this.engine.timeHours = parseFloat(e.target.value);
      this.engine.update(0.001);
      this.render();
    });

    // Play / Pause
    this.el.btnPlayPause.addEventListener('click', () => {
      this.engine.timePaused = !this.engine.timePaused;
      this.el.btnPlayPause.textContent = this.engine.timePaused ? '▶ Play' : '⏸ Pause';
    });

    // Simulation Speed Cycle
    this.el.btnSpeed.addEventListener('click', () => {
      this.speedIndex = (this.speedIndex + 1) % this.speeds.length;
      this.engine.timeSpeed = this.speeds[this.speedIndex];
      this.el.btnSpeed.textContent = this.speedLabels[this.speedIndex];
    });

    // Quick Day/Night Time Buttons
    document.querySelectorAll('[data-time-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.timeHours = parseFloat(btn.dataset.timePreset);
        this.engine.update(0.001);
        this.render();
      });
    });

    // Weather Buttons
    document.querySelectorAll('[data-weather]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.setWeather(btn.dataset.weather);
        document.querySelectorAll('[data-weather]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Solar Panel Tilt Slider
    this.el.tiltSlider.addEventListener('input', (e) => {
      this.engine.autoTrackTilt = false;
      this.el.chkAutoTrack.checked = false;
      this.engine.tiltDeg = parseFloat(e.target.value);
      this.el.tiltValue.textContent = `${Math.round(this.engine.tiltDeg)}°`;
    });

    // AI Auto-Tilt Solar Tracking
    this.el.chkAutoTrack.addEventListener('change', (e) => {
      this.engine.autoTrackTilt = e.target.checked;
    });

    // AI Eco-Mode
    this.el.chkEcoMode.addEventListener('change', (e) => {
      this.engine.ecoMode = e.target.checked;
    });

    // Energy Flow Lines Toggle
    this.el.chkFlowLines.addEventListener('change', (e) => {
      if (this.callbacks.onToggleFlows) {
        this.callbacks.onToggleFlows(e.target.checked);
      }
    });

    // Trigger AI Coffee Order
    this.el.btnOrder.addEventListener('click', () => {
      if (this.callbacks.onPlaceOrder) {
        this.callbacks.onPlaceOrder();
      }
    });

    // Collapse / Expand Dashboard
    this.el.btnToggleDash.addEventListener('click', () => {
      const collapsed = this.el.dashBody.classList.toggle('collapsed');
      this.el.btnToggleDash.textContent = collapsed ? '+' : '−';
      if (!collapsed && window.innerWidth <= 900 && this.callbacks.onExpandMobile) {
        this.callbacks.onExpandMobile();
      }
    });

    // Adaptive Graphics Quality Selector
    if (this.el.qualitySelect) {
      this.el.qualitySelect.addEventListener('change', (e) => {
        if (this.callbacks.onQualityModeChange) {
          this.callbacks.onQualityModeChange(e.target.value);
        }
      });
    }

    // Camera Presets
    document.querySelectorAll('[data-cam-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.callbacks.onSelectCameraPreset) {
          this.callbacks.onSelectCameraPreset(btn.dataset.camPreset);
        }
        document.querySelectorAll('[data-cam-preset]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  }

  _updateChart() {
    const hist = this.engine.history;
    if (!hist || hist.length < 2) return;

    const w = 264;
    const h = 76;
    const maxKw = 9.5;
    const stepX = w / (hist.length - 1);

    let solarPts = '';
    let loadPts = '';

    for (let i = 0; i < hist.length; i++) {
      const x = (i * stepX).toFixed(1);
      const ys = (h - (Math.min(maxKw, hist[i].solarKw) / maxKw) * (h - 6) - 3).toFixed(1);
      const yl = (h - (Math.min(maxKw, hist[i].loadKw) / maxKw) * (h - 6) - 3).toFixed(1);
      solarPts += `${i === 0 ? 'M' : 'L'}${x},${ys} `;
      loadPts += `${i === 0 ? 'M' : 'L'}${x},${yl} `;
    }

    this.el.chartSolarPath.setAttribute('d', solarPts.trim());
    this.el.chartSolarArea.setAttribute('d', `${solarPts.trim()} L${w},${h} L0,${h} Z`);
    this.el.chartLoadPath.setAttribute('d', loadPts.trim());
  }

  render() {
    const t = this.engine.telemetry;

    // Clock & Sun Elevation
    this.el.timeDisplay.textContent = this.engine.getFormattedTime();
    this.el.sunElevDisplay.textContent = t.sunElevationDeg > 0
      ? `☀ ${t.sunElevationDeg.toFixed(0)}° Elev`
      : '☾ Night';

    if (!this.isDraggingTime) {
      this.el.timeSlider.value = this.engine.timeHours.toFixed(2);
    }

    // Sync tilt display (updates live when AI Solar Tracking is active)
    this.el.tiltSlider.value = Math.round(this.engine.tiltDeg);
    this.el.tiltValue.textContent = `${Math.round(this.engine.tiltDeg)}°`;
    this.el.chkAutoTrack.checked = this.engine.autoTrackTilt;
    this.el.chkEcoMode.checked = this.engine.ecoMode;

    // KPI Cards
    this.el.valSolar.textContent = `${t.solarAcKw.toFixed(2)} kW`;
    this.el.valLoad.textContent = `${t.totalLoadKw.toFixed(2)} kW`;
    this.el.valBattery.textContent = `${t.batterySocPct.toFixed(0)}%`;
    this.el.batteryBarFill.style.width = `${Math.max(4, Math.min(100, t.batterySocPct))}%`;

    if (t.batteryFlowKw > 0.04) {
      this.el.valBatteryFlow.textContent = `+${t.batteryFlowKw.toFixed(2)} kW Charging`;
      this.el.valBatteryFlow.className = 'kpi-sub text-emerald';
    } else if (t.batteryFlowKw < -0.04) {
      this.el.valBatteryFlow.textContent = `${t.batteryFlowKw.toFixed(2)} kW Discharging`;
      this.el.valBatteryFlow.className = 'kpi-sub text-amber';
    } else {
      this.el.valBatteryFlow.textContent = 'Standby';
      this.el.valBatteryFlow.className = 'kpi-sub text-muted';
    }

    if (t.gridFlowKw > 0.04) {
      this.el.valGrid.textContent = `+${t.gridFlowKw.toFixed(2)} kW Export`;
      this.el.valGrid.className = 'kpi-value text-emerald';
    } else if (t.gridFlowKw < -0.04) {
      this.el.valGrid.textContent = `${Math.abs(t.gridFlowKw).toFixed(2)} kW Import`;
      this.el.valGrid.className = 'kpi-value text-rose';
    } else {
      this.el.valGrid.textContent = '0.00 kW Zero-Net';
      this.el.valGrid.className = 'kpi-value text-cyan';
    }

    this.el.valSelfSuff.textContent = `${t.selfSufficiencyPct.toFixed(0)}%`;
    this.el.valCo2.textContent = `${t.co2SavedKg.toFixed(1)} kg`;
    this.el.valSavings.textContent = `$${t.costSavedUsd.toFixed(2)}`;
    this.el.valPoa.textContent = `${Math.round(t.poaWm2)} W/m²`;
    this.el.valOrderStatus.textContent = t.activeOrderStatus;
    if (this.el.dashMiniSummary) {
      this.el.dashMiniSummary.textContent = `☀ ${t.solarAcKw.toFixed(1)} kW · 🔋 ${t.batterySocPct.toFixed(0)}%`;
    }

    // Update interactive 12-Appliance Datasheet Load Table
    if (this.el.applianceTotalKwh) {
      this.el.applianceTotalKwh.textContent = `${t.enabledDailyKwh.toFixed(2)} kWh/day`;
    }
    if (this.el.applianceActiveBadge) {
      this.el.applianceActiveBadge.textContent = `${t.activeApplianceCount}/12 On · ${t.totalLoadW.toLocaleString()} W`;
    }
    for (const item of APPLIANCE_DATASHEET) {
      const refs = this.sheetRowEls[item.key];
      const app = this.engine.appliances[item.key];
      if (!refs || !app) continue;
      refs.chk.checked = app.enabled;
      refs.row.classList.toggle('is-off', !app.enabled);
      refs.dot.className = `app-dot ${!app.enabled ? 'off' : app.activeNow ? 'active' : 'standby'}`;
      refs.liveW.textContent = `${app.currentW.toLocaleString()} W`;
    }

    this._updateChart();
  }
}
