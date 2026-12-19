// Progress storage in Redis over the Upstash REST API, with optimistic concurrency so two devices
// saving at the same moment can't overwrite each other: every save reads (data, revision), merges,
// and writes only if the revision is unchanged (an atomic Lua script); otherwise it re-reads and retries.

export const CAS_SCRIPT = [
  "local cur = redis.call('GET', KEYS[2])",
  "if (cur or '0') == ARGV[1] then",
  "  redis.call('SET', KEYS[1], ARGV[2])",
  "  return redis.call('INCR', KEYS[2])",
  'end',
  'return -1',
].join('\n');

// What CAS_SCRIPT does, for the in-memory Redis in dev/server.mjs.
export function casInMemory(map, [dataKey, revKey], [expected, value]) {
  const cur = map.has(revKey) ? map.get(revKey) : '0';
  if (cur !== expected) return -1;
  map.set(dataKey, value);
  const next = String((parseInt(cur, 10) || 0) + 1);
  map.set(revKey, next);
  return +next;
}

export function redisConfig(env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

export async function redis(cfg, command) {
  const r = await fetch(cfg.url, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + cfg.token, 'content-type': 'application/json' },
    body: JSON.stringify(command.map(String)),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || out.error) throw new Error('redis ' + r.status + (out.error ? ': ' + out.error : ''));
  return out.result;
}

export const keysFor = (user) => ['aimeprep:progress:' + user, 'aimeprep:rev:' + user];

// -> { raw: string|null, rev: string }
export async function read(cfg, user) {
  const [raw, rev] = await redis(cfg, ['MGET', ...keysFor(user)]);
  return { raw: raw || null, rev: rev || '0' };
}

// update(previousRaw|null) -> object to store. Returns the stored object, or null after repeated conflicts.
export async function save(cfg, user, update, tries = 12) {
  const [dataKey, revKey] = keysFor(user);
  for (let i = 0; i < tries; i++) {
    const { raw, rev } = await read(cfg, user);
    const next = update(raw);
    const res = await redis(cfg, ['EVAL', CAS_SCRIPT, 2, dataKey, revKey, rev, JSON.stringify(next)]);
    if (res !== -1) return next;
    // someone else saved in between: wait a little (random, growing) so retries don't collide again
    await new Promise((r) => setTimeout(r, Math.random() * 25 * (i + 1)));
  }
  return null;
}
