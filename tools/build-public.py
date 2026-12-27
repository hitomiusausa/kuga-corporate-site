"""Build the static site without shipping API source, tests or operator documents."""
from pathlib import Path
import shutil
import json

root = Path(__file__).resolve().parents[1]
out = root / 'dist'
if out.exists():
    shutil.rmtree(out)
out.mkdir()
for path in root.iterdir():
    if path.is_file() and (path.suffix in {'.html', '.png', '.ico', '.xml', '.txt'} or path.name in {'_headers', '_redirects'}):
        shutil.copy2(path, out / path.name)
for directory in ['assets', 'en', 'press', 'dekirusa']:
    shutil.copytree(root / directory, out / directory)
# Enforce the temporary closure even when a previous asset is cached at its URL.
shutil.copy2(root / 'tools' / 'paused-routes-worker.js', out / '_worker.js')
(out / '_routes.json').write_text(json.dumps({
    'version': 1,
    'include': ['/check', '/check/*', '/visit-card', '/visit-card/*',
                '/docs/revenue-business', '/docs/revenue-business/*'],
    'exclude': []
}), encoding='utf-8')
print(f'Built {sum(1 for p in out.rglob("*") if p.is_file())} public files in dist/')
