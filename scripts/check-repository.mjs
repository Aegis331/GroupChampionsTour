import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const allowed = new Set([
  '.dependency-cruiser.cjs',
  '.dev.vars.example',
  '.editorconfig',
  '.github/workflows/ci.yml',
  '.github/workflows/security.yml',
  '.gitignore',
  '.npmrc',
  '.nvmrc',
  '.prettierignore',
  '.prettierrc.json',
  'README.md',
  'drizzle.config.ts',
  'eslint.config.mjs',
  'index.html',
  'package-lock.json',
  'package.json',
  'public/_headers',
  'scripts/check-repository.mjs',
  'scripts/database.mjs',
  'src/client/app/App.tsx',
  'src/client/app/main.tsx',
  'src/client/lib/api-client.ts',
  'src/server/app.ts',
  'src/server/index.ts',
  'src/server/infrastructure/config/index.ts',
  'src/server/infrastructure/database/client.ts',
  'src/server/middleware/request.ts',
  'src/shared/contracts/http.ts',
  'tests/architecture/content.test.mjs',
  'tests/architecture/rules.test.mjs',
  'tests/client/App.test.tsx',
  'tests/fixtures/migrations/0000_fixture.sql',
  'tests/fixtures/migrations/meta/0000_snapshot.json',
  'tests/fixtures/migrations/meta/_journal.json',
  'tests/fixtures/schema.ts',
  'tests/integration/api.test.ts',
  'tests/smoke/build.mjs',
  'tests/unit/core.test.ts',
  'tsconfig.client.json',
  'tsconfig.integration.json',
  'tsconfig.json',
  'tsconfig.react.json',
  'tsconfig.server.json',
  'tsconfig.shared.json',
  'tsconfig.tools.json',
  'tsconfig.unit.json',
  'vite.config.ts',
  'vitest.client.ts',
  'vitest.unit.ts',
  'vitest.workers.ts',
  'wrangler.jsonc',
]);
const prohibited = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:gh[pousr]_|github_pat_|sk-[a-z]+-|AKIA)[\w-]{16,}/,
  /(?:password|api[_-]?key|access[_-]?token|secret|_authToken)["']?\s*[:=]\s*["']?[^\s"']{8,}/i,
  /https?:\/\/[^\s/]+:[^\s/]+@/i,
  /(?:^|\s)(?:INSERT INTO|COPY .+ FROM stdin|SQLite format 3)/im,
  /(?:内部[决]议|执行[授]权|负责人[授]权|任务[指]令|执行[报]告|协作[记]录)/,
  /\b(?:ARCH|INIT)-\d{3}\b|\b(?:Co[d]ex|Chat[G]PT)\b/i,
  /\b1[3-9]\d{9}\b|\b\d{17}[0-9X]\b/,
];
export function inspect(path, content) {
  if (
    !allowed.has(path) ||
    content.length > 2000000 ||
    content.includes('\0') ||
    prohibited.some((p) => p.test(content))
  )
    throw Error('候选文件未通过公开检查，请在本地核查路径和内容。');
}
const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
const entries = (s) => s.split('\0').filter(Boolean);
function check() {
  const files = entries(git('ls-files', '-z', '--cached', '--others', '--exclude-standard'));
  for (const path of files) {
    if (!existsSync(path) || !lstatSync(path).isFile()) throw Error('文件缺失或类型不安全');
    inspect(path, readFileSync(path, 'utf8'));
  }
  const seen = new Set();
  function snapshots(list) {
    for (const entry of entries(list)) {
      const [head, path] = entry.split('\t');
      const [mode, second, third] = head.split(' ');
      if (!['100644', '100755'].includes(mode) || !allowed.has(path))
        throw Error('快照中存在未批准文件');
      const hash = second === 'blob' ? third : second;
      if (!seen.has(hash)) inspect(path, git('cat-file', 'blob', hash));
      seen.add(hash);
    }
  }
  snapshots(git('ls-files', '--stage', '-z'));
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true') throw Error('需要完整历史');
  const history = git('rev-list', '--all').trim().split('\n').filter(Boolean);
  for (const commit of history) {
    snapshots(git('ls-tree', '-rz', commit));
    inspect('README.md', git('show', '-s', '--format=%B', commit));
  }
  console.log('已核查工作区文件', files.length, '历史提交', history.length, '快照对象', seen.size);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) check();
