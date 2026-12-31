/* book.js: the book "Three Digits": contents, chapters, and its hints and solutions on problem pages.
 * Data comes from pipeline/build_book.py: data/book/index.js, chNN.js (one chapter) and solNN.js (solutions
 * and hints by problem id), each loaded on first use. */
(function () {
  'use strict';
  const App = window.App;
  const { esc, $, $$ } = App;
  const V = App.views;
  const pad = (n) => String(n).padStart(2, '0');

  // ---------------------------------------------------------------- data
  const loads = {};
  function load(name, get) {
    if (loads[name]) return loads[name];
    if (App.HOSTED) {
      loads[name] = fetch('data/book/' + name + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    } else {
      loads[name] = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = 'data/book/' + name + '.js';
        s.onload = () => resolve(get() || null);
        s.onerror = () => resolve(null);
        document.head.appendChild(s);
      });
    }
    loads[name].then((d) => { if (!d) delete loads[name]; });   // allow a retry after a failed load
    return loads[name];
  }
  App.loadBook = () => load('index', () => window.PREP_BOOK).then((B) => {
    if (B && B.figs && App.addImagePack) App.addImagePack(B.figs);
    return B;
  });
  const loadChapter = (n) => load('ch' + pad(n), () => (window.PREP_BOOK_CH || {})[n]);
  const loadSols = (n) => load('sol' + pad(n), () => (window.PREP_BOOK_SOL || {})[n]);
  // Build a phrase index only on the first solution search. Use the same cached
  // chapter files as the reader, including first-edition non-AIME solutions.
  let index = null, loadingIndex = null;
  const fold = text => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[’‘]/g, "'").replace(/[\s\u2010-\u2015-]+/g, ' ').trim();

  async function buildIndex() {
    const book = await App.loadBook();
    if (!book) throw new Error('Book index unavailable');
    const chapters = Object.keys(book.ch);
    const result = new Map();
    // Inert templates decode entities and ignore markup, attributes and links.
    for (let k = 0; k < chapters.length; k += 5) {
      const batch = await Promise.all(chapters.slice(k, k + 5).map(loadSols));
      for (const solutions of batch) {
        if (!solutions) throw new Error('Solution chapter unavailable');
        for (const [id, solution] of Object.entries(solutions)) {
          if (!solution.h) continue;
          const template = document.createElement('template');
          template.innerHTML = '<div>' + solution.h.replace(/<\/?(?:p|li|div|br|tr|td)\b[^>]*>/gi, ' ') + '</div>';
          result.set(id, fold(template.content.firstElementChild.textContent));
        }
      }
    }
    index = result;
  }

  App.bookSearch = {
    ready: () => index !== null,
    load() {
      if (!loadingIndex) loadingIndex = buildIndex().finally(() => { loadingIndex = null; });
      return loadingIndex;
    },
    matching(text) {
      const phrase = fold(text);
      const ids = new Set();
      if (index && phrase) {
        for (const [id, content] of index) if (content.includes(phrase)) ids.add(id);
      }
      return ids;
    },
  };

  // hosted, figures come out of the image packs (App.hydrateImages)
  const figs = (h) => (App.HOSTED ? h.replace(/ src="(img\/book\/[^"]+)"/g, ' data-pimg="$1"') : h);
  const chapterOf = (item) => +item[0].split('.')[0];
  const solved = (ids) => ids.filter((id) => (App.att(id) || {}).s === 'c').length;
  // KaTeX breaks inline formulas only between operators; a piece wider than its line scrolls by itself
  function fit(root) {
    const wide = $$('.base', root).filter((b) => b.offsetWidth > 240 && !b.closest('.katex-display'))
      .filter((b) => b.offsetWidth > b.closest('p, li, td, div').clientWidth);
    wide.forEach((b) => b.classList.add('bk-wide'));
  }
  function render(el, B) {
    App.renderMath(el, B.macros);
    fit(el);
    $$('details', el).forEach((d) => d.addEventListener('toggle', () => fit(d)));   // no width while closed
  }
  const loading = (el) => { el.innerHTML = '<div class="loading">Loading the book…</div>'; };
  const failed = (el) => { el.innerHTML = '<div class="card empty">The book did not load. Reload the page to try again.</div>'; };

  // ================================================================ contents
  V.book = function (el) {
    loading(el);
    const route = App.current;
    App.loadBook().then((B) => {
      if (App.current !== route) return;
      if (!B) return failed(el);
      const ids = {};
      Object.keys(B.items).forEach((id) => { const n = chapterOf(B.items[id]); (ids[n] = ids[n] || []).push(id); });
      const all = Object.keys(B.items);
      const parts = B.parts.map((part) => '<section class="card bk-part"><h2>' + esc(part.name) + '</h2>' + part.ch.map((n) => {
        const mine = ids[n] || [];
        const lessons = B.ch[n].toc.map((t) => t[2]).filter((t) => !/^(Walkthroughs|Problems|Summary)$/.test(t));
        const done = App.chapterDone(n);
        return '<div class="bk-row' + (done ? ' done' : '') + '"><button class="bk-tick" data-n="' + n + '" aria-pressed="' + done + '" aria-label="Chapter ' + n + ' done" title="Mark this chapter as done">✓</button>' +
          '<a class="ho-row" href="#/book/' + n + '"><span class="ho-name"><span class="bk-cn">' + n + '</span>' + B.ch[n].title + '</span>' +
          '<span class="ho-sum">' + lessons.join(' · ') + '</span>' +
          (mine.length ? '<span class="ho-meta">' + solved(mine) + '/' + mine.length + ' solved</span>' : '') + '</a></div>';
      }).join('') + '</section>').join('');
      el.innerHTML = '<div class="page-head"><div><h1>' + esc(B.title) + '</h1><p>' + esc(B.subtitle) + '. ' + B.parts.reduce((s, p) => s + p.ch.length, 0) +
        ' chapters of lessons, with every AIME problem from 1983 to 2026 sorted by technique, each with hints and a full solution. Every chapter ends with 10 to 15 problems from other contests.</p></div></div>' +
        '<div class="row ho-actions">' + (App.HOSTED ? '' : '<a class="btn" href="book/three-digits.pdf" target="_blank" rel="noopener">Open the PDF</a>') +
        '<span class="hint">' + solved(all) + ' of ' + all.length.toLocaleString() + ' problems solved</span><span class="hint" id="bkDone"></span></div>' +
        '<details class="card bk-how"><summary>How to use this book</summary><div class="bk-text">' + figs(B.how) + '</div></details>' +
        '<div class="bk-parts">' + parts + '</div>';
      const ticks = $$('.bk-tick', el);
      const count = () => { $('#bkDone', el).textContent = ticks.filter((b) => App.chapterDone(b.dataset.n)).length + ' of ' + ticks.length + ' chapters done'; };
      ticks.forEach((b) => b.addEventListener('click', () => {
        const on = !App.chapterDone(b.dataset.n);
        App.setChapterDone(b.dataset.n, on);
        b.setAttribute('aria-pressed', on);
        b.parentElement.classList.toggle('done', on);
        count();
      }));
      count();
      render(el, B);
    });
  };

  // ================================================================ one chapter
  let shown = null;   // { n, el }: the chapter on the page, so a link inside it only scrolls
  V.bookChapter = function (el, n, anchor) {
    n = +n;
    const jump = (smooth) => {
      const t = anchor && document.getElementById(anchor);
      if (!t) return;
      const d = t.closest('details');
      if (d) d.open = true;
      t.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
      if (!/^s/.test(anchor)) { t.classList.remove('bk-hit'); void t.offsetWidth; t.classList.add('bk-hit'); }
    };
    if (shown && shown.n === n && el.contains(shown.el)) { jump(true); return true; }
    App.setTitle('Chapter ' + n + ' · Three Digits');
    loading(el);
    const route = App.current;
    Promise.all([App.loadBook(), loadChapter(n)]).then(([B, C]) => {
      if (App.current !== route) return;
      if (!B || (!C && B.ch[n])) return failed(el);
      App.setTitle(C ? 'Chapter ' + n + ': ' + B.ch[n].title + ' · ' + B.title : 'Chapter not found');
      if (!C) { el.innerHTML = '<div class="card empty">There is no chapter ' + esc(n) + '. <a href="#/book">Contents</a></div>'; return; }
      const link = (k, label) => (B.ch[k] ? '<a class="btn" href="#/book/' + k + '">' + label(B.ch[k].title) + '</a>' : '');
      const part = B.parts.find((p) => p.ch.includes(n));
      const toc = C.toc.map((t) => '<a class="lv' + t[0] + '" href="#/book/' + n + '/s' + t[1] + '">' + t[2] + '</a>').join('');
      el.innerHTML = '<div class="bk-layout"><aside class="bk-side"><details class="card tight bk-toc"' + (window.innerWidth > 1080 ? ' open' : '') + '><summary>In this chapter</summary><nav>' + toc + '</nav></details></aside>' +
        '<article class="bk"><div class="crumbs"><a href="#/book">' + esc(B.title) + '</a> › ' + esc(part.name) + ' › Chapter ' + n + '</div>' +
        '<h1><span class="bk-no">' + n + '</span> ' + C.title + '</h1><div class="bk-text">' + figs(C.html) + '</div>' +
        '<div class="row ho-nav">' + link(n - 1, (t) => '← ' + t) + '<span class="spacer"></span>' + link(n + 1, (t) => t + ' →') + '</div></article></div>';
      shown = { n, el: el.firstElementChild };
      if (App.plan) App.plan.protectBook(el);
      // the site's own cards stand in for the problems, so they show your progress and open the problem page
      const ids = [];
      $$('.bk-prob', el).forEach((box) => {
        const id = box.dataset.p, p = App.byId.get(id), item = B.items[id];
        if (!p) return;
        ids.push(id);
        // a problem from another contest is not in the printed book: N1, N2, ... instead of a book number
        box.innerHTML = '<div class="bk-pnum"><b>' + (item ? item[0] : box.id.split('.')[1]) + '</b></div>' + V.card(p, true);
      });
      $$('.bk-src a[data-p]', el).forEach((a) => {
        const pill = App.statusPill(a.dataset.p);
        if (pill) a.closest('.bk-bt').insertAdjacentHTML('beforeend', ' ' + pill);
      });
      App.setListContext(ids, 'Chapter ' + n, '#/book/' + n);
      // leaving for a problem: note the place in this history entry, so Back returns to it
      el.firstElementChild.addEventListener('click', (e) => {
        const a = e.target.closest('a[href^="#/p/"]');
        const at = a && a.closest('.bk-prob[id], .bk-box[id]');
        if (!at || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
        App.replaceRoute('/book/' + n + '/' + at.id);
      });
      render(el, B);
      jump(false);
    });
    return false;
  };

  // ================================================================ on a problem page and in Practice
  // for AIME problems, and for the problems of other contests that the first edition used (B.more)
  // onReveal() is called when the solution is shown; reading a hint is not giving up
  App.bookCard = function (box, p, onReveal) {
    App.loadBook().then((B) => {
      const item = B && B.items[p.i], more = B && B.more[p.i];
      if (!(item || more) || !box.isConnected) return;
      const n = item ? chapterOf(item) : more[1], total = item ? item[3] : more[2];
      const place = item ? '<a href="#/book/' + n + '/' + item[0] + '">' + (item[1] === 'e' ? 'Example ' : 'Problem ') + item[0] + '</a> in '
        : more[0] ? '<a href="#/book/' + n + '/' + n + '.' + more[0] + '">Non-AIME Problem ' + more[0] + '</a> in ' : 'Related: ';
      box.innerHTML = '<div class="card bk-card"><div class="row"><h3>' + esc(B.title) + '</h3><span class="spacer"></span>' +
        (total ? '<button class="btn sm" data-hint>Show a hint</button>' : '') + '<button class="btn sm" data-sol>Show the book\'s solution</button></div>' +
        '<p class="hint bk-give">Opening the solution before you answer counts as giving up.</p>' +
        '<p class="hint bk-where">' + place + 'Chapter ' + n + ', <a href="#/book/' + n + '">' + B.ch[n].title + '</a>' +
        (item && item[1] === 'w' ? '. The chapter walks through it step by step.' : item ? '' : '. The solution' + (total ? ' and hints are' : ' is') + ' from the first edition.') + '</p>' +
        '<ol class="bk-hints bk-text"></ol><div class="bk-text" data-out></div></div>';
      render(box, B);
      const hintBtn = $('[data-hint]', box), solBtn = $('[data-sol]', box), list = $('.bk-hints', box), out = $('[data-out]', box);
      const sols = () => loadSols(n).then((S) => {
        if (!S || !S[p.i]) { App.toast('The book did not load. Try again.'); return null; }
        return S[p.i];
      });
      const label = () => {
        const k = list.children.length;
        if (k >= total) hintBtn.remove();
        else hintBtn.textContent = k ? 'Next hint (' + (k + 1) + ' of ' + total + ')' : total > 1 ? 'Show a hint (1 of ' + total + ')' : 'Show the hint';
      };
      if (hintBtn) {
        label();
        hintBtn.addEventListener('click', () => sols().then((s) => {
          const k = list.children.length;
          if (!s || k >= s.t.length) return;
          const li = document.createElement('li');
          li.innerHTML = s.t[k];
          list.appendChild(li);
          render(li, B);
          label();
        }));
      }
      solBtn.addEventListener('click', () => sols().then((s) => {
        if (!s || !solBtn.isConnected) return;
        solBtn.remove();
        out.innerHTML = '<div class="bk-solution">' + (s.alt ? '<div class="bk-box pitfall"><b class="bk-lead">The book has another version of this problem.</b> ' +
          'Its solution answers this question, so its answer differs from the one above:' + s.alt + '</div>' : '') + figs(s.h) + '</div>';
        render(out, B);
        onReveal();
      }));
    });
  };
})();
