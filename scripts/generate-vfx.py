"""
Offline high-craft procedural VFX generator (League of Legends / Riot Games style).
Outputs crisp, premultiplied-ready RGBA PNG textures to public/assets/vfx/.
Zero runtime shader/CPU cost — flies on iPhone Safari and weak mobile devices.
"""
from pathlib import Path
from typing import Optional
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "public" / "assets" / "vfx"
OUT.mkdir(parents=True, exist_ok=True)


def value_noise_2d(h: int, w: int, scale: int, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    gh = max(2, h // scale + 2)
    gw = max(2, w // scale + 2)
    grid = rng.random((gh, gw), dtype=np.float32)
    y = np.linspace(0, gh - 1.001, h, dtype=np.float32)
    x = np.linspace(0, gw - 1.001, w, dtype=np.float32)
    yi = np.floor(y).astype(np.int32)
    xi = np.floor(x).astype(np.int32)
    yf = (y - yi)[:, None]
    xf = (x - xi)[None, :]
    # Smoothstep
    yf = yf * yf * (3 - 2 * yf)
    xf = xf * xf * (3 - 2 * xf)
    v00 = grid[yi[:, None], xi[None, :]]
    v10 = grid[yi[:, None], xi[None, :] + 1]
    v01 = grid[yi[:, None] + 1, xi[None, :]]
    v11 = grid[yi[:, None] + 1, xi[None, :] + 1]
    return (v00 * (1 - xf) + v10 * xf) * (1 - yf) + (v01 * (1 - xf) + v11 * xf) * yf


def fbm(h: int, w: int, octaves=(64, 32, 16, 8), seed=42) -> np.ndarray:
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for i, sc in enumerate(octaves):
        acc += value_noise_2d(h, w, sc, seed + i * 17) * amp
        norm += amp
        amp *= 0.5
    return acc / max(1e-5, norm)


def polar_noise(h: int, w: int, r: np.ndarray, ang: np.ndarray, freq_ang: int, freq_r: int, seed: int) -> np.ndarray:
    """Seamless angular value noise around a circle."""
    rng = np.random.default_rng(seed)
    grid = rng.random((freq_r + 2, freq_ang), dtype=np.float32)
    u = ((ang + np.pi) / (2 * np.pi)) * freq_ang
    v = np.clip(r, 0, 1) * freq_r
    ui = np.floor(u).astype(np.int32) % freq_ang
    ui1 = (ui + 1) % freq_ang
    vi = np.floor(v).astype(np.int32)
    uf = u - np.floor(u)
    vf = v - vi
    uf = uf * uf * (3 - 2 * uf)
    vf = vf * vf * (3 - 2 * vf)
    v00 = grid[vi, ui]
    v10 = grid[vi, ui1]
    v01 = grid[vi + 1, ui]
    v11 = grid[vi + 1, ui1]
    return (v00 * (1 - uf) + v10 * uf) * (1 - vf) + (v01 * (1 - uf) + v11 * uf) * vf


def save_rgba(arr: np.ndarray, name: str, max_side: Optional[int] = None):
    arr = np.clip(arr, 0.0, 1.0)
    img = Image.fromarray((arr * 255).astype(np.uint8), mode="RGBA")
    if max_side and max(img.size) > max_side:
        img = img.resize((max_side, max_side) if img.size[0] == img.size[1] else (max_side, int(img.size[1] * max_side / img.size[0])), Image.Resampling.LANCZOS)
    path = OUT / name
    img.save(path, format="PNG", optimize=True, compress_level=9)
    print(f"wrote {name}: {img.size[0]}x{img.size[1]}, {path.stat().st_size / 1024:.1f} KB")


def make_grid(size: int):
    y, x = np.mgrid[-1:1:complex(size), -1:1:complex(size)].astype(np.float32)
    r = np.sqrt(x * x + y * y)
    ang = np.arctan2(y, x)
    return x, y, r, ang


def make_slash(size: int = 512):
    """Crisp LoL/anime crescent sword slash pointing +X with hot incandescent edge & trailing wisps."""
    x, y, r, ang = make_grid(size)
    n1 = polar_noise(size, size, r, ang, 28, 10, 101)
    n2 = polar_noise(size, size, r, ang, 56, 20, 202)
    noise = n1 * 0.65 + n2 * 0.35

    # Arc span centered around +X (angle 0)
    span = np.clip(1.0 - np.abs(ang) / 1.48, 0.0, 1.0)
    taper = np.power(span, 0.72)

    # Thick sweeping crescent body shifted slightly right
    r_shift = r + 0.03 * np.sin(ang * 2.0)
    outer_r = 0.88 - 0.14 * (ang / 1.48) ** 2
    inner_r = outer_r - (0.34 * taper + 0.08 * noise * taper)

    in_band = np.clip((r_shift - inner_r) / 0.09, 0.0, 1.0) * np.clip((outer_r - r_shift) / 0.035, 0.0, 1.0)
    # Eroded wispy tail
    wisp = np.clip((in_band - 0.15 + noise * 0.42 * (1.0 - np.clip((r_shift - (outer_r - 0.12)) / 0.12, 0.0, 1.0))) * 1.4, 0.0, 1.0)
    body = wisp * taper

    # Razor incandescent leading edge
    edge = np.exp(-((r_shift - (outer_r - 0.025)) / 0.028) ** 2) * np.power(span, 0.45)
    # Crisp speed streaks inside slash
    streaks = np.exp(-((r_shift - (outer_r - 0.15 - 0.08 * np.sin(ang * 3))) / 0.015) ** 2) * np.power(span, 0.8) * (0.4 + 0.6 * n2)
    # Outer soft bloom halo
    halo = np.exp(-((r_shift - (outer_r - 0.08)) / 0.14) ** 2) * taper * 0.45

    intensity = np.clip(edge * 1.25 + streaks * 0.8 + body * 0.7 + halo, 0.0, 1.0)
    core = np.clip(edge * 1.3 + streaks * 0.6, 0.0, 1.0)

    # White-hot -> amber -> warm rim (tinted at runtime by emissiveColor)
    rgba = np.zeros((size, size, 4), dtype=np.float32)
    rgba[..., 0] = np.clip(0.95 + core * 0.05, 0, 1)
    rgba[..., 1] = np.clip(0.66 * (1 - core) + 1.0 * core, 0, 1)
    rgba[..., 2] = np.clip(0.28 * (1 - core) + 0.96 * core, 0, 1)
    rgba[..., 3] = np.clip(intensity, 0, 1)

    # Crisp leading spark droplets
    img = Image.fromarray((rgba * 255).astype(np.uint8), mode="RGBA")
    d = ImageDraw.Draw(img)
    rng = np.random.default_rng(7)
    for _ in range(28):
        a = rng.uniform(-1.25, 1.25)
        rr = rng.uniform(0.55, 0.94)
        px = int((np.cos(a) * rr * 0.5 + 0.5) * size)
        py = int((np.sin(a) * rr * 0.5 + 0.5) * size)
        sr = int(rng.uniform(2, 6))
        d.polygon([(px, py - sr * 2), (px + sr, py), (px, py + sr * 2), (px - sr, py)], fill=(255, 248, 220, int(rng.uniform(140, 255))))
    arr = np.asarray(img, dtype=np.float32) / 255.0
    save_rgba(arr, "fx_slash.png", 256)


def make_crescent(size: int = 512):
    """Layered spectral wave blade (chevron shock crescent) pointing +X for Troakar/boss projectiles."""
    x, y, r, ang = make_grid(size)
    n1 = fbm(size, size, (48, 24, 12, 6), seed=303)

    # Curved chevron bow facing +X
    curve_x = 0.42 - 0.58 * (y * y)
    dist = x - curve_x
    lat_mask = np.clip(1.0 - np.abs(y) / 0.88, 0.0, 1.0)
    lat_mask = np.power(lat_mask, 0.6)

    lead = np.exp(-((dist - 0.08) / 0.045) ** 2) * lat_mask
    ridge2 = np.exp(-((dist + 0.14) / 0.055) ** 2) * np.power(lat_mask, 1.1) * (0.55 + 0.45 * n1)
    tail = np.exp(-((np.maximum(0.0, -dist)) / (0.28 + 0.18 * n1)) ** 1.3) * (dist < 0.12).astype(np.float32) * lat_mask
    aura = np.exp(-((dist + 0.04) / 0.22) ** 2) * lat_mask * 0.45

    core = np.clip(lead * 1.3 + ridge2 * 0.45, 0.0, 1.0)
    alpha = np.clip(lead * 1.2 + ridge2 * 0.8 + tail * 0.68 + aura, 0.0, 1.0)

    rgba = np.zeros((size, size, 4), dtype=np.float32)
    rgba[..., 0] = np.clip(0.86 + 0.14 * core, 0, 1)
    rgba[..., 1] = np.clip(0.72 + 0.28 * core, 0, 1)
    rgba[..., 2] = 1.0
    rgba[..., 3] = alpha
    save_rgba(rgba, "fx_crescent.png", 256)


def make_shockwave(size: int = 512):
    """High-energy expanding LoL shockwave ring with crisp double rim, lightning teeth & radial plumes."""
    x, y, r, ang = make_grid(size)
    n_ang = polar_noise(size, size, r, ang, 36, 12, 404)
    n_hi = polar_noise(size, size, r, ang, 72, 24, 505)
    turb = n_ang * 0.6 + n_hi * 0.4

    # Main razor rim at r=0.80
    r_warp = r + (turb - 0.5) * 0.055
    outer_rim = np.exp(-((r_warp - 0.80) / 0.032) ** 2)
    inner_rim = np.exp(-((r_warp - 0.64) / 0.022) ** 2) * (0.45 + 0.55 * n_hi)
    # Jagged radial energy teeth inside ring
    teeth = np.sin(ang * 24 + turb * 3.5) * 0.5 + 0.5
    plume = np.exp(-((0.80 - np.minimum(r_warp, 0.80)) / (0.14 + 0.16 * turb)) ** 1.4) * (r_warp <= 0.84).astype(np.float32) * (0.45 + 0.55 * teeth)
    # Outer glow halo
    halo = np.exp(-((r - 0.78) / 0.11) ** 2) * 0.38

    core = np.clip(outer_rim * 1.35 + inner_rim * 0.55, 0.0, 1.0)
    alpha = np.clip(outer_rim * 1.15 + inner_rim * 0.75 + plume * 0.62 + halo, 0.0, 1.0)

    # Fade very outer edge so quad borders never clip
    edge_clip = np.clip((0.97 - r) / 0.08, 0.0, 1.0)
    alpha *= edge_clip

    rgba = np.zeros((size, size, 4), dtype=np.float32)
    rgba[..., 0] = np.clip(0.88 + 0.12 * core, 0, 1)
    rgba[..., 1] = np.clip(0.86 + 0.14 * core, 0, 1)
    rgba[..., 2] = 1.0
    rgba[..., 3] = alpha
    save_rgba(rgba, "fx_shockwave.png", 256)


def make_arcane_sigil(size: int = 512):
    """Ornate LoL-style geometric arcane rune circle for telegraphs & ground rituals."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx = cy = size // 2
    col_bright = (255, 250, 230, 255)
    col_mid = (255, 232, 185, 215)
    col_soft = (255, 215, 160, 150)

    def circle(rad, width, color):
        d.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], outline=color, width=width)

    circle(228, 7, col_bright)
    circle(210, 3, col_soft)
    circle(176, 5, col_mid)
    circle(122, 4, col_mid)
    circle(64, 3, col_soft)

    # Radial degree ticks
    for i in range(36):
        a = i * (2 * np.pi / 36)
        r1 = 180 if i % 3 == 0 else 192
        r2 = 208
        w = 4 if i % 3 == 0 else 2
        d.line([(cx + np.cos(a) * r1, cy + np.sin(a) * r1), (cx + np.cos(a) * r2, cy + np.sin(a) * r2)], fill=col_bright, width=w)

    # Nested rotated diamonds (8-point star)
    for rot in (0, np.pi / 4):
        pts = [(cx + np.cos(rot + i * np.pi / 2) * 174, cy + np.sin(rot + i * np.pi / 2) * 174) for i in range(4)]
        d.polygon(pts, outline=col_mid, width=4)

    # 8 glowing diamond nodes on outer ring
    for i in range(8):
        a = i * (np.pi / 4)
        nx, ny = cx + np.cos(a) * 219, cy + np.sin(a) * 219
        d.polygon([(nx, ny - 10), (nx + 8, ny), (nx, ny + 10), (nx - 8, ny)], fill=col_bright)

    # Add soft bloom layer underneath
    glow = img.filter(ImageFilter.GaussianBlur(radius=6))
    comp = Image.alpha_composite(glow, img)
    arr = np.asarray(comp, dtype=np.float32) / 255.0
    save_rgba(arr, "fx_arcane_sigil.png", 256)


def make_heal_lotus(size: int = 512):
    """Radiant stylized emerald-gold lotus/mandala ring for interruptible boss heal cast."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx = cy = size // 2

    # Concentric luminous rings
    d.ellipse([cx - 224, cy - 224, cx + 224, cy + 224], outline=(110, 255, 175, 255), width=8)
    d.ellipse([cx - 196, cy - 196, cx + 196, cy + 196], outline=(255, 238, 150, 210), width=4)
    d.ellipse([cx - 128, cy - 128, cx + 128, cy + 128], outline=(90, 255, 165, 220), width=4)

    # 12 stylized lotus petals pointing outward
    for i in range(12):
        a = i * (2 * np.pi / 12)
        pa = a + np.pi / 2
        tip = (cx + np.cos(a) * 216, cy + np.sin(a) * 216)
        base = (cx + np.cos(a) * 116, cy + np.sin(a) * 116)
        left = (cx + np.cos(a) * 158 + np.cos(pa) * 30, cy + np.sin(a) * 158 + np.sin(pa) * 30)
        right = (cx + np.cos(a) * 158 - np.cos(pa) * 30, cy + np.sin(a) * 158 - np.sin(pa) * 30)
        d.polygon([base, left, tip, right], fill=(64, 238, 155, 90), outline=(215, 255, 210, 240), width=3)

    # Inner cross-plus healing emblems on 4 axes
    for i in range(4):
        a = i * (np.pi / 2)
        px, py = cx + np.cos(a) * 86, cy + np.sin(a) * 86
        d.rectangle([px - 14, py - 5, px + 14, py + 5], fill=(255, 246, 175, 255))
        d.rectangle([px - 5, py - 14, px + 5, py + 14], fill=(255, 246, 175, 255))

    glow = img.filter(ImageFilter.GaussianBlur(radius=7))
    comp = Image.alpha_composite(glow, img)
    arr = np.asarray(comp, dtype=np.float32) / 255.0
    save_rgba(arr, "fx_heal_lotus.png", 256)


def make_flare(size: int = 256):
    """Incandescent LoL 4-point star impact flare with crisp diagonal glints & soft corona."""
    x, y, r, _ = make_grid(size)
    core = np.exp(-(r / 0.14) ** 2)
    halo = np.exp(-(r / 0.42) ** 1.5) * 0.55
    spike_h = np.exp(-(np.abs(y) / 0.035) ** 1.3) * np.exp(-(np.abs(x) / 0.68) ** 1.5)
    spike_v = np.exp(-(np.abs(x) / 0.035) ** 1.3) * np.exp(-(np.abs(y) / 0.68) ** 1.5)
    xr = (x + y) * 0.7071
    yr = (x - y) * 0.7071
    diag1 = np.exp(-(np.abs(yr) / 0.025) ** 1.3) * np.exp(-(np.abs(xr) / 0.36) ** 1.6) * 0.7
    diag2 = np.exp(-(np.abs(xr) / 0.025) ** 1.3) * np.exp(-(np.abs(yr) / 0.36) ** 1.6) * 0.7

    alpha = np.clip(core * 1.3 + halo + spike_h + spike_v + diag1 + diag2, 0.0, 1.0)
    alpha *= np.clip((0.96 - r) / 0.16, 0.0, 1.0)
    rgba = np.zeros((size, size, 4), dtype=np.float32)
    rgba[..., 0] = 1.0
    rgba[..., 1] = np.clip(0.84 + 0.16 * core, 0, 1)
    rgba[..., 2] = np.clip(0.68 + 0.32 * core, 0, 1)
    rgba[..., 3] = alpha
    save_rgba(rgba, "fx_flare.png", 128)


def make_spark(size: int = 128):
    """Crisp diamond particle spark for punchy hit bursts."""
    x, y, r, _ = make_grid(size)
    d = np.abs(x) * 1.15 + np.abs(y) * 0.75
    core = np.exp(-(d / 0.24) ** 2.2)
    halo = np.exp(-(r / 0.45) ** 1.8) * 0.55
    alpha = np.clip(core * 1.2 + halo, 0.0, 1.0)
    rgba = np.zeros((size, size, 4), dtype=np.float32)
    rgba[..., 0] = 1.0
    rgba[..., 1] = np.clip(0.88 + 0.12 * core, 0, 1)
    rgba[..., 2] = np.clip(0.75 + 0.25 * core, 0, 1)
    rgba[..., 3] = alpha
    save_rgba(rgba, "fx_spark.png", 64)


def make_beam_core(w: int = 512, h: int = 256):
    """Seamless horizontal high-energy plasma beam texture with undulating lightning ribbons."""
    x = np.linspace(0, 1, w, dtype=np.float32)[None, :]
    y = np.linspace(-1, 1, h, dtype=np.float32)[:, None]

    # Seamless periodic noise in X
    ang = x * 2 * np.pi
    nx = np.sin(ang * 2) * 0.09 + np.sin(ang * 5 + 1.2) * 0.045
    nx2 = np.cos(ang * 3 + 0.5) * 0.14 + np.sin(ang * 7) * 0.05
    n = fbm(h, w, (32, 16, 8), seed=808)
    n_seam = n * (0.5 + 0.5 * np.sin(ang) ** 2) + np.roll(n, w // 2, axis=1) * (0.5 * np.cos(ang) ** 2)

    core = np.exp(-((y + nx * 0.35) / 0.14) ** 2)
    ribbon1 = np.exp(-((y - (0.28 + nx2)) / 0.055) ** 2) * (0.55 + 0.45 * n_seam)
    ribbon2 = np.exp(-((y + (0.28 - nx2 * 0.85)) / 0.055) ** 2) * (0.55 + 0.45 * n_seam)
    glow = np.exp(-(y / (0.48 + 0.16 * n_seam)) ** 2) * 0.62

    hot = np.clip(core * 1.3 + (ribbon1 + ribbon2) * 0.45, 0.0, 1.0)
    alpha = np.clip(core * 1.2 + ribbon1 * 0.85 + ribbon2 * 0.85 + glow, 0.0, 1.0)

    rgba = np.zeros((h, w, 4), dtype=np.float32)
    rgba[..., 0] = 1.0
    rgba[..., 1] = np.clip(0.74 + 0.26 * hot, 0, 1)
    rgba[..., 2] = np.clip(0.45 + 0.55 * hot, 0, 1)
    rgba[..., 3] = alpha
    img = Image.fromarray((rgba * 255).astype(np.uint8), mode="RGBA").resize((256, 128), Image.Resampling.LANCZOS)
    path = OUT / "fx_beam_core.png"
    img.save(path, format="PNG", optimize=True, compress_level=9)
    print(f"wrote fx_beam_core.png: {img.size[0]}x{img.size[1]}, {path.stat().st_size / 1024:.1f} KB")


def make_ground_crack(size: int = 512):
    """Dramatic fractured glowing impact crater decal for giant Fenrir/1C slams."""
    cx = cy = size // 2
    rng = np.random.default_rng(999)

    # Dark scorch crater + molten rim
    x, y, r, _ = make_grid(size)
    scorch = np.exp(-(r / 0.56) ** 2) * 0.62 * np.clip((0.96 - r) / 0.15, 0.0, 1.0)
    hot_core = np.exp(-(r / 0.22) ** 2) * 0.85
    sc_arr = np.zeros((size, size, 4), dtype=np.float32)
    sc_arr[..., 0] = hot_core
    sc_arr[..., 1] = hot_core * 0.82
    sc_arr[..., 2] = hot_core * 0.42
    sc_arr[..., 3] = np.clip(scorch + hot_core, 0.0, 1.0)
    base = Image.fromarray((sc_arr * 255).astype(np.uint8), mode="RGBA")

    # Tapered jagged branching glowing fissures
    crack_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    cd = ImageDraw.Draw(crack_layer)
    for i in range(9):
        a = i * (2 * np.pi / 9) + rng.uniform(-0.22, 0.22)
        cur_a = a
        dist = 14
        px, py = cx + np.cos(a) * dist, cy + np.sin(a) * dist
        for step in range(7):
            dist += rng.uniform(22, 34)
            cur_a += rng.uniform(-0.34, 0.34)
            nx, ny = cx + np.cos(cur_a) * dist, cy + np.sin(cur_a) * dist
            w = max(2, 10 - step)
            al = max(80, 255 - step * 24)
            cd.line([(px, py), (nx, ny)], fill=(255, 244, 210, al), width=w)
            if step in (1, 2, 3, 4) and rng.random() > 0.38:
                ba = cur_a + rng.choice([-0.7, 0.7])
                b_len = rng.uniform(28, 52)
                cd.line([(nx, ny), (nx + np.cos(ba) * b_len, ny + np.sin(ba) * b_len)], fill=(255, 215, 145, int(al * 0.78)), width=max(2, w // 2))
            px, py = nx, ny

    glow = crack_layer.filter(ImageFilter.GaussianBlur(radius=7))
    comp = Image.alpha_composite(base, glow)
    comp = Image.alpha_composite(comp, crack_layer)
    arr = np.asarray(comp, dtype=np.float32) / 255.0
    arr[..., 3] *= np.clip((0.95 - r) / 0.14, 0.0, 1.0)
    save_rgba(arr, "fx_ground_crack.png", 256)


def make_orb(size: int = 256):
    """Crisp plasma energy orb with swirling core & glowing corona for Divine 26 orbitals."""
    x, y, r, ang = make_grid(size)
    n = polar_noise(size, size, r, ang, 16, 8, 707)
    swirl = np.sin(ang * 3 + r * 9 + n * 2.5) * 0.5 + 0.5
    core = np.exp(-(r / 0.26) ** 2.4)
    ring = np.exp(-((r - 0.44) / 0.08) ** 2) * (0.45 + 0.55 * swirl)
    halo = np.exp(-(r / 0.58) ** 1.6) * 0.62
    alpha = np.clip(core * 1.3 + ring * 0.85 + halo, 0.0, 1.0)
    alpha *= np.clip((0.94 - r) / 0.16, 0.0, 1.0)
    rgba = np.zeros((size, size, 4), dtype=np.float32)
    rgba[..., 0] = np.clip(0.88 + 0.12 * core, 0, 1)
    rgba[..., 1] = np.clip(0.76 + 0.24 * core, 0, 1)
    rgba[..., 2] = 1.0
    rgba[..., 3] = alpha
    save_rgba(rgba, "fx_orb.png", 128)


if __name__ == "__main__":
    make_slash()
    make_crescent()
    make_shockwave()
    make_arcane_sigil()
    make_heal_lotus()
    make_flare()
    make_spark()
    make_beam_core()
    make_ground_crack()
    make_orb()
    total_kb = sum(p.stat().st_size for p in OUT.glob("*.png")) / 1024
    print(f"Total VFX pack size: {total_kb:.1f} KB")
