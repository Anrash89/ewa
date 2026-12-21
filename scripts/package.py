"""Rebuild the downloadable collector. No network or external dependencies."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).resolve().parents[1]
with ZipFile(root / 'desyatka-collector.zip', 'w', ZIP_DEFLATED) as archive:
    for path in sorted((root / 'extension').glob('*')):
        if path.is_file():
            archive.write(path, path.name)
print(root / 'desyatka-collector.zip')
