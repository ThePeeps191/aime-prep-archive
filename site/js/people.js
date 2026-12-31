/* people.js: the leaderboard, its daily version on the home page, and everyone's profile (api/people.js), for signed-in users */
(function () {
  'use strict';
  const App = window.App;
  const { esc, $, $$ } = App;
  const MIN_TRIED = 20;         // accuracy over fewer problems is shown but ranks last
  const COLS = [
    ['solved', 'Solved', (u) => u.solved],
    ['aime', 'AIME solved', (u) => u.aime],
    ['week', 'Last 7 days', (u) => u.week],
    ['acc', 'Accuracy', (u) => (u.tried >= MIN_TRIED ? u.solved / u.tried : u.tried ? u.solved / u.tried - 1 : -2)],
    ['best', 'Best AIME test', (u) => (u.best == null ? -1 : u.best)],
  ];
  const f = { by: 'solved' };

  async function get(query) {
    if (!App.hasPeople()) return { status: 0 };
    try {
      const r = await fetch('api/people' + query, { credentials: 'same-origin', cache: 'no-store' });
      return { status: r.status, data: await r.json().catch(() => null) };
    } catch (e) { return { status: 0 }; }
  }
  // show what came back, unless the reader has moved on
  function load(el, query, show) {
    const route = App.current;
    el.innerHTML = '<div class="loading">Loading…</div>';
    get(query).then((r) => {
      if (App.current !== route) return;
      if (r.status === 200 && r.data) return show(r.data);
      if (r.status === 401) { location.replace('login.html'); return; }
      el.innerHTML = '<div class="card empty">' + (r.status === 404 && r.data ? 'There is no user with this name. <a href="#/leaderboard">Leaderboard</a>'
        : 'This page needs the server, which did not answer. Reload the page to try again.') + '</div>';
    });
  }
  const profileHref = (user) => '#/profile/' + esc(user);
  function ago(t) {
    if (!t) return '—';
    const days = Math.round((new Date(App.today() + 'T12:00') - new Date(App.dayKey(new Date(t)) + 'T12:00')) / 864e5);
    return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 30 ? days + ' days ago' : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  App.views.leaderboard = function (el) {
    load(el, '', ({ me, users }) => {
      const draw = () => {
        const val = COLS.find((c) => c[0] === f.by)[2];
        const rows = users.slice().sort((a, b) => val(b) - val(a) || b.solved - a.solved || (a.user < b.user ? -1 : 1));
        const cell = {
          solved: (u) => u.solved.toLocaleString(), aime: (u) => u.aime.toLocaleString(), week: (u) => u.week.toLocaleString(),
          acc: (u) => (u.tried ? '<span' + (u.tried < MIN_TRIED ? ' class="muted"' : '') + ' title="' + u.solved + ' of ' + u.tried + ' attempted">' + Math.round((100 * u.solved) / u.tried) + '%</span>' : '—'),
          best: (u) => (u.best == null ? '—' : u.best + '/15'),
        };
        el.innerHTML = '<div class="page-head"><div><h1>Leaderboard</h1><p>Everyone with an account here. Choose a name to see their profile.</p></div>' +
          '<a class="btn" href="' + profileHref(me) + '">Your profile →</a></div>' +
          '<div class="card"><div class="lb-wrap"><table class="tbl lb"><thead><tr><th class="num">#</th><th>Name</th>' +
          COLS.map(([k, name]) => '<th class="num"' + (k === f.by ? ' aria-sort="descending"' : '') + '><button data-by="' + k + '">' + name + (k === f.by ? ' ↓' : '') + '</button></th>').join('') +
          '<th class="num">Last active</th></tr></thead><tbody>' +
          rows.map((u) => {
            const rank = u.tried ? 1 + rows.filter((x) => val(x) > val(u)).length : '—';
            return '<tr' + (u.user === me ? ' class="lb-me"' : '') + '><td class="num">' + rank + '</td><td><a href="' + profileHref(u.user) + '"><b>' + esc(u.user) + '</b></a>' + (u.user === me ? ' <span class="muted">(you)</span>' : '') + '</td>' +
              COLS.map(([k]) => '<td class="num">' + cell[k](u) + '</td>').join('') + '<td class="num">' + esc(ago(u.active)) + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<p class="hint" style="margin:12px 0 0">Choose a column to rank by it. For accuracy, anyone with fewer than ' + MIN_TRIED + ' attempted problems ranks last. ' +
          'Everyone signed in can see these numbers and each other\'s results. Notes, stars and typed answers stay private.</p></div>';
        $$('[data-by]', el).forEach((b) => b.addEventListener('click', () => { f.by = b.dataset.by; draw(); $('[data-by="' + f.by + '"]', el).focus({ preventScroll: true }); }));
      };
      draw();
    });
  };

  // Today's leaderboard on the home page: new problems solved since your midnight. mine: { solved, aime }, your own
  // count from this browser, which is ahead of the server for a few seconds after each answer.
  App.hasPeople = () => !App.HOSTED && /^https?:$/.test(location.protocol);
  const TOP = 10;
  let dayBoard = null;          // the last answer, shown while a new one loads
  App.dailyBoard = function (el, mine) {
    const today = App.today();
    const draw = ({ me, day }) => {
      const S = App.sync;
      const rows = S && S.user === me && S.status === 'synced'
        ? day.filter((u) => u.user !== me).concat(mine.solved ? [{ user: me, ...mine }] : []) : day.slice();
      rows.sort((a, b) => b.solved - a.solved || b.aime - a.aime || (a.user < b.user ? -1 : 1));
      if (!rows.length) { el.innerHTML = '<p class="hint">Nobody has solved a new problem yet today. <a href="#/practice">Be the first</a>.</p>'; return; }
      const line = (u) => '<tr' + (u.user === me ? ' class="lb-me"' : '') + '><td class="num">' + (1 + rows.filter((x) => x.solved > u.solved).length) + '</td><td><a href="' + profileHref(u.user) + '"><b>' + esc(u.user) + '</b></a>' +
        (u.user === me ? ' <span class="muted">(you)</span>' : '') + '</td><td class="num">' + u.solved.toLocaleString() + '</td><td class="num">' + u.aime.toLocaleString() + '</td></tr>';
      const own = rows.findIndex((u) => u.user === me);
      el.innerHTML = '<div class="lb-wrap"><table class="tbl lb"><thead><tr><th class="num">#</th><th>Name</th><th class="num">Solved</th><th class="num">AIME</th></tr></thead><tbody>' +
        rows.slice(0, TOP).map(line).join('') + (own >= TOP ? line(rows[own]) : '') + '</tbody></table></div>' +
        (own < 0 ? '<p class="hint" style="margin:10px 0 0">Solve a new problem today to join.</p>' : '');
    };
    if (dayBoard && dayBoard.today === today) draw(dayBoard.data); else el.innerHTML = '<p class="hint">Loading…</p>';
    get('?since=' + new Date().setHours(0, 0, 0, 0)).then((r) => {
      if (r.status === 200 && r.data) { dayBoard = { today, data: r.data }; draw(r.data); }
      else if (!dayBoard || dayBoard.today !== today) el.innerHTML = '<p class="hint">The leaderboard did not load. Reload the page to try again.</p>';
    });
  };

  App.views.profile = function (el, user) {
    load(el, '?user=' + encodeURIComponent(user), (data) => {
      const st = data.progress, mine = data.user === data.me;
      const D = App.dashboard(st, false);
      const tests = st.tests.slice().sort((a, b) => b.finished - a.finished);
      const testRows = tests.slice(0, 30).map((t) => '<tr><td>' + esc(new Date(t.finished).toLocaleDateString()) + '</td><td>' + esc(t.title) + '</td><td class="num">' + App.tests.scoreOf(t).correct + ' / ' + t.ids.length +
        '</td><td class="num">' + App.fmtTime(t.elapsed) + '</td></tr>').join('');
      const rows = App.submissions(st);
      const name = { c: 'Right', w: 'Wrong', r: 'Revealed' };
      el.innerHTML = '<div class="page-head"><div><h1>' + esc(data.user) + '</h1><p>' + (data.joined ? 'Joined ' + esc(new Date(data.joined).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })) + '. ' : '') +
        (mine ? 'This is your profile as others see it.' : '') + '</p></div><div class="row">' + (mine ? '<a class="btn" href="#/progress">Your progress</a>' : '') + '<a class="btn" href="#/leaderboard">Leaderboard</a></div></div>' +
        D.kpis +
        '<div class="grid grid-2 section"><div class="card chart-card"><h3>Solved by topic and difficulty</h3><div class="sub">Darker means more solved.</div>' + D.heat + '</div>' +
        '<div class="card chart-card"><h3>Accuracy by topic</h3><div class="sub">Share of attempted problems solved (answers revealed count as misses).</div>' + D.accBars +
        '<h3 style="margin-top:18px">Activity</h3><div class="sub">Answers per day, last 26 weeks.</div>' + D.cal + '</div></div>' +
        '<div class="grid grid-2 section"><div class="card"><h3>Tests</h3>' + (testRows ? '<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Date</th><th>Test</th><th class="num">Score</th><th class="num">Time</th></tr></thead><tbody>' + testRows + '</tbody></table></div>' : '<p class="hint">No finished tests yet.</p>') + '</div>' +
        '<div class="card"><h3>Recent results</h3><div id="pfRows"></div></div></div>';
      let shown = 20;
      const draw = () => {
        const box = $('#pfRows', el);
        box.innerHTML = rows.length ? '<table class="tbl"><tbody>' + rows.slice(0, shown).map((r) => '<tr><td><a href="#/p/' + esc(r.id) + '">' + esc(App.shortTitle(r.p)) + '</a></td><td><span class="status-pill st-' + r.code + '">' + name[r.code] +
          '</span></td><td class="num">' + esc(ago(r.time)) + '</td></tr>').join('') + '</tbody></table>' + (rows.length > shown ? '<div class="pager"><button class="btn">Show more (' + (rows.length - shown).toLocaleString() + ' left)</button></div>' : '')
          : '<p class="hint">No results yet.</p>';
        const more = $('.pager button', box);
        if (more) more.addEventListener('click', () => { shown += 50; draw(); });
      };
      draw();
    });
  };
})();
