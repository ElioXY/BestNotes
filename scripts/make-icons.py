"""Generate the BestNotes logo, app icons and splash screens from one drawing.

Run from the repo root:  python scripts/make-icons.py
Requires Pillow. The design mirrors src/components/Logo.tsx and public/icon.svg:
a cream page with a lime highlighter swipe on an ink-blue badge.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SS = 3072  # supersampled canvas
NAVY = (30, 53, 102)
BLUE = (53, 103, 184)
CREAM = (247, 244, 236)
INK = (30, 53, 102)


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def badge(size, radius_ratio=0.226):
    """Full-bleed diagonal-ish background, optionally with rounded corners."""
    img = Image.new("RGB", (size, size), NAVY)
    draw = ImageDraw.Draw(img)
    for y in range(size):
        draw.line([(0, y), (size, y)], fill=lerp(NAVY, BLUE, y / max(1, size - 1)))
    if radius_ratio <= 0:
        return img.convert("RGBA")
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * radius_ratio), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def page_layer(size):
    """Cream sheet with ruled lines, folded corner and a bookmark, rotated 5°."""
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    w, h = int(size * 0.469), int(size * 0.688)
    x, y = (size - w) // 2, int(size * 0.156)

    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle(
        [x + 10, y + 34, x + w + 10, y + h + 34], radius=int(w * 0.1), fill=(8, 18, 40, 120)
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(size * 0.012))
    layer = Image.alpha_composite(layer, shadow)

    sheet = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sheet)
    sd.rounded_rectangle([x, y, x + w, y + h], radius=int(w * 0.1), fill=(255, 253, 247, 255))
    # Warm bottom half, like paper in shade.
    sd.rounded_rectangle([x, y + h * 0.55, x + w, y + h], radius=int(w * 0.1), fill=(244, 237, 221, 255))
    layer = Image.alpha_composite(layer, sheet)

    d = ImageDraw.Draw(layer)
    fold = int(w * 0.2)
    d.polygon([(x + w - fold, y), (x + w, y + fold), (x + w - fold, y + fold)], fill=(231, 222, 203, 255))
    lx = x + int(w * 0.16)
    line_h = int(size * 0.0135)
    for i, (lw, ly) in enumerate([(0.68, 0.30), (0.54, 0.37), (0.68, 0.44)]):
        lw_px = int(w * lw)
        d.rounded_rectangle(
            [lx, y + int(h * ly), lx + lw_px, y + int(h * ly) + line_h],
            radius=line_h // 2,
            fill=(203, 214, 233, 255),
        )
    bw, bh = int(w * 0.15), int(h * 0.16)
    d.rounded_rectangle(
        [x + w - int(w * 0.30), y - int(h * 0.02), x + w - int(w * 0.30) + bw, y + bh],
        radius=int(bw * 0.2),
        fill=(242, 178, 60, 255),
    )
    return layer.rotate(5, resample=Image.Resampling.BICUBIC, center=(size // 2, size // 2))


def full_icon(size=SS, rounded=True):
    canvas = badge(size, 0.226 if rounded else 0)
    canvas = Image.alpha_composite(canvas, page_layer(size))
    swipe = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(swipe)
    start = (int(size * 0.188), int(size * 0.734))
    end = (int(size * 0.812), int(size * 0.688))
    width = int(size * 0.112)
    sd.line([start, end], fill=(201, 242, 107, 235), width=width)
    for p in (start, end):
        r = width // 2
        sd.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=(201, 242, 107, 235))
    return Image.alpha_composite(canvas, swipe)


def foreground(size=SS):
    """Adaptive-icon foreground: page + swipe, transparent, inside the safe zone."""
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    layer = page_layer_plain(size)
    canvas = Image.alpha_composite(canvas, layer)
    d = ImageDraw.Draw(canvas)
    width = int(size * 0.075)
    start = (int(size * 0.30), int(size * 0.735))
    end = (int(size * 0.72), int(size * 0.705))
    d.line([start, end], fill=(201, 242, 107, 235), width=width)
    for p in (start, end):
        r = width // 2
        d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=(201, 242, 107, 235))
    return canvas


def page_layer_plain(size):
    """Page scaled for the adaptive foreground (66% safe zone)."""
    inner = int(size * 0.62)
    small = page_layer(inner)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(small, ((size - inner) // 2, (size - inner) // 2), small)
    return canvas


def save(img, path, size):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.resize((size, size), Image.Resampling.LANCZOS).save(path, optimize=True)


def circular(img, size):
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, size - 1, size - 1], fill=255)
    out.paste(img, (0, 0), mask)
    return out


def make_splash(path):
    with Image.open(path) as im:
        w, h = im.size
    bg = Image.new("RGB", (w, h), CREAM)
    logo = master.resize((int(min(w, h) * 0.30), int(min(w, h) * 0.30)), Image.Resampling.LANCZOS)
    bg.paste(logo, ((w - logo.width) // 2, (h - logo.height) // 2), logo)
    bg.save(path, optimize=True)


master = full_icon()
ios = full_icon(rounded=False).convert("RGB")

# Web / PWA
save(master, ROOT / "public" / "icon-512.png", 512)
save(master, ROOT / "public" / "icon-192.png", 192)

# iOS (single-size asset catalog, 1024, no alpha)
ios.resize((1024, 1024), Image.Resampling.LANCZOS).save(
    ROOT / "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png", optimize=True
)

# Android legacy + round + adaptive foreground
density = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
fg_density = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}
res = ROOT / "android/app/src/main/res"
for name, px in density.items():
    folder = res / f"mipmap-{name}"
    save(master, folder / "ic_launcher.png", px)
    circular(master, SS).resize((px, px), Image.Resampling.LANCZOS).save(folder / "ic_launcher_round.png", optimize=True)
for name, px in fg_density.items():
    save(foreground(), res / f"mipmap-{name}" / "ic_launcher_foreground.png", px)

# Splash screens keep their original sizes.
for path in list(res.glob("drawable*/splash.png")) + list(
    (ROOT / "ios/App/App/Assets.xcassets/Splash.imageset").glob("splash-2732x2732*.png")
):
    make_splash(path)

print("icons written")
