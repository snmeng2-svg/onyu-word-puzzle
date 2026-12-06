/* 낱말퍼즐 생성 엔진 (교차 배치 + 번호 매기기)
   - 표준 낱말퍼즐 규칙: 단어 앞뒤 칸은 비움, 같은 방향 겹침 금지, 평행 인접 금지
   - 온유가 낸 단어를 최우선 배치하고, 보물창고 단어로 목표 개수까지 채웁니다. */
(function (root) {
  'use strict';

  var ACROSS = 'A', DOWN = 'D';

  function key(r, c) { return r + ',' + c; }

  function shuffle(arr, rand) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function makeRand(seed) {
    var s = (seed == null ? Math.floor(Math.random() * 1e9) : seed) >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function newGrid() {
    return {
      map: new Map(),        // "r,c" -> 글자
      dirs: new Map(),       // "r,c" -> 사용된 방향 비트 (1=가로, 2=세로)
      byLetter: new Map(),   // 글자 -> [[r,c], ...]
      words: [],
      minR: 0, maxR: 0, minC: 0, maxC: 0
    };
  }

  /* 놓을 수 있으면 교차 개수(0 이상)를, 아니면 -1 을 돌려줍니다. */
  function canPlace(g, word, r, c, dir, requireCross) {
    var dr = dir === ACROSS ? 0 : 1;
    var dc = dir === ACROSS ? 1 : 0;
    var bit = dir === ACROSS ? 1 : 2;
    var len = word.length;

    // 단어 앞뒤 칸은 반드시 비어 있어야 합니다.
    if (g.map.has(key(r - dr, c - dc))) return -1;
    if (g.map.has(key(r + dr * len, c + dc * len))) return -1;

    var cross = 0;
    for (var i = 0; i < len; i++) {
      var rr = r + dr * i, cc = c + dc * i, k = key(rr, cc);
      var ex = g.map.get(k);
      if (ex !== undefined) {
        if (ex !== word[i]) return -1;             // 글자가 다르면 안 됨
        if ((g.dirs.get(k) || 0) & bit) return -1; // 같은 방향으로 겹치면 안 됨
        cross++;
      } else {
        // 새로 채우는 칸은 옆(수직 방향)이 비어 있어야 함 → 평행 인접 방지
        var pr = dir === ACROSS ? 1 : 0;
        var pc = dir === ACROSS ? 0 : 1;
        if (g.map.has(key(rr + pr, cc + pc))) return -1;
        if (g.map.has(key(rr - pr, cc - pc))) return -1;
      }
    }
    if (requireCross && cross === 0) return -1;
    return cross;
  }

  function placeWord(g, entry, r, c, dir, cross, source) {
    var dr = dir === ACROSS ? 0 : 1;
    var dc = dir === ACROSS ? 1 : 0;
    var bit = dir === ACROSS ? 1 : 2;
    var word = entry.w;
    for (var i = 0; i < word.length; i++) {
      var rr = r + dr * i, cc = c + dc * i, k = key(rr, cc);
      var isNew = !g.map.has(k);
      g.map.set(k, word[i]);
      g.dirs.set(k, (g.dirs.get(k) || 0) | bit);
      if (isNew) {
        var arr = g.byLetter.get(word[i]);
        if (!arr) { arr = []; g.byLetter.set(word[i], arr); }
        arr.push([rr, cc]);
        if (rr < g.minR) g.minR = rr;
        if (rr > g.maxR) g.maxR = rr;
        if (cc < g.minC) g.minC = cc;
        if (cc > g.maxC) g.maxC = cc;
      }
    }
    g.words.push({
      w: word, h: entry.h, cat: entry.c,
      r: r, c: c, dir: dir, cross: cross, source: source
    });
  }

  function scorePos(g, word, r, c, dir, cross) {
    var dr = dir === ACROSS ? 0 : 1;
    var dc = dir === ACROSS ? 1 : 0;
    var len = word.length;
    var nr0 = Math.min(g.minR, r), nr1 = Math.max(g.maxR, r + dr * (len - 1));
    var nc0 = Math.min(g.minC, c), nc1 = Math.max(g.maxC, c + dc * (len - 1));
    var newArea = (nr1 - nr0 + 1) * (nc1 - nc0 + 1);
    var oldArea = (g.maxR - g.minR + 1) * (g.maxC - g.minC + 1);
    var growth = Math.max(0, newArea - oldArea);
    var w = nc1 - nc0 + 1, h = nr1 - nr0 + 1;
    return cross * 14 - growth * 2.2 - Math.abs(w - h) * 0.8 - len * 0.7 + Math.random() * 2;
  }

  function findPlacements(g, word, requireCross) {
    var out = [];
    if (g.words.length === 0) {
      out.push({ r: 0, c: 0, dir: ACROSS, cross: 0, score: 0 });
      return out;
    }
    var seen = new Set();
    for (var i = 0; i < word.length; i++) {
      var cells = g.byLetter.get(word[i]);
      if (!cells) continue;
      for (var j = 0; j < cells.length; j++) {
        var rr = cells[j][0], cc = cells[j][1];
        for (var d = 0; d < 2; d++) {
          var dir = d === 0 ? ACROSS : DOWN;
          var r = dir === ACROSS ? rr : rr - i;
          var c = dir === ACROSS ? cc - i : cc;
          var sig = r + '|' + c + '|' + dir;
          if (seen.has(sig)) continue;
          seen.add(sig);
          var cross = canPlace(g, word, r, c, dir, requireCross);
          if (cross > 0) {
            out.push({ r: r, c: c, dir: dir, cross: cross, score: scorePos(g, word, r, c, dir, cross) });
          }
        }
      }
    }
    return out;
  }

  function pickPlacement(list) {
    if (list.length === 1) return list[0];
    list.sort(function (a, b) { return b.score - a.score; });
    var top = list.slice(0, Math.min(3, list.length));
    var weights = top.map(function (p, i) { return 1 / (i + 1.4); });
    var total = weights.reduce(function (s, x) { return s + x; }, 0);
    var roll = Math.random() * total;
    for (var i = 0; i < top.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return top[i];
    }
    return top[0];
  }

  function cloneGrid(g) {
    var c = {
      map: new Map(g.map),
      dirs: new Map(g.dirs),
      byLetter: new Map(),
      words: g.words.slice(),
      minR: g.minR, maxR: g.maxR, minC: g.minC, maxC: g.maxC
    };
    g.byLetter.forEach(function (v, key) { c.byLetter.set(key, v.slice()); });
    return c;
  }

  /* 온유 단어가 보물창고 단어와 글자를 하나도 안 나누면, 다리 역할 단어를 먼저 놓아 봅니다.
     놓은 뒤 정말 온유 단어가 이어지는지 미리 확인하고 고릅니다. */
  function placeBridge(g, userWord, bankEntries, used) {
    var letters = {};
    for (var i = 0; i < userWord.length; i++) letters[userWord[i]] = 1;
    var cands = bankEntries.filter(function (e) {
      if (used.has(e.w)) return false;
      for (var j = 0; j < e.w.length; j++) if (letters[e.w[j]]) return true;
      return false;
    });
    cands = shuffle(cands, Math.random).slice(0, 44);
    for (var c = 0; c < cands.length; c++) {
      var pls = findPlacements(g, cands[c].w, g.words.length > 0);
      if (!pls.length) continue;
      pls.sort(function (a, b) { return b.score - a.score; });
      for (var t = 0; t < Math.min(3, pls.length); t++) {
        var p = pls[t];
        var test = cloneGrid(g);
        placeWord(test, cands[c], p.r, p.c, p.dir, p.cross, 'bank');
        if (!findPlacements(test, userWord, true).length) continue;
        placeWord(g, cands[c], p.r, p.c, p.dir, p.cross, 'bank');
        used.add(cands[c].w);
        return true;
      }
    }
    return false;
  }

  /* 격자와 떨어지지 않게 놓되, 어쩔 수 없으면 빈 자리에 따로 놓습니다(작은 퍼즐 구역). */
  function findFreeSpot(g, word) {
    if (g.words.length === 0) return { r: 0, c: 0, dir: ACROSS, cross: 0 };
    var bases = [
      { r: g.maxR + 2, c: g.minC, dir: ACROSS },
      { r: g.minR, c: g.maxC + 2, dir: DOWN },
      { r: g.maxR + 2, c: g.minC, dir: DOWN },
      { r: g.minR, c: g.maxC + 2, dir: ACROSS },
      { r: g.minR - 2, c: g.minC, dir: ACROSS },
      { r: g.minR, c: g.minC - 2, dir: DOWN }
    ];
    var best = null, bestArea = Infinity;
    for (var i = 0; i < bases.length; i++) {
      for (var off = 0; off < 8; off++) {
        var r = bases[i].r, c = bases[i].c;
        if (bases[i].dir === ACROSS) c += off; else r += off;
        if (canPlace(g, word, r, c, bases[i].dir, false) < 0) continue;
        var dr = bases[i].dir === ACROSS ? 0 : 1;
        var dc = bases[i].dir === ACROSS ? 1 : 0;
        var nr0 = Math.min(g.minR, r), nr1 = Math.max(g.maxR, r + dr * (word.length - 1));
        var nc0 = Math.min(g.minC, c), nc1 = Math.max(g.maxC, c + dc * (word.length - 1));
        var area = (nr1 - nr0 + 1) * (nc1 - nc0 + 1);
        if (area < bestArea) {
          bestArea = area;
          best = { r: r, c: c, dir: bases[i].dir, cross: 0 };
        }
      }
    }
    return best;
  }

  /* 한 번 시도: 온유 단어 먼저(필요하면 다리 단어) → 보물창고로 채우기 */
  function attempt(userEntries, bankEntries, target) {
    var g = newGrid();
    var used = new Set();
    var userMiss = 0;
    var clusters = 0;

    var users = userEntries.slice().sort(function (a, b) { return b.w.length - a.w.length; });
    var pending = users.slice();

    // 온유 단어가 모두 들어갈 때까지: 바로 놓기 → 안 되면 다리 단어 놓고 다시 → 그래도 안 되면 빈 자리
    for (var round = 0; round < 8 && pending.length; round++) {
      var placedThisRound = 0;
      var next = [];
      for (var u = 0; u < pending.length; u++) {
        var e = pending[u];
        if (used.has(e.w)) continue;
        var pls = findPlacements(g, e.w, g.words.length > 0);
        if (pls.length) {
          var p = pickPlacement(pls);
          placeWord(g, e, p.r, p.c, p.dir, p.cross, 'user');
          used.add(e.w);
          placedThisRound++;
        } else {
          next.push(e);
        }
      }
      pending = next;
      if (!pending.length) break;
      var bridged = 0;
      for (var b = 0; b < pending.length; b++) {
        if (placeBridge(g, pending[b].w, bankEntries, used)) bridged++;
      }
      if (!placedThisRound && !bridged) break;
    }

    // 끝까지 못 이은 온유 단어는 따로 놓아서라도 꼭 넣습니다.
    pending.forEach(function (e) {
      if (used.has(e.w)) return;
      var spot = findFreeSpot(g, e.w);
      if (!spot) { userMiss++; return; }
      placeWord(g, e, spot.r, spot.c, spot.dir, 0, 'user');
      used.add(e.w);
      clusters++;
    });
    // 교차 없이 놓인 단어 수 = 퍼즐 구역 개수 - 1
    g.words.forEach(function (w) { if (w.cross === 0) clusters = Math.max(clusters, 1); });
    var detached = g.words.filter(function (w) { return w.cross === 0; }).length;

    userMiss = pending.filter(function (e) { return !used.has(e.w); }).length;

    // 보물창고로 목표 개수까지 (여러 바퀴) — 긴 단어를 먼저 놓아 격자를 촻촻하게
    for (var pass = 0; pass < 4 && g.words.length < target; pass++) {
      var deck = shuffle(bankEntries, Math.random);
      deck.sort(function (a, b) {
        var la = a.w.length >= 4 ? 0 : 1;
        var lb = b.w.length >= 4 ? 0 : 1;
        return la - lb;
      });
      var placedInPass = 0;
      for (var i = 0; i < deck.length; i++) {
        if (g.words.length >= target) break;
        var be = deck[i];
        if (used.has(be.w)) continue;
        var bpls = findPlacements(g, be.w, true);
        if (!bpls.length) continue;
        var bp = pickPlacement(bpls);
        placeWord(g, be, bp.r, bp.c, bp.dir, bp.cross, 'bank');
        used.add(be.w);
        placedInPass++;
      }
      if (!placedInPass) break;
    }

    var area = (g.maxR - g.minR + 1) * (g.maxC - g.minC + 1);
    var score = g.words.length * 1000 - area * 5 - userMiss * 8000 - detached * 1200;
    return { grid: g, score: score, userMiss: userMiss, area: area, detached: detached };
  }

  /* 좌표를 0부터 시작하도록 옮기고 번호를 붙입니다. */
  function finalize(g) {
    var minR = g.minR, minC = g.minC;
    var rows = g.maxR - minR + 1;
    var cols = g.maxC - minC + 1;

    var words = g.words.map(function (w, i) {
      return {
        id: i,
        w: w.w,
        h: w.h,
        cat: w.cat,
        source: w.source,
        dir: w.dir,
        r: w.r - minR,
        c: w.c - minC,
        cross: w.cross
      };
    });

    // 칸 정보
    var cellMap = new Map();
    g.map.forEach(function (ch, k) {
      var parts = k.split(',');
      var r = Number(parts[0]) - minR;
      var c = Number(parts[1]) - minC;
      cellMap.set(key(r, c), { r: r, c: c, ch: ch, num: 0, words: [] });
    });

    // 각 단어의 칸 연결
    words.forEach(function (w) {
      var dr = w.dir === ACROSS ? 0 : 1;
      var dc = w.dir === ACROSS ? 1 : 0;
      w.cells = [];
      for (var i = 0; i < w.w.length; i++) {
        var rr = w.r + dr * i, cc = w.c + dc * i;
        var cell = cellMap.get(key(rr, cc));
        if (!cell) throw new Error('칸이 없습니다: ' + rr + ',' + cc);
        cell.words.push(w.id);
        w.cells.push([rr, cc]);
      }
    });

    // 번호 매기기 (위→아래, 왼→오른쪽)
    var next = 0;
    var starts = new Map(); // "r,c" -> number
    function occupied(r, c) { return cellMap.has(key(r, c)); }
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var cell = cellMap.get(key(r, c));
        if (!cell) continue;
        var startsAcross = !occupied(r, c - 1) && occupied(r, c + 1);
        var startsDown = !occupied(r - 1, c) && occupied(r + 1, c);
        if (startsAcross || startsDown) {
          next++;
          cell.num = next;
          starts.set(key(r, c), next);
        }
      }
    }
    words.forEach(function (w) {
      w.num = starts.get(key(w.r, w.c)) || 0;
    });

    var cells = [];
    cellMap.forEach(function (cell) { cells.push(cell); });

    var across = words.filter(function (w) { return w.dir === ACROSS; })
      .sort(function (a, b) { return a.num - b.num; });
    var down = words.filter(function (w) { return w.dir === DOWN; })
      .sort(function (a, b) { return a.num - b.num; });

    return {
      rows: rows, cols: cols,
      cells: cells,
      words: words,
      across: across,
      down: down,
      stats: {
        total: words.length,
        user: words.filter(function (w) { return w.source === 'user'; }).length,
        bank: words.filter(function (w) { return w.source === 'bank'; }).length
      }
    };
  }

  function generate(userWords, categories, target, seed) {
    var rand = makeRand(seed);
    var oldRandom = Math.random;
    Math.random = rand; // 내부 스코어링도 같은 시드로
    try {
      var bank = (root.WORD_BANK || []).filter(function (e) {
        return !categories || !categories.length || categories.indexOf(e.c) >= 0;
      });
      var seen = {};
      var users = [];
      (userWords || []).forEach(function (u) {
        var w = (u.w || '').replace(/[^가-힣]/g, '');
        if (w.length < 2 || w.length > 6) return;
        if (seen[w]) return;
        seen[w] = 1;
        users.push({ w: w, h: u.h || '온유가 낸 비밀 단어!', c: 'user' });
      });
      var pool = bank.filter(function (e) { return !seen[e.w]; });

      var want = Math.max(target || 15, users.length);
      var best = null;
      var tries = 16;
      for (var t = 0; t < tries; t++) {
        var res = attempt(users, shuffle(pool, rand), want);
        if (!best || res.score > best.score) best = res;
        if (best.userMiss === 0 && best.grid.words.length >= want) {
          // 목표를 채웠고 온유 단어도 다 들어갔으면 두어 번 더 해 보고 마무리
          if (t >= 5) break;
        }
      }
      var puzzle = finalize(best.grid);
      puzzle.meta = {
        target: want,
        rejectedUsers: users.length !== (userWords || []).length
      };
      return puzzle;
    } finally {
      Math.random = oldRandom;
    }
  }

  /* 배치 규칙 자체 점검용 (테스트/디버그) */
  function validate(puzzle) {
    var problems = [];
    var map = new Map();
    puzzle.cells.forEach(function (c) { map.set(key(c.r, c.c), c.ch); });
    puzzle.words.forEach(function (w) {
      if (w.w.length < 2) problems.push('짧은 단어: ' + w.w);
      var dr = w.dir === ACROSS ? 0 : 1, dc = w.dir === ACROSS ? 1 : 0;
      if (map.has(key(w.r - dr, w.c - dc))) problems.push('앞칸이 참: ' + w.w);
      if (map.has(key(w.r + dr * w.w.length, w.c + dc * w.w.length))) problems.push('뒷칸이 참: ' + w.w);
      for (var i = 0; i < w.w.length; i++) {
        if (map.get(key(w.r + dr * i, w.c + dc * i)) !== w.w[i]) {
          problems.push('글자 불일치: ' + w.w + ' ' + i);
        }
      }
    });
    // 모든 단어가 교차로 이어져 있는지 (첫 단어·따로 놓인 단어 제외)
    var detached = 0;
    puzzle.words.forEach(function (w, i) {
      if (w.cross < 1) detached++;
    });
    puzzle.detached = detached;
    // 같은 단어 중복
    var seen = {};
    puzzle.words.forEach(function (w) {
      if (seen[w.w]) problems.push('중복 단어: ' + w.w);
      seen[w.w] = 1;
    });
    return problems;
  }

  root.PuzzleGen = { generate: generate, validate: validate, ACROSS: ACROSS, DOWN: DOWN };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.PuzzleGen;
  }
})(typeof window !== 'undefined' ? window : globalThis);
