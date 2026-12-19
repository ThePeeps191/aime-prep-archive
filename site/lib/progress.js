// Progress merging for the server copy (api/progress.js). The browser does the same in js/serversync.js.
// Rules match the claude.ai sync (js/sync.js): the newer attempt wins (by its t timestamp), tests are a
// union by id where a finished copy beats an unfinished one, and the activity calendar keeps the
// higher count per day.

export const MAX_TESTS = 200;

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

export function merge(base, incoming) {
  const out = { attempts: { ...base.attempts }, tests: base.tests.slice(), activity: { ...base.activity } };
  for (const [id, v] of Object.entries(incoming.attempts)) {
    const mine = out.attempts[id];
    if (!mine || (v.t || 0) > (mine.t || 0)) out.attempts[id] = { ...(mine || {}), ...v };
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
