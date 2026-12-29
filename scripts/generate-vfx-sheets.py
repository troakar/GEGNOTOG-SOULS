"""
Offline animated VFX flipbook generator (4x2 = 8 frames each, 512x256 total -> ~40-70 KB each).
True League-of-Legends style frame-by-frame energy animation with ZERO runtime CPU cost.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public" / "assets" / "vfx"
OUT.mkdir(parents=True, exist_ok=True)


def make_grid(size: int):
    y, x = np.mgrid[-1:1:complex(size), -1:1:complex(size)].astype(np.float32)
    r = np.sqrt(x * x + y * y)
    ang = np.arctan2(y, x)
    return x, y, r, ang


def polar_noise(r: np.ndarray, ang: np.ndarray, freq_ang: int, freq_r: int, seed: int) -> np.ndarray:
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


def save_sheet(frames, name: str, cols: int = 4, rows: int = 2):
    cs = frames[0].shape[0]
    sheet = np.zeros((rows * cs, cols * cs, 4), dtype=np.float32)
    for idx, fr in enumerate(frames):
        rr = idx // cols
        cc = idx % cols
        sheet[rr * cs:(rr + 1) * cs, cc * cs:(cc + 1) * cs] = np.clip(fr, 0.0, 1.0)
    img = Image.fromarray((sheet * 255).astype(np.uint8), mode="RGBA")
    path = OUT / name
    img.save(path, format="PNG", optimize=True, compress_level=9)
    print(f"wrote {name}: {img.size[0]}x{img.size[1]}, {path.stat().st_size / 1024:.1f} KB")


def make_slash_sheet(cs: int = 128, n: int = 8):
    """Animated wide sweeping LoL/anime sword slash: bold crescent grows -> roaring apex -> wispy shatter."""
    x, y, r, ang = make_grid(cs)
    frames = []
    rng = np.random.default_rng(11)
    sparks_seed = [(rng.uniform(-1.35, 1.35), rng.uniform(0.56, 0.92), rng.uniform(1.5, 4)) for _ in range(28)]

    for i in range(n):
        t = i / (n - 1)  # 0..1
        n1 = polar_noise(r, ang, 24, 10, 100 + i)
        # Wide dramatic crescent sweep spanning ~2.6 rad
        head = -0.25 + t * 1.95
        tail = -1.65 + max(0.0, t - 0.30) * 2.55
        in_arc = np.clip((ang - tail) / 0.32, 0, 1) * np.clip((head - ang) / 0.24, 0, 1)
        pos_in_arc = np.clip((ang - tail) / max(0.5, head - tail), 0, 1)

        outer_r = 0.89 - 0.12 * (ang / 1.55) ** 2
        thick = (0.38 * (1 - t * 0.42) + 0.10 * n1) * np.power(pos_in_arc, 0.45) * np.clip(1.15 - t * 0.4, 0.45, 1.0)
        inner_r = outer_r - thick
        band = np.clip((r - inner_r) / 0.08, 0, 1) * np.clip((outer_r - r) / 0.035, 0, 1)
        erode = np.clip(band - max(0.0, t - 0.35) * 0.95 * (1 - pos_in_arc) + n1 * 0.38 * (1 - t * 0.35), 0, 1)
        edge = np.exp(-((r - (outer_r - 0.025)) / 0.032) ** 2) * in_arc * np.power(pos_in_arc, 0.32) * (1 - t * 0.4)
        streak2 = np.exp(-((r - (outer_r - 0.16)) / 0.022) ** 2) * in_arc * np.power(pos_in_arc, 0.6) * (0.5 + 0.5 * n1)
        fade = 1.0 - max(0.0, (t - 0.66) / 0.34) ** 1.25

        alpha = np.clip((erode * in_arc * 0.95 + edge * 1.35 + streak2 * 0.72) * fade, 0, 1)
        alpha *= np.clip((0.96 - r) / 0.07, 0, 1)
        core = np.clip(edge * 1.3 + streak2 * 0.55 + erode * 0.25, 0, 1)

        rgba = np.zeros((cs, cs, 4), dtype=np.float32)
        rgba[..., 0] = 1.0
        rgba[..., 1] = np.clip(0.68 + 0.32 * core, 0, 1)
        rgba[..., 2] = np.clip(0.28 + 0.72 * core, 0, 1)
        rgba[..., 3] = alpha

        img = Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8), mode="RGBA")
        d = ImageDraw.Draw(img)
        for sa, sr, srad in sparks_seed:
            if tail < sa < head + 0.2 and t > 0.1:
                dr = sr + (t - 0.1) * 0.16
                if dr < 0.95:
                    px = int((np.cos(sa) * dr * 0.5 + 0.5) * cs)
                    py = int((np.sin(sa) * dr * 0.5 + 0.5) * cs)
                    s_a = int(max(0, (1 - (t - 0.12) / 0.92)) * 255)
                    sr_i = max(1, int(srad * (1 - t * 0.45)))
                    d.polygon([(px, py - sr_i * 2), (px + sr_i, py), (px, py + sr_i * 2), (px - sr_i, py)], fill=(255, 250, 225, s_a))
        frames.append(np.asarray(img, dtype=np.float32) / 255.0)
    save_sheet(frames, "fx_slash_sheet.png")


def make_explosion_sheet(cs: int = 128, n: int = 8):
    """Animated LoL-style energy impact burst: blinding star flash -> expanding plasma ring -> dispersing sparks."""
    x, y, r, ang = make_grid(cs)
    frames = []
    rng = np.random.default_rng(77)
    shards = [(i * (2 * np.pi / 12) + rng.uniform(-0.18, 0.18), rng.uniform(0.06, 0.14), rng.uniform(0.55, 0.95)) for i in range(12)]

    for i in range(n):
        t = i / (n - 1)
        nt = polar_noise(r, ang, 20, 8, 200 + i)
        # Expanding hot core shrinking out after frame 2
        core_r = 0.28 + t * 0.42
        core = np.exp(-(r / max(0.12, core_r)) ** 2.2) * np.clip(1.0 - t * 1.15, 0, 1)

        # Expanding jagged ring
        ring_r = 0.18 + t * 0.72
        ring_w = 0.14 * (1 - t * 0.55) + 0.03
        ring_warp = r + (nt - 0.5) * (0.08 + t * 0.08)
        ring = np.exp(-((ring_warp - ring_r) / ring_w) ** 2) * (1 - t * 0.72)

        # Spiky star flash on first 3 frames
        star = (
            np.exp(-(np.abs(y) / 0.045) ** 1.2) * np.exp(-(np.abs(x) / (0.85 * (1 - t * 0.6))) ** 1.4)
            + np.exp(-(np.abs(x) / 0.045) ** 1.2) * np.exp(-(np.abs(y) / (0.85 * (1 - t * 0.6))) ** 1.4)
        ) * max(0, 1 - t * 2.1)

        # Wispy smoke/plasma breakup
        breakup = np.clip((nt - t * 0.52) * 1.9, 0, 1)
        alpha = np.clip(core * 1.3 + ring * breakup * 1.15 + star * 1.1, 0, 1)
        alpha *= np.clip((0.96 - r) / 0.12, 0, 1) * (1 - t ** 2.2)
        hot = np.clip(core * 1.3 + star * 1.2 + ring * 0.5 * (1 - t), 0, 1)

        rgba = np.zeros((cs, cs, 4), dtype=np.float32)
        rgba[..., 0] = 1.0
        rgba[..., 1] = np.clip(0.55 + 0.45 * hot, 0, 1)
        rgba[..., 2] = np.clip(0.22 + 0.78 * hot, 0, 1)
        rgba[..., 3] = alpha

        # Flying radial spark shards
        img = Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8), mode="RGBA")
        d = ImageDraw.Draw(img)
        for sa, sl, spd in shards:
            d0 = 0.08 + t * spd * 0.78
            d1 = d0 + sl * (1 - t * 0.55)
            if d0 < 0.92:
                d1 = min(0.95, d1)
                x0, y0 = (np.cos(sa) * d0 * 0.5 + 0.5) * cs, (np.sin(sa) * d0 * 0.5 + 0.5) * cs
                x1, y1 = (np.cos(sa) * d1 * 0.5 + 0.5) * cs, (np.sin(sa) * d1 * 0.5 + 0.5) * cs
                al = int(max(0, 1 - t ** 1.6) * 255)
                d.line([(x0, y0), (x1, y1)], fill=(255, 245, 210, al), width=max(1, int(3 - t * 2)))
        frames.append(np.asarray(img, dtype=np.float32) / 255.0)
    save_sheet(frames, "fx_explosion_sheet.png")


def make_shockwave_sheet(cs: int = 128, n: int = 8):
    """Animated expanding crackling shockwave ring for radial slams & bass waves."""
    x, y, r, ang = make_grid(cs)
    frames = []
    for i in range(n):
        t = i / (n - 1)
        nt = polar_noise(r, ang, 30, 10, 300 + i)
        nt2 = polar_noise(r, ang, 60, 18, 400 + i)
        rr = 0.22 + t * 0.66
        r_warp = r + (nt - 0.5) * (0.045 + t * 0.06)
        rim = np.exp(-((r_warp - rr) / (0.055 * (1 - t * 0.35))) ** 2)
        teeth = np.sin(ang * 20 + t * 8.0 + nt2 * 4.0) * 0.5 + 0.5
        inner = np.exp(-((rr - np.minimum(r_warp, rr)) / (0.12 + 0.1 * nt)) ** 1.3) * (r_warp <= rr + 0.02).astype(np.float32) * (0.35 + 0.65 * teeth)
        gap_mask = np.clip((nt2 + (1 - t * 0.9)) * 1.4, 0, 1)
        fade = 1 - max(0, (t - 0.6) / 0.4) ** 1.4

        alpha = np.clip((rim * 1.25 + inner * 0.62) * gap_mask * fade, 0, 1)
        alpha *= np.clip((0.97 - r) / 0.1, 0, 1)
        hot = np.clip(rim * 1.2, 0, 1)

        rgba = np.zeros((cs, cs, 4), dtype=np.float32)
        rgba[..., 0] = np.clip(0.84 + 0.16 * hot, 0, 1)
        rgba[..., 1] = np.clip(0.84 + 0.16 * hot, 0, 1)
        rgba[..., 2] = 1.0
        rgba[..., 3] = alpha
        frames.append(rgba)
    save_sheet(frames, "fx_shockwave_sheet.png")


def make_orb_sheet(cs: int = 128, n: int = 8):
    """Seamless 8-frame looping swirling plasma energy orb with rotating corona flares."""
    x, y, r, ang = make_grid(cs)
    frames = []
    for i in range(n):
        phase = (i / n) * 2 * np.pi
        nt = polar_noise(r, ang + phase, 16, 8, 555)
        swirl = np.sin(ang * 3 + r * 9 - phase * 2 + nt * 2.2) * 0.5 + 0.5
        pulse = 1.0 + 0.09 * np.sin(phase * 2)
        core = np.exp(-(r / (0.26 * pulse)) ** 2.3)
        ring = np.exp(-((r - 0.46 * pulse) / 0.09) ** 2) * (0.4 + 0.6 * swirl)
        halo = np.exp(-(r / 0.6) ** 1.6) * 0.56
        flare = np.exp(-((np.sin(ang * 2 - phase)) ** 2) / 0.04) * np.exp(-(r / 0.68) ** 2) * 0.45

        alpha = np.clip(core * 1.3 + ring * 0.9 + halo + flare, 0, 1)
        alpha *= np.clip((0.94 - r) / 0.16, 0, 1)
        hot = np.clip(core * 1.3 + flare * 0.7, 0, 1)

        rgba = np.zeros((cs, cs, 4), dtype=np.float32)
        rgba[..., 0] = np.clip(0.86 + 0.14 * hot, 0, 1)
        rgba[..., 1] = np.clip(0.72 + 0.28 * hot, 0, 1)
        rgba[..., 2] = 1.0
        rgba[..., 3] = alpha
        frames.append(rgba)
    save_sheet(frames, "fx_orb_sheet.png")


def make_beam_sheet(cw: int = 256, ch: int = 64, n: int = 8):
    """Animated 4-frame-tall crackling plasma beam sheet (2x4 grid = 512x256 total)."""
    x = np.linspace(0, 1, cw, dtype=np.float32)[None, :]
    y = np.linspace(-1, 1, ch, dtype=np.float32)[:, None]
    ang = x * 2 * np.pi
    frames = []
    for i in range(n):
        phase = (i / n) * 2 * np.pi
        wobble = np.sin(ang * 3 + phase * 2) * 0.10 + np.sin(ang * 6 - phase) * 0.05
        arc1 = np.sin(ang * 4 - phase * 3 + 0.6) * 0.24 + np.sin(ang * 9 + phase) * 0.08
        arc2 = np.cos(ang * 5 + phase * 2) * 0.24 - np.sin(ang * 8 - phase) * 0.08

        core = np.exp(-((y + wobble * 0.3) / 0.18) ** 2)
        rib1 = np.exp(-((y - arc1) / 0.075) ** 2)
        rib2 = np.exp(-((y + arc2) / 0.075) ** 2)
        glow = np.exp(-(y / 0.56) ** 2) * 0.58

        hot = np.clip(core * 1.3 + (rib1 + rib2) * 0.45, 0, 1)
        alpha = np.clip(core * 1.2 + rib1 * 0.9 + rib2 * 0.9 + glow, 0, 1)
        alpha *= np.clip((0.97 - np.abs(y)) / 0.16, 0, 1)

        rgba = np.zeros((ch, cw, 4), dtype=np.float32)
        rgba[..., 0] = 1.0
        rgba[..., 1] = np.clip(0.76 + 0.24 * hot, 0, 1)
        rgba[..., 2] = np.clip(0.42 + 0.58 * hot, 0, 1)
        rgba[..., 3] = alpha
        frames.append(rgba)

    cols, rows = 2, 4
    sheet = np.zeros((rows * ch, cols * cw, 4), dtype=np.float32)
    for idx, fr in enumerate(frames):
        rr = idx // cols
        cc = idx % cols
        sheet[rr * ch:(rr + 1) * ch, cc * cw:(cc + 1) * cw] = np.clip(fr, 0, 1)
    img = Image.fromarray((sheet * 255).astype(np.uint8), mode="RGBA")
    path = OUT / "fx_beam_sheet.png"
    img.save(path, format="PNG", optimize=True, compress_level=9)
    print(f"wrote fx_beam_sheet.png: {img.size[0]}x{img.size[1]}, {path.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    make_slash_sheet()
    make_explosion_sheet()
    make_shockwave_sheet()
    make_orb_sheet()
    make_beam_sheet()
    print("Total sheets KB:", round(sum(p.stat().st_size for p in OUT.glob("*_sheet.png")) / 1024, 1))
