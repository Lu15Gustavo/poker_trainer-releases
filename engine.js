// Motor de poker: cartas, avaliação de mãos, ranges e equity.
// Carta = inteiro 0..51. rank = c >> 2 (0 = 2 ... 12 = A), naipe = c & 3.
const Engine = (() => {
  const RANKS = '23456789TJQKA';
  const SUITS = ['s', 'h', 'd', 'c'];
  const SUIT_SYMBOL = { s: '♠', h: '♥', d: '♦', c: '♣' };
  const CATEGORY_NAMES = [
    'Carta alta', 'Um par', 'Dois pares', 'Trinca', 'Sequência',
    'Flush', 'Full house', 'Quadra', 'Straight flush'
  ];
  const RANK_NAMES_PT = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'Valete', 'Dama', 'Rei', 'Ás'];

  const rankOf = (c) => c >> 2;
  const suitOf = (c) => c & 3;
  const cardStr = (c) => RANKS[rankOf(c)] + SUITS[suitOf(c)];
  const parseCard = (s) => RANKS.indexOf(s[0].toUpperCase()) * 4 + SUITS.indexOf(s[1].toLowerCase());

  function rand(n) { return Math.floor(Math.random() * n); }
  function pick(arr) { return arr[rand(arr.length)]; }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function deck(exclude = []) {
    const ex = new Set(exclude);
    const d = [];
    for (let c = 0; c < 52; c++) if (!ex.has(c)) d.push(c);
    return d;
  }
  function deal(n, exclude = []) { return shuffle(deck(exclude)).slice(0, n); }

  // Encontra a carta mais alta de uma sequência numa máscara de ranks (bit 0 = 2 ... bit 12 = A).
  function straightHigh(mask) {
    const m = (mask << 1) | ((mask >> 12) & 1); // ás também vale como 1
    for (let top = 13; top >= 4; top--) {
      if (((m >> (top - 4)) & 0x1f) === 0x1f) return top - 1;
    }
    return -1;
  }

  // Avalia de 1 a 7 cartas. Retorna número: maior = melhor. Categoria = Math.floor(score / 16^5).
  const B = 16;
  const P5 = B ** 5;
  function score(cat, kickers) {
    let s = cat * P5;
    for (let i = 0; i < 5; i++) s += (kickers[i] !== undefined ? kickers[i] + 1 : 0) * B ** (4 - i);
    return s;
  }
  function evaluate(cards) {
    const rc = new Array(13).fill(0);
    const sc = [0, 0, 0, 0];
    const sm = [0, 0, 0, 0];
    let mask = 0;
    for (const c of cards) {
      const r = c >> 2, s = c & 3;
      rc[r]++; sc[s]++; sm[s] |= 1 << r; mask |= 1 << r;
    }
    // Straight flush / flush
    for (let s = 0; s < 4; s++) {
      if (sc[s] >= 5) {
        const sf = straightHigh(sm[s]);
        if (sf >= 0) return score(8, [sf]);
        const ks = [];
        for (let r = 12; r >= 0 && ks.length < 5; r--) if (sm[s] & (1 << r)) ks.push(r);
        // flush só perde para full/quadra; precisamos checar essas antes de retornar
        const flushScore = score(5, ks);
        const quadsOrFull = quadsFull(rc);
        return quadsOrFull !== null ? quadsOrFull : flushScore;
      }
    }
    const qf = quadsFull(rc);
    if (qf !== null) return qf;
    const st = straightHigh(mask);
    if (st >= 0) return score(4, [st]);
    const trips = [], pairs = [], singles = [];
    for (let r = 12; r >= 0; r--) {
      if (rc[r] === 3) trips.push(r);
      else if (rc[r] === 2) pairs.push(r);
      else if (rc[r] === 1) singles.push(r);
    }
    if (trips.length) return score(3, [trips[0], ...singles.slice(0, 2)]);
    if (pairs.length >= 2) {
      const rest = [...pairs.slice(2), ...singles].sort((a, b) => b - a);
      return score(2, [pairs[0], pairs[1], rest[0]]);
    }
    if (pairs.length === 1) return score(1, [pairs[0], ...singles.slice(0, 3)]);
    return score(0, singles.slice(0, 5));
  }
  function quadsFull(rc) {
    let quad = -1, trips = [], pairs = [];
    for (let r = 12; r >= 0; r--) {
      if (rc[r] === 4) quad = r;
      else if (rc[r] === 3) trips.push(r);
      else if (rc[r] === 2) pairs.push(r);
    }
    if (quad >= 0) {
      let k = -1;
      for (let r = 12; r >= 0; r--) if (r !== quad && rc[r] > 0) { k = r; break; }
      return score(7, [quad, k]);
    }
    if (trips.length && (trips.length > 1 || pairs.length)) {
      const second = Math.max(trips[1] !== undefined ? trips[1] : -1, pairs[0] !== undefined ? pairs[0] : -1);
      return score(6, [trips[0], second]);
    }
    return null;
  }
  const category = (s) => Math.floor(s / P5);

  // ---------- Notação de mãos (169 classes) ----------
  // "AKs", "AKo", "QQ"
  function handClass(c1, c2) {
    let r1 = rankOf(c1), r2 = rankOf(c2);
    if (r1 < r2) [r1, r2] = [r2, r1];
    if (r1 === r2) return RANKS[r1] + RANKS[r2];
    return RANKS[r1] + RANKS[r2] + (suitOf(c1) === suitOf(c2) ? 's' : 'o');
  }
  // Expande uma string de range ("22+,A2s+,KTo+,A5s-A2s,T9s") em um Set de classes.
  function parseRange(str) {
    const set = new Set();
    for (let tok of str.split(',')) {
      tok = tok.trim();
      if (!tok) continue;
      if (tok.includes('-')) {
        const [a, b] = tok.split('-');
        const hi = RANKS.indexOf(a[0]);
        const k1 = RANKS.indexOf(a[1]), k2 = RANKS.indexOf(b[1]);
        if (a[0] === a[1]) { // 99-66
          for (let r = Math.min(hi, RANKS.indexOf(b[0])); r <= Math.max(hi, RANKS.indexOf(b[0])); r++) set.add(RANKS[r] + RANKS[r]);
        } else {
          const t = a[2];
          for (let k = Math.min(k1, k2); k <= Math.max(k1, k2); k++) set.add(RANKS[hi] + RANKS[k] + t);
        }
        continue;
      }
      const plus = tok.endsWith('+');
      if (plus) tok = tok.slice(0, -1);
      const r1 = RANKS.indexOf(tok[0]), r2 = RANKS.indexOf(tok[1]);
      if (r1 === r2) {
        if (plus) for (let r = r1; r <= 12; r++) set.add(RANKS[r] + RANKS[r]);
        else set.add(tok);
      } else {
        const t = tok[2];
        if (plus) for (let k = r2; k < r1; k++) set.add(RANKS[r1] + RANKS[k] + t);
        else set.add(tok);
      }
    }
    return set;
  }
  function comboCount(cls) { return cls.length === 2 ? 6 : cls[2] === 's' ? 4 : 12; }
  function rangePercent(set) {
    let n = 0; for (const c of set) n += comboCount(c); return (n / 1326) * 100;
  }
  // Gera duas cartas concretas para uma classe de mão.
  function cardsForClass(cls) {
    const r1 = RANKS.indexOf(cls[0]), r2 = RANKS.indexOf(cls[1]);
    if (r1 === r2) {
      const [s1, s2] = shuffle([0, 1, 2, 3]);
      return [r1 * 4 + s1, r2 * 4 + s2];
    }
    if (cls[2] === 's') { const s = rand(4); return [r1 * 4 + s, r2 * 4 + s]; }
    const s1 = rand(4); let s2 = rand(4); while (s2 === s1) s2 = rand(4);
    return [r1 * 4 + s1, r2 * 4 + s2];
  }
  const ALL_CLASSES = (() => {
    const out = [];
    for (let i = 12; i >= 0; i--) for (let j = 12; j >= 0; j--) {
      if (i === j) out.push(RANKS[i] + RANKS[j]);
      else if (i > j) out.push(RANKS[i] + RANKS[j] + 's');
      else out.push(RANKS[j] + RANKS[i] + 'o');
    }
    return out;
  })();

  // ---------- Leitura de mão no board ----------
  // Outs para sequência ou melhor (quando a mão ainda não é sequência+).
  function drawOuts(hole, board) {
    if (board.length >= 5) return [];
    const cur = category(evaluate([...hole, ...board]));
    if (cur >= 4) return [];
    const outs = [];
    for (const c of deck([...hole, ...board])) {
      const cat = category(evaluate([...hole, ...board, c]));
      // só conta se a carta melhora a mão do jogador e não só o board
      if (cat >= 4 && category(evaluate([...board, c])) < 4) outs.push(c);
    }
    return outs;
  }
  // Classifica a mão em relação ao board: 'forte', 'overpair', 'toppair', 'midpair', 'fraca'
  function madeClass(hole, board) {
    const s = evaluate([...hole, ...board]);
    const cat = category(s);
    const bcat = category(evaluate(board));
    const maxBoard = Math.max(...board.map(rankOf));
    const holeRanks = hole.map(rankOf);
    // classifica um par que usa carta(s) do herói
    const pairClass = (pr) => {
      if (holeRanks[0] === holeRanks[1] && pr > maxBoard) return 'overpair';
      if (pr === maxBoard) return 'toppair';
      if (holeRanks.includes(pr)) return 'midpair';
      return 'fraca';
    };
    // Board pareado: "dois pares" em que um dos pares é o do board vale só um par do herói
    // (ex.: 99 em K-7-7 é um par médio, não uma mão forte). Com dois pares no board, só conta o par do herói
    // que entra na mão final (ex.: AK em K-7-7-4-4 é top pair; 22 em K-K-7-7 não é nada).
    if (cat === 2 && (bcat === 1 || bcat === 2)) {
      const bc = new Array(13).fill(0);
      board.forEach(c => bc[rankOf(c)]++);
      const all = new Array(13).fill(0);
      [...hole, ...board].forEach(c => all[rankOf(c)]++);
      const pairs = [];
      for (let r = 12; r >= 0; r--) if (all[r] >= 2) pairs.push(r);
      const heroPairs = (bcat === 2 ? pairs.slice(0, 2) : pairs).filter(r => bc[r] < 2);
      if (heroPairs.length >= 2) return 'forte'; // o herói fez dois pares de verdade
      if (heroPairs.length === 1) return pairClass(heroPairs[0]);
      return 'fraca';
    }
    if (cat >= 2 && cat > bcat) return 'forte';
    // Board já com sequência, flush, full ou melhor: só é forte quem melhora o que está na mesa. No flush,
    // é preciso a Dama do naipe ou maior, porque qualquer carta mais alta do naipe ganha.
    if (cat >= 4 && cat === bcat && s > evaluate(board)) {
      if (cat !== 5) return 'forte';
      const suit = suitOf(board[0]);
      return Math.max(...hole.filter(c => suitOf(c) === suit).map(rankOf)) >= 10 ? 'forte' : 'fraca';
    }
    if (cat === 1 && bcat === 0) return pairClass(Math.floor(s / B ** 4) % B - 1);
    return 'fraca';
  }
  function describeHand(hole, board) {
    const s = evaluate([...hole, ...board]);
    return CATEGORY_NAMES[category(s)];
  }

  // ---------- Equity ----------
  // villainCombos: [{cards:[a,b], w:peso}]. Exata no river e no turn; Monte Carlo no flop/preflop.
  function equityVsRange(hole, board, villainCombos, iterations = 6000, exact = true) {
    const dead = new Set([...hole, ...board]);
    const combos = villainCombos.filter(v => !dead.has(v.cards[0]) && !dead.has(v.cards[1]));
    // sem nenhuma mão possível no range não há equity: quem chama decide (antes devolvia 50% em silêncio)
    if (!combos.length) return null;
    let win = 0, total = 0;
    const toCome = 5 - board.length;
    // No flop (2 cartas por vir) a conta exata cabe no tempo quando o range é pequeno o bastante;
    // assim a resposta certa não muda entre uma vez e outra.
    if (exact && toCome === 2 && combos.length <= 600) {
      // a força da sua mão em cada turn e river é a mesma contra qualquer combo: calcula uma vez só
      const all = deck([...dead]), hv = new Float64Array(52 * 52), hc = [...hole, ...board, 0, 0];
      for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) { hc[5] = all[a]; hc[6] = all[b]; hv[all[a] * 52 + all[b]] = evaluate(hc); }
      for (const v of combos) {
        const rest = deck([...dead, ...v.cards]);
        const vc = [...v.cards, ...board, 0, 0];
        let w = 0, n = 0;
        for (let a = 0; a < rest.length; a++) for (let b = a + 1; b < rest.length; b++) {
          vc[5] = rest[a]; vc[6] = rest[b];
          const h = hv[rest[a] * 52 + rest[b]], vv = evaluate(vc);
          w += h > vv ? 1 : h === vv ? 0.5 : 0; n++;
        }
        win += v.w * w / n; total += v.w;
      }
      return win / total;
    }
    if (toCome <= 1) {
      for (const v of combos) {
        const used = new Set([...dead, ...v.cards]);
        const runouts = toCome === 0 ? [[]] : deck([...used]).map(c => [c]);
        for (const r of runouts) {
          const b = [...board, ...r];
          const h = evaluate([...hole, ...b]), vv = evaluate([...v.cards, ...b]);
          win += v.w * (h > vv ? 1 : h === vv ? 0.5 : 0);
          total += v.w;
        }
      }
      return win / total;
    }
    const cum = []; let acc = 0;
    for (const v of combos) { acc += v.w; cum.push(acc); }
    for (let i = 0; i < iterations; i++) {
      const x = Math.random() * acc;
      let lo = 0, hi = cum.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < x) lo = mid + 1; else hi = mid; }
      const v = combos[lo];
      const rest = shuffle(deck([...dead, ...v.cards])).slice(0, toCome);
      const b = [...board, ...rest];
      const h = evaluate([...hole, ...b]), vv = evaluate([...v.cards, ...b]);
      win += h > vv ? 1 : h === vv ? 0.5 : 0;
      total++;
    }
    return win / total;
  }
  // Equity contra cada combo em separado, no turn ou no river (conta exata). Com ela, a equity contra
  // qualquer parte do range (quem aposta, quem paga) sai de uma média ponderada, sem simular de novo.
  function equityByCombo(hole, board, combos) {
    const dead = [...hole, ...board];
    if (board.length === 5) {
      const h = evaluate(dead);
      return combos.map(v => { const x = evaluate([...v.cards, ...board]); return h > x ? 1 : h === x ? 0.5 : 0; });
    }
    const next = deck(dead), hv = next.map(c => evaluate([...dead, c]));
    return combos.map(v => {
      const vc = [...v.cards, ...board, 0];
      let w = 0, n = 0;
      for (let i = 0; i < next.length; i++) {
        const c = next[i];
        if (c === v.cards[0] || c === v.cards[1]) continue;
        vc[6] = c;
        const x = evaluate(vc);
        w += hv[i] > x ? 1 : hv[i] === x ? 0.5 : 0; n++;
      }
      return w / n;
    });
  }
  // Equity contra vários oponentes (cada um com seu range). Monte Carlo.
  // Vitória = melhor que todos; empate divide o pote entre os empatados.
  function equityMulti(hole, board, ranges, iterations = 4000, cardsToCome = null) {
    if (ranges.length === 1 && cardsToCome === null) return equityVsRange(hole, board, ranges[0], iterations);
    const dead0 = new Set([...hole, ...board]);
    const prepared = ranges.map(r => {
      const combos = r.filter(v => !dead0.has(v.cards[0]) && !dead0.has(v.cards[1]));
      const cum = []; let acc = 0;
      for (const v of combos) { acc += v.w; cum.push(acc); }
      return { combos, cum, acc };
    });
    if (prepared.some(p => !p.combos.length)) return null;
    const sample = (p) => {
      const x = Math.random() * p.acc;
      let lo = 0, hi = p.cum.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (p.cum[mid] < x) lo = mid + 1; else hi = mid; }
      return p.combos[lo].cards;
    };
    const toCome = cardsToCome === null ? 5 - board.length : cardsToCome;
    let win = 0, n = 0;
    for (let it = 0; it < iterations; it++) {
      const used = new Set(dead0);
      const opp = [];
      // Se duas mãos sorteadas repetem carta, sorteia TODAS de novo: trocar só a última daria peso demais ao
      // range de quem é sorteado primeiro.
      let ok = false;
      for (let t = 0; t < 40 && !ok; t++) {
        used.clear(); for (const c of dead0) used.add(c);
        opp.length = 0; ok = true;
        for (const p of prepared) {
          const c = sample(p);
          if (used.has(c[0]) || used.has(c[1])) { ok = false; break; }
          used.add(c[0]); used.add(c[1]); opp.push(c);
        }
      }
      if (!ok) continue;
      const rest = toCome ? shuffle(deck([...used])).slice(0, toCome) : [];
      const b = [...board, ...rest];
      const h = evaluate([...hole, ...b]);
      let best = h, ties = 1, beaten = false;
      for (const o of opp) {
        const v = evaluate([...o, ...b]);
        if (v > h) { beaten = true; break; }
        if (v === h) ties++;
      }
      if (!beaten) win += 1 / ties;
      n++;
    }
    return n ? win / n : null;
  }
  function allCombos(exclude = []) {
    const d = deck(exclude), out = [];
    for (let i = 0; i < d.length; i++) for (let j = i + 1; j < d.length; j++) out.push([d[i], d[j]]);
    return out;
  }
  // Equity de mão vs mão aleatória ou vs range de classes no pré-flop (Monte Carlo).
  // Usa a matriz pré-calculada (tools/equity-matrix.js) quando ela está carregada: resultado fixo e instantâneo.
  const EQ = (typeof EquityData !== 'undefined') ? EquityData
    : (typeof require !== 'undefined' ? (() => { try { return require('./equity-data.js'); } catch (_) { return null; } })() : null);
  const EQ_IDX = EQ ? new Map(EQ.classes.map((c, i) => [c, i])) : null;
  // combos de uma classe que não usam as cartas do herói
  function liveCombos(cls, hole) {
    const r1 = RANKS.indexOf(cls[0]), r2 = RANKS.indexOf(cls[1]);
    let n = 0;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      if (r1 === r2 ? a >= b : (cls[2] === 's' ? a !== b : a === b)) continue;
      const c1 = r1 * 4 + a, c2 = r2 * 4 + b;
      if (hole.includes(c1) || hole.includes(c2)) continue;
      n++;
    }
    return n;
  }
  // Equity média de uma classe contra outra (matriz fixa); null se a matriz não estiver carregada.
  function classEquity(a, b) {
    if (!EQ) return null;
    const i = EQ_IDX.get(a), j = EQ_IDX.get(b);
    return i === undefined || j === undefined ? null : EQ.m[i * EQ.classes.length + j] / 10000;
  }
  function equityVsClasses(hole, classSet, iterations = 4000) {
    if (EQ) {
      const hi = EQ_IDX.get(handClass(hole[0], hole[1])), N = EQ.classes.length;
      let w = 0, t = 0;
      for (const cls of classSet) {
        const j = EQ_IDX.get(cls); if (j === undefined) continue;
        const k = liveCombos(cls, hole); if (!k) continue;
        w += k * EQ.m[hi * N + j] / 10000; t += k;
      }
      if (t) return w / t;
    }
    const combos = [];
    for (const [a, b] of allCombos(hole)) if (classSet.has(handClass(a, b))) combos.push({ cards: [a, b], w: 1 });
    return equityVsRange(hole, [], combos, iterations);
  }

  // ---------- Textura do board ----------
  function textureOf(board) {
    const flop = board.slice(0, 3);
    const ranks = flop.map(rankOf).sort((a, b) => b - a);
    const suits = flop.map(suitOf);
    const sc = [0, 0, 0, 0]; suits.forEach(x => sc[x]++);
    const maxSuit = Math.max(...sc);
    const paired = new Set(ranks).size < 3;
    const uniq = [...new Set(ranks)];
    const span = uniq.length === 3 ? ranks[0] - ranks[2] : 99;
    const wheelSpan = ranks[0] === 12 ? Math.max(...uniq.filter(r => r !== 12).map(r => r + 1)) : 99; // A como 1
    const connected = !paired && (span <= 4 || wheelSpan <= 4);
    const high = ranks[0];
    const broadways = ranks.filter(r => r >= 8).length; // T ou maior
    // duas cartas a até 2 de distância, de 7 para cima: já dá draw de sequência (ex.: Q-8-7, J-9-5)
    const near = ranks.some((r, i) => i && r >= 5 && ranks[i - 1] !== r && ranks[i - 1] - r <= 2);
    let kind, label;
    if (maxSuit === 3) { kind = 'monotone'; label = 'monotone (três cartas do mesmo naipe)'; }
    else if (paired) { kind = 'paired'; label = 'pareado'; }
    else if (high === 12 && !(maxSuit === 2 && connected)) { kind = 'ace'; label = maxSuit === 2 ? 'Ás alto, com flush draw possível' : 'Ás alto'; }
    else if (connected && high <= 8 && maxSuit <= 2) { kind = 'middle'; label = 'cartas médias/baixas conectadas'; }
    else if (maxSuit === 2 && (connected || near || broadways >= 2)) { kind = 'wet'; label = 'molhado (draws de flush e sequência)'; }
    else if (high >= 10 && !connected) { kind = 'drytop'; label = maxSuit === 2 ? 'carta alta, com flush draw possível' : near ? 'carta alta, com draw de sequência possível' : 'carta alta seco'; }
    else if (connected) { kind = 'wet'; label = 'conectado (muitos draws de sequência)'; }
    else {
      kind = 'dry';
      const alt = high >= 9 ? 'Valete alto' : 'cartas baixas';
      label = maxSuit === 2 ? `${alt}, com flush draw possível` : near ? `${alt}, com draw de sequência possível` : high >= 9 ? 'seco, Valete alto' : 'seco e baixo';
    }
    // seco de verdade: três naipes diferentes e nenhuma dupla perto
    const dry = (kind === 'dry' || kind === 'drytop') && maxSuit === 1 && !near;
    return { kind, label, dry, paired, monotone: maxSuit === 3, twoTone: maxSuit === 2, connected, high };
  }

  // ---------- ICM (Malmuth-Harville) ----------
  function icm(stacks, payouts) {
    const n = stacks.length;
    const eq = new Array(n).fill(0);
    function rec(remaining, place, prob) {
      if (place >= payouts.length || remaining.length === 0) return;
      const tot = remaining.reduce((a, i) => a + stacks[i], 0);
      for (const i of remaining) {
        if (stacks[i] <= 0) continue;
        const p = prob * stacks[i] / tot;
        eq[i] += p * payouts[place];
        rec(remaining.filter(j => j !== i), place + 1, p);
      }
    }
    rec([...Array(n).keys()].filter(i => stacks[i] > 0), 0, 1);
    return eq;
  }

  // Formatos que o app oferece. O app de celular define POKER_FORMATS antes de carregar o motor
  // (web/formatos.js) e fica só com torneio; sem essa definição valem os dois.
  const FORMATS_ON = globalThis.POKER_FORMATS || ['cash', 'tournament'];
  const SO_TORNEIO = !FORMATS_ON.includes('cash');

  return {
    FORMATS_ON, SO_TORNEIO, RANKS, SUITS, SUIT_SYMBOL, CATEGORY_NAMES, RANK_NAMES_PT,
    rankOf, suitOf, cardStr, parseCard, rand, pick, shuffle, deck, deal,
    evaluate, category, handClass, parseRange, rangePercent, cardsForClass, comboCount, ALL_CLASSES,
    drawOuts, madeClass, describeHand, textureOf, equityVsRange, equityByCombo, equityMulti, equityVsClasses, classEquity, allCombos, icm,
  };
})();
if (typeof module !== 'undefined') module.exports = Engine;
