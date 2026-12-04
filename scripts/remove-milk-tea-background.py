"""Create a truly transparent milk-tea illustration from the supplied original.

Run: python scripts/remove-milk-tea-background.py
Requires rembg, onnxruntime and Pillow. The model downloads on first run.
"""

from pathlib import Path

from PIL import Image
from rembg import new_session, remove


root = Path(__file__).resolve().parent.parent
source = root / "assets" / "足球奶茶.png"
png_output = root / "assets" / "足球奶茶-去背.png"
webp_output = root / "assets" / "足球奶茶-去背.webp"

with Image.open(source) as img:
    extracted = remove(
        img.convert("RGBA"),
        session=new_session("u2net"),
        alpha_matting=True,
        alpha_matting_foreground_threshold=240,
        alpha_matting_background_threshold=12,
        alpha_matting_erode_size=6,
    ).convert("RGBA")

# Remove residual near-transparent pixels from the soft glow behind the cup.
alpha = extracted.getchannel("A").point(lambda value: 0 if value < 14 else value)
extracted.putalpha(alpha)
extracted.save(png_output, optimize=True)
extracted.save(webp_output, "WEBP", quality=90, method=6, exact=True)
print(f"Saved: {png_output} ({png_output.stat().st_size:,} bytes)")
print(f"Saved: {webp_output} ({webp_output.stat().st_size:,} bytes)")
print(f"Alpha extrema: {extracted.getchannel('A').getextrema()}")
