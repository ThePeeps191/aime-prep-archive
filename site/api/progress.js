// /api/progress: each signed-in user's progress, stored in Upstash Redis (Vercel Marketplace).
//   GET              -> { user, progress }
//   PUT  {progress}  -> merges into the stored copy (newest attempt wins, tests unioned) -> { user, progress }
//   PUT ?replace=1   -> overwrites the stored copy (used by Progress -> Reset)
// Needs a signed-in session (lib/auth.js) plus the Redis REST credentials (KV_REST_API_URL / KV_REST_API_TOKEN, or
// UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN). Concurrent saves are safe: see lib/store.js.
import { sessionUser } from '../lib/auth.js';
import { clean, parse, merge, replaceWith } from '../lib/progress.js';
import { redisConfig, read, save, saveSolves } from '../lib/store.js';
import { recentSolves } from '../lib/people.js';

const MAX_BODY = 4 * 1024 * 1024;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

async function start(request) {
  const cfg = redisConfig(process.env);
  if (!cfg) return { error: json({ error: 'storage_not_configured' }, 503) };
  const user = await sessionUser(request, process.env);
  if (!user) return { error: json({ error: 'signed_out' }, 401) };
  return { user, cfg };
}

export async function GET(request) {
  const s = await start(request);
  if (s.error) return s.error;
  try {
    const { raw } = await read(s.cfg, s.user);
    return json({ user: s.user, progress: parse(raw) });
  } catch (e) {
    console.error('progress GET', e.message);
    return json({ error: 'storage_unavailable' }, 502);
  }
}

export async function PUT(request) {
  const s = await start(request);
  if (s.error) return s.error;
  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: 'too_large' }, 413);
  let body;
  try { body = JSON.parse(text); } catch (e) { return json({ error: 'bad_json' }, 400); }
  const incoming = clean(body && body.progress);
  const replace = new URL(request.url).searchParams.get('replace') === '1';
  try {
    const stored = await save(s.cfg, s.user, (raw) => (replace ? replaceWith : merge)(parse(raw), incoming));
    if (!stored) return json({ error: 'busy' }, 409);
    // for the daily leaderboard; the progress itself is already safe, so a failure here is only logged
    await saveSolves(s.cfg, s.user, recentSolves(stored)).catch((e) => console.error('progress solves', e.message));
    return json({ user: s.user, progress: stored });
  } catch (e) {
    console.error('progress PUT', e.message);
    return json({ error: 'storage_unavailable' }, 502);
  }
}
