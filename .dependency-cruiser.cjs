const rule = (name, from, to) => ({ name, severity: 'error', from, to });
module.exports = {
  forbidden: [
    rule('cycles', {}, { circular: true }),
    rule('unresolved', {}, { couldNotResolve: true }),
    rule('no-tests', { path: '^src/' }, { path: '^tests/' }),
    rule(
      'client',
      { path: '^src/client/' },
      {
        path: '^src/server/|(^|/)(drizzle-orm|drizzle-kit|better-sqlite3|@cloudflare/workers-types)(/|$)',
      },
    ),
    rule('server', { path: '^src/server/' }, { path: '^src/client/' }),
    rule('shared', { path: '^src/shared/' }, { path: '^src/(client|server)/' }),
    rule(
      'module-private',
      { path: '^src/server/modules/([^/]+)/' },
      { path: '^src/server/modules/[^/]+/(?!index[.]ts$)', pathNot: '^src/server/modules/$1/' },
    ),
    rule(
      'public-entry',
      { path: '^src/', pathNot: '^src/server/modules/' },
      { path: '^src/server/modules/[^/]+/(?!index[.]ts$)' },
    ),
    rule('no-node', { path: '^src/(server|shared)/' }, { dependencyTypes: ['core'] }),
  ],
  options: {
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'types', 'default'],
    },
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
