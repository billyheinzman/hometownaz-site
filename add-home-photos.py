#!/usr/bin/env python3
"""
add-home-photos.py | Put a home's full photo set on its page.

USAGE (from the site folder):
    python3 add-home-photos.py "<folder of photos>" <slug>

EXAMPLE:
    python3 add-home-photos.py "C:/Users/billy/Downloads/15421 W Sentinel Dr" 15421-sentinel

WHAT IT DOES:
    Takes every photo in the folder, in file-name order (photo 1 first, so make
    the front of the home photo 1), resizes each to 1600 px wide, and saves them
    as homes/photos/<slug>/01.jpg, 02.jpg ... Then run:  node build-homes.js
    The home's page, the Our Listings popup and the printed flyer all use them.

    The slug is the end of the home's web address, e.g. hometownaz.com/homes/15421-sentinel
    Needs Pillow once:  pip install Pillow
"""
import sys, os, re
from PIL import Image, ImageOps

if len(sys.argv) != 3:
    print(__doc__); sys.exit(1)
src, slug = sys.argv[1], sys.argv[2].strip().lower()
if not os.path.isdir(src):
    print('Folder not found:', src); sys.exit(1)
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'homes', 'photos', slug)
os.makedirs(dst, exist_ok=True)
for f in os.listdir(dst):
    if f.lower().endswith('.jpg'): os.remove(os.path.join(dst, f))
nat = lambda s: [int(t) if t.isdigit() else t.lower() for t in re.split(r'(\d+)', s)]
files = sorted([f for f in os.listdir(src) if f.lower().endswith(('.jpg', '.jpeg', '.png', '.webp'))], key=nat)
for i, f in enumerate(files, 1):
    im = ImageOps.exif_transpose(Image.open(os.path.join(src, f))).convert('RGB')
    if im.width > 1600:
        im = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)
    im.save(os.path.join(dst, f'{i:02d}.jpg'), 'JPEG', quality=82, progressive=True)
print(f'{len(files)} photos saved to homes/photos/{slug}/  Now run: node build-homes.js')
