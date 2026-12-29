# Assets Structure

Replace any file below using the **same filename** to customize characters, props, or effects without changing game logic.

| Folder | Description | Format |
|---|---|---|
| `faces/` | 4×4 expressive character face sheets (`roma.png`, `troakar.png`, `anekim.png`, `dasha.png`) | 1024×1024 RGBA PNG |
| `bodies/` | Vector character bodies & Phase 2 halo (`hero_*.svg`, `boss_lord.svg`, `boss_halo.svg`) | 512×512 SVG |
| `props/` | Cleaned transparent arena props sliced from the location demo sheet | RGBA PNG |
| `sprites/` | Combat sprites & HUD icons (`olivier.png`, `tangerine.png`, `mayo_glob.png`, fallback sprites) | RGBA PNG |
| `fx/` | Melee slash arc, radial glow particle, mayonnaise puddle decal | RGBA PNG |

Run `python scripts/process-sprites.py` to re-slice and clean files from `спрайты/`.
