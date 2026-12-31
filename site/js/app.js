/* app.js: router, navigation, theme, global shortcuts, boot
 *
 * Routes are internal strings like "/browse?c=AIME" or "/p/aime-2023-i-5". The address bar
 * carries a plain name ("#browse", "#p-aime-2023-i-5") so links also work where only simple
 * hashes are allowed (the hosted artifact); old-style "#/..." hashes are still accepted.
 */
(function () {
  'use strict';
  const App = window.App;
  const appEl = document.getElementById('app');

  // The browser tab, history and bookmarks show "<page> · AIME Prep Archive".
  App.setTitle = (page) => { document.title = page + ' · AIME Prep Archive'; };
  function browseTitle(qs) {
    const f = App.qsToFilters(qs);
    const by = [...f.c.map(App.contestName), ...f.t.map((t) => App.TOPICS[t]), ...f.g.map((g) => (App.TAGS[g] || {}).name),
      f.q && '“' + f.q + '”', f.sol && 'solutions with “' + f.sol + '”'].filter(Boolean);
    return 'Browse problems' + (by.length ? ': ' + by.join(', ') : '');
  }
  function testTitle(id) {
    const t = App.tests.get(id);
    return t ? (t.finished ? 'Results: ' : '') + t.title : 'Test not found';
  }
  const longDay = (iso) => new Date(iso + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

  // [pattern, view, nav link to highlight, page title]. Views without a title here set their own (App.setTitle),
  // because it comes from data that loads later.
  const routes = [
    [/^\/?$/, () => App.views.home(appEl), 'home', 'Past problems by topic and difficulty'],
    [/^\/browse(?:\?(.*))?$/, (m) => App.views.browse(appEl, m[1] || ''), 'browse', (m) => browseTitle(m[1])],
    [/^\/p\/([^?]+)$/, (m) => App.views.problem(appEl, decodeURIComponent(m[1])), 'browse', (m) => {
      const p = App.byId.get(decodeURIComponent(m[1]));
      return p ? App.title(p) : 'Problem not found';
    }],
    [/^\/topics$/, () => App.views.topics(appEl), 'topics', 'Topics and sub-topics'],
    // with handouts switched off, old handout links land on Topics
    [/^\/handouts$/, () => (App.HANDOUTS ? App.views.handouts(appEl) : App.views.topics(appEl)), App.HANDOUTS ? 'handouts' : 'topics', App.HANDOUTS ? 'Handouts' : 'Topics and sub-topics'],
    [/^\/handout\/([^?]+)$/, (m) => (App.HANDOUTS ? App.views.handout(appEl, decodeURIComponent(m[1])) : App.views.topics(appEl)), App.HANDOUTS ? 'handouts' : 'topics', App.HANDOUTS ? '' : 'Topics and sub-topics'],
    [/^\/book$/, () => App.views.book(appEl), 'book', 'Three Digits, the AIME book'],
    [/^\/book\/(\d+)(?:\/([^/?]+))?$/, (m) => App.views.bookChapter(appEl, m[1], m[2]), 'book'],
    [/^\/papers(?:\/([^/?]+))?$/, (m) => App.views.papers(appEl, m[1]), 'papers', (m) => App.contestName(App.CONTESTS[m[1]] ? m[1] : App.CONTEST_KEYS[0]) + ' past papers'],
    [/^\/paper\/([^?]+)$/, (m) => App.views.paper(appEl, decodeURIComponent(m[1])), 'papers', (m) => {
      const list = App.byPaper.get(decodeURIComponent(m[1]));
      return list ? App.title(list[0]).replace(/ #[^#]*$/, '') + ' problems' : 'Paper not found';
    }],
    [/^\/practice(?:\?(.*))?$/, (m) => App.views.practice(appEl, m[1] || ''), 'practice', 'Practice problems one by one'],
    // Drill was replaced by Practice: old drill links open Practice with the same topic / sub-topic
    [/^\/drill(?:\?(.*))?$/, (m) => App.navigate('/practice' + (m[1] ? '?' + m[1] : '')), 'practice'],
    [/^\/mock$/, () => App.tests.mockView(appEl), 'mock', 'Build a Mock AIME'],
    [/^\/mock\/(.*)$/, (m) => App.tests.sharedView(appEl, m[1]), 'mock', 'Shared Mock AIME'],
    [/^\/test\/([^/?]+)(?:\/(\d+))?$/, (m) => App.tests.view(appEl, m[1], m[2]), (m) => {
      const t = App.tests.get(m[1]);
      return ({ practice: 'practice', drill: 'practice', paper: 'papers' })[t && t.kind] || 'mock';
    }, (m) => testTitle(m[1])],
    [/^\/plan(?:\/(\d{4}-\d{2}-\d{2}))?$/, (m) => App.plan.view(appEl, m[1]), 'plan'],
    [/^\/progress$/, () => App.views.progress(appEl), 'progress', 'Your progress'],
    [/^\/history(?:\/(\d{4}-\d{2}-\d{2}))?$/, (m) => App.views.history(appEl, m[1]), 'history', (m) => 'Your answer history' + (m[1] ? ': ' + longDay(m[1]) : '')],
    [/^\/leaderboard$/, () => App.views.leaderboard(appEl), 'leaderboard', 'Leaderboard'],
    [/^\/profile\/([a-z0-9._-]+)$/i, (m) => App.views.profile(appEl, m[1]), 'leaderboard', (m) => m[1] + '’s profile'],
    [/^\/about$/, () => App.views.about(appEl), 'about', 'About this archive'],
  ];

  // ---------------------------------------------------------------- route <-> plain hash name
  const enc = (s) => String(s).replace(/_/g, '--');
  const dec = (s) => String(s).replace(/--/g, '_');
  const memo = { browse: '', practice: '' };   // query strings that don't fit in a plain name
  try {
    const saved = JSON.parse(sessionStorage.getItem('aimeprep.routeq') || '{}');
    Object.assign(memo, saved);
  } catch (e) { /* ignore */ }

  function toPlain(route) {
    const [path, qs] = route.split('?');
    const parts = path.replace(/^\//, '').split('/');
    const head = parts[0];
    if (!head) return '';
    if (head === 'drill') return toPlain('/practice' + (qs ? '?' + qs : ''));
    if (head === 'browse' || head === 'practice') { memo[head] = qs || ''; saveMemo(); return head; }
    if (head === 'p' || head === 'paper' || head === 'test') return head + '-' + enc(parts[1] || '');
    if (head === 'mock' && parts[1]) return 'mock-' + parts[1];
    if (head === 'handout') return 'handout-' + (parts[1] || '');
    if (head === 'book') return parts.filter(Boolean).join('-');      // book, book-5, book-5-5.12
    if (head === 'papers') return parts[1] ? 'papers-' + parts[1] : 'papers';
    if (head === 'plan') return parts[1] ? 'plan-' + parts[1] : 'plan';
    if (head === 'history') return parts[1] ? 'history-' + parts[1] : 'history';      // history-2026-01-31
    if (head === 'profile') return 'profile-' + (parts[1] || '');
    return head;
  }
  function fromPlain(h) {
    if (!h) return '/';
    if (h.startsWith('/')) return h;                  // legacy "#/..." hash
    let m;
    if ((m = h.match(/^p-(.+)$/))) return '/p/' + dec(m[1]);
    if ((m = h.match(/^paper-(.+)$/))) return '/paper/' + dec(m[1]);
    if ((m = h.match(/^test-(.+)$/))) return '/test/' + dec(m[1]);
    if (h.startsWith('mock-')) return '/mock/' + h.slice(5);
    if ((m = h.match(/^handout-(.+)$/))) return '/handout/' + m[1];
    if ((m = h.match(/^book-(\d+)(?:-(.+))?$/))) return '/book/' + m[1] + (m[2] ? '/' + m[2] : '');
    if ((m = h.match(/^papers-(.+)$/))) return '/papers/' + m[1];
    if ((m = h.match(/^plan-(.+)$/))) return '/plan/' + m[1];
    if ((m = h.match(/^history-(.+)$/))) return '/history/' + m[1];
    if ((m = h.match(/^profile-(.+)$/))) return '/profile/' + m[1];
    if (h === 'browse' || h === 'practice') return '/' + h + (memo[h] ? '?' + memo[h] : '');
    return '/' + h;
  }
  function saveMemo() {
    try { sessionStorage.setItem('aimeprep.routeq', JSON.stringify(memo)); } catch (e) { /* ignore */ }
  }

  App.current = '/';
  let lastRendered = null;
  function render() {
    if (App.plan) App.plan.beforeRoute();
    const r = App.current;
    App.keys = null;
    for (const [re, fn, nav, title] of routes) {
      const m = r.match(re);
      if (!m) continue;
      const navKey = typeof nav === 'function' ? nav(m) : nav;
      document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === navKey));
      let stay = false;                               // a view returns true when it only moved within its page
      try {
        if (title) App.setTitle(typeof title === 'function' ? title(m) : title);
        stay = fn(m) === true;
        if (App.plan) App.plan.afterRoute(appEl);
      } catch (e) {
        console.error(e);
        appEl.innerHTML = '<div class="card empty">Something went wrong rendering this page.<br><code>' + App.esc(e.message) + '</code></div>';
      }
      const sameList = lastRendered && r.startsWith('/browse') && lastRendered.startsWith('/browse');
      if (!sameList && !stay) window.scrollTo(0, 0);
      lastRendered = r;
      document.getElementById('nav').classList.remove('open');
      return;
    }
    App.setTitle('Page not found');
    appEl.innerHTML = '<div class="card empty">Page not found. <a href="#/">Home</a></div>';
  }
  App.route = render;

  App.navigate = function (route) {
    App.current = route || '/';
    const plain = toPlain(App.current);
    if (location.hash.slice(1) === plain) render();
    else location.hash = plain ? '#' + plain : '#';   // hashchange renders
  };

  // change the address of the page being left, so that Back returns to the right place in it
  App.replaceRoute = function (route) {
    try { history.replaceState(history.state, '', '#' + toPlain(route)); App.current = route; } catch (e) { /* not allowed here */ }
  };

  function readHash() {
    const raw = location.hash.slice(1);
    // Mock codes use only URL-safe characters. Pass damaged links to the validator.
    return raw.startsWith('mock-') ? raw : decodeURIComponent(raw);
  }
  window.addEventListener('hashchange', () => {
    const h = readHash();
    if (h !== toPlain(App.current) || h.startsWith('/')) App.current = fromPlain(h);
    render();
  });

  // in-page links are written as href="#/..." : route them through navigate()
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href^="#/"]');
    if (!a) return;
    e.preventDefault();
    App.navigate(a.getAttribute('href').slice(1));
  });

  if (App.HOSTED || !App.views.leaderboard || !/^https?:$/.test(location.protocol)) {     // needs the server
    const lb = document.querySelector('[data-nav="leaderboard"]');
    if (lb) lb.remove();
  }
  if (!App.HANDOUTS) {
    const hoLink = document.querySelector('[data-nav="handouts"]');
    if (hoLink) hoLink.remove();
  }

  // ---------------------------------------------------------------- theme: system -> light -> dark
  const themeBtn = document.getElementById('themeBtn');
  function applyTheme() {
    const t = App.state.settings.theme || 'system';
    if (t === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    themeBtn.title = 'Theme: ' + t + ' (click to change)';
  }
  themeBtn.addEventListener('click', () => {
    const order = ['system', 'light', 'dark'];
    const cur = App.state.settings.theme || 'system';
    App.state.settings.theme = order[(order.indexOf(cur) + 1) % 3];
    App.save();
    applyTheme();
    App.toast('Theme: ' + App.state.settings.theme);
  });
  applyTheme();

  document.getElementById('randomBtn').addEventListener('click', () => App.randomAtLevel(App.state.settings.level || 7));
  const navToggle = document.getElementById('navToggle');
  navToggle.addEventListener('click', () => {
    const nav = document.getElementById('nav');
    nav.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', nav.classList.contains('open'));
  });

  let gPressed = 0;
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.matches && e.target.matches('input, textarea, select')) return;
    if (e.key === 'g') { gPressed = Date.now(); return; }
    if (Date.now() - gPressed < 800) {
      gPressed = 0;
      if (e.key === 'r') return App.randomAtLevel(App.state.settings.level || 7);
      if (e.key === 'b') { App.navigate('/browse'); return; }
      if (e.key === 'h') { App.navigate('/'); return; }
    }
    if (typeof App.keys === 'function') App.keys(e);
  });

  // ---------------------------------------------------------------- boot
  function start(data) {
    App.setData(data);
    App.current = fromPlain(readHash());
    if (App.current.startsWith('/mock/') && App.sync) {
      // Check for an existing attempt on this account before offering a new start.
      appEl.textContent = 'Opening shared mock…';
      App.sync.start().then(() => { if (App.current.startsWith('/mock/')) render(); });
      return;
    }
    render();
    if (App.sync) App.sync.start();
  }
  if (window.PREP_DATA) {
    start(window.PREP_DATA);
  } else {
    fetch('data/problems.json')
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(start)
      .catch((e) => {
        appEl.innerHTML = '<div class="card empty">The problem database did not load (' + App.esc(e.message) +
          '). Reload the page to try again.</div>';
      });
  }
})();
