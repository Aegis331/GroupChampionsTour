import assert from 'node:assert/strict';
import { preview } from 'vite';
process.env.GCT_SMOKE = '1';
const server = await preview();
try {
  async function get(path, status = 200) {
    const res = await fetch('http://localhost:5173' + path, {
      redirect: 'error',
      headers: { Accept: 'text/html' },
      signal: AbortSignal.timeout(10000),
    });
    console.log(path, res.status, res.headers.get('content-type'));
    assert.equal(res.status, status);
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex,nofollow');
    assert.equal(res.headers.get('Referrer-Policy'), 'no-referrer');
    if (path.startsWith('/api')) {
      assert.match(res.headers.get('content-type'), /application\/json/);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      const body = await res.json();
      assert.ok(res.headers.get('X-Request-Id'));
      if (status === 404) {
        assert.equal(body.error.code, 'NOT_FOUND');
        assert.equal(body.requestId, res.headers.get('X-Request-Id'));
      } else assert.deepEqual(body, { success: true, data: { status: 'ok' } });
    } else assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
    return res;
  }
  const html = await (await get('/')).text();
  assert.match(html, /Group Champions Tour/);
  assert.equal(await (await get('/nested/page')).text(), html);
  const asset = html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
  assert.match((await get(asset)).headers.get('content-type'), /javascript/);
  await get('/api/v1/health');
  for (const path of ['/api', '/api/', '/api/missing', '/api/throw']) await get(path, 404);
} finally {
  await server.close();
}
