# pip install pygame numpy pillow
"""Studio-grade animated ASCII Art New Year greeting built with Pygame, NumPy, and Pillow.

Controls:
    Left Click : Launch a custom ASCII firework toward the cursor
    SPACE      : Trigger a synchronized ASCII heart-firework grand finale
    R          : Replay the full 3-act choreographed reveal
    ESC        : Exit application
"""

from __future__ import annotations

import math
import os
import random
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np
import pygame
from PIL import Image, ImageDraw, ImageFont

# ---------------------------------------------------------------------------
# Configuration, ASCII Grid & Luxury Midnight Palette
# ---------------------------------------------------------------------------

WIDTH: int = 1280
HEIGHT: int = 720
FPS: int = 60

CELL_W: int = 10
CELL_H: int = 16
COLS: int = WIDTH // CELL_W          # 128 columns
ROWS: int = HEIGHT // CELL_H         # 45 rows
HORIZON_ROW: int = int(ROWS * 0.82)  # Row 36 (bottom 18% = rows 36..44)
WATER_ROWS: int = ROWS - HORIZON_ROW
HORIZON_Y: int = HORIZON_ROW * CELL_H

SKY_TOP: Tuple[int, int, int] = (4, 6, 18)              # #040612 Deep Obsidian
SKY_MID: Tuple[int, int, int] = (9, 15, 38)             # #090F26 Midnight Abyss
SKY_HORIZON: Tuple[int, int, int] = (14, 23, 54)        # #0E1736 Midnight Indigo

CHAMPAGNE_GOLD: Tuple[int, int, int] = (247, 220, 159)  # #F7DC9F
WARM_AMBER: Tuple[int, int, int] = (243, 166, 97)       # #F3A661
ROSE_GOLD: Tuple[int, int, int] = (242, 145, 163)       # #F291A3
CRIMSON_EMBER: Tuple[int, int, int] = (217, 78, 90)     # #D94E5A
IVORY_WHITE: Tuple[int, int, int] = (255, 248, 236)     # #FFF8EC
EMERALD_LEAF: Tuple[int, int, int] = (92, 198, 108)     # Botanical accent for 🌶️ & 🍓
WARM_GOLD_FACE: Tuple[int, int, int] = (252, 206, 108)  # Warm golden accent for 😘
BLUSH_PINK: Tuple[int, int, int] = (248, 134, 156)      # Soft cheek blush for 😘

LUXURY_HUES: Tuple[Tuple[int, int, int], ...] = (
    CHAMPAGNE_GOLD,
    WARM_AMBER,
    ROSE_GOLD,
    CRIMSON_EMBER,
    IVORY_WHITE,
)

PRIMARY_TITLE: str = "Happy New Year Babi"
SECONDARY_LINE: str = "I Love You Always siliberimuch"

GRAVITY: float = 155.0
MAX_PARTICLES: int = 4096

KIND_SPARK: int = 0
KIND_WILLOW: int = 1
KIND_STROBE: int = 2
KIND_HEART: int = 3
KIND_SMOKE: int = 4


# ---------------------------------------------------------------------------
# Motion Design: Easing & Spring Physics
# ---------------------------------------------------------------------------

def clamp(value: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if value < lo else (hi if value > hi else value)


def ease_out_expo(t: float) -> float:
    t = clamp(t)
    return 1.0 if t >= 1.0 else 1.0 - math.pow(2.0, -10.0 * t)


def ease_out_back(t: float, overshoot: float = 1.70158) -> float:
    t = clamp(t)
    c3 = overshoot + 1.0
    return 1.0 + c3 * math.pow(t - 1.0, 3) + overshoot * math.pow(t - 1.0, 2)


def ease_in_out_cubic(t: float) -> float:
    t = clamp(t)
    if t < 0.5:
        return 4.0 * t * t * t
    return 1.0 - math.pow(-2.0 * t + 2.0, 3) / 2.0


def lerp_rgb(
    a: Tuple[int, int, int], b: Tuple[int, int, int], t: float
) -> Tuple[int, int, int]:
    t = clamp(t)
    return (
        int(a[0] + (b[0] - a[0]) * t),
        int(a[1] + (b[1] - a[1]) * t),
        int(a[2] + (b[2] - a[2]) * t),
    )


def scale_rgb(c: Tuple[int, int, int], factor: float) -> Tuple[int, int, int]:
    f = clamp(factor, 0.0, 1.5)
    return (
        min(255, int(c[0] * f)),
        min(255, int(c[1] * f)),
        min(255, int(c[2] * f)),
    )


@dataclass
class DampedSpring:
    """Under-damped harmonic spring for playful organic UI motion."""

    position: float = 0.0
    velocity: float = 0.0
    target: float = 0.0
    stiffness: float = 215.0
    damping: float = 13.5

    def step(self, dt: float) -> float:
        force = -self.stiffness * (self.position - self.target)
        drag = -self.damping * self.velocity
        self.velocity += (force + drag) * dt
        self.position += self.velocity * dt
        return self.position

    def reset(self, position: float = 0.0, target: float = 0.0, velocity: float = 0.0) -> None:
        self.position = position
        self.target = target
        self.velocity = velocity


# ---------------------------------------------------------------------------
# High-FPS Monospace ASCII Grid & Pre-Baked Optical Bloom Renderer
# ---------------------------------------------------------------------------

class AsciiCanvas:
    """Character-cell framebuffer with cached monospace glyph atlas & additive glow."""

    MONO_FONT_CANDIDATES: Tuple[str, ...] = (
        "CascadiaMono.ttf",
        "JetBrainsMono-Regular.ttf",
        "Consolas.ttf",
        "consola.ttf",
        "DejaVuSansMono.ttf",
        "LiberationMono-Regular.ttf",
        "Menlo.ttc",
        "Courier New.ttf",
        "cour.ttf",
    )

    def __init__(self, cols: int = COLS, rows: int = ROWS) -> None:
        self.cols: int = cols
        self.rows: int = rows
        self.chars: List[List[str]] = [[" "] * cols for _ in range(rows)]
        self.colors: List[List[Tuple[int, int, int]]] = [[(0, 0, 0)] * cols for _ in range(rows)]
        self.glows: List[List[float]] = [[0.0] * cols for _ in range(rows)]
        self.priorities: List[List[int]] = [[0] * cols for _ in range(rows)]

        self.font_path: Optional[str] = self._find_mono_font()
        self.font: Optional[pygame.font.Font] = None
        self._glyph_cache: Dict[Tuple[str, Tuple[int, int, int]], pygame.Surface] = {}
        self._glow_sprites: Dict[Tuple[int, int, int], pygame.Surface] = {}

    @classmethod
    def _find_mono_font(cls) -> Optional[str]:
        search_dirs: List[Path] = [
            Path("C:/Windows/Fonts"),
            Path("/System/Library/Fonts"),
            Path("/Library/Fonts"),
            Path.home() / "Library/Fonts",
            Path("/usr/share/fonts"),
            Path("/usr/local/share/fonts"),
        ]
        wanted = {f.lower() for f in cls.MONO_FONT_CANDIDATES}
        for base in search_dirs:
            if not base.exists():
                continue
            for root, _dirs, files in os.walk(base):
                for f in files:
                    if f.lower() in wanted:
                        return str(Path(root) / f)
        for name in ("cascadiamono", "consolas", "dejavusansmono", "liberationmono", "couriernew"):
            matched = pygame.font.match_font(name)
            if matched and Path(matched).exists():
                return matched
        return None

    def init_pygame(self) -> None:
        if self.font_path:
            self.font = pygame.font.Font(self.font_path, 15)
        else:
            self.font = pygame.font.SysFont("consolas,dejavusansmono,monospace", 15)
        # Pre-bake subtle radial glow sprites for additive ASCII bloom
        for hue in (CHAMPAGNE_GOLD, WARM_AMBER, ROSE_GOLD, CRIMSON_EMBER, IVORY_WHITE):
            self._glow_sprites[hue] = self._bake_cell_glow(28, hue)

    @staticmethod
    def _bake_cell_glow(diameter: int, rgb: Tuple[int, int, int]) -> pygame.Surface:
        half = (diameter - 1) * 0.5
        yy, xx = np.mgrid[0:diameter, 0:diameter].astype(np.float32)
        r = np.hypot(xx - half, yy - half) / max(half, 1.0)
        falloff = np.exp(-3.8 * r * r) * 0.36 * (r <= 1.0)
        arr = np.zeros((diameter, diameter, 3), dtype=np.uint8)
        arr[:, :, 0] = np.clip(rgb[0] * falloff, 0, 255).astype(np.uint8)
        arr[:, :, 1] = np.clip(rgb[1] * falloff, 0, 255).astype(np.uint8)
        arr[:, :, 2] = np.clip(rgb[2] * falloff, 0, 255).astype(np.uint8)
        surf = pygame.surfarray.make_surface(np.transpose(arr, (1, 0, 2)))
        return surf.convert() if pygame.display.get_surface() is not None else surf

    def clear(self) -> None:
        for r in range(self.rows):
            row_c = self.chars[r]
            row_p = self.priorities[r]
            row_g = self.glows[r]
            for c in range(self.cols):
                row_c[c] = " "
                row_p[c] = 0
                row_g[c] = 0.0

    def plot(
        self,
        col: int,
        row: int,
        char: str,
        color: Tuple[int, int, int],
        priority: int = 1,
        glow: float = 0.0,
    ) -> None:
        if 0 <= col < self.cols and 0 <= row < self.rows and char != " ":
            if priority >= self.priorities[row][col]:
                self.chars[row][col] = char
                self.colors[row][col] = color
                self.priorities[row][col] = priority
                if glow > self.glows[row][col]:
                    self.glows[row][col] = glow

    def write_text(
        self,
        col: int,
        row: int,
        text: str,
        color: Tuple[int, int, int],
        priority: int = 10,
        glow: float = 0.0,
    ) -> None:
        for idx, ch in enumerate(text):
            if ch != " ":
                self.plot(col + idx, row, ch, color, priority=priority, glow=glow)

    def _get_glyph(self, ch: str, color: Tuple[int, int, int]) -> pygame.Surface:
        # Quantize color to 8-step buckets for tiny cache footprint & 60 FPS speed
        qcol = (color[0] & 0xF8, color[1] & 0xF8, color[2] & 0xF8)
        key = (ch, qcol)
        surf = self._glyph_cache.get(key)
        if surf is None:
            assert self.font is not None
            surf = self.font.render(ch, True, qcol)
            if pygame.display.get_surface() is not None:
                surf = surf.convert_alpha()
            if len(self._glyph_cache) > 6000:
                self._glyph_cache.clear()
            self._glyph_cache[key] = surf
        return surf

    def _nearest_glow(self, color: Tuple[int, int, int]) -> pygame.Surface:
        best_hue = CHAMPAGNE_GOLD
        best_d = 10**9
        for hue in self._glow_sprites:
            d = (color[0] - hue[0]) ** 2 + (color[1] - hue[1]) ** 2 + (color[2] - hue[2]) ** 2
            if d < best_d:
                best_d = d
                best_hue = hue
        return self._glow_sprites[best_hue]

    def flush(self, surface: pygame.Surface) -> None:
        """Blit all active ASCII cells and subtle additive optical bloom to Pygame screen."""
        blit = surface.blit
        add_flag = pygame.BLEND_RGB_ADD

        for r in range(self.rows):
            row_c = self.chars[r]
            row_col = self.colors[r]
            row_g = self.glows[r]
            py = r * CELL_H
            for c in range(self.cols):
                ch = row_c[c]
                if ch == " ":
                    continue
                px = c * CELL_W
                col = row_col[c]
                if row_g[c] > 0.35 and self._glow_sprites:
                    gsurf = self._nearest_glow(col)
                    blit(gsurf, (px - 9, py - 6), special_flags=add_flag)
                glyph = self._get_glyph(ch, col)
                blit(glyph, (px, py))


# ---------------------------------------------------------------------------
# Handcrafted Multi-Color ASCII Icon Renderer (🌶️, 🍓, 😘)
# ---------------------------------------------------------------------------

@dataclass
class AsciiSprite:
    """Multi-color ASCII art sprite with per-character color palette mapping."""

    rows: Tuple[str, ...]
    palette: Dict[str, Tuple[int, int, int]]

    @property
    def width(self) -> int:
        return max((len(r) for r in self.rows), default=0)

    @property
    def height(self) -> int:
        return len(self.rows)


class IconRenderer:
    """Provides handcrafted, vibrant multi-color ASCII art icons for 🌶️, 🍓, and 😘."""

    def build_icons(self) -> Dict[str, AsciiSprite]:
        # 1. Jalapeño / Chili Pepper (🌶️): emerald stem & calyx + glossy crimson body
        jalapeno = AsciiSprite(
            rows=(
                "     ,~^  ",
                "    (v#/) ",
                "   /#*@/  ",
                "  /##%/   ",
                " ,##/     ",
                "`~'       ",
            ),
            palette={
                "~": EMERALD_LEAF,
                "^": EMERALD_LEAF,
                "v": EMERALD_LEAF,
                ",": (205, 58, 72),
                "`": (182, 42, 58),
                "'": (182, 42, 58),
                "*": IVORY_WHITE,
                "@": (255, 138, 128),
                "#": CRIMSON_EMBER,
                "%": (235, 92, 98),
                "/": (196, 48, 66),
                "(": EMERALD_LEAF,
                ")": EMERALD_LEAF,
            },
        )

        # 2. Strawberry (🍓): lush green calyx + plump ruby berry with champagne seeds
        strawberry = AsciiSprite(
            rows=(
                "   \\|/    ",
                "  ~vWv~   ",
                " /#:.:#\\  ",
                "|#.:#:.#| ",
                " \\#.:.#/  ",
                "   \\#/    ",
            ),
            palette={
                "\\": EMERALD_LEAF,
                "|": EMERALD_LEAF,
                "/": EMERALD_LEAF,
                "~": EMERALD_LEAF,
                "v": EMERALD_LEAF,
                "W": (126, 224, 138),
                "#": (232, 58, 86),
                ".": CHAMPAGNE_GOLD,
                ":": IVORY_WHITE,
            },
        )

        # Override berry border slashes on rows 2..5 via dedicated symbols for crisp silhouette
        strawberry = AsciiSprite(
            rows=(
                "   \\|/    ",
                "  ~vWv~   ",
                " (#:.:#)  ",
                " [#.:.#]  ",
                "  (#:#)   ",
                "   `v'    ",
            ),
            palette={
                "\\": EMERALD_LEAF,
                "|": EMERALD_LEAF,
                "/": EMERALD_LEAF,
                "~": EMERALD_LEAF,
                "v": (122, 218, 134),
                "W": (122, 218, 134),
                "(": (208, 46, 74),
                ")": (208, 46, 74),
                "[": (208, 46, 74),
                "]": (208, 46, 74),
                "`": (186, 36, 62),
                "'": (186, 36, 62),
                "#": (236, 64, 92),
                ".": CHAMPAGNE_GOLD,
                ":": IVORY_WHITE,
            },
        )

        # 3. Kissing Face with Heart (😘): golden sphere, winking eye, '3' kiss, floating <3
        kiss = AsciiSprite(
            rows=(
                "  .----.  ",
                " / o  ~ \\ ",
                "| \"  3  |<3",
                " \\ `..' / ",
                "  `----'  ",
            ),
            palette={
                ".": WARM_GOLD_FACE,
                "-": WARM_GOLD_FACE,
                "/": WARM_GOLD_FACE,
                "\\": WARM_GOLD_FACE,
                "|": WARM_GOLD_FACE,
                "`": WARM_GOLD_FACE,
                "'": WARM_GOLD_FACE,
                "o": IVORY_WHITE,
                "~": CHAMPAGNE_GOLD,
                "\"": BLUSH_PINK,
                "3": ROSE_GOLD,
                "<": (244, 72, 108),
            },
        )
        return {"jalapeno": jalapeno, "strawberry": strawberry, "kiss": kiss}

    @staticmethod
    def draw_sprite(
        canvas: AsciiCanvas,
        sprite: AsciiSprite,
        center_col: float,
        center_row: float,
        brightness: float = 1.0,
        priority: int = 12,
    ) -> None:
        left = int(round(center_col - sprite.width * 0.5))
        top = int(round(center_row - sprite.height * 0.5))
        for r_idx, line in enumerate(sprite.rows):
            for c_idx, ch in enumerate(line):
                if ch == " ":
                    continue
                # Make the '3' inside '<3' crimson heart, while face '3' stays rose-gold
                if ch == "3" and c_idx > 0 and line[c_idx - 1] == "<":
                    base_col = (244, 72, 108)
                    glow = 0.85 * brightness
                elif ch == "<":
                    base_col = (244, 72, 108)
                    glow = 0.85 * brightness
                else:
                    base_col = sprite.palette.get(ch, CHAMPAGNE_GOLD)
                    glow = 0.45 * brightness if ch in ("*", ":", "<") else 0.0
                canvas.plot(
                    left + c_idx,
                    top + r_idx,
                    ch,
                    scale_rgb(base_col, brightness),
                    priority=priority,
                    glow=glow,
                )


# ---------------------------------------------------------------------------
# Vectorized High-FPS Particle Pool Mapped to ASCII Thermal Ramps
# ---------------------------------------------------------------------------

class ParticlePool:
    """Structure-of-Arrays (SoA) NumPy particle engine rendered as glowing ASCII glyphs."""

    HEAT_BINS: int = 12
    SPARK_RAMP: str = ".:;-~+o*%#@"
    WILLOW_RAMP: str = ".,:;!|*"
    HEART_RAMP: str = ".:+o*#@"

    def __init__(self, capacity: int = MAX_PARTICLES) -> None:
        self.capacity: int = capacity
        self.x = np.zeros(capacity, dtype=np.float32)
        self.y = np.zeros(capacity, dtype=np.float32)
        self.prev_x = np.zeros(capacity, dtype=np.float32)
        self.prev_y = np.zeros(capacity, dtype=np.float32)
        self.vx = np.zeros(capacity, dtype=np.float32)
        self.vy = np.zeros(capacity, dtype=np.float32)
        self.age = np.zeros(capacity, dtype=np.float32)
        self.lifetime = np.ones(capacity, dtype=np.float32)
        self.drag = np.zeros(capacity, dtype=np.float32)
        self.gravity_scale = np.ones(capacity, dtype=np.float32)
        self.size = np.ones(capacity, dtype=np.float32)
        self.hue_idx = np.zeros(capacity, dtype=np.int32)
        self.kind = np.zeros(capacity, dtype=np.int32)
        self.strobe_phase = np.zeros(capacity, dtype=np.float32)
        self.strobe_freq = np.zeros(capacity, dtype=np.float32)
        self.active = np.zeros(capacity, dtype=bool)
        self._cursor: int = 0
        self.thermal_lut: np.ndarray = self._build_thermal_lut()

    def _build_thermal_lut(self) -> np.ndarray:
        lut = np.zeros((len(LUXURY_HUES), self.HEAT_BINS, 3), dtype=np.uint8)
        white_hot = np.array([255.0, 250.0, 238.0], dtype=np.float32)
        ember_deep = np.array([188.0, 52.0, 42.0], dtype=np.float32)
        for h_idx, hue in enumerate(LUXURY_HUES):
            primary = np.array(hue, dtype=np.float32)
            for b in range(self.HEAT_BINS):
                heat = (b + 0.5) / self.HEAT_BINS
                if heat > 0.74:
                    u = (heat - 0.74) / 0.26
                    rgb = primary * (1.0 - u) + white_hot * u
                elif heat > 0.28:
                    u = (heat - 0.28) / 0.46
                    rgb = ember_deep * (1.0 - u) + primary * u
                else:
                    u = heat / 0.28
                    rgb = ember_deep * (u ** 1.1)
                intensity = min(1.0, math.pow(heat, 0.65) * 1.12)
                lut[h_idx, b] = np.clip(rgb * intensity, 0, 255).astype(np.uint8)
        return lut

    def clear(self) -> None:
        self.active[:] = False
        self._cursor = 0

    def spawn_batch(
        self,
        x: np.ndarray,
        y: np.ndarray,
        vx: np.ndarray,
        vy: np.ndarray,
        lifetime: np.ndarray,
        drag: np.ndarray,
        gravity_scale: np.ndarray,
        size: np.ndarray,
        hue_idx: np.ndarray,
        kind: int = KIND_SPARK,
        strobe_freq: Optional[np.ndarray] = None,
    ) -> None:
        n = len(x)
        if n == 0:
            return
        indices = (np.arange(n) + self._cursor) % self.capacity
        self._cursor = int((self._cursor + n) % self.capacity)

        self.x[indices] = x
        self.y[indices] = y
        self.prev_x[indices] = x
        self.prev_y[indices] = y
        self.vx[indices] = vx
        self.vy[indices] = vy
        self.age[indices] = 0.0
        self.lifetime[indices] = np.maximum(lifetime, 0.05)
        self.drag[indices] = drag
        self.gravity_scale[indices] = gravity_scale
        self.size[indices] = size
        self.hue_idx[indices] = hue_idx
        self.kind[indices] = kind
        self.strobe_phase[indices] = np.random.uniform(0.0, math.tau, size=n).astype(np.float32)
        self.strobe_freq[indices] = strobe_freq if strobe_freq is not None else 0.0
        self.active[indices] = True

    def update(self, dt: float, wind_x: float) -> Tuple[np.ndarray, np.ndarray]:
        idx = np.flatnonzero(self.active)
        if idx.size == 0:
            empty = np.empty(0, dtype=np.float32)
            return empty, empty

        age = self.age[idx] + dt
        alive = age < self.lifetime[idx]
        if not np.all(alive):
            self.active[idx[~alive]] = False
            idx = idx[alive]
            if idx.size == 0:
                empty = np.empty(0, dtype=np.float32)
                return empty, empty
            age = age[alive]

        self.age[idx] = age
        self.prev_x[idx] = self.x[idx]
        self.prev_y[idx] = self.y[idx]

        vx = self.vx[idx]
        vy = self.vy[idx]
        drag = self.drag[idx]

        speed = np.hypot(vx, vy)
        drag_factor = np.clip(1.0 - (drag * 0.011 * speed + drag * 0.85) * dt, 0.25, 1.0)
        vx = vx * drag_factor + wind_x * dt
        vy = vy * drag_factor + (GRAVITY * self.gravity_scale[idx]) * dt

        x_new = self.x[idx] + vx * dt
        y_new = self.y[idx] + vy * dt

        above_water = y_new < HORIZON_Y - 2
        if not np.all(above_water):
            self.active[idx[~above_water]] = False
            idx = idx[above_water]
            x_new = x_new[above_water]
            y_new = y_new[above_water]
            vx = vx[above_water]
            vy = vy[above_water]

        self.x[idx] = x_new
        self.y[idx] = y_new
        self.vx[idx] = vx
        self.vy[idx] = vy

        strobe_mask = (self.kind[idx] == KIND_STROBE) & (self.age[idx] > self.lifetime[idx] * 0.45)
        if np.any(strobe_mask):
            s_idx = idx[strobe_mask]
            roll = np.random.random(s_idx.size) < (dt * 2.1)
            if np.any(roll):
                pop_idx = s_idx[roll]
                return self.x[pop_idx], self.y[pop_idx]

        empty = np.empty(0, dtype=np.float32)
        return empty, empty

    @property
    def active_count(self) -> int:
        return int(np.count_nonzero(self.active))

    def render_to_ascii(self, canvas: AsciiCanvas, elapsed: float) -> None:
        """Project active particles & tapering spark ribbons onto the ASCII grid."""
        idx = np.flatnonzero(self.active)
        if idx.size == 0:
            return

        xs = self.x[idx]
        ys = self.y[idx]
        pxs = self.prev_x[idx]
        pys = self.prev_y[idx]
        heats = np.clip(1.0 - self.age[idx] / self.lifetime[idx], 0.0, 0.999)
        bins = (heats * self.HEAT_BINS).astype(np.int32)
        hues = self.hue_idx[idx]
        kinds = self.kind[idx]
        s_phases = self.strobe_phase[idx]
        s_freqs = self.strobe_freq[idx]
        lut = self.thermal_lut

        for i in range(idx.size):
            col = int(xs[i] // CELL_W)
            row = int(ys[i] // CELL_H)
            if col < 0 or col >= COLS or row < 0 or row >= HORIZON_ROW:
                continue

            k = int(kinds[i])
            if k == KIND_SMOKE:
                canvas.plot(col, row, ":", (72, 76, 108), priority=2, glow=0.0)
                continue

            if k == KIND_STROBE:
                if math.sin(elapsed * float(s_freqs[i]) + float(s_phases[i])) < -0.15:
                    continue

            b = int(bins[i])
            h = int(hues[i])
            rgb = (int(lut[h, b, 0]), int(lut[h, b, 1]), int(lut[h, b, 2]))
            heat = float(heats[i])

            if k == KIND_WILLOW:
                ch = self.WILLOW_RAMP[min(len(self.WILLOW_RAMP) - 1, int(heat * len(self.WILLOW_RAMP)))]
            elif k == KIND_HEART:
                ch = self.HEART_RAMP[min(len(self.HEART_RAMP) - 1, int(heat * len(self.HEART_RAMP)))]
            else:
                ch = self.SPARK_RAMP[min(len(self.SPARK_RAMP) - 1, int(heat * len(self.SPARK_RAMP)))]

            canvas.plot(col, row, ch, rgb, priority=5 + (b // 3), glow=heat if b >= 6 else 0.0)

            # Tapering ASCII trail ghost one cell behind fast moving sparks
            pcol = int(pxs[i] // CELL_W)
            prow = int(pys[i] // CELL_H)
            if (pcol != col or prow != row) and 0 <= pcol < COLS and 0 <= prow < HORIZON_ROW:
                trail_ch = "|" if k == KIND_WILLOW else (":" if heat > 0.5 else ".")
                canvas.plot(pcol, prow, trail_ch, scale_rgb(rgb, 0.58), priority=4, glow=0.0)


# ---------------------------------------------------------------------------
# Ballistic Firework System (4 Procedural Archetypes)
# ---------------------------------------------------------------------------

@dataclass
class Rocket:
    x: float
    y: float
    vx: float
    vy: float
    target_y: float
    archetype: str
    primary_hue: int
    secondary_hue: int
    age: float = 0.0
    max_age: float = 1.4
    trail_accum: float = 0.0
    scale: float = 1.0


class FireworkSystem:
    """Manages ballistic ASCII rockets and 4 procedural firework archetypes."""

    def __init__(self, pool: ParticlePool) -> None:
        self.pool: ParticlePool = pool
        self.rockets: List[Rocket] = []
        self.wind_x: float = 4.5
        self._ambient_timer: float = 1.6

    def clear(self) -> None:
        self.rockets.clear()
        self._ambient_timer = 1.6

    def launch_rocket(
        self,
        start_x: float,
        target_x: float,
        target_y: float,
        archetype: str,
        primary_hue: int,
        secondary_hue: Optional[int] = None,
        flight_time: float = 1.0,
        scale: float = 1.0,
    ) -> None:
        start_y = float(HORIZON_Y - CELL_H)
        t = max(0.55, flight_time)
        vx = (target_x - start_x - 0.5 * self.wind_x * t * t) / t
        vy = (target_y - start_y - 0.5 * GRAVITY * 0.72 * t * t) / t
        self.rockets.append(
            Rocket(
                x=start_x,
                y=start_y,
                vx=vx,
                vy=vy,
                target_y=target_y,
                archetype=archetype,
                primary_hue=primary_hue,
                secondary_hue=primary_hue if secondary_hue is None else secondary_hue,
                max_age=t,
                scale=scale,
            )
        )

    def launch_toward(self, target_x: float, target_y: float) -> None:
        clamped_y = clamp(target_y, 70.0, HORIZON_Y - 80.0)
        start_x = clamp(target_x + random.uniform(-100.0, 100.0), 100.0, WIDTH - 100.0)
        archetype = random.choices(
            ["chrysanthemum", "willow", "strobe", "heart"],
            weights=[0.35, 0.28, 0.22, 0.15],
        )[0]
        if archetype == "heart":
            p_h, s_h = 2, 0
        elif archetype == "willow":
            p_h, s_h = 0, 1
        else:
            p_h = random.choice([0, 1, 2, 3])
            s_h = random.choice([0, 4])
        self.launch_rocket(start_x, target_x, clamped_y, archetype, p_h, s_h, flight_time=0.85, scale=1.05)

    def launch_heart_finale(self) -> None:
        self.launch_rocket(WIDTH * 0.50, WIDTH * 0.50, HEIGHT * 0.26, "heart", 2, 0, flight_time=0.92, scale=1.22)
        self.launch_rocket(WIDTH * 0.24, WIDTH * 0.22, HEIGHT * 0.32, "heart", 0, 2, flight_time=1.06, scale=0.92)
        self.launch_rocket(WIDTH * 0.76, WIDTH * 0.78, HEIGHT * 0.32, "heart", 3, 0, flight_time=1.06, scale=0.92)
        self.launch_rocket(WIDTH * 0.13, WIDTH * 0.14, HEIGHT * 0.22, "willow", 0, 1, flight_time=1.18, scale=1.0)
        self.launch_rocket(WIDTH * 0.87, WIDTH * 0.86, HEIGHT * 0.22, "willow", 0, 1, flight_time=1.18, scale=1.0)

    def burst_chrysanthemum(self, cx: float, cy: float, primary_hue: int, secondary_hue: int, scale: float = 1.0) -> None:
        count = int(175 * scale)
        i = np.arange(count, dtype=np.float32) + 0.5
        phi = np.arccos(1.0 - 2.0 * i / count)
        theta = math.pi * (1.0 + math.sqrt(5.0)) * i
        speed = np.random.uniform(160.0, 215.0, size=count).astype(np.float32) * scale

        self.pool.spawn_batch(
            np.full(count, cx, dtype=np.float32),
            np.full(count, cy, dtype=np.float32),
            np.sin(phi) * np.cos(theta) * speed,
            np.cos(phi) * speed,
            np.random.uniform(1.3, 2.0, size=count).astype(np.float32),
            np.random.uniform(1.15, 1.5, size=count).astype(np.float32),
            np.full(count, 0.80, dtype=np.float32),
            np.ones(count, dtype=np.float32),
            np.where(np.random.random(count) < 0.72, primary_hue, secondary_hue).astype(np.int32),
            kind=KIND_SPARK,
        )

    def burst_willow(self, cx: float, cy: float, primary_hue: int = 0, secondary_hue: int = 1, scale: float = 1.0) -> None:
        count = int(135 * scale)
        ang = np.random.uniform(0.0, math.tau, size=count).astype(np.float32)
        spd = np.random.uniform(95.0, 180.0, size=count).astype(np.float32) * scale
        self.pool.spawn_batch(
            np.full(count, cx, dtype=np.float32),
            np.full(count, cy, dtype=np.float32),
            np.cos(ang) * spd,
            np.sin(ang) * spd * 0.85 - 20.0,
            np.random.uniform(2.3, 3.2, size=count).astype(np.float32),
            np.random.uniform(0.55, 0.78, size=count).astype(np.float32),
            np.random.uniform(1.05, 1.25, size=count).astype(np.float32),
            np.ones(count, dtype=np.float32),
            np.where(np.random.random(count) < 0.7, primary_hue, secondary_hue).astype(np.int32),
            kind=KIND_WILLOW,
        )

    def burst_crackle_strobe(self, cx: float, cy: float, primary_hue: int, secondary_hue: int, scale: float = 1.0) -> None:
        count = int(145 * scale)
        ang = np.random.uniform(0.0, math.tau, size=count).astype(np.float32)
        spd = np.random.uniform(80.0, 200.0, size=count).astype(np.float32) * scale
        self.pool.spawn_batch(
            np.full(count, cx, dtype=np.float32),
            np.full(count, cy, dtype=np.float32),
            np.cos(ang) * spd,
            np.sin(ang) * spd,
            np.random.uniform(1.6, 2.4, size=count).astype(np.float32),
            np.random.uniform(1.3, 1.7, size=count).astype(np.float32),
            np.full(count, 0.76, dtype=np.float32),
            np.ones(count, dtype=np.float32),
            np.where(np.random.random(count) < 0.65, primary_hue, secondary_hue).astype(np.int32),
            kind=KIND_STROBE,
            strobe_freq=np.random.uniform(16.0, 26.0, size=count).astype(np.float32),
        )

    def burst_heart(self, cx: float, cy: float, primary_hue: int = 2, secondary_hue: int = 0, scale: float = 1.0) -> None:
        """Parametric Heart Burst: x = 16 sin^3(t), y = -(13 cos(t) - 5 cos(2t) - 2 cos(3t) - cos(4t))."""
        outer_n = int(120 * scale)
        t = np.linspace(0.0, math.tau, outer_n, endpoint=False, dtype=np.float32)
        hx = 16.0 * np.power(np.sin(t), 3)
        hy = -(13.0 * np.cos(t) - 5.0 * np.cos(2.0 * t) - 2.0 * np.cos(3.0 * t) - np.cos(4.0 * t))
        vel_scale = 11.4 * scale

        self.pool.spawn_batch(
            np.full(outer_n, cx, dtype=np.float32),
            np.full(outer_n, cy, dtype=np.float32),
            hx * vel_scale,
            hy * vel_scale,
            np.random.uniform(2.0, 2.7, size=outer_n).astype(np.float32),
            np.full(outer_n, 1.45, dtype=np.float32),
            np.full(outer_n, 0.34, dtype=np.float32),
            np.ones(outer_n, dtype=np.float32),
            np.full(outer_n, primary_hue, dtype=np.int32),
            kind=KIND_HEART,
        )

        inner_n = int(64 * scale)
        t2 = np.linspace(0.0, math.tau, inner_n, endpoint=False, dtype=np.float32)
        hx2 = 16.0 * np.power(np.sin(t2), 3)
        hy2 = -(13.0 * np.cos(t2) - 5.0 * np.cos(2.0 * t2) - 2.0 * np.cos(3.0 * t2) - np.cos(4.0 * t2))
        self.pool.spawn_batch(
            np.full(inner_n, cx, dtype=np.float32),
            np.full(inner_n, cy, dtype=np.float32),
            hx2 * (7.4 * scale),
            hy2 * (7.4 * scale),
            np.random.uniform(1.65, 2.25, size=inner_n).astype(np.float32),
            np.full(inner_n, 1.55, dtype=np.float32),
            np.full(inner_n, 0.30, dtype=np.float32),
            np.ones(inner_n, dtype=np.float32),
            np.full(inner_n, secondary_hue, dtype=np.int32),
            kind=KIND_STROBE,
            strobe_freq=np.random.uniform(14.0, 22.0, size=inner_n).astype(np.float32),
        )

    def _spawn_micro_crackles(self, xs: np.ndarray, ys: np.ndarray) -> None:
        per_pop = 3
        total = xs.size * per_pop
        ang = np.random.uniform(0.0, math.tau, size=total).astype(np.float32)
        spd = np.random.uniform(22.0, 56.0, size=total).astype(np.float32)
        self.pool.spawn_batch(
            np.repeat(xs, per_pop),
            np.repeat(ys, per_pop),
            np.cos(ang) * spd,
            np.sin(ang) * spd,
            np.random.uniform(0.22, 0.40, size=total).astype(np.float32),
            np.full(total, 1.8, dtype=np.float32),
            np.full(total, 0.4, dtype=np.float32),
            np.ones(total, dtype=np.float32),
            np.full(total, 4, dtype=np.int32),
            kind=KIND_SPARK,
        )

    def _detonate(self, r: Rocket) -> None:
        if r.archetype == "chrysanthemum":
            self.burst_chrysanthemum(r.x, r.y, r.primary_hue, r.secondary_hue, r.scale)
        elif r.archetype == "willow":
            self.burst_willow(r.x, r.y, r.primary_hue, r.secondary_hue, r.scale)
        elif r.archetype == "strobe":
            self.burst_crackle_strobe(r.x, r.y, r.primary_hue, r.secondary_hue, r.scale)
        elif r.archetype == "heart":
            self.burst_heart(r.x, r.y, r.primary_hue, r.secondary_hue, r.scale)

    def update(self, dt: float, elapsed: float, allow_ambient: bool) -> None:
        self.wind_x = math.sin(elapsed * 0.32) * 8.5 + math.cos(elapsed * 0.17) * 4.0

        remaining: List[Rocket] = []
        for r in self.rockets:
            r.age += dt
            r.vx += self.wind_x * dt
            r.vy += GRAVITY * 0.72 * dt
            r.x += r.vx * dt
            r.y += r.vy * dt

            r.trail_accum += dt
            if r.trail_accum >= 0.018:
                r.trail_accum = 0.0
                self.pool.spawn_batch(
                    np.array([r.x], dtype=np.float32),
                    np.array([r.y], dtype=np.float32),
                    np.array([-r.vx * 0.06 + random.uniform(-10, 10)], dtype=np.float32),
                    np.array([-r.vy * 0.06 + random.uniform(-8, 8)], dtype=np.float32),
                    np.array([random.uniform(0.32, 0.55)], dtype=np.float32),
                    np.array([1.7], dtype=np.float32),
                    np.array([0.40], dtype=np.float32),
                    np.array([1.0], dtype=np.float32),
                    np.array([0], dtype=np.int32),
                    kind=KIND_SPARK,
                )
                if random.random() < 0.35:
                    self.pool.spawn_batch(
                        np.array([r.x], dtype=np.float32),
                        np.array([r.y], dtype=np.float32),
                        np.array([self.wind_x * 0.4], dtype=np.float32),
                        np.array([6.0], dtype=np.float32),
                        np.array([0.55], dtype=np.float32),
                        np.array([1.8], dtype=np.float32),
                        np.array([0.0], dtype=np.float32),
                        np.array([1.0], dtype=np.float32),
                        np.array([0], dtype=np.int32),
                        kind=KIND_SMOKE,
                    )

            if r.age >= r.max_age or r.y <= r.target_y:
                self._detonate(r)
            else:
                remaining.append(r)
        self.rockets = remaining

        pop_x, pop_y = self.pool.update(dt, self.wind_x)
        if pop_x.size > 0:
            self._spawn_micro_crackles(pop_x, pop_y)

        if allow_ambient:
            self._ambient_timer -= dt
            if self._ambient_timer <= 0.0:
                self._ambient_timer = random.uniform(1.3, 2.3)
                tx = random.uniform(WIDTH * 0.10, WIDTH * 0.90)
                ty = random.uniform(HEIGHT * 0.12, HEIGHT * 0.38)
                sx = clamp(tx + random.uniform(-90.0, 90.0), 90.0, WIDTH - 90.0)
                archetype = random.choices(
                    ["chrysanthemum", "willow", "strobe", "heart"],
                    weights=[0.36, 0.30, 0.22, 0.12],
                )[0]
                p_h, s_h = (2, 0) if archetype == "heart" else ((0, 1) if archetype == "willow" else (random.choice([0, 1, 2, 3]), 0))
                self.launch_rocket(sx, tx, ty, archetype, p_h, s_h, flight_time=random.uniform(0.85, 1.18))

    def render_to_ascii(self, canvas: AsciiCanvas, elapsed: float) -> None:
        for r in self.rockets:
            col = int(r.x // CELL_W)
            row = int(r.y // CELL_H)
            canvas.plot(col, row, "^", IVORY_WHITE, priority=9, glow=1.0)
            canvas.plot(col, row + 1, "|", CHAMPAGNE_GOLD, priority=8, glow=0.6)
        self.pool.render_to_ascii(canvas, elapsed)


# ---------------------------------------------------------------------------
# Shimmering Real-Time ASCII Water Reflection (Bottom 18%)
# ---------------------------------------------------------------------------

class WaterReflection:
    """Mirrors the ASCII sky & fireworks into shimmering horizontal sine-wave water rows."""

    RIPPLE_CHARS: str = "~-=.:"

    def __init__(self, horizon_row: int = HORIZON_ROW, rows: int = ROWS, cols: int = COLS) -> None:
        self.horizon_row: int = horizon_row
        self.rows: int = rows
        self.cols: int = cols
        self.water_rows: int = rows - horizon_row

    def render_to_ascii(self, canvas: AsciiCanvas, elapsed: float) -> None:
        # Horizon shoreline shimmer line
        for c in range(self.cols):
            wave_k = 0.5 + 0.5 * math.sin(c * 0.22 - elapsed * 2.4)
            shimmer_ch = "=" if wave_k > 0.72 else ("-" if wave_k > 0.32 else "~")
            col = lerp_rgb((24, 38, 76), CHAMPAGNE_GOLD, 0.18 + 0.22 * wave_k)
            canvas.plot(c, self.horizon_row, shimmer_ch, col, priority=8, glow=0.0)

        # Mirror sky rows above horizon into water rows below with sine-wave horizontal distortion
        for dr in range(1, self.water_rows):
            water_r = self.horizon_row + dr
            # Compress vertical reflection slightly (2 sky rows per water row)
            src_r = self.horizon_row - 1 - dr * 2
            depth_fade = 1.0 - (dr / max(self.water_rows, 1)) * 0.72
            shift = int(round(math.sin(dr * 1.15 - elapsed * 3.1) * (1.2 + dr * 0.35)))

            for c in range(self.cols):
                ref_drawn = False
                if 0 <= src_r < self.horizon_row:
                    src_c = c - shift
                    if 0 <= src_c < self.cols:
                        src_ch = canvas.chars[src_r][src_c]
                        # Reflect fireworks, stars, and bright glyphs (ignore silhouette fill)
                        if src_ch != " " and canvas.priorities[src_r][src_c] >= 3:
                            src_col = canvas.colors[src_r][src_c]
                            # Soften reflected glyph into shimmering water stroke
                            ref_ch = "~" if src_ch in ("@", "#", "%", "*") else ("-" if src_ch in ("+", "o", "|", "!") else ".")
                            ref_col = scale_rgb(lerp_rgb(src_col, (48, 68, 122), 0.28), depth_fade * 0.78)
                            canvas.plot(c, water_r, ref_ch, ref_col, priority=6, glow=0.0)
                            ref_drawn = True

                if not ref_drawn:
                    # Subtle ambient midnight water ripples
                    r_wave = math.sin(c * 0.19 + dr * 0.9 - elapsed * 1.8)
                    if r_wave > 0.78:
                        rch = "~" if dr < 4 else "-"
                        rcol = scale_rgb((36, 52, 98), depth_fade)
                        canvas.plot(c, water_r, rch, rcol, priority=2, glow=0.0)


# ---------------------------------------------------------------------------
# ASCII Banner Typography, Gold-Foil Sweep & Spring-Bounced ASCII Icons
# ---------------------------------------------------------------------------

# Clean 5-row handcrafted ASCII art font for "Happy New Year Babi"
ASCII_FONT_5: Dict[str, Tuple[str, ...]] = {
    "H": ("#   #", "#   #", "#####", "#   #", "#   #"),
    "A": (" ### ", "#   #", "#####", "#   #", "#   #"),
    "P": ("#### ", "#   #", "#### ", "#    ", "#    "),
    "Y": ("#   #", " # # ", "  #  ", "  #  ", "  #  "),
    "N": ("#   #", "##  #", "# # #", "#  ##", "#   #"),
    "E": ("#####", "#    ", "#### ", "#    ", "#####"),
    "W": ("#   #", "#   #", "# # #", "## ##", "#   #"),
    "R": ("#### ", "#   #", "#### ", "#  # ", "#   #"),
    "B": ("#### ", "#   #", "#### ", "#   #", "#### "),
    "I": ("###", " # ", " # ", " # ", "###"),
    " ": ("   ", "   ", "   ", "   ", "   "),
}


@dataclass
class AsciiGlyph:
    char: str
    art: Tuple[str, ...]
    col: int
    row: int
    delay: float


@dataclass
class FloatingAsciiIcon:
    key: str
    sprite: AsciiSprite
    target_col: float
    target_row: float
    enter_time: float
    bob_phase: float
    emit_hearts: bool = False
    spring: DampedSpring = field(default_factory=lambda: DampedSpring(stiffness=220.0, damping=12.5))


@dataclass
class AsciiMiniParticle:
    col: float
    row: float
    vcol: float
    vrow: float
    age: float
    lifetime: float
    glyph: str
    color: Tuple[int, int, int]


class TypographyEngine:
    """Choreographs ASCII banner title, exact message lines, gold-foil sweep, and spring icons."""

    def __init__(self, icon_renderer: IconRenderer) -> None:
        self.icon_renderer: IconRenderer = icon_renderer
        self.banner_glyphs: List[AsciiGlyph] = []
        self.banner_left: int = 0
        self.banner_width: int = 0
        self.banner_top: int = 10

        self.icons: List[FloatingAsciiIcon] = []
        self.mini_particles: List[AsciiMiniParticle] = []
        self._mini_emit_accum: float = 0.0
        self.build_layout()

    def build_layout(self) -> None:
        # 1. Build 5-row ASCII Art Banner for "Happy New Year Babi"
        upper_title = PRIMARY_TITLE.upper()
        widths = [len(ASCII_FONT_5[ch][0]) for ch in upper_title]
        total_w = sum(widths) + (len(upper_title) - 1)
        start_col = (COLS - total_w) // 2
        self.banner_left = start_col
        self.banner_width = total_w
        self.banner_top = 10

        self.banner_glyphs.clear()
        cur_col = start_col
        vis_idx = 0
        for ch in upper_title:
            art = ASCII_FONT_5[ch]
            if ch != " ":
                self.banner_glyphs.append(
                    AsciiGlyph(
                        char=ch,
                        art=art,
                        col=cur_col,
                        row=self.banner_top,
                        delay=2.50 + vis_idx * 0.075,
                    )
                )
                vis_idx += 1
            cur_col += len(art[0]) + 1

        # 2. Exact required icons: 1 🌶️, 1 🍓, and 3 😘
        sprites = self.icon_renderer.build_icons()
        icon_row = 26.5
        center_c = COLS * 0.5
        layout: List[Tuple[str, float, float, bool]] = [
            ("jalapeno", center_c - 26.0, 5.95, False),
            ("strawberry", center_c - 14.0, 6.12, False),
            ("kiss", center_c + 2.0, 6.32, True),
            ("kiss", center_c + 15.0, 6.46, True),
            ("kiss", center_c + 28.0, 6.60, True),
        ]
        self.icons.clear()
        for idx, (key, tc, enter_t, emit_h) in enumerate(layout):
            self.icons.append(
                FloatingAsciiIcon(
                    key=key,
                    sprite=sprites[key],
                    target_col=tc,
                    target_row=icon_row,
                    enter_time=enter_t,
                    bob_phase=idx * 0.95,
                    emit_hearts=emit_h,
                )
            )

    def reset(self) -> None:
        for icon in self.icons:
            icon.spring.reset(position=0.0, target=0.0, velocity=0.0)
        self.mini_particles.clear()
        self._mini_emit_accum = 0.0

    def update(self, dt: float, elapsed: float) -> None:
        for icon in self.icons:
            if elapsed >= icon.enter_time:
                icon.spring.target = 1.0
                icon.spring.step(dt)

        if elapsed >= 6.5:
            self._mini_emit_accum += dt
            if self._mini_emit_accum >= 0.16:
                self._mini_emit_accum = 0.0
                kisses = [ic for ic in self.icons if ic.emit_hearts]
                if kisses:
                    host = random.choice(kisses)
                    is_heart = random.random() < 0.55
                    self.mini_particles.append(
                        AsciiMiniParticle(
                            col=host.target_col + random.uniform(-4.0, 4.0),
                            row=host.target_row - 2.5,
                            vcol=random.uniform(-1.2, 1.2),
                            vrow=random.uniform(-3.6, -2.0),
                            age=0.0,
                            lifetime=random.uniform(1.3, 2.0),
                            glyph="<3" if is_heart else random.choice(["*", "+", "."]),
                            color=(244, 78, 112) if is_heart else CHAMPAGNE_GOLD,
                        )
                    )

        alive: List[AsciiMiniParticle] = []
        for mp in self.mini_particles:
            mp.age += dt
            if mp.age < mp.lifetime:
                mp.col += (mp.vcol + math.sin(mp.age * 4.5) * 0.8) * dt
                mp.row += mp.vrow * dt
                alive.append(mp)
        self.mini_particles = alive

    def render_to_ascii(self, canvas: AsciiCanvas, elapsed: float) -> None:
        # --- Act 2 (2.5s+): Staggered ASCII Banner + Exact Primary Display Title ---
        if elapsed >= 2.45:
            # Gold-foil diagonal sweep column calculation
            sweep_col: Optional[float] = None
            if elapsed >= 4.2:
                cycle = (elapsed - 4.2) % 4.6
                if cycle < 1.35:
                    sweep_t = ease_in_out_cubic(cycle / 1.35)
                    sweep_col = self.banner_left - 8 + sweep_t * (self.banner_width + 16)

            for g in self.banner_glyphs:
                if elapsed < g.delay:
                    continue
                local_t = clamp((elapsed - g.delay) / 0.80)
                glide = ease_out_expo(local_t)
                settle = ease_out_back(clamp((elapsed - g.delay) / 0.92), overshoot=1.15)
                row_off = int(round((1.0 - glide) * 4.0 + (1.0 - settle) * 0.8))
                alpha_k = clamp(local_t * 1.4)

                for r_i, line in enumerate(g.art):
                    # Vertical metallic gold gradient across the 5 banner rows
                    grad_col = lerp_rgb(IVORY_WHITE, CHAMPAGNE_GOLD, r_i / 4.0)
                    for c_i, ch in enumerate(line):
                        if ch == " ":
                            continue
                        draw_c = g.col + c_i
                        draw_r = g.row + r_i + row_off
                        cell_col = scale_rgb(grad_col, alpha_k)
                        glow_val = 0.55 * alpha_k
                        out_ch = "#" if r_i in (0, 2) else ("%" if r_i == 1 else "=")

                        # Gold-foil diagonal light sweep highlight
                        if sweep_col is not None:
                            diag_dist = abs((draw_c + r_i * 1.3) - sweep_col)
                            if diag_dist < 4.0:
                                boost = 1.0 - diag_dist / 4.0
                                cell_col = lerp_rgb(cell_col, IVORY_WHITE, boost)
                                out_ch = "@" if boost > 0.55 else "*"
                                glow_val = 1.0

                        canvas.plot(draw_c, draw_r, out_ch, cell_col, priority=14, glow=glow_val)

            # Exact-case Primary Display Title elegantly framed below the ASCII banner
            if elapsed >= 3.65:
                sub_t = ease_out_expo((elapsed - 3.65) / 0.9)
                exact_banner = f"---  *  {PRIMARY_TITLE}  *  ---"
                c_start = (COLS - len(exact_banner)) // 2
                canvas.write_text(
                    c_start,
                    self.banner_top + 6,
                    exact_banner,
                    scale_rgb(CHAMPAGNE_GOLD, sub_t),
                    priority=14,
                    glow=0.5 * sub_t,
                )

        # --- Act 3 (5.5s+): Secondary Romantic Line Unfurl ---
        if elapsed >= 5.50:
            sec_t = ease_out_expo((elapsed - 5.50) / 1.15)
            framed = f"~  {SECONDARY_LINE}  ~"
            full_len = len(framed)
            vis_len = max(1, int(round(full_len * sec_t)))
            trim = (full_len - vis_len) // 2
            visible_slice = framed[trim : trim + vis_len]
            base_col = (COLS - full_len) // 2 + trim
            y_off = int(round((1.0 - sec_t) * 2.0))
            col = scale_rgb(lerp_rgb(IVORY_WHITE, ROSE_GOLD, 0.55), sec_t)
            canvas.write_text(base_col, 20 + y_off, visible_slice, col, priority=14, glow=0.65 * sec_t)

            # Delicate ASCII divider dot between (🌶️ 🍓) and (😘 😘 😘)
            if elapsed >= 6.15:
                dot_k = ease_out_expo((elapsed - 6.15) / 0.6)
                canvas.plot(COLS // 2 - 6, 26, "*", scale_rgb(CHAMPAGNE_GOLD, dot_k), priority=13, glow=0.5 * dot_k)

        # --- Act 3 ASCII Icons: Spring-Bounce Entry & Floating Bobbing ---
        for icon in self.icons:
            if elapsed < icon.enter_time:
                continue
            s_val = clamp(icon.spring.position, 0.0, 1.35)
            bob = math.sin(elapsed * 2.2 + icon.bob_phase) * 0.55
            lift = (1.0 - s_val) * 4.2
            IconRenderer.draw_sprite(
                canvas,
                icon.sprite,
                icon.target_col,
                icon.target_row + bob + lift,
                brightness=clamp(s_val * 1.1),
                priority=13,
            )

        # --- Rising ASCII Mini-Hearts & Sparkles Around 😘 😘 😘 ---
        for mp in self.mini_particles:
            fade = math.sin(clamp(mp.age / mp.lifetime) * math.pi)
            c_col = scale_rgb(mp.color, fade)
            canvas.write_text(int(round(mp.col)), int(round(mp.row)), mp.glyph, c_col, priority=15, glow=0.7 * fade)

        # --- Subtle Interactive Control Whisper ---
        if elapsed >= 7.2:
            h_k = ease_out_expo((elapsed - 7.2) / 1.4)
            hint = "[ Click sky: firework | SPACE: heart finale | R: replay | ESC: quit ]"
            canvas.write_text(
                (COLS - len(hint)) // 2,
                ROWS - 1,
                hint,
                scale_rgb((150, 146, 168), h_k),
                priority=15,
                glow=0.0,
            )


# ---------------------------------------------------------------------------
# Layered Midnight Sky Gradient, Twinkling ASCII Stars & Distant Skyline
# ---------------------------------------------------------------------------

class MidnightBackdrop:
    """Pre-baked obsidian-to-indigo sky gradient, sinusoidal ASCII stars, and skyline silhouette."""

    def __init__(self, width: int = WIDTH, height: int = HEIGHT, horizon_y: int = HORIZON_Y) -> None:
        self.width: int = width
        self.height: int = height
        self.horizon_y: int = horizon_y
        self.sky_surface: pygame.Surface = self._bake_sky()
        self.stars: List[Tuple[int, int, float, float, Tuple[int, int, int]]] = self._generate_stars(115)
        self.hill_heights: List[int] = self._generate_hills()
        self.skyline_heights: Dict[int, int] = self._generate_skyline()

    def _bake_sky(self) -> pygame.Surface:
        arr = np.zeros((self.height, self.width, 3), dtype=np.float32)
        y = np.linspace(0.0, 1.0, self.horizon_y, dtype=np.float32)[:, None]

        top = np.array(SKY_TOP, dtype=np.float32)
        mid = np.array(SKY_MID, dtype=np.float32)
        hor = np.array(SKY_HORIZON, dtype=np.float32)

        upper = np.clip(y / 0.55, 0.0, 1.0)
        lower = np.clip((y - 0.55) / 0.45, 0.0, 1.0)
        grad = np.where(
            y[:, :, None] < 0.55,
            top * (1.0 - upper[:, :, None]) + mid * upper[:, :, None],
            mid * (1.0 - lower[:, :, None]) + hor * lower[:, :, None],
        )
        grad = np.broadcast_to(grad, (self.horizon_y, self.width, 3)).copy()

        xx = np.linspace(-1.0, 1.0, self.width, dtype=np.float32)[None, :]
        h_glow = np.exp(-2.4 * xx * xx) * np.exp(-9.0 * (1.0 - y) ** 2)
        grad[:, :, 0] += h_glow * 30.0
        grad[:, :, 1] += h_glow * 18.0
        grad[:, :, 2] += h_glow * 26.0

        arr[: self.horizon_y] = np.clip(grad, 0, 255)
        # Subtle deeper midnight water backdrop below horizon
        wy = np.linspace(0.0, 1.0, self.height - self.horizon_y, dtype=np.float32)[:, None]
        arr[self.horizon_y :, :, 0] = 6.0 - wy * 3.0
        arr[self.horizon_y :, :, 1] = 11.0 - wy * 5.0
        arr[self.horizon_y :, :, 2] = 28.0 - wy * 12.0

        # Subtle CRT-editorial horizontal scanline depth
        arr[::2, :, :] *= 0.94

        surf = pygame.surfarray.make_surface(np.transpose(arr.astype(np.uint8), (1, 0, 2)))
        return surf.convert() if pygame.display.get_surface() is not None else surf

    @staticmethod
    def _generate_stars(count: int) -> List[Tuple[int, int, float, float, Tuple[int, int, int]]]:
        rng = random.Random(2026)
        palette = [IVORY_WHITE, CHAMPAGNE_GOLD, (195, 214, 255)]
        stars: List[Tuple[int, int, float, float, Tuple[int, int, int]]] = []
        used: set[Tuple[int, int]] = set()
        for _ in range(count):
            c = rng.randint(1, COLS - 2)
            r = int((rng.random() ** 1.35) * (HORIZON_ROW - 5))
            if (c, r) in used:
                continue
            used.add((c, r))
            stars.append((c, r, rng.uniform(0.0, math.tau), rng.uniform(1.0, 2.8), rng.choice(palette)))
        return stars

    @staticmethod
    def _generate_hills() -> List[int]:
        heights: List[int] = []
        for c in range(COLS):
            t = c / COLS
            h = int(round(1.6 + 1.3 * math.sin(t * math.pi * 2.4 + 0.5) + 0.7 * math.cos(t * math.pi * 6.0)))
            heights.append(max(1, h))
        return heights

    @staticmethod
    def _generate_skyline() -> Dict[int, int]:
        rng = random.Random(2027)
        buildings: Dict[int, int] = {}
        c = int(COLS * 0.14)
        while c < int(COLS * 0.86):
            if abs(c - COLS * 0.5) < 12:
                c += 3
                continue
            if rng.random() < 0.55:
                bw = rng.randint(2, 4)
                bh = rng.randint(2, 4)
                for dc in range(bw):
                    buildings[c + dc] = bh
                c += bw + rng.randint(1, 2)
            else:
                c += 2
        return buildings

    def render_background(self, surface: pygame.Surface) -> None:
        surface.blit(self.sky_surface, (0, 0))

    def render_to_ascii(self, canvas: AsciiCanvas, elapsed: float) -> None:
        # 1. Sinusoidal twinkling ASCII stars
        for c, r, phase, speed, col in self.stars:
            k = 0.5 + 0.5 * math.sin(elapsed * speed + phase)
            ch = "*" if k > 0.92 else ("+" if k > 0.72 else ("." if k > 0.35 else "`"))
            canvas.plot(c, r, ch, scale_rgb(col, 0.35 + 0.65 * k), priority=1, glow=0.35 if k > 0.92 else 0.0)

        # 2. Distant rolling hills & skyline silhouette along horizon
        hill_col = (24, 34, 68)
        bldg_col = (18, 26, 52)
        for c in range(COLS):
            hh = self.hill_heights[c]
            top_r = HORIZON_ROW - hh
            canvas.plot(c, top_r, "^" if c % 3 == 0 else "~", hill_col, priority=2)
            for rr in range(top_r + 1, HORIZON_ROW):
                canvas.plot(c, rr, ":", (14, 20, 44), priority=2)

            bh = self.skyline_heights.get(c, 0)
            if bh > 0:
                btop = HORIZON_ROW - bh
                canvas.plot(c, btop, "_", (32, 44, 82), priority=3)
                for rr in range(btop + 1, HORIZON_ROW):
                    # Subtle twinkling distant city window lights
                    tw = math.sin(elapsed * 1.4 + c * 1.7 + rr * 3.1)
                    if tw > 0.68:
                        canvas.plot(c, rr, ":", scale_rgb(CHAMPAGNE_GOLD, 0.65), priority=3)
                    else:
                        canvas.plot(c, rr, "|", bldg_col, priority=3)


# ---------------------------------------------------------------------------
# Main Choreographed Application
# ---------------------------------------------------------------------------

class NewYearGreetingApp:
    """Orchestrates the 3-act studio ASCII New Year sequence at a locked 60 FPS."""

    def __init__(self) -> None:
        pygame.init()
        pygame.display.set_caption(f"{PRIMARY_TITLE} — Studio ASCII Art Greeting")
        self.screen: pygame.Surface = pygame.display.set_mode((WIDTH, HEIGHT))
        self.clock: pygame.time.Clock = pygame.time.Clock()

        self.canvas = AsciiCanvas(COLS, ROWS)
        self.canvas.init_pygame()

        self.backdrop = MidnightBackdrop(WIDTH, HEIGHT, HORIZON_Y)
        self.particles = ParticlePool(MAX_PARTICLES)
        self.fireworks = FireworkSystem(self.particles)
        self.water = WaterReflection(HORIZON_ROW, ROWS, COLS)
        self.icon_renderer = IconRenderer()
        self.typography = TypographyEngine(self.icon_renderer)

        self.elapsed: float = 0.0
        self._cues_fired: set[str] = set()
        self.running: bool = True

    def replay(self) -> None:
        self.elapsed = 0.0
        self._cues_fired.clear()
        self.particles.clear()
        self.fireworks.clear()
        self.typography.reset()

    def _run_choreography_cues(self) -> None:
        t = self.elapsed
        # Act 1 (0.0 – 2.5s): Opening golden ASCII rockets
        if t >= 0.25 and "act1_a" not in self._cues_fired:
            self._cues_fired.add("act1_a")
            self.fireworks.launch_rocket(WIDTH * 0.24, WIDTH * 0.22, HEIGHT * 0.24, "chrysanthemum", 0, 1, flight_time=0.92, scale=1.05)

        if t >= 0.80 and "act1_b" not in self._cues_fired:
            self._cues_fired.add("act1_b")
            self.fireworks.launch_rocket(WIDTH * 0.76, WIDTH * 0.78, HEIGHT * 0.22, "willow", 0, 1, flight_time=1.02, scale=1.08)

        if t >= 1.50 and "act1_c" not in self._cues_fired:
            self._cues_fired.add("act1_c")
            self.fireworks.launch_rocket(WIDTH * 0.52, WIDTH * 0.50, HEIGHT * 0.18, "strobe", 0, 4, flight_time=0.90, scale=0.96)

        # Act 2 (2.5 – 5.5s): Framing champagne & rose-gold bursts
        if t >= 3.20 and "act2_a" not in self._cues_fired:
            self._cues_fired.add("act2_a")
            self.fireworks.launch_rocket(WIDTH * 0.15, WIDTH * 0.14, HEIGHT * 0.24, "willow", 0, 2, flight_time=1.02, scale=0.95)
            self.fireworks.launch_rocket(WIDTH * 0.85, WIDTH * 0.86, HEIGHT * 0.24, "willow", 0, 2, flight_time=1.02, scale=0.95)

        # Act 3 (5.5s+): Synchronized Parametric Heart Burst
        if t >= 4.60 and "act3_heart" not in self._cues_fired:
            self._cues_fired.add("act3_heart")
            self.fireworks.launch_rocket(WIDTH * 0.50, WIDTH * 0.50, HEIGHT * 0.20, "heart", 2, 0, flight_time=0.90, scale=1.22)

        if t >= 5.75 and "act3_flank" not in self._cues_fired:
            self._cues_fired.add("act3_flank")
            self.fireworks.launch_rocket(WIDTH * 0.20, WIDTH * 0.18, HEIGHT * 0.26, "chrysanthemum", 2, 0, flight_time=0.92, scale=0.95)
            self.fireworks.launch_rocket(WIDTH * 0.80, WIDTH * 0.82, HEIGHT * 0.26, "chrysanthemum", 3, 0, flight_time=0.92, scale=0.95)

    def _handle_events(self) -> None:
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                self.running = False
            elif event.type == pygame.KEYDOWN:
                if event.key == pygame.K_ESCAPE:
                    self.running = False
                elif event.key == pygame.K_SPACE:
                    self.fireworks.launch_heart_finale()
                elif event.key == pygame.K_r:
                    self.replay()
            elif event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                mx, my = event.pos
                if my < HORIZON_Y - 24:
                    self.fireworks.launch_toward(float(mx), float(my))

    def run(self) -> None:
        while self.running:
            dt = min(self.clock.tick(FPS) / 1000.0, 0.05)
            self._handle_events()

            self.elapsed += dt
            self._run_choreography_cues()
            self.fireworks.update(dt, self.elapsed, allow_ambient=(self.elapsed >= 7.2))
            self.typography.update(dt, self.elapsed)

            # Compose full ASCII scene onto character grid, then flush with bloom
            self.canvas.clear()
            self.backdrop.render_to_ascii(self.canvas, self.elapsed)
            self.fireworks.render_to_ascii(self.canvas, self.elapsed)
            self.water.render_to_ascii(self.canvas, self.elapsed)
            self.typography.render_to_ascii(self.canvas, self.elapsed)

            self.backdrop.render_background(self.screen)
            self.canvas.flush(self.screen)
            pygame.display.flip()

        pygame.quit()


def main() -> None:
    app = NewYearGreetingApp()
    app.run()


if __name__ == "__main__":
    main()