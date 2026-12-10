"""Bake original, repeat-safe interior surfaces into a portable browser asset file."""

import base64
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

SIZE = 512
DESTINATION = Path(__file__).resolve().parent
RNG = np.random.default_rng(114198)
AXIS = (np.arange(SIZE, dtype=np.float32) + 0.5) / SIZE
U, V = np.meshgrid(AXIS, AXIS)


def smooth(value):
    something = np.clip(value, 0, 1)
    return something * something * (3 - 2 * something)


def tiled_noise(cols, rows):
    """Interpolate a grid with periodic samples on each edge."""
    grid = RNG.standard_normal((rows, cols)).astype(np.float32)
    x, y = U * cols, V * rows
    i, j = x.astype(np.int32), y.astype(np.int32)
    mix_x, mix_y = smooth(x - i), smooth(y - j)
    west, east = i % cols, (i + 1) % cols
    north, south = j % rows, (j + 1) % rows
    a = grid[north, west] * (1 - mix_x) + grid[north, east] * mix_x
    b = grid[south, west] * (1 - mix_x) + grid[south, east] * mix_x
    return a * (1 - mix_y) + b * mix_y


def distance_to_grid(value):
    return np.abs((value + 0.5) % 1 - 0.5)


def distance_on_tile(value, center):
    return (value - center + 0.5) % 1 - 0.5


def shade(base, contrast, shift=(1, 1, 1)):
    return np.asarray(base)[None, None, :] + contrast[:, :, None] * np.asarray(shift)[None, None, :]


def color_image(rgb):
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB")


def wood(base):
    rows = 6
    course = (V * rows).astype(np.int32)
    row_y = V * rows % 1
    x_offsets = np.array([0.05, 0.71, 0.36, 0.91, 0.48, 0.16])
    end = (U * 2 + x_offsets[course]) % 1
    column = (U * 2 + x_offsets[course]).astype(np.int32) % 2
    saw_marks = RNG.uniform(-12, 12, (rows, 2))[course, column]

    shifting = tiled_noise(5, 23) * 0.007 + tiled_noise(3, 11) * 0.009
    dark_knots = np.zeros_like(U)
    for row in (0, 2, 3, 5):
        center_x = RNG.uniform(0, 1)
        center_y = (row + RNG.uniform(0.26, 0.74)) / rows
        dx, dy = distance_on_tile(U, center_x), distance_on_tile(V, center_y)
        dense = np.exp(-(dx / 0.082) ** 2 - (dy / 0.033) ** 2)
        fine = np.exp(-(dx / 0.029) ** 2 - (dy / 0.015) ** 2)
        shifting += dy * dense * 1.44
        dark_knots += 16 * fine + 7 * dense * np.cos(np.hypot(dx * 42, dy * 90) * 7)

    grain = np.sin(2 * np.pi * ((V + shifting) * 64 + tiled_noise(2, 10) * 0.24))
    finer = np.sin(2 * np.pi * ((V + shifting * 0.93) * 151 + tiled_noise(4, 45) * 0.15))
    pores = tiled_noise(12, 230)
    daylight = tiled_noise(5, 15) * 5 + tiled_noise(15, 58) * 3
    seam_v = distance_to_grid(row_y)
    seam_u = distance_to_grid(end)
    seams = 27 * (1 - smooth(seam_v / 0.020)) + 26 * (1 - smooth(seam_u / 0.009))
    lip = 9 * np.exp(-((row_y - 0.030) / 0.012) ** 2) + 7 * np.exp(-((end - 0.014) / 0.009) ** 2)
    nails = np.exp(-((seam_u - 0.032) / 0.006) ** 2) * (
        np.exp(-((row_y - 0.16) / 0.025) ** 2) + np.exp(-((row_y - 0.84) / 0.025) ** 2)
    )
    surface = daylight + saw_marks + 4.3 * grain + 2.8 * finer + 4.5 * pores
    return color_image(shade(base, surface - dark_knots - seams + lip - 17 * nails, (1.1, 0.90, 0.69)))


def plaster():
    washed = tiled_noise(3, 6) * 9 + tiled_noise(9, 12) * 4 + tiled_noise(32, 31) * 2.6
    ridges = tiled_noise(39, 13)
    dry = RNG.normal(0, 1, U.shape)
    pinholes = np.where(dry < -2.22, dry * 3.0, 0)
    return color_image(shade((177, 172, 155), washed + ridges * 2.2 + dry * 1.65 + pinholes, (1.04, 1, 0.95)))


def trim():
    grain = tiled_noise(4, 77) * 5 + tiled_noise(8, 164) * 3 + tiled_noise(4, 11) * 3
    scuffs = tiled_noise(22, 39) + RNG.normal(0, 0.85, U.shape)
    return color_image(shade((84, 61, 43), grain + scuffs, (1.15, 1, 0.73)))


def stone_tile(base, alternate):
    count = 4
    tile_x, tile_y = U * count, V * count
    i, j = tile_x.astype(np.int32), tile_y.astype(np.int32)
    buff = RNG.uniform(-9, 9, (count, count))[j, i]
    cloudy = tiled_noise(5, 8) * 11 + tiled_noise(18, 21) * 4.5 + tiled_noise(65, 61) * 2.3
    brushed = tiled_noise(150, 14) * 1.2 + RNG.normal(0, 1.25, U.shape)
    ripple = tiled_noise(3, 10) * 2.6 + tiled_noise(13, 16) * 0.85
    thin_veins = np.exp(-((np.sin(tile_y * 6 + tile_x * 2 + ripple)) / 0.16) ** 2)
    line = np.minimum(distance_to_grid(tile_x), distance_to_grid(tile_y))
    grout = 1 - smooth((line - 0.012) / 0.017)
    bevel = np.exp(-((line - 0.031) / 0.011) ** 2) * 9
    contrast = cloudy + buff + brushed + bevel - thin_veins * 5.8
    contrast -= ((i + j) % 2) * alternate
    rgb = shade(base, contrast)
    grout_rgb = shade((71, 68, 60), brushed + cloudy * 0.28)
    return color_image(rgb * (1 - grout[:, :, None]) + grout_rgb * grout[:, :, None])


def pavement():
    mottle = tiled_noise(4, 4) * 10 + tiled_noise(13, 14) * 5 + tiled_noise(43, 45) * 4
    aggregate = RNG.standard_normal(U.shape)
    worn = np.clip(tiled_noise(6, 12), 0, 1) * 9
    darker = np.exp(-((distance_on_tile(U, 0.62) / 0.18) ** 2) - ((distance_on_tile(V, 0.28) / 0.125) ** 2))
    streak = np.exp(-((distance_on_tile(U, 0.44 + tiled_noise(3, 9) * 0.043)) / 0.018) ** 2) * 4
    grime = 12 * darker + streak
    pitting = -12 * (aggregate < -1.9) + 5 * (aggregate > 1.95)
    fine = aggregate * 2.7
    return color_image(shade((122, 123, 117), mottle + fine + pitting - grime + worn, (0.95, 1, 0.93)))


def weave(base):
    warp_center = distance_to_grid(U * 128)
    weft_center = distance_to_grid(V * 128)
    row = (V * 128).astype(np.int32)
    col = (U * 128).astype(np.int32)
    warp = np.exp(-(warp_center / 0.33) ** 2)
    weft = np.exp(-(weft_center / 0.33) ** 2)
    over = (col + row) % 2
    response = (warp * over + weft * (1 - over)) * 13
    cotton = (warp + weft) * 4 + response + tiled_noise(31, 27) * 3
    low = tiled_noise(6, 8) * 5
    return color_image(shade(base, cotton + low + RNG.normal(0, 1.8, U.shape) - 10))


def carpet():
    fiber = np.asarray(weave((119, 119, 119)))[:, :, 0].astype(np.float32) - 119
    u, v = U - 0.5, V - 0.5
    edge = np.maximum(np.abs(u), np.abs(v))
    tone = np.zeros_like(U)
    narrow = ((edge > 0.439) & (edge < 0.461)) | ((edge > 0.378) & (edge < 0.389))
    outer = (edge > 0.363) & (edge < 0.456)
    center = np.maximum(np.abs(u) * 1.09, np.abs(v) * 0.9)
    medallion = np.abs(u) + np.abs(v) * 1.1
    tone += np.where(outer, 1, 0)
    tone += np.where(narrow, 1, 0)
    branch = np.sin(U * np.pi * 42) * np.sin(V * np.pi * 42)
    tone = np.where((edge > 0.400) & (edge < 0.442) & (branch > 0.23), 3, tone)
    centerwork = ((medallion < 0.369) & (medallion > 0.341)) | ((medallion < 0.24) & (medallion > 0.213))
    tone = np.where(centerwork, 2, tone)
    aster = (distance_to_grid(U * 19) + distance_to_grid(V * 19) < 0.3) & (center < 0.35)
    tone = np.where(aster & ~centerwork, 3, tone)
    tone = np.where((medallion < 0.13) & (branch > 0.05), 3, tone)
    palette = np.array([(78, 66, 51), (111, 68, 57), (156, 124, 79), (128, 105, 71)])
    sides = smooth((0.5 - edge) / 0.025) * 0.69 + 0.31
    color = palette[tone.astype(np.int32)].astype(np.float32)
    return color_image(color * sides[:, :, None] + (fiber * 0.62)[:, :, None])


def marble():
    slow = tiled_noise(3, 3)
    rolling = tiled_noise(6, 7)
    d = U * 3 - V * 2 + slow * 0.38 + rolling * 0.145
    thin = distance_to_grid(d * 2) + 0.024 * tiled_noise(14, 16)
    border = distance_to_grid(d) * 2 + 0.021 * tiled_noise(21, 15)
    major = np.exp(-(border / 0.085) ** 2) * 29
    ribbon = np.exp(-(thin / 0.055) ** 2) * (10 + smooth(rolling) * 12)
    shadow = np.exp(-((thin + 0.138) / 0.065) ** 2) * 12
    fog = slow * 11 + rolling * 7 + tiled_noise(16, 16) * 4 + tiled_noise(49, 46) * 1.8
    return color_image(shade((171, 176, 169), fog - major - ribbon - shadow, (1, 1.12, 1.15)))


def webp_url(image):
    output = io.BytesIO()
    image.save(output, "WEBP", quality=87, method=6)
    return "data:image/webp;base64," + base64.b64encode(output.getvalue()).decode("ascii")


def main():
    tiles = {
        "wood": wood((126, 94, 63)),
        "ash": wood((166, 141, 103)),
        "plaster": plaster(),
        "tile": stone_tile((157, 152, 132), 17),
        "slate": stone_tile((105, 115, 111), 9),
        "concrete": pavement(),
        "rug": carpet(),
        "fabric": weave((89, 100, 97)),
        "marble": marble(),
        "trim": trim(),
    }
    mapping = {key: webp_url(image) for key, image in tiles.items()}
    js = DESTINATION / "materials3d.js"
    js.write_text("window.HouseMaterials = Object.freeze(" + json.dumps(mapping, indent=2) + ");\n")
    sheet = Image.new("RGB", (768, 1024))
    for index, image in enumerate(tiles.values()):
        sheet.paste(image.resize((256, 256), Image.Resampling.LANCZOS), ((index % 3) * 256, (index // 3) * 256))
    sheet.save(DESTINATION / "materials3d-preview.jpg", "JPEG", quality=90)
    print(f"Baked {len(mapping)} materials ({js.stat().st_size:,} bytes).")


if __name__ == "__main__":
    main()
