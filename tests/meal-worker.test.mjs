// node --test tests/meal-worker.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare-worker/meal-worker.js';

const env = { GITHUB_PAT: 'secret', GITHUB_OWNER: 'o', GITHUB_REPO: 'r',
              ALLOWED_ORIGIN: 'https://auckiefenstermacher19-cmd.github.io' };
function stubGitHub(status, body) {
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, init });
    return new Response(JSON.stringify(body), { status }); };
  return calls;
}
const req = (path, init) => new Request('https://w.dev' + path, init);

test('GET passes GitHub JSON through and adds the token server-side', async () => {
  const calls = stubGitHub(200, { content: 'YQ==', sha: 'abc' });
  const res = await worker.fetch(req('/contents/meal_log.csv'), env);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { content: 'YQ==', sha: 'abc' });
  assert.equal(calls[0].url, 'https://api.github.com/repos/o/r/contents/meal_log.csv?ref=main');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer secret');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), env.ALLOWED_ORIGIN);
});

test('PUT forces branch main and keeps sha', async () => {
  const calls = stubGitHub(200, { content: { sha: 'new' } });
  const res = await worker.fetch(req('/contents/water_log.csv', { method: 'PUT',
    body: JSON.stringify({ message: 'm', content: 'YQ==', sha: 'abc', branch: 'evil' }) }), env);
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(calls[0].init.body), { message: 'm', content: 'YQ==', branch: 'main', sha: 'abc' });
});

test('GitHub errors (409 conflict, 404) keep their status', async () => {
  stubGitHub(409, { message: 'conflict' });
  const res = await worker.fetch(req('/contents/meal_log.csv', { method: 'PUT',
    body: JSON.stringify({ message: 'm', content: 'YQ==', sha: 'old' }) }), env);
  assert.equal(res.status, 409);
});

test('only allowlisted files', async () => {
  const calls = stubGitHub(200, {});
  for (const p of ['/contents/food_library.csv', '/contents/..%2Fx', '/contents/a/meal_log.csv', '/']) {
    assert.equal((await worker.fetch(req(p), env)).status, 404, p);
  }
  assert.equal(calls.length, 0);
});

test('bad PUT body is refused', async () => {
  stubGitHub(200, {});
  const res = await worker.fetch(req('/contents/meal_log.csv', { method: 'PUT', body: 'nope' }), env);
  assert.equal(res.status, 400);
});

test('fails closed without ALLOWED_ORIGIN', async () => {
  const res = await worker.fetch(req('/contents/meal_log.csv'), { ...env, ALLOWED_ORIGIN: '' });
  assert.equal(res.status, 500);
});
