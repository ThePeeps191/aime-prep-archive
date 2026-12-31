// Private, optional daily assignments. The settings live under Progress even with no plan.
(function () {
  'use strict';
  const App = window.App;
  const { $, $$, esc } = App;
  const { validate, clean, merge, LIMIT } = window.PlanData;
  const P = App.plan = {};
  const state = App.state;
  const get = () => state.plan;
  const active = () => get()?.toggle > 0 && !!get().file;
  const key = (i, j) => 't-' + get().file.days[i].tasks[j].id;
  const done = (i, j) => get().checks[key(i, j)] > 0;
  const dayPath = d => '/plan/' + d.date;
  const date = (iso, full = false) => new Date(iso + 'T12:00:00').toLocaleDateString(undefined,
    { month: 'short', day: 'numeric', ...(full ? { weekday: 'short', year: 'numeric' } : {}) });
  const duration = m => m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + m % 60 + 'm' : '');
  const sum = tasks => tasks.reduce((n, t) => n + t.minutes, 0);
  const nextTime = t => Math.max(Date.now(), Math.abs(t || 0) + 1);
  const types = { read: 'Three Digits', problem: 'Problem', mock: 'Timed paper', review: 'Review',
    practice: 'Practice', note: 'On paper' };
  const jumpKey = 'aimeprep.planVisit';
  let reserved = new Set();
  const stored = clean(get());
  if (stored) state.plan = stored;
  else delete state.plan;

  const uid = () => Array.from(crypto.getRandomValues(new Uint32Array(3)), v => v.toString(36)).join('-');
  function generation(file, toggle = get()?.toggle || 0) {
    const id = uid();
    return { id, at: nextTime(get()?.at), toggle, file, checks: {} };
  }
  function refresh() {
    const on = active();
    $('[data-nav="plan"]').classList.toggle('hide', !on);
    reserved = new Set();
    if (!on) {
      $('#planReturn')?.remove();
      return;
    }
    get().file.days.forEach((d, i) => d.tasks.forEach((t, j) => {
      if (t.type === 'mock' && t.paper && !done(i, j)) reserved.add(t.paper);
    }));
  }
  function save() {
    refresh();
    App.saveLocal();
    App.save();
  }
  P.merge = incoming => {
    const next = merge(get(), clean(incoming));
    if (!next || JSON.stringify(next) === JSON.stringify(get())) return false;
    state.plan = next;
    refresh();
    return true;
  };
  P.reset = () => {
    if (get()) state.plan = generation(null, -nextTime(get().toggle));
    refresh();
  };
  P.restore = value => {
    const data = clean(value);
    if (!data) throw new Error('Invalid plan backup.');
    const toggle = nextTime(get()?.toggle) * (data.toggle > 0 ? 1 : -1);
    return { ...generation(data.file, toggle), checks: data.checks };
  };
  function mark(i, j, value) {
    const k = key(i, j);
    if (value === done(i, j)) return;
    get().checks[k] = nextTime(get().checks[k]) * (value ? 1 : -1);
    save();
  }

  // Reference checks run on import, after the archive (and, if needed, the book index) is ready.
  async function verify(file) {
    const tasks = file.days.flatMap(d => d.tasks);
    const book = tasks.some(t => t.sections) && await App.loadBook();
    const sections = new Set(Object.values(book?.ch || {}).flatMap(ch => ch.toc.map(row => row[1])));
    for (const d of file.days) for (const t of d.tasks) {
      const fail = why => { throw new Error(d.date + ' — ' + why); };
      if (t.problem && !App.byId.has(t.problem)) fail('Unknown problem ' + t.problem);
      if (t.paper && !App.byPaper.has(t.paper)) fail('Unknown paper ' + t.paper);
      if (t.sections && !book) fail('Book index unavailable. Try again when it has loaded.');
      for (const s of t.sections || []) if (!sections.has(s)) fail('Unknown book section ' + s);
    }
  }

  function summary(file) {
    const days = file.days;
    return days.length + ' days · ' + date(days[0].date) + ' – ' + date(days.at(-1).date)
      + ' · ' + duration(sum(days.flatMap(d => d.tasks).filter(t => !t.optional)));
  }
  function download(file) {
    const a = document.createElement('a');
    a.download = 'study-plan.json';
    a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  P.settings = el => {
    const file = get()?.file;
    const enabled = get()?.toggle > 0;
    el.innerHTML = `<details class="pl-settings card tight">
      <summary>Study settings</summary>
      <div class="row"><label class="check"><input type="checkbox" id="planToggle" ${enabled ? 'checked' : ''}> Show Plan</label>
      <button class="btn sm" id="planUpload">${file ? 'Replace plan' : 'Upload plan'}</button>
      <input type="file" accept=".json,application/json" id="planInput" hidden>
      ${file ? '<button class="btn sm" id="planDownload">Download</button><button class="btn sm bad" id="planRemove">Remove</button>' : ''}
      </div>
      <div class="pl-settings-status"></div><div class="pl-preview" role="status"></div>
    </details>`;
    const preview = $('.pl-preview', el);
    const status = () => {
      el.parentElement.querySelector('.pl-progress')?.remove();
      if (active()) progress(el);
      $('.pl-settings-status', el).innerHTML = file
        ? '<b>' + esc(file.title) + '</b> · ' + esc(summary(file)) + (active() ? ' · <a href="#/plan">Open plan →</a>' : ' · Hidden')
        : 'No plan uploaded.';
    };
    status();
    $('#planToggle', el).onchange = e => {
      if (!get()) state.plan = generation(null);
      get().toggle = nextTime(get().toggle) * (e.target.checked ? 1 : -1);
      save();
      status();
    };
    const redraw = () => { P.settings(el); $('details', el).open = true; };
    if (file) {
      $('#planDownload', el).onclick = () => download(file);
      $('#planRemove', el).onclick = () => {
        if (!confirm('Remove this plan and its checkmarks? Your problem history, notes and tests will stay.')) return;
        state.plan = generation(null, -nextTime(get().toggle));
        save();
        redraw();
      };
    }
    const input = $('#planInput', el);
    $('#planUpload', el).onclick = () => input.click();
    input.onchange = async () => {
      const upload = input.files[0];
      if (!upload) return;
      input.value = '';
      preview.textContent = 'Checking plan…';
      $('#planUpload', el).disabled = true;
      try {
        if (upload.size > LIMIT) throw new Error('Choose a JSON plan under 256 KB.');
        const candidate = validate(JSON.parse(await upload.text()));
        // Stable IDs let users edit and reorder tasks without losing history.
        const used = new Set(candidate.days.flatMap(d => d.tasks.map(t => t.id)));
        candidate.days.forEach((d, i) => d.tasks.forEach((t, j) => {
          if (!t.id) {
            t.id = 'day' + i + '-' + j;
            while (used.has(t.id)) t.id += '-';
            used.add(t.id);
          }
        }));
        validate(candidate);
        await verify(candidate);
        if (!preview.isConnected) return;
        if (JSON.stringify(candidate) === JSON.stringify(file)) {
          preview.textContent = 'This plan is already loaded. Your progress is unchanged.';
          return;
        }
        preview.innerHTML = `<div class="pl-import"><strong>${esc(candidate.title)}</strong>
          <div>${esc(summary(candidate))}</div>
          ${file ? '<p>This replaces the current plan and its checkmarks. Your archive results stay.</p>' : ''}
          <div class="row"><button class="btn primary" id="planConfirm">${file ? 'Replace plan' : 'Save plan'}</button>
          <button class="btn" id="planCancel">Cancel</button></div></div>`;
        $('#planCancel', el).onclick = () => { preview.textContent = ''; };
        $('#planConfirm', el).onclick = () => {
          state.plan = generation(candidate);
          save();
          if (active()) App.navigate('/plan');
          else redraw();
        };
      } catch (err) {
        preview.textContent = err instanceof SyntaxError ? 'Invalid JSON. Choose a valid plan file.' : err.message;
      } finally { $('#planUpload', el).disabled = false; }
    };
  };

  function dayStats(i) {
    const tasks = get().file.days[i].tasks;
    const core = tasks.filter(t => !t.optional);
    const left = tasks.filter((t, j) => !t.optional && !done(i, j));
    return { count: core.length - left.length, total: core.length, minutes: sum(core),
      remaining: sum(left), complete: !left.length, next: tasks.indexOf(left[0]) };
  }
  function currentIndex() {
    const days = get().file.days;
    const today = App.today();
    const i = days.findIndex(d => d.date >= today);
    if (i >= 0) return i;
    const first = days.findIndex((_, k) => !dayStats(k).complete);
    return first < 0 ? days.length - 1 : first;
  }
  function meter(value, max) {
    return '<progress class="pl-meter" aria-label="Completion" value="' + value + '" max="' + max + '"></progress>';
  }
  function home(el) {
    const i = currentIndex(), d = get().file.days[i], s = dayStats(i);
    const when = d.date === App.today() ? 'Today' : date(d.date);
    el.insertAdjacentHTML('afterbegin', `<section class="card pl-home">
      <div><div class="pl-kicker">Plan &nbsp; / &nbsp; ${when} &nbsp; · &nbsp; Day ${i + 1}</div>
        <h2>${esc(d.title)}</h2><span class="muted">${s.complete ? 'All tasks complete' : 'Up next · ' + esc(d.tasks[s.next].title)}</span></div>
      <div class="pl-home-meta">${s.count} of ${s.total} tasks · ${duration(s.remaining)} left${meter(s.count, s.total)}</div>
      <a class="btn primary" href="#${dayPath(d)}">${s.complete ? 'View day' : s.count ? 'Continue' : 'Open plan'} →</a>
      </section>`);
  }

  function testFor(i, j) {
    return state.tests.find(t => t.meta?.planId === get().id && t.meta.planTask === key(i, j));
  }
  function paperTest(paper) {
    return state.tests.find(t => t.finished && t.kind === 'paper' && App.byId.get(t.ids[0])?.q === paper);
  }
  function openMock(i, j, t) {
    const previous = testFor(i, j);
    if (previous) return App.navigate('/test/' + previous.id);
    if (t.source) {
      if (!confirm('Start a random two-part mock? Each part lasts ' + duration(t.minutes / 2) + '.')) return;
      const exclude = new Set(get().file.days.flatMap(d => d.tasks.map(x => x.problem)));
      const ids = App.tests.buildMock({ src: t.source, curve: 0, fresh: true, balance: true,
        y0: 1983, y1: App.CONTESTS.AIME.years[1], exclude });
      if (!ids) return;
      App.tests.create({ kind: 'mock', title: 'Mock AIME · ' + date(get().file.days[i].date, true),
        ids, minutes: t.minutes, twoParts: true, aimeFormat: true, meta: { planId: get().id, planTask: key(i, j) } });
      return;
    }
    const list = App.byPaper.get(t.paper);
    if (!list) return App.toast('This paper is unavailable.');
    const p = list[0], aimeFormat = p.c === 'AIME' && list.length === 15;
    const title = App.contestName(p.c) + ' ' + p.y + ' · ' + p.r;
    if (!confirm('Start ' + title + '? The ' + duration(t.minutes) + ' timer starts immediately.')) return;
    App.tests.create({ kind: 'paper', title, ids: list.map(q => q.i), minutes: t.minutes,
      aimeFormat, twoParts: aimeFormat, meta: { planId: get().id, planTask: key(i, j) } });
  }

  // Match a visit to its exact assignment, including repeated uses of the same problem.
  function visit(i, j, path) {
    if (path.startsWith('/p/')) App.setListContext([path.slice(3)], 'Plan', '#' + dayPath(get().file.days[i]));
    const data = { id: get().id, taskId: key(i, j), i, j, path };
    try { sessionStorage.setItem(jumpKey, JSON.stringify(data)); } catch { /* optional */ }
    App.navigate(path);
  }
  function visiting() {
    if (!active()) return;
    let v;
    try { v = JSON.parse(sessionStorage.getItem(jumpKey)); } catch { return; }
    if (!v || v.id !== get().id || v.path !== App.current) return;
    const day = get().file.days[v.i], task = day?.tasks[v.j];
    if (task && key(v.i, v.j) === v.taskId) return { ...v, day, task };
  }
  function returnBar() {
    $('#planReturn')?.remove();
    const v = visiting();
    if (!v) return;
    const { i, j, task, day } = v;
    const bar = document.createElement('div');
    bar.id = 'planReturn';
    bar.innerHTML = `<a href="#${dayPath(day)}">← Plan · ${date(day.date)}</a>
      <span>${esc(task.title)}</span><span class="spacer"></span>
      <button class="btn sm primary">${done(i, j) ? 'Done · Back to plan' : 'Mark done & return'}</button>`;
    $('button', bar).onclick = () => { mark(i, j, true); App.navigate(dayPath(day)); };
    document.body.appendChild(bar);
  }
  P.solved = id => {
    const v = visiting();
    if (v?.task.problem !== id) return;
    mark(v.i, v.j, true);
    $('#app').classList.remove('pl-blind');
    returnBar();
  };
  P.finished = test => {
    if (!active() || test.meta?.planId !== get().id || !test.finished) return;
    for (const [i, d] of get().file.days.entries()) {
      const j = d.tasks.findIndex(t => 't-' + t.id === test.meta.planTask && t.type === 'mock');
      if (j < 0) continue;
      if (!get().checks[key(i, j)]) mark(i, j, true);
      return '<a class="btn sm" href="#' + dayPath(d) + '">← Plan · ' + date(d.date) + '</a>';
    }
  };

  P.reserved = p => reserved.has(p.q);
  P.protectBook = el => {
    if (!reserved.size) return;
    for (const anchor of $$('.bk-prob, .bk-src a[data-p]', el)) {
      const box = anchor.closest('.bk-prob, .bk-box');
      if (!box || !reserved.has(App.byId.get(anchor.dataset.p)?.q)) continue;
      if (box.nextElementSibling?.matches('details.bk-sol')) box.nextElementSibling.remove();
      box.className = 'card tight muted';
      box.textContent = 'Reserved for a scheduled paper';
    }
  };
  P.beforeRoute = () => {
    refresh();
    $('#planReturn')?.remove();
    $('#app').classList.remove('pl-blind');
  };
  P.afterRoute = el => {
    if (!active()) return;
    if (App.current === '/') home(el);
    const v = visiting();
    if (v?.task.blind && !done(v.i, v.j)) el.classList.add('pl-blind');
    if (v) returnBar();
  };

  function totals() {
    const days = get().file.days;
    const stats = days.map((_, i) => dayStats(i));
    const count = stats.reduce((n, s) => n + s.count, 0);
    const total = stats.reduce((n, s) => n + s.total, 0);
    const finished = stats.filter(s => s.complete).length;
    return { count, total, finished, stats };
  }
  function progress(el) {
    const { count, total, finished } = totals();
    const ids = new Set(get().file.days.flatMap(d => d.tasks.map(t => t.problem)).filter(Boolean));
    const solved = [...ids].filter(id => App.att(id)?.s === 'c').length;
    const tests = state.tests.filter(t => t.meta?.planId === get().id && t.finished);
    el.insertAdjacentHTML('afterend', `<div class="card pl-home pl-progress">
      <div><div class="pl-kicker">Plan · ${finished} of ${get().file.days.length} days</div>
        <h2>${esc(get().file.title)}</h2>
        Assigned problems solved · ${solved} &nbsp; / &nbsp; Tests completed · ${tests.length}</div>
      <div class="pl-home-meta">${count} of ${total} core tasks${meter(count, total)}</div>
      <a class="btn" href="#/plan">Open plan →</a></div>`);
  }
  function review(t, i) {
    const test = t.paper ? paperTest(t.paper) : state.tests.find(x => x.finished && x.meta?.planId === get().id &&
      get().file.days.slice(0, i + 1).some(d => d.tasks.some(task => 't-' + task.id === x.meta.planTask)));
    const misses = test ? test.ids.filter(id => App.byId.has(id) && (test.self?.[id] || test.results?.[id]) !== 'c')
      .sort((a, b) => App.byId.get(a).d - App.byId.get(b).d) : [];
    return (test ? '<a class="btn sm" href="#/test/' + esc(test.id) + '">Results · ' + App.tests.scoreOf(test).correct + '/' + test.ids.length + '</a>' : '')
      + misses.slice(0, 5).map(id => '<button data-path="/p/' + esc(id) + '" class="btn sm">Retry #' + App.byId.get(id).n + '</button>').join('')
      + '<a class="btn sm" href="#/browse?st=wrong">Review queue</a>';
  }
  function tools(t, i, j) {
    if (t.type === 'read') return t.sections.map(s =>
      '<button class="btn sm" data-path="/book/' + s.split('.')[0] + '/s' + s + '">§' + s + ' →</button>').join('');
    if (t.type === 'problem') {
      const p = App.byId.get(t.problem);
      if (!p) return 'Problem unavailable';
      const hidden = t.blind && !done(i, j);
      return '<button class="btn sm" data-path="/p/' + p.i + '">' + (hidden ? 'Try without topic' : esc(App.shortTitle(p))) + ' →</button>' +
        (hidden ? '' : App.statusPill(p.i));
    }
    if (t.type === 'mock') {
      const test = testFor(i, j);
      const two = t.source || App.byPaper.get(t.paper)?.[0]?.c === 'AIME';
      return '<button class="btn sm primary" data-test>' + (test ? test.finished ? 'Results · ' + App.tests.scoreOf(test).correct + '/' + test.ids.length : 'Resume test'
        : t.source ? 'Generate & start' : 'Start paper') + '</button>' +
        (two ? '<span class="hint">2 × ' + t.minutes / 2 + ' min</span>' : '');
    }
    if (t.type === 'review') return review(t, i);
    if (t.type === 'practice') return '<button class="btn sm" data-path="/practice' + (t.topic ? '?t=' + t.topic : '') + '">Open practice →</button>';
    return '';
  }

  function taskHTML(i, j, t) {
    const checked = done(i, j);
    return `<li class="pl-task${checked ? ' is-done' : ''}" data-task="${j}">
      <input type="checkbox" aria-label="${esc(t.title)}" ${checked ? 'checked' : ''}>
      <div><div class="pl-kicker">${types[t.type]} · ${duration(t.minutes)}</div>
        <h3>${esc(t.title)}</h3>${t.detail ? '<p>' + esc(t.detail) + '</p>' : ''}
        <div class="row">${tools(t, i, j)}</div></div></li>`;
  }

  P.view = (el, requested) => {
    if (!active()) { App.setTitle('Your progress'); return App.views.progress(el); }
    const { file } = get(), { days } = file;
    let i = days.findIndex(d => d.date === requested);
    if (i < 0) i = currentIndex();
    const day = days[i], { count, total, stats, finished } = totals(), s = stats[i];
    const next = days.find((_, k) => k > i && !stats[k].complete) || days.find((_, k) => !stats[k].complete);
    App.setTitle('Plan for ' + date(day.date) + ': ' + day.title);
    const extras = day.tasks.filter(t => t.optional);
    const list = optional => day.tasks.map((t, j) => !!t.optional === optional ? taskHTML(i, j, t) : '').join('');
    const link = (n, text) => days[n] ? '<a class="btn sm" href="#' + dayPath(days[n]) + '">' + text + '</a>' : '';
    const today = App.today();
    const past = days.findIndex((d, k) => d.date < today && !stats[k].complete);
    el.innerHTML = `<div class="pl-page">
      <header class="page-head"><div><div class="pl-kicker">Plan · ${finished}/${days.length} days · ${count}/${total} tasks</div>
        <h1>${esc(file.title)}</h1><p>${esc(file.description || summary(file))}</p></div>
        <div class="row"><button class="btn" id="planEdit">Edit plan</button>
        <button class="btn" id="planExport">Download</button></div></header>
      ${meter(count, total)}
      <div class="pl-grid">
      <aside class="card pl-rail"><div class="row"><h3>Schedule</h3><span class="spacer"></span>
        ${link(currentIndex(), days[currentIndex()].date === today ? 'Today' : 'Current')}</div>
        <nav aria-label="Schedule">${days.map((d, k) => `<a href="#${dayPath(d)}" ${i === k ? 'aria-current="date"' : ''}>
          <span>${date(d.date)}</span><b>${esc(d.title)}</b><small>${stats[k].complete ? '✓' : stats[k].count + '/' + stats[k].total}</small></a>`).join('')}</nav>
        ${past >= 0 && past !== i ? '<a class="pl-catch" href="#' + dayPath(days[past]) + '">First unfinished · ' + date(days[past].date) + ' →</a>' : ''}
      </aside>
      <section class="card pl-day">
        <div class="row"><div class="pl-kicker">Day ${i + 1} · ${date(day.date, true)}</div>
          <span class="spacer"></span>${link(i - 1, '← Prev')}${link(i + 1, 'Next →')}</div>
        <h2>${esc(day.title)}</h2>${day.focus ? '<p>' + esc(day.focus) + '</p>' : ''}
        <div class="pl-budget"><b>${s.complete ? 'Core complete' : duration(s.remaining) + ' left'}</b>
          ${meter(s.count, s.total)} <span>${s.count}/${s.total} · ${duration(s.minutes)}</span></div>
        <ol class="pl-list">${list(false)}</ol>
        ${s.complete ? '<div class="pl-finish">✓ Core complete. ' + (next ? '<a href="#' + dayPath(next) + '">Next unfinished day →</a>' : 'All days complete.') + '</div>' : ''}
        ${extras.length ? `<details class="pl-extra"${s.complete ? ' open' : ''}><summary>Optional · ${extras.length} more · ${duration(sum(extras))}</summary>
          <p>Do these for extra practice, or swap one into today’s core. Extras don’t affect completion.</p>
          <ol class="pl-list">${list(true)}</ol></details>` : ''}
      </section></div></div>`;
    const rail = $('.pl-rail nav', el), current = $('[aria-current]', rail);
    rail.scrollTop = current.offsetTop - rail.clientHeight / 3;
    rail.scrollLeft = current.offsetLeft - 12;
    $('#planExport', el).onclick = () => download(file);
    $('#planEdit', el).onclick = () => edit(i);
    const redraw = j => {
      const y = window.scrollY;
      const expanded = $('.pl-extra', el)?.open;
      P.view(el, day.date);
      if (expanded && $('.pl-extra', el)) $('.pl-extra', el).open = true;
      $('[data-task="' + j + '"] input', el)?.focus({ preventScroll: true });
      window.scrollTo(0, y);
    };
    $$('.pl-task', el).forEach(row => {
      const j = Number(row.dataset.task), t = day.tasks[j];
      $('input', row).onchange = e => { mark(i, j, e.target.checked); redraw(j); };
      $$('[data-path]', row).forEach(b => b.onclick = () => visit(i, j, b.dataset.path));
      const start = $('[data-test]', row);
      if (start) {
        start.onclick = () => openMock(i, j, t);
        if (t.source) App.tests.offerShare(start.parentElement, testFor(i, j));
      }
      if (t.optional && !done(i, j)) {
        const choices = day.tasks.map((v, k) => !v.optional && !done(i, k) && v.type !== 'mock'
          ? '<option value="' + k + '">' + esc(v.title) + '</option>' : '').join('');
        if (!choices) return;
        $('.row', row).insertAdjacentHTML('beforeend', '<select class="pl-swap" aria-label="Swap with core task"><option value="">Swap with…</option>' + choices + '</select>');
        $('select', row).onchange = e => {
          if (!e.target.value) return;
          day.tasks[+e.target.value].optional = true;
          delete t.optional;
          get().at = nextTime(get().at);
          save();
          redraw(j);
          row = $('[data-task="' + j + '"]', el);
          row.scrollIntoView({ block: 'center' });
        };
      }
    });
  };

  function edit(i) {
    const { id, at, file: original } = get();
    App.editPlan(original, i, uid, async (file, day) => {
      validate(file);
      await verify(file);
      if (!active() || id !== get().id || at !== get().at) throw new Error('The plan changed elsewhere. Reopen the editor for the latest version.');
      state.plan = clean({ ...get(), file, at: nextTime(get().at) });
      save();
      App.navigate(dayPath(day));
    });
  }
})();
