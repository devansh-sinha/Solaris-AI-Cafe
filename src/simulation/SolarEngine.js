/**
 * Physics-based Solar Photovoltaic & Microgrid Simulation Engine
 * Calibrated 1-to-1 to the Café Electrical Load Datasheet (12 Appliances, 26.03 kWh/day):
 *   1. LED lights         : 12 x   12 W x 10.0 h/day = 1.44 kWh/day
 *   2. Ceiling fans       :  4 x   65 W x 10.0 h/day = 2.60 kWh/day
 *   3. Refrigerator       :  1 x  180 W x 24.0 h/day = 1.73 kWh/day (40% compressor duty)
 *   4. Espresso machine   :  1 x 1500 W x  4.0 h/day = 6.00 kWh/day
 *   5. Coffee grinder     :  1 x  250 W x  1.0 h/day = 0.25 kWh/day
 *   6. Microwave          :  1 x 1200 W x  0.5 h/day = 0.60 kWh/day
 *   7. Sandwich griller   :  1 x 1500 W x  2.0 h/day = 3.00 kWh/day
 *   8. Blender            :  1 x  500 W x  0.5 h/day = 0.25 kWh/day
 *   9. Water purifier     :  1 x   40 W x  6.0 h/day = 0.24 kWh/day
 *  10. POS and router     :  1 x   60 W x 12.0 h/day = 0.72 kWh/day
 *  11. Exhaust fan        :  1 x  100 W x  8.0 h/day = 0.80 kWh/day
 *  12. Air conditioner    :  1 x 1500 W x  8.0 h/day = 8.40 kWh/day (70% inverter duty)
 *  TOTAL                  :                           26.03 kWh/day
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

export const APPLIANCE_DATASHEET = [
  {
    key: 'ledLights',
    componentId: 'led_lights',
    name: 'LED lights',
    qty: 12,
    unitPowerW: 12,
    hoursPerDay: 10,
    dutyFactor: 1.0,
    dailyKwh: 1.44,
    windows: [[8.0, 12.0], [16.0, 22.0]] // 4h + 6h = 10h/day
  },
  {
    key: 'ceilingFans',
    componentId: 'ceiling_fans',
    name: 'Ceiling fans',
    qty: 4,
    unitPowerW: 65,
    hoursPerDay: 10,
    dutyFactor: 1.0,
    dailyKwh: 2.60,
    windows: [[9.0, 19.0]] // 10h/day
  },
  {
    key: 'refrigerator',
    componentId: 'smart_fridge',
    name: 'Refrigerator',
    qty: 1,
    unitPowerW: 180,
    hoursPerDay: 24,
    dutyFactor: 1.73 / (0.18 * 24), // 0.40046 compressor duty -> exact 1.73 kWh/day
    dailyKwh: 1.73,
    windows: [[0.0, 24.0]] // 24h/day
  },
  {
    key: 'espresso',
    componentId: 'smart_espresso',
    name: 'Espresso machine',
    qty: 1,
    unitPowerW: 1500,
    hoursPerDay: 4,
    dutyFactor: 1.0,
    dailyKwh: 6.00,
    windows: [[8.0, 10.5], [14.0, 15.5]] // 2.5h + 1.5h = 4h/day
  },
  {
    key: 'coffeeGrinder',
    componentId: 'coffee_grinder',
    name: 'Coffee grinder',
    qty: 1,
    unitPowerW: 250,
    hoursPerDay: 1,
    dutyFactor: 1.0,
    dailyKwh: 0.25,
    windows: [[8.5, 9.0], [14.5, 15.0]] // 0.5h + 0.5h = 1h/day
  },
  {
    key: 'microwave',
    componentId: 'microwave',
    name: 'Microwave',
    qty: 1,
    unitPowerW: 1200,
    hoursPerDay: 0.5,
    dutyFactor: 1.0,
    dailyKwh: 0.60,
    windows: [[12.0, 12.5]] // 0.5h/day
  },
  {
    key: 'sandwichGriller',
    componentId: 'sandwich_griller',
    name: 'Sandwich griller',
    qty: 1,
    unitPowerW: 1500,
    hoursPerDay: 2,
    dutyFactor: 1.0,
    dailyKwh: 3.00,
    windows: [[11.5, 13.5]] // 2h/day
  },
  {
    key: 'blender',
    componentId: 'blender',
    name: 'Blender',
    qty: 1,
    unitPowerW: 500,
    hoursPerDay: 0.5,
    dutyFactor: 1.0,
    dailyKwh: 0.25,
    windows: [[15.0, 15.5]] // 0.5h/day
  },
  {
    key: 'waterPurifier',
    componentId: 'water_purifier',
    name: 'Water purifier',
    qty: 1,
    unitPowerW: 40,
    hoursPerDay: 6,
    dutyFactor: 1.0,
    dailyKwh: 0.24,
    windows: [[8.0, 14.0]] // 6h/day
  },
  {
    key: 'posRouter',
    componentId: 'pos_router',
    name: 'POS and router',
    qty: 1,
    unitPowerW: 60,
    hoursPerDay: 12,
    dutyFactor: 1.0,
    dailyKwh: 0.72,
    windows: [[8.0, 20.0]] // 12h/day
  },
  {
    key: 'exhaustFan',
    componentId: 'exhaust_fan',
    name: 'Exhaust fan',
    qty: 1,
    unitPowerW: 100,
    hoursPerDay: 8,
    dutyFactor: 1.0,
    dailyKwh: 0.80,
    windows: [[9.0, 17.0]] // 8h/day
  },
  {
    key: 'airConditioner',
    componentId: 'air_conditioner',
    name: 'Air conditioner',
    qty: 1,
    unitPowerW: 1500,
    hoursPerDay: 8,
    dutyFactor: 8.40 / (1.5 * 8), // 0.70 inverter compressor duty -> exact 8.40 kWh/day
    dailyKwh: 8.40,
    windows: [[11.0, 19.0]] // 8h/day
  }
];

export const DATASHEET_TOTAL_KWH = 26.03;

function isWithinWindows(hours, windows) {
  for (const [start, end] of windows) {
    if (hours >= start && hours < end) return true;
  }
  return false;
}

export class SolarEngine {
  constructor() {
    // Location & Rooftop Solar Array Specs
    this.latitudeDeg = 34.0;
    this.declinationDeg = 16.5;
    this.panelCount = 18;             // 3 rows x 6 panels on rooftop
    this.panelAreaM2 = 2.2;
    this.panelEfficiencySTC = 0.2273; // 9.0 kWp total commercial array
    this.tempCoeff = -0.0034;
    this.noct = 44;
    this.soilingFactor = 0.97;
    this.albedo = 0.24;

    // Interactive Controls
    this.timeHours = 12.15;           // Start at lively lunch/midday (12:09 PM)
    this.timePaused = false;
    this.timeSpeed = 0.25;            // Simulated hours per real second
    this.tiltDeg = 28;
    this.panelAzimuthDeg = 180;
    this.autoTrackTilt = false;
    this.weather = 'clear';
    this.ecoMode = false;             // Default OFF so initial load matches datasheet 100% exactly (user can toggle AI Eco-Mode ON to compare savings!)
    this.panelsEnabled = true;

    // Battery Storage (Commercial LiFePO4 Wall — 40 kWh gives ~1.5 days autonomy for 26.03 kWh/day café)
    this.batteryCapacityKwh = 40.0;
    this.batteryEnergyKwh = 26.8;     // Start at 67% SoC
    this.batteryMinSoc = 0.10;
    this.batteryMaxChargeKw = 8.0;
    this.batteryMaxDischargeKw = 10.0;
    this.batteryEfficiency = 0.95;

    // Build all 12 Datasheet Appliances cleanly
    this.appliances = {};
    for (const item of APPLIANCE_DATASHEET) {
      this.appliances[item.key] = {
        ...item,
        totalRatedW: item.qty * item.unitPowerW,
        enabled: true,
        activeNow: false,
        currentW: 0,
        currentKw: 0,
        activeTimer: 0
      };
    }

    // Auxiliary robotics animation timers (visual café operations driven by AI orders)
    this.robotics = {
      kioskTimer: 0,
      baristaTimer: 0,
      serverTimer: 0,
      kiosksEnabled: true,
      baristaEnabled: true,
      serverEnabled: true
    };

    // Real-time Telemetry Snapshot
    this.telemetry = {
      sunElevationDeg: 70,
      sunAzimuthDeg: 185,
      sunVector: { x: 0, y: 0.95, z: 0.3 },
      ghiWm2: 0,
      dniWm2: 0,
      poaWm2: 0,
      ambientTempC: 26,
      cellTempC: 48,
      dcPowerKw: 0,
      solarAcKw: 0,
      inverterEfficiency: 0.97,
      totalLoadKw: 0,
      totalLoadW: 0,
      activeApplianceCount: 0,
      datasheetDailyKwh: DATASHEET_TOTAL_KWH,
      enabledDailyKwh: DATASHEET_TOTAL_KWH,
      batteryFlowKw: 0,
      batterySocPct: 67,
      gridFlowKw: 0,
      selfSufficiencyPct: 100,
      dailySolarKwh: 16.4,
      dailyLoadKwh: 12.8,
      co2SavedKg: 6.89,
      costSavedUsd: 3.61,
      ordersCompleted: 18,
      activeOrderStatus: 'Datasheet Schedule Active — 26.03 kWh/day'
    };

    this.history = [];
    this.historyTimer = 0;
    this.simElapsedSec = 0;

    this._seedInitialHistory();
    this.update(0.016);
  }

  _seedInitialHistory() {
    const savedTime = this.timeHours;
    for (let i = 36; i >= 1; i--) {
      const sampleTime = (savedTime - i * 0.25 + 24) % 24;
      const snap = this._computeSolarInstant(sampleTime, this.tiltDeg);
      const loadKw = this._computeScheduledLoadKw(sampleTime);
      this.history.push({
        time: sampleTime,
        solarKw: snap.solarAcKw,
        loadKw,
        socPct: 62
      });
    }
  }

  _computeScheduledLoadKw(hours) {
    let sumW = 0;
    for (const item of APPLIANCE_DATASHEET) {
      if (isWithinWindows(hours, item.windows)) {
        sumW += item.qty * item.unitPowerW * item.dutyFactor;
      }
    }
    return sumW / 1000;
  }

  triggerCoffeeOrder(source = 'AI Kiosk') {
    // Realistic café order activates Coffee Grinder, Espresso Machine, Sandwich Griller, Blender & Microwave briefly!
    this.appliances.coffeeGrinder.activeTimer = 7.0;
    this.appliances.espresso.activeTimer = 10.0;
    this.appliances.sandwichGriller.activeTimer = 8.0;
    this.appliances.blender.activeTimer = 6.0;
    this.appliances.microwave.activeTimer = 5.0;

    this.robotics.kioskTimer = 5.0;
    this.robotics.baristaTimer = 10.0;
    this.robotics.serverTimer = 14.0;

    this.telemetry.ordersCompleted += 1;
    this.telemetry.activeOrderStatus = `${source}: Grinding & Brewing Espresso + Panini → Serving Bot Dispatched`;
  }

  triggerApplianceRun(key, durationSec = 10.0) {
    const app = this.appliances[key];
    if (!app) return;
    app.enabled = true;
    app.activeTimer = durationSec;
    this.telemetry.activeOrderStatus = `Testing ${app.name} (${app.totalRatedW.toLocaleString()} W)`;
  }

  toggleAppliance(key) {
    if (this.appliances[key]) {
      this.appliances[key].enabled = !this.appliances[key].enabled;
      if (!this.appliances[key].enabled) {
        this.appliances[key].activeTimer = 0;
      }
      return this.appliances[key].enabled;
    }
    if (key === 'kiosks') {
      this.robotics.kiosksEnabled = !this.robotics.kiosksEnabled;
      return this.robotics.kiosksEnabled;
    }
    if (key === 'roboBarista') {
      this.robotics.baristaEnabled = !this.robotics.baristaEnabled;
      return this.robotics.baristaEnabled;
    }
    if (key === 'roboServer') {
      this.robotics.serverEnabled = !this.robotics.serverEnabled;
      return this.robotics.serverEnabled;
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

    let cosAz = (Math.sin(dec) - Math.sin(lat) * sinElev) / (Math.cos(lat) * Math.cos(elevRad) + 1e-6);
    cosAz = Math.max(-1, Math.min(1, cosAz));
    let azDeg = Math.acos(cosAz) / rad;
    if (hourAngle > 0) azDeg = 360 - azDeg;

    const azRad = azDeg * rad;
    const sunY = Math.sin(elevRad);
    const cosE = Math.cos(elevRad);
    const sunX = cosE * Math.sin(azRad);
    const sunZ = -cosE * Math.cos(azRad);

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

    const airMass = 1.0 / (sinElev + 0.50572 * Math.pow(elevDeg + 6.07995, -1.6364));
    const clearDni = 1361 * Math.pow(0.7, Math.pow(Math.min(airMass, 38), 0.678));

    const cloudWave = 0.06 * Math.sin(this.simElapsedSec * 0.35 + hours * 2.1);
    const effCloud = Math.max(0, Math.min(0.95, preset.cloudCover + cloudWave));

    const dniWm2 = clearDni * Math.pow(1 - effCloud, 1.35);
    const clearDhi = 0.11 * clearDni * sinElev;
    const dhiWm2 = clearDhi + clearDni * sinElev * effCloud * 0.28;
    const ghiWm2 = dniWm2 * sinElev + dhiWm2;

    const tiltRad = tiltDeg * rad;
    const panelAzRad = this.panelAzimuthDeg * rad;
    const cosIncidence =
      sinElev * Math.cos(tiltRad) +
      Math.cos(elevRad) * Math.sin(tiltRad) * Math.cos(azRad - panelAzRad);

    const beamPOA = dniWm2 * Math.max(0, cosIncidence);
    const diffusePOA = dhiWm2 * ((1 + Math.cos(tiltRad)) / 2);
    const reflectedPOA = ghiWm2 * this.albedo * ((1 - Math.cos(tiltRad)) / 2);
    const poaWm2 = Math.max(0, beamPOA + diffusePOA + reflectedPOA);

    const cellTempC = ambientTempC + ((this.noct - 20) / 800) * poaWm2;
    const tempFactor = Math.max(0.72, 1 + this.tempCoeff * (cellTempC - 25));

    const totalArea = this.panelCount * this.panelAreaM2;
    const dcPowerKw = (totalArea * this.panelEfficiencySTC * poaWm2 * tempFactor * this.soilingFactor) / 1000;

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

    const dtHours = this.timePaused ? 0 : dt * this.timeSpeed;
    const prevHour = this.timeHours;
    this.timeHours = (this.timeHours + dtHours) % 24;

    if (this.timeHours < prevHour && dtHours > 0) {
      this.telemetry.dailySolarKwh = 0;
      this.telemetry.dailyLoadKwh = 0;
      this.telemetry.co2SavedKg = 0;
      this.telemetry.costSavedUsd = 0;
    }

    const prelimSolar = this._computeSolarInstant(this.timeHours, this.tiltDeg);
    if (this.autoTrackTilt && prelimSolar.elevDeg > 5) {
      const optimalTilt = Math.max(8, Math.min(58, 90 - prelimSolar.elevDeg));
      this.tiltDeg += (optimalTilt - this.tiltDeg) * Math.min(1, dt * 3.0);
    }

    const solar = this._computeSolarInstant(this.timeHours, this.tiltDeg);

    // Tick auxiliary robotics animation timers
    if (this.robotics.kioskTimer > 0) this.robotics.kioskTimer = Math.max(0, this.robotics.kioskTimer - dt);
    if (this.robotics.baristaTimer > 0) this.robotics.baristaTimer = Math.max(0, this.robotics.baristaTimer - dt);
    if (this.robotics.serverTimer > 0) this.robotics.serverTimer = Math.max(0, this.robotics.serverTimer - dt);

    // Evaluate ALL 12 Datasheet Appliances accurately
    const ecoMult = this.ecoMode ? 0.85 : 1.0; // Optional AI Eco-Mode trims HVAC/fan/lighting draw by 15%
    let totalLoadW = 0;
    let activeApplianceCount = 0;
    let enabledDailyKwh = 0;

    for (const item of APPLIANCE_DATASHEET) {
      const app = this.appliances[item.key];
      if (app.activeTimer > 0) {
        app.activeTimer = Math.max(0, app.activeTimer - dt);
      }

      if (!app.enabled) {
        app.activeNow = false;
        app.currentW = 0;
        app.currentKw = 0;
        continue;
      }

      const ecoScale = (item.key === 'airConditioner' || item.key === 'ceilingFans' || item.key === 'ledLights')
        ? ecoMult
        : 1.0;
      enabledDailyKwh += item.dailyKwh * ecoScale;

      const scheduledOn = isWithinWindows(this.timeHours, item.windows);
      const forcedOn = app.activeTimer > 0;
      app.activeNow = scheduledOn || forcedOn;

      if (app.activeNow) {
        activeApplianceCount += 1;
        // Forced run pulls full rated wattage; scheduled run applies datasheet duty factor (e.g. 40% fridge, 70% AC)
        const factor = forcedOn ? 1.0 : item.dutyFactor;
        app.currentW = Math.round(app.totalRatedW * factor * ecoScale);
        app.currentKw = Number((app.currentW / 1000).toFixed(3));
        totalLoadW += app.currentW;
      } else {
        app.currentW = 0;
        app.currentKw = 0;
      }
    }

    const totalLoadKw = totalLoadW / 1000;

    if (this.robotics.serverTimer <= 0 && this.appliances.espresso.activeTimer <= 0) {
      this.telemetry.activeOrderStatus = `12-Appliance Datasheet · ${enabledDailyKwh.toFixed(2)} kWh/day`;
    }

    // Microgrid Power Balance: Solar -> Load -> Battery -> Grid
    const netSolarMinusLoad = solar.solarAcKw - totalLoadKw;
    let batteryFlowKw = 0;
    let gridFlowKw = 0;
    const minEnergy = this.batteryCapacityKwh * this.batteryMinSoc;

    if (netSolarMinusLoad >= 0) {
      if (this.batteryEnergyKwh < this.batteryCapacityKwh - 0.001) {
        batteryFlowKw = Math.min(netSolarMinusLoad, this.batteryMaxChargeKw);
        const addedKwh = batteryFlowKw * this.batteryEfficiency * dtHours;
        this.batteryEnergyKwh = Math.min(this.batteryCapacityKwh, this.batteryEnergyKwh + addedKwh);
        gridFlowKw = Math.max(0, netSolarMinusLoad - batteryFlowKw);
      } else {
        batteryFlowKw = 0;
        gridFlowKw = netSolarMinusLoad;
      }
    } else {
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

    if (dtHours > 0) {
      const solarKwhStep = solar.solarAcKw * dtHours;
      const loadKwhStep = totalLoadKw * dtHours;
      this.telemetry.dailySolarKwh += solarKwhStep;
      this.telemetry.dailyLoadKwh += loadKwhStep;
      this.telemetry.co2SavedKg += solarKwhStep * 0.42;
      this.telemetry.costSavedUsd += solarKwhStep * 0.22;
    }

    const batterySocPct = (this.batteryEnergyKwh / this.batteryCapacityKwh) * 100;
    const gridImportKw = gridFlowKw < 0 ? -gridFlowKw : 0;
    const selfSufficiencyPct = totalLoadKw > 0.01
      ? Math.max(0, Math.min(100, ((totalLoadKw - gridImportKw) / totalLoadKw) * 100))
      : 100;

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
      totalLoadW,
      activeApplianceCount,
      datasheetDailyKwh: DATASHEET_TOTAL_KWH,
      enabledDailyKwh: Number(enabledDailyKwh.toFixed(2)),
      batteryFlowKw,
      batterySocPct,
      gridFlowKw,
      selfSufficiencyPct
    });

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
