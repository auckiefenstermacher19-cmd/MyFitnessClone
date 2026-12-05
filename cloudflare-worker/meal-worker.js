/**
 * Cloudflare Worker: GitHub proxy for the meal and water pages.
 *
 * The GitHub token lives ONLY here, as the Cloudflare secret GITHUB_PAT.
 * The pages (via gh-proxy.js) call this Worker instead of api.github.com,
 * so no browser ever needs a token.
 *
 * It speaks the GitHub contents API's own shapes, so the pages' code is
 * unchanged:
 *   GET /contents/<file>   -> GitHub's JSON ({ content: base64, sha, ... })
 *   PUT /contents/<file>   body { message, content: base64, sha? } -> commit to main
 * Only the files in ALLOWED_FILES can be read or written.
 *
 * Vars (wrangler.toml): GITHUB_OWNER, GITHUB_REPO, ALLOWED_ORIGIN.
 * ALLOWED_ORIGIN unset = every request refused (fail closed).
 */

export const ALLOWED_FILES = ['meal_log.csv', 'water_log.csv'];

function cors(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

function json(data, status, env) {
  return new Response(typeof data === 'string' ? data : JSON.stringify(data), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(env) },
  });
}

function github(env, file, init) {
  const url = `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${file}`;
  return fetch(url + (init && init.method === 'PUT' ? '' : '?ref=main'), {
    ...init,
    headers: {
      Authorization: 'Bearer ' + env.GITHUB_PAT,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'meal-log-proxy',
      ...(init && init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
}

export default {
  async fetch(request, env) {
    if (!env.ALLOWED_ORIGIN) {
      return new Response('{"error":"ALLOWED_ORIGIN not configured"}', { status: 500 });
    }
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors(env) });

    const m = new URL(request.url).pathname.match(/^\/contents\/([^/]+)$/);
    const file = m && decodeURIComponent(m[1]);
    if (!file || !ALLOWED_FILES.includes(file)) return json({ error: 'Not found' }, 404, env);

    try {
      if (request.method === 'GET') {
        const res = await github(env, file, { method: 'GET' });
        return json(await res.text(), res.status, env);
      }
      if (request.method === 'PUT') {
        let body;
        try { body = JSON.parse(await request.text()); } catch (e) { body = null; }
        if (!body || typeof body.content !== 'string' || typeof body.message !== 'string') {
          return json({ error: 'message and content are required' }, 400, env);
        }
        const out = { message: body.message, content: body.content, branch: 'main' };
        if (typeof body.sha === 'string') out.sha = body.sha;
        const res = await github(env, file, { method: 'PUT', body: JSON.stringify(out) });
        return json(await res.text(), res.status, env);
      }
      return json({ error: 'Method not allowed' }, 405, env);
    } catch (err) {
      return json({ error: 'Worker exception', message: err.message }, 502, env);
    }
  },
};
