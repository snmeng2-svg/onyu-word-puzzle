/* 온유의 낱말퍼즐 제작기 — 화면 앱 로직
   핵심: 한글 IME가 끊기지 않도록 '단어 하나를 통째로 쓰는' 입력칸 하나로 입력을 받고,
   칸을 누르면 그 자리로 커서가 옮겨 가며 격자에 글자가 채워집니다. */
(function () {
  'use strict';

  var CATS = window.CATEGORIES || [];
  var BANK = window.WORD_BANK || [];
  var Gen = window.PuzzleGen;
  var LS_KEY = 'onyu-word-puzzle-v1';

  var $ = function (sel) { return document.querySelector(sel); };
  var k = function (r, c) { return r + ',' + c; };

  var state = {
    puzzle: null,
    wordMap: new Map(),
    cellMap: new Map(),
    elMap: new Map(),
    letters: new Map(),
    revealed: new Set(),
    wrong: new Set(),
    right: new Set(),
    activeId: null,
    activeCellKey: null,
    showAnswers: false,
    savedLetters: null,
    autoTimer: null,
    composing: false,
    order: []
  };

  var els = {};
  var selectedCats = new Set(CATS.map(function (c) { return c.id; }));
  var userWords = [];
  var targetSize = 15;

  /* ===================== 준비 ===================== */
  function init() {
    els.setupBox = $('#setupBox');
    els.myCount = $('#myCount');
    els.wordInput = $('#wordInput');
    els.hintInput = $('#hintInput');
    els.addWordBtn = $('#addWordBtn');
    els.myWords = $('#myWords');
    els.catRow = $('#catRow');
    els.sizeRow = $('#sizeRow');
    els.makeBtn = $('#makeBtn');
    els.setupMsg = $('#setupMsg');
    els.puzzleCard = $('#puzzleCard');
    els.summary = $('#summary');
    els.progress = $('#progress');
    els.progressFill = $('#progressFill');
    els.progressText = $('#progressText');
    els.gridWrap = $('#gridWrap');
    els.grid = $('#grid');
    els.clueBar = $('#clueBar');
    els.clueDir = $('#clueDir');
    els.clueNo = $('#clueNo');
    els.clueText = $('#clueText');
    els.clueLen = $('#clueLen');
    els.prevWord = $('#prevWord');
    els.nextWord = $('#nextWord');
    els.clueMain = $('#clueMain');
    els.typeField = $('#typeField');
    els.clearWord = $('#clearWord');
    els.feedback = $('#feedback');
    els.clueList = $('#clueList');
    els.clueAcross = $('#clueAcross');
    els.clueDown = $('#clueDown');
    els.clueCount = $('#clueCount');
    els.bankCount = $('#bankCount');

    $('#bankCount').textContent = String(BANK.length);

    buildCategoryChips();
    buildSizeChips();
    renderMyWords();
    bindEvents();
    restore();

    window.addEventListener('resize', function () { layoutGrid(); });
    window.addEventListener('orientationchange', function () {
      setTimeout(layoutGrid, 250);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) save();
    });
    document.addEventListener('click', function () {}); // iOS 사파리 포커스 안정용
  }

  /* ===================== 설정 화면 ===================== */
  function buildCategoryChips() {
    CATS.forEach(function (cat) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip cat on';
      b.dataset.id = cat.id;
      b.innerHTML = '<span class="emoji">' + cat.emoji + '</span>' + cat.name;
      b.addEventListener('click', function () {
        if (selectedCats.has(cat.id)) {
          if (selectedCats.size === 1) { flashSetup('주제는 하나 이상 골라야 해요!'); return; }
          selectedCats.delete(cat.id);
          b.classList.remove('on');
        } else {
          selectedCats.add(cat.id);
          b.classList.add('on');
        }
        save();
      });
      els.catRow.appendChild(b);
    });
  }

  function buildSizeChips() {
    [10, 15, 22].forEach(function (n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip size' + (n === targetSize ? ' on' : '');
      b.dataset.n = String(n);
      b.textContent = (n === 10 ? '가볍게 ' : n === 15 ? '적당히 ' : '크게 ') + n + '개';
      b.addEventListener('click', function () {
        targetSize = n;
        Array.prototype.forEach.call(els.sizeRow.children, function (ch) {
          ch.classList.toggle('on', ch === b);
        });
        save();
      });
      els.sizeRow.appendChild(b);
    });
  }

  function renderMyWords() {
    els.myWords.innerHTML = '';
    els.myCount.textContent = userWords.length + '개';
    if (!userWords.length) {
      els.myWords.className = 'chips empty';
      els.myWords.textContent = '아직 없어요. 주제만 골라도 퍼즐이 만들어져요!';
      return;
    }
    els.myWords.className = 'chips';
    userWords.forEach(function (u, i) {
      var chip = document.createElement('span');
      chip.className = 'chip word';
      var name = document.createElement('span');
      name.textContent = u.w;
      var hint = document.createElement('span');
      hint.className = 'chip-hint';
      hint.textContent = u.h;
      var x = document.createElement('button');
      x.type = 'button';
      x.className = 'x';
      x.textContent = '×';
      x.setAttribute('aria-label', u.w + ' 빼기');
      x.addEventListener('click', function () {
        userWords.splice(i, 1);
        renderMyWords();
        save();
      });
      chip.appendChild(name);
      chip.appendChild(hint);
      chip.appendChild(x);
      els.myWords.appendChild(chip);
    });
  }

  function addWord() {
    var w = els.wordInput.value.replace(/[^가-힣]/g, '');
    if (w.length < 2 || w.length > 6) {
      flashSetup('한글 2~6글자로 넣어 주세요 (예: 샌즈, 고래상어)');
      return;
    }
    if (userWords.some(function (u) { return u.w === w; })) {
      flashSetup('이미 넣은 단어예요!');
      return;
    }
    if (userWords.length >= 8) {
      flashSetup('단어는 8개까지 넣을 수 있어요.');
      return;
    }
    var h = els.hintInput.value.trim();
    userWords.push({ w: w, h: h || '온유가 낸 비밀 단어!' });
    els.wordInput.value = '';
    els.hintInput.value = '';
    els.setupMsg.textContent = '';
    renderMyWords();
    save();
    els.wordInput.focus();
  }

  function flashSetup(msg) {
    els.setupMsg.textContent = msg;
  }

  /* ===================== 퍼즐 만들기 ===================== */
  function makePuzzle() {
    var cats = selectedCats.size ? Array.from(selectedCats) : CATS.map(function (c) { return c.id; });
    if (!userWords.length && selectedCats.size === 0) {
      flashSetup('주제를 하나 이상 골라 주세요!');
      return;
    }
    if (state.puzzle && state.letters.size > 0 && !state.showAnswers) {
      var ok = window.confirm('새 퍼즐을 만들면 지금 풀던 퍼즐이 사라져요. 계속 만들까요?');
      if (!ok) return;
    }
    els.makeBtn.disabled = true;
    var label = els.makeBtn.textContent;
    els.makeBtn.textContent = '🧩 만드는 중...';
    els.setupMsg.textContent = '';

    setTimeout(function () {
      var puzzle = null;
      try {
        puzzle = Gen.generate(userWords, cats, targetSize);
      } catch (err) {
        els.setupMsg.textContent = '퍼즐을 만드는 중에 문제가 생겼어요. 다시 눌러 주세요!';
        els.makeBtn.disabled = false;
        els.makeBtn.textContent = label;
        console.error(err);
        return;
      }
      els.makeBtn.disabled = false;
      els.makeBtn.textContent = label;
      showPuzzle(puzzle, true);
    }, 40);
  }

  function showPuzzle(puzzle, announce) {
    state.puzzle = puzzle;
    state.wordMap = new Map();
    state.cellMap = new Map();
    state.elMap = new Map();
    state.letters = new Map();
    state.revealed = new Set();
    state.wrong = new Set();
    state.right = new Set();
    state.showAnswers = false;
    state.savedLetters = null;

    puzzle.words.forEach(function (w) { state.wordMap.set(w.id, w); });
    puzzle.cells.forEach(function (c) { state.cellMap.set(k(c.r, c.c), c); });
    state.order = puzzle.across.map(function (w) { return w.id; })
      .concat(puzzle.down.map(function (w) { return w.id; }));

    var s = puzzle.stats;
    var txt;
    if (s.user > 0) {
      txt = '온유 단어 <span class="hl">' + s.user + '개</span> + 젤리 보물창고 ' +
            s.bank + '개 = 총 ' + s.total + '단어 완성!';
    } else {
      txt = '젤리 보물창고에서 <span class="hl">' + s.total + '개</span> 골라 담았어요!';
    }
    if (s.user < userWords.length) {
      txt += '<br><small>자리가 없어 못 넣은 단어가 ' + (userWords.length - s.user) + '개 있어요</small>';
    }
    els.summary.innerHTML = txt;

    els.puzzleCard.classList.remove('hidden');
    els.progress.classList.remove('hidden');
    els.feedback.textContent = '';
    els.feedback.className = 'feedback';
    buildGrid();
    renderClueList();

    var first = puzzle.across[0] || puzzle.words[0];
    state.activeId = first ? first.id : null;
    setActive(state.activeId, null, false);
    updateProgress();

    els.setupBox.open = false;
    save();

    if (announce) {
      setTimeout(function () {
        els.puzzleCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }

  /* ===================== 격자 ===================== */
  function buildGrid() {
    var p = state.puzzle;
    els.grid.innerHTML = '';
    els.grid.style.gridTemplateColumns = 'repeat(' + p.cols + ', var(--cell))';
    state.elMap = new Map();
    var frag = document.createDocumentFragment();

    for (var r = 0; r < p.rows; r++) {
      for (var c = 0; c < p.cols; c++) {
        var cell = state.cellMap.get(k(r, c));
        var d = document.createElement('div');
        if (!cell) {
          d.className = 'void';
        } else {
          d.className = 'cell';
          d.dataset.r = String(r);
          d.dataset.c = String(c);
          d.setAttribute('role', 'button');
          d.setAttribute('aria-label', (cell.num ? cell.num + '번 ' : '') + '칸');
          if (cell.num) {
            var n = document.createElement('span');
            n.className = 'num';
            n.textContent = String(cell.num);
            d.appendChild(n);
          }
          var l = document.createElement('span');
          l.className = 'letter';
          d.appendChild(l);
          state.elMap.set(k(r, c), d);
        }
        frag.appendChild(d);
      }
    }
    els.grid.appendChild(frag);
    layoutGrid();
    paint();
  }

  function layoutGrid() {
    var p = state.puzzle;
    if (!p) return;
    var avail = (els.gridWrap.clientWidth || 340) - 10;
    var byW = Math.floor((avail - (p.cols - 1) * 2) / p.cols);
    var maxGridH = Math.min(window.innerHeight * 0.52, 440);
    var byH = Math.floor((maxGridH - (p.rows - 1) * 2) / p.rows);
    var size = Math.min(byW, byH > 0 ? Math.max(byH, 22) : 22, 44);
    size = Math.max(19, size);
    els.grid.style.setProperty('--cell', size + 'px');
  }

  function paint() {
    var p = state.puzzle;
    if (!p) return;
    var w = activeWord();
    var activeCells = new Set();
    if (w) w.cells.forEach(function (cc) { activeCells.add(k(cc[0], cc[1])); });

    p.cells.forEach(function (cell) {
      var key = k(cell.r, cell.c);
      var el = state.elMap.get(key);
      if (!el) return;
      var letterEl = el.querySelector('.letter');
      var val = state.letters.get(key) || '';
      if (letterEl.textContent !== val) letterEl.textContent = val;
      var inWord = activeCells.has(key);
      el.classList.toggle('in-word', inWord);
      el.classList.toggle('active', inWord && state.activeCellKey === key);
      el.classList.toggle('revealed', state.revealed.has(key));
      el.classList.toggle('wrong', state.wrong.has(key));
      el.classList.toggle('correct', state.right.has(key));
      el.classList.toggle('answer', state.showAnswers);
    });

    // 활성 칸이 화면 밖이면 살짝 스크롤
    if (state.activeCellKey) {
      var ae = state.elMap.get(state.activeCellKey);
      if (ae) {
        var wrapRect = els.gridWrap.getBoundingClientRect();
        var rect = ae.getBoundingClientRect();
        if (rect.left < wrapRect.left || rect.right > wrapRect.right) {
          ae.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      }
    }
  }

  /* ===================== 선택/입력 ===================== */
  function activeWord() {
    return state.activeId == null ? null : state.wordMap.get(state.activeId);
  }

  function setActive(id, caretIdx, focus) {
    if (id == null) return;
    var w = state.wordMap.get(id);
    if (!w) return;
    state.activeId = id;
    state.wrong = new Set(state.wrong); // 유지
    state.right = new Set(state.right);

    var chars = w.cells.map(function (cc) { return state.letters.get(k(cc[0], cc[1])) || ' '; });
    els.typeField.value = chars.join('');
    els.typeField.readOnly = state.showAnswers;

    var pos = caretIdx;
    if (pos == null) {
      pos = chars.indexOf(' ');
      if (pos < 0) pos = w.w.length;
    }
    pos = Math.max(0, Math.min(pos, w.w.length));
    var cellForCaret = w.cells[Math.min(pos, w.w.length - 1)];
    state.activeCellKey = k(cellForCaret[0], cellForCaret[1]);

    renderClueBar();
    renderClueListActive();
    paint();

    if (focus && !state.showAnswers) {
      focusField(pos);
    }
    els.typeField.placeholder = w.w.length + '글자 · 힌트를 보고 써 보세요';
  }

  function focusField(pos) {
    try {
      els.typeField.focus({ preventScroll: false });
      var p = pos == null ? els.typeField.value.length : pos;
      els.typeField.setSelectionRange(p, p);
    } catch (e) { /* 구형 브라우저 무시 */ }
  }

  function applyField() {
    var w = activeWord();
    if (!w || state.showAnswers) return;
    var chars = Array.from(els.typeField.value);
    var L = w.w.length;
    var changed = false;

    for (var i = 0; i < L; i++) {
      var ch = chars[i] || '';
      var ok = /^[가-힣]$/.test(ch);
      var key = k(w.cells[i][0], w.cells[i][1]);
      var next = ok ? ch : '';
      if ((state.letters.get(key) || '') !== next) {
        changed = true;
        if (next) { state.letters.set(key, next); state.revealed.delete(key); }
        else state.letters.delete(key);
        state.wrong.delete(key);
        state.right.delete(key);
      }
    }

    if (chars.length > L) {
      els.typeField.value = chars.slice(0, L).join('');
      try { els.typeField.setSelectionRange(L, L); } catch (e) {}
    }

    var caret = els.typeField.selectionStart;
    if (caret == null) caret = Math.min(chars.length, L - 1);
    caret = Math.max(0, Math.min(caret, L - 1));
    var cc = w.cells[caret];
    state.activeCellKey = k(cc[0], cc[1]);

    paint();
    updateProgress();
    saveSoon();

    clearTimeout(state.autoTimer);
    var full = w.cells.every(function (c) { return !!state.letters.get(k(c[0], c[1])); });
    if (full && changed) {
      state.autoTimer = setTimeout(function () {
        if (activeWord() !== w) return;
        goNext();
      }, 700);
    }
  }

  function goNext() {
    if (!state.order.length) return;
    var idx = state.order.indexOf(state.activeId);
    for (var step = 1; step <= state.order.length; step++) {
      var nid = state.order[(idx + step) % state.order.length];
      var w = state.wordMap.get(nid);
      var full = w.cells.every(function (c) { return !!state.letters.get(k(c[0], c[1])); });
      if (!full) { setActive(nid, null, true); return; }
    }
    // 다 찼으면 그냥 다음 단어로
    setActive(state.order[(idx + 1) % state.order.length], null, true);
  }

  function goPrev() {
    if (!state.order.length) return;
    var idx = state.order.indexOf(state.activeId);
    setActive(state.order[(idx - 1 + state.order.length) % state.order.length], null, true);
  }

  function clearActiveWord() {
    var w = activeWord();
    if (!w || state.showAnswers) return;
    w.cells.forEach(function (c) {
      var key = k(c[0], c[1]);
      state.letters.delete(key);
      state.revealed.delete(key);
      state.wrong.delete(key);
      state.right.delete(key);
    });
    els.typeField.value = ' '.repeat(w.w.length);
    state.activeCellKey = k(w.cells[0][0], w.cells[0][1]);
    paint();
    updateProgress();
    saveSoon();
    focusField(0);
  }

  /* ===================== 힌트/채점/정답 ===================== */
  function giveHint() {
    var w = activeWord();
    if (!w) return;
    if (state.showAnswers) { state.showAnswers = false; els.typeField.readOnly = false; }
    var empty = w.cells.filter(function (c) { return !state.letters.get(k(c[0], c[1])); });
    if (!empty.length) { setFeedback('이 단어는 이미 다 채웠어요!', ''); return; }
    var pick = empty[0];
    var key = k(pick[0], pick[1]);
    var cell = state.cellMap.get(key);
    state.letters.set(key, cell.ch);
    state.revealed.add(key);
    state.wrong.delete(key);
    // 입력칸도 같이 맞춰 줌
    var chars = w.cells.map(function (cc) { return state.letters.get(k(cc[0], cc[1])) || ' '; });
    els.typeField.value = chars.join('');
    state.activeCellKey = key;
    var idx = w.cells.findIndex(function (cc) { return cc[0] === pick[0] && cc[1] === pick[1]; });
    if (!state.showAnswers) focusField(idx + 1 > w.w.length - 1 ? w.w.length : idx + 1);
    paint();
    updateProgress();
    setFeedback('한 글자 살짝 알려 줬어요! 💡', '');
    saveSoon();
  }

  function checkAll() {
    var p = state.puzzle;
    if (!p) return;
    if (state.showAnswers) toggleAnswer();
    state.wrong = new Set();
    state.right = new Set();
    var filled = 0, correct = 0, totalCells = p.cells.length;
    p.cells.forEach(function (cell) {
      var key = k(cell.r, cell.c);
      var got = state.letters.get(key);
      if (!got) return;
      filled++;
      if (got === cell.ch) { correct++; state.right.add(key); }
      else state.wrong.add(key);
    });
    paint();
    updateProgress();
    if (filled === 0) { setFeedback('아직 빈칸이에요. 힌트를 보고 하나씩 써 봐요!', ''); return; }
    if (correct === totalCells) {
      setFeedback('🎉 전부 맞았어요! 온유 최고!', 'good');
      celebrate();
    } else if (correct === filled) {
      setFeedback('쓴 칸은 모두 맞았어요! 남은 ' + (totalCells - filled) + '칸도 채워 봐요 👏', 'good');
    } else {
      setFeedback('빨간 칸을 다시 봐요! 맞은 칸 ' + correct + '개 / 틀린 칸 ' + (filled - correct) + '개', 'bad');
    }
    saveSoon();
  }

  function toggleAnswer() {
    var p = state.puzzle;
    if (!p) return;
    if (!state.showAnswers) {
      state.savedLetters = new Map(state.letters);
      p.cells.forEach(function (cell) {
        state.letters.set(k(cell.r, cell.c), cell.ch);
      });
      state.showAnswers = true;
      state.revealed = new Set();
      state.wrong = new Set();
      state.right = new Set();
      els.typeField.readOnly = true;
      var w = activeWord();
      if (w) {
        var chars = w.cells.map(function (cc) { return state.letters.get(k(cc[0], cc[1])) || ' '; });
        els.typeField.value = chars.join('');
      }
      markAnswerBtn(true);
      setFeedback('정답을 보여 주는 중이에요. 다시 숨기려면 한 번 더 눌러요.', '');
    } else {
      state.letters = state.savedLetters || new Map();
      state.savedLetters = null;
      state.showAnswers = false;
      els.typeField.readOnly = false;
      var w2 = activeWord();
      if (w2) {
        var chars2 = w2.cells.map(function (cc) { return state.letters.get(k(cc[0], cc[1])) || ' '; });
        els.typeField.value = chars2.join('');
      }
      markAnswerBtn(false);
      setFeedback('', '');
    }
    paint();
    updateProgress();
    saveSoon();
  }

  function markAnswerBtn(on) {
    var btn = document.querySelector('.tool[data-act="answer"]');
    if (!btn) return;
    btn.classList.toggle('on', on);
    btn.textContent = on ? '🙈 정답 숨기기' : '👀 정답 보기';
  }

  function setFeedback(msg, cls) {
    els.feedback.textContent = msg;
    els.feedback.className = 'feedback' + (cls ? ' ' + cls : '');
  }
  function flashFeedback(msg, cls) {
    setFeedback(msg, cls);
    setTimeout(function () {
      if (els.feedback.textContent === msg) setFeedback('', '');
    }, 2500);
  }
  function celebrate() {
    if (navigator.vibrate) { try { navigator.vibrate([30, 50, 30, 50, 60]); } catch (e) {} }
  }

  /* ===================== 진행률/열쇠 ===================== */
  function updateProgress() {
    var p = state.puzzle;
    if (!p) return;
    var done = 0;
    p.words.forEach(function (w) {
      if (w.cells.every(function (c) { return !!state.letters.get(k(c[0], c[1])); })) done++;
    });
    els.progressText.textContent = done + ' / ' + p.words.length + ' 단어';
    els.progressFill.style.width = (p.words.length ? (done / p.words.length) * 100 : 0) + '%';
    Array.prototype.forEach.call(els.clueAcross.children, function (li) {
      var id = Number(li.dataset.id);
      var w = state.wordMap.get(id);
      var full = w.cells.every(function (c) { return !!state.letters.get(k(c[0], c[1])); });
      li.querySelector('.clue-item').classList.toggle('done', full);
      li.querySelector('.mark').textContent = full ? '✓' : '';
    });
    Array.prototype.forEach.call(els.clueDown.children, function (li) {
      var id = Number(li.dataset.id);
      var w = state.wordMap.get(id);
      var full = w.cells.every(function (c) { return !!state.letters.get(k(c[0], c[1])); });
      li.querySelector('.clue-item').classList.toggle('done', full);
      li.querySelector('.mark').textContent = full ? '✓' : '';
    });
  }

  function renderClueBar() {
    var w = activeWord();
    if (!w) {
      els.clueText.textContent = '—';
      return;
    }
    els.clueDir.textContent = w.dir === 'A' ? '가로' : '세로';
    els.clueNo.textContent = String(w.num);
    els.clueText.textContent = w.h;
    els.clueLen.textContent = w.w.length + '글자';
    els.typeField.placeholder = w.w.length + '글자 · 힌트를 보고 써 보세요';
  }

  function renderClueList() {
    var p = state.puzzle;
    els.clueAcross.innerHTML = '';
    els.clueDown.innerHTML = '';
    p.across.forEach(function (w) { els.clueAcross.appendChild(clueLi(w)); });
    p.down.forEach(function (w) { els.clueDown.appendChild(clueLi(w)); });
    els.clueCount.textContent = '· 가로 ' + p.across.length + ' · 세로 ' + p.down.length;
  }

  function clueLi(w) {
    var li = document.createElement('li');
    li.dataset.id = String(w.id);
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'clue-item';
    var num = document.createElement('b');
    num.textContent = String(w.num);
    var txt = document.createElement('span');
    txt.textContent = w.h + ' ';
    var mark = document.createElement('span');
    mark.className = 'mark';
    b.appendChild(num);
    b.appendChild(txt);
    b.appendChild(mark);
    b.addEventListener('click', function () {
      setActive(w.id, null, true);
      els.gridWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    li.appendChild(b);
    return li;
  }

  function renderClueListActive() {
    Array.prototype.forEach.call(els.clueAcross.children, function (li) {
      li.querySelector('.clue-item').classList.toggle('active', Number(li.dataset.id) === state.activeId);
    });
    Array.prototype.forEach.call(els.clueDown.children, function (li) {
      li.querySelector('.clue-item').classList.toggle('active', Number(li.dataset.id) === state.activeId);
    });
  }

  /* ===================== 저장/복원 ===================== */
  var saveTimer = null;
  var shuttingDown = false;
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 400);
  }

  function save() {
    if (shuttingDown) return;
    try {
      if (!state.puzzle) {
        localStorage.setItem(LS_KEY, JSON.stringify({
          settings: { cats: Array.from(selectedCats), size: targetSize, words: userWords }
        }));
        return;
      }
      localStorage.setItem(LS_KEY, JSON.stringify({
        puzzle: state.puzzle,
        letters: Array.from(state.letters.entries()),
        revealed: Array.from(state.revealed),
        activeId: state.activeId,
        settings: { cats: Array.from(selectedCats), size: targetSize, words: userWords }
      }));
    } catch (e) { /* 저장 공간 없음 등은 무시 */ }
  }

  function restore() {
    var raw = null;
    try { raw = localStorage.getItem(LS_KEY); } catch (e) { return; }
    if (!raw) return;
    var data;
    try { data = JSON.parse(raw); } catch (e) { return; }

    if (data.settings) {
      if (Array.isArray(data.settings.cats) && data.settings.cats.length) {
        selectedCats = new Set(data.settings.cats);
        Array.prototype.forEach.call(els.catRow.children, function (ch) {
          ch.classList.toggle('on', selectedCats.has(ch.dataset.id));
        });
      }
      if (data.settings.size) {
        targetSize = data.settings.size;
        Array.prototype.forEach.call(els.sizeRow.children, function (ch) {
          ch.classList.toggle('on', Number(ch.dataset.n) === targetSize);
        });
      }
      if (Array.isArray(data.settings.words)) {
        userWords = data.settings.words.slice(0, 8);
        renderMyWords();
      }
    }

    if (data.puzzle && data.puzzle.words && data.puzzle.cells && data.puzzle.words.length) {
      try {
        showPuzzle(data.puzzle, false);
        (data.letters || []).forEach(function (pair) {
          if (pair && pair[0]) state.letters.set(pair[0], pair[1]);
        });
        state.revealed = new Set(data.revealed || []);
        if (data.activeId != null && state.wordMap.has(data.activeId)) {
          setActive(data.activeId, null, false);
        }
        paint();
        updateProgress();
        els.setupBox.open = false;
      } catch (e) { console.warn('저장된 퍼즐 복원 실패', e); }
    }
  }

  /* ===================== 그림/인쇄 ===================== */
  function drawPuzzleImage(withAnswer) {
    var p = state.puzzle;
    if (!p) return;

    var S = 2;               // 고해상도 배율
    var W = 900;
    var cell = 54;
    var pad = 40;
    var gridW = p.cols * cell;
    var gridH = p.rows * cell;
    var gx = Math.round((W - gridW) / 2);
    var gy = 150;

    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    var bodyFont = '15px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

    // 1차: 열쇠 줄바꿈 계산
    ctx.font = bodyFont;
    var colW = (W - pad * 2 - 24) / 2;
    function layout(list) {
      var lines = 0;
      list.forEach(function (w) {
        var text = w.num + '. ' + w.h;
        lines += wrapText(ctx, text, colW - 8).length;
      });
      return lines;
    }
    var acrossLines = layout(p.across);
    var downLines = layout(p.down);
    var clueH = Math.max(acrossLines, downLines) * 22 + 60;
    var H = gy + gridH + 40 + clueH + 70;

    canvas.width = W * S;
    canvas.height = H * S;
    ctx.scale(S, S);

    // 배경
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // 제목
    ctx.fillStyle = '#2b2545';
    ctx.font = '800 34px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('온유의 낱말퍼즐', W / 2, 62);

    ctx.font = '600 15px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    ctx.fillStyle = '#7a7398';
    ctx.fillText('총 ' + p.words.length + '단어 · 가로 ' + p.across.length + ' · 세로 ' + p.down.length +
      (withAnswer ? ' · 정답지' : ''), W / 2, 90);

    // 격자
    var numFont = '700 12px -apple-system, sans-serif';
    var letterFont = '800 28px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    for (var r = 0; r < p.rows; r++) {
      for (var c = 0; c < p.cols; c++) {
        var x = gx + c * cell;
        var y = gy + r * cell;
        var cellData = state.cellMap.get(k(r, c));
        if (!cellData) continue;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, cell, cell);
        ctx.strokeStyle = '#2f2a48';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x + 0.8, y + 0.8, cell - 1.6, cell - 1.6);
        if (cellData.num) {
          ctx.fillStyle = '#5d5580';
          ctx.font = numFont;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(String(cellData.num), x + 4, y + 3);
        }
        if (withAnswer) {
          ctx.fillStyle = '#33296e';
          ctx.font = letterFont;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(cellData.ch, x + cell / 2, y + cell / 2 + 3);
        }
      }
    }

    // 열쇠
    var clueTop = gy + gridH + 34;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#4b3f95';
    ctx.font = '800 18px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    ctx.fillText('가로', pad, clueTop);
    ctx.fillText('세로', pad + colW + 24, clueTop);

    function drawClues(list, x, y) {
      ctx.font = bodyFont;
      ctx.fillStyle = '#2b2545';
      var cy = y + 28;
      list.forEach(function (w) {
        var lines = wrapText(ctx, w.num + '. ' + w.h, colW - 8);
        lines.forEach(function (line) {
          ctx.fillText(line, x, cy);
          cy += 22;
        });
      });
    }
    drawClues(p.across, pad, clueTop);
    drawClues(p.down, pad + colW + 24, clueTop);

    ctx.fillStyle = '#a9a2c4';
    ctx.font = '600 12px -apple-system, "Apple SD Gothic Neo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('온유의 낱말퍼즐 제작기', W / 2, H - 26);

    canvas.toBlob(function (blob) {
      if (!blob) return;
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '온유-낱말퍼즐-' + (withAnswer ? '정답지' : '문제지') + '.png';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1000);
      flashFeedback(withAnswer ? '정답지 그림을 저장했어요!' : '문제지 그림을 저장했어요!', 'good');
    }, 'image/png');
  }

  function wrapText(ctx, text, maxWidth) {
    var out = [];
    var line = '';
    for (var i = 0; i < text.length; i++) {
      var test = line + text[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        out.push(line);
        line = text[i];
      } else {
        line = test;
      }
    }
    if (line) out.push(line);
    return out;
  }

  /* ===================== 이벤트 ===================== */
  function bindEvents() {
    els.addWordBtn.addEventListener('click', addWord);
    els.wordInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); addWord(); }
    });
    els.hintInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); addWord(); }
    });
    els.makeBtn.addEventListener('click', makePuzzle);

    var resetBtn = $('#resetAll');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        if (!window.confirm('이 기기에 저장된 퍼즐과 단어를 지우고 처음부터 시작할까요?')) return;
        shuttingDown = true;
        try { localStorage.removeItem(LS_KEY); } catch (e) {}
        clearTimeout(saveTimer);
        location.reload();
      });
    }

    els.grid.addEventListener('click', function (e) {
      var el = e.target.closest ? e.target.closest('.cell') : null;
      if (!el) return;
      var r = Number(el.dataset.r), c = Number(el.dataset.c);
      var cell = state.cellMap.get(k(r, c));
      if (!cell) return;
      var ids = cell.words || [];
      var id = ids[0];
      var tapKey = k(r, c);
      var sameCell = state.lastTap === tapKey;
      state.lastTap = tapKey;

      if (ids.indexOf(state.activeId) >= 0) {
        // 지금 쓰고 있는 단어의 칸을 눌렀으면 그 자리로 커서만 옮김
        // 같은 칸을 한 번 더 누르면 가로/세로를 바꿉니다.
        if (sameCell && ids.length > 1) {
          id = ids[(ids.indexOf(state.activeId) + 1) % ids.length];
        } else {
          id = state.activeId;
        }
      } else if (ids.length > 1) {
        var cur = ids.indexOf(state.activeId);
        id = cur >= 0 ? ids[(cur + 1) % ids.length] : ids[0];
      }

      var w = state.wordMap.get(id);
      if (!w) return;
      var idx = 0;
      for (var i = 0; i < w.cells.length; i++) {
        if (w.cells[i][0] === r && w.cells[i][1] === c) { idx = i; break; }
      }
      setActive(id, idx, true);
    });

    els.prevWord.addEventListener('click', goPrev);
    els.nextWord.addEventListener('click', goNext);
    els.clueMain.addEventListener('click', function () { focusField(null); });
    els.clearWord.addEventListener('click', clearActiveWord);

    // --- 한글 IME 안전 입력 ---
    els.typeField.addEventListener('compositionstart', function () { state.composing = true; });
    els.typeField.addEventListener('compositionupdate', function () { state.composing = true; });
    els.typeField.addEventListener('compositionend', function () {
      state.composing = false;
      applyField();
    });
    els.typeField.addEventListener('input', function (e) {
      if (state.composing || e.isComposing) return;
      applyField();
    });
    els.typeField.addEventListener('blur', function () {
      // iOS 사파리에서 마지막 음절이 조합 중인 채로 포커스가 빠질 때를 대비
      if (!state.composing) applyField();
    });
    els.typeField.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (state.composing) return;
        goNext();
      }
    });
    els.typeField.addEventListener('focus', function () {
      if (state.activeId != null) {
        var pos = els.typeField.selectionStart;
        if (pos == null) {
          var w = activeWord();
          if (w) pos = Math.min(w.w.length, els.typeField.value.replace(/ /g, '').length);
        }
        setActive(state.activeId, pos, false);
        focusField(pos);
      }
    });

    document.addEventListener('click', function (e) {
      var act = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!act) return;
      var a = act.dataset.act;
      if (a === 'hint') giveHint();
      else if (a === 'check') checkAll();
      else if (a === 'answer') toggleAnswer();
      else if (a === 'new') {
        els.setupBox.open = true;
        els.setupBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
        els.wordInput.focus();
      } else if (a === 'img-blank') drawPuzzleImage(false);
      else if (a === 'img-answer') drawPuzzleImage(true);
      else if (a === 'print') window.print();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
