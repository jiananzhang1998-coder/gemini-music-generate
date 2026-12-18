"""Check a clean source snapshot, optionally publish a new AFE handoff folder and ZIP."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def bridge_id(workbench):
    # Match the Host bridge's native-mode fingerprint. Include untracked engine files.
    engine = workbench / 'src/engine'
    names = sorted(p.relative_to(engine).as_posix() for p in engine.rglob('*')
                   if p.is_file() and not any(x.startswith('.') for x in p.relative_to(engine).parts))
    names.append('../workbenchSeed.ts')
    names.extend('../../afe_comp/' + p for p in ('gemini_comp.h', 'gemini_comp.c', 'comp_phrase.h',
                                                 'comp_plan.h', 'workbench_comp.h'))
    h = hashlib.sha256()
    for name in names:
        h.update(name.encode() + b'\0' + (engine / name).read_bytes() + b'\0')
    return h.hexdigest()


def attach_reports(src, dst, versions):
    # Evidence is optional. The prototype never builds or writes the firmware repository.
    identity = json.loads((src / 'versions.json').read_text())
    for key in ('firmware_head', 'engine_checkout', 'gitlink', 'afas_sha256'):
        if not re.fullmatch('[0-9a-f]{64}' if key == 'afas_sha256' else '[0-9a-f]{40}', identity[key]):
            raise SystemExit(f'Invalid version metadata: {key}')
        versions[key] = identity[key]
    for key in ('workbench_bridge_sha256', 'host_c17_sha256', 'seedVersion'):
        if versions[key] != identity[key]:
            raise SystemExit(f'Stale bridge evidence: {key}')
    if identity.get('isolated_import'):
        # Preserve the precise test environment, including dirty-tree digests
        # and the importer's pinned and trial hashes, alongside the Git IDs.
        versions['isolated_import'] = True
        for key in ('trial_import_sha256', 'trial_importer_sha256'):
            if not re.fullmatch('[0-9a-f]{64}', identity[key]):
                raise SystemExit(f'Invalid isolated import digest: {key}')
            versions[key] = identity[key]
        shutil.copyfile(src / 'versions.json', dst / 'isolated-import.json')
    probe = json.loads((src / 'h44.json').read_text())
    if not probe['wrongTargetRejected'] or probe['checks'] < 25:
        raise SystemExit('H44 probe failed')
    for mode in ('filters', 'natural'):
        name = mode + '.json'
        report = json.loads((src / name).read_text())
        native = report['native']
        if not (report['workbench'] == versions['workbench_bridge_sha256']
                and native['headerSha256'] == versions['host_c17_sha256']
                and report['seedVersion'] == versions['seedVersion'] and report['mode'] == mode
                and report['widths'] == [2, 4] and native['differences'] == {}
                and len(report['controlCounts']) == 20 and min(report['controlCounts']) > 0
                and native['blocks2'] > 0 and native['blocks4'] > 0
                and native['h44Bound'] == native['registry'] == 38
                and report['chty']['digest'] == probe['chty']
                and sum(report['controlCounts']) == report['requests'] == report['l4FourTrackPairs'] == report['backing']['pairs']
                == native['songs'] > 0):
            raise SystemExit(f'Incomplete or mismatched bridge evidence: {name}')
        shutil.copyfile(src / name, dst / name)
    shutil.copyfile(src / 'h44.json', dst / 'h44.json')


def preflight(tmp, bundle, reports, extended):
    archives = tmp / 'archives'
    subprocess.run([sys.executable, ROOT / 'scripts/package-source.py', '--output-dir', archives], check=True)
    source = bundle / 'source'
    source.mkdir(parents=True)
    for name in ('auraflow_project_src.zip', 'afe_comp_c17_delivery.zip'):
        shutil.copyfile(archives / name, source / name)
    with ZipFile(source / 'auraflow_project_src.zip') as z:
        z.extractall(tmp)
    wb = tmp / 'auraflow_gemini_comp'
    checks = bundle / 'checks'
    checks.mkdir()
    fingerprint = bridge_id(wb)
    if fingerprint != bridge_id(ROOT):
        raise SystemExit('Source archive does not match engine inputs')

    def run(name, *args, combine=False):
        print('Checking', name, flush=True)
        with (checks / name).open('wb') as log:
            result = subprocess.run(args, cwd=wb, stdout=log, stderr=subprocess.STDOUT if combine else None)
        if result.returncode:
            raise SystemExit((checks / name).read_text() + f'\n{name} failed ({result.returncode})')

    run('kb.txt', sys.executable, 'scripts/sync-afe-kb.py', '--check')
    run('comp.json', sys.executable, 'scripts/check-comp-portability.py')
    run('wasm.txt', sys.executable, 'scripts/build-comp-wasm.py', '--check')
    run('replay.json', 'bun', 'scripts/verify-afe-handoff.ts', '--out', bundle / 'reference')
    replay = json.loads((checks / 'replay.json').read_text())
    fixtures = Path('tests/fixtures/afe-seed-v2-comp-v3.json')
    previous = Path('tests/fixtures/afe-seed-v2-performance-v1.json')
    comp_v2 = Path('tests/fixtures/afe-seed-v2-comp-v2.json')
    original = Path('tests/fixtures/afe-seed-v2.json')
    if not (replay['seedVersion'] == 2 and replay['fixtureVersion'] == 'comp-v3'
            and replay['candidate'] is False
            and replay['widths'] == [2, 4] and replay['matched'] == 111
            and replay['fixturesSha256'] == sha(wb / fixtures) == sha(ROOT / fixtures)
            and replay['previousFixturesSha256'] == sha(wb / previous) == sha(ROOT / previous)
            and replay['compV2FixturesSha256'] == sha(wb / comp_v2) == sha(ROOT / comp_v2)
            and replay['sourceFixturesSha256'] == sha(wb / original) == sha(ROOT / original)):
        raise SystemExit('Handoff references differ from the checked SEED v2 / Comp v2 / performance / Comp v3 fixtures')
    versions = dict(workbench_bridge_sha256=fingerprint, host_c17_sha256=replay['headerSha256'],
                    source_zip_sha256=sha(source / 'auraflow_project_src.zip'),
                    fixtureVersion=replay['fixtureVersion'], fixtures_sha256=replay['fixturesSha256'],
                    previous_fixtures_sha256=replay['previousFixturesSha256'],
                    comp_v2_fixtures_sha256=replay['compV2FixturesSha256'],
                    source_fixtures_sha256=replay['sourceFixturesSha256'],
                    seedVersion=replay['seedVersion'], crossRepoReports=bool(reports),
                    bun=subprocess.check_output(['bun', '--version'], text=True).strip(),
                    emcc=subprocess.check_output(['emcc', '--version'], text=True).splitlines()[0])
    if reports:
        attach_reports(reports, checks, versions)
    if extended:
        run('instruments.txt', 'bun', 'test', '--timeout', '120000', 'tests/drumTimbreParity.test.ts',
            'src/engine/instrumentWhitelist.test.ts', combine=True)
        for name, flags in [('default', []), ('pad-on', ['--pad-on']), ('fills-off', ['--fills-off']),
                            ('drums-off', ['--drums-off'])]:
            run(name + '.txt', 'bun', 'scripts/verify-engine-audit.ts', '156', *flags)
        run('matrix.txt', 'bun', 'scripts/audit-native-stream.ts', '156', '--matrix')
    if bridge_id(ROOT) != fingerprint:
        raise SystemExit('Engine inputs changed during verification')
    (bundle / 'versions.json').write_text(json.dumps(versions, indent=2) + '\n')
    shutil.copyfile(wb / 'docs/AFE_PREFLIGHT.md', bundle / 'README.md')
    # A standalone reading copy. Source links point inside the separate source ZIP.
    contract = (wb / 'docs/AURAFLOW_MIGRATION_BOUNDARY.md').read_text()
    (bundle / 'CONTRACT.md').write_text(re.sub(r'\[([^\]]+)\]\(\.\./([^)]+)\)', r'\1 (`\2`)', contract))
    print(json.dumps(replay))


def publish(bundle, dest, archive):
    files = sorted(p for p in bundle.rglob('*') if p.is_file())
    sums = bundle / 'SHA256SUMS'
    sums.write_text(''.join(f'{sha(p)}  {p.relative_to(bundle).as_posix()}\n' for p in files))
    files.append(sums)
    staged = bundle.parent / 'handoff.zip'
    with ZipFile(staged, 'w') as z:
        for path in files:
            info = ZipInfo(dest.name + '/' + path.relative_to(bundle).as_posix())
            info.external_attr = 0o100644 << 16
            z.writestr(info, path.read_bytes(), compress_type=ZIP_DEFLATED)
    with ZipFile(staged) as z:
        for path in files:
            if z.read(dest.name + '/' + path.relative_to(bundle).as_posix()) != path.read_bytes():
                raise SystemExit(f'Archive verification failed for {path.name}')
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(bundle, dest)
    with archive.open('xb') as f, staged.open('rb') as src:
        shutil.copyfileobj(src, f)
    print(archive, sha(archive))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, help='new output directory; also writes an adjacent .zip')
    parser.add_argument('--reports', type=Path, help='optional matching Host reports and version metadata')
    args = parser.parse_args()
    if args.out:
        archive = args.out.with_name(args.out.name + '.zip')
        if args.out.exists() or archive.exists():
            parser.error('Choose a new output name. Existing baselines are read-only.')
    with TemporaryDirectory() as stage:
        root = Path(stage).resolve()
        preflight(root, root / 'bundle', args.reports, bool(args.out))
        if args.out:
            publish(root / 'bundle', args.out, archive)
