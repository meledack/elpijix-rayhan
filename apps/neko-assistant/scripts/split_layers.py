#!/usr/bin/env python3
"""
split_layers.py - Memecah gambar karakter Neko Assistant menjadi layer PNG transparan
yang siap dianimasikan (ukuran kanvas & posisi identik).

Layer yang dihasilkan (di public/assets/character/):
  - base_body.png          : karakter tanpa telinga kucing, bola mata, bulu mata, kacamata, alis
  - ear_left.png           : telinga kucing kiri (dari sudut pandang layar)
  - ear_right.png          : telinga kucing kanan
  - eyeballs.png           : iris/bola mata kiri & kanan (direkonstruksi di bawah bulu mata/kacamata)
  - glasses_and_lashes.png : bingkai kacamata, alis, dan bulu mata atas
  - eyelids_closed.png     : kelopak mata tertutup (untuk kedip) + salinan bingkai kacamata & alis

Pemakaian:
  python scripts/split_layers.py
  python scripts/split_layers.py --source assets/raw/character.png --out public/assets/character
  python scripts/split_layers.py --debug-dir tmp/debug   # simpan gambar pembanding

Dependensi: opencv-python, numpy, Pillow  (rembg opsional, dipakai hanya jika sumber belum transparan)
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

# --------------------------------------------------------------------------------------
# Kanvas desain. Semua koordinat di bawah memakai ruang 2048 x 2048.
# Jika gambar sumber berbeda ukuran, sumber diskalakan dulu ke 2048 x 2048.
# --------------------------------------------------------------------------------------
CANVAS = 2048
ROOT = Path(__file__).resolve().parent.parent

# ======================================================================================
# GEOMETRI KALIBRASI (koordinat 2048 x 2048, diukur dari assets/raw/character.png)
# ======================================================================================

# ---- Telinga kiri (layar) -------------------------------------------------------------
# Poligon luar dibuat sedikit lebih longgar ke arah luar agar tidak ada sisa piksel telinga.
EAR_LEFT_POLY = [
    (436, 40), (470, 42), (515, 76), (575, 108), (640, 143), (700, 180), (742, 212),
    # masuk sedikit ke area surai (tertutup base_body)
    (716, 248), (688, 268), (650, 306), (612, 356), (580, 412), (548, 468), (516, 524),
    (486, 580), (458, 632), (442, 668), (414, 666), (382, 630), (352, 600), (322, 568),
    (326, 540), (326, 500), (322, 465), (332, 430), (342, 392), (348, 340), (364, 316),
    (374, 250), (390, 180), (408, 112), (424, 66),
]
# Pita haluan (bow) yang berada DI DEPAN telinga kiri -> tetap di base_body, tidak ikut berputar
BOW_POLY = [
    (612, 140), (632, 122), (670, 116), (720, 120), (756, 132), (790, 138), (794, 178),
    (780, 210), (756, 232), (734, 240), (704, 230), (664, 216), (630, 200), (614, 178),
]
# Lengkung "kubah rambut" alami pengganti telinga kiri (bezier kubik, titik awal di siluet surai)
DOME_LEFT_BEZIER = [(404, 218), (450, 178), (505, 146), (568, 136)]
LEFT_EAR_PIVOT = (548, 452)  # titik putar kira-kira di pangkal telinga kiri

# ---- Telinga kanan (layar) ------------------------------------------------------------
EAR_RIGHT_POLY = [
    (1682, 20), (1708, 22), (1724, 70), (1740, 120), (1754, 165), (1768, 215), (1780, 255),
    (1798, 280), (1816, 294), (1830, 314), (1850, 330), (1866, 344), (1874, 370),
    (1876, 396), (1880, 426), (1882, 448), (1876, 472), (1862, 490), (1856, 506),
    (1856, 530), (1840, 552), (1838, 590), (1858, 610), (1870, 655), (1852, 686),
    (1760, 662), (1680, 642), (1618, 612), (1598, 560), (1598, 508), (1604, 458),
    (1610, 418), (1618, 360), (1628, 300), (1638, 235), (1650, 175), (1662, 115),
    (1670, 64),
]
# Lengkung kubah rambut kanan: dari garis surai atas (dekat takik) turun ke siluet samping
DOME_RIGHT_BEZIER = [(1416, 141), (1540, 192), (1730, 350), (1808, 580)]
RIGHT_EAR_PIVOT = (1700, 530)

# ---- Bola mata (iris) -----------------------------------------------------------------
IRIS_LEFT = dict(cx=762, cy=1120, rx=101, ry=97)
IRIS_RIGHT = dict(cx=1300, cy=1089, rx=124, ry=86)

# ---- Kacamata (hasil fit elips garis tengah bingkai) -----------------------------------
LENS_LEFT = dict(cx=731.7, cy=1175.4, rx=172.7, ry=99.8, angle=-2.8)
LENS_RIGHT = dict(cx=1282.1, cy=1142.4, rx=207.7, ry=92.9, angle=-2.8)
BRIDGE_PTS = [(900, 1173), (924, 1166), (948, 1159), (972, 1154), (996, 1153),
              (1020, 1154), (1044, 1156), (1068, 1162), (1090, 1168)]
GLASSES_TUBE_HALF_WIDTH = 16.0     # setengah lebar area pencarian garis bingkai (px)
GLASSES_BRIDGE_TUBE = 36           # ketebalan area pencarian jembatan kacamata (px)

# ---- Alis (polyline tertutup rapat mengikuti goresan alis) -----------------------------
BROW_LEFT_PTS = [(612, 923), (640, 910), (680, 892), (720, 879), (760, 863), (800, 843), (842, 821)]
BROW_RIGHT_PTS = [(1106, 974), (1140, 956), (1180, 940), (1220, 928), (1252, 922)]
BROW_BAND = 16

# ---- Zona bulu mata atas (poligon longgar; hanya piksel gelap non-iris yang diambil) ---
LASH_ZONE_LEFT = [
    (562, 1012), (606, 976), (668, 956), (740, 948), (810, 950), (870, 964), (916, 990),
    (944, 1032), (944, 1086), (918, 1140), (888, 1180), (862, 1198), (700, 1198),
    (652, 1198), (606, 1196), (574, 1168), (560, 1110),
]
LASH_ZONE_RIGHT = [
    (1082, 1090), (1098, 1020), (1134, 980), (1190, 950), (1260, 934), (1330, 930),
    (1400, 940), (1460, 962), (1512, 995), (1550, 1040), (1554, 1086), (1520, 1130),
    (1480, 1166), (1432, 1200), (1360, 1206), (1300, 1206), (1220, 1206), (1150, 1166),
    (1098, 1134),
]

# ---- Kelopak mata tertutup (z5): area mata + lengkung bulu mata saat berkedip ---------
SOCKET_LEFT = [
    (570, 1030), (600, 996), (660, 972), (740, 958), (820, 962), (880, 984), (920, 1014),
    (936, 1060), (924, 1110), (902, 1156), (866, 1192), (816, 1216), (762, 1226),
    (706, 1222), (654, 1210), (614, 1184), (588, 1150), (572, 1094),
]
SOCKET_RIGHT = [
    (1092, 1100), (1108, 1040), (1150, 994), (1210, 964), (1280, 950), (1350, 954),
    (1410, 974), (1462, 1000), (1512, 1026), (1544, 1052), (1544, 1092), (1502, 1128),
    (1470, 1166), (1420, 1200), (1350, 1228), (1280, 1236), (1214, 1226), (1164, 1200),
    (1120, 1160), (1090, 1130),
]
# Lengkung kelopak mata tertutup (kiri -> kanan), berbentuk cekungan lembut
CLOSED_ARC_LEFT = [(598, 1108), (635, 1143), (690, 1164), (752, 1171), (812, 1164),
                   (862, 1146), (896, 1120), (924, 1097)]
CLOSED_ARC_RIGHT = [(1122, 1104), (1160, 1132), (1215, 1152), (1280, 1160), (1350, 1154),
                    (1412, 1134), (1466, 1108), (1502, 1086)]
CLOSED_ARC_WIDTHS = [3.0, 8.0, 11.5, 13.5, 13.5, 11.5, 8.0, 3.0]
OUTLINE_COLOR = (74, 12, 38)       # warna garis siluet/alis (senada line-art asli)
CLOSED_LASH_COLOR = (52, 10, 26)   # warna garis bulu mata saat tertutup


# ======================================================================================
# UTILITAS MASKER & GAMBAR
# ======================================================================================
def poly_mask(points) -> np.ndarray:
    img = Image.new("L", (CANVAS, CANVAS), 0)
    ImageDraw.Draw(img).polygon([(int(round(x)), int(round(y))) for x, y in points], fill=255)
    return np.array(img) > 127


def ellipse_mask(cx, cy, rx, ry) -> np.ndarray:
    m = np.zeros((CANVAS, CANVAS), np.uint8)
    cv2.ellipse(m, (int(round(cx)), int(round(cy))), (int(round(rx)), int(round(ry))),
                0, 0, 360, 255, -1, cv2.LINE_8)
    return m > 127


def rot_ellipse_q(u, v, rx, ry, angle_deg):
    """Nilai q = 1 tepat di garis elips (dengan rotasi)."""
    a = math.radians(angle_deg)
    ux = u * math.cos(a) + v * math.sin(a)
    vy = -u * math.sin(a) + v * math.cos(a)
    return np.sqrt((ux / rx) ** 2 + (vy / ry) ** 2)


def ellipse_tube_mask(cx, cy, rx, ry, angle, half_width) -> np.ndarray:
    """Pita (band) di sekitar garis elips, lebar kira-kira 2*half_width piksel."""
    yy, xx = np.mgrid[0:CANVAS, 0:CANVAS]
    q = rot_ellipse_q(xx - cx, yy - cy, rx, ry, angle)
    mean_r = math.sqrt((rx * rx + ry * ry) / 2.0)
    return np.abs(q - 1.0) * mean_r <= half_width


def line_mask(points, thickness) -> np.ndarray:
    m = np.zeros((CANVAS, CANVAS), np.uint8)
    pts = np.array(points, dtype=np.int32).reshape(-1, 1, 2)
    cv2.polylines(m, [pts], False, 255, thickness, cv2.LINE_8)
    return m > 127


def bezier_points(ctrl, steps=80):
    """Kurva bezier orde berapa pun (de Casteljau), mengembalikan list titik."""
    pts = [np.array(p, dtype=np.float64) for p in ctrl]
    out = []
    for i in range(steps + 1):
        t = i / steps
        layer = pts[:]
        while len(layer) > 1:
            layer = [(1 - t) * layer[j] + t * layer[j + 1] for j in range(len(layer) - 1)]
        out.append(tuple(layer[0]))
    return out


def catmull_rom(points, samples_per_seg=14):
    pts = [np.array(p, dtype=np.float64) for p in points]
    ext = [pts[0] + (pts[0] - pts[1])] + pts + [pts[-1] + (pts[-1] - pts[-2])]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for s in range(samples_per_seg):
            t = s / samples_per_seg
            t2, t3 = t * t, t * t * t
            p = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
                       (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
            out.append(tuple(p))
    out.append(tuple(pts[-1]))
    return out


def erode(mask: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0:
        return mask
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * radius + 1, 2 * radius + 1))
    return cv2.erode(mask.astype(np.uint8), k, iterations=1) > 0


def ellipse_stroke_points(cx, cy, rx, ry, angle, steps=180):
    """Titik-titik garis elips berotasi (tertutup)."""
    a = math.radians(angle)
    ca, sa = math.cos(a), math.sin(a)
    pts = []
    for i in range(steps + 1):
        t = 2 * math.pi * i / steps
        px, py = rx * math.cos(t), ry * math.sin(t)
        pts.append((cx + px * ca - py * sa, cy + px * sa + py * ca))
    return pts


def dilate(mask: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0:
        return mask
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * radius + 1, 2 * radius + 1))
    return cv2.dilate(mask.astype(np.uint8), k, iterations=1) > 0


def blur01(mask: np.ndarray, sigma: float) -> np.ndarray:
    return cv2.GaussianBlur(mask.astype(np.float32), (0, 0), sigmaX=sigma, sigmaY=sigma)


def pyramid_fill(img: np.ndarray, valid: np.ndarray, min_size: int = 4) -> np.ndarray:
    """
    Mengisi piksel di luar `valid` dengan ekstrapolasi halus multi-resolusi
    (push-pull). Hanya memakai warna dari piksel valid, sehingga garis gelap di
    sekitar area tidak ikut "meleber" ke hasil isian.
    img   : float32 (H, W, 3) rentang 0..1
    valid : bool (H, W)
    """
    H, W = valid.shape
    if min(H, W) <= min_size:
        col = img[valid].mean(axis=0) if valid.any() else np.array([1.0, 0.76, 0.855], np.float32)
        return np.broadcast_to(col, (H, W, 3)).astype(np.float32).copy()
    # genapkan dimensi ke kelipatan 2
    H2, W2 = H + (H % 2), W + (W % 2)
    if (H2, W2) != (H, W):
        img_p = np.pad(img, ((0, H2 - H), (0, W2 - W), (0, 0)), mode="edge")
        val_p = np.pad(valid, ((0, H2 - H), (0, W2 - W)), mode="edge")
    else:
        img_p, val_p = img, valid
    v = val_p.astype(np.float32)
    num = img_p * v[..., None]
    num_c = num.reshape(H2 // 2, 2, W2 // 2, 2, 3).sum(axis=(1, 3))
    den_c = v.reshape(H2 // 2, 2, W2 // 2, 2).sum(axis=(1, 3))
    valid_c = den_c > 0
    img_c = np.zeros_like(num_c)
    img_c[valid_c] = num_c[valid_c] / den_c[valid_c][:, None]
    coarse = pyramid_fill(img_c, valid_c, min_size=min_size)
    up = cv2.resize(coarse, (W2, H2), interpolation=cv2.INTER_LINEAR)
    result = np.where(val_p[..., None], img_p, up)
    return result[:H, :W].astype(np.float32)


def draw_stroke_alpha(points, thickness) -> np.ndarray:
    """Goresan polyline anti-alias (supersampling 2x) -> alpha float (H, W)."""
    pts = np.array(points, dtype=np.float64)
    pad = int(thickness) + 8
    x0 = max(0, int(pts[:, 0].min()) - pad)
    y0 = max(0, int(pts[:, 1].min()) - pad)
    x1 = min(CANVAS, int(pts[:, 0].max()) + pad)
    y1 = min(CANVAS, int(pts[:, 1].max()) + pad)
    ss = 2
    w, h = x1 - x0, y1 - y0
    m = np.zeros((h * ss, w * ss), np.uint8)
    p = ((pts - [x0, y0]) * ss).astype(np.int32).reshape(-1, 1, 2)
    cv2.polylines(m, [p], False, 255, int(round(thickness * ss)), cv2.LINE_AA)
    m = cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
    full = np.zeros((CANVAS, CANVAS), np.float32)
    full[y0:y1, x0:x1] = m
    return full


def draw_tapered_arc(points, widths) -> np.ndarray:
    """Lengkung meruncing (tebal di tengah, tipis di ujung) -> alpha float (H, W)."""
    dense = catmull_rom(points, samples_per_seg=16)
    # interpolasi lebar sepanjang kurva berdasarkan panjang busur
    dense_np = np.array(dense)
    seg = np.sqrt(((dense_np[1:] - dense_np[:-1]) ** 2).sum(axis=1))
    cum = np.concatenate([[0], np.cumsum(seg)])
    total = cum[-1] if cum[-1] > 0 else 1.0
    w_src = np.array(widths, dtype=np.float64)
    # posisi titik kontrol di sepanjang kurva (perkiraan merata per segmen)
    ctrl_pos = np.linspace(0, total, len(points))
    radii = np.interp(cum, ctrl_pos, w_src) / 2.0
    x0 = max(0, int(dense_np[:, 0].min()) - 24)
    y0 = max(0, int(dense_np[:, 1].min()) - 24)
    x1 = min(CANVAS, int(dense_np[:, 0].max()) + 24)
    y1 = min(CANVAS, int(dense_np[:, 1].max()) + 24)
    ss = 3
    w, h = x1 - x0, y1 - y0
    m = np.zeros((h * ss, w * ss), np.uint8)
    for (px, py), rad in zip(dense, radii):
        c = (int(round((px - x0) * ss)), int(round((py - y0) * ss)))
        cv2.circle(m, c, max(1, int(round(rad * ss))), 255, -1, cv2.LINE_AA)
    m = cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
    full = np.zeros((CANVAS, CANVAS), np.float32)
    full[y0:y1, x0:x1] = np.clip(m * 1.15, 0, 1)
    return full


# ======================================================================================
# PEMUATAN SUMBER
# ======================================================================================
def load_source(path: Path) -> np.ndarray:
    """Muat gambar sumber -> RGBA float 2048x2048 (0..1), latar putih/rembg bila perlu."""
    if not path.exists():
        raise FileNotFoundError(f"Gambar sumber tidak ditemukan: {path}")
    im = Image.open(path).convert("RGBA")
    arr = np.asarray(im)
    alpha = arr[..., 3].astype(np.float32) / 255.0
    if float((alpha < 0.98).mean()) < 0.02:
        # Gambar tampaknya berlatar solid (mis. JPG) -> coba hapus latar dengan rembg
        removed = None
        try:
            from rembg import remove  # type: ignore
            removed = remove(im)
            print("[i] Latar dihapus dengan rembg.")
        except Exception as exc:  # pragma: no cover
            print(f"[!] rembg tidak tersedia ({exc}); memakai penghapus latar putih sederhana.")
        if removed is not None:
            im = removed.convert("RGBA")
        else:
            a = np.asarray(im.convert("RGB")).astype(np.int16)
            white = (a[..., 0] > 242) & (a[..., 1] > 242) & (a[..., 2] > 242)
            flood = np.zeros(white.shape, np.uint8)
            flood[white] = 255
            # hanya putih yang terhubung ke tepi gambar yang dianggap latar
            ff = flood.copy()
            mask_ff = np.zeros((white.shape[0] + 2, white.shape[1] + 2), np.uint8)
            for sx in range(0, white.shape[1], 16):
                if ff[0, sx] == 255:
                    cv2.floodFill(ff, mask_ff, (sx, 0), 128)
                if ff[-1, sx] == 255:
                    cv2.floodFill(ff, mask_ff, (sx, white.shape[0] - 1), 128)
            for sy in range(0, white.shape[0], 16):
                if ff[sy, 0] == 255:
                    cv2.floodFill(ff, mask_ff, (0, sy), 128)
                if ff[sy, -1] == 255:
                    cv2.floodFill(ff, mask_ff, (white.shape[1] - 1, sy), 128)
            al = np.where(ff == 128, 0, 255).astype(np.uint8)
            out = np.dstack([np.asarray(im.convert("RGB")), al])
            im = Image.fromarray(out, "RGBA")
    if im.size != (CANVAS, CANVAS):
        print(f"[i] Sumber {im.size} diskalakan ke {CANVAS}x{CANVAS}.")
        im = im.resize((CANVAS, CANVAS), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255.0


def save_rgba(path: Path, rgb: np.ndarray, alpha: np.ndarray) -> None:
    # Piksel transparan dibuat hitam pekat agar PNG terkompresi kecil
    a = np.clip(alpha, 0, 1)
    a[a < 0.004] = 0.0
    rgb_clean = np.where(a[..., None] > 0, np.clip(rgb, 0, 1), 0.0)
    arr = np.dstack([rgb_clean, a[..., None]])
    im = Image.fromarray((arr * 255.0 + 0.5).astype(np.uint8))
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, optimize=True)


def wpaint(rgb: np.ndarray, alpha: np.ndarray, mask: np.ndarray, color, op: float = 1.0) -> None:
    """Cat warna solid di atas kanvas RGBA (in-place)."""
    a = np.clip(mask * op, 0, 1)
    col = np.array(color, dtype=np.float32) / 255.0
    rgb[:] = rgb * (1 - a[..., None]) + col * a[..., None]
    alpha[:] = np.maximum(alpha, a)


# ======================================================================================
# PIPELINE PEMISAHAN LAYER
# ======================================================================================
def build_layers(src: np.ndarray, debug_dir: Path | None = None) -> dict:
    rgb_src = src[..., :3].astype(np.float32)
    a_src = src[..., 3].astype(np.float32)
    r, g, b = rgb_src[..., 0], rgb_src[..., 1], rgb_src[..., 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    opaque = a_src > 0.5

    # ---------- 1. Masker bola mata / kacamata / alis / bulu mata ----------
    iris_left = ellipse_mask(**IRIS_LEFT)
    iris_right = ellipse_mask(**IRIS_RIGHT)
    iris = iris_left | iris_right

    purpleish = ((b - g) > 0.105) & (b > 0.35) & (r < 0.97)

    glass_band = (ellipse_tube_mask(**LENS_LEFT, half_width=GLASSES_TUBE_HALF_WIDTH) |
                  ellipse_tube_mask(**LENS_RIGHT, half_width=GLASSES_TUBE_HALF_WIDTH) |
                  line_mask(BRIDGE_PTS, GLASSES_BRIDGE_TUBE))
    # garis kacamata = piksel gelap di dalam pita; iris ungu (b-g besar) tidak ikut
    glass_line_raw = glass_band & (lum < 0.59) & ((b - g) < 0.16) & (a_src > 0.35)
    # hanya komponen besar (cincin lensa kiri/kanan + jembatan); buang serpihan rambut/iris
    n_g, lab_g, st_g, _ = cv2.connectedComponentsWithStats(glass_line_raw.astype(np.uint8), 8)
    keep_g = [i for i in range(1, n_g) if st_g[i, cv2.CC_STAT_AREA] >= 500]
    glass_line = np.isin(lab_g, keep_g)
    glass_mask = dilate(glass_line, 2) & dilate(glass_band, 2) & (glass_line | ~purpleish)

    brow_band = line_mask(BROW_LEFT_PTS, BROW_BAND) | line_mask(BROW_RIGHT_PTS, BROW_BAND)
    brow_line = brow_band & (lum < 0.56) & ((b - g) < 0.14) & (a_src > 0.35)
    brow_mask = dilate(brow_line, 1) & dilate(brow_band, 2)

    lash_zone = poly_mask(LASH_ZONE_LEFT) | poly_mask(LASH_ZONE_RIGHT)
    lash_core = (((lum < 0.285) | ((lum < 0.46) & ((r - g) < 0.195))) &
                 (~purpleish) & (a_src > 0.5))
    # hanya komponen bulu mata utama (bukan pupil/tepi iris gelap di dalam zona)
    n_l, lab_l, st_l, _ = cv2.connectedComponentsWithStats((lash_core & lash_zone).astype(np.uint8), 8)
    keep_l = [i for i in range(1, n_l) if st_l[i, cv2.CC_STAT_AREA] >= 1200]
    lash_line = np.isin(lab_l, keep_l)
    lash_mask = dilate(lash_line, 2) & dilate(lash_zone, 2) & ~purpleish

    z6_mask = lash_mask | glass_mask | brow_mask          # semua yang masuk layer depan
    z6_static = glass_mask | brow_mask                    # kacamata + alis (tidak ikut kedip)

    # ---------- 2. eyeballs.png ----------
    # Ambil piksel iris asli; area yang tertutup bulu mata/kacamata direkonstruksi
    # dengan ekstrapolasi halus dari piksel iris di sekitarnya.
    valid_iris = iris & ~z6_mask
    iris_fill = pyramid_fill(rgb_src, valid_iris)
    eyeballs_rgb = np.where(valid_iris[..., None], rgb_src, iris_fill)
    eyeballs_a = np.clip(blur01(iris, 0.7), 0, 1)

    # ---------- 3. base_body.png ----------
    base_rgb = rgb_src.copy()
    base_a = a_src.copy()

    # 3a. Hapus isi rongga mata (iris, bulu mata, kacamata, alis) lalu isi dengan
    #     warna kulit halus (skin_fill) agar tidak ada sisa/garis yang tertinggal.
    eye_remove = iris | z6_mask

    # Klasifikasi rambut pink/maroon (dipakai untuk memisahkan poni dari kelopak mata
    # dan dari area kosong yang diisi kulit).
    pink_hair = opaque & (r > 0.62) & ((r - g) > 0.105) & ((b - g) > 0.032) & (lum > 0.45)
    maroon_hair = opaque & (r < 0.88) & (lum < 0.66) & ((r - g) > 0.085) & ((b - g) > 0.085)
    hair_class = pink_hair | maroon_hair

    skin_like = (opaque & (r > 0.9) & (g > 0.68) & (b > 0.64) & ((r - g) < 0.22) & (lum > 0.6))
    white_like = (opaque & (lum > 0.86) & (b > g - 0.012) & ((r - g) < 0.055) & (np.abs(r - b) < 0.06))
    skin_region = np.zeros((CANVAS, CANVAS), bool)
    skin_region[820:1400, 470:1720] = True

    # Piksel "tinta mata" (tepi iris ungu, bayangan kelopak, sisa garis mata) di dalam
    # rongga mata yang bukan rambut/putih/skin -> dihapus dari base_body dan diisi kulit.
    socket = poly_mask(SOCKET_LEFT) | poly_mask(SOCKET_RIGHT)
    eye_ink = socket & opaque & ~hair_class & ~white_like & ~skin_like
    eye_remove = iris | z6_mask | eye_ink

    valid_skin = skin_like & skin_region & ~dilate(eye_remove, 5) & ~dilate(hair_class, 2)
    skin_fill = pyramid_fill(rgb_src, valid_skin)
    base_rgb = np.where(eye_remove[..., None], skin_fill, base_rgb)

    # 3b. Telinga kiri & kanan: buat "lubang" di base_body selebar siluet telinga penuh.
    #     Karena telinga (z1/z2) berada DI BELAKANG base_body (z3), pada posisi diam
    #     telinga terlihat utuh persis seperti gambar asli melalui lubang ini. Tepi
    #     lubang dibuat sedikit lembut (≈1px) agar luluhan alpha mulus saat berputar.
    bow_mask_full = poly_mask(BOW_POLY)
    holeL = poly_mask(EAR_LEFT_POLY) & ~bow_mask_full   # bow tetap di base (di depan telinga)
    holeR = poly_mask(EAR_RIGHT_POLY)
    hole_soft_L = np.clip(blur01(holeL, 0.8), 0, 1)
    hole_soft_R = np.clip(blur01(holeR, 0.8), 0, 1)
    base_a = base_a * (1.0 - hole_soft_L) * (1.0 - hole_soft_R)
    # inti lubang dipastikan benar-benar transparan
    base_a[erode(holeL, 2)] = 0.0
    base_a[erode(holeR, 2)] = 0.0

    # Rapikan tepi alpha (hindari halo) & pastikan area luar tetap transparan
    base_a = np.where(base_a < 0.02, 0.0, base_a)

    # ---------- 4. Layer telinga (di belakang base_body) ----------
    # Layer telinga memuat piksel asli di dalam siluet telinga + "margin" di sekelilingnya
    # (berisi piksel asli rambut/latar). Margin tersembunyi di belakang base saat diam dan
    # menutup celah saat telinga berputar (twitch) walau telinga berada di belakang base.
    EAR_ROTATE_MARGIN = 52  # px kanvas 2048 — cukup untuk rotasi ±6–8° di sekitar pivot

    def expand_mask(mask: np.ndarray, radius: float) -> np.ndarray:
        dist = cv2.distanceTransform((~mask).astype(np.uint8), cv2.DIST_L2, 5)
        return dist <= radius

    earL_rot = expand_mask(holeL | bow_mask_full, EAR_ROTATE_MARGIN)
    earR_rot = expand_mask(holeR, EAR_ROTATE_MARGIN)

    earL_layer_rgb = rgb_src.copy()
    # Area pita haluan (bow) yang masuk area putar telinga: ganti salinan piksel bow
    # dengan isian lembut dari sekitar telinga agar bow tidak tampak ganda saat berkedut
    # (bow asli tetap berada di base_body dan tidak ikut berputar).
    bow_in_rot = earL_rot & dilate(bow_mask_full, 2)
    valid_ear_fill = earL_rot & ~dilate(bow_mask_full, 4) & opaque
    if bow_in_rot.any() and valid_ear_fill.any():
        bow_fill = pyramid_fill(rgb_src, valid_ear_fill)
        earL_layer_rgb = np.where(bow_in_rot[..., None], bow_fill, earL_layer_rgb)
    earL_layer_a = a_src * np.clip(blur01(earL_rot, 0.8), 0, 1)

    earR_layer_rgb = rgb_src.copy()
    earR_layer_a = a_src * np.clip(blur01(earR_rot, 0.8), 0, 1)

    # ---------- 5. glasses_and_lashes.png (z6) ----------
    z6_rgb = rgb_src.copy()
    z6_alpha = a_src * np.clip(blur01(z6_mask, 0.6), 0, 1)

    # ---------- 6. eyelids_closed.png (z5) ----------
    # 6a. Area kelopak = rongga mata, TETAPI piksel rambut/poni (pink/maroon) dikecualikan
    #     agar poni tetap terlihat di atas kelopak seperti aslinya. Karena base_body di
    #     area mata sudah diisi skin_fill yang sama, tepi lembut menyatu mulus.
    eye_core = iris | lash_mask
    # Piksel rambut yang dipotong hanya yang berada di luar inti mata (iris + bulu mata),
    # sehingga kelopak selalu menutup penuh bola mata, tetapi poni di sudut tetap terlihat.
    hair_cut = hair_class & ~dilate(eye_core, 16)
    z5_mask = socket & opaque & ~dilate(hair_cut, 1)
    z5_soft = np.clip(blur01(z5_mask, 1.8), 0, 1)
    hair_soft = np.clip(blur01(dilate(hair_cut, 1), 1.0), 0, 1)
    z5_a = np.clip(z5_soft * (1.0 - hair_soft * 1.1), 0, 1)
    z5_rgb = skin_fill.copy()

    # 6b. Lengkung bulu mata tertutup
    arcL = draw_tapered_arc(CLOSED_ARC_LEFT, CLOSED_ARC_WIDTHS)
    arcR = draw_tapered_arc(CLOSED_ARC_RIGHT, CLOSED_ARC_WIDTHS)
    arcs = np.clip(arcL + arcR, 0, 1)
    wpaint(z5_rgb, z5_a, arcs, CLOSED_LASH_COLOR, 1.0)

    # 6c. Bingkai kacamata & jembatan digambar ulang dengan garis elips hasil fit
    #     (bersih, tanpa serpihan rambut yang menempel pada cincin asli)
    dt_g = cv2.distanceTransform(glass_line.astype(np.uint8), cv2.DIST_L2, 3)
    frame_thick = float(np.clip(np.percentile(dt_g[glass_line], 75) * 2.2, 5.0, 10.5))
    frame_rgb = tuple(float(v) for v in np.median(rgb_src[glass_line], axis=0))  # 0..1
    ringL = draw_stroke_alpha(ellipse_stroke_points(**LENS_LEFT), frame_thick)
    ringR = draw_stroke_alpha(ellipse_stroke_points(**LENS_RIGHT), frame_thick)
    bridge = draw_stroke_alpha(catmull_rom(BRIDGE_PTS, 10), frame_thick * 0.95)
    frames = np.clip(ringL + ringR + bridge, 0, 1)
    wpaint(z5_rgb, z5_a, frames, tuple(c * 255.0 for c in frame_rgb), 1.0)

    # 6d. Salinan piksel alis asli agar alis tidak hilang saat kedip
    brow_alpha = a_src * np.clip(blur01(brow_mask, 0.6), 0, 1)
    z5_rgb = z5_rgb * (1 - brow_alpha[..., None]) + rgb_src * brow_alpha[..., None]
    z5_a = np.maximum(z5_a, brow_alpha)

    layers = {
        "base_body": (base_rgb, base_a),
        "ear_left": (earL_layer_rgb, earL_layer_a),
        "ear_right": (earR_layer_rgb, earR_layer_a),
        "eyeballs": (eyeballs_rgb, eyeballs_a),
        "glasses_and_lashes": (z6_rgb, z6_alpha),
        "eyelids_closed": (z5_rgb, z5_a),
    }

    meta = {
        "canvas": CANVAS,
        "ear_left_pivot": LEFT_EAR_PIVOT,
        "ear_right_pivot": RIGHT_EAR_PIVOT,
        "ear_left_origin_css": "26.8% 22.1%",   # 548/2048, 452/2048
        "ear_right_origin_css": "83.0% 25.9%",  # 1700/2048, 530/2048
        "eye_center_css": "50.4% 54.0%",        # pusat kedua mata
    }

    if debug_dir is not None:
        debug_dir.mkdir(parents=True, exist_ok=True)
        write_debug(debug_dir, layers, src)
    return {"layers": layers, "meta": meta}


def composite(layers, order, bg=(0.96, 0.97, 0.98)):
    """Gabungkan layer sesuai urutan z-index untuk pengecekan visual."""
    out = np.empty((CANVAS, CANVAS, 3), np.float32)
    out[:] = bg
    for name in order:
        rgb, a = layers[name]
        al = np.clip(a, 0, 1)[..., None]
        out = out * (1 - al) + rgb * al
    return out


def to_png(img: np.ndarray) -> Image.Image:
    return Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8))


def write_debug(debug_dir: Path, layers: dict, src: np.ndarray) -> None:
    src_rgb = src[..., :3]
    order = ["ear_left", "ear_right", "base_body", "eyeballs", "glasses_and_lashes"]
    # Saat kedip: eyeballs (z4) & glasses_and_lashes (z6) disembunyikan, eyelids_closed (z5) tampil
    blink_order = ["ear_left", "ear_right", "base_body", "eyelids_closed"]
    rest = composite(layers, order)
    blink = composite(layers, blink_order)
    # perbesar area wajah / mata untuk evaluasi
    def crop_face(arr, box=(430, 880, 1640, 1330)):
        x0, y0, x1, y1 = box
        return arr[y0:y1, x0:x1]
    to_png(src_rgb).resize((900, 900), Image.LANCZOS).save(debug_dir / "00_source.jpg", quality=90)
    to_png(rest).resize((900, 900), Image.LANCZOS).save(debug_dir / "01_rest_composite.jpg", quality=90)
    to_png(blink).resize((900, 900), Image.LANCZOS).save(debug_dir / "02_blink_composite.jpg", quality=90)
    to_png(crop_face(rest)).save(debug_dir / "03_face_rest.jpg", quality=90)
    to_png(crop_face(blink)).save(debug_dir / "04_face_blink.jpg", quality=90)
    to_png(crop_face(src_rgb)).save(debug_dir / "05_face_source.jpg", quality=90)
    for name, (rgb, a) in layers.items():
        layer_only = np.empty((CANVAS, CANVAS, 3), np.float32)
        layer_only[:] = (0.94, 0.95, 0.96)
        al = np.clip(a, 0, 1)[..., None]
        layer_only = layer_only * (1 - al) + rgb * al
        to_png(layer_only).resize((900, 900), Image.LANCZOS).save(debug_dir / f"layer_{name}.jpg", quality=88)


# ======================================================================================
# MAIN
# ======================================================================================
def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Pisahkan karakter Neko menjadi layer animasi.")
    parser.add_argument("--source", default=str(ROOT / "assets" / "raw" / "character.png"),
                        help="Gambar karakter sumber (default: assets/raw/character.png)")
    parser.add_argument("--out", default=str(ROOT / "public" / "assets" / "character"),
                        help="Folder keluaran layer PNG")
    parser.add_argument("--debug-dir", default=None,
                        help="Opsional: folder untuk menyimpan gambar pembanding hasil komposisi")
    args = parser.parse_args(argv)

    source = Path(args.source)
    out_dir = Path(args.out)
    print(f"[1/3] Memuat sumber: {source}")
    src = load_source(source)
    print(f"      Ukuran kanvas kerja: {CANVAS}x{CANVAS}")

    print("[2/3] Memisahkan layer (inpainting & rekonstruksi)...")
    result = build_layers(src, Path(args.debug_dir) if args.debug_dir else None)

    print(f"[3/3] Menulis layer PNG ke {out_dir}")
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, (rgb, a) in result["layers"].items():
        path = out_dir / f"{name}.png"
        save_rgba(path, rgb, a)
        im = Image.open(path)
        arr = np.asarray(im)
        visible = int((arr[..., 3] > 8).sum())
        print(f"      - {name}.png  {im.size[0]}x{im.size[1]}  {path.stat().st_size/1024:7.1f} KB  "
              f"piksel terlihat: {visible}")

    meta = result["meta"]
    print("\nSelesai. Semua layer memakai kanvas & koordinat yang sama.")
    print(f"  Pivot telinga kiri (CSS) : {meta['ear_left_origin_css']}  (px 2048: {meta['ear_left_pivot']})")
    print(f"  Pivot telinga kanan (CSS): {meta['ear_right_origin_css']}  (px 2048: {meta['ear_right_pivot']})")
    print(f"  Pusat mata (CSS)         : {meta['eye_center_css']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
