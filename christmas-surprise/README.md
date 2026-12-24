# A Little Christmas Surprise

A bespoke, romantic, luxury Christmas surprise website crafted with **HTML5, CSS3, and Vanilla JavaScript (ES6+)** — paired with the approved 10-slide interactive Canva keepsake deck.

## Live Deployed Site & Canva Keepsake Link
- **Live Website (GitHub Pages):** `https://wykernz.github.io/Animations/christmas-surprise/`
- **Preview Unlocked:** `https://wykernz.github.io/Animations/christmas-surprise/?unlock=1`
- **Shareable Public View Link (No sign-in required):** `https://canva.link/6rz24xzgtacsk21`
- **Edit Link:** `https://www.canva.com/d/T4RHNBe69GxutLB`
- **Design ID:** `DAHenbrJIz8`

The page features **one sealed crimson Christmas Ampao** inside the Santa Beagle keepsake card. It stays locked until **12:00 AM Midnight on Christmas Day (December 25, 00:00)**, ticking down live and automatically unlocking the moment midnight arrives.

To preview and test the unlocked unwrapping animation before midnight, append `?unlock=1` to the URL:
```text
https://wykernz.github.io/Animations/christmas-surprise/?unlock=1
```

To swap the link later, update `CANVA_LINK` at the very top of `js/script.js`:
```js
const CANVA_LINK = "https://canva.link/6rz24xzgtacsk21";
```

## Replacing the Background Music
Drop your licensed MP3 file at:
```text
assets/music/christmas-song.mp3
```
- Audio **never autoplays** before user interaction — it begins softly when the visitor clicks **Open Your Christmas Gift** or the floating player's Play button.
- If `christmas-song.mp3` is not yet added, the player gracefully falls back to a gentle built-in **Web Audio celesta music-box preview** with zero console errors.

## Running Locally
Because the project uses ES modules (`<script type="module">`) and fetches local Lottie JSON assets, serve the folder over HTTP:
```bash
cd christmas-surprise
npx serve .
```
Or with Python / Node:
```bash
python -m http.server 4173
```

## Animation Library Architecture (Single Responsibility)
| Library | Responsibility | Module |
| :--- | :--- | :--- |
| **GSAP + ScrollTrigger** | Opening gate choreography, master timeline, scroll reveals, gift unwrapping, button tactile press, desktop `quickTo` parallax | `js/script.js` |
| **tsParticles (v4 slim)** | Multi-depth falling snow & ambient champagne-gold stardust (plus lightweight canvas sparkle bursts on clicks) | `js/particles.js` |
| **Three.js** | Stylized glowing 3D Christmas tree with fairy lights, ornaments, star topper, pointer easing, and SVG fallback | `js/tree3d.js` |
| **Anime.js (v4)** | Fine-grained SVG ribbon, divider, and corner filigree stroke drawing via `svg.createDrawable()` | `js/ornaments.js` |
| **Lottie (`lottie-web`)** | Crisp vector holiday accents (bells, sparkles, winter star) with inline SVG fallbacks | `js/lottie-accents.js` |
| **Pure CSS** | Staggered fairy-light garland glow, gentle hanging ornament sway, visualizer bars, hover & focus micro-interactions | `css/style.css` |

## Accessibility & Performance
- Respects `prefers-reduced-motion: reduce` in both CSS and JS while keeping every message, gift reveal, music player, and Canva link functional.
- Pauses tsParticles, Three.js `requestAnimationFrame`, Lottie players, and GSAP's global timeline on `visibilitychange` when the tab is hidden.
- Caps Three.js pixel ratio (`1.5` on mobile, `2` on desktop) and reduces particle density on mobile viewports.
- Cleans up WebGL geometries, materials, renderers, listeners, and timers on `pagehide`.
