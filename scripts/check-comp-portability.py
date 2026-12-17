"""Host preflight for the standalone Comp core and its shared inline helpers.

Run with python3 scripts/check-comp-portability.py. Requires Clang. The AST
check covers active host branches and direct allocator references. A target
build must still check indirect calls, FP use, linked memory and task stacks.
"""
import json
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory


COMP = Path(__file__).resolve().parents[1] / 'afe_comp'
FILES = ('gemini_comp.c', 'gemini_comp.h', 'comp_plan.h', 'workbench_comp.h', 'comp_phrase.h')
CLANG = ['clang', '-std=gnu17', '-Wall', '-Wextra', '-Werror', '-Wvla']
DOUBLE = re.compile(r'\b(?:double|_Float64|__float64)\b')
HEAP = re.compile(
    r'(?:__builtin_|heap_caps_|pvPort|vPort)?'
    r'(?:malloc|calloc|realloc|reallocarray|free|aligned_alloc|posix_memalign|strn?dup|Malloc|Free)'
)


def scan():
    # Include all helpers even when never called by the native test executable.
    source = ''.join(f'#include "{name}"\n' for name in FILES)
    ast = json.loads(subprocess.check_output(
        [*CLANG, '-x', 'c', '-fsyntax-only', '-Xclang', '-ast-dump=json', '-'],
        cwd=COMP, input=source.encode()))
    seen, failures = set(), set()
    path = ''
    for decl in ast['inner']:
        # Clang elides repeated filenames. System headers may legitimately
        # declare malloc and double math functions, so inspect local uses only.
        loc = decl.get('loc', {})
        loc = loc.get('expansionLoc', loc)
        path = loc.get('file', path)
        if not path or (COMP / path).resolve().parent != COMP:
            continue
        seen.add(Path(path).name)
        origin = f"{path}:{loc.get('line', '?')} {decl.get('name', decl['kind'])}"
        pending = [decl]
        while pending:
            node = pending.pop()
            pending.extend(node.get('inner', ()))
            for field in ('type', 'argType'):
                ty = node.get(field, {})
                name = ty.get('desugaredQualType', ty.get('qualType', ''))
                if DOUBLE.search(name):
                    failures.add(f'{origin} uses {name}')
            ref = node.get('referencedDecl', {}).get('name', '')
            if HEAP.fullmatch(ref):
                failures.add(f'{origin} references {ref}')
            if node.get('kind') == 'VarDecl' and (
                    node is decl or node.get('storageClass') in ('static', 'extern') or node.get('tls')):
                ty = node['type']
                # A pointer to const data may itself still be mutable.
                outer = ty.get('desugaredQualType', ty['qualType']).rsplit('*', 1)[-1]
                if not re.match(r'\s*(?:(?:volatile|restrict)\s+)*const\b', outer):
                    failures.add(f"{origin} mutable static storage {node['name']}")
    missing = set(FILES) - seen
    if missing:
        failures.add(f'no declarations scanned for {sorted(missing)}')
    if failures:
        raise SystemExit('\n'.join(sorted(failures)))
    return sorted(seen)


def main():
    scanned = scan()
    with TemporaryDirectory() as tmp:
        obj, suite = Path(tmp) / 'comp.o', Path(tmp) / 'comp_test'
        subprocess.run([*CLANG, '-O2', '-fstack-usage', '-c', 'gemini_comp.c', '-o', obj],
                       cwd=COMP, check=True)
        subprocess.run([*CLANG, '-O2', obj, 'test_gemini_comp.c', '-o', suite],
                       cwd=COMP, check=True)
        result = subprocess.run([suite], text=True, stdout=subprocess.PIPE)
        tests = result.stdout
        if result.returncode or 'ALL CHECKS PASSED.' not in tests:
            raise SystemExit(tests or 'Comp test failed without output')
        frames = [row.split('\t') for row in obj.with_suffix('.su').read_text().splitlines()]
        if not frames or any(kind != 'static' for _, _, kind in frames):
            raise SystemExit('Missing stack report or dynamic stack frame in gemini_comp.c')
        function, size, _ = max(frames, key=lambda f: int(f[1]))
        print(json.dumps({
            'compiler': subprocess.check_output(['clang', '--version'], text=True).splitlines()[0],
            'astFiles': scanned,
            'nativeTests': tests.count('[PASS]'),
            'hostCoreLargestStaticFrame': {'function': function.split(':')[-1], 'bytes': int(size)},
            'suiteReport': tests.split('=== Footprint Report ===')[-1].strip().splitlines(),
        }, indent=2))


if __name__ == '__main__':
    main()
