// What signed-in users may see of each other (api/people.js): a line on the leaderboard and a profile.
// Built field by field from the stored progress, so notes, stars, typed answers, unfinished tests and
// problems that were only opened never leave the server, and malformed values can't break another
// user's page.

const WEEK = 7 * 864e5;
const RESULTS = ['c', 'w', 'r'];
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const text = (v, n) => String(v == null ? '' : v).slice(0, n);
// a time the browser can format; clocks may run a little ahead
const time = (v, now) => (+v > 0 && +v < now + 864e5 ? +v : 0);
const log = (a, now) => (a.h || []).filter((e) => time(e[0], now));

function finishedTests(p, now) {
  return p.tests.filter((t) => time(t.finished, now)).map((t) => {
    const ids = t.ids.filter((id) => typeof id === 'string').slice(0, 1000);
    const pick = (from) => Object.fromEntries(ids.filter((id) => isObj(from) && ['c', 'w', 'u'].includes(from[id])).map((id) => [id, from[id]]));
    return {
      id: text(t.id, 80), kind: text(t.kind, 20), title: text(t.title, 120), ids, aimeFormat: !!t.aimeFormat,
      created: time(t.created, now) || +t.finished, finished: +t.finished, elapsed: Math.max(0, +t.elapsed || 0),
      results: pick(t.results), self: pick(t.self),
    };
  });
}

// p: progress as returned by clean()
export function boardRow(user, p, now = Date.now()) {
  const row = { user, solved: 0, aime: 0, tried: 0, week: 0, best: null, active: 0 };
  for (const [id, a] of Object.entries(p.attempts)) {
    if (!RESULTS.includes(a.s)) continue;
    const h = log(a, now);
    row.tried++;
    if (h.length) row.active = Math.max(row.active, h[h.length - 1][0]);
    if (a.s !== 'c') continue;
    row.solved++;
    if (id.startsWith('aime-')) row.aime++;
    const at = time(a.solvedAt, now) || (h.find((e) => e[1] === 'c') || [0])[0];
    if (at > now - WEEK) row.week++;
  }
  for (const t of finishedTests(p, now)) {
    row.active = Math.max(row.active, t.finished);
    if (t.kind !== 'mock' && !(t.kind === 'paper' && t.aimeFormat)) continue;
    row.best = Math.max(row.best || 0, t.ids.filter((id) => (t.self[id] || t.results[id]) === 'c').length);
  }
  return row;
}

export function publicProfile(p, now = Date.now()) {
  const attempts = {}, cleared = {};
  for (const [id, a] of Object.entries(p.attempts)) {
    if (!RESULTS.includes(a.s)) continue;
    const c = { s: a.s }, h = log(a, now).map((e) => [e[0], e[1]]);
    if (h.length) c.h = h;
    if (time(a.solvedAt, now)) c.solvedAt = +a.solvedAt;
    attempts[id] = c;
  }
  const tests = finishedTests(p, now);
  // a test keeps its score when a problem's result is cleared; the page needs to know not to list that result
  for (const t of tests) for (const id of t.ids) if (p.deleted.attempts[id]) cleared[id] = p.deleted.attempts[id];
  return { attempts, tests, deleted: { attempts: cleared } };
}
