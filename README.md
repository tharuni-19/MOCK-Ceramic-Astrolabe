# Ice Library — Ceramic Astrolabe

An HTML5 Canvas 2D puzzle-action game where you guide autonomous library agents through a frozen, melting library to collect and deliver archive records before time runs out.

## Features
- **Responsive HiDPI Canvas**: Scales cleanly to any viewport while preserving `800x600` logical coordinates.
- **Two Complete Levels**:
  - **Level 1 — Frozen Archive**: Beginner layout with 1 moving agent (`Archivist`), 3 records, and 5 active signs (`8` sign pool).
  - **Level 2 — Melting Library**: Advanced layout with 3 moving agents (`Archivist`, `Scribe`, `Keeper`), narrow passages, moving ice blockers, faster disappearing pathways, 5 records, and 3 active signs (`6` sign pool).
- **Temporary Directional Sign System**: Place, rotate, and remove directional signs (`E / S / W / N`) with a limited sign pool to redirect agents around hazards.
- **Melting Floor Mechanics**: Ice tiles transition through `solid` → `cracking` → `melted` → `refreezing` with visual warning indicators.
- **Web Audio Music & SFX**: Synthesized ambient glacial music, ice-breaking sounds, and agent footsteps with **SFX** and **Music** toggles.

## Controls
- **Move**: `WASD` or Arrow Keys
- **Place / Rotate Sign**: Left-Click on open floor or an existing sign
- **Remove Sign**: Right-Click on a sign (refunds `+1` to the sign pool)
- **Pulse**: `Space` or Left-Click

## Running Locally
Serve the project with any static HTTP server:
```bash
python -m http.server 8080
```
Then open `http://localhost:8080` in your browser.
