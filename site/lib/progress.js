// Progress merging for the server copy (api/progress.js). The browser does the same in js/serversync.js.
// Rules match the browser (App.mergeAttempt in js/core.js): per problem the newer copy wins (by its t
// timestamp) except that a view never hides a solve or miss made elsewhere (see mergeAttempt), tests are a
// union by id where a finished copy beats an unfinished one, and the activity calendar keeps the
// higher count per day.

export const MAX_TESTS = 200;
const HIST_MAX = 20;
const HIST_CODES = ['c', 'w', 'r'];
const RANK = { v: 0, r: 1, w: 2, c: 3 };

export function emptyProgress() {
  return { attempts: {}, tests: [], activity: {} };
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// keep only the synced fields and drop anything malformed
export function clean(body) {
  const out = emptyProgress();
  if (!isObj(body)) return out;
  if (isObj(body.attempts)) {
    for (const [id, a] of Object.entries(body.attempts)) {
      if (!isObj(a) || id.length > 120) continue;
      const c = { s: typeof a.s === 'string' ? a.s.slice(0, 2) : 'v', t: +a.t || 0 };
      if (a.n) c.n = Math.max(0, Math.min(1e6, +a.n || 0));
      if (a.first) c.first = +a.first || 0;
      if (a.star) c.star = 1;
      if (a.note) c.note = String(a.note).slice(0, 2000);
      if (a.solvedAt) c.solvedAt = +a.solvedAt || 0;
      if (a.lastTime) c.lastTime = +a.lastTime || 0;
      if (Array.isArray(a.h)) {
        const h = a.h.filter((e) => Array.isArray(e) && +e[0] > 0 && HIST_CODES.includes(e[1]))
          .slice(-HIST_MAX).map((e) => [+e[0], e[1]]);
        if (h.length) c.h = h;
      }
      out.attempts[id] = c;
    }
  }
  if (Array.isArray(body.tests)) {
    out.tests = body.tests.filter((t) => isObj(t) && typeof t.id === 'string' && Array.isArray(t.ids)).slice(0, MAX_TESTS);
  }
  if (isObj(body.activity)) {
    for (const [day, n] of Object.entries(body.activity)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(day) && +n > 0) out.activity[day] = Math.min(1e6, +n);
    }
  }
  return out;
}

// result logs h = [[time, 'c' | 'w' | 'r'], ...]: union, oldest first, last HIST_MAX kept
export function mergeHist(x, y) {
  const seen = new Map();
  for (const e of [...(x || []), ...(y || [])]) if (Array.isArray(e)) seen.set(e[0] + e[1], e);
  return [...seen.values()].sort((p, q) => p[0] - q[0]).slice(-HIST_MAX);
}

// One problem's attempt from two places (same as App.mergeAttempt in js/core.js): the newer copy's
// fields win, except that a mere view never hides a result, the more recent result decides
// solved / missed (a reveal never replaces either), and counts, first dates and logs are combined.
export function mergeAttempt(mine, v) {
  if (!mine) return v;
  if (!v) return mine;
  const newer = (v.t || 0) > (mine.t || 0) ? v : mine;
  const out = { ...(newer === v ? mine : v), ...newer };
  const rm = RANK[mine.s] || 0, rv = RANK[v.s] || 0;
  const lastOf = (a) => (a.h && a.h.length ? a.h[a.h.length - 1][0] : 0);
  if (!rm || !rv) out.s = rm >= rv ? mine.s : v.s;
  else {
    const lm = lastOf(mine), lv = lastOf(v);
    const later = lm && lv && lm !== lv ? (lm > lv ? mine : v) : newer, other = later === mine ? v : mine;
    out.s = later.s === 'r' && other.s !== 'r' ? other.s : later.s;
  }
  const minPos = (x, y) => (x && y ? Math.min(x, y) : x || y || 0);
  if (mine.n || v.n) out.n = Math.max(mine.n || 0, v.n || 0);
  if (mine.first || v.first) out.first = minPos(mine.first, v.first);
  if (mine.solvedAt || v.solvedAt) out.solvedAt = minPos(mine.solvedAt, v.solvedAt);
  if (mine.h || v.h) out.h = mergeHist(mine.h, v.h);
  return out;
}

export function merge(base, incoming) {
  const out = { attempts: { ...base.attempts }, tests: base.tests.slice(), activity: { ...base.activity } };
  for (const [id, v] of Object.entries(incoming.attempts)) {
    out.attempts[id] = mergeAttempt(out.attempts[id], v);
  }
  const have = new Map(out.tests.map((t) => [t.id, t]));
  for (const t of incoming.tests) {
    const mine = have.get(t.id);
    if (!mine) { out.tests.push(t); have.set(t.id, t); }
    else if (t.finished && !mine.finished) { out.tests[out.tests.indexOf(mine)] = t; have.set(t.id, t); }
  }
  out.tests.sort((x, y) => (y.created || 0) - (x.created || 0));
  out.tests = out.tests.slice(0, MAX_TESTS);
  for (const [day, n] of Object.entries(incoming.activity)) {
    if ((out.activity[day] || 0) < n) out.activity[day] = n;
  }
  return out;
}
