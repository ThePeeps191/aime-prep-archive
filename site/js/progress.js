/* progress.js: personal dashboard (stats, heatmap, accuracy, activity, history, backup) */
(function () {
  'use strict';
  const App = window.App;
  const { esc, $, $$ } = App;

  // one shared hover tooltip for every chart mark carrying data-tip
  let tip = null;
  function ensureTip() {
    if (tip) return tip;
    tip = document.createElement('div');
    tip.className = 'viz-tip';
    document.body.appendChild(tip);
    document.addEventListener('mousemove', (e) => {
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (!t) { tip.style.opacity = 0; return; }
      tip.innerHTML = t.getAttribute('data-tip');
      tip.style.opacity = 1;
      const x = Math.min(window.innerWidth - tip.offsetWidth - 8, e.clientX + 14);
      const y = Math.max(8, e.clientY - tip.offsetHeight - 10);
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    });
    return tip;
  }

  // The numbers and charts of the Progress page and of a profile. st: { attempts, tests, deleted };
  // mine: it is your own Progress page, so the charts link to Browse and History.
  App.dashboard = function (st, mine) {
    ensureTip();
    const att = st.attempts;
    const entries = Object.entries(att).filter(([id]) => App.byId.has(id));
    const solved = entries.filter(([, a]) => a.s === 'c');
    const missed = entries.filter(([, a]) => a.s === 'w' || a.s === 'r');
    const tried = solved.length + missed.length;
    const acc = tried ? Math.round((100 * solved.length) / tried) : 0;
    const starred = entries.filter(([, a]) => a.star);
    const tests = st.tests.filter((t) => t.finished);
    const mocks = tests.filter((t) => t.kind === 'mock' || (t.kind === 'paper' && t.aimeFormat));
    const best = mocks.reduce((m, t) => Math.max(m, App.tests.scoreOf(t).correct), 0);
    // the History entries per day: { c, w, r }
    const byDay = {};
    (mine ? App.submissions() : App.submissions(st)).forEach((r) => {
      if (!r.time) return;
      const k = App.dayKey(new Date(r.time));
      byDay[k] = byDay[k] || { c: 0, w: 0, r: 0 };
      byDay[k][r.code]++;
    });
    const streak = (() => {         // days in a row with an answer submitted; looking answers up doesn't count
      let n = 0;
      const d = new Date();
      for (;;) {
        const k = App.dayKey(d), v = byDay[k];
        if (v && v.c + v.w) { n++; d.setDate(d.getDate() - 1); } else if (n === 0 && k === App.today()) { d.setDate(d.getDate() - 1); } else break;
      }
      return n;
    })();

    // ------- heatmap: topic x difficulty band, solved counts
    const topics = Object.keys(App.TOPICS);
    const bands = App.BANDS;
    const grid = {};
    entries.forEach(([id, a]) => {
      if (!a.s || a.s === 'v') return;
      const p = App.byId.get(id);
      const k = p.t + '|' + App.band(p.d).key;
      grid[k] = grid[k] || { c: 0, t: 0 };
      grid[k].t++;
      if (a.s === 'c') grid[k].c++;
    });
    const avail = {};
    App.P.forEach((p) => { if (App.visible(p)) { const k = p.t + '|' + App.band(p.d).key; avail[k] = (avail[k] || 0) + 1; } });
    const maxC = Math.max(1, ...Object.values(grid).map((g) => g.c));
    const step = (v) => (v <= 0 ? 0 : Math.min(6, 1 + Math.floor((5.999 * v) / maxC)));
    let heat = '<div class="heat" style="grid-template-columns:120px repeat(' + bands.length + ',minmax(44px,1fr))"><div></div>' +
      bands.map((b) => '<div class="hh" title="' + esc(b.desc) + '">' + esc(b.name) + '</div>').join('');
    topics.forEach((t) => {
      heat += '<div class="hl"><span class="chip topic topic-' + t + '">' + esc(App.TOPICS[t]) + '</span></div>';
      bands.forEach((b) => {
        const g = grid[t + '|' + b.key] || { c: 0, t: 0 };
        const s = step(g.c);
        const ink = s >= 4 ? 'var(--s-ink-hi)' : 'var(--fg)';
        const tipTxt = '<b>' + esc(App.TOPICS[t]) + ' · ' + esc(b.name) + '</b><br>' + g.c + ' solved of ' + g.t + ' attempted<br>' + (avail[t + '|' + b.key] || 0) + ' problems available';
        heat += (mine ? '<a class="hc" href="#/browse?t=' + t + '&d0=' + b.lo + '&d1=' + b.hi + '&st=unsolved"' : '<div class="hc"') + ' data-tip="' + esc(tipTxt) +
          '" style="background:var(--s' + s + ');color:' + ink + ';text-decoration:none">' + (g.c || (g.t ? '0' : '')) + (mine ? '</a>' : '</div>');
      });
    });
    heat += '</div>';

    // ------- accuracy by topic (one bar per topic, direct-labelled)
    const byT = {};
    entries.forEach(([id, a]) => {
      if (a.s !== 'c' && a.s !== 'w' && a.s !== 'r') return;
      const t = App.byId.get(id).t;
      byT[t] = byT[t] || { c: 0, n: 0 };
      byT[t].n++;
      if (a.s === 'c') byT[t].c++;
    });
    const accBars = topics.map((t) => {
      const v = byT[t] || { c: 0, n: 0 };
      const pct = v.n ? (100 * v.c) / v.n : 0;
      return '<div class="hbar"><span><span class="chip topic topic-' + t + '">' + esc(App.TOPICS[t]) + '</span></span>' +
        '<div class="track" data-tip="<b>' + esc(App.TOPICS[t]) + '</b><br>' + v.c + ' of ' + v.n + ' correct"><div class="fill topic-' + t + '" style="width:' + pct.toFixed(1) + '%;background:var(--tc)"></div></div>' +
        '<span class="val">' + (v.n ? Math.round(pct) + '% · ' + v.n : '—') + '</span></div>';
    }).join('');

    // ------- activity calendar (26 weeks)
    const days = [];
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - (7 * 26 - 1) - start.getDay());
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const v = byDay[App.dayKey(d)] || { c: 0, w: 0, r: 0 };
      days.push([App.dayKey(d), v.c + v.w + v.r, v]);
    }
    const maxA = Math.max(1, ...days.map((d) => d[1]));
    const cal = '<div class="cal">' + days.map(([k, n, v]) => {
      if (!n) return '<span data-tip="' + k + ': no answers"></span>';
      const text = k + ': ' + [[v.c, 'right'], [v.w, 'wrong'], [v.r, 'revealed']].filter((x) => x[0]).map((x) => x.join(' ')).join(', ');
      return (mine ? '<a href="#/history/' + k + '"' : '<span role="img"') + ' data-tip="' + text + '" aria-label="' + text + '" style="background:var(--s' + Math.min(6, 1 + Math.floor((5.999 * n) / maxA)) + ')">' + (mine ? '</a>' : '</span>');
    }).join('') + '</div>';

    const kpis = `
      <div class="grid grid-4">
        <div class="kpi"><div class="v">${solved.length.toLocaleString()}</div><div class="k">Problems solved</div></div>
        <div class="kpi"><div class="v">${tried ? acc + '%' : '—'}</div><div class="k">Accuracy (${tried} attempted)</div></div>
        <div class="kpi"><div class="v">${streak}</div><div class="k">Day streak</div></div>
        <div class="kpi"><div class="v">${mocks.length ? best + '/15' : '—'}</div><div class="k">Best AIME-format test (${mocks.length})</div></div>
      </div>`;
    return { missed, starred, heat, accBars, cal, kpis };
  };

  App.views.progress = function (el) {
    const { missed, starred, heat, accBars, cal, kpis } = App.dashboard(App.state, true);

    // ------- tests
    const testRows = App.state.tests.slice(0, 30).map((t) => {
      const sc = t.finished ? App.tests.scoreOf(t) : null;
      return '<tr><td>' + esc(new Date(t.created).toLocaleDateString()) + '</td><td><a href="#/test/' + t.id + '">' + esc(t.title) + '</a></td><td>' + esc(t.kind) +
        '</td><td class="num">' + (sc ? sc.correct + ' / ' + t.ids.length : '<span class="muted">in progress</span>') + '</td><td class="num">' + (t.finished ? App.fmtTime(t.elapsed || 0) : '') +
        '</td><td class="num"><button class="btn sm" data-del="' + esc(t.id) + '" aria-label="Delete ' + esc(t.title) + '">Delete</button></td></tr>';
    }).join('');

    const recentMissed = missed.sort((a, b) => b[1].t - a[1].t).slice(0, 12).map(([id]) => '<a class="chip" href="#/p/' + id + '">' + esc(App.shortTitle(App.byId.get(id))) + '</a>').join(' ');

    el.innerHTML = `
      <div class="page-head"><div><h1>Your progress</h1><p id="syncStatus">${esc(App.sync ? App.sync.text() : 'Saved in this browser only.')}</p></div>
        <div class="row">${App.sync && App.sync.user ? '<a class="btn" href="#/profile/' + esc(App.sync.user) + '">Your profile</a>' : ''}<a class="btn" href="#/history">Full history</a><button class="btn" id="exportBtn">Export</button><label class="btn" for="importIn">Import</label><input type="file" id="importIn" accept="application/json" class="hide"><button class="btn bad" id="resetBtn">Reset</button></div></div>
      <div id="resetBox"></div>
      <div id="exportBox"></div>
      <div id="planSettings"></div>
      ${kpis}
      <div class="grid grid-2 section">
        <div class="card chart-card"><h3>Solved by topic and difficulty</h3><div class="sub">Darker means more solved. Click a cell to practise unsolved problems there.</div>${heat}</div>
        <div class="card chart-card"><h3>Accuracy by topic</h3><div class="sub">Share of attempted problems you solved (answers revealed count as misses).</div>${accBars}
          <h3 style="margin-top:18px">Activity</h3><div class="sub">Your <a href="#/history">History</a> per day, last 26 weeks. Click a day to see its answers.</div>${cal}</div>
      </div>
      <div class="grid grid-2 section">
        <div class="card"><h3>Tests</h3>${testRows ? '<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Date</th><th>Test</th><th>Type</th><th class="num">Score</th><th class="num">Time</th><th></th></tr></thead><tbody>' + testRows + '</tbody></table></div>' : '<p class="hint">No tests yet. Try a <a href="#/mock">mock AIME</a>.</p>'}</div>
        <div class="card"><h3>Review queue</h3>
          <div class="row" style="margin-bottom:10px"><a class="btn sm" href="#/browse?st=wrong">Missed / revealed (${missed.length})</a><a class="btn sm" href="#/browse?st=starred">Starred (${starred.length})</a></div>
          ${recentMissed ? '<div class="hint" style="margin-bottom:6px">Most recent misses</div><div class="row" style="gap:6px">' + recentMissed + '</div>' : '<p class="hint">Problems you miss or reveal show up here for another try.</p>'}
        </div>
      </div>`;

    if (App.plan) App.plan.settings($('#planSettings', el));

    // delete one test or practice session (confirmed in its own row)
    $$('[data-del]', el).forEach((b) => b.addEventListener('click', () => {
      const cell = b.parentNode;
      cell.innerHTML = '<span class="row" style="justify-content:flex-end;flex-wrap:nowrap;gap:6px"><button class="btn sm bad">Delete for good</button><button class="btn sm">Cancel</button></span>';
      const [yes, no] = $$('button', cell);
      yes.onclick = () => { App.deleteTest(b.dataset.del); App.toast('Deleted. Results on its problems stay.'); App.views.progress(el); };
      no.onclick = () => { cell.innerHTML = ''; cell.appendChild(b); b.focus(); };
      no.focus();
    }));

    $('#exportBtn', el).addEventListener('click', () => {
      const json = JSON.stringify(App.state);
      if (!App.HOSTED) {
        // local file: a normal download works
        const blob = new Blob([json], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'aime-prep-progress-' + App.today() + '.json';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
        return;
      }
      // hosted pages can't start downloads: offer the backup as text to copy
      const box = $('#exportBox', el);
      box.innerHTML = '<div class="card" style="margin-bottom:16px"><h3>Backup</h3><p class="hint">Copy this text and keep it somewhere safe. ' +
        'To restore it, paste it below and press Restore.</p><textarea id="exportText" rows="5" style="font-family:var(--mono);font-size:12px"></textarea>' +
        '<div class="row" style="margin-top:8px"><button class="btn primary" id="copyBtn">Copy</button><button class="btn" id="restoreBtn">Restore from pasted text</button></div></div>';
      const ta = $('#exportText', box);
      ta.value = json;
      $('#copyBtn', box).addEventListener('click', () => {
        navigator.clipboard.writeText(ta.value).then(() => App.toast('Backup copied'), () => { ta.focus(); ta.select(); App.toast('Press Ctrl+C to copy the selected text'); });
      });
      $('#restoreBtn', box).addEventListener('click', () => importText(ta.value));
    });
    function importText(txt) {
      try {
        const s = JSON.parse(txt);
        if (!s || typeof s.attempts !== 'object') throw new Error('bad file');
        if (s.plan && App.plan) s.plan = App.plan.restore(s.plan);
        Object.assign(App.state, s);
        App.upgradeScale(App.state.settings);
        App.save();
        App.toast('Progress imported');
        App.route();
      } catch (err) { App.toast('That text is not a progress backup.'); }
    }
    $('#importIn', el).addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      f.text().then(importText);
    });
    $('#resetBtn', el).addEventListener('click', () => {
      $('#resetBox', el).innerHTML = '<div class="confirm-bar">This erases all your progress, notes and tests' + (App.sync && App.sync.status === 'synced' ? ', here and in your synced account' : ' in this browser') + '. <button class="btn sm bad" id="resetYes">Erase everything</button><button class="btn sm" id="resetNo">Cancel</button></div>';
      $('#resetYes', el).onclick = () => {
        if (App.plan) App.plan.reset();
        App.state.attempts = {}; App.state.tests = []; App.state.chapters = {};
        App.save();
        // a server copy is merged on every save, so tell it to replace its copy instead
        if (App.sync && App.sync.replace) App.sync.replace();
        App.toast('Progress reset'); App.route();
      };
      $('#resetNo', el).onclick = () => { $('#resetBox', el).innerHTML = ''; };
    });
  };
})();
