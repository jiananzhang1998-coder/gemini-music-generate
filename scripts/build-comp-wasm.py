"""Rebuild the synchronous browser module from the same Comp C17 sources as the native export."""
from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import run, check_output
import base64
import argparse
import hashlib

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--check', action='store_true', help='compare with the embedded binary without rewriting it')
args = parser.parse_args()

root = Path(__file__).resolve().parents[1]
with TemporaryDirectory() as tmp:
    wasm = Path(tmp) / 'comp.wasm'
    objects = []
    for stem in ('gemini_comp', 'web_comp'):
        obj = Path(tmp) / (stem + '.o')
        run(['emcc', '-std=c17', '-Oz', '-c', f'afe_comp/{stem}.c', '-o', obj], cwd=root, check=True)
        objects.append(obj)
    linker = Path(check_output(['em-config', 'LLVM_ROOT'], text=True).strip()) / 'wasm-ld'
    libc = check_output(['emcc', '--print-file-name=libc.a'], text=True).strip()
    imports = Path(tmp) / 'imports.txt'
    imports.write_text('web_note\nweb_phrase_read\nweb_phrase_edit\nweb_phrase_note\n')
    run([linker, '--no-entry', '--strip-all', '--export=play_window', '--export=play_button', '--export=set_chord',
         '--export=plan_role', '--export=plan_pattern', '--export=plan_bar', '--export=plan_pickup',
         '--export=play_phrase', '--export=voice_pitch', '--export=regular_pattern', '--export=pattern_code',
         '--allow-undefined-file=' + str(imports), *objects, libc, '-o', wasm], check=True)
    target = root / 'src/engine/afeComp.wasm.b64'
    binary = wasm.read_bytes()
    if args.check:
        if binary != base64.b64decode(target.read_text().strip(), validate=True):
            raise SystemExit('Comp WASM differs. Check the emcc version and Comp sources before rebuilding.')
        print('Comp WASM OK', hashlib.sha256(binary).hexdigest())
    else:
        target.write_text(base64.b64encode(binary).decode() + '\n')
