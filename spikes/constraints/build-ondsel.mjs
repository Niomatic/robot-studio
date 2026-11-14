import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const spike = fileURLToPath(new URL('./', import.meta.url));
const source = resolve(spike, 'vendor/ondsel');
const commit = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim();
assert.equal(commit, '4be80eef02a3486cda0d78f3ccbb308d207a9639', 'Clone the pinned official source first; see README.md');
const cmake = process.argv[2] ?? 'C:/Program Files (x86)/Microsoft Visual Studio/2022/BuildTools/Common7/IDE/CommonExtensions/Microsoft/CMake/CMake/bin/cmake.exe';
const run = (args) => execFileSync(cmake, args, { stdio: 'inherit', windowsHide: true });
run(['-S', source, '-B', resolve(spike, 'build/ondsel'), '-G', 'Visual Studio 17 2022', '-A', 'x64', '-DONDSELSOLVER_BUILD_TESTS=OFF', '-DONDSELSOLVER_BUILD_EXE=OFF']);
run(['--build', resolve(spike, 'build/ondsel'), '--config', 'Release', '--parallel', '4']);
run(['-S', resolve(spike, 'ondsel'), '-B', resolve(spike, 'build/ondsel-probe'), '-G', 'Visual Studio 17 2022', '-A', 'x64']);
run(['--build', resolve(spike, 'build/ondsel-probe'), '--config', 'Release', '--parallel', '2']);
await import('./ondsel/run.mjs');
