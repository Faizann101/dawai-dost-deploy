"""
Synthetic demo prescriptions: fake clinic, fake patient, marked SAMPLE. Safe for the repo and the demo.

    python tools/make_demo_prescriptions.py
Writes test_images/demo_1.png .. demo_3.png and tests/fixtures/transcripts/demo_N.json
(the typed lines, for replay mode and tests).

demo_1  clean, English shorthand: the golden path (only food/duration flags expected)
demo_2  Hindi + Tamil (romanized) mixed with shorthand, one SOS with a written maximum
demo_3  deliberately tricky: 1-1-1 written with BD, a syrup with no amount, a smudged digit
"""
from __future__ import annotations

import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")


def font(name: str, size: int):
    for cand in (FONT_DIR / name, Path("C:/Windows/Fonts/arial.ttf")):
        if cand.exists():
            return ImageFont.truetype(str(cand), size)
    return ImageFont.load_default()


DEMOS = {
    "demo_1": {
        "patient": "Demo Patient A   Age: 54 / M", "date": "15/12/2026",
        "dx": "Dx: Acid reflux, cough",
        "lines": ["Tab Pan 40 1-0-1 AC x 5 days",
                  "Tab Dolo 650 1-0-1 PC x 3 days",
                  "Syp Ascoril LS 5 ml TDS PC x 5 days",
                  "Tab Cetzine 10mg 0-0-1 x 5 days"],
        "messy": 0.0,
    },
    "demo_2": {
        "patient": "Demo Patient B   Age: 67 / F", "date": "15/12/2026",
        "dx": "Dx: T2DM, HTN, nausea",
        "lines": ["Tab Metfor 500 subah 1, raat 1 khane ke baad x 30 din",
                  "Cap Omez 20 1-0-0 khali pet x 14 days",
                  "Tab Amlong 5 1-0-0 sapadukku apram x 30 days",
                  "Tab Ondem 4 1 tab SOS max 3/day"],
        "messy": 0.4,
    },
    "demo_3": {
        "patient": "Demo Patient C   Age: 8 / M", "date": "15/12/2026",
        "dx": "Dx: Wheeze, URTI",
        "lines": ["Tab Montair LC 1-1-1 BD x 5 days",
                  "Syp Benadryl TDS x 5 days",
                  "Tab Azithral 250 OD PC x 3 days",
                  "Tab Paracip 500 1-0-1 PC x ? days"],
        "messy": 0.8,
    },
}


def draw(name: str, spec: dict, seed: int) -> Image.Image:
    rnd = random.Random(seed)
    W, H = 1240, 1754   # A4 at 150 dpi
    img = Image.new("RGB", (W, H), (250, 248, 242))
    d = ImageDraw.Draw(img)
    # header (printed)
    d.rectangle([0, 0, W, 170], fill=(232, 240, 252))
    d.text((70, 40), "SUNRISE FAMILY CLINIC  (SAMPLE)", font=font("DejaVuSans-Bold.ttf", 46), fill=(30, 60, 120))
    d.text((70, 105), "Dr. A. Demo, MBBS   Reg. No. SAMPLE-000   Ph: 00000 00000",
           font=font("DejaVuSans.ttf", 26), fill=(60, 80, 120))
    d.line([60, 190, W - 60, 190], fill=(30, 60, 120), width=3)
    pen = font("DejaVuSans-Oblique.ttf", 36)
    ink = (20, 30, 110)
    d.text((70, 220), spec["patient"], font=pen, fill=ink)
    d.text((W - 360, 220), spec["date"], font=pen, fill=ink)
    d.text((70, 290), spec["dx"], font=pen, fill=ink)
    d.text((70, 380), "Rx", font=font("DejaVuSerif-Bold.ttf", 64), fill=ink)
    # medicine lines, handwritten-ish: oblique font, slight drift and rotation
    y = 490
    for n, line in enumerate(spec["lines"], 1):
        jitter = spec["messy"]
        size = 40 + rnd.randint(-2, 2)
        layer = Image.new("RGBA", (W, 90), (0, 0, 0, 0))
        ImageDraw.Draw(layer).text((10, 10), f"{n}.  {line}", font=font("DejaVuSans-Oblique.ttf", size), fill=ink + (255,))
        layer = layer.rotate(rnd.uniform(-1.6, 1.6) * jitter, resample=Image.BICUBIC, expand=False)
        img.paste(layer, (90 + int(rnd.uniform(-15, 15) * jitter), y), layer)
        y += 120 + int(rnd.uniform(-8, 12) * jitter)
    d.text((70, y + 60), "Review after 5 days if not better.", font=pen, fill=ink)
    d.text((W - 420, H - 260), "Signature (sample)", font=font("DejaVuSans-Oblique.ttf", 30), fill=ink)
    # watermark
    wm = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # kept clear of the medicine lines so it cannot be read as part of one
    ImageDraw.Draw(wm).text((130, 1330), "SAMPLE - NOT A REAL PRESCRIPTION",
                           font=font("DejaVuSans-Bold.ttf", 52), fill=(200, 40, 40, 80))
    img = Image.alpha_composite(img.convert("RGBA"), wm).convert("RGB")
    d = ImageDraw.Draw(img)
    d.text((70, H - 90), "Synthetic demo document made for Dawai Dost testing. Not for dispensing.",
           font=font("DejaVuSans.ttf", 24), fill=(150, 40, 40))
    if spec["messy"] >= 0.8:   # a light smudge for the tricky one
        img = img.filter(ImageFilter.GaussianBlur(0.6))
    return img


def main():
    out_img = ROOT / "test_images"
    out_fx = ROOT / "tests" / "fixtures" / "transcripts"
    out_img.mkdir(exist_ok=True)
    out_fx.mkdir(parents=True, exist_ok=True)
    for k, (name, spec) in enumerate(DEMOS.items(), 1):
        draw(name, spec, seed=k).save(out_img / f"{name}.png")
        (out_fx / f"{name}.json").write_text(json.dumps({
            "prescription_id": f"rx_{name}", "source": "manual",
            "_note": "The exact lines printed on the synthetic demo image.",
            "lines": [{"line_index": i, "text": t} for i, t in enumerate(spec["lines"], 1)]},
            indent=2, ensure_ascii=False), encoding="utf-8")
        print("wrote", out_img / f"{name}.png")


if __name__ == "__main__":
    main()
