import { execFileSync } from 'node:child_process';
import { globSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const command = process.argv[2];
const kit = (...args) =>
  execFileSync(process.execPath, ['node_modules/drizzle-kit/bin.cjs', ...args], {
    stdio: 'inherit',
  });
const run = (args, extra = []) =>
  execFileSync(
    process.execPath,
    ['node_modules/wrangler/bin/wrangler.js', 'd1', ...args, 'DB', '--local', ...extra],
    { encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } },
  );
const schemas = globSync('src/server/modules/**/schema.ts');
const migrations = globSync('drizzle/**/*.sql');
const text = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
import ts from 'typescript';
const { config, error } = ts.parseConfigFileTextToJson('wrangler.jsonc', text('wrangler.jsonc'));
assert.equal(error, undefined, 'Wrangler 配置无效');
assert.equal(config.d1_databases.length, 1);
const [db] = config.d1_databases;
assert.equal(db.remote, false);
assert.equal(db.database_id, '00000000-0000-0000-0000-000000000001');
assert.equal(db.migrations_dir, 'drizzle');
assert.equal(db.binding, 'DB');
assert.equal(db.database_name, 'gct-local');
if (command === 'generate' && schemas.length) kit('generate');
else if (migrations.length) {
  assert.ok(schemas.length);
  assert.deepEqual(
    JSON.parse(text('drizzle/meta/_journal.json'))
      .entries.map((e) => e.tag + '.sql')
      .sort(),
    migrations.map((f) => f.slice(8)).sort(),
  );
  if (command === 'check') kit('check');
  else
    console.log(
      run(
        ['migrations', command === 'migrate:local' ? 'apply' : 'list'],
        ['--config', 'wrangler.jsonc'],
      ),
    );
} else {
  assert.ok(!schemas.length && !existsSync('drizzle/meta/_journal.json'), '正式迁移缺失');
  console.log('无正式 Schema 和迁移，不执行数据库变更。');
}
if (command === 'check') {
  const dir = mkdtempSync('tests/fixtures/.run-');
  kit(
    'generate',
    '--dialect',
    'sqlite',
    '--schema',
    'tests/fixtures/schema.ts',
    '--out',
    join(dir, 'sql'),
    '--name',
    'fixture',
  );
  const file = '0000_fixture.sql';
  assert.equal(text(join(dir, 'sql', file)), text('tests/fixtures/migrations/' + file));
  const path = join(dir, 'wrangler.jsonc');
  writeFileSync(
    path,
    JSON.stringify({
      name: 'gct-test',
      compatibility_date: config.compatibility_date,
      d1_databases: [
        {
          ...db,
          database_name: 'fixture',
          database_id: '00000000-0000-0000-0000-000000000002',
          migrations_dir: 'sql',
        },
      ],
    }),
  );
  const flags = ['--config', path, '--persist-to', join(dir, 'state')];
  const list = () => run(['migrations', 'list'], flags);
  assert.ok(list().includes(file));
  const apply = () => run(['migrations', 'apply'], flags);
  apply();
  assert.ok(!list().includes(file));
  const ledger = () =>
    JSON.parse(
      run(
        ['execute'],
        [
          ...flags,
          '--json',
          '--command',
          'SELECT id,name,applied_at FROM d1_migrations ORDER BY id LIMIT 2;',
        ],
      ),
    )[0].results;
  const first = ledger();
  assert.equal(first.length, 1);
  assert.equal(first[0].name, file);
  apply();
  assert.deepEqual(ledger(), first);
  console.log('隔离迁移生成、发现、应用和重复执行验证成功。');
}
