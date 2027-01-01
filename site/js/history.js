/* history.js: every answer you submitted, newest first
 *
 * The rows come from the result logs of the attempts, h = [[time, 'c' | 'w' | 'r', answer?], ...]. Answers
 * are logged since this page exists; for older entries the answer is taken from the test or practice session they
 * belong to. Looking at the same problem's answer again adds no row (App.countedHist).
 * Results that only a saved test knows about are added from that test.
 * The activity calendar, the day streak and the daily report on the home page (daily.js) count these same rows.
 */
(function () {
  'use strict';
  const App = window.App;
  const { esc, $, $$ } = App;
  const PAGE = 100;
  const CODES = { c: 'Right', w: 'Wrong', r: 'Revealed' };
  const f = { day: '', code: '', q: '', shown: PAGE };      // kept while you move around the site

  // -> [{ time (0 = unknown), code, id, p, ans, test }], newest first
  // st: someone else's progress (their profile); your own when left out
  App.submissions = function (st) {
    const cleared = st ? st.deleted.attempts : App.deletions().attempts;
    st = st || App.state;
    const tests = st.tests.filter((t) => t.finished);
    const byProblem = new Map();
    tests.forEach((t) => t.ids.forEach((id) => { if (!byProblem.has(id)) byProblem.set(id, []); byProblem.get(id).push(t); }));
    // practice answers are logged as you go; a test logs all of them when it is submitted
    const within = (t, time) => time >= (t.kind === 'practice' ? t.created : t.finished) - 1000 && time <= t.finished + 5000;
    const rows = [];
    const covered = new Set();
    for (const [id, a] of Object.entries(st.attempts)) {
      const p = App.byId.get(id);
      if (!p) continue;
      const h = App.countedHist(a);
      const own = byProblem.get(id) || [];
      h.forEach((e, k) => {
        // an answer the checker couldn't judge is logged when you mark it, maybe long after the test
        const test = own.find((t) => within(t, e[0]) || ((t.self || {})[id] === e[1] && e[0] > t.finished && !covered.has(t.id + ' ' + id))) || null;
        let ans = e[2] || '';
        if (test && e[1] !== 'r') {
          covered.add(test.id + ' ' + id);
          // a session keeps only the last answer to each problem
          const last = !h.slice(k + 1).some((x) => x[1] !== 'r' && within(test, x[0]));
          if (!ans && last) ans = (test.answers || {})[id] || '';
        }
        rows.push({ time: e[0], code: e[1], id, p, ans, test });
      });
      // saved before results were logged one by one
      if (!h.length && CODES[a.s] && !own.length) rows.push({ time: a.s === 'c' ? a.solvedAt || 0 : 0, code: a.s, id, p, ans: '', test: null });
    }
    for (const t of tests) {
      for (const id of t.ids) {
        const code = (t.self || {})[id] || (t.results || {})[id];
        const p = App.byId.get(id);
        if (!p || (code !== 'c' && code !== 'w') || covered.has(t.id + ' ' + id) || cleared[id] >= t.finished) continue;
        rows.push({ time: t.finished, code, id, p, ans: (t.answers || {})[id] || '', test: t });
      }
    }
    return rows.sort((x, y) => y.time - x.time);
  };

  // rows of App.submissions -> { '2026-01-31': { c, w, r } }
  App.countDays = function (rows) {
    const byDay = {};
    rows.forEach((r) => {
      if (!r.time) return;
      const k = App.dayKey(new Date(r.time));
      byDay[k] = byDay[k] || { c: 0, w: 0, r: 0 };
      byDay[k][r.code]++;
    });
    return byDay;
  };
  // days in a row with an answer submitted; looking answers up doesn't count
  App.streak = function (byDay) {
    let n = 0;
    const d = new Date();
    for (;;) {
      const k = App.dayKey(d), v = byDay[k];
      if (v && v.c + v.w) { n++; d.setDate(d.getDate() - 1); } else if (n === 0 && k === App.today()) { d.setDate(d.getDate() - 1); } else break;
    }
    return n;
  };

  const dayName = (time) => {
    if (!time) return 'Date not recorded';
    const d = new Date(time), y = new Date();
    if (d.toDateString() === y.toDateString()) return 'Today';
    y.setDate(y.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };

  // day: show only that day, '2026-01-31' (a square of the activity calendar)
  App.views.history = function (el, day) {
    if (day && day !== f.day) { f.code = ''; f.q = ''; }
    if ((day || '') !== f.day) f.shown = PAGE;
    f.day = day || '';
    const all = App.submissions().filter((r) => !day || (r.time && App.dayKey(new Date(r.time)) === day));
    const count = (code) => all.filter((r) => r.code === code).length;
    const seg = [['', 'All', all.length], ['c', 'Right', count('c')], ['w', 'Wrong', count('w')], ['r', 'Revealed', count('r')]];
    el.innerHTML = `
      <div class="page-head"><div><h1>History</h1><p>${day ? 'Showing one day: ' + esc(dayName(new Date(day + 'T12:00').getTime())) + '. <a href="#/history">Show all days</a>' : 'Every answer you submitted and every answer you looked up, newest first.'}</p></div>
        <a class="btn" href="#/progress">Progress →</a></div>
      <div class="card">
        <div class="row" style="margin-bottom:12px">
          <div class="seg" id="hCode">${seg.map(([v, name, n]) => '<button data-v="' + v + '">' + name + ' (' + n.toLocaleString() + ')</button>').join('')}</div>
          <input type="search" id="hq" placeholder="Find a problem or test, e.g. 2019 AIME II" aria-label="Find a problem or test" style="flex:1 1 220px;min-width:0">
        </div>
        <div id="hRows"></div>
      </div>`;
    const draw = () => {
      $$('#hCode button', el).forEach((b) => b.classList.toggle('on', b.dataset.v === f.code));
      const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
      const rows = all.filter((r) => {
        if (f.code && r.code !== f.code) return false;
        if (!words.length) return true;
        const text = (App.title(r.p) + ' ' + App.shortTitle(r.p) + ' ' + (r.test ? r.test.title : '')).toLowerCase();
        return words.every((w) => text.includes(w));
      });
      let last = null;
      const body = rows.slice(0, f.shown).map((r) => {
        const name = dayName(r.time);
        const head = name === last ? '' : '<tr class="hist-day"><th colspan="5">' + esc(name) + '</th></tr>';
        last = name;
        const time = r.time ? new Date(r.time) : null;
        return head + '<tr><td class="hist-time">' + (time ? '<time datetime="' + time.toISOString() + '" title="' + esc(time.toLocaleString()) + '">' + esc(time.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })) + '</time>' : '') +
          '</td><td><a href="#/p/' + esc(r.id) + '">' + esc(App.shortTitle(r.p)) + '</a></td><td>' + (r.ans ? '<code>' + esc(r.ans) + '</code>' : '<span class="muted">—</span>') +
          '</td><td><span class="status-pill st-' + r.code + '">' + CODES[r.code] + '</span></td><td class="hist-in">' +
          (r.test ? '<a href="#/test/' + esc(r.test.id) + '">' + esc(r.test.title) + '</a>' : '') + '</td></tr>';
      }).join('');
      $('#hRows', el).innerHTML = body
        ? '<table class="tbl hist"><thead><tr><th>Time</th><th>Problem</th><th>Your answer</th><th>Result</th><th class="hist-in">Test or session</th></tr></thead><tbody>' + body + '</tbody></table>' +
          (rows.length > f.shown ? '<div class="pager"><button class="btn" id="hMore">Show more (' + (rows.length - f.shown).toLocaleString() + ' left)</button></div>' : '')
        : '<div class="empty">' + (all.length ? 'Nothing matches.' : day ? 'No answers on this day.' : 'No answers yet. <a href="#/practice">Start practising</a>.') + '</div>';
      const more = $('#hMore', el);
      if (more) more.addEventListener('click', () => { f.shown += PAGE; draw(); });
    };
    $$('#hCode button', el).forEach((b) => b.addEventListener('click', () => { f.code = b.dataset.v; f.shown = PAGE; draw(); }));
    $('#hq', el).value = f.q;
    $('#hq', el).addEventListener('input', (e) => { f.q = e.target.value; f.shown = PAGE; draw(); });
    draw();
  };
})();
