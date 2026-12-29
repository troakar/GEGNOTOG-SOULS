"""
Slice uploaded sprite sheets in `спрайты/` into clean web-ready assets:
- Removes the opaque checkerboard background from the 4x4 props JPEG using
  border-seeded flood fill + interior checkerboard-pattern hole removal + defringe.
- Centers and normalizes all four 4x4 transparent character face sheets to 1024x1024 RGBA.
"""
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / 'спрайты'
OUT_PROPS = ROOT / 'public' / 'assets' / 'props'
OUT_FACES = ROOT / 'public' / 'assets' / 'faces'
OUT_SPRITES = ROOT / 'public' / 'assets' / 'sprites'

PROP_GRID = [
    ['armchair', 'retro_pc', 'olivier_bowl', 'christmas_tree'],
    ['ozon_boxes', 'radiator', 'stool', 'tangerine_table'],
    ['sewing_machine', 'mayo_pedestal', 'wardrobe', 'santa_pigeon'],
    ['ozon_card', 'donation_box', 'floor_lamp', 'crowned_tangerine'],
]

GOGNITOG_GRID = [
    ['gognitog_bust', 'gognitog_icon', 'tangerine_altar', 'eye_banner'],
    ['gognitog_monolith', 'eye_obelisk', 'olivier_golem', 'leopard_throne'],
    ['olivier_monk', 'solar_eye', 'sacred_potato', 'cursed_tv'],
    ['tangerine_hand', 'buff_tangerine', 'mayo_chalice', 'gognitog_gargoyle'],
]

FACE_MAP = {
    'ROMA.png': 'roma.png',
    'TROAKAR.png': 'troakar.png',
    'АНЕКИМ.png': 'anekim.png',
    'ДАША.png': 'dasha.png',
}


def remove_checkerboard_bg(pil_img: Image.Image) -> Image.Image:
    """Remove light gray/white checkerboard background while preserving white object interiors."""
    rgba = np.array(pil_img.convert('RGBA'), dtype=np.uint8)
    h, w, _ = rgba.shape
    rgb = rgba[:, :, :3].astype(np.int16)

    cmax = rgb.max(axis=2)
    cmin = rgb.min(axis=2)
    sat = cmax - cmin
    lum = rgb.mean(axis=2)

    # Candidate background pixels: bright neutral gray or white
    cand = (sat <= 22) & (cmin >= 188)

    bg = np.zeros((h, w), dtype=bool)
    visited = np.zeros((h, w), dtype=bool)
    q = deque()

    # Seed from all 4 borders
    for x in range(w):
        if cand[0, x] and not visited[0, x]:
            visited[0, x] = True
            bg[0, x] = True
            q.append((0, x))
        if cand[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            bg[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if cand[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            bg[y, 0] = True
            q.append((y, 0))
        if cand[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            bg[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and cand[ny, nx]:
                visited[ny, nx] = True
                bg[ny, nx] = True
                q.append((ny, nx))

    # Interior enclosed checkerboard holes (legs of stool/table, radiator fins, etc.)
    # Only remove enclosed regions that genuinely contain BOTH checkerboard tones.
    for y in range(h):
        for x in range(w):
            if cand[y, x] and not visited[y, x]:
                region = []
                rq = deque([(y, x)])
                visited[y, x] = True
                light_cnt = 0
                mid_cnt = 0
                while rq:
                    cy, cx = rq.popleft()
                    region.append((cy, cx))
                    v = lum[cy, cx]
                    if v >= 245:
                        light_cnt += 1
                    elif 218 <= v <= 241:
                        mid_cnt += 1
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and cand[ny, nx]:
                            visited[ny, nx] = True
                            rq.append((ny, nx))
                area = len(region)
                if area >= 60 and light_cnt >= area * 0.16 and mid_cnt >= area * 0.16:
                    for ry, rx in region:
                        bg[ry, rx] = True

    alpha = np.where(bg, 0, 255).astype(np.uint8)

    # Defringe 1px bright-neutral border touching removed background
    bg_dilated = bg.copy()
    bg_dilated[1:, :] |= bg[:-1, :]
    bg_dilated[:-1, :] |= bg[1:, :]
    bg_dilated[:, 1:] |= bg[:, :-1]
    bg_dilated[:, :-1] |= bg[:, 1:]
    edge = (~bg) & bg_dilated

    soft_edge = edge & (sat <= 24) & (lum >= 210)
    alpha[soft_edge] = 0

    # Recompute 1px edge for gentle anti-aliasing
    new_bg = alpha == 0
    nb_dilated = new_bg.copy()
    nb_dilated[1:, :] |= new_bg[:-1, :]
    nb_dilated[:-1, :] |= new_bg[1:, :]
    nb_dilated[:, 1:] |= new_bg[:, :-1]
    nb_dilated[:, :-1] |= new_bg[:, 1:]
    aa_edge = (~new_bg) & nb_dilated & (sat <= 28) & (lum >= 190)
    alpha[aa_edge] = np.clip((255 - lum[aa_edge]) * 4.5, 40, 220).astype(np.uint8)

    rgba[:, :, 3] = alpha
    return Image.fromarray(rgba, 'RGBA')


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


def process_props() -> None:
    OUT_PROPS.mkdir(parents=True, exist_ok=True)
    OUT_SPRITES.mkdir(parents=True, exist_ok=True)
    src = SRC_DIR / 'ДЛЯ ЛКОАЦИЙ ДЕМО (НАДО УДАЛИТЬ ФОН).jfif'
    sheet = Image.open(src).convert('RGB')
    w, h = sheet.size
    print(f'Processing props sheet: {src.name} ({w}x{h})')

    for r in range(4):
        for c in range(4):
            x0 = round(c * w / 4)
            x1 = round((c + 1) * w / 4)
            y0 = round(r * h / 4)
            y1 = round((r + 1) * h / 4)
            cell = sheet.crop((x0, y0, x1, y1))
            cleaned = remove_checkerboard_bg(cell)
            fitted = trim_and_fit(cleaned, max_size=384, pad=6)
            name = PROP_GRID[r][c]
            out_path = OUT_PROPS / f'{name}.png'
            fitted.save(out_path, optimize=True)
            print(f'  prop -> {out_path.name} ({fitted.size[0]}x{fitted.size[1]})')

            if name == 'olivier_bowl':
                fitted.save(OUT_SPRITES / 'olivier.png', optimize=True)
                print('  copied -> public/assets/sprites/olivier.png')
            elif name == 'crowned_tangerine':
                fitted.save(OUT_SPRITES / 'tangerine.png', optimize=True)
                print('  copied -> public/assets/sprites/tangerine.png')


def process_faces() -> None:
    OUT_FACES.mkdir(parents=True, exist_ok=True)
    cell_size = 256
    for src_name, dst_name in FACE_MAP.items():
        src = SRC_DIR / src_name
        sheet = Image.open(src).convert('RGBA')
        w, h = sheet.size
        out = Image.new('RGBA', (cell_size * 4, cell_size * 4), (0, 0, 0, 0))
        for r in range(4):
            for c in range(4):
                x0 = round(c * w / 4)
                x1 = round((c + 1) * w / 4)
                y0 = round(r * h / 4)
                y1 = round((r + 1) * h / 4)
                cell = sheet.crop((x0, y0, x1, y1))
                bbox = cell.getbbox()
                if bbox:
                    head = cell.crop(bbox)
                    max_h = cell_size - 14
                    max_w = cell_size - 14
                    sc = min(max_w / head.width, max_h / head.height)
                    head = head.resize((max(1, round(head.width * sc)), max(1, round(head.height * sc))), Image.LANCZOS)
                    px = c * cell_size + (cell_size - head.width) // 2
                    py = r * cell_size + (cell_size - head.height - 6)
                    out.paste(head, (px, py), head)
        out_path = OUT_FACES / dst_name
        out.save(out_path, optimize=True)
        print(f'  face -> {out_path.name} ({out.size[0]}x{out.size[1]})')


def process_gognitog_props() -> None:
    OUT_PROPS.mkdir(parents=True, exist_ok=True)
    src = SRC_DIR / 'ГОГНИТОГ ПРИКОЛЫ.png'
    if not src.exists():
        print(f'Skipping missing {src.name}')
        return
    sheet = Image.open(src).convert('RGBA')
    w, h = sheet.size
    print(f'Processing Gognitog props sheet: {src.name} ({w}x{h})')

    for r in range(4):
        for c in range(4):
            x0 = round(c * w / 4)
            x1 = round((c + 1) * w / 4)
            y0 = round(r * h / 4)
            y1 = round((r + 1) * h / 4)
            cell = sheet.crop((x0, y0, x1, y1))
            fitted = trim_and_fit(cell, max_size=384, pad=6)
            name = GOGNITOG_GRID[r][c]
            out_path = OUT_PROPS / f'{name}.png'
            fitted.save(out_path, optimize=True)
            print(f'  gognitog -> {out_path.name} ({fitted.size[0]}x{fitted.size[1]})')


if __name__ == '__main__':
    process_props()
    process_gognitog_props()
    process_faces()
    print('Done!')
