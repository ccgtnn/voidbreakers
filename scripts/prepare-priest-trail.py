"""Pillow: python scripts/prepare-priest-trail.py [source PNG from Git history]."""
from pathlib import Path
import sys
from PIL import Image, ImageDraw

source = Path(sys.argv[1] if len(sys.argv) > 1 else 'public/art/vfx/source/trail-ribbon.png')
target = Path('public/art/vfx/trail-ribbon.webp')
image = Image.open(source).convert('RGB')
assert image.size == (4128, 1024)
# This isolated corner contains the Gemini mark, below the ribbon's glow.
ImageDraw.Draw(image).rectangle((3900, 820, 4127, 1023), fill=(0, 0, 0))
# Preserve sRGB code-value brightness on black; no threshold/gamma or RGB darkening.
alpha = image.convert('L', (0.2126, 0.7152, 0.0722, 0))
alpha = alpha.resize((1024, 254), Image.Resampling.LANCZOS)
result = Image.new('RGBA', alpha.size, (255, 255, 255, 255))
result.putalpha(alpha)
target.parent.mkdir(parents=True, exist_ok=True)
result.save(target, 'WEBP', lossless=True, exact=True, method=6)
decoded = Image.open(target).convert('RGBA')
assert decoded.tobytes() == result.tobytes()
assert decoded.getchannel('A').getextrema() == (0, 255)
assert all(channel.getextrema() == (255, 255) for channel in decoded.split()[:3])
print(f'{source.stat().st_size} → {target.stat().st_size} bytes; {decoded.size}; exact RGBA decode')
