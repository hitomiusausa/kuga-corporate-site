"""Build the static site without shipping API source, tests or operator documents."""
from pathlib import Path
import shutil

root = Path(__file__).resolve().parents[1]
out = root / 'dist'
if out.exists():
    shutil.rmtree(out)
out.mkdir()
for path in root.iterdir():
    if path.is_file() and (path.suffix in {'.html', '.png', '.ico', '.xml', '.txt'} or path.name in {'_headers', '_redirects'}):
        shutil.copy2(path, out / path.name)
for directory in ['assets', 'en', 'press', 'check', 'visit-card']:
    shutil.copytree(root / directory, out / directory)
print(f'Built {sum(1 for p in out.rglob("*") if p.is_file())} public files in dist/')
