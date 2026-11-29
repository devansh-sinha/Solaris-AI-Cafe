/**
 * Detailed registry of every clickable 3D component in the AI Sustainable Café.
 * Includes engineering specifications, sustainability metrics, live telemetry providers,
 * cinematic camera framing, and interactive controls.
 */

export const CAMERA_PRESETS = {
  exterior: {
    label: 'Exterior Hero',
    pos: [15.5, 8.2, 18.0],
    target: [0.0, 2.2, 0.0]
  },
  interior: {
    label: 'Café Interior',
    pos: [0.4, 2.15, 5.1],
    target: [0.8, 1.45, -2.2]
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
    label: 'Robo-Barista Bar',
    pos: [2.2, 2.25, 0.85],
    target: [0.9, 1.55, -2.35]
  }
};

export const COMPONENT_REGISTRY = {
  solar_array: {
    id: 'solar_array',
    name: 'Rooftop Bifacial Solar Array',
    category: 'Renewable Generation',
    badgeColor: '#f59e0b',
    applianceKey: null,
    cameraPos: [7.8, 9.2, 6.2],
    targetPos: [0.0, 4.9, -1.2],
    summary:
      '18 commercial N-Type TOPCon monocrystalline bifacial photovoltaic modules (9.0 kWp total) mounted on articulated anodized aluminum racks over a high-albedo cool-roof terrace.',
    specs: [
      { label: 'Array Capacity', value: '9.0 kWp (18 × 500 Wp)' },
      { label: 'Module Efficiency', value: '22.7% STC (Bifacial Gain +8%)' },
      { label: 'Active Capture Area', value: '39.6 m²' },
      { label: 'Temp Coefficient', value: '-0.34% / °C (NOCT 44°C)' },
      { label: 'Roof Surface', value: 'Cool-Roof + Sedum Green Trim' }
    ],
    sustainability:
      'Offsets ~13.8 MWh/year of grid electricity (~5.8 metric tons of CO₂ annually), making the café net-positive during sunny months.',
    getLiveMetrics: (engine) => {
      const t = engine.telemetry;
      return [
        { label: 'Live DC Output', value: `${t.dcPowerKw.toFixed(2)} kW`, accent: '#fbbf24' },
        { label: 'Plane-of-Array Irradiance', value: `${Math.round(t.poaWm2)} W/m²` },
        { label: 'Panel Tilt Angle', value: `${Math.round(engine.tiltDeg)}°${engine.autoTrackTilt ? ' (AI Tracking)' : ''}` },
        { label: 'PV Cell Temp', value: `${t.cellTempC.toFixed(1)} °C` },
        { label: 'Sun Elevation', value: `${Math.max(0, t.sunElevationDeg).toFixed(1)}°` }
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
      'Modular commercial Lithium Iron Phosphate (LiFePO4) battery storage wall inside the glass-enclosed Microgrid Room. Stores excess midday solar harvest to power evening café service and peak espresso draws.',
    specs: [
      { label: 'Usable Capacity', value: '40.0 kWh (4 × 10 kWh Packs)' },
      { label: 'Chemistry', value: 'Cobalt-Free LiFePO4 (6,000+ Cycles)' },
      { label: 'Max Charge / Discharge', value: '8.0 kW / 10.0 kW' },
      { label: 'Round-Trip Efficiency', value: '90.3% (DC-Coupled)' },
      { label: 'Reserve Floor', value: '10% Critical Backup SoC' }
    ],
    sustainability:
      'Eliminates peak-tariff fossil grid draw and provides 14+ hours of silent, zero-emission backup autonomy during outages.',
    getLiveMetrics: (engine) => {
      const t = engine.telemetry;
      const mode = t.batteryFlowKw > 0.05 ? 'Charging' : t.batteryFlowKw < -0.05 ? 'Discharging' : 'Standby';
      const color = t.batteryFlowKw > 0.05 ? '#34d399' : t.batteryFlowKw < -0.05 ? '#f59e0b' : '#94a3b8';
      return [
        { label: 'State of Charge', value: `${t.batterySocPct.toFixed(1)}% (${engine.batteryEnergyKwh.toFixed(1)} kWh)`, accent: '#34d399' },
        { label: 'Power Flow', value: `${t.batteryFlowKw >= 0 ? '+' : ''}${t.batteryFlowKw.toFixed(2)} kW`, accent: color },
        { label: 'Operating Mode', value: mode },
        { label: 'Cell Thermal', value: `${(engine.telemetry.ambientTempC + 3.2).toFixed(1)} °C` }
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
      'Dual-MPPT AI-managed hybrid solar inverter coordinating rooftop DC generation, 48V high-current battery storage, 3-phase café AC circuits, and net-metered city microgrid export.',
    specs: [
      { label: 'Rated AC Output', value: '12.0 kVA Hybrid Split-Phase' },
      { label: 'Peak Efficiency', value: '97.5% (SiC MOSFET Stage)' },
      { label: 'MPPT Channels', value: '3 Independent String Trackers' },
      { label: 'Grid Sync', value: 'IEEE 1547 Smart Grid-Forming' },
      { label: 'AI Load Shifting', value: 'Real-Time Predictive Dispatch' }
    ],
    sustainability:
      'Silicon-carbide switching lowers conversion heat loss by 42% compared to legacy inverters and exports clean surplus energy to neighborhood businesses.',
    getLiveMetrics: (engine) => {
      const t = engine.telemetry;
      const gridText = t.gridFlowKw > 0.04
        ? `Exporting +${t.gridFlowKw.toFixed(2)} kW`
        : t.gridFlowKw < -0.04
        ? `Importing ${Math.abs(t.gridFlowKw).toFixed(2)} kW`
        : 'Zero-Grid Balanced';
      return [
        { label: 'AC Solar Output', value: `${t.solarAcKw.toFixed(2)} kW`, accent: '#38bdf8' },
        { label: 'Conversion Efficiency', value: `${(t.inverterEfficiency * 100).toFixed(1)}%` },
        { label: 'Total Café Load', value: `${t.totalLoadKw.toFixed(2)} kW` },
        { label: 'Grid Exchange', value: gridText }
      ];
    },
    actions: [
      { id: 'toggleEcoMode', label: (e) => (e.ecoMode ? 'Disable AI Eco-Mode' : 'Enable AI Eco-Mode') }
    ]
  },

  ai_kiosk: {
    id: 'ai_kiosk',
    name: 'AI Vision & Voice Ordering Kiosk',
    category: 'AI Guest Experience',
    badgeColor: '#14b8a6',
    applianceKey: 'kiosks',
    cameraPos: [-0.8, 1.75, 4.9],
    targetPos: [-2.7, 1.32, 3.3],
    summary:
      'Bamboo-framed multimodal AI ordering kiosk with conversational voice recognition, allergen-aware drink customization, contactless payment, and zero-paper digital receipts.',
    specs: [
      { label: 'Edge AI Compute', value: '45 TOPS Low-Power NPU (130W)' },
      { label: 'Interface', value: '27" Anti-Glare OLED + Far-Field Mic' },
      { label: 'Material', value: 'FSC Bamboo & Recycled Aluminum' },
      { label: 'Order Routing', value: 'Direct MQTT to Robo-Barista & Bot' }
    ],
    sustainability:
      'Predicts drink demand to minimize milk and pastry waste by 38% and eliminates 100% of thermal paper receipt waste.',
    getLiveMetrics: (engine) => {
      const app = engine.appliances.kiosks;
      return [
        { label: 'Power Draw (×2)', value: `${app.currentKw.toFixed(2)} kW`, accent: '#2dd4bf' },
        { label: 'Status', value: app.enabled ? (app.activeTimer > 0 ? 'Processing Guest Order' : 'Listening / Ready') : 'Powered Off' },
        { label: 'Orders Today', value: `${engine.telemetry.ordersCompleted}` }
      ];
    },
    actions: [
      { id: 'placeOrder', label: () => 'Place AI Coffee Order Now' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.kiosks.enabled ? 'Power Off Kiosks' : 'Power On Kiosks') }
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
      'Collaborative 6-axis food-grade robotic arm capable of tamping, pulling precision espresso shots, steaming oat milk microfoam, and loading cups directly onto the autonomous serving robot.',
    specs: [
      { label: 'Degrees of Freedom', value: '6-Axis Collaborative Servo Arm' },
      { label: 'Repeatability', value: '±0.03 mm Latte-Art Precision' },
      { label: 'Power Profile', value: '0.16 kW Idle / 0.88 kW Peak Brew' },
      { label: 'Throughput', value: 'Up to 65 Artisan Drinks / Hour' }
    ],
    sustainability:
      'Zero-spill dosing cuts coffee bean and plant-milk waste by 22%, while regenerative braking recovers kinetic energy on downward arm strokes.',
    getLiveMetrics: (engine) => {
      const app = engine.appliances.roboBarista;
      return [
        { label: 'Live Power', value: `${app.currentKw.toFixed(2)} kW`, accent: '#38bdf8' },
        { label: 'Activity', value: !app.enabled ? 'Offline' : app.activeTimer > 0 ? 'Brewing & Pouring Shot' : 'Calibrated Standby' },
        { label: 'Active Queue', value: engine.telemetry.activeOrderStatus }
      ];
    },
    actions: [
      { id: 'placeOrder', label: () => 'Trigger Brew & Pour Sequence' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.roboBarista.enabled ? 'Pause Robo-Barista' : 'Resume Robo-Barista') }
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
      '360° solid-state LIDAR hospitality robot with SLAM indoor mapping, shock-damped bamboo trays, and an expressive OLED face that glides silently to deliver orders to guests.',
    specs: [
      { label: 'Navigation', value: '360° LIDAR + Depth-Camera SLAM' },
      { label: 'Payload', value: '3 Cantilevered Trays (30 kg max)' },
      { label: 'Charging', value: 'Solar Inductive Floor Dock' },
      { label: 'Cruise Speed', value: '0.85 m/s Acoustic-Quiet Drive' }
    ],
    sustainability:
      'Powered 100% by rooftop solar energy via inductive docking, using less than 1.2 kWh for an entire 12-hour café shift.',
    getLiveMetrics: (engine) => {
      const app = engine.appliances.roboServer;
      return [
        { label: 'Power Draw', value: `${app.currentKw.toFixed(2)} kW`, accent: '#22d3ee' },
        { label: 'Navigation State', value: !app.enabled ? 'Docked (Off)' : app.activeTimer > 0 ? 'Delivering to Table' : 'Autonomous Patrol' },
        { label: 'Orders Delivered', value: `${engine.telemetry.ordersCompleted}` }
      ];
    },
    actions: [
      { id: 'dispatchRobot', label: () => 'Dispatch Delivery to Table' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.roboServer.enabled ? 'Dock & Power Off' : 'Wake Serving Robot') }
    ]
  },

  smart_espresso: {
    id: 'smart_espresso',
    name: 'Eco-Smart Induction Espresso Machine',
    category: 'Smart Appliances',
    badgeColor: '#a855f7',
    applianceKey: 'espresso',
    cameraPos: [0.3, 2.15, -0.35],
    targetPos: [0.2, 1.62, -2.35],
    summary:
      'Dual-group commercial espresso system using flash induction thermoblocks instead of continuously heated boilers, cutting standby energy consumption by 68%.',
    specs: [
      { label: 'Heating Tech', value: 'Instant PID Induction Thermoblock' },
      { label: 'Standby / Brew', value: '0.42 kW Idle / 2.35 kW Extraction' },
      { label: 'Water Recovery', value: 'Heat-Exchanger Pre-Heating' },
      { label: 'Pressure Profile', value: '9.0 Bar AI Adaptive Extraction' }
    ],
    sustainability:
      'Recovers waste steam heat to pre-warm incoming filtered water and automatically enters deep eco-sleep during low-traffic minutes.',
    getLiveMetrics: (engine) => {
      const app = engine.appliances.espresso;
      return [
        { label: 'Live Power', value: `${app.currentKw.toFixed(2)} kW`, accent: '#c084fc' },
        { label: 'Boiler Temp', value: app.enabled ? (app.activeTimer > 0 ? '93.2 °C (Extracting)' : '89.5 °C (Eco Ready)') : '24.0 °C (Off)' },
        { label: 'AI Eco-Mode', value: engine.ecoMode ? 'Active (-35% Standby)' : 'Standard' }
      ];
    },
    actions: [
      { id: 'placeOrder', label: () => 'Pull Test Espresso Shot' },
      { id: 'toggleAppliance', label: (e) => (e.appliances.espresso.enabled ? 'Turn Off Machine' : 'Turn On Machine') }
    ]
  },

  smart_fridge: {
    id: 'smart_fridge',
    name: 'Low-E Smart Display Chiller',
    category: 'Smart Appliances',
    badgeColor: '#60a5fa',
    applianceKey: 'fridge',
    cameraPos: [5.4, 1.95, 0.1],
    targetPos: [5.3, 0.95, -2.35],
    summary:
      'Triple-glazed low-emissivity bakery & cold-brew chiller using natural R290 propane refrigerant, variable-speed inverter compressor, and computer-vision freshness inventory tracking.',
    specs: [
      { label: 'Refrigerant', value: 'Natural R290 (Ultra-Low GWP 3)' },
      { label: 'Glazing', value: 'Argon-Filled Low-E Thermal Glass' },
      { label: 'Avg Power Draw', value: '0.62 kW Variable-Speed Drive' },
      { label: 'Internal Temp', value: '3.5 °C Precision Zone' }
    ],
    sustainability:
      'Uses 54% less energy than standard open-air café chillers and automatically pre-cools during peak solar surplus hours as thermal storage.',
    getLiveMetrics: (engine) => {
      const app = engine.appliances.fridge;
      return [
        { label: 'Compressor Power', value: `${app.currentKw.toFixed(2)} kW`, accent: '#60a5fa' },
        { label: 'Cabinet Temp', value: app.enabled ? '3.4 °C' : '16.8 °C (Off)' },
        { label: 'Thermal Mode', value: engine.telemetry.solarAcKw > 4.5 ? 'Solar Pre-Chill Active' : 'Normal Eco Hold' }
      ];
    },
    actions: [
      { id: 'toggleAppliance', label: (e) => (e.appliances.fridge.enabled ? 'Turn Off Chiller' : 'Turn On Chiller') }
    ]
  },

  cafe_architecture: {
    id: 'cafe_architecture',
    name: 'Biophilic CLT Timber Pavilion',
    category: 'Sustainable Architecture',
    badgeColor: '#84cc16',
    applianceKey: 'hvacLighting',
    cameraPos: [14.5, 6.2, 16.5],
    targetPos: [0.0, 2.3, 0.5],
    summary:
      'Net-zero Cross-Laminated Timber (CLT) café architecture with passive south pergola shading, triple-pane low-E curtain walls, sedum green roof perimeter, and circadian daylight-harvesting LEDs.',
    specs: [
      { label: 'Structure', value: 'Carbon-Sequestering FSC Glulam CLT' },
      { label: 'Daylighting', value: 'Automated Circadian Dimming LEDs' },
      { label: 'Thermal Envelope', value: 'Passive Pergola + R-38 Cool Roof' },
      { label: 'HVAC System', value: 'Heat-Recovery Variable Air Pump' }
    ],
    sustainability:
      'Timber structure sequesters ~28 tons of CO₂ compared to steel-and-concrete construction; passive pergola blocks high summer sun while admitting warm winter light.',
    getLiveMetrics: (engine) => {
      const app = engine.appliances.hvacLighting;
      return [
        { label: 'HVAC + Lighting Load', value: `${app.currentKw.toFixed(2)} kW`, accent: '#a3e635' },
        { label: 'Ambient Outdoor Temp', value: `${engine.telemetry.ambientTempC.toFixed(1)} °C` },
        { label: 'Daylight Harvest', value: engine.telemetry.sunElevationDeg > 8 ? 'Natural Daylight Active' : 'Warm Night LEDs On' }
      ];
    },
    actions: [
      { id: 'toggleAppliance', label: (e) => (e.appliances.hvacLighting.enabled ? 'Disable HVAC & Lights' : 'Enable HVAC & Lights') }
    ]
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
      'Closed-loop vertical hydroponic garden growing fresh mint, basil, and air-purifying botanicals on site using filtered espresso rinse water and solar-powered full-spectrum LED grow halos.',
    specs: [
      { label: 'Water Savings', value: '92% Less Water Than Soil Farming' },
      { label: 'Air Quality', value: 'Active VOC & CO₂ Bio-Filtration' },
      { label: 'Grow Lighting', value: '18W Full-Spectrum Solar LED Halo' },
      { label: 'Harvest', value: 'Zero-Mile Fresh Mint & Botanicals' }
    ],
    sustainability:
      'Turns café greywater condensate into zero-mile garnishes while naturally humidifying and purifying indoor air.',
    getLiveMetrics: (engine) => [
      { label: 'Indoor CO₂ Level', value: '435 ppm (Optimal)', accent: '#4ade80' },
      { label: 'Reservoir Moisture', value: '94% Closed-Loop' },
      { label: 'Grow Spectrum', value: engine.telemetry.sunElevationDeg < 15 ? 'Supplemental LED On' : 'Daylight Mode' }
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
      'Reclaimed white-oak café seating equipped with embedded solar-fed Qi wireless device chargers and occupancy micro-sensors that help the AI optimize HVAC airflow and robotic delivery routes.',
    specs: [
      { label: 'Material', value: 'Reclaimed White Oak + Recycled Wool' },
      { label: 'Guest Power', value: '15W Solar-Fed Qi Inductive Pad' },
      { label: 'Smart Sensing', value: 'Privacy-Safe Table Occupancy Ping' }
    ],
    sustainability:
      'Built from 100% reclaimed hardwood with zero-VOC plant oil finish and modular repairable joinery.',
    getLiveMetrics: (engine) => [
      { label: 'Qi Pad Status', value: 'Active (Solar DC-Bus)', accent: '#facc15' },
      { label: 'Serving Bot Queue', value: engine.telemetry.activeOrderStatus }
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
  'ai_kiosk',
  'smart_espresso',
  'robo_barista',
  'robo_server',
  'smart_fridge',
  'hydro_planter',
  'smart_table',
  'cafe_architecture'
];
