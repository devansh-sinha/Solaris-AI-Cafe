# Solaris AI Café — Cross-Platform 3D Sustainable Microgrid Simulation

An interactive, cross-platform 3D simulation of a net-zero AI-powered sustainable café built with **Blender 5.3** (Draco-compressed PBR GLB assets) and **Three.js + Vite**. Runs natively in modern desktop and mobile browsers via WebGL — no Blender, Node.js, or plugins required for visitors.

## Cross-Platform & Performance Features

- **Optimized Draco-Compressed 3D Assets (`public/models/*.glb` + `public/draco/`)**:
  - All 11 Blender 5.3 models use static mesh batching + Draco compression (**184 KB total** for all 11 3D models, down 83% from 1.1 MB, with dramatically reduced draw calls for smooth mobile WebGL).
  - Self-hosted local Draco WASM decoder (`public/draco/`) with zero external CDN dependencies.
- **Desktop & Mobile Touch Controls**:
  - **Desktop:** `WASD`/Arrows movement, `Q/E` vertical, `Shift` sprint, mouse drag orbit, scroll zoom, keys `1–5` presets, click to inspect.
  - **Mobile/Tablet:** Native 1-finger orbit, 2-finger pinch-zoom & pan, tap-to-inspect, responsive bottom-sheet component inspector, auto-collapsed dashboard bar, and an on-screen virtual touch joystick + altitude buttons.
- **Adaptive Graphics Quality (`src/scene/QualityManager.js`)**:
  - Auto-detects mobile/desktop hardware and dynamically adapts DPR, shadow map resolution, and energy-flow particle density based on live FPS (`Auto`, `High`, `Medium`, `Low`).

## Free Static Hosting Deployment

This project is pre-configured for zero-config free static hosting on **Vercel**, **Netlify**, or **GitHub Pages**:

- **Vercel** (`vercel.json`):
  ```bash
  npx vercel --prod
  ```
- **Netlify** (`netlify.toml`):
  ```bash
  npx netlify-cli deploy --prod --dir=dist
  ```
- **GitHub Pages** (`.github/workflows/deploy-pages.yml`):
  Push to a GitHub repository's `main` branch and enable **Settings → Pages → Source: GitHub Actions**.

## Local Development

```powershell
npm.cmd install
npm.cmd run dev       # Development server at http://127.0.0.1:5173
npm.cmd run build     # Production static bundle in dist/
```
