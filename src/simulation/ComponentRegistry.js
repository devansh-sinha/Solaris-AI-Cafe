/**
 * Complete registry of all clickable 3D components in the Solaris AI Café,
 * including ALL 12 exact appliances from the café electrical datasheet (26.03 kWh/day),
 * plus the solar microgrid, AI robotics, and sustainable architecture.
 */

export const CAMERA_PRESETS = {
  exterior: {
    label: 'Exterior Hero',
    pos: [15.5, 8.2, 18.0],
    target: [0.0, 2.2, 0.0]
  },
  interior: {
    label: 'Café Interior',
    pos: [0.4, 2.25, 5.2],
    target: [0.8, 1.55, -2.5]
  },
  rooftop: {
    label: 'Rooftop Solar',
    pos: [10.8, 10.6, 8.6],
    target: [0.0, 4.7, -1.2]
  },
  energyRoom: {
    label: 'Microgrid Room',
    pos: [-2.6, 2.1, 1.2],
    target: [-6.1, 1.35, -4.6]
  },
  barista: {
    label: 'Appliance Bar',
    pos: [1.4, 2.35, 1.1],
    target: [0.6, 1.55, -3.5]
  }
};

function makeDatasheetMetrics(engine, key, accent) {
  const app = engine.appliances[key];
  if (!app) return [];
  return [
    { label: 'Live Power Draw', value: `${app.currentW.toLocaleString()} W`, accent },
    { label: 'Daily Energy Budget', value: `${app.dailyKwh.toFixed(2)} kWh/day` },
    { label: 'Datasheet Rating', value: `${app.qty} × ${app.unitPowerW.toLocaleString()} W` },
    { label: 'Schedule / Status', value: !app.enabled ? 'Switched Off' : app.activeNow ? `Running (${app.hoursPerDay} h/d)` : `Standby (${app.hoursPerDay} h/d)` }
  ];
}

export const COMPONENT_REGISTRY = {
  // ---------------- RENEWABLE MICROGRID ----------------
  solar_array: {
    id: 'solar_array',
    name: 'Rooftop Bifacial Solar Array',
    category: 'Renewable Generation',
    badgeColor: '#f59e0b',
    applianceKey: null,
    cameraPos: [7.8, 9.2, 6.2],
    targetPos: [0.0, 4.9, -1.2],
    summary:
      '18 commercial N-Type TOPCon monocrystalline bifacial photovoltaic modules (9.0 kWp) sized to comfortably exceed the café\'s 26.03 kWh/day appliance demand even on cloudy days.',
    specs: [
      { label: 'Array Capacity', value: '9.0 kWp (18 × 500 Wp)' },
      { label: 'Daily Café Load Match', value: '26.03 kWh/day Datasheet' },
      { label: 'Module Efficiency', value: '22.7% STC (39.6 m²)' },
      { label: 'Temp Coefficient', value: '-0.34% / °C (NOCT 44°C)' }
    ],
    sustainability:
      'Generates ~35–48 kWh/day in clear weather, supplying 100% of the café\'s 26.03 kWh/day load and exporting surplus clean energy.',
    getLiveMetrics: (engine) => {
      const t = engine.telemetry;
      return [
        { label: 'Live DC Output', value: `${t.dcPowerKw.toFixed(2)} kW`, accent: '#fbbf24' },
        { label: 'POA Irradiance', value: `${Math.round(t.poaWm2)} W/m²` },
        { label: 'Panel Tilt Angle', value: `${Math.round(engine.tiltDeg)}°${engine.autoTrackTilt ? ' (AI)' : ''}` },
        { label: 'PV Cell Temp', value: `${t.cellTempC.toFixed(1)} °C` }
      ];
    },
    actions: [
      { id: 'toggleAutoTrack', label: (e) => (e.autoTrackTilt ? 'Disable AI Solar Tracking' : 'Enable AI Solar Tracking') },
      { id: 'togglePanels', label: (e) => (e.panelsEnabled ? 'Disconnect PV Breaker' : 'Reconnect PV Breaker') }
    ]
  },

  battery_wall: {
    id: 'battery_wall',
    name: '40 kWh LiFePO4 Battery Wall',
    category: 'Energy Storage',
    badgeColor: '#10b981',
    applianceKey: null,
    cameraPos: [-3.9, 1.9, -1.2],
    targetPos: [-6.7, 1.25, -4.6],
    summary:
      'Commercial 40 kWh LiFePO4 battery bank providing ~1.5 days of full autonomy for the café\'s 26.03 kWh/day appliance schedule, absorbing daytime solar peaks and powering 24-hour refrigeration and evening LEDs.',
    specs: [
      { label: 'Usable Capacity', value: '40.0 kWh (4 × 10 kWh Packs)' },
      { label: 'Autonomy vs 26.03 kWh/d', value: '~1.54 Full Days' },
      { label: 'Max Charge / Discharge', value: '8.0 kW / 10.0 kW' },
      { label: 'Round-Trip Efficiency', value: '90.3% (DC-Coupled)' }
    ],
    sustainability:
      'Cobalt-free LiFePO4 chemistry rated for 6,000+ cycles eliminates fossil backup generators.',
    getLiveMetrics: (engine) => {
      const t = engine.telemetry;
      const mode = t.batteryFlowKw > 0.05 ? 'Charging' : t.batteryFlowKw < -0.05 ? 'Discharging' : 'Standby';
      const color = t.batteryFlowKw > 0.05 ? '#34d399' : t.batteryFlowKw < -0.05 ? '#f59e0b' : '#94a3b8';
      return [
        { label: 'State of Charge', value: `${t.batterySocPct.toFixed(1)}% (${engine.batteryEnergyKwh.toFixed(1)} kWh)`, accent: '#34d399' },
        { label: 'Power Flow', value: `${t.batteryFlowKw >= 0 ? '+' : ''}${t.batteryFlowKw.toFixed(2)} kW`, accent: color },
        { label: 'Operating Mode', value: mode },
        { label: 'Cell Thermal', value: `${(t.ambientTempC + 3.2).toFixed(1)} °C` }
      ];
    },
    actions: [
      { id: 'boostCharge', label: () => 'Simulate +15% Pre-Charge' }
    ]
  },

  smart_inverter: {
    id: 'smart_inverter',
    name: 'Hybrid Bi-Directional MPPT Inverter',
    category: 'Power Electronics',
    badgeColor: '#06b6d4',
    applianceKey: null,
    cameraPos: [-3.4, 1.85, -1.6],
    targetPos: [-5.3, 1.25, -4.8],
    summary:
      '12 kVA hybrid MPPT inverter managing DC solar input, 40 kWh battery dispatch, and AC circuits for all 12 café appliances (6,934 W combined connected rating).',
    specs: [
      { label: 'Rated AC Capacity', value: '12.0 kVA (Peak Surge 18 kVA)' },
      { label: 'Connected Load', value: '6,934 W (12 Appliances)' },
      { label: 'Peak Efficiency', value: '97.5% (SiC MOSFET)' },
      { label: 'Grid Interface', value: 'Bi-Directional Net Metering' }
    ],
    sustainability:
      'Handles simultaneous espresso (1,500 W), griller (1,500 W), and AC (1,500 W) surges smoothly while exporting clean surplus power.',
    getLiveMetrics: (engine) => {
      const t = engine.telemetry;
      return [
        { label: 'AC Solar Output', value: `${t.solarAcKw.toFixed(2)} kW`, accent: '#38bdf8' },
        { label: 'Total Café Load', value: `${t.totalLoadW.toLocaleString()} W (${t.totalLoadKw.toFixed(2)} kW)` },
        { label: 'Active Appliances', value: `${t.activeApplianceCount} / 12` },
        { label: 'Efficiency', value: `${(t.inverterEfficiency * 100).toFixed(1)}%` }
      ];
    },
    actions: [
      { id: 'toggleEcoMode', label: (e) => (e.ecoMode ? 'Disable AI Eco-Mode (-15%)' : 'Enable AI Eco-Mode (-15%)') }
    ]
  },

  // ---------------- ALL 12 DATASHEET APPLIANCES (26.03 kWh/day) ----------------

  led_lights: {
    id: 'led_lights',
    name: 'LED Lights (×12 Fixtures)',
    category: 'Datasheet Appliance #1',
    badgeColor: '#fbbf24',
    applianceKey: 'ledLights',
    cameraPos: [0.5, 2.3, 4.4],
    targetPos: [0.8, 3.35, -0.5],
    summary:
      '12 high-CRI warm-white architectural LED pendant lights distributed across the café seating lounge and coffee bar, consuming just 12 W each (144 W total).',
    specs: [
      { label: 'Quantity', value: '12 Fixtures' },
      { label: 'Unit Power', value: '12 W each (144 W total)' },
      { label: 'Operating Hours', value: '10 hours / day' },
      { label: 'Daily Consumption', value: '1.44 kWh / day' }
    ],
    sustainability:
      'Uses 85% less energy than halogen café pendants and lasts 50,000+ operating hours.',
    getLiveMetrics: (e) => makeDatasheetMetrics(e, 'ledLights', '#fbbf24'),
    actions: [
      { id: 'runAppliance', label: () => 'Test Illuminate All 12 LEDs' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.ledLights.enabled ? 'Switch Off LED Lights' : 'Switch On LED Lights') }
    ]
  },

  ceiling_fans: {
    id: 'ceiling_fans',
    name: 'Ceiling Fans (×4 BLDC Units)',
    category: 'Datasheet Appliance #2',
    badgeColor: '#38bdf8',
    applianceKey: 'ceilingFans',
    cameraPos: [0.2, 2.3, 4.6],
    targetPos: [1.5, 3.55, 0.5],
    summary:
      '4 sculptural timber-blade ceiling fans mounted in a 2×2 grid across the café, each rated at 65 W (260 W total) to circulate cool air evenly and reduce AC load.',
    specs: [
      { label: 'Quantity', value: '4 Ceiling Fans' },
      { label: 'Unit Power', value: '65 W each (260 W total)' },
      { label: 'Operating Hours', value: '10 hours / day' },
      { label: 'Daily Consumption', value: '2.60 kWh / day' }
    ],
    sustainability:
      'Air movement creates a 3°C perceived cooling effect, allowing the air conditioner to run at a higher eco setpoint.',
    getLiveMetrics: (e) => makeDatasheetMetrics(e, 'ceilingFans', '#38bdf8'),
    actions: [
      { id: 'runAppliance', label: () => 'Spin All 4 Fans Now' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.ceilingFans.enabled ? 'Switch Off Ceiling Fans' : 'Switch On Ceiling Fans') }
    ]
  },

  smart_fridge: {
    id: 'smart_fridge',
    name: 'Refrigerator (180 W Commercial Chiller)',
    category: 'Datasheet Appliance #3',
    badgeColor: '#60a5fa',
    applianceKey: 'refrigerator',
    cameraPos: [5.4, 1.95, 0.1],
    targetPos: [5.3, 0.95, -2.35],
    summary:
      'Low-E glass commercial café refrigerator operating 24 hours/day at 180 W compressor rating (~40% duty cycle) for 1.73 kWh/day total consumption.',
    specs: [
      { label: 'Quantity', value: '1 Unit' },
      { label: 'Rated Power', value: '180 W (Compressor Duty ~40%)' },
      { label: 'Operating Hours', value: '24 hours / day' },
      { label: 'Daily Consumption', value: '1.73 kWh / day' }
    ],
    sustainability:
      'Natural R290 refrigerant and argon-filled low-E glazing keep daily consumption at just 1.73 kWh.',
    getLiveMetrics: (e) => makeDatasheetMetrics(e, 'refrigerator', '#60a5fa'),
    actions: [
      { id: 'runAppliance', label: () => 'Boost Compressor Cycle (180 W)' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.refrigerator.enabled ? 'Turn Off Refrigerator' : 'Turn On Refrigerator') }
    ]
  },

  smart_espresso: {
    id: 'smart_espresso',
    name: 'Espresso Machine (1,500 W)',
    category: 'Datasheet Appliance #4',
    badgeColor: '#a855f7',
    applianceKey: 'espresso',
    cameraPos: [0.25, 2.05, -0.4],
    targetPos: [0.15, 1.62, -2.35],
    summary:
      'Commercial dual-group 1,500 W espresso machine operating 4 active brewing hours per day (6.00 kWh/day), paired with the coffee grinder and robotic barista.',
    specs: [
      { label: 'Quantity', value: '1 Machine' },
      { label: 'Rated Power', value: '1,500 W' },
      { label: 'Operating Hours', value: '4 hours / day' },
      { label: 'Daily Consumption', value: '6.00 kWh / day' }
    ],
    sustainability:
      'PID induction thermoblock heats on demand and recovers waste steam heat to pre-warm incoming water.',
    getLiveMetrics: (e) => makeDatasheetMetrics(e, 'espresso', '#c084fc'),
    actions: [
      { id: 'placeOrder', label: () => 'Pull Espresso Shot (1,500 W)' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.espresso.enabled ? 'Turn Off Espresso Machine' : 'Turn On Espresso Machine') }
    ]
  },

  coffee_grinder: {
    id: 'coffee_grinder',
    name: 'Coffee Grinder (250 W Burr Mill)',
    category: 'Datasheet Appliance #5',
    badgeColor: '#d97706',
    applianceKey: 'coffeeGrinder',
    cameraPos: [-0.65, 2.0, -0.65],
    targetPos: [-0.70, 1.58, -2.35],
    summary:
      'Precision 250 W commercial flat-burr coffee grinder mounted directly beside the espresso machine, grinding fresh beans for 1 cumulative hour/day (0.25 kWh/day).',
    specs: [
      { label: 'Quantity', value: '1 Grinder' },
      { label: 'Rated Power', value: '250 W' },
      { label: 'Operating Hours', value: '1 hour / day' },
      { label: 'Daily Consumption', value: '0.25 kWh / day' }
    ],
    sustainability:
      'Grind-by-weight dosing eliminates stale pre-ground waste and keeps daily energy use to 0.25 kWh.',
    getLiveMetrics: (e) => makeDatasheetMetrics(e, 'coffeeGrinder', '#f59e0b'),
    actions: [
      { id: 'runAppliance', label: () => 'Grind Fresh Dose (250 W)' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.coffeeGrinder.enabled ? 'Turn Off Grinder' : 'Turn On Grinder') }
    ]
  },

  microwave: {
    id: 'microwave',
    name: 'Microwave Oven (1,200 W)',
    category: 'Datasheet Appliance #6',
    badgeColor: '#22d3ee',
    applianceKey: 'microwave',
    cameraPos: [-0.65, 2.0, -3.2],
    targetPos: [-0.65, 1.42, -5.18],
    summary:
      'Commercial 1,200 W stainless steel inverter microwave oven on the back-bar prep credenza, used for 0.5 hours/day (0.60 kWh/day) for rapid warming.',
    specs: [
      { label: 'Quantity', value: '1 Microwave' },
      { label: 'Rated Power', value: '1,200 W' },
      { label: 'Operating Hours', value: '0.5 hours / day' },
      { label: 'Daily Consumption', value: '0.60 kWh / day' }
    ],
    sustainability:
      'Rapid targeted heating uses up to 75% less electricity than keeping a conventional warming oven hot all day.',
    getLiveMetrics: (e) => makeDatasheetMetrics(e, 'microwave', '#22d3ee'),
    actions: [
      { id: 'runAppliance', label: () => 'Run Quick Warm Cycle (1,200 W)' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.microwave.enabled ? 'Turn Off Microwave' : 'Turn On Microwave') }
    ]
  },

  sandwich_griller: {
    id: 'sandwich_griller',
    name: 'Sandwich Griller (1,500 W Panini Press)',
    category: 'Datasheet Appliance #7',
    badgeColor: '#f97316',
    applianceKey: 'sandwichGriller',
    cameraPos: [0.55, 2.0, -3.2],
    targetPos: [0.55, 1.38, -5.18],
    summary:
      'Commercial 1,500 W cast-iron ribbed sandwich & panini griller on the back-bar prep counter, operating 2 hours/day during lunch service (3.00 kWh/day).',
    specs: [
      { label: 'Quantity', value: '1 Griller' },
      { label: 'Rated Power', value: '1,500 W' },
      { label: 'Operating Hours', value: '2 hours / day' },
      { label: 'Daily Consumption', value: '3.00 kWh / day' }
    ],
    sustainability:
      'High thermal-mass ribbed plates retain heat efficiently during lunch rush right when rooftop solar peaks.',
    getLiveMetrics: (e) => makeDatasheetMetrics(e, 'sandwichGriller', '#fb923c'),
    actions: [
      { id: 'runAppliance', label: () => 'Grill Sandwich Now (1,500 W)' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.sandwichGriller.enabled ? 'Turn Off Griller' : 'Turn On Griller') }
    ]
  },

  blender: {
    id: 'blender',
    name: 'Blender (500 W Commercial Mixer)',
    category: 'Datasheet Appliance #8',
    badgeColor: '#4ade80',
    applianceKey: 'blender',
    cameraPos: [2.55, 2.0, -0.6],
    targetPos: [2.55, 1.52, -2.35],
    summary:
      'High-torque 500 W commercial smoothie & iced-frappe blender on the main beverage counter, operating 0.5 cumulative hours/day (0.25 kWh/day).',
    specs: [
      { label: 'Quantity', value: '1 Blender' },
      { label: 'Rated Power', value: '500 W' },
      { label: 'Operating Hours', value: '0.5 hours / day' },
      { label: 'Daily Consumption', value: '0.25 kWh / day' }
    ],
    sustainability:
      'Brushless high-efficiency motor blends iced drinks in 20 seconds with minimal standby power.',
    getLiveMetrics: (e) => makeDatasheetMetrics(e, 'blender', '#4ade80'),
    actions: [
      { id: 'runAppliance', label: () => 'Blend Matcha Smoothie (500 W)' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.blender.enabled ? 'Turn Off Blender' : 'Turn On Blender') }
    ]
  },

  water_purifier: {
    id: 'water_purifier',
    name: 'Water Purifier (40 W UV + RO)',
    category: 'Datasheet Appliance #9',
    badgeColor: '#0ea5e9',
    applianceKey: 'waterPurifier',
    cameraPos: [2.4, 2.15, -3.2],
    targetPos: [2.4, 2.1, -5.45],
    summary:
      'Wall-mounted 40 W UV + Reverse Osmosis commercial water purifier on the back bar, running 6 hours/day (0.24 kWh/day) for mineral-balanced espresso and drinking water.',
    specs: [
      { label: 'Quantity', value: '1 Purifier' },
      { label: 'Rated Power', value: '40 W' },
      { label: 'Operating Hours', value: '6 hours / day' },
      { label: 'Daily Consumption', value: '0.24 kWh / day' }
    ],
    sustainability:
      'Eliminates single-use plastic water bottles and routes RO reject water to the café\'s biophilic planter irrigation.',
    getLiveMetrics: (e) => makeDatasheetMetrics(e, 'waterPurifier', '#38bdf8'),
    actions: [
      { id: 'runAppliance', label: () => 'Run UV Purification (40 W)' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.waterPurifier.enabled ? 'Turn Off Purifier' : 'Turn On Purifier') }
    ]
  },

  pos_router: {
    id: 'pos_router',
    name: 'POS Terminal & Wi-Fi Router (60 W)',
    category: 'Datasheet Appliance #10',
    badgeColor: '#14b8a6',
    applianceKey: 'posRouter',
    cameraPos: [-1.55, 2.0, -0.5],
    targetPos: [-1.60, 1.48, -2.25],
    summary:
      'Cloud-connected café POS touchscreen terminal, cash drawer, and dual-antenna Wi-Fi 6 router running 12 full business hours/day at 60 W combined (0.72 kWh/day).',
    specs: [
      { label: 'Quantity', value: '1 POS + Router Set' },
      { label: 'Rated Power', value: '60 W combined' },
      { label: 'Operating Hours', value: '12 hours / day' },
      { label: 'Daily Consumption', value: '0.72 kWh / day' }
    ],
    sustainability:
      'Paperless digital receipts and low-power ARM edge hardware keep IT & networking under 0.72 kWh/day.',
    getLiveMetrics: (e) => makeDatasheetMetrics(e, 'posRouter', '#2dd4bf'),
    actions: [
      { id: 'placeOrder', label: () => 'Ring Up Order on POS' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.posRouter.enabled ? 'Power Off POS & Router' : 'Power On POS & Router') }
    ]
  },

  exhaust_fan: {
    id: 'exhaust_fan',
    name: 'Exhaust Fan (100 W Kitchen Ventilation)',
    category: 'Datasheet Appliance #11',
    badgeColor: '#94a3b8',
    applianceKey: 'exhaustFan',
    cameraPos: [0.55, 2.85, -2.6],
    targetPos: [0.55, 3.15, -5.52],
    summary:
      'High-airflow 100 W commercial stainless kitchen exhaust fan mounted above the sandwich griller and microwave, running 8 hours/day (0.80 kWh/day) to extract heat and steam.',
    specs: [
      { label: 'Quantity', value: '1 Exhaust Fan' },
      { label: 'Rated Power', value: '100 W' },
      { label: 'Operating Hours', value: '8 hours / day' },
      { label: 'Daily Consumption', value: '0.80 kWh / day' }
    ],
    sustainability:
      'Removes cooking heat directly at the source so the air conditioner doesn\'t have to fight kitchen thermal gain.',
    getLiveMetrics: (e) => makeDatasheetMetrics(e, 'exhaustFan', '#cbd5e1'),
    actions: [
      { id: 'runAppliance', label: () => 'Spin Exhaust Fan Now (100 W)' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.exhaustFan.enabled ? 'Turn Off Exhaust Fan' : 'Turn On Exhaust Fan') }
    ]
  },

  air_conditioner: {
    id: 'air_conditioner',
    name: 'Air Conditioner (1,500 W Inverter Split)',
    category: 'Datasheet Appliance #12',
    badgeColor: '#38bdf8',
    applianceKey: 'airConditioner',
    cameraPos: [4.2, 2.85, -2.2],
    targetPos: [4.4, 3.25, -5.50],
    summary:
      'High-SEER 1,500 W inverter split air conditioner mounted on the back wall, running 8 daytime hours/day (~70% inverter compressor duty) for 8.40 kWh/day — the café\'s largest single load, timed directly with peak solar generation.',
    specs: [
      { label: 'Quantity', value: '1 Inverter AC Unit' },
      { label: 'Rated Power', value: '1,500 W (70% Inverter Duty)' },
      { label: 'Operating Hours', value: '8 hours / day' },
      { label: 'Daily Consumption', value: '8.40 kWh / day' }
    ],
    sustainability:
      'Peak cooling demand (11 AM–7 PM) aligns directly with rooftop solar production, running almost entirely on live sunshine.',
    getLiveMetrics: (e) => makeDatasheetMetrics(e, 'airConditioner', '#38bdf8'),
    actions: [
      { id: 'runAppliance', label: () => 'Run Max Cool (1,500 W)' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.airConditioner.enabled ? 'Turn Off Air Conditioner' : 'Turn On Air Conditioner') }
    ]
  },

  // ---------------- AI HOSPITALITY & BIOPHILIC ARCHITECTURE ----------------

  ai_kiosk: {
    id: 'ai_kiosk',
    name: 'AI Vision & Voice Ordering Kiosk',
    category: 'AI Guest Experience',
    badgeColor: '#14b8a6',
    applianceKey: 'kiosks',
    cameraPos: [-0.8, 1.75, 4.9],
    targetPos: [-2.7, 1.32, 3.3],
    summary:
      'Bamboo-framed multimodal AI ordering kiosk linked directly to the 60 W POS/Router network and kitchen appliances.',
    specs: [
      { label: 'Interface', value: '27" OLED + Voice & NFC' },
      { label: 'Order Routing', value: 'Direct to Espresso, Griller & Bot' },
      { label: 'Material', value: 'FSC Bamboo & Recycled Aluminum' }
    ],
    sustainability:
      'Predicts drink & food demand to cut waste by 38% and eliminates thermal paper receipts.',
    getLiveMetrics: (engine) => [
      { label: 'Status', value: engine.robotics.kiosksEnabled ? (engine.robotics.kioskTimer > 0 ? 'Processing Order' : 'Ready') : 'Paused', accent: '#2dd4bf' },
      { label: 'Orders Today', value: `${engine.telemetry.ordersCompleted}` }
    ],
    actions: [
      { id: 'placeOrder', label: () => 'Place AI Café Order Now' }
    ]
  },

  robo_barista: {
    id: 'robo_barista',
    name: '6-Axis Robotic Barista Arm',
    category: 'Precision Robotics',
    badgeColor: '#38bdf8',
    applianceKey: 'roboBarista',
    cameraPos: [2.6, 2.2, -0.3],
    targetPos: [1.55, 1.75, -2.35],
    summary:
      'Collaborative 6-axis robotic barista positioned between the 1,500 W Espresso Machine and 500 W Blender to prepare precision drinks and load the serving robot.',
    specs: [
      { label: 'Degrees of Freedom', value: '6-Axis Collaborative Arm' },
      { label: 'Repeatability', value: '±0.03 mm Precision Pour' },
      { label: 'Throughput', value: 'Up to 65 Drinks / Hour' }
    ],
    sustainability:
      'Zero-spill dosing cuts bean and milk waste by 22%.',
    getLiveMetrics: (engine) => [
      { label: 'Activity', value: !engine.robotics.baristaEnabled ? 'Paused' : engine.robotics.baristaTimer > 0 ? 'Brewing & Pouring' : 'Standby', accent: '#38bdf8' },
      { label: 'Orders Prepared', value: `${engine.telemetry.ordersCompleted}` }
    ],
    actions: [
      { id: 'placeOrder', label: () => 'Trigger Brew & Pour Sequence' },
      { id: 'toggleAppliance', label: (e) => (e.robotics.baristaEnabled ? 'Pause Robo-Barista' : 'Resume Robo-Barista') }
    ]
  },

  robo_server: {
    id: 'robo_server',
    name: 'Autonomous LIDAR Serving Robot',
    category: 'Autonomous Hospitality',
    badgeColor: '#22d3ee',
    applianceKey: 'roboServer',
    cameraPos: [3.6, 2.0, 2.8],
    targetPos: [2.0, 0.85, 0.4],
    summary:
      '360° LIDAR autonomous hospitality robot delivering fresh espresso, grilled sandwiches, and smoothies directly to guest tables.',
    specs: [
      { label: 'Navigation', value: '360° LIDAR + Depth SLAM' },
      { label: 'Payload', value: '3 Bamboo Trays (30 kg max)' },
      { label: 'Charging', value: 'Solar Inductive Floor Dock' }
    ],
    sustainability:
      'Silent electric drive recharged directly from rooftop solar surplus.',
    getLiveMetrics: (engine) => [
      { label: 'State', value: !engine.robotics.serverEnabled ? 'Docked' : engine.robotics.serverTimer > 0 ? 'Delivering to Table' : 'Autonomous Patrol', accent: '#22d3ee' },
      { label: 'Orders Delivered', value: `${engine.telemetry.ordersCompleted}` }
    ],
    actions: [
      { id: 'dispatchRobot', label: () => 'Dispatch Delivery to Table' },
      { id: 'toggleAppliance', label: (e) => (e.robotics.serverEnabled ? 'Dock Robot' : 'Wake Serving Robot') }
    ]
  },

  cafe_architecture: {
    id: 'cafe_architecture',
    name: 'Biophilic CLT Timber Pavilion',
    category: 'Sustainable Architecture',
    badgeColor: '#84cc16',
    applianceKey: null,
    cameraPos: [14.5, 6.2, 16.5],
    targetPos: [0.0, 2.3, 0.5],
    summary:
      'Net-zero Cross-Laminated Timber (CLT) café pavilion housing all 12 spreadsheet appliances (26.03 kWh/day), 9.0 kWp rooftop solar array, and 40 kWh battery storage.',
    specs: [
      { label: 'Structure', value: 'FSC Glulam CLT + Low-E Glass' },
      { label: 'Datasheet Load', value: '26.03 kWh/day (12 Appliances)' },
      { label: 'Passive Cooling', value: 'South Cedar Pergola + Cool Roof' }
    ],
    sustainability:
      'Passive shading reduces summer cooling load while timber construction sequesters ~28 tons of CO₂.',
    getLiveMetrics: (engine) => [
      { label: 'Total Live Load', value: `${engine.telemetry.totalLoadW.toLocaleString()} W`, accent: '#a3e635' },
      { label: 'Daily Load Budget', value: `${engine.telemetry.enabledDailyKwh.toFixed(2)} kWh/day` },
      { label: 'Outdoor Temp', value: `${engine.telemetry.ambientTempC.toFixed(1)} °C` },
      { label: 'Solar Self-Suff.', value: `${engine.telemetry.selfSufficiencyPct.toFixed(0)}%` }
    ],
    actions: []
  },

  hydro_planter: {
    id: 'hydro_planter',
    name: 'Biophilic Hydroponic Herb Tower',
    category: 'Circular Ecology',
    badgeColor: '#22c55e',
    applianceKey: null,
    cameraPos: [-4.8, 1.85, 6.1],
    targetPos: [-6.8, 1.05, 4.6],
    summary:
      'Closed-loop vertical hydroponic garden nourished by filtered RO reject water from the café\'s 40 W water purifier.',
    specs: [
      { label: 'Water Savings', value: '92% Less Than Soil Farming' },
      { label: 'Air Filtration', value: 'Active VOC & CO₂ Bio-Filter' }
    ],
    sustainability: 'Turns RO reject water into zero-mile fresh herbs.',
    getLiveMetrics: () => [
      { label: 'Indoor CO₂', value: '435 ppm (Optimal)', accent: '#4ade80' },
      { label: 'Moisture', value: '94% Closed-Loop' }
    ],
    actions: []
  },

  smart_table: {
    id: 'smart_table',
    name: 'Solar-Qi Sustainable Oak Table',
    category: 'Smart Furniture',
    badgeColor: '#eab308',
    applianceKey: null,
    cameraPos: [1.6, 2.0, 4.3],
    targetPos: [-0.2, 0.85, 2.2],
    summary:
      'Reclaimed white-oak café seating with embedded wireless charging and table-delivery waypoints for the serving robot.',
    specs: [
      { label: 'Material', value: 'Reclaimed White Oak + Wool' },
      { label: 'Guest Power', value: '15W Solar DC Qi Pad' }
    ],
    sustainability: '100% reclaimed hardwood with zero-VOC finish.',
    getLiveMetrics: (engine) => [
      { label: 'Status', value: 'Solar DC Active', accent: '#facc15' },
      { label: 'Queue', value: engine.telemetry.activeOrderStatus }
    ],
    actions: [
      { id: 'dispatchRobot', label: () => 'Summon Serving Robot Here' }
    ]
  }
};

export const TOUR_ORDER = [
  'solar_array',
  'smart_inverter',
  'battery_wall',
  'led_lights',
  'ceiling_fans',
  'smart_fridge',
  'smart_espresso',
  'coffee_grinder',
  'microwave',
  'sandwich_griller',
  'blender',
  'water_purifier',
  'pos_router',
  'exhaust_fan',
  'air_conditioner',
  'ai_kiosk',
  'robo_barista',
  'robo_server'
];
