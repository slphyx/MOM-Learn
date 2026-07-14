#!/usr/bin/env python3
"""Draw synthetic Giemsa-style slides, with their YOLO labels, for the public demo.

Real patient slides carry consent and copyright obligations that a public
repository cannot honour, so the demo that ships with the code is drawn, not
photographed. These images are good enough to exercise the app — five classes,
several cells per field, plausible crenation and staining artefacts — and are
obviously not clinical material.

    python make_sample_slides.py      # writes images/sample_*.jpg + labels/sample_*.txt
    python make_data.py               # then rebuild data.js as usual

Swap them for your own slides whenever you are ready; nothing else depends on them.
"""

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
IMAGES = ROOT / "www" / "images"   # Shiny serves www/
LABELS = ROOT / "labels"

W, H = 1600, 1000
CLASSES = ["ATS", "QN", "Ring", "Schiz", "Troph"]

PLASMA = (238, 236, 226)      # unstained background
RBC = (150, 152, 196)         # Giemsa-stained red cell
RBC_PALE = (176, 178, 214)    # central pallor
CHROMATIN = (58, 40, 120)     # dark blue-purple nucleus
CYTO = (110, 112, 178)        # parasite cytoplasm
PIGMENT = (72, 56, 38)        # haemozoin


def jitter(colour, amount=12):
    """Real staining varies in *depth*, not in hue. Shifting the channels apart
    turns a smear into a bag of sweets, so shift them together and let only a
    whisper of hue drift through."""
    lum = random.randint(-amount, amount)
    hue = random.randint(-3, 3)
    r, g, b = colour
    return (
        max(0, min(255, r + lum + hue)),
        max(0, min(255, g + lum)),
        max(0, min(255, b + lum - hue)),
    )


def rbc_shape(draw, cx, cy, r, crenated=False):
    """A red cell: a disc with central pallor, sometimes with a spiky margin."""
    body = jitter(RBC)
    pale = jitter(RBC_PALE)
    if crenated:
        pts = []
        spikes = random.randint(9, 13)
        for i in range(spikes * 2):
            ang = math.pi * i / spikes
            rad = r * (1.0 if i % 2 == 0 else 0.78)
            pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
        draw.polygon(pts, fill=body)
    else:
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=body)
    pr = r * random.uniform(0.42, 0.55)
    ox = cx + random.uniform(-r * 0.08, r * 0.08)
    oy = cy + random.uniform(-r * 0.08, r * 0.08)
    draw.ellipse([ox - pr, oy - pr, ox + pr, oy + pr], fill=pale)


def draw_ring(draw, cx, cy, r):
    """Thin ring of cytoplasm with one chromatin dot. No pigment yet."""
    rr = r * 0.42
    draw.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=CYTO, width=int(r * 0.11))
    d = r * 0.16
    ox, oy = cx + rr * 0.75, cy - rr * 0.55
    draw.ellipse([ox - d, oy - d, ox + d, oy + d], fill=CHROMATIN)


def draw_troph(draw, cx, cy, r):
    """Bulkier, irregular cytoplasm; pigment starting to show."""
    rr = r * 0.5
    pts = []
    for i in range(9):
        ang = 2 * math.pi * i / 9
        rad = rr * random.uniform(0.7, 1.15)
        pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
    draw.polygon(pts, fill=CYTO)
    d = r * 0.2
    draw.ellipse([cx - rr * 0.4 - d, cy - d, cx - rr * 0.4 + d, cy + d], fill=CHROMATIN)
    p = r * 0.09
    for _ in range(3):
        px = cx + random.uniform(-rr * 0.5, rr * 0.5)
        py = cy + random.uniform(-rr * 0.5, rr * 0.5)
        draw.ellipse([px - p, py - p, px + p, py + p], fill=PIGMENT)


def draw_schiz(draw, cx, cy, r):
    """Several merozoites in one cell, around a clump of pigment."""
    n = random.randint(8, 14)
    for i in range(n):
        ang = 2 * math.pi * i / n + random.uniform(-0.2, 0.2)
        rad = r * random.uniform(0.25, 0.55)
        mx, my = cx + rad * math.cos(ang), cy + rad * math.sin(ang)
        d = r * 0.15
        draw.ellipse([mx - d, my - d, mx + d, my + d], fill=CHROMATIN)
    p = r * 0.17
    draw.ellipse([cx - p, cy - p, cx + p, cy + p], fill=PIGMENT)


def draw_ats(draw, cx, cy, r):
    """Artesunate-exposed: condensed, pyknotic; chromatin balled up, pigment scattered."""
    d = r * 0.26
    draw.ellipse([cx - d, cy - d, cx + d, cy + d], fill=CHROMATIN)
    dd = r * 0.36
    draw.ellipse([cx - dd, cy - dd, cx + dd, cy + dd], outline=CYTO, width=int(r * 0.06))
    p = r * 0.07
    for _ in range(4):
        px = cx + random.uniform(-r * 0.4, r * 0.4)
        py = cy + random.uniform(-r * 0.4, r * 0.4)
        draw.ellipse([px - p, py - p, px + p, py + p], fill=PIGMENT)


def draw_qn(draw, cx, cy, r):
    """Quinine-exposed: vacuolised cytoplasm, pigment clumped together."""
    rr = r * 0.52
    draw.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=CYTO)
    for _ in range(4):                      # the vacuoles
        vx = cx + random.uniform(-rr * 0.5, rr * 0.5)
        vy = cy + random.uniform(-rr * 0.5, rr * 0.5)
        v = r * random.uniform(0.1, 0.19)
        draw.ellipse([vx - v, vy - v, vx + v, vy + v], fill=RBC_PALE)
    p = r * 0.16
    draw.ellipse([cx - rr * 0.4 - p, cy + rr * 0.2 - p,
                  cx - rr * 0.4 + p, cy + rr * 0.2 + p], fill=PIGMENT)
    d = r * 0.15
    draw.ellipse([cx + rr * 0.35 - d, cy - rr * 0.3 - d,
                  cx + rr * 0.35 + d, cy - rr * 0.3 + d], fill=CHROMATIN)


PARASITES = {"Ring": draw_ring, "Troph": draw_troph, "Schiz": draw_schiz,
             "ATS": draw_ats, "QN": draw_qn}


def make_slide(name, infected, seed):
    """One field: a crowd of red cells, some of them infected."""
    random.seed(seed)
    img = Image.new("RGB", (W, H), PLASMA)
    draw = ImageDraw.Draw(img)

    cells = []          # (cx, cy, r)
    tries = 0
    while len(cells) < 90 and tries < 4000:
        tries += 1
        r = random.uniform(46, 60)
        cx = random.uniform(r, W - r)
        cy = random.uniform(r, H - r)
        # Cells may touch, but must not sit on top of each other.
        if any(math.hypot(cx - x, cy - y) < (r + rr) * 0.82 for x, y, rr in cells):
            continue
        cells.append((cx, cy, r))

    for cx, cy, r in cells:
        rbc_shape(draw, cx, cy, r, crenated=random.random() < 0.45)

    # Choose which cells are infected, keeping them apart so the boxes stay distinct.
    boxes = []
    hosts = []
    for cls in infected:
        for _ in range(200):
            cx, cy, r = random.choice(cells)
            if any(math.hypot(cx - hx, cy - hy) < 190 for hx, hy in hosts):
                continue
            hosts.append((cx, cy))
            PARASITES[cls](draw, cx, cy, r)
            pad = r * 1.12
            boxes.append((cls, cx - pad, cy - pad, cx + pad, cy + pad))
            break

    img = img.filter(ImageFilter.GaussianBlur(0.9))   # soften the vector edges

    # Film grain. Without it the flat fills read as clip art at any zoom level.
    noise = Image.effect_noise((W, H), 12).convert("L")
    img = Image.blend(img, Image.merge("RGB", (noise, noise, noise)), 0.06)

    # A few out-of-focus specks of debris, as on any real smear.
    spek = ImageDraw.Draw(img)
    for _ in range(25):
        x, y = random.uniform(0, W), random.uniform(0, H)
        d = random.uniform(2, 7)
        spek.ellipse([x - d, y - d, x + d, y + d], fill=jitter((120, 110, 120), 25))
    img = img.filter(ImageFilter.GaussianBlur(0.5))

    IMAGES.mkdir(exist_ok=True)
    LABELS.mkdir(exist_ok=True)
    img.save(IMAGES / f"{name}.jpg", quality=88)

    lines = []
    for cls, x1, y1, x2, y2 in boxes:
        cid = CLASSES.index(cls)
        lines.append(f"{cid} {((x1 + x2) / 2) / W:.6f} {((y1 + y2) / 2) / H:.6f} "
                     f"{(x2 - x1) / W:.6f} {(y2 - y1) / H:.6f}")
    (LABELS / f"{name}.txt").write_text("\n".join(lines) + "\n")
    print(f"{name}.jpg  {len(boxes)} cells: {', '.join(infected)}")


if __name__ == "__main__":
    # Every class appears often enough that a round of the quiz is not repetitive.
    plan = [
        ("sample_01", ["Ring", "Ring", "Troph", "Schiz"], 1),
        ("sample_02", ["ATS", "ATS", "QN", "Ring"], 2),
        ("sample_03", ["QN", "QN", "Troph", "Schiz"], 3),
        ("sample_04", ["Schiz", "Ring", "ATS", "Troph"], 4),
        ("sample_05", ["Troph", "QN", "ATS", "Ring"], 5),
        ("sample_06", ["Ring", "Schiz", "QN", "ATS"], 6),
    ]
    for name, infected, seed in plan:
        make_slide(name, infected, seed)
    print("\nNow run:  python make_data.py")
