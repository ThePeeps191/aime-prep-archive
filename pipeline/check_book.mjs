// Check site/data/book: every formula parses with the site's KaTeX and the book's macros, every link and
// figure resolves, every chapter has its non-AIME problems, and the book's answers agree with the site's.   node pipeline/check_book.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const mod = { exports: {} };          // site/ is an ES-module package, so require() would misread KaTeX
new Function('module', 'exports', readFileSync(root + 'site/vendor/katex/katex.min.js', 'utf8'))(mod, mod.exports);
const katex = mod.exports.default || mod.exports;
const window = {};
const load = (f) => new Function('window', readFileSync(root + 'site/data/' + f, 'utf8'))(window);
load('problems.js');
for (const f of readdirSync(root + 'site/data/book')) load('book/' + f);
const B = window.PREP_BOOK, site = new Map(window.PREP_DATA.problems.map((p) => [p.i, p]));

const texts = [['how to use', B.how]];
for (const [k, c] of Object.entries(window.PREP_BOOK_CH)) texts.push(['chapter ' + k, c.html], ...c.toc.map((t) => ['contents ' + t[1], t[2]]));
for (const g of Object.values(window.PREP_BOOK_SOL)) for (const [i, s] of Object.entries(g)) { texts.push(['solution ' + i, s.h]); s.t.forEach((t, n) => texts.push([`hint ${n + 1} of ${i}`, t])); }

const unesc = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const seen = new Map(), problems = [], warn = new Map();
let total = 0;
for (const [where, h] of texts) {
  const rest = h.replace(/<span>\$<\/span>/g, '').replace(/\$\$([\s\S]*?)\$\$|\$((?:[^$\\{]|\\[\s\S]|\{(?:[^{}\\]|\\[\s\S]|\{(?:[^{}\\]|\\[\s\S]|\{(?:[^{}\\]|\\[\s\S]|\{[^{}]*\})*\})*\})*\})*)\$/g, (m, d, i) => {
    total++;
    if (!seen.has(m)) seen.set(m, where);
    return '';
  });
  if (rest.includes('$')) problems.push(`${where}: unpaired $ near ${rest.slice(Math.max(0, rest.indexOf('$') - 40), rest.indexOf('$') + 40)}`);
  // display maths sits in its own box; anywhere else, $$ is two inline formulas run together
  const joined = h.replace(/<div class="bk-math"[^>]*>\$\$[\s\S]*?\$\$<\/div>/g, '').match(/.{0,40}\$\$.{0,40}/);
  if (joined) problems.push(`${where}: $$ inside a line: ${joined[0]}`);
  const text = rest.replace(/<[^>]*>/g, '');
  const m = text.match(/\\[a-zA-Z]+|[\x01-\x08]|\?\?/);
  if (m) problems.push(`${where}: left-over ${JSON.stringify(m[0])} in the text`);
  for (const [, src] of h.matchAll(/<img [^>]*src="([^"]*)"/g)) if (!existsSync(root + 'site/' + src)) problems.push(`${where}: no figure ${src}`);
  // tags must nest, or the browser repairs them in ways the page does not expect
  const st = [];
  for (const [t, close, name] of h.matchAll(/<(\/?)([a-z]+\d?)\b[^>]*>/g)) {
    if (['br', 'img'].includes(name)) continue;
    if (!close) { if (st.at(-1) === 'p' && ['p', 'div', 'ul', 'ol', 'table', 'details', 'h2', 'h3', 'h4'].includes(name)) { problems.push(`${where}: <${name}> inside <p>`); break; } st.push(name); }
    else if (st.pop() !== name) { problems.push(`${where}: badly nested ${t}`); break; }
  }
}
for (const [m, where] of seen) {
  const display = m.startsWith('$$');
  try {
    katex.renderToString(unesc(display ? m.slice(2, -2) : m.slice(1, -1)), { displayMode: display, throwOnError: true, macros: { ...B.macros },
      strict: (code, msg) => { if (code !== 'mathVsTextUnits') warn.set(code + ': ' + msg, where); return 'ignore'; } });
  } catch (e) { problems.push(`${where}: ${e.message.slice(0, 150)}   ${m.slice(0, 160)}`); }
}
const ids = {};
for (const [k, c] of Object.entries(window.PREP_BOOK_CH)) ids[k] = new Set([...c.html.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]));
let links = 0;
for (const [where, h] of texts) for (const [, r] of h.matchAll(/href="#([^"]*)"/g)) {
  links++;
  const [, kind, a, anchor] = r.match(/^\/(book|p)(?:\/([^/]+))?(?:\/(.+))?$/) || [];
  if (kind === 'p' ? !site.has(a) : kind !== 'book' || (a && (!ids[a] || (anchor && !ids[a].has(anchor))))) problems.push(`${where}: dead link ${r}`);
}
const answers = JSON.parse(readFileSync(root + 'data/work/book/answers.json', 'utf8')), differ = [];
for (const [i, a] of Object.entries(answers)) if (!(site.get(i)?.a.match(/\d+/g) || []).some((x) => +x === +a)) differ.push(`${i}: book ${a}, site ${site.get(i)?.a}`);
for (const [i, p] of site) if (p.c === 'AIME' && !B.items[i]) problems.push('not in the book: ' + i);
// "Non-AIME Problems": 10 to 15 at the end of every chapter, each used once, with an answer to check, easiest first
const used = new Map();
for (const [k, c] of Object.entries(window.PREP_BOOK_CH)) {
  const [book, more, again] = c.html.split(`<h2 id="s${k}.extra"`), place = `chapter ${k}, non-AIME problems`;
  if (!more || again || c.toc.at(-1)[1] !== k + '.extra') { problems.push(place + ': no section, or not at the end'); continue; }
  for (const [, i] of book.matchAll(/class="bk-prob" id="[^"]*" data-p="([^"]*)"/g)) if (site.get(i)?.c !== 'AIME') problems.push(`chapter ${k}: ${i} among the AIME problems`);
  const list = [...more.matchAll(/class="bk-prob" id="([^"]*)" data-p="([^"]*)"/g)];
  if (list.length < 10 || list.length > 15) problems.push(`${place}: ${list.length} of them`);
  list.forEach(([, id, i], j) => {
    const p = site.get(i);
    if (!p) return problems.push(`${place}: no problem ${i}`);
    if (id !== `${k}.N${j + 1}`) problems.push(`${place}: ${i} is numbered ${id}`);
    if (p.c === 'AIME' || !p.a || p.f) problems.push(`${place}: ${i} is an AIME problem, or has no answer to check`);
    if (used.has(i)) problems.push(`${place}: ${i} is also in chapter ${used.get(i)}`);
    if (j && p.d < site.get(list[j - 1][2])?.d) problems.push(`${place}: ${i} is easier than the one before it (run build_book.py again)`);
    used.set(i, k);
  });
}
const sol = Object.assign({}, ...Object.values(window.PREP_BOOK_SOL));
for (const i of Object.keys(B.items)) {
  if (!sol[i]?.h) problems.push('no solution: ' + i);
  else { const m = [...sol[i].h.matchAll(/The answer is \$\\boxed\{([^$]*)\}\$/g)].map((x) => x[1]); if (!m.length || m.some((x) => +x !== +answers[i])) problems.push(`${i}: solution ends with ${JSON.stringify(m)}, key says ${answers[i]}`); }
}
// headings the source has must all arrive (they are easy to lose at a paragraph break)
const all = texts.map((t) => t[1]).join('\n'), expect = JSON.parse(readFileSync(root + 'data/work/book/expect.json', 'utf8'));
for (const [what, [n, re]] of Object.entries(expect)) { const got = (all.match(new RegExp(re, 'g')) || []).length; if (got !== n) problems.push(`${what}: ${got} on the site, ${n} in the source`); }
// the problems of other contests that come with a solution; the page looks for one exactly where p.db is set
for (const [i, [label, k]] of Object.entries(B.more)) {
  const s = window.PREP_BOOK_SOL[k]?.[i], p = site.get(i);
  if (!s?.h || !p) { problems.push('no solution, or no problem: ' + i); continue; }
  if (label ? !ids[k].has(`${k}.${label}`) || !window.PREP_BOOK_CH[k].html.includes(`id="${k}.${label}" data-p="${i}"`) : used.has(i)) problems.push(`${i}: not at ${k}.${label}`);
  const m = [...s.h.matchAll(/The answer is \$\\boxed\{([^$]*)\}\$/g)].at(-1)?.[1];
  if (m && /^\d+$/.test(p.a || '') && +m !== +p.a) problems.push(`${i}: solution ends with ${m}, the site says ${p.a}`);
}
for (const [i, p] of site) if (!p.db !== !(B.items[i] || B.more[i])) problems.push(`${i}: marked as a problem of the book, or in it, but not both`);
console.log(`${total} formulas (${seen.size} different), ${links} links, ${texts.length} pieces of text, ${used.size} non-AIME problems, ${Object.keys(B.more).length} with a solution`);
console.log(`${problems.length} problems`); problems.slice(0, +process.argv[2] || 40).forEach((p) => console.log('  ' + p));
console.log(`${warn.size} KaTeX notes`); [...warn].slice(0, 10).forEach(([m, w]) => console.log('  ' + w + ': ' + m.slice(0, 160)));
console.log('answers that differ: ' + (differ.join('; ') || 'none'));
process.exitCode = problems.length ? 1 : 0;
