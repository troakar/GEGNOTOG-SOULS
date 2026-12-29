"""
Slice the 2x2 green-screen creature sheet `Gemini_Generated_Image_32dc3b567a8a86c9.jpeg`
into 4 clean transparent RGBA PNGs in `public/assets/creatures/`.
Requires Pillow and NumPy.
"""
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'Gemini_Generated_Image_32dc3b567a8a86c9.jpeg'
OUT = ROOT / 'public' / 'assets' / 'creatures'

GRID = [
    ['dante', 'dante_ragnarok'],
    ['nyusya', 'mascot_1c'],
]


def remove_greenscreen(pil_img: Image.Image) -> Image.Image:
    rgba = np.array(pil_img.convert('RGBA'), dtype=np.int16)
    h, w, _ = rgba.shape
    r = rgba[:, :, 0]
    g = rgba[:, :, 1]
    b = rgba[:, :, 2]

    max_rb = np.maximum(r, b)
    green_excess = g - max_rb

    # Outer border-seeded flood fill for JPEG green-screen background
    cand_outer = (g > 115) & (green_excess > 38)
    bg = np.zeros((h, w), dtype=bool)
    visited = np.zeros((h, w), dtype=bool)
    q = deque()

    for x in range(w):
        for y in (0, h - 1):
            if cand_outer[y, x] and not visited[y, x]:
                visited[y, x] = True
                bg[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if cand_outer[y, x] and not visited[y, x]:
                visited[y, x] = True
                bg[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        if cy > 0 and not visited[cy - 1, cx] and cand_outer[cy - 1, cx]:
            visited[cy - 1, cx] = True
            bg[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < h and not visited[cy + 1, cx] and cand_outer[cy + 1, cx]:
            visited[cy + 1, cx] = True
            bg[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and not visited[cy, cx - 1] and cand_outer[cy, cx - 1]:
            visited[cy, cx - 1] = True
            bg[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < w and not visited[cy, cx + 1] and cand_outer[cy, cx + 1]:
            visited[cy, cx + 1] = True
            bg[cy, cx + 1] = True
            q.append((cy, cx + 1))

    # Enclosed interior green holes (between legs, arms, papers, tail)
    cand_hole = (g > 135) & (green_excess > 55) & (~visited)
    for y in range(h):
        for x in range(w):
            if cand_hole[y, x] and not visited[y, x]:
                region = []
                rq = deque([(y, x)])
                visited[y, x] = True
                while rq:
                    cy, cx = rq.popleft()
                    region.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and cand_hole[ny, nx]:
                            visited[ny, nx] = True
                            rq.append((ny, nx))
                if len(region) >= 35:
                    for ry, rx in region:
                        bg[ry, rx] = True

    alpha = np.where(bg, 0, 255).astype(np.int16)

    # 1px dilated edge feathering
    edge1 = bg.copy()
    edge1[1:, :] |= bg[:-1, :]
    edge1[:-1, :] |= bg[1:, :]
    edge1[:, 1:] |= bg[:, :-1]
    edge1[:, :-1] |= bg[:, 1:]
    border1 = (~bg) & edge1

    feather = border1 & (green_excess > 18)
    alpha[feather] = np.clip((42 - green_excess[feather]) * 9, 0, 255)

    # 2px dilated edge despill so no neon-green halo remains
    edge2 = edge1.copy()
    edge2[1:, :] |= edge1[:-1, :]
    edge2[:-1, :] |= edge1[1:, :]
    edge2[:, 1:] |= edge1[:, :-1]
    edge2[:, :-1] |= edge1[:, 1:]
    border2 = (~bg) & edge2

    despill = border2 & (green_excess > 4)
    g[despill] = np.minimum(g[despill], max_rb[despill])

    # Remove tiny leftover 1px green fringe pixels adjacent to now-transparent feather
    trans = alpha <= 24
    edge3 = trans.copy()
    edge3[1:, :] |= trans[:-1, :]
    edge3[:-1, :] |= trans[1:, :]
    edge3[:, 1:] |= trans[:, :-1]
    edge3[:, :-1] |= trans[:, 1:]
    border3 = (~trans) & edge3
    extra_despill = border3 & (green_excess > 6)
    g[extra_despill] = np.minimum(g[extra_despill], max_rb[extra_despill])

    out = np.stack([
        np.clip(r, 0, 255),
        np.clip(g, 0, 255),
        np.clip(b, 0, 255),
        np.clip(alpha, 0, 255),
    ], axis=2).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def trim_and_fit(img: Image.Image, max_size: int = 384, pad: int = 6) -> Image.Image:
    bbox = img.getbbox()
    if bbox is None:
        return img
    x0, y0, x1, y1 = bbox
    x0 = max(0, x0 - pad)
    y0 = max(0, y0 - pad)
    x1 = min(img.width, x1 + pad)
    y1 = min(img.height, y1 + pad)
    cropped = img.crop((x0, y0, x1, y1))
    cw, ch = cropped.size
    scale = min(1.0, max_size / max(cw, ch))
    if scale < 1.0:
        cropped = cropped.resize((max(1, round(cw * scale)), max(1, round(ch * scale))), Image.LANCZOS)
    return cropped


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    sheet = Image.open(SRC).convert('RGB')
    w, h = sheet.size
    print(f'Slicing {SRC.name} ({w}x{h}) -> {OUT}')
    for r in range(2):
        for c in range(2):
            x0 = round(c * w / 2)
            x1 = round((c + 1) * w / 2)
            y0 = round(r * h / 2)
            y1 = round((r + 1) * h / 2)
            cell = sheet.crop((x0, y0, x1, y1))
            cleaned = remove_greenscreen(cell)
            fitted = trim_and_fit(cleaned, max_size=384, pad=6)
            name = GRID[r][c]
            out_path = OUT / f'{name}.png'
            fitted.save(out_path, optimize=True)
            print(f'  -> {out_path.name} ({fitted.size[0]}x{fitted.size[1]})')


if __name__ == '__main__':
    main()
