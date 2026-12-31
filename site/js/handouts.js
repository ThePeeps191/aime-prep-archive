/* handouts.js: sub-topic handouts (index + one page per sub-topic) */
(function () {
  'use strict';
  const App = window.App;
  const { esc, $, $$ } = App;
  const V = App.views;

  function solvedCount(ids) {
    return ids.filter((id) => App.att(id) && App.att(id).s === 'c').length;
  }
  function allPractice(h) {
    return [].concat(h.practice.warm || [], h.practice.core || [], h.practice.chal || []).filter((id) => App.byId.has(id));
  }
  function loading(el) {
    el.innerHTML = '<div class="loading">Loading handouts…</div>';
  }
  function failed(el) {
    el.innerHTML = '<div class="card empty">The handouts did not load. Reload the page to try again.</div>';
  }

  // ================================================================ index
  V.handouts = function (el) {
    loading(el);
    const route = App.current;
    App.loadHandouts().then((H) => {
      if (App.current !== route) return;
      if (!H) return failed(el);
      const byTopic = {};
      H.order.forEach((slug) => { const h = H.items[slug]; (byTopic[h.topic] = byTopic[h.topic] || []).push(h); });
      const cards = Object.keys(App.TOPICS).filter((t) => byTopic[t]).map((t) => {
        const rows = byTopic[t].map((h) => {
          const ids = allPractice(h);
          const done = solvedCount(ids);
          return '<a class="ho-row" href="#/handout/' + h.slug + '"><span class="ho-name">' + esc(h.name) + '</span>' +
            '<span class="ho-sum">' + h.summary + '</span>' +
            '<span class="ho-meta">' + done + '/' + ids.length + ' solved</span></a>';
        }).join('');
        return '<section class="card topic-card topic-' + t + '"><h2><span class="dot"></span>' + esc(App.TOPICS[t]) + '</h2>' +
          (t === 'X' ? '<p class="hint">Not on the AIME; useful for SMT, BMT and older HMMT calculus rounds.</p>' : '') +
          '<div class="ho-list">' + rows + '</div></section>';
      }).join('');
      el.innerHTML = '<div class="page-head"><div><h1>Handouts</h1><p>One handout per sub-topic: key facts, techniques, common traps, ' +
        'worked examples, and 12 practice problems from the archive in three tiers.</p></div></div>' +
        '<div class="grid grid-2 ho-grid">' + cards + '</div>';
      App.renderMath(el);
    });
  };

  // ================================================================ one handout
  V.handout = function (el, slug) {
    App.setTitle('Handout');
    loading(el);
    const route = App.current;
    App.loadHandouts().then((H) => {
      if (App.current !== route) return;
      if (!H) return failed(el);
      const h = H.items[slug];
      App.setTitle(h ? h.name + ' handout' : 'Handout not found');
      if (!h) { el.innerHTML = '<div class="card empty">Handout not found. <a href="#/handouts">All handouts</a></div>'; return; }
      const k = H.order.indexOf(slug);
      const prev = H.items[H.order[k - 1]];
      const next = H.items[H.order[k + 1]];
      const ids = allPractice(h);
      App.setListContext(ids, h.name + ' practice', '#/handout/' + slug);
      const done = solvedCount(ids);

      let num = 0;
      const tiers = H.tiers.map((tier) => {
        const list = (h.practice[tier.key] || []).map((id) => App.byId.get(id)).filter(Boolean);
        if (!list.length) return '';
        const range = list.length ? [...new Set([list[0].d, list[list.length - 1].d])].join('–') : '';
        return '<h3 class="ho-tier">' + esc(tier.name) + ' <span class="muted">difficulty ' + range + '</span></h3>' +
          '<div class="plist">' + list.map((p) => {
            num += 1;
            return '<div class="ho-item"><div class="ho-pnum">' + num + '</div>' + V.card(p, true) + '</div>';
          }).join('') + '</div>';
      }).join('');

      const examples = h.examples.map((ex, i) =>
        '<div class="card ho-example"><h3>Example ' + (i + 1) + ': ' + esc(ex.title) + '</h3>' + ex.q +
        '<details class="ho-sol"><summary>Show solution</summary>' + ex.s + '</details></div>').join('');

      el.innerHTML = `
        <article class="handout">
          <div class="crumbs"><a href="#/handouts">Handouts</a> › ${esc(App.TOPICS[h.topic])}</div>
          <div class="problem-title"><h1>${esc(h.name)}</h1>${App.topicChip(h.topic)}</div>
          <p class="lead ho-lead">${h.summary}</p>
          <div class="row ho-actions">
            <a class="btn primary" href="#/practice?g=${h.tag}">Practise this sub-topic</a>
            <a class="btn" href="#/browse?g=${h.tag}">Browse all ${h.pool.toLocaleString()} problems</a>
            <span class="hint">${done} of ${ids.length} practice problems solved</span>
          </div>
          <nav class="ho-toc">
            <a href="#facts" data-jump="facts">Key facts</a><a href="#techniques" data-jump="techniques">Techniques</a>
            <a href="#traps" data-jump="traps">Common traps</a><a href="#examples" data-jump="examples">Worked examples</a>
            <a href="#practice" data-jump="practice">Practice</a>
          </nav>
          <section id="ho-facts" class="ho-sec"><h2>Key facts</h2>${h.facts}</section>
          <section id="ho-techniques" class="ho-sec"><h2>Techniques</h2>${h.techniques}</section>
          <section id="ho-traps" class="ho-sec"><h2>Common traps</h2>${h.traps}</section>
          <section id="ho-examples" class="ho-sec"><h2>Worked examples</h2>${examples}</section>
          <section id="ho-practice" class="ho-sec"><h2>Practice</h2>
            <p class="hint">Problems are ordered by difficulty within each tier. Open one to check your answer and see solutions.</p>
            ${tiers}
          </section>
          <div class="row ho-nav">
            ${prev ? '<a class="btn" href="#/handout/' + prev.slug + '">← ' + esc(prev.name) + '</a>' : ''}
            <span class="spacer"></span>
            ${next ? '<a class="btn" href="#/handout/' + next.slug + '">' + esc(next.name) + ' →</a>' : ''}
          </div>
        </article>`;
      App.renderMath(el);
      // in-page jumps without touching the URL hash (the hash is the route)
      $$('[data-jump]', el).forEach((a) => a.addEventListener('click', (e) => {
        e.preventDefault();
        const target = document.getElementById('ho-' + a.dataset.jump);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }));
    });
  };
})();
