// Edit an uploaded plan in an isolated draft. Changes apply together on Save.
(function () {
  'use strict';
  const App = window.App;
  const { $, $$, esc } = App;
  const kinds = { read: 'Book sections', problem: 'Archive problem', mock: 'Mock or past paper',
    review: 'Review', practice: 'Practice', note: 'Custom task' };
  const option = (value, label, current) =>
    '<option value="' + esc(value) + '"' + (value === current ? ' selected' : '') + '>' + esc(label) + '</option>';
  const field = (label, name, value, max) => `<label class="field"><span>${label}</span>
    <input data-field="${name}" type="text" maxlength="${max}" value="${esc(value)}"></label>`;
  const identity = t => JSON.stringify([t.type, t.problem, t.paper, t.sections, t.topic, t.source]);
  const targets = ['problem', 'paper', 'sections', 'topic', 'source', 'blind'];
  const addDays = (date, n) => {
    const d = new Date(date + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };

  App.editPlan = function (file, start, uid, commit) {
    const draft = structuredClone(file), days = draft.days;
    const old = new Map(file.days.flatMap(d => d.tasks.map(t => [t.id, identity(t)])));
    const modal = document.createElement('dialog');
    modal.className = 'pl-editor';
    modal.setAttribute('aria-labelledby', 'pe-title');
    document.body.appendChild(modal);
    let day = days[start], saving = false;
    const papers = [...App.byPaper.entries()].map(([id, list]) => {
      const p = list[0];
      return [id, App.contestName(p.c) + ' ' + p.y + ' · ' + p.r];
    });
    function cancel() {
      if (saving || (JSON.stringify(file) !== JSON.stringify(draft) && !confirm('Discard unsaved edits?'))) return;
      modal.close();
    }
    modal.onclose = () => modal.remove();
    modal.oncancel = e => { e.preventDefault(); cancel(); };
    function summary() {
      const minutes = optional => day.tasks.reduce((m, t) => m + (!!t.optional === optional ? t.minutes : 0), 0);
      $('#pe-total', modal).textContent = minutes(false) + ' min core · ' + minutes(true) + ' min optional';
    }
    function bind(el, obj) {
      $$('[data-field]', el).forEach(input => input.oninput = () => {
        const k = input.dataset.field;
        if (input.value || k === 'title') obj[k] = input.value;
        else delete obj[k];
      });
    }
    function options(box, t) {
      box.replaceChildren();
      if (t.type === 'read') {
        box.textContent = 'Loading sections…';
        App.loadBook().then(book => {
          if (!box.isConnected || t.type !== 'read') return;
          if (!book) { box.textContent = 'Book unavailable. Try again.'; return; }
          const sections = Object.values(book.ch).flatMap(ch => ch.toc);
          const draw = () => {
            box.innerHTML = '<div class="row">' + t.sections.map((s, k) =>
              '<button class="chip" data-remove="' + k + '" aria-label="Remove section ' + s + '">§' + s + ' ×</button>').join('') +
              '</div><select aria-label="Add section"><option value="">Add section…</option>' +
              sections.filter(x => !t.sections.includes(x[1])).map(x => option(x[1], x[1] + ' · ' + x[2])).join('') + '</select>';
            $$('[data-remove]', box).forEach(b => b.onclick = () => { t.sections.splice(+b.dataset.remove, 1); draw(); });
            $('select', box).onchange = e => { if (e.target.value) t.sections.push(e.target.value); draw(); };
          };
          draw();
        });
      } else if (t.type === 'problem') {
        box.innerHTML = `<b></b><input type="search" placeholder="Find by contest, year, number or statement" aria-label="Search archive">
          <select aria-label="Choose problem"></select><label class="check"><input type="checkbox"${t.blind ? ' checked' : ''}> Hide topic and difficulty</label>`;
        const selected = () => {
          const p = App.byId.get(t.problem);
          $('b', box).textContent = p ? App.shortTitle(p) + ' · P' + p.d : 'Choose a problem';
        };
        const select = $('select', box);
        const search = e => {
          const words = e.target.value.toLowerCase().trim().split(/\s+/);
          const results = [];
          for (const p of App.P) {
            const text = (App.shortTitle(p) + ' ' + p.i + ' ' + (p.x || p.p || '')).toLowerCase();
            if (words.every(w => text.includes(w))) results.push(option(p.i, App.shortTitle(p) + ' · P' + p.d));
            if (results.length === 50) break;
          }
          select.innerHTML = option('', results.length ? 'Select a match…' : 'No matches') + results.join('');
        };
        const input = $('input[type=search]', box);
        input.oninput = search;
        search({ target: input });
        select.onchange = () => { if (select.value) t.problem = select.value; selected(); };
        $('input[type=checkbox]', box).onchange = e => { t.blind = e.target.checked; };
        selected();
      } else if (t.type === 'mock' || t.type === 'review') {
        const mock = t.type === 'mock';
        const sources = mock ? [[':aime', 'Random · Real AIME'], [':other', 'Random · Other contests'], [':all', 'Random · Everything']]
          : [['', 'Recent plan test and review queue']];
        box.innerHTML = '<select aria-label="Paper or source">' + [...sources, ...papers].map(([id, title]) =>
          option(id, title, t.paper || (t.source ? ':' + t.source : ''))).join('') + '</select>' +
          (mock ? '<div class="hint">Random mocks use unseen, balanced problems. AIME tests split the time equally between two parts.</div>' : '');
        $('select', box).onchange = e => {
          delete t.paper; delete t.source;
          const value = e.target.value;
          if (value.startsWith(':')) t.source = value.slice(1);
          else if (value) t.paper = value;
        };
      } else if (t.type === 'practice') {
        box.innerHTML = '<select aria-label="Practice topic">' + option('', 'All topics') +
          Object.entries(App.TOPICS).map(([k, v]) => option(k, v, t.topic)).join('') + '</select>';
        $('select', box).onchange = e => { if (e.target.value) t.topic = e.target.value; else delete t.topic; };
      }
    }

    function render(focus = -1) {
      modal.innerHTML = `<header class="row"><h2 id="pe-title">Edit plan</h2><span class="spacer"></span>
        <button class="btn" id="pe-cancel">Cancel</button><button class="btn primary" id="pe-save">Save changes</button></header>
        <div class="pe-scroll">
        <details class="pe-config"><summary>Plan details & dates</summary>
        ${field('Plan title', 'title', draft.title, 100)}${field('Overview', 'description', draft.description, 500)}
        <label class="field"><span>Shift all dates to start on</span><input type="date" id="pe-shift" value="${days[0].date}"></label></details>
        <div class="row"><select id="pe-day" aria-label="Day">${days.map((d, k) => option(k, d.date + ' · ' + d.title, days.indexOf(day))).join('')}</select>
        <button class="btn sm" id="pe-add">Add day</button><button class="btn sm" id="pe-copy">Duplicate</button>
        <button class="btn sm bad" id="pe-delete" ${days.length === 1 ? 'disabled' : ''}>Delete day</button></div>
        <div class="pe-day"><div class="row"><label class="field"><span>Date</span><input id="pe-date" type="date" value="${day.date}"></label>
        ${field('Day title', 'title', day.title, 120)}</div>${field('Focus', 'focus', day.focus, 500)}</div>
        <div class="row"><h3>Activities</h3><span class="spacer"></span><span id="pe-total"></span></div>
        ${day.tasks.map((t, j) => `<section class="pe-task">
          <div class="row"><b>${j + 1}</b><select class="pe-type" aria-label="Activity type">${Object.entries(kinds).map(([k, v]) => option(k, v, t.type)).join('')}</select>
          <label><input type="number" min="0" max="1440" value="${t.minutes}" aria-label="Minutes"> min</label>
          <button class="btn sm" aria-label="Move up" ${!j ? 'disabled' : ''}>↑</button>
          <button class="btn sm" aria-label="Move down" ${j === day.tasks.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="btn sm bad" aria-label="Remove activity">Remove</button></div>
          ${field('Task', 'title', t.title, 120)}${field('Details', 'detail', t.detail, 500)}
          <div class="pe-options"></div>
          <label class="check"><input class="pe-opt" type="checkbox" ${t.optional ? 'checked' : ''}> Optional</label></section>`).join('')}
        <button class="btn" id="pe-task">+ Add activity</button></div><div role="alert" id="pe-error"></div>`;
      const error = msg => { $('#pe-error', modal).textContent = msg; };
      $('#pe-cancel', modal).onclick = cancel;
      bind($('.pe-config', modal), draft);
      bind($('.pe-day', modal), day);
      summary();
      $('#pe-date', modal).onchange = e => {
        const v = e.target.value;
        if (!v || days.some(d => d !== day && d.date === v)) {
          e.target.value = day.date;
          return error('Choose a date without an assignment.');
        }
        day.date = v;
        days.sort((a, b) => a.date.localeCompare(b.date));
        render();
      };
      $('#pe-shift', modal).onchange = e => {
        if (!e.target.value) return;
        const delta = (Date.parse(e.target.value) - Date.parse(days[0].date)) / 864e5;
        for (const d of days) d.date = addDays(d.date, delta);
        render();
      };
      $('#pe-day', modal).onchange = e => { day = days[+e.target.value]; render(); };
      function fresh() { return { id: uid(), title: 'New activity', minutes: 30, type: 'note' }; }
      function append(copy) {
        const date = addDays(days.at(-1).date, 1);
        day = copy ? { ...day, date, tasks: day.tasks.map(t => ({ ...structuredClone(t), id: uid() })) }
          : { date, title: 'New day', tasks: [fresh()] };
        days.push(day);
        render();
      }
      $('#pe-add', modal).onclick = () => append(false);
      $('#pe-copy', modal).onclick = () => append(true);
      $('#pe-delete', modal).onclick = () => {
        if (!confirm('Delete this day from the draft?')) return;
        const index = days.indexOf(day);
        days.splice(index, 1);
        day = days[index] || days.at(-1);
        render();
      };
      $('#pe-task', modal).onclick = () => { day.tasks.push(fresh()); render(day.tasks.length - 1); };
      $$('.pe-task', modal).forEach((row, j) => {
        const t = day.tasks[j];
        bind(row, t);
        const box = $('.pe-options', row);
        options(box, t);
        $('.pe-type', row).onchange = e => {
          t.type = e.target.value;
          targets.forEach(k => delete t[k]);
          if (t.type === 'read') t.sections = [];
          if (t.type === 'mock') { t.source = 'aime'; t.minutes = 180; $('input[type=number]', row).value = 180; }
          options(box, t);
          summary();
        };
        $('input[type=number]', row).oninput = e => { t.minutes = e.target.valueAsNumber; summary(); };
        $('.pe-opt', row).onchange = e => { t.optional = e.target.checked; summary(); };
        const [up, down, remove] = $$('button', row);
        const move = k => { day.tasks.splice(j, 1); day.tasks.splice(k, 0, t); render(k); };
        up.onclick = () => move(j - 1);
        down.onclick = () => move(j + 1);
        remove.onclick = () => { day.tasks.splice(j, 1); render(Math.max(0, j - 1)); };
        if (j === focus) row.scrollIntoView({ block: 'center' });
      });
      $('#pe-save', modal).onclick = async () => {
        if (saving) return;
        saving = true;
        $('.pe-scroll', modal).inert = true;
        try {
          const result = structuredClone(draft);
          for (const d of result.days) for (const t of d.tasks) {
            if (old.has(t.id) && old.get(t.id) !== identity(t)) t.id = uid();
          }
          await commit(result, day);
          modal.close();
        } catch (err) { error(err.message); }
        finally { saving = false; $('.pe-scroll', modal).inert = false; }
      };
    }
    render();
    modal.showModal();
  };
})();
