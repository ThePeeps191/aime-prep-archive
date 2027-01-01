# AIME Prep Archive

A local study site for AIME preparation. It holds **10,043 past problems** from the AIME and similar
short-answer competitions. Every problem is tagged by topic and sub-topic and rated on the difficulty
scale of the book *Three Digits* (1–18, by the place a problem would have on a modern AIME).

**To use it:** open `site/index.html` in a browser (double-click works). No server or install is needed,
and it works offline. Your progress is saved in the browser's localStorage. Use **Progress → Export** to back it up.

## What's inside

| Contest | Years | Papers | Problems | With official answer |
|---|---|---|---|---|
| AIME (I & II) | 1983–2026 | 71 | 1,065 | 1,065 |
| HMMT February | 1998–2026 | 187 | 2,607 | 2,230 |
| HMMT November | 2008–2026 | 76 | 1,246 | 1,239 |
| PUMaC | 2007–2025 | 175 | 1,213 | 918 |
| CMIMC | 2016–2026 | 59 | 581 | 561 |
| BMT | 2012–2026 | 118 | 1,135 | 979 |
| SMT (incl. ASMT 2015–16) | 2011–2025 | 149 | 1,391 | 1,306 |
| HK IMO Preliminary Selection | 2002–2025 | 24 | 485 | 484 |
| Math Prize for Girls | 2009–2025 | 16 | 320 | 316 |
| **Total** | | **875** | **10,043** | **9,098** |

Proof-based rounds are excluded: power rounds, HMIC, PUMaC individual finals, CMIMC TCS and the Math Prize Olympiad. So are
non-math events (integration bees, programming). Proof and estimation questions inside other rounds are
tagged and hidden by default, with a toggle in Browse. "Determine, with proof" problems with a definite answer are not
tagged as proofs. Problems that a contest reused across rounds
(PUMaC A/B overlap, HMMT general/subject reuse) are merged, and the problem page lists the other appearances.

**Site features**
- **Browse**: filter by contest, topic, sub-topic, difficulty range, year, and status (new, solved,
  missed, starred). Full-text search. Filters live in the URL, so you can bookmark them.
- **Problem page**: the original statement as an exact crop of the official PDF (diagrams included) or as
  KaTeX-rendered LaTeX. It also has an answer checker (accepts `3/4`, `2\sqrt3`, `(1,2)`, …), a reveal button,
  worked solutions (AoPS Wiki for AIME, Omni-MATH for ~2,100 HMMT problems), links to the official
  solution PDF at the right page, notes, a star, similar problems, and the rest of the same paper. A banner under
  the title shows your record with the problem: new, opened before, solved (when, and whether on the first try),
  got wrong, or answer revealed, plus a short history of your results (each attempt keeps its last 200 in `h`).
  Revealing the same problem's answer again is not counted or listed a second time, unless you clear its result first.
  **Clear result** in the banner forgets them; the star and note stay. You can also mark a problem yourself as
  solved, missed or revealed. **Mark as revealed** doesn't show the answer, and it replaces an earlier solved or
  missed result (its time is kept in `rv`); opening the answer or a solution never does.
- **Practice**: endless mode, one problem after another. Pick topics, sub-topics, contests and a difficulty
  range, then check each answer and press Enter for the next. "Adapt to me" raises the target difficulty by 1
  after a first-try solve and lowers it by 1 after a miss. You can retry a wrong answer, give up, or skip. AIME problems
  have the hints and solution from *Three Digits*; opening the solution before answering counts as giving up. The live
  session survives a reload. Ending it saves it with per-problem results under Progress → Tests.
  Practice replaced the old Topic drill: `#drill` links open Practice with the same topic or sub-topic selected,
  and drill results saved earlier still open from Progress. Code: `site/js/practice.js`.
- **Mock AIME**: 15 problems with integer answers 0–999 that follow the real AIME difficulty curve. Choose
  real AIME problems, other contests, or both. Options: easier/harder, balanced topics, unseen problems
  only, and a timer that auto-submits. It runs in the two-part format the AIME has from 2027 (Part 1: the 8 odd-numbered
  problems, a break, then Part 2: the 7 even-numbered ones, 90 minutes each, and no way back to Part 1) or as the
  classic 3-hour sitting. A real past AIME can be taken either way from its paper page. Code: `site/js/tests.js`.
- **Shared mocks** — Use **Generate link** on Mock AIME to prepare a test before starting the clock. **Copy mock link**
  also works on an existing generated mock, including one started from Plan. The link contains the 15 problem IDs
  in order, format and time limit. **See the problems first** shows them before you start, without starting the clock.
  Each person starts their own timer and gets their own score in Progress.
  Opening the same link again lets you resume or see your results. With a local file, use **Copy mock code**
  and paste it into **Mock AIME → Open code** on the other computer.
- **Book**: *Three Digits* (2nd edition), a 38-chapter AIME course that uses every AIME problem once. The chapters are
  readable on the site, with the site's own problem cards in place of the printed statements. Each AIME problem page
  gets the book's hints (one at a time) and its solution; opening the solution counts as revealing the answer
  (also after a wrong answer, but not once you have solved it), a hint does not.
  The checkmark beside a chapter in the contents marks it as done; it is saved and synced with the rest of your progress.
  Each chapter ends with a "Non-AIME Problems" section that the PDF does not have: 10 to 15 problems from the other
  contests, numbered N1, N2, ... and listed in `pipeline/book_extra.json` (after a change, run `build_book.py`).
  The 223 non-AIME problems that the book's first edition used have its solution, and often hints, on their pages.
  Item numbers match the PDF, which is at `site/book/three-digits.pdf`. The book words 2026 AIME II #1 and #10
  differently (answers 196 and 340); the site uses its own versions (178 and 850), see `CORRECTIONS` in `build_book.py`. Code: `site/js/book.js`.
- **Handouts** *(currently switched off: set `App.HANDOUTS = true` in `site/js/core.js` to bring them back,
  then rebuild the hosted copy)*: one per sub-topic (37). Each has key facts, techniques, common traps, two worked
  examples with hidden solutions, and 12 practice problems from the archive in three tiers (warm-up,
  core AIME, challenge). Practice picks favour AIME problems and strong keyword matches, with at most
  two problems per contest per tier. The text lives in `pipeline/handouts/*.md`, so edit it there and
  run `build_handouts.py`.
- **Past papers**: every round in its original order, readable or sittable as a timed test.
- **Progress**: solved counts by topic × difficulty, accuracy by topic, an activity calendar and day streak made from the History entries (click a day to see them), test history,
  a review queue of missed problems, and export/import. Each test or practice session has a **Delete** button; results
  on its problems stay.
- **History**: every answer you submitted or looked up, newest first, with the time, what you typed, the result and the test or
  session it belongs to. Filter by result or search by problem. Code: `site/js/history.js`.
- **Leaderboard and profiles**: everyone with an account, ranked by problems solved, AIME problems solved, solves in the last 7
  days, accuracy or best AIME-format test. Each name opens a profile with the Progress charts, test scores and recent
  results. Any signed-in user can see them; notes, stars, typed answers and unfinished tests are never sent. Code:
  `site/js/people.js`, `site/api/people.js`, `site/lib/people.js`.
- **Home page, every day**: days until the next AIME, a report on today's work (new problems solved, accuracy, revealed answers,
  day streak, topics, hardest solve, finished tests, yesterday's numbers) and today's leaderboard, ranked by problems solved
  for the first time today. A day starts at the reader's own midnight. Each save also stores the times of that user's solves
  of the last two days in one small Redis hash (`aimeprep:solves`), so the home page doesn't read everyone's progress; the times
  never leave the server. **Once a year:** add the next AIME's dates to `AIME` in `site/js/daily.js`; after the last
  date listed the countdown is hidden. Code: `site/js/daily.js`, `App.dailyBoard` in `site/js/people.js`.
- Light and dark themes. Keyboard: `←/→` previous/next, `a` focus answer, `s` star, `g r` random problem at your level.

## Difficulty scale (1–18)

The scale is the one in the book *Three Digits*. A problem rated 1–15 would fit at that number on a modern AIME
(2015–2026); 16–18 are olympiad problems. Badges show one to five dots (1–3, 4–6, 7–9, 10–12, 13–15) or a star (16–18).

- **Rated in the book** (`db` in `problems.js`): all 1,065 AIME problems and 223 from HMMT, PUMaC and SMT. `book_ratings.py`
  reads them from the book's source and matches them to the site's problem ids.
- **Estimated**: the other 8,755. `ROUND_LEVELS` in `build.py` has the level of the first and last problem of each kind of
  round (e.g. BMT guts), and the problem's place in the round picks a point between them. HMMT and PUMaC also get 0.1 per year,
  because they have become harder. `fit_difficulty.py` makes the table from the book's ratings and from 496 problems
  read and rated by Claude without seeing the site's number (`difficulty_review.json`), set to the book's scale. That level is then blended
  with a reading of the problem itself: Claude Sonnet 5.5 rated 10,032 of the problems one by one without seeing the site's number
  (`difficulty_readings.json`). Its ratings run about 3 low, so `BLEND` corrects them. On problems left out of the fit, 93% of
  the estimates are within 2 of the book and 73% within 1 (88% and 68% without the blend); against the 496 it is 85% and 64%.

Omni-MATH's difficulty for HMMT problems is not used, because it didn't improve the fit. Levels and ranges saved on the old
1–10 scale are converted once, when the site loads (`App.upgradeScale` in `core.js`).

## Topics

There are 5 topics (Algebra, Combinatorics, Geometry, Number Theory, Calculus) and 37 sub-topics.
The first labels come from automatic rules. If a round covers a single subject (e.g. "HMMT Geometry"),
that subject is the topic. Mixed rounds (AIME, guts, team, general, HK) use a TF-IDF +
logistic-regression classifier trained on single-subject rounds plus Omni-MATH's labels (7,784
examples, ~79% cross-validated accuracy). Sub-topics come from keyword rules (`pipeline/taxonomy.py`).

Then every problem was **reviewed by hand**, image-only ones included. The results are in
`pipeline/topic_review.json` (problem id → topic + 1–3 sub-topic names), and `build.py` applies them
after the automatic step. A problem is filed under its real subject even when the round says
otherwise (e.g. a modular-arithmetic question in an Algebra test, or an ordinary limit in a Calculus
round stays Calculus but a plain polynomial question there becomes Algebra). Sub-topics may come from
another subject, for example Probability + Circles for a random point in a disk. New problems not in
the file get the automatic labels until someone reviews them. A few garbled PDF extractions are still
uncertain.

## Vercel

`site/` deploys to Vercel straight from the GitHub repo, with no build step. Every push to `main` redeploys it.
Project settings: **Root Directory `site`**, Framework Preset **Other**, no build or install command. `site/vercel.json`
also sets these. The free plan caps CLI uploads at 100 MB and `site/` is ~130 MB, so deploy through the Git integration,
not `vercel deploy`.

**Sign-in.** Opening the site without a session shows `site/login.html`, which has **Sign in** and **Create account**
tabs. Accounts are stored in Redis (`aimeprep:user:<name>`) with salted PBKDF2 password hashes. Two built-in accounts
(`mucube`, `danny`) are defined in `site/lib/auth.js` as hashes. They work right away and are copied into Redis on first
sign-in. Sessions are an HttpOnly cookie signed with HMAC-SHA256, which lasts 180 days. `site/middleware.js` checks it
on every request except the login page, its stylesheet, `/api/auth` and `robots.txt`. Page loads without a session go
to the login page. Data, images and API calls get 401. The signing key is `SESSION_SECRET` if set, otherwise the Redis
REST token. Changing that token signs everyone out. Deliberately basic: usernames are 2–32 of `a–z 0–9 . _ -`
(case-insensitive), passwords need 3+ characters, and there is no rate limiting or password reset. To reset a
password, delete the user's `aimeprep:user:<name>` key in the Upstash console (a built-in account then falls back to
its built-in password). **Sign out** (top bar) saves pending progress, ends the session and clears that browser's local
copy, so the next person on the same browser starts clean.

**Progress on the server.** `site/api/progress.js` keeps each login's progress (attempts, stars, notes, tests, chapters done,
deletions) in Redis. It needs an Upstash Redis database connected to the project
(Vercel → Storage / Marketplace → Upstash Redis), which adds `KV_REST_API_URL` + `KV_REST_API_TOKEN` or
`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`. Both pairs work. The browser keeps working from localStorage and
syncs a few seconds after each change (`site/js/serversync.js`). The server merges what it receives: the newer copy of an attempt
wins, except that merely opening a problem never hides a solve or miss recorded on another device, the more recent
result decides solved / missed, and result histories are combined (`mergeAttempt` in `site/lib/progress.js`, mirrored by
`App.mergeAttempt` in `site/js/core.js`). Stars and notes carry the time they were last changed (`starAt`, `noteAt`), and the
later change wins, so removing a star or erasing a note sticks. Tests are combined. Deleted tests and cleared results are remembered with their time in
`deleted` and applied before merging (`App.mergeDeleted` in `core.js`, `applyDeleted` in `lib/progress.js`), so an old copy on another
device can't bring them back. Saves use a revision check (`site/lib/store.js`), so two devices saving at once can't erase
each other's work. A tab that comes back into view picks up what other devices saved. Settings (theme, level) and an
unfinished Practice session stay per browser. Progress → Reset clears the server copy too.

**Try it locally.** `node dev/server.mjs` serves `site/` on http://127.0.0.1:3000 through the same middleware and API,
with an in-memory Redis that is lost on exit. Set `KV_REST_API_URL`/`KV_REST_API_TOKEN` to
use a real database instead. Opening `site/index.html` as a file, or serving it with a plain static server, still works
with no sign-in and browser-only progress.

- Search engines are asked not to index the site (`X-Robots-Tag: noindex` in `site/vercel.json`, plus
  `site/robots.txt`).
- Links to the local PDF copies are shown only when `index.html` is opened as a file from a full checkout.
  On the web, only the official online PDF links appear.

## Hosted copy

The copy that ran on claude.ai was deleted in December 2026 and is no longer kept up to date (its build leaves out the
History page, for example). `python pipeline/build_hosted.py <out-dir>` packaged `site/` for it:
one page with the CSS, KaTeX and app code inline, plus `data/problems.json`, `data/sol/*.json`, `data/book/*.json` and 34
image packs (`data/img/pN.json`, base64 images), about 128 MB. A single publish is capped at 64 MB, so
republishing takes several calls.

Differences from the local copy:
- Links point to the official online PDFs, since the local PDF copies aren't uploaded.
- Export shows copyable text, because hosted pages can't start downloads.
- When the viewer is signed in to claude.ai, progress syncs to their private storage, so it follows them across devices.

## Rebuilding the data

```bash
pip install -r pipeline/requirements.txt
python pipeline/run_all.py              # downloads (~1,550 PDFs, ~320 MB, polite + cached) and builds
python pipeline/run_all.py --no-fetch   # rebuild from data already downloaded
```

| Step | Script | Output |
|---|---|---|
| HuggingFace datasets | `fetch_datasets.py` | `data/raw/hf/` |
| Crawl official archives | `catalog.py` | `data/work/catalog.json` |
| Download PDFs | `fetch_pdfs.py` | `data/raw/pdf/<contest>/` |
| Download the book's LaTeX source | `fetch_book.py` (`--update` for a newer version) | `data/raw/three_digits/v2/` |
| Merge AIME sources | `ingest_datasets.py` | `data/work/aime.json` |
| Split PDFs into problems | `extract_pdfs.py` | `site/img/**`, `data/work/pdf_problems.json` |
| Draw 6 AIME figures the wiki has only as source | `draw_aime_figures.py` | `site/img/aime/` |
| Coverage report | `qa.py` | console |
| Classify, rate, write site data | `build.py` | `site/data/problems.js`, `site/data/sol/*.js` |
| Handouts + practice sets | `build_handouts.py` | `site/data/handouts.js` |
| Convert the book (figures need `pdflatex`) | `build_book.py` | `site/data/book/*.js`, `site/img/book/*.svg` |

After `build_book.py`, run `node pipeline/check_book.mjs`. It parses every formula with the site's KaTeX and checks links,
figures, headings, and the book's answers against the site's.

**Sources.** AIME text, answers and solutions come from public HuggingFace mirrors of the AoPS Wiki
(zuom/AIME-solutions, di-zhang-fdu/AIME_1983_2024, allenai/aime-2022-2025, MathArena/aime_2025–2026,
plus project-numina/aops for a few gaps). HMMT, PUMaC, CMIMC, BMT and SMT come from the official archives:
hmmt.org, pumac.princeton.edu/archives, cmimc.com/archive, berkeley.mt/archives,
stanfordmathtournament.org, and mathprize.atfoundation.org/experience/past-events. HK Prelim papers come from olimpicos.net/hk-prelim. Omni-MATH
(KbsdJames/Omni-MATH) supplies LaTeX and solutions for HMMT.

**How PDF splitting works.** Problem starts are found as the longest consistent `1., 2., 3., …` run at the
left margin. Numbered instruction lists, answer sheets, sub-lists and page furniture are rejected. Each
problem is cropped (text plus vector diagrams, stitched across page breaks). Answers are read from
`Answer:` lines, boxed values, or answer tables in the official solutions. Scanned or broken PDFs (CMIMC
2021, HK 2007/2008, HMMT 2000) fall back to pixel-based splitting. Papers with unusual numbering (live rounds,
crosswords, early HMMT) have their own label patterns in `LABELS`, and a few crops are set by hand in `MANUAL` or trimmed
in `EDGES`. `SECTIONS` lists the introductions shared by several problems (HMMT team and theme rounds): each of those
problems shows the introduction above its own text.

**How formatting is fixed.** `math_layout.py` reads fractions, radicals and exponents in printed answers back into
LaTeX. `latex_fix.py` repairs broken LaTeX in statements and solutions (lost `$`, cut-off endings, wiki markup).
`corrections.json` holds hand-checked answers, statement fixes and extra figures by problem id. Its answers override
every other source, and `null` means "no answer". Fix a wrong answer there, then run `build.py` and `build_handouts.py`.

## Known limitations

- Problem boundaries were found automatically. A crop can occasionally include a stray header line or miss
  a trailing figure. The original PDF is always one click away.
- About 9% of problems have no extracted answer: mostly proof-style team problems, PUMaC 2007–08 and
  2024 (no published solutions), and old Word-generated HMMT PDFs. About 30 AIME and HMMT solutions are
  still malformed because the source text is damaged.
- On integer answers where both exist, PDF answers matched Omni-MATH's 94% of the time even before
  cleanup. Most mismatches were solution text on the same line, which the build strips.
- Topics and difficulty are estimates (see above).
- Problems are copyrighted by their competitions (MAA, HMMT, PUMaC, CMIMC, BMT, SMT, Advantage Testing Foundation, HKAGE/EDB). The
  archive is for personal study. Don't republish it.
