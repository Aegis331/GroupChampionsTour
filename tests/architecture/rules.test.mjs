import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
test('public and private module boundaries', () => {
  const cwd = mkdtempSync(resolve(tmpdir(), 'gct-rules-'));
  function write(file, source) {
    const path = resolve(cwd, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, source);
  }
  write('tsconfig.json', '{"compilerOptions":{"paths":{"@server/*":["./src/server/*"]}}}');
  write('src/shared/a.ts', 'export type A=number');
  write('src/server/modules/b/repository.ts', 'export const data=1');
  write('src/server/modules/b/index.ts', "export * from './repository'");
  write('src/server/modules/a/index.ts', "export * from '../b/index'");
  write('src/client/app.ts', "import type {A} from '../shared/a';export type B=A");
  const run = () =>
    spawnSync(
      process.execPath,
      [
        resolve('node_modules/dependency-cruiser/bin/dependency-cruiser.mjs'),
        'src',
        '--config',
        resolve('.dependency-cruiser.cjs'),
        '--output-type',
        'err',
      ],
      { cwd, encoding: 'utf8' },
    );
  const ok = run();
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  write('src/server/modules/a/index.ts', "export * from '../b/repository'");
  write(
    'src/client/app.ts',
    "import('@server/modules/b/index');import './loop';import './missing'",
  );
  write('src/client/loop.ts', "import './app'");
  write(
    'src/shared/a.ts',
    "import type {data} from '../server/modules/b/repository';export type A=typeof data",
  );
  const bad = run();
  assert.notEqual(bad.status, 0);
  for (const name of ['client', 'cycles', 'unresolved', 'module-private', 'shared'])
    assert.ok(bad.stdout.includes(name), bad.stdout + bad.stderr);
});
