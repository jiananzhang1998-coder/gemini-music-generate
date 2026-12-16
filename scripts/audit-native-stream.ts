// bun scripts/audit-native-stream.ts [[seeds per tier] [--matrix] | --stress] [--sanitize]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GNU_C17_HEADER_CODE } from '../src/engine/gnuC17Source';

const args = process.argv.slice(2);
const sanitize = args.includes('--sanitize');
const matrix = args.includes('--matrix');
const stress = args.includes('--stress');
const inputs = args.filter(arg => arg !== '--sanitize' && arg !== '--matrix' && arg !== '--stress');
assert.ok(!stress || (!matrix && !inputs.length), '--stress has a fixed set of inputs');
const n = Number(inputs[0] ?? 2000);
assert.ok(inputs.length <= 1 && Number.isSafeInteger(n) && n > 0 && n <= 999999);
const dir = mkdtempSync(join(tmpdir(), 'native-stream-'));
try {
  writeFileSync(join(dir, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
  function run(name: string, flags: string[], params: string[]) {
    const fixture = fileURLToPath(new URL('../tests/' + name + '.c', import.meta.url));
    const bin = join(dir, name);
    execFileSync(process.env.CC || 'cc', ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror',
      ...flags, '-I', dir, fixture, '-lm', '-o', bin], { stdio: 'inherit' });
    execFileSync(bin, params, { stdio: 'inherit' });
  }
  run('c17_stream', sanitize ? ['-fsanitize=address,undefined', '-fno-sanitize-recover=all'] : [],
    stress ? ['--stress'] : matrix ? [String(n), '--matrix'] : [String(n)]);
  // Instrumentation alters stack usage. Measure an optimized pthread build separately.
  if (!sanitize && !stress && ['darwin', 'linux'].includes(process.platform))
    run('c17_stream_stack', ['-pthread'], [String(n)]);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
