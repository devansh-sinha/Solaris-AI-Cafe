# Solaris AI Café — Cross-Platform 3D Sustainable Microgrid Simulation

An interactive, cross-platform 3D simulation of a net-zero AI-powered sustainable café built with **Blender 5.3** (21 Draco-compressed PBR `.glb` models) and **Three.js + Vite**. Runs natively in modern desktop and mobile browsers via WebGL — no Blender, Node.js, or plugins required.

**Live Website:** https://devansh-sinha.github.io/Solaris-AI-Cafe/

## Café Electrical Load Datasheet (12 Appliances · 26.03 kWh/day)

Every appliance below is modeled in 3D inside the café, clickable for cinematic inspection, toggleable in the Live Energy Dashboard, and scheduled to match the exact daily consumption:

| Appliance | Qty | Power (W) | Hours/day | kWh/day |
|---|---:|---:|---:|---:|
| LED lights | 12 | 12 | 10 | 1.44 |
| Ceiling fans | 4 | 65 | 10 | 2.60 |
| Refrigerator | 1 | 180 | 24 | 1.73 |
| Espresso machine | 1 | 1,500 | 4 | 6.00 |
| Coffee grinder | 1 | 250 | 1 | 0.25 |
| Microwave | 1 | 1,200 | 0.5 | 0.60 |
| Sandwich griller | 1 | 1,500 | 2 | 3.00 |
| Blender | 1 | 500 | 0.5 | 0.25 |
| Water purifier | 1 | 40 | 6 | 0.24 |
| POS and router | 1 | 60 | 12 | 0.72 |
| Exhaust fan | 1 | 100 | 8 | 0.80 |
| Air conditioner | 1 | 1,500 | 8 | 8.40 |
| **Total** | **26 units** | — | — | **26.03** |

## Local Development

```powershell
npm.cmd install
npm.cmd run dev       # Dev server at http://127.0.0.1:5173
npm.cmd run build     # Production bundle in dist/
```
