"""Refresh the workbench's downloadable source archives from this checkout."""
from gzip import GzipFile
from pathlib import Path
from tarfile import TarFile, TarInfo
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
destination = root / 'public/downloads'
files = list(root.glob('*.md'))
files += [root / name for name in (
    '.env.example', '.gitignore', 'bun.lock', 'index.html', 'architecture.html', 'metadata.json',
    'package.json', 'tsconfig.json', 'vite.config.ts',
)]
skip_public = {'downloads', 'gm128', 'previews'}
for directory in ('src', 'afe_comp', 'public', 'docs', 'scripts', 'tests'):
    for p in (root / directory).rglob('*'):
        if not p.is_file() or p.is_symlink():
            continue
        rel = p.relative_to(root).parts
        if any(s.startswith('.') or s == '__pycache__' for s in rel):
            continue
        if rel[0] == 'public' and len(rel) > 1 and rel[1] in skip_public:
            continue
        files.append(p)

def write_archives(archive, prefix, files):
    with TemporaryDirectory(dir=destination) as tmp:
        zip_path = Path(tmp) / (archive + '.zip')
        tar_path = Path(tmp) / (archive + '.tar.gz')
        with ZipFile(zip_path, 'w') as z, tar_path.open('wb') as out:
            with GzipFile(fileobj=out, filename='', mode='wb', mtime=0) as gz, TarFile(fileobj=gz, mode='w') as tar:
                for item in sorted(files):
                    name = prefix + item.relative_to(root).as_posix()
                    entry = ZipInfo(name)
                    entry.external_attr = 0o100644 << 16
                    z.writestr(entry, item.read_bytes(), compress_type=ZIP_DEFLATED)
                    info = TarInfo(name)
                    info.size = item.stat().st_size
                    with item.open('rb') as content:
                        tar.addfile(info, content)
        zip_path.replace(destination / zip_path.name)
        tar_path.replace(destination / tar_path.name)


comp = root / 'afe_comp'
spec = comp / 'AURAFLOW_COMP_INTEGRATION_SPEC.md'
complete = root / 'AURAFLOW_GEMINI_COMP_COMPLETE.md'
parts = [spec.read_text().rstrip(), '## 当前 C17 源码附录',
         '`cc -std=c17 -O2 -Wall -Wextra -Werror gemini_comp.c test_gemini_comp.c -o comp_test && ./comp_test`']
for filename in ('gemini_comp.h', 'gemini_comp.c', 'comp_plan.h', 'workbench_comp.h', 'comp_phrase.h', 'test_gemini_comp.c'):
    parts.extend([f'### `{filename}`', '```c\n' + (comp / filename).read_text().rstrip() + '\n```'])
complete.write_text('\n\n'.join(parts) + '\n')
(destination / complete.name).write_bytes(complete.read_bytes())
write_archives('afe_comp_c17_delivery', '', [complete, spec, root / 'docs/ARRANGEMENT_PLAN.md', *comp.glob('*.c'), *comp.glob('*.h')])
write_archives('auraflow_project_src', 'auraflow_gemini_comp/', files)
