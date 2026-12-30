// Progress merging for the server copy (api/progress.js). The browser does the same in js/serversync.js.
// Rules match the browser (App.mergeAttempt in js/core.js): per problem the newer copy wins (by its t
// timestamp) except that a view never hides a solve or miss made elsewhere (see mergeAttempt), tests are a
// union by id where a finished copy beats an unfinished one, and the activity calendar keeps the
// higher count per day. Deleted tests and cleared results are remembered with their time (deleted) and
// applied to both copies before merging, so an old copy on another device can't bring them back. Book chapters
// ticked off are { chapter: time ticked, or minus the time unticked }; the later change wins.

import '../js/plan-data.js';
const PlanData = globalThis.PlanData;

export const MAX_TESTS = 200;
const MAX_DELETED = 5000;     // per kind; the newest are kept
const HIST_MAX = 200;
const HIST_CODES = ['c', 'w', 'r'];
const RANK = { v: 0, r: 1, w: 2, c: 3 };

export function emptyProgress() {
  return { attempts: {}, tests: [], activity: {}, deleted: { tests: {}, attempts: {} }, chapters: {} };
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

const newest = (entries) => Object.fromEntries(entries.sort((x, y) => y[1] - x[1]).slice(0, MAX_DELETED));

// keep only the synced fields and drop anything malformed
export function clean(body) {
  const out = emptyProgress();
  if (!isObj(body)) return out;
  const plan = PlanData.clean(body.plan);
  if (plan) out.plan = plan;
  if (isObj(body.attempts)) {
    for (const [id, a] of Object.entries(body.attempts)) {
      if (!isObj(a) || id.length > 120) continue;
      const c = { s: typeof a.s === 'string' ? a.s.slice(0, 2) : 'v', t: +a.t || 0 };
      if (a.n) c.n = Math.max(0, Math.min(1e6, +a.n || 0));
      if (a.first) c.first = +a.first || 0;
      if (a.star) c.star = 1;
      if (+a.starAt > 0) c.starAt = +a.starAt;
      if (a.note) c.note = String(a.note).slice(0, 2000);
      if (+a.noteAt > 0) c.noteAt = +a.noteAt;
      if (a.solvedAt) c.solvedAt = +a.solvedAt || 0;
      if (a.rv) c.rv = +a.rv || 0;
      if (a.lastTime) c.lastTime = +a.lastTime || 0;
      if (Array.isArray(a.h)) {
        const h = a.h.filter((e) => Array.isArray(e) && +e[0] > 0 && HIST_CODES.includes(e[1]))
          .slice(-HIST_MAX).map((e) => (e[2] ? [+e[0], e[1], String(e[2]).slice(0, 80)] : [+e[0], e[1]]));
        if (h.length) c.h = h;
      }
      out.attempts[id] = c;
    }
  }
  if (Array.isArray(body.tests)) {
    out.tests = body.tests.filter((t) => isObj(t) && typeof t.id === 'string' && Array.isArray(t.ids)).slice(0, MAX_TESTS);
  }
  // the site no longer sends or reads these counts (the calendar comes from the result logs); old ones are kept
  if (isObj(body.activity)) {
    for (const [day, n] of Object.entries(body.activity)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(day) && +n > 0) out.activity[day] = Math.min(1e6, +n);
    }
  }
  if (isObj(body.deleted)) {
    for (const kind of ['tests', 'attempts']) {
      if (!isObj(body.deleted[kind])) continue;
      out.deleted[kind] = newest(Object.entries(body.deleted[kind]).filter(([id, time]) => id.length <= 120 && +time > 0)
        .map(([id, time]) => [id, +time]));
    }
  }
  if (isObj(body.chapters)) {
    for (const [n, t] of Object.entries(body.chapters)) if (/^\d{1,3}$/.test(n) && Number.isFinite(+t) && +t) out.chapters[n] = +t;
  }
  return out;
}

// the stored text -> progress
export function parse(raw) {
  if (!raw) return emptyProgress();
  try { return clean(JSON.parse(raw)); } catch (e) { return emptyProgress(); }
}

// result logs h = [[time, 'c' | 'w' | 'r', answer?], ...]: union, oldest first, last HIST_MAX kept
export function mergeHist(x, y) {
  const seen = new Map();
  for (const e of [...(x || []), ...(y || [])]) {
    if (!Array.isArray(e)) continue;
    const same = seen.get(e[0] + e[1]);
    if (!same || e.length > same.length) seen.set(e[0] + e[1], e);     // keep the copy that has the answer
  }
  return [...seen.values()].sort((p, q) => p[0] - q[0]).slice(-HIST_MAX);
}

// "Mark as revealed" stores its time as rv. Unlike opening the answer, it replaces solved / missed,
// until a right or wrong answer is logged after it. Same as js/core.js.
const lastJudged = (h) => (h || []).reduce((t, e) => (e[1] === 'r' ? t : Math.max(t, e[0])), 0);

// The star and the note each carry the time they were last changed (starAt, noteAt), and the later change
// wins. Without it a removed star or an erased note looks like a missing field, and an old copy fills it back in.
function laterField(out, mine, v, key, at) {
  if ((mine[at] || 0) === (v[at] || 0)) return;
  const from = (mine[at] || 0) > (v[at] || 0) ? mine : v;
  out[at] = from[at];
  if (from[key]) out[key] = from[key]; else delete out[key];
}

// One problem's attempt from two places (same as App.mergeAttempt in js/core.js): the newer copy's
// fields win, except that a mere view never hides a result, the more recent result decides
// solved / missed (a reveal never replaces either), and counts, first dates and logs are combined.
// The star and note go by their own times (laterField).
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
  if (mine.rv || v.rv) out.rv = Math.max(mine.rv || 0, v.rv || 0);
  if (out.rv > lastJudged(out.h)) out.s = 'r';
  laterField(out, mine, v, 'star', 'starAt');
  laterField(out, mine, v, 'note', 'noteAt');
  return out;
}

// An attempt without the results logged up to `time`; its star, note and first-opened date stay
// (same as App.scrubAttempt in js/core.js).
export function scrubAttempt(a, time) {
  if (!a || !time) return a;
  const old = a.h || [];
  const h = old.filter((e) => e[0] > time);
  if (h.length ? h.length === old.length : (!a.s || a.s === 'v') && !a.n && !a.solvedAt && !old.length) return a;
  const out = { ...a, s: 'v' };
  delete out.h; delete out.n; delete out.solvedAt; delete out.lastTime;
  if (!(out.rv > time)) delete out.rv;
  if (h.length) {
    const solve = h.find((e) => e[1] === 'c');
    const n = h.filter((e) => e[1] !== 'r').length;
    out.h = h;
    out.s = solve ? 'c' : n ? 'w' : 'r';
    if (n) out.n = n;
    if (solve) out.solvedAt = solve[0];
    if (out.rv > lastJudged(h)) out.s = 'r';
  }
  return out;
}

function mergeDeleted(x, y) {
  const out = {};
  for (const kind of ['tests', 'attempts']) {
    const all = { ...x[kind] };
    for (const [id, time] of Object.entries(y[kind])) all[id] = Math.max(all[id] || 0, time);
    out[kind] = newest(Object.entries(all));
  }
  return out;
}

function applyDeleted(p, deleted) {
  const attempts = { ...p.attempts };
  for (const [id, time] of Object.entries(deleted.attempts)) if (attempts[id]) attempts[id] = scrubAttempt(attempts[id], time);
  return { ...p, attempts, tests: p.tests.filter((t) => !deleted.tests[t.id]), activity: { ...p.activity }, deleted, chapters: { ...p.chapters } };
}

// Progress -> Reset: the incoming copy replaces the stored one, but earlier deletions are still remembered
export function replaceWith(base, incoming) {
  return applyDeleted(incoming, mergeDeleted(base.deleted, incoming.deleted));
}

export function merge(base, other) {
  const deleted = mergeDeleted(base.deleted, other.deleted);
  const out = applyDeleted(base, deleted), incoming = applyDeleted(other, deleted);
  const plan = PlanData.merge(base.plan, other.plan);
  if (plan) out.plan = plan;
  for (const [id, v] of Object.entries(incoming.attempts)) {
    out.attempts[id] = mergeAttempt(out.attempts[id], v);
  }
  const have = new Map(out.tests.map((t) => [t.id, t]));
  for (const t of incoming.tests) {
    const mine = have.get(t.id);
    if (!mine) { out.tests.push(t); have.set(t.id, t); }
    else if ((t.finished && !mine.finished) || PlanData.newerTest(t, mine)) { out.tests[out.tests.indexOf(mine)] = t; have.set(t.id, t); }
  }
  out.tests.sort((x, y) => (y.created || 0) - (x.created || 0));
  out.tests = out.tests.slice(0, MAX_TESTS);
  for (const [day, n] of Object.entries(incoming.activity)) {
    if ((out.activity[day] || 0) < n) out.activity[day] = n;
  }
  for (const [n, t] of Object.entries(incoming.chapters)) {
    if (Math.abs(t) > Math.abs(out.chapters[n] || 0)) out.chapters[n] = t;
  }
  return out;
}
