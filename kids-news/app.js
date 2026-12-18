/* ==========================================================================
   하루 한 장 키즈 신문 · The Kids Daily
   Renders data/issues.json (as window.KIDS_NEWS_DATA from data/issues.js)
   in Korean or easy English, with the day's puzzle renderers.
   No network: everything the page needs travels with it.
   ========================================================================== */
(function () {
  'use strict';

  var LS = { lang: 'kd.v1.lang', issue: 'kd.v1.issue', state: function (k) { return 'kd.v1.' + k; } };
  var CHOICE_MARKS = ['①', '②', '③', '④', '⑤', '⑥'];

  var DATA = null;
  var ISSUE = null;
  var LANG = 'ko';
  var PAGE = '1';
  var TABA = 'tab1';
  var UI = {};
  var sudCache = {};
  var cwCache = {};
  var wsCache = {};
  var quizCache = {};
  var oxCache = {};

  /* ---------- tiny helpers ---------- */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* bilingual value -> string in the current language */
  function T(v) {
    if (v == null) return '';
    if (typeof v === 'object' && !Array.isArray(v) && ('ko' in v || 'en' in v)) {
      return v[LANG] != null ? v[LANG] : (v.ko != null ? v.ko : v.en);
    }
    return String(v);
  }
  /* headline with the key word in the accent colour */
  function emphas(text, word) {
    var t = esc(text), w = esc(word);
    if (!w) return t;
    var i = t.indexOf(w);
    if (i < 0) return t;
    return t.slice(0, i) + '<em class="hl">' + w + '</em>' + t.slice(i + w.length);
  }
  function load(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* view-only */ }
  }
  function sLoad(key, fallback) {
    try { var raw = sessionStorage.getItem(key); return raw ? raw : fallback; } catch (e) { return fallback; }
  }
  function sSave(key, value) {
    try { sessionStorage.setItem(key, value); } catch (e) { /* ignore */ }
  }

  /* ---------- data ---------- */
  function loadData() {
    var isWeb = location.protocol === 'http:' || location.protocol === 'https:';
    if (isWeb) {
      return fetch('data/issues.json?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .catch(function () {
          if (window.KIDS_NEWS_DATA) return window.KIDS_NEWS_DATA;
          throw new Error('no data');
        });
    }
    if (window.KIDS_NEWS_DATA) return Promise.resolve(window.KIDS_NEWS_DATA);
    return fetch('data/issues.json', { cache: 'no-store' }).then(function (r) { return r.json(); });
  }

  function latestIssueNo(data) {
    var list = (data && data.issues) || [];
    return list.length ? list[list.length - 1].no : '';
  }

  function refreshIfNeeded() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    fetch('data/issues.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (next) {
        if (!next || !next.issues || !next.issues.length) return;
        var prevLatest = latestIssueNo(DATA);
        var nextLatest = latestIssueNo(next);
        if (String(prevLatest) !== String(nextLatest) || next.issues.length !== (DATA.issues || []).length) {
          DATA = next;
          sSave('kd.v1.issue', '');
          render();
        }
      })
      .catch(function () { /* ignore offline */ });
  }

  function pickIssue(no) {
    var list = DATA.issues || [];
    for (var i = 0; i < list.length; i++) if (String(list[i].no) === String(no)) return list[i];
    return list[list.length - 1];
  }

  /* ---------- header ---------- */
  function renderChrome() {
    UI = DATA.meta.ui;
    var title = T(DATA.meta.title);
    $('#mastheadTitle').textContent = title;
    $('#tagline').textContent = T(DATA.meta.tagline);
    $('#metaNo').textContent = LANG === 'ko' ? ('제' + ISSUE.no + '호') : ('No. ' + ISSUE.no);
    $('#metaDate').textContent = T(ISSUE.dateLabel);
    $('#metaEdition').textContent = T(ISSUE.edition);

    $('#printBtn').textContent = T(UI.print);
    $('#printHint').textContent = T(UI.printHint);
    $('#issueLabel').textContent = T(UI.issueSelectLabel);

    var tabs = $$('.tab');
    tabs.forEach(function (t) {
      var n = t.getAttribute('data-page');
      t.querySelector('.tab-text').textContent = T(UI.tabs[Number(n) - 1]);
      t.querySelector('.tab-num').textContent = n;
    });

    $$('.lang-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === LANG));
    });

    $('#footLine').textContent = T(UI.footer);
    $('#footNote').textContent = T(UI.footerNote);

    var sel = $('#issueSelect');
    sel.innerHTML = (DATA.issues || []).map(function (it) {
      var label = T(UI.issueOption).replace('{n}', it.no).replace('{date}', T(it.dateLabel));
      return '<option value="' + esc(it.no) + '"' + (it.no === ISSUE.no ? ' selected' : '') + '>' + esc(label) + '</option>';
    }).join('');
    sel.setAttribute('aria-label', T(UI.issueSelectLabel));

    document.title = title + ' · ' + T(ISSUE.dateLabel);
  }

  /* ---------- page 1 ---------- */
  function qaHTML(q) {
    if (!q) return '';
    return '<div class="qa-item"><b>' + esc(T(q.label)) + '</b><p>' + esc(T(q.text)) + '</p></div>';
  }

  function keywordsHTML(a) {
    if (LANG !== 'en' || !a.keywords || !a.keywords.length) return '';
    return '<div class="kw"><b>' + esc(T(UI.keywords)) + '</b><ul>' + a.keywords.map(function (k) {
      return '<li>' + esc(k.en) + ' <em>' + esc(k.ko) + '</em></li>';
    }).join('') + '</ul></div>';
  }

  function leadHTML(a) {
    return '<article class="lead">' +
      '<div class="kicker-row"><span class="chip">' + esc(T(a.kicker)) + '</span>' +
        (a.place ? '<span class="place">' + esc(T(a.place)) + '</span>' : '') + '</div>' +
      '<h2 class="headline">' + emphas(T(a.headline), T(a.emphasis)) + '</h2>' +
      '<p class="deck">' + esc(T(a.deck)) + '</p>' +
      '<div class="lead-body">' +
        '<figure class="lead-fig"><img src="' + esc(ISSUE.assets + a.image) + '" alt="' + esc(T(a.alt)) + '" decoding="async">' +
          (a.caption ? '<figcaption>' + esc(T(a.caption)) + '</figcaption>' : '') + '</figure>' +
        '<div class="lead-text">' + a.body.map(function (p) { return '<p>' + esc(T(p)) + '</p>'; }).join('') + '</div>' +
      '</div>' +
      '<div class="qa">' + qaHTML(a.q1) + qaHTML(a.q2) + '</div>' +
      (a.numbers ? '<ul class="numbers">' + a.numbers.map(function (n) {
        return '<li><b>' + esc(T(n.value)) + '</b><span>' + esc(T(n.label)) + '</span></li>';
      }).join('') + '</ul>' : '') +
      keywordsHTML(a) +
      '<p class="sources"><span class="src-label">' + esc(T(UI.sources)) + '</span>' + esc(T(a.sources)) + '</p>' +
    '</article>';
  }

  function shortHTML(a) {
    return '<article class="short-card">' +
      '<div class="head-area">' +
        '<div class="kicker-row"><span class="chip">' + esc(T(a.kicker)) + '</span></div>' +
        '<h3 class="headline">' + emphas(T(a.headline), T(a.emphasis)) + '</h3>' +
        '<p class="deck">' + esc(T(a.deck)) + '</p>' +
      '</div>' +
      '<figure class="short-fig"><img src="' + esc(ISSUE.assets + a.image) + '" alt="' + esc(T(a.alt)) + '" loading="eager" decoding="async"></figure>' +
      '<div class="body">' + a.body.map(function (p) { return '<p>' + esc(T(p)) + '</p>'; }).join('') + '</div>' +
      '<div class="qa">' + qaHTML(a.q1) + qaHTML(a.q2) + '</div>' +
      keywordsHTML(a) +
      '<p class="sources"><span class="src-label">' + esc(T(UI.sources)) + '</span>' + esc(T(a.sources)) + '</p>' +
    '</article>';
  }

  function idiomHTML(d) {
    return '<section class="box idiom">' +
      '<h3 class="box-title">' + esc(T(d.title)) + '</h3>' +
      '<div class="idiom-word">' + esc(T(d.word)) + '</div>' +
      '<div class="idiom-read">' + esc(T(d.reading)) + '</div>' +
      '<p class="idiom-mean">' + esc(T(d.meaning)) + '</p>' +
      '<p class="idiom-ex">' + esc(T(d.example)) + '</p>' +
    '</section>';
  }

  function onelineHTML(d) {
    var attr = '<p class="attr">' + esc(T(UI.weatherSource)) + ': ' +
      '<a href="https://developer.apple.com/weatherkit/data-source-attribution/" target="_blank" rel="noopener">Apple Weather</a> · ' +
      '<a href="https://www.airkorea.or.kr/" target="_blank" rel="noopener">AirKorea</a> — ' + esc(T(UI.observed)) + '</p>';
    return '<section class="box oneline-wrap">' +
      '<h3 class="box-title">' + esc(T(d.title)) + '</h3>' +
      '<ul class="oneline">' + d.items.map(function (it) {
        return '<li><span class="ic" aria-hidden="true">' + esc(it.icon) + '</span>' +
          '<span><span class="lb">' + esc(T(it.label)) + '</span>' + esc(T(it.text)) + '</span></li>';
      }).join('') + '</ul>' + attr +
    '</section>';
  }

  function wordsHTML(d) {
    return '<section class="box words">' +
      '<h3 class="box-title">' + esc(T(d.title)) + '</h3>' +
      (d.sub ? '<p class="box-sub">' + esc(T(d.sub)) + '</p>' : '') +
      '<ul>' + d.items.map(function (w) {
        return '<li><div class="w"><b>' + esc(T(w.word)) + '</b>' +
          (w.hanja ? '<span class="han">' + esc(w.hanja) + '</span>' : '') +
          (LANG === 'en' || !w.word || !w.word.en ? '' : '<span class="en">' + esc(w.word.en) + '</span>') +
          '</div>' +
          (w.hanjaDetail && LANG === 'ko' ? '<div class="han-detail">' + esc(w.hanjaDetail) + '</div>' : '') +
          '<p>' + esc(T(w.meaning)) + '</p></li>';
      }).join('') + '</ul>' +
    '</section>';
  }

  function tabName(i) { var s = T(UI.tabs[i]); var parts = s.split('·'); return (parts[1] || parts[0]).trim(); }

  function renderPage1() {
    var p = ISSUE.p1;
    var html = '';
    html += '<div class="sheet-head"><b>' + esc(T(UI.page1Label)) + '</b><span>' + esc(tabName(0)) + '</span><span>' + esc(T(ISSUE.dateLabel)) + '</span></div>';
    html += leadHTML(p.lead);
    html += '<div class="short-head"><h3>' + esc(T(UI.shortNews)) + '</h3><span>' + esc(T(UI.shortNewsSub)) + '</span></div>';
    html += '<div class="shorts">' + p.shorts.map(shortHTML).join('') + '</div>';
    html += '<div class="strip">' + idiomHTML(p.idiom) + onelineHTML(p.oneline) + wordsHTML(p.words) + '</div>';
    $('#page1').innerHTML = html;
  }

  /* ---------- page 2 ---------- */
  function reflectKey() { return 'i' + ISSUE.no + '.reflect'; }
  function reflectionHTML(d) {
    d = d || {};
    var title = (d.title && (!d.title.ko || d.title.ko.indexOf('색칠') === -1))
      ? T(d.title)
      : (LANG === 'ko' ? '✍️ 오늘의 생각 기록' : '✍️ Thought Note');
    var guide = d.prompt
      ? T(d.prompt)
      : (LANG === 'ko'
        ? '오늘 신문에서 가장 기억에 남는 기사를 골라, 왜 인상 깊었는지 내 생각과 느낀 점을 써 보세요.'
        : 'Pick the article that stayed with you most today and write your thoughts and feelings.');
    var saved = load(reflectKey(), '');
    var placeholder = LANG === 'ko' ? '여기에 내 생각과 느낀 점을 자유롭게 써 보세요...' : 'Write your thoughts here...';
    var articleLabel = LANG === 'ko' ? '기억에 남는 기사: ' : 'Favorite article: ';
    var lines = '<div class="reflect-lines" aria-hidden="true">' +
      '<div class="reflect-line"><span>' + esc(articleLabel) + '</span></div>' +
      '<div class="reflect-line"></div><div class="reflect-line"></div><div class="reflect-line"></div><div class="reflect-line"></div><div class="reflect-line"></div>' +
    '</div>';
    return '<aside class="reflect">' +
      '<h3 class="box-title">' + esc(title) + '</h3>' +
      '<p class="reflect-guide">' + esc(guide) + '</p>' +
      '<textarea class="reflect-input" data-act="reflect" rows="5" placeholder="' + esc(placeholder) + '">' + esc(saved) + '</textarea>' +
      lines +
    '</aside>';
  }

  /* --- sudoku --- */
  function sudKey(i) { return 'i' + ISSUE.no + '.sudoku' + i; }
  function sudState(i, p) {
    if (!sudCache[i]) {
      var base = { cells: p.givens.reduce(function (a, r) { return a.concat(r); }, []), sel: null, revealed: false };
      var saved = load(sudKey(i), null);
      if (saved && saved.cells && saved.cells.length === 16) { base.cells = saved.cells.slice(); base.revealed = !!saved.revealed; }
      sudCache[i] = base;
    }
    return sudCache[i];
  }
  function sudConflicts(cells) {
    var bad = {};
    function check(ids) {
      var seen = {};
      ids.forEach(function (k) {
        var v = cells[k];
        if (!v) return;
        if (seen[v] !== undefined) { bad[k] = 1; bad[seen[v]] = 1; }
        else seen[v] = k;
      });
    }
    [0, 1, 2, 3].forEach(function (r) { check([0, 1, 2, 3].map(function (c) { return r * 4 + c; })); });
    [0, 1, 2, 3].forEach(function (c) { check([0, 1, 2, 3].map(function (r) { return r * 4 + c; })); });
    [[0, 0], [0, 2], [2, 0], [2, 2]].forEach(function (o) {
      var ids = [];
      for (var r = 0; r < 2; r++) for (var c = 0; c < 2; c++) ids.push((o[0] + r) * 4 + (o[1] + c));
      check(ids);
    });
    return bad;
  }
  function sudokuHTML(p, i) {
    var st = sudState(i, p);
    var cells = '';
    for (var r = 0; r < 4; r++) {
      for (var c = 0; c < 4; c++) {
        var given = p.givens[r][c] !== 0;
        cells += '<button type="button" class="scell' + (given ? ' given' : '') + '" data-r="' + r + '" data-c="' + c + '"' +
          ' aria-label="' + (LANG === 'ko' ? (r + 1) + '행 ' + (c + 1) + '열' : 'row ' + (r + 1) + ' column ' + (c + 1)) + '"' +
          ' data-act="sudoku-cell">' + (given ? p.givens[r][c] : '') + '</button>';
      }
    }
    return '<section class="puzzle puzzle-sudoku" data-i="' + i + '">' +
      '<h3>' + esc(T(p.title)) + '</h3>' +
      '<p class="rules">' + esc(T(p.rules)) + '</p>' +
      '<div class="sudoku"><div class="sgrid" role="group" aria-label="' + esc(T(p.title)) + '">' + cells + '</div>' +
        '<div class="pad">' +
          [1, 2, 3, 4].map(function (n) { return '<button type="button" data-act="sudoku-num" data-n="' + n + '">' + n + '</button>'; }).join('') +
          '<button type="button" class="clear" data-act="sudoku-num" data-n="0">' + esc(T(UI.clear)) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="puzzle-actions">' +
        '<button type="button" class="btn-sm" data-act="sudoku-reveal">' + esc(T(UI.showAnswer)) + '</button>' +
        '<button type="button" class="btn-sm" data-act="sudoku-reset">' + esc(T(UI.reset)) + '</button>' +
        '<span class="msg" role="status"></span>' +
      '</div>' +
    '</section>';
  }
  function paintSudoku(sec, p, i) {
    var st = sudState(i, p);
    var bad = sudConflicts(st.cells);
    var full = st.cells.every(function (v) { return v > 0; });
    $$('.scell', sec).forEach(function (btn) {
      var r = +btn.getAttribute('data-r'), c = +btn.getAttribute('data-c'), k = r * 4 + c;
      var given = p.givens[r][c] !== 0;
      var v = given ? p.givens[r][c] : st.cells[k];
      btn.textContent = v ? String(v) : '';
      btn.classList.toggle('given', given);
      btn.classList.toggle('bad', !given && !!bad[k]);
      btn.classList.toggle('revealed', !given && st.revealed);
      btn.classList.toggle('sel', !!st.sel && st.sel[0] === r && st.sel[1] === c);
    });
    var msg = $('.msg', sec);
    if (msg) {
      if (st.revealed) msg.textContent = LANG === 'ko' ? '정답을 채웠어요.' : 'Answers are filled in.';
      else if (full && Object.keys(bad).length === 0) msg.textContent = LANG === 'ko' ? '🎉 완성! 규칙을 모두 지켰어요.' : '🎉 Solved! Every rule is kept.';
      else if (Object.keys(bad).length) msg.textContent = LANG === 'ko' ? '겹치는 숫자가 있어요.' : 'Some numbers repeat.';
      else msg.textContent = '';
    }
  }
  function sudSet(sec, p, i, r, c, v) {
    var st = sudState(i, p);
    if (p.givens[r][c] !== 0) return;
    st.cells[r * 4 + c] = v;
    st.revealed = st.revealed && v > 0;
    save(sudKey(i), { cells: st.cells, revealed: st.revealed });
    paintSudoku(sec, p, i);
  }

  /* --- crossword --- */
  function cwKey(i) { return 'i' + ISSUE.no + '.crossword' + i; }
  function chairClue(entry) { return T(entry.clue); }
  function crosswordGrid(p) {
    var rows = p.rows, cols = p.cols;
    var map = {};
    var blocks = p.blocks || null;
    (p.entries || []).forEach(function (e) {
      var chars = Array.from(T(e.answer) || e.answer || '');
      e._len = chars.length;
      for (var k = 0; k < chars.length; k++) {
        var r = e.row + (e.dir === 'down' ? k : 0);
        var c = e.col + (e.dir === 'across' ? k : 0);
        map[r + '-' + c] = { ch: chars[k], no: k === 0 ? e.no : null };
      }
    });
    var out = [];
    for (var r = 0; r < rows; r++) {
      out.push([]);
      for (var c = 0; c < cols; c++) {
        var block = blocks ? !!blocks[r][c] : !map[r + '-' + c];
        out[r].push(block ? { block: true } : (map[r + '-' + c] || { ch: '', no: null }));
      }
    }
    return out;
  }
  function crosswordHTML(p, i) {
    var g = crosswordGrid(p);
    var saved = load(cwKey(i), { vals: {} });
    cwCache[i] = { grid: g, vals: saved.vals || {} };
    var html = '<div class="cw"><div class="cw-grid" style="grid-template-columns:repeat(' + p.cols + ',1fr)">';
    g.forEach(function (row, r) {
      row.forEach(function (cell, c) {
        if (cell.block) { html += '<div class="cw-cell block"></div>'; return; }
        var v = cwCache[i].vals[r + '-' + c] || '';
        html += '<div class="cw-cell" data-r="' + r + '" data-c="' + c + '">' +
          (cell.no ? '<span class="no">' + cell.no + '</span>' : '') +
          '<input type="text" maxlength="1" inputmode="text" data-act="cw-input" data-r="' + r + '" data-c="' + c + '" value="' + esc(v) + '" aria-label="' + r + ',' + c + '"></div>';
      });
    });
    html += '</div>';
    html += '<div class="cw-clues">' + ['across', 'down'].map(function (dir) {
      var list = (p.entries || []).filter(function (e) { return e.dir === dir; });
      if (!list.length) return '';
      return '<div><h4>' + (dir === 'across' ? (LANG === 'ko' ? '가로' : 'Across') : (LANG === 'ko' ? '세로' : 'Down')) + '</h4><ul>' +
        list.map(function (e) {
          var num = e.no ? e.no + '. ' : '';
          var hint = e.hint ? ' (' + T(e.hint) + ')' : '';
          return '<li data-entry="' + e.no + '-' + e.dir + '"><b>' + num + '</b>' + esc(chairClue(e)) + esc(hint) + '</li>';
        }).join('') + '</ul></div>';
    }).join('') + '</div></div>';

    return '<section class="puzzle puzzle-crossword" data-i="' + i + '">' +
      '<h3>' + esc(T(p.title)) + '</h3>' +
      (p.rules ? '<p class="rules">' + esc(T(p.rules)) + '</p>' : '') +
      html +
      '<div class="puzzle-actions">' +
        '<button type="button" class="btn-sm" data-act="cw-check">' + esc(T(UI.check)) + '</button>' +
        '<button type="button" class="btn-sm" data-act="cw-reveal">' + esc(T(UI.showAnswer)) + '</button>' +
        '<button type="button" class="btn-sm" data-act="cw-reset">' + esc(T(UI.reset)) + '</button>' +
        '<span class="msg" role="status"></span>' +
      '</div>' +
    '</section>';
  }
  function cwCheck(sec, p, i, reveal) {
    var cw = cwCache[i];
    var ok = 0, total = 0;
    $$('.cw-cell', sec).forEach(function (cell) {
      var inp = $('input', cell);
      if (!inp) return;
      var r = cell.getAttribute('data-r'), c = cell.getAttribute('data-c');
      var want = cw.grid[r][c].ch;
      total++;
      if (reveal) {
        inp.value = want; cw.vals[r + '-' + c] = want; cell.classList.remove('wrong'); ok++;
      } else if (inp.value === want) { cell.classList.remove('wrong'); ok++; }
      else if (inp.value) { cell.classList.add('wrong'); }
    });
    if (reveal) save(cwKey(i), { vals: cw.vals });
    var msg = $('.msg', sec);
    if (msg) msg.textContent = reveal ? (LANG === 'ko' ? '정답을 채웠어요.' : 'Answers are filled in.') :
      (ok === total ? (LANG === 'ko' ? '🎉 모두 맞았어요!' : '🎉 All correct!') : (LANG === 'ko' ? ok + '/' + total + '칸 맞았어요.' : ok + '/' + total + ' letters right.'));
  }

  /* --- word search --- */
  function wsKey(i) { return 'i' + ISSUE.no + '.wordsearch' + i; }
  function wsFind(grid, word) {
    var rows = grid.length, cols = grid[0].length, chars = Array.from(word);
    var dirs = [[0, 1], [1, 0], [1, 1], [1, -1], [0, -1], [-1, 0], [-1, -1], [-1, 1]];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        for (var d = 0; d < dirs.length; d++) {
          var path = [], ok = true;
          for (var k = 0; k < chars.length; k++) {
            var rr = r + dirs[d][0] * k, cc = c + dirs[d][1] * k;
            if (rr < 0 || cc < 0 || rr >= rows || cc >= cols || grid[rr][cc] !== chars[k]) { ok = false; break; }
            path.push(rr + '-' + cc);
          }
          if (ok) return path;
        }
      }
    }
    return null;
  }
  function wordsearchHTML(p, i) {
    var grid = (p.grid || []).map(function (row) { return Array.from(String(row)); });
    var saved = load(wsKey(i), { sel: [], found: [] });
    wsCache[i] = { grid: grid, sel: (saved.sel || []).slice(), found: (saved.found || []).slice(), paths: {} };
    (p.words || []).forEach(function (w, wi) {
      wsCache[i].paths[wi] = wsFind(grid, typeof w === 'string' ? w : w.word);
    });
    var cells = '';
    grid.forEach(function (row, r) {
      row.forEach(function (ch, c) {
        cells += '<button type="button" class="ws-cell" data-act="ws-cell" data-r="' + r + '" data-c="' + c + '">' + esc(ch) + '</button>';
      });
    });
    var words = (p.words || []).map(function (w, wi) {
      var word = typeof w === 'string' ? w : w.word;
      var clue = typeof w === 'string' ? '' : T(w.clue);
      return '<li data-w="' + wi + '">' + esc(word) + (clue ? '<em>' + esc(clue) + '</em>' : '') + '</li>';
    }).join('');
    return '<section class="puzzle puzzle-wordsearch" data-i="' + i + '">' +
      '<h3>' + esc(T(p.title)) + '</h3>' +
      (p.rules ? '<p class="rules">' + esc(T(p.rules)) + '</p>' : '') +
      '<div class="ws"><div class="ws-grid" style="grid-template-columns:repeat(' + (grid[0] || []).length + ',1fr)">' + cells + '</div>' +
        '<ul class="ws-words">' + words + '</ul></div>' +
      '<div class="puzzle-actions">' +
        '<button type="button" class="btn-sm" data-act="ws-reveal">' + esc(T(UI.showAnswer)) + '</button>' +
        '<button type="button" class="btn-sm" data-act="ws-reset">' + esc(T(UI.reset)) + '</button>' +
        '<span class="msg" role="status"></span>' +
      '</div>' +
    '</section>';
  }
  function paintWordsearch(sec, p, i) {
    var st = wsCache[i];
    var selMap = {};
    st.sel.forEach(function (k) { selMap[k] = 1; });
    var foundMap = {};
    st.found.forEach(function (wi) { foundMap[wi] = 1; });
    $$('.ws-cell', sec).forEach(function (btn) {
      var k = btn.getAttribute('data-r') + '-' + btn.getAttribute('data-c');
      var isFound = false;
      Object.keys(foundMap).forEach(function (wi) {
        var path = st.paths[wi];
        if (path && path.indexOf(k) >= 0) isFound = true;
      });
      btn.classList.toggle('on', !!selMap[k] && !isFound);
      btn.classList.toggle('found', isFound);
    });
    $$('.ws-words li', sec).forEach(function (li) {
      li.classList.toggle('done', !!foundMap[li.getAttribute('data-w')]);
    });
    var msg = $('.msg', sec);
    if (msg) {
      var total = ($('.ws-words', sec) || { children: [] }).children.length;
      msg.textContent = st.found.length >= total && total ? (LANG === 'ko' ? '🎉 단어를 모두 찾았어요!' : '🎉 You found every word!') : '';
    }
  }

  /* --- quizzes --- */
  function quizKey(i) { return 'i' + ISSUE.no + '.quiz' + i; }
  function quizHTML(p, i) {
    quizCache[i] = { picked: load(quizKey(i), {}).picked || {} };
    var items = (p.items || []).map(function (it, ii) {
      var choices = (it.choices || []).map(function (ch, ci) {
        return '<button type="button" class="quiz-choice" data-act="quiz-pick" data-item="' + ii + '" data-choice="' + ci + '">' +
          '<span class="n">' + (CHOICE_MARKS[ci] || (ci + 1)) + '</span><span>' + esc(T(ch)) + '</span></button>';
      }).join('');
      return '<div class="quiz-item" data-item="' + ii + '">' +
        (it.tag ? '<span class="quiz-tag">' + esc(T(it.tag)) + '</span>' : '') +
        '<p class="quiz-q">' + esc(T(it.q)) + '</p>' +
        '<div class="quiz-choices">' + choices + '</div>' +
        '<div class="quiz-explain" hidden><b>' + esc(T(UI.explain)) + '</b><span>' + esc(T(it.explain)) + '</span></div>' +
      '</div>';
    }).join('');
    return '<section class="puzzle puzzle-quiz" data-i="' + i + '">' +
      '<h3>' + esc(T(p.title)) + '</h3>' +
      (p.intro ? '<p class="rules">' + esc(T(p.intro)) + '</p>' : '') +
      items +
      '<div class="puzzle-actions"><button type="button" class="btn-sm" data-act="quiz-reset">' + esc(T(UI.reset)) + '</button></div>' +
    '</section>';
  }
  function paintQuiz(sec, p, i) {
    var st = quizCache[i];
    $$('.quiz-item', sec).forEach(function (box) {
      var ii = +box.getAttribute('data-item');
      var it = p.items[ii];
      var picked = st.picked[ii];
      $$('.quiz-choice', box).forEach(function (btn) {
        var ci = +btn.getAttribute('data-choice');
        btn.classList.toggle('sel', picked === ci);
        btn.classList.toggle('right', picked !== undefined && picked !== null && ci === it.answer);
        btn.classList.toggle('wrong', picked === ci && ci !== it.answer);
      });
      var ex = $('.quiz-explain', box);
      if (ex) ex.hidden = !(picked !== undefined && picked !== null);
    });
  }

  function personalityHTML(p, i) {
    quizCache[i] = { picked: load(quizKey(i), {}).picked || {} };
    var items = (p.items || []).map(function (it, ii) {
      var choices = (it.choices || []).map(function (ch, ci) {
        return '<button type="button" class="quiz-choice" data-act="pq-pick" data-item="' + ii + '" data-choice="' + ci + '">' +
          '<span class="n">' + (CHOICE_MARKS[ci] || (ci + 1)) + '</span><span>' + esc(T(ch.text)) + '</span></button>';
      }).join('');
      return '<div class="quiz-item" data-item="' + ii + '"><p class="quiz-q">' + esc(T(it.q)) + '</p>' +
        '<div class="quiz-choices">' + choices + '</div></div>';
    }).join('');
    return '<section class="puzzle puzzle-personality" data-i="' + i + '">' +
      '<h3>' + esc(T(p.title)) + '</h3>' +
      (p.intro ? '<p class="rules">' + esc(T(p.intro)) + '</p>' : '') +
      items + '<div class="quiz-explain" hidden></div>' +
      '<div class="puzzle-actions"><button type="button" class="btn-sm" data-act="quiz-reset">' + esc(T(UI.reset)) + '</button></div>' +
    '</section>';
  }
  function paintPersonality(sec, p, i) {
    var st = quizCache[i];
    var tally = {};
    var answered = 0;
    $$('.quiz-item', sec).forEach(function (box) {
      var ii = +box.getAttribute('data-item');
      var picked = st.picked[ii];
      $$('.quiz-choice', box).forEach(function (btn) {
        btn.classList.toggle('sel', picked === +btn.getAttribute('data-choice'));
      });
      if (picked !== undefined && picked !== null) {
        answered++;
        var ch = p.items[ii].choices[picked];
        if (ch && ch.trait) tally[ch.trait] = (tally[ch.trait] || 0) + 1;
      }
    });
    var out = $('.quiz-explain', sec);
    if (!out) return;
    if (answered < p.items.length) { out.hidden = true; return; }
    var best = Object.keys(tally).sort(function (a, b) { return tally[b] - tally[a]; })[0];
    var res = (p.results || []).filter(function (r) { return r.trait === best; })[0];
    out.hidden = false;
    out.innerHTML = '<b>' + esc(res ? T(res.title) : (LANG === 'ko' ? '나의 성향' : 'Your type')) + '</b><span>' + esc(res ? T(res.text) : '') + '</span>';
  }

  /* --- OX --- */
  function oxKey() { return 'i' + ISSUE.no + '.ox'; }
  function oxHTML(d) {
    oxCache = { picks: load(oxKey(), {}).picks || {} };
    var items = d.items.map(function (it, i) {
      return '<li class="ox-item" data-item="' + i + '">' +
        '<div class="ox-q"><span class="num">' + (i + 1) + '</span><span>' + esc(T(it.q)) + '</span></div>' +
        '<div class="ox-opts">' +
          '<button type="button" class="ox-opt" data-act="ox" data-item="' + i + '" data-v="1" aria-label="O">O</button>' +
          '<button type="button" class="ox-opt" data-act="ox" data-item="' + i + '" data-v="0" aria-label="X">X</button>' +
          '<span class="ox-mark" role="status"></span>' +
        '</div>' +
        '<p class="ox-why" hidden>' + esc(T(it.why)) + '</p>' +
      '</li>';
    }).join('');
    return '<section class="puzzle ox">' +
      '<h3>' + esc(T(d.title)) + '</h3>' +
      (d.intro ? '<p class="rules">' + esc(T(d.intro)) + '</p>' : '') +
      '<ul class="ox-list">' + items + '</ul>' +
      '<div class="puzzle-actions"><button type="button" class="btn-sm" data-act="ox-reset">' + esc(T(UI.reset)) + '</button></div>' +
    '</section>';
  }
  function paintOX(sec, d) {
    $$('.ox-item', sec).forEach(function (li) {
      var i = +li.getAttribute('data-item');
      var it = d.items[i];
      var picked = oxCache.picks[i];
      $$('.ox-opt', li).forEach(function (btn) {
        var v = btn.getAttribute('data-v') === '1';
        btn.classList.toggle('right', (picked !== undefined && picked !== null) && v === it.a);
        btn.classList.toggle('wrong', (picked !== undefined && picked !== null) && v === picked && v !== it.a);
      });
      var mark = $('.ox-mark', li);
      if (mark) {
        if (picked === undefined || picked === null) mark.textContent = '';
        else mark.textContent = (picked === it.a) ? '⭕ ' + T(UI.right) : '❌ ' + T(UI.wrong);
      }
      var why = $('.ox-why', li);
      if (why) why.hidden = !(picked !== undefined && picked !== null);
    });
  }

  /* --- thinking --- */
  function thinkingHTML(d) {
    return '<section class="puzzle thinking">' +
      '<h3>' + esc(T(d.title)) + '</h3>' +
      '<ul class="think-q">' + d.questions.map(function (q) { return '<li><span>' + esc(T(q)) + '</span></li>'; }).join('') + '</ul>' +
      '<div class="think-box"><b>' + esc(T(d.body.title)) + '</b><p>' + esc(T(d.body.text)) + '</p></div>' +
      '<div class="think-box"><b>' + esc(T(d.speak.title)) + '</b><p>' + esc(T(d.speak.text)) + '</p></div>' +
      '<p class="think-msg">' + esc(T(d.message)) + '</p>' +
    '</section>';
  }

  /* --- tracing --- */
  function tracingHTML(d) {
    var koWord = T(d.word);
    var enWord = d.english || koWord;
    var rows = [0, 1, 2].map(function () {
      return '<div class="trace-row"><div class="trace-cell">' + esc(enWord) + '</div></div>';
    }).join('');
    return '<section class="puzzle tracing">' +
      '<h3>' + esc(T(d.title)) + '</h3>' +
      '<div class="trace-word"><span class="hw">' + esc(enWord) + '</span><span class="en">' + esc(koWord) + '</span>' + (d.hanja ? '<span class="hj">' + esc(d.hanja) + '</span>' : '') + '</div>' +
      '<p class="trace-hint">' + esc(T(d.meaning)) + ' · ' + esc(T(UI.trace)) + '</p>' +
      '<div class="trace-rows">' + rows + '</div>' +
    '</section>';
  }

  function puzzleHTML(p, i) {
    switch (p.type) {
      case 'sudoku4': return sudokuHTML(p, i);
      case 'crossword': return crosswordHTML(p, i);
      case 'wordsearch': return wordsearchHTML(p, i);
      case 'thinking_quiz':
      case 'english_quiz': return quizHTML(p, i);
      case 'personality_quiz': return personalityHTML(p, i);
      default: return '<section class="puzzle"><h3>' + esc(T(p.title) || p.type) + '</h3>' +
        (p.rules ? '<p class="rules">' + esc(T(p.rules)) + '</p>' : '') + '</section>';
    }
  }

  function renderPage2() {
    var p = ISSUE.p2;
    var c = p.curiosity;
    var html = '';
    html += '<div class="sheet-head"><b>' + esc(T(UI.page2Label)) + '</b><span>' + esc(tabName(1)) + '</span><span>' + esc(T(ISSUE.dateLabel)) + '</span></div>';
    html += '<div class="p2-grid"><div class="p2-col p2-left">';
    html += '<article class="curiosity">' +
      '<div class="kicker-row"><span class="chip">' + esc(T(c.kicker)) + '</span>' +
        (c.place ? '<span class="place">' + esc(T(c.place)) + '</span>' : '') + '</div>' +
      '<h2 class="headline">' + emphas(T(c.headline), T(c.emphasis)) + '</h2>' +
      '<p class="deck">' + esc(T(c.deck)) + '</p>' +
      '<div class="lead-body"><figure class="lead-fig"><img src="' + esc(ISSUE.assets + c.image) + '" alt="' + esc(T(c.alt)) + '" loading="eager" decoding="async">' +
        (c.caption ? '<figcaption>' + esc(T(c.caption)) + '</figcaption>' : '') + '</figure>' +
        '<div class="lead-text">' + c.body.map(function (t) { return '<p>' + esc(T(t)) + '</p>'; }).join('') + '</div></div>' +
      '<div class="qa">' + qaHTML(c.q1) + qaHTML(c.q2) + '</div>' +
      (c.summary ? '<p class="summary"><b>' + esc(T(UI.summary)) + '</b>' + esc(T(c.summary)) + '</p>' : '') +
      keywordsHTML(c) +
      '<p class="sources"><span class="src-label">' + esc(T(UI.sources)) + '</span>' + esc(T(c.sources)) + '</p>' +
    '</article>';
    html += reflectionHTML(p.reflection || p.coloring);
    html += tracingHTML(p.tracing);
    var pzs = p.puzzles || [];
    if (pzs.length > 0) html += puzzleHTML(pzs[0], 0);
    html += '</div><div class="p2-col p2-right">';
    if (pzs.length > 1) {
      html += pzs.slice(1).map(function (pz, idx) { return puzzleHTML(pz, idx + 1); }).join('');
    }
    html += oxHTML(p.ox);
    html += thinkingHTML(p.thinking);
    html += '</div></div>';
    $('#page2').innerHTML = html;

    (p.puzzles || []).forEach(function (pz, i) {
      var sec = $('#page2 .puzzle[data-i="' + i + '"]');
      if (!sec) return;
      if (pz.type === 'sudoku4') paintSudoku(sec, pz, i);
      if (pz.type === 'wordsearch') paintWordsearch(sec, pz, i);
      if (pz.type === 'thinking_quiz' || pz.type === 'english_quiz') paintQuiz(sec, pz, i);
      if (pz.type === 'personality_quiz') paintPersonality(sec, pz, i);
    });
    paintOX($('#page2 .ox'), p.ox);
  }

  /* ---------- render ---------- */
  function render() {
    var chosen = sLoad('kd.v1.issue', '');
    ISSUE = pickIssue(chosen || latestIssueNo(DATA));
    document.documentElement.lang = LANG === 'ko' ? 'ko' : 'en';
    renderChrome();
    sudCache = {}; cwCache = {}; wsCache = {}; quizCache = {};
    renderPage1();
    renderPage2();
    showPage(PAGE, true);
  }

  function showPage(page, silent) {
    PAGE = String(page);
    var p1 = $('#page1'), p2 = $('#page2');
    var t1 = $('#tab1'), t2 = $('#tab2');
    var one = PAGE === '1';
    p1.hidden = !one;
    p2.hidden = one;
    t1.setAttribute('aria-selected', String(one));
    t2.setAttribute('aria-selected', String(!one));
    t1.tabIndex = one ? 0 : -1;
    t2.tabIndex = one ? -1 : 0;
    if (!silent) sSave('kd.v1.tab', PAGE);
    if (!silent && window.scrollY > 200) {
      var top = $('.tabs-wrap').getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top - 2, behavior: 'smooth' });
    }
  }

  /* ---------- events ---------- */
  function sectionPuzzleIndex(sec) { return +sec.getAttribute('data-i'); }

  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-act]');
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    var sec = btn.closest('[data-i]');
    var i = sec ? sectionPuzzleIndex(sec) : 0;

    if (act === 'sudoku-cell') {
      var p = ISSUE.p2.puzzles[i];
      var st = sudState(i, p);
      var r = +btn.getAttribute('data-r'), c = +btn.getAttribute('data-c');
      if (p.givens[r][c] !== 0) { st.sel = null; } else { st.sel = [r, c]; }
      paintSudoku(sec, p, i);
      return;
    }
    if (act === 'sudoku-num') {
      var p2 = ISSUE.p2.puzzles[i];
      var st2 = sudState(i, p2);
      if (!st2.sel) return;
      var n = +btn.getAttribute('data-n');
      sudSet(sec, p2, i, st2.sel[0], st2.sel[1], n);
      return;
    }
    if (act === 'sudoku-reveal') {
      var pr = ISSUE.p2.puzzles[i];
      var sr = sudState(i, pr);
      for (var rr = 0; rr < 4; rr++) for (var cc = 0; cc < 4; cc++) if (pr.givens[rr][cc] === 0) sr.cells[rr * 4 + cc] = pr.solution[rr][cc];
      sr.revealed = true;
      save(sudKey(i), { cells: sr.cells, revealed: true });
      paintSudoku(sec, pr, i);
      return;
    }
    if (act === 'sudoku-reset') {
      var ps = ISSUE.p2.puzzles[i];
      var ss = sudState(i, ps);
      ss.cells = ps.givens.reduce(function (a, row) { return a.concat(row); }, []);
      ss.sel = null; ss.revealed = false;
      save(sudKey(i), { cells: ss.cells, revealed: false });
      paintSudoku(sec, ps, i);
      return;
    }
    if (act === 'cw-check' || act === 'cw-reveal') { cwCheck(sec, ISSUE.p2.puzzles[i], i, act === 'cw-reveal'); return; }
    if (act === 'cw-reset') {
      cwCache[i].vals = {};
      save(cwKey(i), { vals: {} });
      $$('.cw-cell input', sec).forEach(function (inp) { inp.value = ''; inp.parentNode.classList.remove('wrong'); });
      var m = $('.msg', sec); if (m) m.textContent = '';
      return;
    }
    if (act === 'ws-cell') {
      var pws = ISSUE.p2.puzzles[i];
      var ws = wsCache[i];
      var k = btn.getAttribute('data-r') + '-' + btn.getAttribute('data-c');
      var at = ws.sel.indexOf(k);
      if (at >= 0) ws.sel.splice(at, 1); else ws.sel.push(k);
      // a complete word?
      Object.keys(ws.paths).forEach(function (wi) {
        var path = ws.paths[wi];
        if (!path || ws.found.indexOf(+wi) >= 0) return;
        var hit = path.every(function (cell) { return ws.sel.indexOf(cell) >= 0; });
        if (hit && ws.sel.length === path.length) ws.found.push(+wi);
      });
      save(wsKey(i), { sel: ws.sel, found: ws.found });
      paintWordsearch(sec, pws, i);
      return;
    }
    if (act === 'ws-reveal') {
      var pw = ISSUE.p2.puzzles[i];
      var wst = wsCache[i];
      Object.keys(wst.paths).forEach(function (wi) { if (wst.paths[wi] && wst.found.indexOf(+wi) < 0) wst.found.push(+wi); });
      save(wsKey(i), { sel: wst.sel, found: wst.found });
      paintWordsearch(sec, pw, i);
      return;
    }
    if (act === 'ws-reset') {
      var pwr = ISSUE.p2.puzzles[i];
      wsCache[i].sel = []; wsCache[i].found = [];
      save(wsKey(i), { sel: [], found: [] });
      paintWordsearch(sec, pwr, i);
      return;
    }
    if (act === 'quiz-pick') {
      var pq = ISSUE.p2.puzzles[i];
      var ii = +btn.getAttribute('data-item'), ci = +btn.getAttribute('data-choice');
      quizCache[i].picked[ii] = ci;
      save(quizKey(i), { picked: quizCache[i].picked });
      paintQuiz(sec, pq, i);
      return;
    }
    if (act === 'pq-pick') {
      var pp = ISSUE.p2.puzzles[i];
      var jj = +btn.getAttribute('data-item'), cj = +btn.getAttribute('data-choice');
      quizCache[i].picked[jj] = cj;
      save(quizKey(i), { picked: quizCache[i].picked });
      paintPersonality(sec, pp, i);
      return;
    }
    if (act === 'quiz-reset') {
      var pz = ISSUE.p2.puzzles[i];
      quizCache[i].picked = {};
      save(quizKey(i), { picked: {} });
      if (pz.type === 'personality_quiz') paintPersonality(sec, pz, i); else paintQuiz(sec, pz, i);
      return;
    }
    if (act === 'ox') {
      var oi = +btn.getAttribute('data-item');
      oxCache.picks[oi] = btn.getAttribute('data-v') === '1';
      save(oxKey(), { picks: oxCache.picks });
      paintOX($('#page2 .ox'), ISSUE.p2.ox);
      return;
    }
    if (act === 'ox-reset') {
      oxCache.picks = {};
      save(oxKey(), { picks: {} });
      paintOX($('#page2 .ox'), ISSUE.p2.ox);
      return;
    }
    if (act === 'big') {
      var img = $('#modalImg');
      img.src = btn.getAttribute('data-src');
      img.alt = btn.getAttribute('data-alt') || '';
      $('#modal').hidden = false;
      $('#modalClose').focus();
      return;
    }
  });

  document.addEventListener('input', function (ev) {
    var ref = ev.target.closest('textarea[data-act="reflect"]');
    if (ref) { save(reflectKey(), ref.value); return; }
    var inp = ev.target.closest('input[data-act="cw-input"]');
    if (!inp) return;
    var sec = inp.closest('[data-i]');
    var i = sectionPuzzleIndex(sec);
    var r = inp.getAttribute('data-r'), c = inp.getAttribute('data-c');
    var v = Array.from(inp.value).slice(-1).join('');
    inp.value = v;
    cwCache[i].vals[r + '-' + c] = v;
    save(cwKey(i), { vals: cwCache[i].vals });
    inp.parentNode.classList.remove('wrong');
    if (v) {
      var next = inp.parentNode.nextElementSibling;
      while (next && !$('input', next)) next = next.nextElementSibling;
      if (next) $('input', next).focus();
    }
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !$('#modal').hidden) { $('#modal').hidden = true; return; }
    var tag = (ev.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    var active = $('#page2 .puzzle-sudoku');
    if (!active || $('#page2').hidden) return;
    var i = sectionPuzzleIndex(active);
    var p = ISSUE.p2.puzzles[i];
    var st = sudState(i, p);
    if (!st.sel) return;
    if (/^[1-4]$/.test(ev.key)) { sudSet(active, p, i, st.sel[0], st.sel[1], +ev.key); ev.preventDefault(); }
    else if (ev.key === 'Backspace' || ev.key === 'Delete' || ev.key === '0') { sudSet(active, p, i, st.sel[0], st.sel[1], 0); ev.preventDefault(); }
    else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      var dr = ev.key === 'ArrowUp' ? -1 : ev.key === 'ArrowDown' ? 1 : 0;
      var dc = ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : 0;
      st.sel = [Math.min(3, Math.max(0, st.sel[0] + dr)), Math.min(3, Math.max(0, st.sel[1] + dc))];
      paintSudoku(active, p, i);
      ev.preventDefault();
    }
  });

  $$('.lang-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var next = b.getAttribute('data-lang');
      if (next === LANG) return;
      LANG = next;
      save(LS.lang, LANG);
      render();
    });
  });

  $('#issueSelect').addEventListener('change', function (ev) {
    sSave('kd.v1.issue', ev.target.value);
    render();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') refreshIfNeeded();
  });
  window.addEventListener('focus', refreshIfNeeded);

  $('#printBtn').addEventListener('click', function () { window.print(); });

  $('#modal').addEventListener('click', function (ev) {
    if (ev.target === $('#modal') || ev.target.id === 'modalClose') $('#modal').hidden = true;
  });

  $$('.tab').forEach(function (t) {
    t.addEventListener('click', function () { showPage(t.getAttribute('data-page')); });
    t.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
        var target = t.getAttribute('data-page') === '1' ? $('#tab2') : $('#tab1');
        target.focus(); showPage(target.getAttribute('data-page'));
        ev.preventDefault();
      }
    });
  });

  /* ---------- start ---------- */
  LANG = load(LS.lang, 'ko') === 'en' ? 'en' : 'ko';
  PAGE = sLoad('kd.v1.tab', '1') === '2' ? '2' : '1';

  loadData().then(function (data) {
    DATA = data;
    render();
  }).catch(function () {
    $('#page1').innerHTML = '<p style="padding:24px 0">신문 데이터를 불러오지 못했어요. (data/issues.js 또는 data/issues.json을 확인해 주세요.)</p>';
  });
})();
