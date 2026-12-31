// /api/people: the leaderboard and user profiles, for signed-in users only.
//   GET             -> { me, users: [{ user, solved, aime, tried, week, best, active }] }
//   GET ?since=time -> { me, day: [{ user, solved, aime }] }, problems solved since then (at most a day or so ago)
//   GET ?user=name  -> { me, user, joined, progress } or 404; progress holds results only (lib/people.js)
import { sessionUser, normName, validName, listAccounts, accountCreated } from '../lib/auth.js';
import { parse } from '../lib/progress.js';
import { redisConfig, redis, keysFor, read, readSolves } from '../lib/store.js';
import { boardRow, dayRows, publicProfile } from '../lib/people.js';

const BATCH = 8;              // progress copies per Redis call: one can be a few hundred kB
const KEEP = 10000;           // ms a leaderboard is reused by the same server instance
let kept = null;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

async function board(cfg) {
  if (kept && Date.now() - kept.at < KEEP) return kept.users;
  const names = await listAccounts(cfg), users = [];
  for (let i = 0; i < names.length; i += BATCH) {
    const part = names.slice(i, i + BATCH);
    const raws = await redis(cfg, ['MGET', ...part.map((n) => keysFor(n)[0])]);
    part.forEach((n, k) => users.push(boardRow(n, parse(raws[k]))));
  }
  kept = { at: Date.now(), users };
  return users;
}

export async function GET(request) {
  const cfg = redisConfig(process.env);
  if (!cfg) return json({ error: 'storage_not_configured' }, 503);
  const me = await sessionUser(request, process.env);
  if (!me) return json({ error: 'signed_out' }, 401);
  const query = new URL(request.url).searchParams, asked = query.get('user'), since = query.get('since');
  try {
    if (since != null) {
      // a day can last 25 hours when the clocks change
      if (!(+since > Date.now() - 26 * 36e5)) return json({ error: 'bad_since' }, 400);
      return json({ me, day: dayRows(await readSolves(cfg), +since) });
    }
    if (asked == null) return json({ me, users: await board(cfg) });
    const user = normName(asked);
    const joined = validName(user) ? await accountCreated(cfg, user) : null;
    if (joined == null) return json({ error: 'not_found' }, 404);
    const { raw } = await read(cfg, user);
    return json({ me, user, joined, progress: publicProfile(parse(raw)) });
  } catch (e) {
    console.error('people GET', e.message);
    return json({ error: 'storage_unavailable' }, 502);
  }
}
