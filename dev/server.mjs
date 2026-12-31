// Local stand-in for the Vercel deployment: serves site/ through the real site/middleware.js (sign-in)
// and site/api/*.js, with an in-memory Redis that speaks the Upstash REST protocol.
//
//   node dev/server.mjs [port]        then open http://127.0.0.1:3000/ and sign in or create an account
//
// Progress lives in memory and is lost when the server stops. To use a real Upstash database instead,
// also set KV_REST_API_URL and KV_REST_API_TOKEN (copy them from the Vercel project's env vars).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SITE = resolve(fileURLToPath(new URL('../site/', import.meta.url)));
const PORT = +(process.argv[2] || process.env.PORT || 3000);

// --- in-memory Redis (Upstash REST: POST a JSON command array, get {"result": ...})
const store = new Map();
if (!process.env.KV_REST_API_URL && !process.env.UPSTASH_REDIS_REST_URL) {
  process.env.KV_REST_API_URL = `http://127.0.0.1:${PORT}/__redis`;
  process.env.KV_REST_API_TOKEN = randomBytes(16).toString('hex');
}
const MEM_TOKEN = process.env.KV_REST_API_URL.endsWith('/__redis') ? process.env.KV_REST_API_TOKEN : null;

function fakeRedis(cmd) {
  const [name, key, value] = cmd;
  switch (String(name).toUpperCase()) {
    case 'GET': return store.has(key) ? store.get(key) : null;
    case 'MGET': return cmd.slice(1).map((k) => (store.has(k) ? store.get(k) : null));
    case 'SET': {
      if (cmd.slice(3).some((x) => String(x).toUpperCase() === 'NX') && store.has(key)) return null;
      store.set(key, String(value));
      return 'OK';
    }
    case 'SCAN': {               // SCAN 0 MATCH prefix* COUNT n: everything in one go
      const prefix = String(cmd[3]).replace(/\*$/, '');
      return ['0', [...store.keys()].filter((k) => k.startsWith(prefix))];
    }
    case 'HSET': {
      if (!store.has(key)) store.set(key, new Map());
      const isNew = !store.get(key).has(value);
      store.get(key).set(value, String(cmd[3]));
      return isNew ? 1 : 0;
    }
    case 'HGETALL': return store.has(key) ? [...store.get(key)].flat() : [];
    case 'DEL': return store.delete(key) ? 1 : 0;
    case 'EVAL': {
      // only the compare-and-set script from site/lib/store.js is supported
      if (cmd[1] !== CAS_SCRIPT) throw new Error('ERR unknown script in dev server');
      const n = +cmd[2];
      return casInMemory(store, cmd.slice(3, 3 + n), cmd.slice(3 + n));
    }
    default: throw new Error('ERR unsupported command in dev server: ' + name);
  }
}

const { CAS_SCRIPT, casInMemory } = await import(pathToFileURL(join(SITE, 'lib', 'store.js')).href);
const { default: middleware } = await import(pathToFileURL(join(SITE, 'middleware.js')).href);
const apis = {};
for (const name of ['progress', 'auth', 'people']) apis[name] = await import(pathToFileURL(join(SITE, 'api', name + '.js')).href);

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon',
};

async function toRequest(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  return new Request(`http://${req.headers.host || '127.0.0.1'}${req.url}`, {
    method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
  });
}

async function send(res, response) {
  res.statusCode = response.status;
  response.headers.forEach((v, k) => res.setHeader(k, v));
  res.end(Buffer.from(await response.arrayBuffer()));
}

async function serveStatic(pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = normalize(join(SITE, rel));
  if (!(file + sep).startsWith(SITE + sep) && file !== SITE) return new Response('Not found', { status: 404 });
  try {
    if (!(await stat(file)).isFile()) throw new Error('not a file');
    return new Response(await readFile(file), { headers: { 'content-type': TYPES[extname(file)] || 'application/octet-stream' } });
  } catch (e) {
    return new Response('Not found', { status: 404 });
  }
}

createServer(async (req, res) => {
  try {
    const request = await toRequest(req);
    const { pathname } = new URL(request.url);
    if (pathname === '/__redis' && MEM_TOKEN) {
      if (request.headers.get('authorization') !== 'Bearer ' + MEM_TOKEN) return send(res, Response.json({ error: 'WRONGPASS' }, { status: 401 }));
      try { return send(res, Response.json({ result: fakeRedis(await request.json()) })); }
      catch (e) { return send(res, Response.json({ error: e.message }, { status: 400 })); }
    }
    const blocked = await middleware(request);
    if (blocked) return send(res, blocked);
    const apiName = (/^\/api\/([a-z]+)$/.exec(pathname) || [])[1];
    if (apiName && apis[apiName]) {
      const handler = apis[apiName][request.method];
      return send(res, handler ? await handler(request) : new Response('Method not allowed', { status: 405 }));
    }
    if (pathname.startsWith('/api/')) return send(res, new Response('Not found', { status: 404 }));
    return send(res, await serveStatic(pathname));
  } catch (e) {
    console.error(e);
    res.statusCode = 500;
    res.end('dev server error');
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`AIME Prep dev server on http://127.0.0.1:${PORT}/`);
  console.log(MEM_TOKEN ? 'storage: in memory (lost on exit)' : 'storage: ' + process.env.KV_REST_API_URL);
});
