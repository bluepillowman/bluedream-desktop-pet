"""Draw the blog's BD mark as a 32-pixel desktop pet icon."""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
icon = Image.new("RGBA", (32, 32))
draw = ImageDraw.Draw(icon)
border = [(7, 1), (24, 1), (28, 3), (30, 7), (30, 24), (28, 28),
          (24, 30), (7, 30), (3, 28), (1, 24), (1, 7), (3, 3)]
draw.polygon(border, fill="#0f192c")
draw.line([*border, border[0]], fill="#3d5a78")
draw.line([(7, 1), (24, 1)], fill="#6a94b6")
draw.line([(2, 7), (2, 23)], fill="#243a58")

lobe = [(6, 7), (11, 7), (11, 8), (13, 8), (13, 9), (14, 9),
        (14, 11), (13, 11), (13, 13), (11, 13), (11, 14), (6, 14)]
draw.polygon(lobe, fill="#f7fbff")
draw.polygon([(x, y + 10) for x, y in lobe], fill="#dbeaff")

edges = [20, 22, 23, 24, 25, 25, 26, 26, 26, 26, 26, 26, 25, 25, 24, 23, 22, 20]
for y, edge in enumerate(edges, start=7):
    ink = "#d9fbff" if y < 12 else "#a8e7fa" if y < 19 else "#78b7f1"
    draw.line((17, y, edge, y), fill=ink)
draw.line((19, 14, 19, 16), fill="#122740")
draw.line((23, 14, 23, 16), fill="#122740")
draw.line((20, 18, 22, 18), fill="#305977")
draw.point((28, 7), fill="#a5fbef")
draw.line((27, 8, 29, 8), fill="#a5fbef")
draw.point((28, 9), fill="#a5fbef")

sizes = [16, 24, 32, 48, 64, 128, 256]
copies = [icon.resize((size, size), Image.Resampling.NEAREST) for size in sizes]
copies[-1].save(ROOT / "renderer" / "app-logo.png")
copies[-1].save(ROOT / "assets" / "icon.ico",
                sizes=[(size, size) for size in sizes], append_images=copies[:-1])
icon.save(ROOT / "assets" / "tray.png")
