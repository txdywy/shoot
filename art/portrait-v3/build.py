"""Prepare small transparent portraits from the credited photographs in README.md.

Usage: python build.py SOURCE_DIR OUTPUT_DIR   (requires Pillow)
Source files named lebron.jpg, allen.jpg, lillard.jpg, richardson.jpg.
Only framing, edge masks and whole-image color correction: no face reshaping.
"""
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

# crop (x, y, width), silhouette in 320px design coordinates, brightness and RGB gains
FRAMES = {
    "lebron": ((490, 240, 1470), [
        (0,236),(26,211),(54,193),(75,178),(87,172),(94,165),(93,150),(90,134),
        (90,112),(91,87),(93,65),(100,51),(110,41),(127,32),(146,28),(164,25),
        (184,30),(195,39),(202,54),(208,69),(210,89),(212,117),(218,135),
        (218,146),(214,158),(217,172),(235,183),(259,198),(288,219),
        (307,244),(319,271),(319,319),(0,319),
    ], 1.12, (1.04,1.01,1.01)),
    "allen": ((430, 190, 830), [
        (0,195),(15,184),(34,173),(54,162),(77,157),(92,150),(93,122),(94,103),
        (99,86),(107,69),(118,56),(133,45),(152,38),(172,34),(188,36),
        (201,43),(212,53),(221,67),(226,86),(231,103),(231,123),(232,146),
        (231,155),(257,163),(282,177),(305,198),(319,218),(319,319),(0,319),
    ], 1.05, (1.03,1.01,1.02)),
    "lillard": ((350, -20, 900), [
        (0,233),(18,216),(42,200),(67,189),(87,180),(102,176),(110,172),
        (109,154),(107,142),(104,128),(104,108),(105,90),(107,69),(114,51),
        (125,40),(144,32),(164,27),(184,32),(200,42),(208,58),(211,74),
        (211,93),(209,114),(205,133),(201,153),(204,162),(218,167),
        (240,176),(262,190),(279,212),(291,239),(302,276),(304,319),(0,319),
    ], 1.12, (1.02,1.02,1.11)),
    "richardson": ((815, 300, 1450), [
        (81,319),(106,294),(112,269),(107,258),(96,246),(83,235),(70,222),
        (60,208),(55,192),(49,184),(49,173),(51,161),(53,151),(48,142),
        (40,132),(42,124),(43,110),(39,105),(39,90),(44,70),(58,51),(76,41),
        (95,34),(117,31),(139,32),(161,38),(182,47),(198,60),(214,80),(222,98),
        (227,122),(225,147),(220,165),(214,179),(213,198),(216,218),(224,231),
        (237,245),(259,257),(285,266),(309,280),(319,292),(319,319),
    ], 1.13, (1.08, 1.00, 1.04)),
}

def prepare(player, source, destination):
    (x, y, width), outline, brightness, gains = FRAMES[player]
    with Image.open(source) as src:
        photo = ImageOps.exif_transpose(src).convert("RGB")
    photo = photo.crop((x, y, x + width, y + width)).resize((320, 320), Image.Resampling.LANCZOS)
    photo = ImageEnhance.Brightness(photo).enhance(brightness)
    photo = Image.merge("RGB", tuple(channel.point([min(255, round(v * gain)) for v in range(256)])
                                     for channel, gain in zip(photo.split(), gains)))
    mask = Image.new("L", (320, 320))
    ImageDraw.Draw(mask).polygon(outline, fill=255)
    photo.putalpha(mask.filter(ImageFilter.GaussianBlur(0.85)))
    photo.thumbnail((160, 160), Image.Resampling.LANCZOS)
    photo.save(destination, "WEBP", quality=91, method=6)

if __name__ == "__main__":
    src, out = map(Path, sys.argv[1:])
    out.mkdir(parents=True, exist_ok=True)
    for player in FRAMES:
        prepare(player, src / (player + ".jpg"), out / (player + ".webp"))
