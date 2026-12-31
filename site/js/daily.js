/* daily.js: the parts of the home page that change every day: the countdown to the AIME, the report on
 * today's work and today's leaderboard (the card's rows come from people.js). A day starts at your midnight. */
(function () {
  'use strict';
  const App = window.App;
  const { esc, $ } = App;

  // First and last day of each AIME. Add the next one when the MAA announces it; without one the countdown is hidden.
  const AIME = [['2027-02-05', '2027-02-06']];

  const noon = (iso) => new Date(iso + 'T12:00');
  let shownDay = '';

  function countdown(today) {
    const next = AIME.find(([, last]) => last >= today);
    if (!next) return '';
    const days = Math.round((noon(next[0]) - noon(today)) / 864e5);
    const when = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric' }).formatRange(noon(next[0]), noon(next[1]));
    return '<div class="card countdown">' + (days > 0 ? '<b>' + days + '</b><span>' + (days === 1 ? 'day' : 'days') + ' until the AIME</span>' : '<span>The AIME is on. Good luck!</span>') +
      '<span class="muted">' + esc(when) + '</span></div>';
  }

  // problems solved for the first time on that day; the leaderboard counts the same way (lib/people.js)
  function newSolves(day) {
    return Object.entries(App.state.attempts).filter(([id, a]) => {
      if (a.s !== 'c' || !App.byId.has(id)) return false;
      const t = a.solvedAt || ((a.h || []).find((e) => e[1] === 'c') || [0])[0];
      return t && App.dayKey(new Date(t)) === day;
    }).map(([id]) => App.byId.get(id));
  }

  function report(today, solved) {
    const d = noon(today);
    d.setDate(d.getDate() - 1);
    const yesterday = App.dayKey(d);
    const byDay = App.countDays(App.submissions());
    const none = { c: 0, w: 0, r: 0 };
    const now = byDay[today] || none, before = byDay[yesterday] || none;
    const streak = App.streak(byDay);
    const checked = now.c + now.w;
    const right = (v) => v.c + ' of ' + (v.c + v.w) + ' right';
    const kpi = (v, k) => '<div class="kpi"><div class="v">' + v + '</div><div class="k">' + k + '</div></div>';
    const lines = [];
    if (solved.length) {
      lines.push(['Topics', Object.keys(App.TOPICS).map((t) => [t, solved.filter((p) => p.t === t).length]).filter((x) => x[1])
        .map(([t, n]) => '<span class="chip topic topic-' + t + '">' + esc(App.TOPICS[t]) + ' · ' + n + '</span>').join(' ')]);
      const top = solved.reduce((m, p) => (p.d > m.d ? p : m));
      lines.push(['Hardest solve', '<a href="#/p/' + esc(top.i) + '">' + esc(App.shortTitle(top)) + '</a>, difficulty ' + Math.round(top.d)]);
    }
    const tests = App.state.tests.filter((t) => t.finished && App.dayKey(new Date(t.finished)) === today);
    if (tests.length) {
      lines.push(['Finished', tests.map((t) => '<a href="#/test/' + esc(t.id) + '">' + esc(t.title) + '</a> ' + App.tests.scoreOf(t).correct + '/' + t.ids.length).join('<br>')]);
    }
    const old = newSolves(yesterday).length;
    lines.push(['Yesterday', before.c + before.w ? old + ' solved, ' + right(before) : before.r ? before.r + ' revealed' : 'No answers']);
    return '<div class="card"><div class="section-title"><h2>Today’s progress report</h2>' + (checked + now.r ? '<a href="#/history/' + today + '">Today’s answers →</a>' : '<a href="#/progress">All progress →</a>') + '</div>' +
      '<div class="muted">' + esc(noon(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })) + '</div>' +
      '<div class="grid grid-4">' + kpi(solved.length, 'New solved') + kpi(checked ? Math.round((100 * now.c) / checked) + '%' : '—', checked ? 'Accuracy (' + now.c + ' of ' + checked + ')' : 'Accuracy') +
      kpi(now.r, 'Revealed') + kpi(streak, 'Day streak') + '</div>' +
      (checked ? '' : '<p>No answers yet today. ' + (streak ? 'Answer a problem to keep your ' + streak + '-day streak. ' : '') + '<a href="#/practice">Practice →</a></p>') +
      '<dl>' + lines.map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>').join('') + '</dl></div>';
  }

  // -> { countdown, today } for the home page's HTML, and start(el) to call once it is on the page
  App.daily = function () {
    const today = shownDay = App.today();
    const solved = newSolves(today), board = App.hasPeople();
    return {
      countdown: countdown(today),
      today: '<div class="section daily' + (board ? '' : ' solo') + '">' + report(today, solved) +
        (board ? '<div class="card"><div class="section-title"><h2>Today’s leaderboard</h2><a href="#/leaderboard">All time →</a></div><div id="dayBoard"></div></div>' : '') + '</div>',
      start: (el) => { if (board) App.dailyBoard($('#dayBoard', el), { solved: solved.length, aime: solved.filter((p) => p.c === 'AIME').length }); },
    };
  };

  // a home page left open overnight moves on to the new day
  setInterval(() => { if (App.current === '/' && shownDay && shownDay !== App.today()) App.route(); }, 60000);
})();
