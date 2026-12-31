import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from '../../scripts/check-repository.mjs';
test('rejects unknown paths and disguised data', () => {
  inspect('README.md', 'engineering');
  for (const file of ['.env', 'private.csv', 'backup.sql', 'unknown.ts'])
    assert.throws(() => inspect(file, ''));
  for (const value of [
    'ghp_' + 'x'.repeat(32),
    'INSERT' + ' INTO data',
    'INIT-' + '999',
    'secret=' + 'x'.repeat(18),
    '\0',
  ])
    assert.throws(() => inspect('README.md', value));
});
