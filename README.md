# Group Champions Tour

使用 Node.js 26.15.1 和随附的 npm 11.21.3。运行环境为 Cloudflare Workers，开发和测试均使用本地 D1。

```sh
git clone https://github.com/Aegis331/GroupChampionsTour.git
cd GroupChampionsTour
npm run check:repository
npm ci
npm run db:migrations:list
npm run db:migrate:local
npm run dev
```

访问 http://localhost:5173 。端口占用时先关闭占用进程。无需登录或配置秘密。如有本地私有变量，可复制 .dev.vars.example 为 .dev.vars。公开配置见 wrangler.jsonc，DB 使用本地占位 ID。不要在客户端环境变量中保存秘密。

页面请求 GET /api/v1/health。开发和测试可访问 /api/v1/health/ready 与 /api/v1/openapi.json。前者执行一次只读查询。静态文件由 Workers Assets 提供，API 由 Worker 处理。

模块在 src/server/modules 下管理自己的 schema.ts。执行 npm run db:generate 后检查 drizzle 下的 SQL 和元数据，再进行本地迁移。无正式表时不生成占位迁移。开发状态保存于 .wrangler/state，npm run db:check 使用独立测试样例。

停止开发服务后执行 npm run check，依次检查格式、静态规则、类型、依赖边界、测试、迁移、构建和预览。npm run build 后可执行 npm run preview。npm run check:release 另检查仓库文件、Git 历史及依赖安全，需要访问 npm。新增公开文件须同步评审脚本中的允许清单。扫描不能代替人工审查。

## 按环境运行测试

- `npm run test:unit` 在 Node.js 中检查配置、响应契约和 API 客户端。
- `npm run test:client` 在 jsdom 中检查页面加载、失败重试和卸载时的请求取消。
- `npm run test:workers` 在本地 workerd 中检查 API 路由和隔离的 D1 数据库。

执行 `npm test` 可依次运行以上三组测试。`npm run test:watch` 仅监听单元测试，按 `q` 退出。
