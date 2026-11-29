/**
 * Physics-based Solar Photovoltaic & Microgrid Simulation Engine
 * Models solar geometry, Air Mass clear-sky irradiance, tilted Plane-of-Array (POA),
 * NOCT cell temperature derating, hybrid MPPT inverter conversion, LiFePO4 battery storage,
 * and dynamic AI-managed commercial café electrical loads.
 */

export const WEATHER_PRESETS = {
  clear: {
    id: 'clear',
    label: 'Clear Sky',
    cloudCover: 0.04,
    ambientOffset: 2.0,
    skyBrightness: 1.0,
    fogDensity: 0.004
  },
  partlyCloudy: {
    id: 'partlyCloudy',
    label: 'Partly Cloudy',
    cloudCover: 0.38,
    ambientOffset: 0.0,
    skyBrightness: 0.78,
    fogDensity: 0.007
  },
  overcast: {
    id: 'overcast',
    label: 'Overcast',
    cloudCover: 0.78,
    ambientOffset: -3.5,
    skyBrightness: 0.48,
    fogDensity: 0.012
  }
};

export class SolarEngine {
  constructor() {
    // Location & Solar Array Specs
    this.latitudeDeg = 34.0;      // Mid-latitude sunbelt (e.g., 34°N)
    this.declinationDeg = 16.5;   // Late spring / early summer solar path
    this.panelCount = 18;         // 3 rows x 6 panels on rooftop
    this.panelAreaM2 = 2.2;       // 2.0m x 1.1m commercial bifacial panel
    this.panelEfficiencySTC = 0.2273; // ~500 Wp per panel -> 9.0 kWp total array
    this.tempCoeff = -0.0034;     // -0.34% / °C (N-Type TOPCon)
    this.noct = 44;               // Nominal Operating Cell Temperature (°C)
    this.soilingFactor = 0.97;    // Clean hydrophobic glass
    this.albedo = 0.24;           // Reflective cool-roof & sedum green deck

    // Interactive Controls
    this.timeHours = 10.5;        // Start at bright morning (10:30 AM)
    this.timePaused = false;
    this.timeSpeed = 0.25;        // Simulated hours per real second (0.25 = 15 min/s)
    this.tiltDeg = 28;            // Panel tilt angle (degrees)
    this.panelAzimuthDeg = 180;   // South-facing
    this.autoTrackTilt = false;   // AI dynamic tilt optimizer
    this.weather = 'clear';
    this.ecoMode = true;          // AI Energy Optimization active by default
    this.panelsEnabled = true;

    // Battery Storage (Commercial LiFePO4 Wall)
    this.batteryCapacityKwh = 40.0;
    this.batteryEnergyKwh = 26.8; // Start at 67% SoC
    this.batteryMinSoc = 0.10;
    this.batteryMaxChargeKw = 8.0;
    this.batteryMaxDischargeKw = 10.0;
    this.batteryEfficiency = 0.95;

    // Appliances (individually controllable via 3D component inspector)
    this.appliances = {
      espresso: {
        name: 'Smart Induction Espresso',
        enabled: true,
        baseKw: 0.42,
        peakKw: 2.35,
        currentKw: 0.42,
        activeTimer: 0
      },
      fridge: {
        name: 'Low-E Smart Display Fridge',
        enabled: true,
        baseKw: 0.62,
        peakKw: 0.95,
        currentKw: 0.62,
        activeTimer: 0
      },
      kiosks: {
        name: 'AI Ordering Kiosks (x2)',
        enabled: true,
        baseKw: 0.26,
        peakKw: 0.40,
        currentKw: 0.26,
        activeTimer: 0
      },
      roboBarista: {
        name: '6-Axis Robotic Barista',
        enabled: true,
        baseKw: 0.16,
        peakKw: 0.88,
        currentKw: 0.16,
        activeTimer: 0
      },
      roboServer: {
        name: 'Autonomous Serving Robot',
        enabled: true,
        baseKw: 0.14,
        peakKw: 0.42,
        currentKw: 0.14,
        activeTimer: 0
      },
      hvacLighting: {
        name: 'Smart HVAC & Circadian LEDs',
        enabled: true,
        baseKw: 0.65,
        peakKw: 1.65,
        currentKw: 0.85,
        activeTimer: 0
      }
    };

    // Real-time Telemetry Snapshot
    this.telemetry = {
      sunElevationDeg: 45,
      sunAzimuthDeg: 135,
      sunVector: { x: 0.5, y: 0.7, z: 0.5 },
      ghiWm2: 0,
      dniWm2: 0,
      poaWm2: 0,
      ambientTempC: 24,
      cellTempC: 42,
      dcPowerKw: 0,
      solarAcKw: 0,
      inverterEfficiency: 0.97,
      totalLoadKw: 0,
      batteryFlowKw: 0,     // >0 charging, <0 discharging
      batterySocPct: 67,
      gridFlowKw: 0,        // >0 exporting to grid, <0 importing from grid
      selfSufficiencyPct: 100,
      dailySolarKwh: 14.2,
      dailyLoadKwh: 11.4,
      co2SavedKg: 5.96,
      costSavedUsd: 3.12,
      ordersCompleted: 18,
      activeOrderStatus: 'Idle — Ready for AI Order'
    };

    // History ring buffer for live dashboard chart
    this.history = [];
    this.historyTimer = 0;
    this.simElapsedSec = 0;

    // Seed initial history so chart renders immediately on startup
    this._seedInitialHistory();
    this.update(0.016);
  }

  _seedInitialHistory() {
    const savedTime = this.timeHours;
    for (let i = 36; i >= 1; i--) {
      const sampleTime = (savedTime - i * 0.15 + 24) % 24;
      const snap = this._computeSolarInstant(sampleTime, this.tiltDeg);
      const loadEst = 1.9 + 0.55 * Math.sin((sampleTime - 7) * 0.45);
      this.history.push({
        time: sampleTime,
        solarKw: snap.solarAcKw,
        loadKw: Math.max(1.1, loadEst),
        socPct: Math.min(100, Math.max(15, 58 + (i < 18 ? (18 - i) * 0.5 : 0)))
      });
    }
  }

  triggerCoffeeOrder(source = 'AI Kiosk') {
    this.appliances.kiosks.activeTimer = 5.0;
    this.appliances.espresso.activeTimer = 9.0;
    this.appliances.roboBarista.activeTimer = 9.0;
    this.appliances.roboServer.activeTimer = 14.0;
    this.telemetry.ordersCompleted += 1;
    this.telemetry.activeOrderStatus = `${source}: Brewing Oat Cortado → Serving Robot Dispatched`;
  }

  toggleAppliance(key) {
    if (this.appliances[key]) {
      this.appliances[key].enabled = !this.appliances[key].enabled;
      return this.appliances[key].enabled;
    }
    return false;
  }

  setWeather(presetId) {
    if (WEATHER_PRESETS[presetId]) {
      this.weather = presetId;
    }
  }

  _computeSolarInstant(hours, tiltDeg) {
    const rad = Math.PI / 180;
    const lat = this.latitudeDeg * rad;
    const dec = this.declinationDeg * rad;
    const hourAngle = (hours - 12.0) * 15.0 * rad;

    const sinElev = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hourAngle);
    const elevRad = Math.asin(Math.max(-1, Math.min(1, sinElev)));
    const elevDeg = elevRad / rad;

    // Solar Azimuth (0=N, 90=E, 180=S, 270=W)
    let cosAz = (Math.sin(dec) - Math.sin(lat) * sinElev) / (Math.cos(lat) * Math.cos(elevRad) + 1e-6);
    cosAz = Math.max(-1, Math.min(1, cosAz));
    let azDeg = Math.acos(cosAz) / rad;
    if (hourAngle > 0) azDeg = 360 - azDeg;

    // 3D Sun Direction Vector (Three.js: +Z is South, -Z is North, +X is East, +Y is Up)
    const azRad = azDeg * rad;
    const sunY = Math.sin(elevRad);
    const cosE = Math.cos(elevRad);
    const sunX = cosE * Math.sin(azRad);
    const sunZ = -cosE * Math.cos(azRad);

    // Diurnal ambient temperature curve (peaks around 15:00)
    const preset = WEATHER_PRESETS[this.weather] || WEATHER_PRESETS.clear;
    const ambientTempC = 21.5 + 7.5 * Math.sin(((hours - 9.0) / 24.0) * Math.PI * 2) + preset.ambientOffset;

    if (elevDeg <= 0.2 || !this.panelsEnabled) {
      return {
        elevDeg,
        azDeg,
        sunVector: { x: sunX, y: sunY, z: sunZ },
        ambientTempC,
        cellTempC: ambientTempC,
        ghiWm2: 0,
        dniWm2: 0,
        poaWm2: 0,
        dcPowerKw: 0,
        solarAcKw: 0,
        inverterEfficiency: 0
      };
    }

    // Kasten-Young Air Mass & Meinel Clear Sky Model
    const airMass = 1.0 / (sinElev + 0.50572 * Math.pow(elevDeg + 6.07995, -1.6364));
    const clearDni = 1361 * Math.pow(0.7, Math.pow(Math.min(airMass, 38), 0.678));

    // Dynamic gentle cloud drift modulation
    const cloudWave = 0.06 * Math.sin(this.simElapsedSec * 0.35 + hours * 2.1);
    const effCloud = Math.max(0, Math.min(0.95, preset.cloudCover + cloudWave));

    const dniWm2 = clearDni * Math.pow(1 - effCloud, 1.35);
    const clearDhi = 0.11 * clearDni * sinElev;
    const dhiWm2 = clearDhi + clearDni * sinElev * effCloud * 0.28;
    const ghiWm2 = dniWm2 * sinElev + dhiWm2;

    // Plane of Array (POA) Irradiance on Tilted South-Facing Panels
    const tiltRad = tiltDeg * rad;
    const panelAzRad = this.panelAzimuthDeg * rad;
    const cosIncidence =
      sinElev * Math.cos(tiltRad) +
      Math.cos(elevRad) * Math.sin(tiltRad) * Math.cos(azRad - panelAzRad);

    const beamPOA = dniWm2 * Math.max(0, cosIncidence);
    const diffusePOA = dhiWm2 * ((1 + Math.cos(tiltRad)) / 2);
    const reflectedPOA = ghiWm2 * this.albedo * ((1 - Math.cos(tiltRad)) / 2);
    const poaWm2 = Math.max(0, beamPOA + diffusePOA + reflectedPOA);

    // NOCT Thermal Model & Temperature Derating
    const cellTempC = ambientTempC + ((this.noct - 20) / 800) * poaWm2;
    const tempFactor = Math.max(0.72, 1 + this.tempCoeff * (cellTempC - 25));

    // DC Array Output (kW)
    const totalArea = this.panelCount * this.panelAreaM2;
    const dcPowerKw = (totalArea * this.panelEfficiencySTC * poaWm2 * tempFactor * this.soilingFactor) / 1000;

    // Smart Hybrid Inverter MPPT Efficiency Curve
    const loadRatio = dcPowerKw / 9.0;
    const inverterEfficiency = dcPowerKw > 0.05
      ? Math.min(0.975, 0.91 + 0.065 * (1 - Math.exp(-loadRatio * 7.5)))
      : 0;
    const solarAcKw = dcPowerKw * inverterEfficiency;

    return {
      elevDeg,
      azDeg,
      sunVector: { x: sunX, y: sunY, z: sunZ },
      ambientTempC,
      cellTempC,
      ghiWm2,
      dniWm2,
      poaWm2,
      dcPowerKw,
      solarAcKw,
      inverterEfficiency
    };
  }

  update(dtSeconds) {
    const dt = Math.min(dtSeconds, 0.1);
    this.simElapsedSec += dt;

    // Advance simulated time-of-day
    const dtHours = this.timePaused ? 0 : dt * this.timeSpeed;
    const prevHour = this.timeHours;
    this.timeHours = (this.timeHours + dtHours) % 24;

    // Midnight daily counter rollover
    if (this.timeHours < prevHour && dtHours > 0) {
      this.telemetry.dailySolarKwh = 0;
      this.telemetry.dailyLoadKwh = 0;
      this.telemetry.co2SavedKg = 0;
      this.telemetry.costSavedUsd = 0;
    }

    // Optional AI Auto-Tilt Tracking (optimizes tilt smoothly toward sun elevation)
    const prelimSolar = this._computeSolarInstant(this.timeHours, this.tiltDeg);
    if (this.autoTrackTilt && prelimSolar.elevDeg > 5) {
      const optimalTilt = Math.max(8, Math.min(58, 90 - prelimSolar.elevDeg));
      this.tiltDeg += (optimalTilt - this.tiltDeg) * Math.min(1, dt * 3.0);
    }

    const solar = this._computeSolarInstant(this.timeHours, this.tiltDeg);

    // Update appliance loads & timers
    const ecoMult = this.ecoMode ? 0.78 : 1.0;
    const isNight = solar.elevDeg < 6;
    const isRushHour = (this.timeHours >= 8 && this.timeHours <= 11) || (this.timeHours >= 14 && this.timeHours <= 17);

    let totalLoadKw = 0;

    for (const [key, app] of Object.entries(this.appliances)) {
      if (app.activeTimer > 0) {
        app.activeTimer = Math.max(0, app.activeTimer - dt);
      }

      if (!app.enabled) {
        app.currentKw = 0;
        continue;
      }

      let load = app.baseKw;
      if (key === 'espresso') {
        load = app.activeTimer > 0
          ? app.peakKw * (this.ecoMode ? 0.88 : 1.0)
          : app.baseKw * (this.ecoMode ? 0.65 : 1.0);
      } else if (key === 'fridge') {
        const compCycle = Math.sin(this.simElapsedSec * 0.4) > 0.25 ? 1 : 0.45;
        const heatFactor = 1 + Math.max(0, (solar.ambientTempC - 22) * 0.025);
        load = app.baseKw * compCycle * heatFactor * (this.ecoMode ? 0.86 : 1.0);
      } else if (key === 'kiosks') {
        load = (app.activeTimer > 0 ? app.peakKw : app.baseKw) * (isNight ? 0.6 : 1.0);
      } else if (key === 'roboBarista') {
        load = app.activeTimer > 0 ? app.peakKw : app.baseKw * ecoMult;
      } else if (key === 'roboServer') {
        load = app.activeTimer > 0 ? app.peakKw : app.baseKw * ecoMult;
      } else if (key === 'hvacLighting') {
        const coolingKw = Math.max(0, (solar.ambientTempC - 21) * 0.095);
        const lightingKw = isNight ? 0.52 : 0.14;
        const crowdKw = isRushHour ? 0.24 : 0.08;
        load = (app.baseKw * 0.4 + coolingKw + lightingKw + crowdKw) * ecoMult;
      }

      app.currentKw = Number(load.toFixed(3));
      totalLoadKw += app.currentKw;
    }

    if (this.appliances.roboServer.activeTimer <= 0 && this.appliances.espresso.activeTimer <= 0) {
      this.telemetry.activeOrderStatus = 'Monitoring — AI Demand Prediction Active';
    }

    // Microgrid Power Balance: Solar -> Load -> Battery -> Grid
    const netSolarMinusLoad = solar.solarAcKw - totalLoadKw;
    let batteryFlowKw = 0; // + charging, - discharging
    let gridFlowKw = 0;    // + export, - import

    const minEnergy = this.batteryCapacityKwh * this.batteryMinSoc;

    if (netSolarMinusLoad >= 0) {
      // Surplus solar: charge battery first
      if (this.batteryEnergyKwh < this.batteryCapacityKwh - 0.001) {
        batteryFlowKw = Math.min(netSolarMinusLoad, this.batteryMaxChargeKw);
        const addedKwh = batteryFlowKw * this.batteryEfficiency * dtHours;
        this.batteryEnergyKwh = Math.min(this.batteryCapacityKwh, this.batteryEnergyKwh + addedKwh);
        gridFlowKw = Math.max(0, netSolarMinusLoad - batteryFlowKw);
      } else {
        // Battery full: export to city microgrid
        batteryFlowKw = 0;
        gridFlowKw = netSolarMinusLoad;
      }
    } else {
      // Deficit: discharge battery down to reserve floor
      const deficitKw = -netSolarMinusLoad;
      if (this.batteryEnergyKwh > minEnergy + 0.001) {
        const dischargeKw = Math.min(deficitKw, this.batteryMaxDischargeKw);
        const removedKwh = (dischargeKw / this.batteryEfficiency) * dtHours;
        if (this.batteryEnergyKwh - removedKwh >= minEnergy) {
          this.batteryEnergyKwh -= removedKwh;
          batteryFlowKw = -dischargeKw;
          gridFlowKw = -(deficitKw - dischargeKw);
        } else {
          this.batteryEnergyKwh = minEnergy;
          batteryFlowKw = 0;
          gridFlowKw = -deficitKw;
        }
      } else {
        batteryFlowKw = 0;
        gridFlowKw = -deficitKw;
      }
    }

    // Accumulate daily energy & sustainability KPIs
    if (dtHours > 0) {
      const solarKwhStep = solar.solarAcKw * dtHours;
      const loadKwhStep = totalLoadKw * dtHours;
      this.telemetry.dailySolarKwh += solarKwhStep;
      this.telemetry.dailyLoadKwh += loadKwhStep;
      this.telemetry.co2SavedKg += solarKwhStep * 0.42; // 0.42 kg CO2/kWh offset
      this.telemetry.costSavedUsd += solarKwhStep * 0.22; // $0.22/kWh commercial tariff
    }

    const batterySocPct = (this.batteryEnergyKwh / this.batteryCapacityKwh) * 100;
    const gridImportKw = gridFlowKw < 0 ? -gridFlowKw : 0;
    const selfSufficiencyPct = totalLoadKw > 0.01
      ? Math.max(0, Math.min(100, ((totalLoadKw - gridImportKw) / totalLoadKw) * 100))
      : 100;

    // Publish telemetry
    Object.assign(this.telemetry, {
      sunElevationDeg: solar.elevDeg,
      sunAzimuthDeg: solar.azDeg,
      sunVector: solar.sunVector,
      ghiWm2: solar.ghiWm2,
      dniWm2: solar.dniWm2,
      poaWm2: solar.poaWm2,
      ambientTempC: solar.ambientTempC,
      cellTempC: solar.cellTempC,
      dcPowerKw: solar.dcPowerKw,
      solarAcKw: solar.solarAcKw,
      inverterEfficiency: solar.inverterEfficiency,
      totalLoadKw,
      batteryFlowKw,
      batterySocPct,
      gridFlowKw,
      selfSufficiencyPct
    });

    // Record chart history every 0.35s
    this.historyTimer += dt;
    if (this.historyTimer >= 0.35) {
      this.historyTimer = 0;
      this.history.push({
        time: this.timeHours,
        solarKw: solar.solarAcKw,
        loadKw: totalLoadKw,
        socPct: batterySocPct
      });
      if (this.history.length > 60) {
        this.history.shift();
      }
    }
  }

  getFormattedTime() {
    const h = Math.floor(this.timeHours);
    const m = Math.floor((this.timeHours - h) * 60);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
  }
}
