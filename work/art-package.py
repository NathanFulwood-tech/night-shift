"""Inline original character and room renders for offline delivery."""
import base64
import json
from pathlib import Path
work = Path(__file__).parent
assets = {}
for path in sorted(work.glob('art-*.png')) + [work/'art-house.jpg']:
    mime = 'jpeg' if path.suffix == '.jpg' else 'png'
    encoded = base64.b64encode(path.read_bytes()).decode()
    assets[path.stem[4:]] = f'data:image/{mime};base64,{encoded}'
(work/'art-assets.js').write_text('window.GameArtSprites = ' + json.dumps(assets, separators=(',', ':')) + ';\n')
print(f'Inlined {len(assets)} original Blender assets')
