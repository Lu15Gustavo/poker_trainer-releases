// Geradores de exercícios. Cada gerador devolve:
// { module, format, subtype, title, notes:[{label,value}], table, hero:[cartas], board:[cartas],
//   question, options:[{id,label}], explanation (HTML), e uma destas formas de avaliação:
//   evs:{id:valor} + unit + tol:{ok,inacc}  → avaliado pela perda de EV
//   grades:{id:'best'|'ok'|'inacc'|'blunder'} → avaliação por tabela (estratégia mista, tamanhos)
//   correct:[ids] → pergunta numérica (certo ou errado) }
// finalize(ex) preenche ex.best e ex.correct (ids que contam como acerto).
const Exercises = (() => {
  const E = (typeof Engine !== 'undefined') ? Engine : require('./engine.js');
  const N = (typeof NashData !== 'undefined') ? NashData : require('./nash-data.js');
  const { pick, rand, shuffle } = E;
  const SO = E.SO_TORNEIO; // só torneio (app de celular): os textos e os spots que citam cash mudam

  const pct = (x, d = 1) => (x * 100).toFixed(d).replace('.', ',') + '%';
  const num = (x, d = 1) => Number(x.toFixed(d)).toLocaleString('pt-BR');
  const bb = (x) => num(x, 1) + ' BB';
  const money = (v) => '$' + Number(v.toFixed(0)).toLocaleString('pt-BR');
  const sgn = (v, unit = 'BB') => unit !== '$' && Math.abs(v) < 0.005 ? '0 BB' : unit === '$'
    ? (v >= 0 ? '+' : '−') + money(Math.abs(v))
    : (v >= 0 ? '+' : '−') + num(Math.abs(v), 2) + ' BB';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const round1 = (x) => Math.round(x * 10) / 10;

  // A mão escrita por extenso, com o código ao lado: "Dama e Valete do mesmo naipe (QJs)", "Par de 9 (99)"
  const nomeMao = (cls) => {
    const [a, b] = [cls[0], cls[1]].map(c => E.RANK_NAMES_PT[E.RANKS.indexOf(c)]);
    return `${cls[0] === cls[1] ? `Par de ${a}` : `${a} e ${b} de ${cls[2] === 's' ? 'um só naipe' : 'naipes diferentes'}`} (${cls})`;
  };
  // Frase curta do porquê numa decisão de pagar/desistir.
  const whyEq = (eq, req, icm = false) => eq >= req
    ? `Pagar: sua equity (${pct(eq)}) é maior que a necessária${icm ? ' pelo ICM' : ''} (${pct(req)}).`
    : `Desistir: sua equity (${pct(eq)}) é menor que a necessária${icm ? ' pelo ICM' : ''} (${pct(req)}).`;

  // ---------- explicações didáticas (v0.14): passo a passo, "1 vez a cada N" e "imagine 100 vezes" ----------
  const oneIn = (p) => { if (!(p > 0)) return 'nunca'; const n = 1 / p; return `1 vez a cada ${num(n, n < 10 ? 1 : 0)}`; };
  const teach = (items, title = 'Passo a passo') => `<div class="teach"><b class="teach-h">${title}</b><ol class="steps">${items.map(i => `<li>${i}</li>`).join('')}</ol></div>`;
  const plainP = (html) => `<p class="plain"><b>Em palavras simples:</b> ${html}</p>`;
  // eq = chance de ganhar; win = o que você ganha quando ganha; lose = o que perde quando perde
  const hundred = (eq, win, lose, what = 'pagar') => {
    const n = Math.round(eq * 100), w = n * win, l = (100 - n) * lose, tot = Math.abs(w - l) < 0.5 ? 0 : w - l;
    const bb = (v) => num(v, 0) + ' BB';
    return `<p class="plain"><b>Imagine ${what} 100 vezes:</b> você ganha umas ${n} vezes, ${num(win)} BB cada = ${bb(w)}; e perde umas ${100 - n}, ${num(lose)} BB cada = ${bb(l)}. ` +
      (tot === 0 ? `Saldo: ${bb(w)} − ${bb(l)} = <b>0 BB</b>. Empate no longo prazo.</p>`
      : `Saldo: ${bb(w)} − ${bb(l)} = <b>${tot > 0 ? '+' : '−'}${bb(Math.abs(tot))}</b> em 100 vezes, ou cerca de <b>${tot > 0 ? '+' : '−'}${num(Math.abs(tot) / 100, 1)} BB</b> por vez. ${tot > 0 ? 'Lucro no longo prazo.' : 'Prejuízo no longo prazo.'}</p>`);
  };

  // Nome da mão. Quando a força toda está na mesa (par, dois pares...), diz isso: "Um par" enganava quem não tem nada.
  function handName(hole, board) {
    const nome = E.describeHand(hole, board), cat = E.category(E.evaluate([...hole, ...board]));
    if (cat && board.length >= 3 && cat === E.category(E.evaluate(board)) && E.madeClass(hole, board) === 'fraca') return [4, 5, 6, 8].includes(cat) ? `${nome} (da mesa)` : `carta alta (${nome.toLowerCase()} na mesa)`;
    return nome;
  }

  // ======================= AVALIAÇÃO =======================
  const GRADE_LABEL = { best: 'Melhor jogada', ok: 'Correta', inacc: 'Imprecisão', blunder: 'Erro grave', timeout: 'Tempo esgotado' };
  const OK_GRADES = ['best', 'ok'];

  // Equity sem nenhuma mão possível no range (cartas mortas) não existe: o gerador sorteia outro spot.
  class NoCombos extends Error {}
  const need = (v) => { if (v === null || !Number.isFinite(v)) throw new NoCombos('sem combos'); return v; };
  const eqMulti = (...a) => need(E.equityMulti(...a));
  const eqRange = (...a) => need(E.equityVsRange(...a));
  const eqClasses = (...a) => need(E.equityVsClasses(...a));

  // ---------- "Ver o range" (v0.19): grade 13×13 com o peso de cada classe (0 a 1) ----------
  function rangeOfSet(set, title, note) {
    const weights = {}; for (const c of set) weights[c] = 1;
    return { title, weights, pct: E.rangePercent(set), note };
  }
  // A partir de combos com peso ({cards, w}): peso médio de cada classe entre os combos possíveis.
  // dead = cartas que você vê: a classe conta também os combos que ficaram fora do range (ex.: só A7 de copas).
  function rangeOfCombos(list, title, note, dead = []) {
    const tot = {}, cnt = {}; let sum = 0;
    for (const c of list) { const k = E.handClass(c.cards[0], c.cards[1]); tot[k] = (tot[k] || 0) + c.w; sum += c.w; }
    for (const [a, b] of E.allCombos(dead)) { const k = E.handClass(a, b); cnt[k] = (cnt[k] || 0) + 1; }
    const weights = {};
    for (const k in tot) { const w = tot[k] / cnt[k]; if (w > 0.02) weights[k] = Math.round(clamp(w, 0, 1) * 100) / 100; }
    return { title, weights, pct: sum / 1326 * 100, note };
  }

  // ---------- de onde vem cada resposta (linha "Fonte" depois de responder) ----------
  const SRC = {
    preCash: 'Ranges pré-flop: aproximações de charts de solver para 100 BB (GTO Wizard, Upswing), simplificadas em classes de mão. EV estimado pelo app com a equity exata contra o range e a realização de equity por posição.',
    preFundo: 'Ranges pré-flop de início de torneio (stack fundo, sem ante): aproximações de charts de solver para 100 BB, simplificadas em classes de mão.',
    preMtt: 'Ranges de torneio com BB ante: aproximações de charts de solver para 20 a 40 BB. Chip EV (sem ICM).',
    nash: 'Equilíbrio de Nash em chip EV calculado pelo próprio app (tools/build-nash.js), 3 a 20 BB, com e sem BB ante. Fica perto das tabelas publicadas (ex.: SB contra BB com 10 BB, sem ante, empurra ~58% das mãos).',
    icm: 'ICM pelo modelo Malmuth-Harville (o mesmo do ICMIZER e do HoldemResources). No PKO, metade do bounty vira dinheiro na hora; a outra metade vai para a sua cabeça.',
    reshove: 'All-in contra open: equilíbrio entre o range de all-in e o call de quem abriu, calculado pelo app (chip EV).',
    post: 'Ranges pós-flop: modelo do app a partir do range pré-flop, do tipo de jogador, da textura e do tamanho da aposta. Equity por simulação contra esse range.',
    cbet: 'Estratégia de c-bet por textura: resumo de estudos de solver publicados (GTO Wizard, "Flop heuristics"). Frequências aproximadas.',
    size: 'Tamanho no river: o vilão defende pelo MDF com a parte de cima do range e desiste um pouco mais que isso contra apostas grandes (tendência medida em bancos de mãos de limites baixos).',
    pot: 'Pot odds: preço ÷ pote final. Outs contados com as cartas que faltam de verdade (a regra do 2 e do 4 é só atalho).',
    ev: 'Fórmulas de EV, MDF = pote ÷ (pote + aposta) e fold necessário do blefe = aposta ÷ (pote + aposta).',
    read: 'Leitura de range: ranges pré-flop de solver filtrados rua a rua pelo modelo do app.',
    combos: 'Combinações: 6 por par, 4 suited e 12 offsuit por classe, menos as cartas que você já vê.',
    spr: 'Faixas de SPR inspiradas em "Professional No-Limit Hold\'em" (Ed Miller, Matt Flynn e Sunny Mehta).',
  };
  const SOURCES = {
    rfi: SRC.preCash, open_size: SRC.preCash, bb_defense: SRC.preCash, abrir_cash: SRC.preCash, pre_vs_open: SRC.preCash, sb_vs_open: SRC.preCash,
    vs_3bet: SRC.preCash, vs_4bet: SRC.preCash, iso_limp: SRC.preCash, mao_pre: SRC.preCash,
    mtt_open: SRC.preMtt, abrir_mtt: SRC.preMtt, nash_push: SRC.nash, nash_call: SRC.nash, abrir_push: SRC.nash, mtt_reshove: SRC.reshove,
    nash_icm: SRC.icm, icm_call: SRC.icm, icm_pko: SRC.icm, allin_call: SRC.icm, satellite: SRC.icm,
    call_vs_range: SRC.post, call_multiway: SRC.post, post_vs_bet: SRC.post, mao_flop: SRC.cbet, mao_turn: SRC.post, mao_river: SRC.post, mao_turn_bet: SRC.post, mao_river_bet: SRC.size,
    cbet: SRC.cbet, cbet_oop: SRC.cbet, cbet_multi: SRC.cbet, bet_size: SRC.size,
    required_equity: SRC.pot, call_fold: SRC.pot, mdf: SRC.ev, ev_call: SRC.ev, ev_call_multiway: SRC.ev, bluff_breakeven: SRC.ev, ev_bluff: SRC.ev,
    read_main: SRC.read, read_bluff: SRC.read, read_ahead: SRC.read, read_hand: SRC.read, combos: SRC.combos,
    spr_calc: SRC.spr, spr_need: SRC.spr, spr_commit: SRC.spr,
  };
  if (SO) { for (const k in SOURCES) if (SOURCES[k] === SRC.preCash) SOURCES[k] = SRC.preMtt; SOURCES.abrir_cash = SRC.preFundo; }

  // ---------- treino dirigido (v0.19): posição e stack pedidos pelo usuário ----------
  // FORCE só vale durante um generate(..., { force }); os geradores que entendem posição/stack leem daqui.
  let FORCE = {};
  const forcedN = (pos, sizes) => { const ok = sizes.filter(n => POSITIONS[n].includes(pos)); return ok.length ? pick(ok) : null; };
  const nearestOf = (arr, v) => arr.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a);

  // Realização de equity por situação: em posição você realiza mais; fora de posição, em pote multiway e
  // nas ruas iniciais, menos. No river não há mais cartas: realiza tudo.
  function realization({ ip = true, street = 3, multiway = false, threeBet = false } = {}) {
    if (street >= 5) return 1;
    let r = street === 4 ? (ip ? 0.97 : 0.88) : (ip ? 0.94 : 0.8);
    if (multiway) r *= 0.93;
    if (threeBet) r = Math.min(1, r + 0.03); // SPR menor: menos ruas de aposta para ser empurrado da mão
    return r;
  }

  function finalize(ex) {
    if (!ex.source && SOURCES[ex.subtype]) ex.source = SOURCES[ex.subtype];
    if (ex.evs) {
      const ids = Object.keys(ex.evs);
      const max = Math.max(...ids.map(i => ex.evs[i]));
      ex.best = ids.filter(i => max - ex.evs[i] < 1e-9);
      ex.correct = ids.filter(i => max - ex.evs[i] <= ex.tol.ok + 1e-9);
      const label = (id) => (ex.options.find(o => o.id === id) || {}).label || id;
      const fmt = (v) => ex.unit === '$' ? money(v) : sgn(v, ex.unit);
      ex.explanation += `<p class="evs">${ex.unit === '$' ? 'Valor esperado em dinheiro' : 'EV em relação a desistir'}: ` +
        ids.map(i => `${label(i).replace(/ \(.*\)$/, '')} <b>${fmt(ex.evs[i])}</b>`).join(' · ') + '</p>';
      // em palavras simples: a diferença entre a melhor e a segunda melhor em 100 repetições
      const sorted = ids.slice().sort((a, b) => ex.evs[b] - ex.evs[a]);
      if (sorted.length >= 2 && !/Imagine /.test(ex.explanation)) {
        const d = (ex.evs[sorted[0]] - ex.evs[sorted[1]]) * 100;
        const nm = (i) => label(i).replace(/ \(.*\)$/, '');
        const amt = ex.unit === '$' ? `${money(d)} a mais de prêmio esperado` : `${num(d, 0)} BB a mais`;
        if (d > (ex.unit === '$' ? 0.5 : 0.5)) ex.explanation += `<p class="plain"><b>Em palavras simples:</b> se esta mesma situação se repetisse 100 vezes, <b>${nm(sorted[0])}</b> renderia uns ${amt} do que ${nm(sorted[1]).toLowerCase()}.</p>`;
        else ex.explanation += `<p class="plain"><b>Em palavras simples:</b> ${nm(sorted[0])} e ${nm(sorted[1]).toLowerCase()} rendem quase o mesmo aqui; é uma decisão apertada.</p>`;
      }
    } else if (ex.grades) {
      const ids = Object.keys(ex.grades);
      ex.best = ids.filter(i => ex.grades[i] === 'best');
      ex.correct = ids.filter(i => OK_GRADES.includes(ex.grades[i]));
    } else {
      ex.best = ex.correct.slice();
    }
    if (typeof ex.why === 'function') ex.why = ex.why(ex.best);
    return ex;
  }

  // Devolve a nota da resposta: { grade, loss, unit, label, ok }
  function grade(ex, id) {
    // Tempo esgotado: categoria própria (fora do acerto e do nível), mas a perda conta como a da pior opção.
    if (id === '__timeout') {
      const vals = ex.evs ? Object.values(ex.evs) : null;
      const loss = vals ? Math.max(...vals) - Math.min(...vals) : null;
      return { grade: 'timeout', loss, unit: vals ? ex.unit : null, label: 'Tempo esgotado', ok: false, timeout: true };
    }
    if (ex.evs) {
      const max = Math.max(...Object.values(ex.evs));
      const loss = Math.max(0, max - (ex.evs[id] ?? -Infinity));
      const g = loss < 1e-9 ? 'best' : loss <= ex.tol.ok + 1e-9 ? 'ok' : loss <= ex.tol.inacc + 1e-9 ? 'inacc' : 'blunder';
      return { grade: g, loss, unit: ex.unit, label: GRADE_LABEL[g], ok: OK_GRADES.includes(g) };
    }
    if (ex.grades) {
      const g = ex.grades[id] || 'blunder';
      return { grade: g, loss: null, unit: null, label: GRADE_LABEL[g], ok: OK_GRADES.includes(g) };
    }
    const ok = ex.correct.includes(id);
    return { grade: ok ? 'best' : 'blunder', loss: null, unit: null, label: ok ? 'Correto' : 'Errado', ok };
  }

  // Tolerância do cash: fração do pote final. No flop o erro custa menos (ainda há ruas para corrigir).
  function cashTol(finalPot, street) {
    const ok = finalPot * ({ 3: 0.02, 4: 0.015, 5: 0.01 }[street] || 0.015);
    return { ok, inacc: ok * 3 };
  }

  // ======================= NÍVEL DE DIFICULDADE =======================
  // 1 = decisões claras ... 5 = decisões apertadas. O app define o nível por módulo conforme os acertos.
  let LEVEL = 3;
  const lv = (arr) => arr[clamp(LEVEL, 1, 5) - 1];
  // Ordena do mais fácil (folga grande) ao mais difícil e escolhe pela posição do nível, com um pouco de sorteio.
  function pickByLevel(arr, easeFn) {
    const s = arr.slice().sort((a, b) => easeFn(b) - easeFn(a));
    const base = (LEVEL - 1) / 4 * (s.length - 1);
    return s[clamp(Math.round(base + (Math.random() - 0.5) * s.length / 5), 0, s.length - 1)];
  }

  // O que o sorteio está procurando agora: o tipo de spot (SUB) e qual resposta deve ser a melhor (WANT).
  // Sem isso cada gerador caía quase sempre na mesma resposta (ver ANSWER_MIX).
  let SUB = null, WANT = null;
  // Escolhas sorteadas uma vez por exercício e iguais em todas as tentativas de generate: sem isso, a busca
  // pela dificuldade do nível escolheria também a resposta (nos níveis fáceis, quase só mãos fortes que apostam).
  let PLAN = null;
  const newPlan = () => {
    const value = Math.random() < 0.5, flop = pick(['check', 'small', 'big']), strong = value && flop !== 'check';
    // u: o BB aposta ou dá check; end: a mão acaba com a aposta ou segue; bet e check: a melhor resposta a cada um.
    // Com mão de valor no flop, quase nunca a melhor é desistir depois; sem ela, quase nunca é aumentar.
    const street = () => ({ u: Math.random(), end: Math.random(),
      bet: weighted(strong ? { fold: 15, call: 40, raise: 45 } : { fold: 45, call: 30, raise: 25 }),
      check: weighted(strong ? { check: 25, small: 30, big: 45 } : { check: 50, small: 25, big: 25 }) });
    return { value, clear: Math.random() < 0.65, flop, vt: pick(['tight', 'regular', 'regular', 'agressivo']), inside: Math.random() < 0.67, turn: street(), river: street() };
  };
  const wants = (id) => WANT ? WANT === id : Math.random() < 0.5;
  // Candidatos em que a resposta pedida (pagar ou desistir) é a certa com folga; null se não há nenhum.
  function pickSide(cands, evFn, tolFn, wantCall) {
    const side = cands.filter(c => { const v = evFn(c); return Math.abs(v) > tolFn(c).ok && (v > 0) === wantCall; });
    return side.length ? pickByLevel(side, c => Math.abs(evFn(c)) / tolFn(c).inacc) : null;
  }
  // Busca rápida dentro de um gerador: sorteia rascunhos ({ evs, tol }) até achar um com a resposta pedida e
  // a dificuldade do nível. No desafio do dia não há limite de tempo (o spot precisa sair igual para todos).
  let NO_CLOCK = false;
  // Quanto tempo a busca pela dificuldade pode levar (1 = o normal). As fases altas da Jornada pedem mais, porque
  // decisão apertada é rara: sem tempo, sobra um spot mais fácil do que o nível promete.
  let PACE = 1;
  // As primeiras fases da Jornada: um adversário só e nada de ICM, para a conta do preço aparecer sozinha
  let FACIL = false;
  function search(draft, tries = 14, ms = 160) {
    const t0 = Date.now();
    let best = null, bd = Infinity;
    for (let t = 0; t < tries; t++) {
      const d = draft(t);
      if (!d) continue;
      const g = gapOf(d.evs, d.tol);
      const miss = Math.abs(g.hard - LEVEL_TARGET[clamp(LEVEL, 1, 5) - 1]) + (g.tie ? 0.5 : 0) + (WANT && g.best !== WANT ? 1 : 0);
      if (miss < bd) { best = d; bd = miss; }
      if (bd < 0.12 || (!NO_CLOCK && best && Date.now() - t0 > ms * PACE)) break;
    }
    if (!best) throw new NoCombos('sem spot');
    return best;
  }
  // Equity só para procurar o spot: no flop e em pote multiway usa simulação curta. A conta que aparece na
  // resposta é sempre refeita com a precisão normal.
  const eqDraft = (hole, board, ranges) => ranges.length === 1 ? need(E.equityVsRange(hole, board, ranges[0], 900, board.length !== 3)) : eqMulti(hole, board, ranges, 700);
  // Tamanho de aposta com uma pequena variação, para o valor certo não ser sempre um dos mesmos números.
  const varied = (f) => f * (0.88 + Math.random() * 0.24);

  // Nas perguntas de conta, as alternativas ficam mais próximas da resposta certa nos níveis altos.
  // A certa tem a mesma chance de ser a menor, a maior ou uma das duas do meio.
  function numericOptions(correctValue, fmt, spread, [lo, hi] = [-Infinity, Infinity], unit = 0) {
    spread *= lv([1.8, 1.4, 1, 0.75, 0.55]);
    // unit: menor passo quando a resposta é um número inteiro pequeno. Com 1 combo só cabe uma alternativa menor (0).
    const below = rand(unit ? Math.min(3, Math.floor((correctValue - lo) / unit)) + 1 : 4);
    // perto do limite as alternativas ficam mais juntas; senão a certa seria quase sempre a menor (ou a maior)
    const room = Math.min(below ? (correctValue - lo) / below : Infinity, below < 3 ? (hi - correctValue) / (3 - below) : Infinity);
    spread = Math.min(spread, Math.max(room, spread * 0.35));
    if (unit) spread = Math.max(1, Math.round(spread / unit)) * unit;
    const vals = new Set([fmt(correctValue)]);
    const opts = [{ id: 'a0', label: fmt(correctValue), v: correctValue }];
    const add = (f) => {
      const v = correctValue + f * spread, l = fmt(v);
      if (opts.length >= 4 || v < lo || v > hi || vals.has(l)) return;
      vals.add(l); opts.push({ id: 'a' + opts.length, label: l, v });
    };
    for (let k = 1; k <= below; k++) add(-k);
    for (let k = 1; k <= 3 - below; k++) add(k);
    // o que não coube de um lado (repetido ou fora do limite) vai para o outro
    for (let k = 1; k <= 8; k++) { add(k); add(-k); }
    return { options: shuffle(opts).map(({ id, label }) => ({ id, label })), correct: ['a0'], hard: lv([0.15, 0.35, 0.55, 0.75, 0.9]) };
  }

  // ======================= MESA: 2 A 9 JOGADORES =======================
  // Ordem de ação no pré-flop (também é a ordem dos assentos no sentido horário).
  const POSITIONS = {
    2: ['SB', 'BB'], // heads-up: o SB é o botão
    3: ['BTN', 'SB', 'BB'],
    4: ['CO', 'BTN', 'SB', 'BB'],
    5: ['HJ', 'CO', 'BTN', 'SB', 'BB'],
    6: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
    7: ['UTG', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
    8: ['UTG', 'UTG+1', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
    9: ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  };
  const POS_NAME = {
    UTG: 'UTG (primeiro a falar)', 'UTG+1': 'UTG+1', 'UTG+2': 'UTG+2', LJ: 'LJ (Lojack)', HJ: 'HJ (Hijack)', CO: 'CO (Cutoff)',
    BTN: 'BTN (Botão)', SB: 'SB (Small blind)', BB: 'BB (Big blind)',
  };
  // Mesa cheia (9) é a mais comum, mas todos os tamanhos aparecem.
  const randomTableSize = () => pick([9, 9, 9, 9, 8, 8, 7, 6, 6, 6, 5, 4, 3, 2]);
  const randomOpponents = () => pick([1, 1, 1, 1, 1, 2, 2, 2, 3, 3]);
  // Quantos jogadores ainda falam depois desta posição no pré-flop.
  const behindOf = (n, pos) => n - 1 - POSITIONS[n].indexOf(pos);
  const rfiKey = (n, pos) => n === 2 ? 'HU' : behindOf(n, pos);
  // Ordem de ação depois do flop: começa no SB (no heads-up, o BB fala primeiro).
  function postflopOrder(n) {
    const p = POSITIONS[n];
    if (n === 2) return ['BB', 'SB'];
    const i = p.indexOf('SB');
    return [...p.slice(i), ...p.slice(0, i)];
  }
  // defs: { pos: { stack, bet, state: 'hero'|'villain'|'caller'|'folded'|'waiting', allIn } }
  function makeTable(n, defs, pot, defaultStack = 100) {
    const seats = POSITIONS[n].map(pos => {
      const d = defs[pos] || {};
      return {
        pos,
        stack: d.stack !== undefined ? round1(Math.max(0, d.stack)) : round1(defaultStack * (0.6 + Math.random() * 0.8)),
        bet: d.bet || 0,
        state: d.state || 'folded',
        allIn: !!d.allIn,
      };
    });
    return { n, seats, pot: round1(pot), dealer: n === 2 ? 'SB' : 'BTN' };
  }
  // Monta uma mão pós-flop: um apostador, 0 a 2 jogadores que pagaram, e o herói fala por último.
  function multiwaySpot(n, opponents) {
    opponents = Math.min(opponents, n - 1);
    const order = postflopOrder(n);
    const chosen = shuffle(order.slice()).slice(0, opponents + 1).sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const bi = rand(chosen.length);
    const cyc = [...chosen.slice(bi), ...chosen.slice(0, bi)];
    return { bettor: cyc[0], heroPos: cyc[cyc.length - 1], callers: cyc.slice(1, -1) };
  }
  const PLAYERS_PT = (k) => k === 1 ? '1 oponente' : `${k} oponentes`;

  // ======================= TORNEIO: FASES E ICM =======================
  // Premiação (% do total) por número de pagos.
  const PAYS = {
    1: [100], 2: [65, 35], 3: [50, 30, 20], 4: [40, 27, 19, 14], 5: [36, 24, 17, 13, 10],
    6: [32, 22, 16, 12, 10, 8], 7: [30, 20, 15, 11, 9, 8, 7], 8: [28, 19, 14, 11, 9, 7, 6, 6],
    9: [26, 18, 13, 10, 8, 7, 6, 6, 6],
  };
  const PHASES = {
    chip: 'Início do torneio (longe do dinheiro)',
    bubble: 'Bolha (o próximo a cair sai sem prêmio)',
    ft: 'Mesa final (todos já premiados)',
  };
  function pickPhase(kinds = ['chip', 'bubble', 'ft']) {
    const kind = pick(kinds);
    if (kind === 'chip') return { kind, name: PHASES.chip, n: randomTableSize() };
    const n = kind === 'bubble' ? pick([3, 4, 4, 5, 5, 6]) : pick([3, 4, 5, 6, 7, 8, 9, 9]);
    const paid = kind === 'bubble' ? n - 1 : n;
    const prize = pick([1000, 2000, 5000]);
    const pay = PAYS[paid].map(p => p * prize / 100);
    return { kind, name: PHASES[kind], n, paid, prize, pay };
  }
  // ICM (Malmuth-Harville) por programação dinâmica sobre os subconjuntos de jogadores vivos.
  // Quem tem 0 fichas fica com as últimas posições ainda disponíveis.
  function icmEval(stacks, pay) {
    const n = stacks.length;
    const alive = [...Array(n).keys()].filter(i => stacks[i] > 1e-9);
    const busted = [...Array(n).keys()].filter(i => stacks[i] <= 1e-9);
    const res = new Array(n).fill(0);
    const m = alive.length;
    if (busted.length) {
      const places = [];
      for (let p = m; p < n; p++) places.push(pay[p] || 0);
      const avg = places.reduce((a, b) => a + b, 0) / busted.length;
      for (const i of busted) res[i] = avg;
    }
    const memo = new Map();
    function f(mask) {
      if (memo.has(mask)) return memo.get(mask);
      const members = alive.filter((_, j) => mask & (1 << j));
      const place = m - members.length;
      const out = new Array(m).fill(0);
      if (members.length && place < pay.length) {
        const tot = members.reduce((a, i) => a + stacks[i], 0);
        alive.forEach((i, j) => {
          if (!(mask & (1 << j))) return;
          const p = stacks[i] / tot;
          out[j] += p * pay[place];
          const sub = f(mask & ~(1 << j));
          for (let q = 0; q < m; q++) out[q] += p * sub[q];
        });
      }
      memo.set(mask, out);
      return out;
    }
    const top = f((1 << m) - 1);
    alive.forEach((i, j) => { res[i] = top[j]; });
    return res;
  }
  const moneyTol = (phase) => ({ ok: phase.prize * 0.001, inacc: phase.prize * 0.004 });
  // Tolerância em dinheiro proporcional ao que está em jogo na decisão (ganhar − perder), com um piso
  // pelo prêmio total: num satélite ou mesa final pequena o erro de $5 pesa diferente de um de $5 em $5.000.
  const moneyTolFor = (phase, uWin, uLose) => {
    const ok = Math.max(phase.prize * 0.0005, Math.abs(uWin - uLose) * 0.02);
    return { ok, inacc: ok * 4 };
  };

  // All-in contra o herói. stacks = fichas atrás de cada assento (depois das apostas).
  // pot0 = dinheiro no pote fora as apostas do herói e do vilão nesta rua; B = aposta total do vilão;
  // heroBet = o que o herói já colocou nesta rua (ex.: o BB). bounty = PKO em $ do vilão.
  function allInCall({ stacks, hero, vil, pot0, B, heroBet = 0, eq, phase, bounty = 0 }) {
    const hb = stacks[hero];
    const need = Math.min(B - heroBet, hb);
    const m = Math.min(B, heroBet + hb);
    const contested = pot0 + 2 * m;
    const chipEV = eq * contested - need;
    const chipReq = need / contested;
    const out = { need, contested, chipEV, chipReq };
    const sobra = B > m ? `<p>Ele apostou ${bb(B)}, mas só ${bb(m)} valem contra você: a sobra volta para ele.</p>` : '';
    if (phase.kind === 'chip') {
      const ok = contested * 0.02;
      return { ...out, req: chipReq, evs: { fold: 0, call: chipEV }, unit: 'BB', tol: { ok, inacc: ok * 3 },
        html: sobra + `<p>Longe da premiação, fichas ≈ dinheiro: use o chip EV. Para pagar ${bb(need)} num pote final de ${bb(contested)} você precisa de <b>${pct(chipReq)}</b> de equity.</p>` };
    }
    const sF = stacks.slice(), sW = stacks.slice(), sL = stacks.slice();
    sF[vil] += pot0 + B + heroBet;
    sW[hero] += -need + contested; sW[vil] += B - m;
    sL[hero] -= need; sL[vil] += contested + (B - m);
    const Uf = icmEval(sF, phase.pay)[hero];
    const covers = hb + heroBet >= B + stacks[vil];
    const bountyWin = bounty && covers ? bounty / 2 : 0;
    const Uw = icmEval(sW, phase.pay)[hero] + bountyWin;
    const Ul = icmEval(sL, phase.pay)[hero];
    const required = (Uf - Ul) / (Uw - Ul);
    const bf = ((Uf - Ul) / need) / ((Uw - Uf) / (contested - need));
    const callEV = eq * Uw + (1 - eq) * Ul;
    const html = sobra +
      `<p>${phase.n} jogadores, ${phase.paid} pagos. Para pagar ${bb(need)} num pote final de ${bb(contested)}, o chip EV pediria <b>${pct(chipReq)}</b> de equity.</p>` +
      `<p>Pelo ICM (modelo Malmuth-Harville) o seu valor em dinheiro fica: desistindo <b>${money(Uf)}</b>, ganhando <b>${money(Uw)}</b>${bountyWin ? ` (inclui ${money(bountyWin)}, metade do bounty)` : ''}, perdendo <b>${money(Ul)}</b>.</p>` +
      `<p>Equity necessária pelo ICM = (desistir − perder) / (ganhar − perder) = <b>${pct(required)}</b>.</p>` +
      `<p>Bubble factor = <b>${num(bf, 2)}</b>: cada ficha perdida vale ${num(bf, 2)}× uma ficha ganha${bf > 1.05 ? ', por isso o ICM pede mais equity que o chip EV' : bf < 0.95 ? ', então vale arriscar mais que no chip EV' : ''}.</p>` +
      (bounty ? (covers ? `<p>PKO: você cobre o vilão, então ganhar o all-in rende metade do bounty dele (${money(bounty)}) em dinheiro na hora. Isso baixa a equity necessária.</p>`
        : `<p>PKO: o vilão cobre você, então o bounty dele (${money(bounty)}) não está em jogo para você nesta mão.</p>`) : '');
    return { ...out, req: required, bountyWin, Uf, Uw, Ul, required, bf, evs: { fold: Uf, call: callEV }, unit: '$', tol: moneyTolFor(phase, Uw, Ul), html };
  }
  // Stacks aleatórios da mesa, em BB, por fase.
  const phaseStack = (phase) => phase.kind === 'chip' ? pick([20, 25, 30, 40, 50, 60]) : pick([5, 8, 10, 12, 15, 20, 25, 30, 40]);

  // ======================= POT ODDS =======================
  const DRAW_NAMES = (hole, board, outs) => {
    const suitsCount = [0, 0, 0, 0];
    for (const c of [...hole, ...board]) suitsCount[E.suitOf(c)]++;
    const flush = suitsCount.some(n => n === 4);
    const n = outs.length;
    if (flush && n >= 12) return 'flush draw + sequência (combo draw)';
    if (flush) return 'flush draw';
    if (n >= 8) {
      // quatro cartas seguidas: aberta nas duas pontas. Sem isso, são dois furos (ex.: J-7 em 9-8-5)
      const has = new Set([...hole, ...board].map(E.rankOf));
      const run = [...has].some(r => r <= 8 && r >= 0 && [1, 2, 3].every(d => has.has(r + d))) || (has.has(12) && [0, 1, 2].every(r => has.has(r)));
      return run ? 'sequência aberta (open-ended)' : 'sequência por dois furos';
    }
    return 'sequência por dentro (gutshot)';
  };

  function genDrawSpot(street) {
    for (let tries = 0; tries < 5000; tries++) {
      const cards = E.deal(2 + street);
      const hole = cards.slice(0, 2), board = cards.slice(2);
      if (E.category(E.evaluate(board)) > 0) continue;
      if (E.category(E.evaluate([...hole, ...board])) > 0) continue;
      // Três do mesmo naipe na mesa: só com o Ás ou o Rei do naipe. Com carta baixa, quem tem uma maior já ganha,
      // e os outs do flush não valem o que a conta diz.
      const suits = [0, 0, 0, 0]; for (const c of board) suits[E.suitOf(c)]++;
      const mono = suits.findIndex(k => k >= 3);
      if (mono >= 0 && !hole.some(c => E.suitOf(c) === mono && E.rankOf(c) >= 11)) continue;
      const outs = E.drawOuts(hole, board);
      if (outs.length < 8 && Math.random() < 0.6) continue; // favorece draws maiores
      if (outs.length >= 4 && outs.length <= 15) return { hole, board, outs };
    }
    return null;
  }

  // Cartas altas que fariam o par maior da mesa (3 por carta). O treino só conta flush e sequência, então o
  // sorteio evita os preços em que contar essas cartas mudaria a resposta.
  const overcardOuts = (hole, board, outs) => {
    const top = Math.max(...board.map(E.rankOf)), high = new Set(hole.map(E.rankOf).filter(r => r > top));
    return E.deck([...hole, ...board]).filter(c => high.has(E.rankOf(c)) && !outs.includes(c)).length;
  };

  // Stack de um spot pós-flop em que a aposta não é all-in. Cash: 100 BB. Torneio: 30 a 60 BB, sempre com
  // sobra depois da aposta.
  const betStack = (format, pot, bet) => format === 'cash' ? Math.max(100, pot / 2 + bet + 25) : Math.max(pick([30, 40, 50, 60]), round1(pot / 2 + bet + 12));
  const extraStack = (format, cash) => rand(format === 'cash' ? cash : 20); // quem já pagou às vezes tem mais fichas que você
  const deepNote = (format) => format === 'cash' ? [] : [{ label: 'Fase', value: 'início do torneio (chip EV)' }];

  // Draw contra uma aposta que não é all-in: o preço e a próxima carta.
  function potOddsCash(format = 'cash') {
    const cash = format === 'cash';
    const askPrice = SUB ? SUB === 'required_equity' : Math.random() < 0.3;
    const wantCall = wants('call');
    // sorteia de novo as cartas até existir um preço em que a resposta pedida é a certa
    let S;
    for (let t = 0; t < 60; t++) {
      const street = pick([3, 3, 4]);
      const { hole, board, outs } = genDrawSpot(street);
      const n = randomTableSize();
      const spot = multiwaySpot(n, FACIL ? 1 : randomOpponents());
      const k = spot.callers.length;
      const pot = cash ? pick([4, 6, 8, 10, 12, 15, 20, 25, 30]) * 2 : pick([5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20]);
      const unseen = 52 - 2 - board.length;
      const equity = outs.length / unseen; // a aposta não é all-in: conte só a próxima carta
      const finalOf = (b) => pot + b * (k + 2);
      const bets = [0.25, 0.33, 0.5, 0.66, 0.75, 1, 1.5, 2].map(f => Math.max(1, cash ? Math.round(pot * varied(f)) : Math.round(pot * varied(f) * 2) / 2));
      const comAltas = (outs.length + overcardOuts(hole, board, outs)) / unseen;
      const claros = bets.filter(b => (equity * finalOf(b) > b) === (comAltas * finalOf(b) > b));
      if (!askPrice && !claros.length) continue;
      const bet = askPrice ? pick(bets) : pickSide(claros, b => equity * finalOf(b) - b, b => cashTol(finalOf(b), street), wantCall);
      S = { street, hole, board, outs, n, spot, k, pot, unseen, equity, finalOf, bet: bet || pick(askPrice ? bets : claros) };
      if (bet) break;
    }
    const { street, hole, board, outs, n, spot, k, pot, unseen, equity, finalOf, bet } = S;
    const drawName = DRAW_NAMES(hole, board, outs);
    const finalPot = finalOf(bet);
    const required = bet / finalPot;
    const stackBase = betStack(format, pot, bet);
    const defs = {
      [spot.heroPos]: { state: 'hero', stack: stackBase - pot / 2 },
      [spot.bettor]: { state: 'villain', bet, stack: stackBase - pot / 2 - bet },
    };
    for (const c of spot.callers) defs[c] = { state: 'caller', bet, stack: stackBase - pot / 2 - bet + extraStack(format, 40) };
    const table = makeTable(n, defs, pot, cash ? 100 : stackBase);
    const base = { module: 'potodds', format, hero: hole, board, table, title: street === 3 ? 'Flop' : 'Turn', notes: deepNote(format) };
    const potParts = `${num(pot)} + ${num(bet)}${k ? ` + ${k}×${num(bet)}` : ''} + ${num(bet)}`;
    const reqExplain = `Equity necessária = valor a pagar / pote final = ${num(bet)} / (${potParts}) = ${num(bet)} / ${num(finalPot)} = <b>${pct(required)}</b>.` +
      (k ? ` Com ${k === 1 ? 'um jogador' : k + ' jogadores'} pagando antes de você, o pote fica maior e o preço melhora.` : '');
    const eqExplain = `Como a aposta não é all-in, conte só a próxima carta: ${outs.length} outs / ${unseen} cartas desconhecidas = <b>${pct(equity)}</b> (regra do 2: ${outs.length}×2 ≈ ${outs.length * 2}%).`;

    if (askPrice) {
      const no = numericOptions(required, v => pct(v, 0), 0.05, [0.02, 0.5]);
      return finalize({ ...base, subtype: 'required_equity',
        question: 'Qual a equity mínima para pagar?', ...no,
        why: `Equity necessária = aposta ÷ pote final = ${num(bet)} ÷ ${num(finalPot)} = ${pct(required)}.`,
        explanation: teach([
            `<b>Some o pote final</b> (tudo o que vai estar no pote se você pagar): ${potParts} = <b>${num(finalPot)} BB</b>.`,
            `<b>Divida o que você paga pelo pote final</b>: ${num(bet)} ÷ ${num(finalPot)} = <b>${pct(required)}</b>.`,
          ]) + plainP(`você paga ${num(bet)} para disputar ${num(finalPot)}, então precisa ganhar a mão pelo menos <b>${oneIn(required)}</b>.${k ? ` Com ${k === 1 ? 'um jogador' : k + ' jogadores'} pagando antes de você, o pote fica maior e o preço melhora.` : ''}`) +
          `<p class="small">Atalho heads-up: aposta de X% do pote exige X ÷ (100 + 2X). Meio pote → 25%; pote → 33%.</p>` });
    }
    const evCall = equity * finalPot - bet;
    return finalize({ ...base, subtype: 'call_fold',
      question: 'O que você faz?',
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'call', label: 'Pagar (call)' }],
      evs: { fold: 0, call: evCall }, unit: 'BB', tol: cashTol(finalPot, street),
      why: whyEq(equity, required),
      explanation: teach([
          `<b>Conte os outs.</b> ${drawName}: ${outs.length} cartas fazem a sua mão (<span class="mono">${outs.map(E.cardStr).join(' ')}</span>).`,
          `<b>Transforme em chance.</b> A aposta não é all-in, então conte só a próxima carta: ${outs.length} ÷ ${unseen} cartas que você não vê = <b>${pct(equity)}</b>. Atalho: ${outs.length} × 2 ≈ ${outs.length * 2}%.`,
          `<b>Some o pote final.</b> ${potParts} = <b>${num(finalPot)} BB</b>.`,
          `<b>Calcule o preço.</b> Você paga ${num(bet)} para disputar ${num(finalPot)}: ${num(bet)} ÷ ${num(finalPot)} = <b>${pct(required)}</b>.`,
          `<b>Compare.</b> ${pct(equity)} ${equity >= required ? 'é maior' : 'é menor'} que ${pct(required)}: <b>${equity >= required ? 'pague' : 'desista'}</b>.`,
        ]) + plainP(`o preço pede que você acerte <b>${oneIn(required)}</b>, e você acerta <b>${oneIn(equity)}</b>.`) +
        hundred(equity, finalPot - bet, bet) +
        (k ? `<p class="small">Em pote multiway, algum oponente pode ter um draw melhor que o seu, então seus outs valem um pouco menos.</p>` : '') +
        `<p class="small">Implied odds (o que você ainda pode ganhar nas próximas ruas) podem justificar pagar um pouco abaixo do preço com draws escondidos.${street === 3 ? ' No treino Pós-flop a mesma mão pode dar "pagar": lá a chance é contra as mãos do vilão e olha também o river.' : ''}</p>` });
  }

  function potOddsTournament() {
    const street = pick([3, 3, 4]);
    const { hole, board, outs } = genDrawSpot(street);
    const unseen = 52 - 2 - board.length;
    const drawName = DRAW_NAMES(hole, board, outs);
    let equity, eqExplain;
    const ate2 = (k) => 1 - ((unseen - k) / unseen) * ((unseen - 1 - k) / (unseen - 1));
    const altas = outs.length + overcardOuts(hole, board, outs), comAltas = street === 3 ? ate2(altas) : altas / unseen;
    if (street === 3) {
      equity = ate2(outs.length);
      eqExplain = `Houve all-in, então você vê o turn e o river: 1 − (${unseen - outs.length}/${unseen} × ${unseen - 1 - outs.length}/${unseen - 1}) = <b>${pct(equity)}</b> (regra do 4: ${outs.length}×4 ≈ ${outs.length * 4}%).`;
    } else {
      equity = outs.length / unseen;
      eqExplain = `Falta só o river: ${outs.length} outs / ${unseen} = <b>${pct(equity)}</b> (regra do 2 ≈ ${outs.length * 2}%).`;
    }
    const wantCall = wants('call');
    let best = null, claro = false;
    for (let t = 0; t < 60; t++) {
      const phase = pickPhase(FACIL ? ['chip'] : undefined);
      const n = phase.n;
      const spot = multiwaySpot(n, 1);
      const pos = POSITIONS[n];
      const hero = pos.indexOf(spot.heroPos), vil = pos.indexOf(spot.bettor);
      const stacks = pos.map(() => phaseStack(phase));
      const pot0 = pick(wantCall ? [8, 10, 12, 15, 18, 24] : [4, 6, 8, 10, 12, 15, 18]);
      const B = Math.max(2, Math.round(stacks[hero] * pick(wantCall ? [0.2, 0.3, 0.4, 0.5, 0.7] : [0.5, 0.7, 0.9, 1, 1.3])));
      stacks[vil] = 0;
      const r = allInCall({ stacks, hero, vil, pot0, B, eq: equity, phase });
      const diff = r.evs.call - r.evs.fold;
      const cand = { phase, n, spot, stacks, pot0, B, r };
      // o mesmo all-in contando as cartas altas: se a resposta virasse, sorteia outro
      const r2 = comAltas > equity ? allInCall({ stacks, hero, vil, pot0, B, eq: comAltas, phase }) : r;
      if ((r2.evs.call > r2.evs.fold) !== (diff > 0)) { if (!best) best = cand; continue; }
      if (!claro) { best = cand; claro = true; }
      if (Math.abs(diff) > r.tol.ok && (diff > 0) === wantCall) { best = cand; break; }
    }
    const { phase, n, spot, stacks, pot0, B, r } = best;
    const pos = POSITIONS[n];
    const defs = {};
    pos.forEach((p, i) => { defs[p] = { state: 'folded', stack: stacks[i] }; });
    defs[spot.heroPos].state = 'hero';
    defs[spot.bettor] = { state: 'villain', stack: 0, bet: B, allIn: true };
    const table = makeTable(n, defs, pot0);
    const notes = [{ label: 'Fase', value: phase.name }];
    if (phase.pay) notes.push({ label: 'Premiação', value: phase.pay.map((p, i) => `${i + 1}º ${money(p)}`).join(' · ') }, { label: 'Pelo ICM, pagar pede', value: pct(r.req, 0) });
    return finalize({
      module: 'potodds', format: 'tournament', subtype: 'call_fold', hero: hole, board, table,
      title: street === 3 ? 'Flop' : 'Turn', notes,
      question: 'O vilão foi all-in. O que você faz?',
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'call', label: 'Pagar (call)' }],
      evs: r.evs, unit: r.unit, tol: r.tol,
      why: whyEq(equity, r.req, phase.kind !== 'chip'),
      explanation: teach([
          `<b>Conte os outs.</b> ${drawName}: ${outs.length} cartas fazem a sua mão (<span class="mono">${outs.map(E.cardStr).join(' ')}</span>).`,
          `<b>Transforme em chance.</b> ${eqExplain}`,
          `<b>Compare com o que o torneio pede</b> (abaixo). Perto da premiação o ICM pede mais do que o preço em fichas.`,
        ]) + plainP(`você acerta ${oneIn(equity)} e precisa acertar pelo menos ${oneIn(r.req)}${phase.kind !== 'chip' ? ', já contando o ICM' : ''}.`) + r.html,
    });
  }

  // ======================= PRÉ-FLOP =======================
  // Ranges de open-raise do cash (100 BB), indexados por quantos jogadores ainda falam depois de você.
  // Aproximações de charts de solver (6-max: UTG ~19%, HJ ~22%, CO ~28%, BTN ~45%, SB ~42% só com raise;
  // 9-max UTG ~12%). Onde o solver mistura, errar a mão da borda é só "Imprecisão", nos dois sentidos.
  const RFI_BY_BEHIND = {
    8: '55+,A9s+,A5s-A4s,KTs+,QTs+,JTs,T9s,AJo+,KQo',
    7: '44+,A8s+,A5s-A3s,KTs+,QTs+,JTs,T9s,98s,ATo+,KQo',
    6: '33+,A7s+,A5s-A3s,K9s+,QTs+,JTs,T9s,98s,ATo+,KJo+',
    5: '22+,A2s+,K9s+,Q9s+,J9s+,T9s,98s,87s,ATo+,KJo+,QJo',
    4: '22+,A2s+,K7s+,Q9s+,J9s+,T8s+,98s,87s,76s,A9o+,KTo+,QJo',
    3: '22+,A2s+,K5s+,Q8s+,J8s+,T8s+,97s+,86s+,76s,65s,A7o+,KTo+,QTo+,JTo',
    2: '22+,A2s+,K2s+,Q3s+,J5s+,T6s+,96s+,85s+,74s+,64s+,53s+,A2o+,K8o+,Q9o+,J9o+,T8o+,98o',
    1: '22+,A2s+,K2s+,Q4s+,J6s+,T6s+,96s+,85s+,75s+,64s+,54s,A2o+,K8o+,Q9o+,J9o+,T9o',
    // heads-up o botão abre a grande maioria das mãos (~80%)
    HU: '22+,A2s+,K2s+,Q2s+,J2s+,T2s+,92s+,83s+,73s+,63s+,52s+,42s+,32s,A2o+,K2o+,Q2o+,J4o+,T5o+,95o+,85o+,74o+,64o+,54o',
  };
  // Range com que o BB paga um open (defesa) e com que alguém fora dos blinds paga (cold call).
  const BB_FLAT = '22-QQ,A2s-AQs,K2s+,Q4s+,J6s+,T6s+,96s+,85s+,75s+,64s+,53s+,A2o-AQo,K8o+,Q9o+,J9o+,T8o+,98o,87o';
  const COLD_CALL = '22-QQ,A2s-AQs,KTs+,QTs+,JTs,T9s,98s,87s,76s,AQo,AJo,KQo';
  // Parte do range de quem abriu que continua contra um 3-bet.
  const CONTINUE_VS_3BET = '77+,ATs+,A5s,A4s,KJs+,QJs,JTs,T9s,AJo+,KQo';
  // Quem abriu e vai jogar EM POSIÇÃO contra o 3-bet (o 3-bet veio dos blinds) continua mais largo.
  const CONTINUE_VS_3BET_IP = '66+,A9s+,A5s-A3s,KTs+,QTs+,JTs,T9s,98s,87s,AJo+,KQo';
  const contVs3bet = (openerIP) => rng(openerIP ? CONTINUE_VS_3BET_IP : CONTINUE_VS_3BET);
  // Tamanho de open: mais jogadores atrás → menor; do SB, maior (vai jogar fora de posição).
  const OPEN_SIZE = (n, pos) => {
    if (n === 2) return 2.5;
    const b = behindOf(n, pos);
    return b >= 4 ? 2 : b === 3 ? 2.3 : b === 2 ? 2.5 : 3;
  };
  const SIZES = [2, 2.3, 2.5, 3, 3.5];

  const parsedCache = {};
  const rng = (s) => parsedCache[s] || (parsedCache[s] = E.parseRange(s));

  function isBorder(cls, set) {
    const R = E.RANKS;
    const r1 = R.indexOf(cls[0]), r2 = R.indexOf(cls[1]), t = cls[2] || '';
    const neigh = [];
    if (r1 === r2) { if (r1 < 12) neigh.push(R[r1 + 1] + R[r1 + 1]); if (r1 > 0) neigh.push(R[r1 - 1] + R[r1 - 1]); }
    else {
      if (r2 + 1 < r1) neigh.push(R[r1] + R[r2 + 1] + t);
      if (r2 > 0) neigh.push(R[r1] + R[r2 - 1] + t);
      neigh.push(R[r1] + R[r2] + (t === 's' ? 'o' : 's'));
    }
    return neigh.some(x => set.has(x) !== set.has(cls));
  }
  // Na ponta do range: a mão vizinha do mesmo tipo já está do outro lado. Ex.: com A9s+ no range, A9s e A8s
  // são as duas pontas; AKs não é, mesmo com AKo fora.
  function isEdge(cls, set) {
    const R = E.RANKS;
    const r1 = R.indexOf(cls[0]), r2 = R.indexOf(cls[1]), t = cls[2] || '';
    // a menor mão da linha também é a ponta quando a linha inteira está no range (22, A2s, K2s...)
    if (r2 === 0 && set.has(cls)) return true;
    return [-1, 1].some(d => {
      const near = r1 === r2 ? (R[r1 + d] ? R[r1 + d] + R[r1 + d] : null) : r2 + d >= 0 && r2 + d < r1 ? R[r1] + R[r2 + d] + t : null;
      return near !== null && set.has(near) !== set.has(cls);
    });
  }
  // Nota de "abrir ou desistir". O erro na ponta do range é uma imprecisão dos dois lados. Antes, desistir de
  // uma mão da borda contava como acerto e abrir uma logo fora não: nos níveis altos, em que toda mão é da
  // borda, bastava desistir sempre para acertar tudo.
  function openGrades(cls, set) {
    const inR = set.has(cls), border = isEdge(cls, set);
    return { inR, border, grades: inR ? { raise: 'best', fold: border ? 'inacc' : 'blunder' } : { fold: 'best', raise: border ? 'inacc' : 'blunder' } };
  }
  // Escolhe uma mão: metade dentro do range, metade fora, quase sempre perto da borda.
  function pickHandForRange(set) {
    let inside = WANT ? WANT !== 'fold' : Math.random() < 0.5;
    if (!E.ALL_CLASSES.some(c => set.has(c) === inside)) inside = !inside;
    const pool = E.ALL_CLASSES.filter(c => set.has(c) === inside);
    const borderPool = pool.filter(c => isBorder(c, set));
    const farPool = pool.filter(c => !isBorder(c, set));
    // nível baixo: mãos longe da borda (decisão óbvia); nível alto: quase sempre na borda
    if (farPool.length && Math.random() > lv([0.15, 0.4, 0.7, 0.9, 1])) return pick(farPool);
    return pick(borderPool.length ? borderPool : pool);
  }

  // Mesa do pré-flop: quem fala antes do herói desistiu; quem fala depois aguarda.
  function preflopDefs(n, heroIdx, stackFn) {
    const defs = {};
    POSITIONS[n].forEach((p, i) => {
      const bet = p === 'SB' ? 0.5 : p === 'BB' ? 1 : 0;
      const stack = stackFn(p) - bet;
      defs[p] = { state: i === heroIdx ? 'hero' : i < heroIdx ? 'folded' : 'waiting', bet, stack };
    });
    return defs;
  }

  // Frase de abertura do pré-flop: só diz "todos desistiram" se alguém falou antes do herói.
  function foldedToYou(n, heroIdx) {
    if (heroIdx > 0) return 'Todos desistiram até você.';
    return n === 2 ? 'Heads-up: você está no SB e fala primeiro.' : 'Você é o primeiro a falar.';
  }

  function rfi() {
    const fp = FORCE.pos && FORCE.pos !== 'BB' ? forcedN(FORCE.pos, [9, 9, 8, 7, 6, 6, 5, 4, 3, 2]) : null;
    const n = fp || randomTableSize();
    const heroIdx = fp ? POSITIONS[n].indexOf(FORCE.pos) : rand(n - 1); // o herói nunca é o BB (ninguém abriu, ele já ganharia o pote)
    const pos = POSITIONS[n][heroIdx];
    const behind = n - 1 - heroIdx;
    const rangeStr = RFI_BY_BEHIND[rfiKey(n, pos)];
    const size = OPEN_SIZE(n, pos);
    const set = rng(rangeStr);
    const cls = pickHandForRange(set);
    const { inR: inRange, border, grades } = openGrades(cls, set);
    const table = makeTable(n, preflopDefs(n, heroIdx, () => 100), 0);
    const behindTxt = n === 2 ? 'Heads-up: você é o botão e paga o small blind, então joga em posição depois do flop.'
      : `Mesa com ${n} jogadores. Você está em ${POS_NAME[pos]} e ainda falam <b>${behind}</b> jogador${behind > 1 ? 'es' : ''} depois de você.`;
    const verdict = inRange
      ? (border ? `<b>${cls}</b> está na borda do range: abrir é o padrão. Os solvers às vezes misturam fold com essas mãos, então desistir é só uma imprecisão pequena.` : `<b>${cls}</b> está no range → <b>abrir</b>.`)
      : (border ? `<b>${cls}</b> fica logo fora do range: desistir é o padrão. Abrir é só uma imprecisão pequena (mão vizinha do range).` : `<b>${cls}</b> está longe do range → <b>desistir</b>.`);
    return finalize({
      module: 'preflop', format: 'cash', subtype: 'rfi', title: 'Pré-flop', hero: E.cardsForClass(cls), board: [], table, notes: [],
      range: rangeOfSet(set, `Range de open do ${pos} (${n} jogadores)`, 'Em destaque: as mãos que abrem.'),
      question: `${foldedToYou(n, heroIdx)} Qual a jogada?`,
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'raise', label: `Abrir (raise ${num(size)} BB)` }],
      grades,
      why: inRange ? (border ? `${nomeMao(cls)} é das últimas mãos do range de ${pos}: abrir é o padrão, por pouco.` : `${nomeMao(cls)} é forte o bastante para abrir de ${pos}: com ${behind} jogador${behind > 1 ? 'es' : ''} atrás, abrem-se cerca de ${num(E.rangePercent(set), 0)}% das mãos.`) : (border ? `${nomeMao(cls)} fica logo fora do range de ${pos}: o padrão é desistir.` : `${nomeMao(cls)} é fraca demais para abrir de ${pos} com ${behind} jogador${behind > 1 ? 'es' : ''} atrás.`),
      explanation: `<p>${behindTxt}</p><p>Range de open-raise nessa situação: cerca de <b>${num(E.rangePercent(set), 0)}%</b> das mãos.</p><p>${verdict}</p>` +
        `<p class="mono small">${rangeStr.replace(/,/g, ', ')}</p>` +
        `<p class="small">Quanto menos jogadores falam depois de você, menor a chance de alguém ter mão forte, então o range fica mais largo.</p>`,
    });
  }

  function openSize() {
    const n = pick([9, 9, 8, 7, 6, 6, 5, 4, 3]);
    // sorteia o tamanho certo primeiro: quase toda posição abre 2 BB, então 2 BB acertaria quase sempre
    const want = WANT || pick(['s0', 's1', 's2', 's3']);
    const fits = POSITIONS[n].map((p, i) => i).filter(i => i < n - 1 && 's' + SIZES.indexOf(OPEN_SIZE(n, POSITIONS[n][i])) === want);
    const heroIdx = fits.length ? pick(fits) : rand(n - 1);
    const pos = POSITIONS[n][heroIdx];
    const set = rng(RFI_BY_BEHIND[rfiKey(n, pos)]);
    const cls = pick(E.ALL_CLASSES.filter(c => set.has(c)));
    const size = OPEN_SIZE(n, pos);
    const ci = SIZES.indexOf(size);
    const grades = {};
    SIZES.forEach((s, i) => { const d = Math.abs(s - size); grades['s' + i] = i === ci ? 'best' : d < 0.25 ? 'ok' : d < 0.6 ? 'inacc' : 'blunder'; });
    const table = makeTable(n, preflopDefs(n, heroIdx, () => 100), 0);
    return finalize({
      module: 'preflop', format: 'cash', subtype: 'open_size', title: 'Pré-flop', hero: E.cardsForClass(cls), board: [], table, notes: [],
      question: `Você vai abrir com ${cls}. Qual o tamanho do raise?`,
      options: SIZES.map((s, i) => ({ id: 's' + i, label: `${num(s)} BB` })),
      grades,
      why: `De ${pos}, com ${behindOf(n, pos)} jogador${behindOf(n, pos) > 1 ? 'es' : ''} atrás, o tamanho padrão é ${num(size)} BB.`,
      explanation: `<p>Você está em ${POS_NAME[pos]} com ${behindOf(n, pos)} jogador${behindOf(n, pos) > 1 ? 'es' : ''} atrás. Tamanho padrão: <b>${num(size)} BB</b> (0,2 BB de diferença também é aceitável).</p>` +
        `<p>Regra prática: das primeiras posições, abra pequeno (2–2,3 BB), porque muita gente ainda fala e você quer arriscar pouco. Do botão, 2,5 BB. Do SB, maior (3 BB), porque vai jogar fora de posição contra o BB.</p>` +
        `<p class="small">Use o mesmo tamanho com todas as mãos de uma posição: variar o tamanho pela força da mão entrega informação.</p>`,
    });
  }

  function bbDefense() {
    const n = pick([9, 9, 8, 7, 6, 6, 5, 4, 3, 2]);
    const pos = POSITIONS[n];
    const oIdx = rand(n - 1); // quem abriu (qualquer posição menos o BB)
    const opener = pos[oIdx];
    const open = openSizeFor('cash', n, opener);
    const openSet = rng(RFI_BY_BEHIND[rfiKey(n, opener)]);
    let cls;
    for (let t = 0; t < 20; t++) {
      cls = pick(E.ALL_CLASSES);
      if (rng(RFI_BY_BEHIND[2]).has(cls) || Math.random() < 0.25) break;
    }
    const hole = E.cardsForClass(cls);
    const dead = opener === 'SB' ? 0 : 0.5;
    // Contra o SB numa mesa cheia, o BB joga em posição. No heads-up o SB é o botão: o BB fica fora de posição.
    const ip = opener === 'SB' && n > 2;
    const R = callRealization(cls, { heroPos: 'BB', ip }); // quanto da equity você realiza
    const eq = eqClasses(hole, openSet, 2500);
    const callPot = 2 * open + dead;
    const evCall = R * eq * callPot - (open - 1);
    const size3 = round1(open * (ip ? 3 : 4));
    const contSet = new Set([...openSet].filter(c => contVs3bet(!ip).has(c)));
    const contFrac = contSet.size ? E.rangePercent(contSet) / E.rangePercent(openSet) : 0.3;
    const eqTop = contSet.size ? eqClasses(hole, contSet, 2500) : eq;
    const plan3 = threeBetPlan(cls, { ip, eqC: eqTop, kind: kindOfOpen(n, opener) });
    const fe = clamp(1 - contFrac, 0.2, 0.5) * plan3.k; // com 4-bets e calls, raramente desistem mais da metade
    const pot3 = 2 * size3 + dead;
    const ev3 = fe * (open + 1 + dead) + (1 - fe) * (plan3.R3 * eqTop * pot3 - (size3 - 1));
    const defs = {};
    pos.forEach((p, i) => {
      const bet = p === 'SB' ? 0.5 : p === 'BB' ? 1 : 0;
      defs[p] = { state: 'folded', bet, stack: 100 - bet };
    });
    defs[opener] = { state: 'villain', bet: open, stack: 100 - open };
    defs.BB = { state: 'hero', bet: 1, stack: 99 };
    const table = makeTable(n, defs, 0);
    return finalize({
      module: 'preflop', format: 'cash', subtype: 'bb_defense', title: 'Pré-flop', hero: hole, board: [], table, notes: [],
      range: rangeOfSet(openSet, `Range de open do ${opener}`, `Sua equity contra este range: ${pct(eq)}.`),
      question: `${opener} abriu para ${num(open)} BB e todos desistiram. Você está no BB. O que faz?`,
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'call', label: `Pagar (${num(open - 1)} BB)` }, { id: 'raise', label: `3-bet (${num(size3)} BB)` }],
      evs: { fold: 0, call: evCall, raise: ev3 }, unit: 'BB', tol: { ok: 0.1, inacc: 0.4 },
      why: (b) => b.includes('raise') ? `3-bet rende mais: o ${opener} desiste ${pct(fe, 0)} das vezes e você ainda tem ${pct(eqTop)} quando ele continua.` : b.includes('call') ? `Bom preço: pagar ${num(open - 1)} BB num pote de ${num(callPot)} BB com ${pct(eq)} de equity.` : `Com ${pct(eq)} de equity e ${ip ? 'mesmo em' : 'fora de'} posição, nem pagar nem o 3-bet compensam.`,
      explanation: `<p>Range de open do ${opener}: ~${num(E.rangePercent(openSet), 0)}% das mãos. Sua equity contra ele: <b>${pct(eq)}</b>.</p>` +
        `<p>Pagar custa ${num(open - 1)} BB para disputar ${num(callPot)} BB. Preço puro: ${pct((open - 1) / callPot)}. Mas ${ip ? 'mesmo em posição' : 'fora de posição'} você realiza só ~${pct(R, 0)} da sua equity: EV(call) ≈ ${pct(R, 0)} × ${pct(eq)} × ${num(callPot)} − ${num(open - 1)} = <b>${sgn(evCall)}</b>.</p>` +
        `<p>3-bet: o ${opener} desiste ~${pct(fe, 0)} das vezes${plan3.k < 1 ? ' (menos que o normal: esta mão fica fora da lista usual de 3-bet)' : ''}. Quando continua, sua equity contra essa parte forte é ${pct(eqTop)}.</p>` +
        `<p class="small">O BB defende largo porque já colocou 1 BB e recebe um bom preço, mas mãos desconectadas e offsuit realizam mal a equity fora de posição.</p>`,
    });
  }

  // Defesa do BB em torneio, com BB ante e 30 a 50 BB. O ante e o open pequeno melhoram o preço, então o BB
  // paga muito mais; quem segura isso são as mãos que realizam mal a equity fora de posição.
  function bbDefenseMtt() {
    const n = pick([9, 9, 8, 7, 6, 6, 5, 4, 3, 2]);
    const pos = POSITIONS[n];
    // para o fold valer é preciso um open forte: contra o botão quase toda mão paga
    const oIdx = WANT === 'fold' && n > 4 ? rand(n - 3) : rand(n - 1);
    const opener = pos[oIdx];
    const S = pick([30, 35, 40, 50]);
    const open = mttOpenSize(S);
    const openSet = rng(MTT_RFI_BY_BEHIND[rfiKey(n, opener)]);
    const ip = opener === 'SB' && n > 2;
    const dead = (opener === 'SB' ? 0 : 0.5) + 1; // SB que desistiu + ante
    const callCost = open - 1, callPot = 2 * open + dead;
    const size3 = round1(open * (ip ? 3 : 4));
    // Contra o 3-bet, quem abriu desiste, paga ou vai all-in com a parte de cima do range (jam). Contra o
    // all-in, você paga se a equity compensar; senão perde o 3-bet.
    const jamSet = interSet(openSet, rng(MTT_4BET)), contSet = new Set([...openSet].filter(c => contVs3bet(!ip).has(c) || jamSet.has(c)));
    const flatSet = new Set([...contSet].filter(c => !jamSet.has(c)));
    const fe0 = clamp(1 - combosOf(contSet) / combosOf(openSet), 0.2, 0.48), jam = combosOf(jamSet) / combosOf(contSet);
    const H = S - 1; // no BB, o ante já saiu do stack
    const evOf = (cls) => {
      const eq = eqVsClassesClass(cls, openSet), eqTop = eqVsClassesClass(cls, contSet), eqJam = eqVsClassesClass(cls, jamSet), eqFlat = eqVsClassesClass(cls, flatSet);
      if ([eq, eqTop, eqJam, eqFlat].includes(null)) return null;
      const R = bbRealization(cls, ip);
      const fe = fe0 * threeBetPlan(cls, { ip, eqC: eqTop, kind: kindOfOpen(n, opener) }).k;
      const call = R * eq * callPot - callCost;
      const vsJam = Math.max(-(size3 - 1), eqJam * (2 * H + dead) - (H - 1));
      const raise = fe * (open + 1 + dead) + (1 - fe) * (jam * vsJam + (1 - jam) * ((R + 0.08) * eqFlat * (2 * size3 + dead) - (size3 - 1)));
      return { cls, eq, eqTop, R, fe, evs: { fold: 0, call, raise } };
    };
    const tol = { ok: 0.1, inacc: 0.4 };
    const c = pickActionSpot(E.ALL_CLASSES.map(evOf).filter(Boolean), tol);
    const { cls, eq, eqTop, R, fe, evs } = c, hole = E.cardsForClass(cls);
    const defs = {};
    pos.forEach((p) => {
      const bet = p === 'SB' ? 0.5 : p === 'BB' ? 1 : 0;
      defs[p] = { state: 'folded', bet, stack: S * (0.6 + Math.random()) - bet };
    });
    defs[opener] = { state: 'villain', bet: open, stack: S * (1 + Math.random() * 0.6) - open };
    defs.BB = { state: 'hero', bet: 1, stack: S - 2 };
    const table = makeTable(n, defs, 1);
    return finalize({
      module: 'preflop', format: 'tournament', subtype: 'bb_defense', title: 'Pré-flop', hero: hole, board: [], table,
      notes: [{ label: 'Stack efetivo', value: `${S} BB` }, { label: 'Ante', value: 'BB ante (1 BB)' }],
      range: rangeOfSet(openSet, `Range de open do ${opener}`, `Sua equity contra este range: ${pct(eq)}.`),
      question: `${opener} abriu para ${num(open)} BB${n > 2 ? ' e todos desistiram' : ''}. Você está no BB. O que faz?`,
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'call', label: `Pagar (${num(callCost)} BB)` }, { id: 'raise', label: `3-bet (${num(size3)} BB)` }],
      evs, unit: 'BB', tol,
      why: (b) => b.includes('raise') ? `3-bet rende mais: o ${opener} desiste ${pct(fe, 0)} das vezes e você ainda tem ${pct(eqTop)} quando ele continua.` : b.includes('call') ? `Bom preço: com o ante, você paga ${num(callCost)} BB num pote de ${num(callPot)} BB e tem ${pct(eq)} de equity.` : `Com ${pct(eq)} de equity e uma mão que joga mal ${ip ? 'depois do flop' : 'fora de posição'}, nem o bom preço do ante compensa.`,
      explanation: `<p>Range de open do ${opener}: ~${num(E.rangePercent(openSet), 0)}% das mãos. Sua equity contra ele: <b>${pct(eq)}</b>.</p>` +
        `<p>Pagar custa ${num(callCost)} BB para disputar ${num(callPot)} BB (${num(open)} dele + ${num(open)} seus + ${num(dead)} de ${opener === 'SB' ? 'ante' : 'SB e ante'}). Preço puro: ${pct(callCost / callPot)}. ${ip ? 'Mesmo em posição' : 'Fora de posição'}, uma mão assim realiza ~${pct(R, 0)} da equity: EV(call) ≈ ${pct(R, 0)} × ${pct(eq)} × ${num(callPot)} − ${num(callCost)} = <b>${sgn(evs.call)}</b>.</p>` +
        `<p>3-bet: o ${opener} desiste ~${pct(fe, 0)} das vezes${fe < fe0 ? ' (menos que o normal: esta mão fica fora da lista usual de 3-bet, e quem aumenta com tudo é pago mais vezes)' : ''}. Quando continua, sua equity contra essa parte forte é ${pct(eqTop)}, e em ${pct(jam, 0)} dessas vezes ele vai all-in: EV ≈ <b>${sgn(evs.raise)}</b>.</p>` +
        `<p class="small">Com ante e open pequeno, o BB defende muito largo: quanto mais tarde a posição de quem abriu, mais mãos você paga. Mãos de naipes diferentes e sem ligação são as primeiras a sair. Com menos de 25 BB, o 3-bet costuma ser all-in.</p>`,
    });
  }
  // Quem abriu e vai all-in contra um 3-bet, com 30 a 50 BB.
  const MTT_4BET = 'TT+,AQs+,AKo,A5s';
  // Quanto da equity o BB realiza com cada tipo de mão: naipe igual, par e cartas ligadas jogam melhor
  // depois do flop; carta baixa solta de naipes diferentes quase nunca chega ao showdown.
  function bbRealization(cls, ip) {
    const hi = E.RANKS.indexOf(cls[0]), lo = E.RANKS.indexOf(cls[1]);
    let r = 0.72;
    if (hi === lo) r += 0.08;
    else {
      const gap = hi - lo - 1;
      if (cls[2] === 's') r += 0.08;
      if (gap <= 1) r += 0.03; else if (gap >= 4 && lo < 8 && hi < 12) r -= hi === 11 ? 0.04 : 0.08; // Ás e Rei altos ainda ganham no showdown
      if (cls[2] === 'o' && lo < 6 && hi < 12) r -= 0.06;
    }
    return clamp(r + (ip ? 0.12 : 0), 0.5, 0.95);
  }

  // ---------- Torneio com 20 a 40 BB (BB ante) ----------
  // Ranges de open-raise de 2,2 BB com stack médio e BB ante, por jogadores atrás. Aproximações didáticas
  // de charts de MTT: o ante deixa o pote maior, então as posições finais abrem mais que no cash.
  const MTT_RFI_BY_BEHIND = {
    8: '55+,A7s+,A5s-A3s,K9s+,QTs+,J9s+,T9s,98s,ATo+,KQo',
    7: '44+,A5s+,A4s-A3s,K9s+,Q9s+,J9s+,T9s,98s,ATo+,KJo+',
    6: '33+,A3s+,K8s+,Q9s+,J9s+,T9s,98s,87s,ATo+,KJo+,QJo',
    5: '44+,A2s+,K8s+,Q9s+,J9s+,T9s,98s,87s,A9o+,KJo+,QJo',
    4: '33+,A2s+,K7s+,Q8s+,J8s+,T8s+,97s+,87s,76s,A8o+,KTo+,QTo+,JTo',
    3: '22+,A2s+,K5s+,Q6s+,J7s+,T7s+,96s+,86s+,75s+,65s,54s,A5o+,K9o+,Q9o+,J9o+,T9o',
    2: '22+,A2s+,K2s+,Q3s+,J5s+,T6s+,95s+,85s+,74s+,64s+,53s+,A2o+,K7o+,Q8o+,J8o+,T8o+,98o,87o',
    1: '22+,A2s+,K2s+,Q4s+,J6s+,T6s+,96s+,85s+,75s+,64s+,54s,A2o+,K8o+,Q9o+,J9o+,T9o',
    HU: '22+,A2s+,K2s+,Q2s+,J2s+,T2s+,92s+,83s+,73s+,63s+,52s+,42s+,32s,A2o+,K2o+,Q2o+,J4o+,T5o+,95o+,85o+,74o+,64o+,54o',
  };
  const MTT_OPEN = 2.2;
  // Open de torneio pelo stack: min-raise com ~20 BB, 2,2 BB no meio e 2,3 BB com stack mais fundo.
  const mttOpenSize = (S) => !S ? MTT_OPEN : S <= 22 ? 2 : S <= 35 ? 2.2 : 2.3;
  // Tamanho de open único para todos os módulos: torneio (20-40 BB com ante) usa 2,2 BB;
  // no cash depende de quantos jogadores ficam atrás (OPEN_SIZE).
  function openSizeFor(format, n, pos, S) {
    return format === 'tournament' ? mttOpenSize(S) : OPEN_SIZE(n, pos);
  }
  // Range de open de quem abriu, no formato certo.
  function openRangeFor(format, n, pos) {
    const T = format === 'tournament' ? MTT_RFI_BY_BEHIND : RFI_BY_BEHIND;
    return T[rfiKey(n, pos)];
  }
  // 3-bet all-in contra um open: quem abriu paga com as mãos que têm equity contra o range de all-in,
  // e o range de all-in é o das mãos que lucram contra esse call. Resolvemos os dois juntos (fictitious play
  // sobre a matriz de equity), para o vilão não pagar "apertado demais" contra um all-in largo.
  // o: { openSet, potFold (o que o herói ganha se ele desiste), potCalled (pote final), risk (o que o herói
  //      põe a mais), need (equity que quem abriu precisa para pagar), wake (chance de alguém atrás acordar) }
  const shoveEqCache = new Map();
  function reshoveEquilibrium(o) {
    const key = [...o.openSet].join() + '|' + [o.potFold, o.potCalled, o.risk, o.need, o.wake].map(x => x.toFixed(3)).join();
    if (shoveEqCache.has(key)) return shoveEqCache.get(key);
    const C = E.ALL_CLASSES, W = C.map(E.comboCount);
    const open = C.map(c => o.openSet.has(c));
    const eqM = (a, b) => { const v = E.classEquity(a, b); return v === null ? 0.5 : v; };
    const avgH = new Array(C.length).fill(0), avgC = new Array(C.length).fill(0);
    let hF = C.map(() => 1), cF = C.map((_, j) => open[j] ? 1 : 0);
    const IT = 60;
    for (let it = 1; it <= IT; it++) {
      // melhor resposta de quem abriu (paga ou desiste) contra o range de all-in
      for (let j = 0; j < C.length; j++) {
        if (!open[j]) continue;
        let w = 0, t = 0;
        for (let h = 0; h < C.length; h++) if (hF[h] > 0) { const k = W[h] * hF[h]; w += k * eqM(C[j], C[h]); t += k; }
        avgC[j] += (((t ? w / t : 0) >= o.need ? 1 : 0) - avgC[j]) / it;
      }
      cF = avgC.slice();
      // melhor resposta do herói (all-in ou desiste) contra esse call
      let cw = 0, ow = 0;
      for (let j = 0; j < C.length; j++) if (open[j]) { ow += W[j]; cw += W[j] * cF[j]; }
      const pCall = ow ? cw / ow : 0;
      for (let h = 0; h < C.length; h++) {
        let w = 0, t = 0;
        for (let j = 0; j < C.length; j++) if (cF[j] > 0) { const k = W[j] * cF[j]; w += k * eqM(C[h], C[j]); t += k; }
        const eq = t ? w / t : 0.5;
        const ev = (1 - o.wake) * ((1 - pCall) * o.potFold + pCall * (eq * o.potCalled - o.risk)) + o.wake * (-0.6 * o.risk);
        avgH[h] += ((ev > 0 ? 1 : 0) - avgH[h]) / it;
      }
      hF = avgH.slice();
    }
    const out = { callSet: new Set(C.filter((c, j) => open[j] && cF[j] >= 0.5)), shoveSet: new Set(C.filter((c, h) => hF[h] >= 0.5)) };
    if (shoveEqCache.size > 200) shoveEqCache.clear();
    shoveEqCache.set(key, out);
    return out;
  }

  function mttOpen() {
    const fp = FORCE.pos && FORCE.pos !== 'BB' ? forcedN(FORCE.pos, [9, 9, 8, 7, 6, 6, 5, 4, 3, 2]) : null;
    const n = fp || randomTableSize();
    const heroIdx = fp ? POSITIONS[n].indexOf(FORCE.pos) : rand(n - 1);
    const pos = POSITIONS[n][heroIdx];
    const behind = n - 1 - heroIdx;
    const S = FORCE.stack ? nearestOf([20, 22, 25, 28, 30, 35, 40], FORCE.stack) : pick([20, 22, 25, 28, 30, 35, 40]);
    const OPEN = mttOpenSize(S);
    const rangeStr = MTT_RFI_BY_BEHIND[rfiKey(n, pos)];
    const set = rng(rangeStr);
    const cls = pickHandForRange(set);
    const { inR: inRange, border, grades } = openGrades(cls, set);
    const defs = preflopDefs(n, heroIdx, (p) => p === pos ? S : S * (0.6 + Math.random() * 1.2));
    defs.BB.stack -= 1;
    const table = makeTable(n, defs, 1);
    const behindTxt = n === 2 ? 'Heads-up, você no SB (botão).' : `Você está em ${POS_NAME[pos]} com <b>${behind}</b> jogador${behind > 1 ? 'es' : ''} atrás.`;
    return finalize({
      module: 'preflop', format: 'tournament', subtype: 'mtt_open', title: 'Pré-flop', hero: E.cardsForClass(cls), board: [], table,
      notes: [{ label: 'Seu stack', value: `${S} BB` }],
      question: `${foldedToYou(n, heroIdx)} Você tem ${S} BB. Abre ou desiste?`,
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'raise', label: `Abrir (raise ${num(OPEN)} BB)` }],
      grades, range: rangeOfSet(set, `Range de open do ${pos} com ${S} BB`, 'Torneio com BB ante.'),
      why: inRange ? (border ? `${nomeMao(cls)} é das últimas mãos do range de ${pos} com ${S} BB: abrir é o padrão, por pouco.` : `${nomeMao(cls)} é forte o bastante para abrir de ${pos} com ${S} BB: ali se abrem cerca de ${num(E.rangePercent(set), 0)}% das mãos.`)
        : (border ? `${cls} fica logo fora do range de ${pos}: o padrão é desistir.` : `${cls} é fraca demais para abrir de ${pos} com ${behind} jogador${behind > 1 ? 'es' : ''} atrás.`),
      explanation: `<p>${behindTxt} Com ${S} BB e BB ante, o open padrão é pequeno (<b>${num(OPEN)} BB</b>: ${S <= 22 ? 'com stack curto, min-raise para arriscar pouco' : S <= 35 ? 'o tamanho mais comum com 25 a 35 BB' : 'um pouco maior com stack mais fundo'}) e o range é de cerca de <b>${num(E.rangePercent(set), 0)}%</b> das mãos.</p>` +
        `<p><b>${cls}</b> ${inRange ? 'está' : 'não está'} no range${border ? ' (fica na borda)' : ''}.</p>` +
        `<p class="mono small">${rangeStr.replace(/,/g, ', ')}</p>` +
        `<p class="small">Com ante o pote já começa com 2,5 BB, então roubar os blinds vale mais e as posições finais abrem ${SO ? 'bem mais mãos' : 'mais que no cash'}. Nas primeiras posições o range continua apertado, porque com stack médio você não consegue pagar um all-in com mãos marginais. Ranges aproximados, não saída de solver.</p>`,
    });
  }

  function mttReshove() {
    const n = pick([9, 9, 8, 7, 6, 6, 5]);
    const pos = POSITIONS[n];
    const oIdx = rand(n - 2); // quem abriu (antes do SB)
    const opener = pos[oIdx];
    const heroIdx = oIdx + 1 + rand(n - 1 - oIdx); // qualquer posição depois de quem abriu
    const heroPos = pos[heroIdx];
    const S = pick([12, 14, 15, 16, 18, 20, 22, 25]);
    const openStack = Math.max(S, round1(S * (0.8 + Math.random() * 1.6)));
    const MTT_OPEN = mttOpenSize(Math.min(openStack, 40)); // o open de quem abriu depende do stack dele
    // no BB o herói já pagou o ante (BB ante): sobra S − 1 para jogar
    const heroAnte = heroPos === 'BB' ? 1 : 0;
    const heroChips = S - heroAnte;
    const eff = Math.min(heroChips, openStack);
    const openSet = rng(MTT_RFI_BY_BEHIND[rfiKey(n, opener)]);
    // mão do herói: perto da fronteira de lucro, para o spot não ser óbvio
    let cls = pick(E.ALL_CLASSES);
    const heroPosted = heroPos === 'SB' ? 0.5 : heroPos === 'BB' ? 1 : 0;
    const deadBlinds = (heroPos === 'SB' ? 0 : 0.5) + (heroPos === 'BB' ? 0 : 1);
    const pot = MTT_OPEN + 1 /* ante */ + deadBlinds + heroPosted;
    // jogadores que ainda falam depois do herói podem acordar com mão grande: ~2,5% cada
    const behindHero = pos.slice(heroIdx + 1).length;
    const wake = 1 - Math.pow(0.975, behindHero);
    // quem abriu paga (eff − open) para disputar o pote inteiro
    const { callSet, shoveSet } = reshoveEquilibrium({ openSet, potFold: pot, potCalled: 2 * eff + 1 + deadBlinds, risk: eff - heroPosted,
      need: (eff - MTT_OPEN) / (2 * eff + 1 + deadBlinds), wake });
    const comb = (set) => { let k = 0; for (const c of set) k += E.comboCount(c); return k; };
    const pCall = callSet.size ? comb(callSet) / comb(openSet) : 0;
    const evOf = (c) => {
      const h = E.cardsForClass(c);
      const eq = callSet.size ? eqClasses(h, callSet) : 0.5;
      const called = eq * (2 * eff + 1 + deadBlinds) - (eff - heroPosted);
      return { eq, ev: (1 - wake) * ((1 - pCall) * pot + pCall * called) + wake * (-0.6 * (eff - heroPosted)) };
    };
    const cands = shuffle(E.ALL_CLASSES.slice()).slice(0, 60).map(c => ({ c, ...evOf(c) }));
    const near = cands.filter(x => Math.abs(x.ev) > 0.15 && Math.abs(x.ev) < 6);
    const chosen = pickSide(near, x => x.ev, () => ({ ok: 0.15, inacc: 0.5 }), wants('push')) || pick(near.length ? near : cands);
    cls = chosen.c;
    const { eq, ev } = chosen;
    const hole = E.cardsForClass(cls);
    const defs = {};
    pos.forEach((p, i) => {
      const bet = p === 'SB' ? 0.5 : p === 'BB' ? 1 : 0;
      defs[p] = { state: i < heroIdx ? 'folded' : 'waiting', bet, stack: S * (0.6 + Math.random() * 1.4) - bet };
    });
    defs.BB.stack -= 1;
    defs[opener] = { state: 'villain', bet: MTT_OPEN, stack: openStack - MTT_OPEN };
    defs[heroPos] = { state: 'hero', bet: heroPosted, stack: S - heroPosted - (heroPos === 'BB' ? 1 : 0) };
    const table = makeTable(n, defs, 1);
    const called = eq * (2 * eff + 1 + deadBlinds) - (eff - heroPosted);
    return finalize({
      module: 'preflop', format: 'tournament', subtype: 'mtt_reshove', title: 'Pré-flop', hero: hole, board: [], table,
      range: rangeOfSet(callSet, `Mãos com que o ${opener} paga o all-in`, `Do range de open dele (~${num(E.rangePercent(openSet), 0)}%), só estas pagam.`),
      notes: [{ label: 'Stack efetivo', value: `${num(eff)} BB` }],
      question: `${opener} abriu para ${num(MTT_OPEN)} BB. Você tem ${num(heroChips)} BB em ${heroPos}. All-in ou desiste?`,
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'push', label: `All-in (${num(heroChips)} BB)` }],
      evs: { fold: 0, push: ev }, unit: 'BB', tol: { ok: 0.1, inacc: 0.5 },
      why: ev > 0 ? `O ${opener} desiste ${pct(1 - pCall, 0)} das vezes e, quando paga, você ainda tem ${pct(eq)}: o all-in rende ${sgn(ev)}.`
        : `O ${opener} paga ${pct(pCall, 0)} das vezes e ${cls} tem só ${pct(eq)} contra esse range: o all-in perde ${sgn(ev)}.`,
      explanation: `<p>Range de open do ${opener}: ~${num(E.rangePercent(openSet), 0)}% das mãos. Contra um all-in de ${num(eff)} BB ele paga com ~${num(E.rangePercent(callSet), 0)}% (${pct(pCall, 0)} do range dele).</p>` +
        `<p>Pote antes do seu all-in: ${num(pot)} BB. Se ele desiste, você ganha isso. Se paga, sua equity é <b>${pct(eq)}</b>: ${pct(eq)} × ${num(2 * eff + 1 + deadBlinds)} − ${num(eff - heroPosted)} = ${sgn(called)}.</p>` +
        `<p>EV(all-in) ≈ ${pct(1 - pCall, 0)} × ${num(pot)} + ${pct(pCall, 0)} × (${sgn(called)})${behindHero ? `, descontando a chance (${pct(wake, 0)}) de alguém atrás acordar com mão grande` : ''} = <b>${sgn(ev)}</b>.</p>` +
        `<p class="mono small">Ele paga com: ${[...callSet].join(', ') || 'nada'}</p>` +
        `<p class="small">Range de all-in que lucra aqui (~${num(E.rangePercent(shoveSet), 0)}% das mãos): ${E.ALL_CLASSES.filter(c => shoveSet.has(c)).join(', ')}. O call dele é calculado contra esse range, e não contra um range fixo.</p>` +
        `<p class="small">O 3-bet all-in com 12 a 25 BB funciona porque o open pequeno coloca dinheiro morto no pote${pCall < 0.5 ? ' e quem abriu desiste da maior parte do range' : ''}. Em chip EV, sem ICM: perto da bolha, aperte o range.</p>`,
    });
  }

  // Na borda do range de Nash (EV quase zero) push e fold valem o mesmo: a explicação diz isso em vez de
  // "está/não está no range", que fazia a outra resposta parecer errada.
  const NASH_TOL = { ok: 0.05, inacc: 0.3 };
  const nashEdge = (ev) => Math.abs(ev) <= NASH_TOL.ok;
  function pushFoldTournament() {
    const ante = Math.random() < 0.6 ? 'bb' : 'none';
    const S = FORCE.stack ? nearestOf(N.stacks, FORCE.stack) : pick(N.stacks);
    const fp = FORCE.pos && FORCE.pos !== 'BB' ? forcedN(FORCE.pos, [9, 9, 8, 7, 6, 6, 5, 4, 3, 2]) : null;
    const n = fp || randomTableSize();
    const pos = POSITIONS[n];
    const heroIdx = fp ? POSITIONS[n].indexOf(FORCE.pos) : rand(n - 1);
    const k = n - 1 - heroIdx; // jogadores atrás do pusher
    const D = N.data[ante][S][k];
    const anteAmt = N.antes[ante];
    const others = () => S * (1 + Math.random() * 1.5);
    const notes = [{ label: 'Stack efetivo', value: `${S} BB` }, { label: 'Ante', value: ante === 'bb' ? 'BB ante (1 BB)' : 'sem ante' }];
    const nashNote = `<p class="small">Tabela de Nash calculada para ${S} BB ${ante === 'bb' ? 'com BB ante' : 'sem ante'}. <b>Limites do Nash:</b> supõe que os dois jogam perfeito, que só um jogador paga (sem overcall) e conta fichas, não dinheiro (sem ICM). Contra quem paga pouco, empurre mais; contra quem paga demais, menos; perto da bolha, use o ICM (o treino tem spots de push/fold com ICM).</p>`;

    if (FORCE.pos === 'BB' || (SUB ? SUB === 'nash_call' : !fp && Math.random() < 0.4)) {
      // O herói está no BB e alguém foi all-in.
      const set = new Set(D.bbCall);
      const cls = pickHandForRange(set);
      const idx = N.classes.indexOf(cls);
      const pusher = pos[heroIdx];
      const defs = {};
      pos.forEach((p, i) => {
        const bet = p === 'SB' ? 0.5 : p === 'BB' ? 1 : 0;
        defs[p] = { state: 'folded', bet, stack: others() - bet };
      });
      defs[pusher] = { state: 'villain', bet: S, stack: 0, allIn: true };
      defs.BB = { state: 'hero', bet: 1, stack: Math.max(S + anteAmt, others()) - 1 - anteAmt }; // cobre o all-in mesmo depois do ante
      const table = makeTable(n, defs, anteAmt);
      const ev = D.bbCallEV[idx];
      return finalize({
        module: 'preflop', format: 'tournament', subtype: 'nash_call', title: 'Pré-flop', hero: E.cardsForClass(cls), board: [], table, notes,
        range: rangeOfSet(set, `Range de call do BB (Nash, ${S} BB)`, `Quem empurra (${pusher}) vai all-in com ~${num(D.pushPct, 0)}% das mãos.`),
        question: `${pusher} foi all-in com ${S} BB. Você está no BB. Paga?`,
        options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'call', label: 'Pagar (call)' }],
        evs: { fold: 0, call: ev }, unit: 'BB', tol: NASH_TOL,
        why: nashEdge(ev) ? `${nomeMao(cls)} fica na borda do range de call de Nash do BB com ${S} BB: pagar e desistir valem quase o mesmo (${sgn(ev)}), as duas respostas contam como certas.` : `${nomeMao(cls)} ${set.has(cls) ? 'está' : 'não está'} no range de call de Nash do BB com ${S} BB (~${num(D.callPct, 0)}% das mãos).`,
        explanation: `<p>O ${pusher} empurra cerca de <b>${num(D.pushPct, 0)}%</b> das mãos nessa situação. O BB paga com ~<b>${num(D.callPct, 0)}%</b>.</p>` +
          `<p><b>${cls}</b> ${set.has(cls) ? 'está' : 'não está'} no range de call de Nash.</p>` +
          `<p class="mono small">Call: ${D.bbCall.join(', ')}</p>` + nashNote,
      });
    }
    const set = new Set(D.push);
    const cls = pickHandForRange(set);
    const idx = N.classes.indexOf(cls);
    const defs = preflopDefs(n, heroIdx, (p) => p === pos[heroIdx] ? S : others());
    defs.BB.stack -= anteAmt;
    const table = makeTable(n, defs, anteAmt);
    const ev = D.pushEV[idx];
    const pushLabel = 'All-in (push)';
    return finalize({
      module: 'preflop', format: 'tournament', subtype: 'nash_push', title: 'Pré-flop', hero: E.cardsForClass(cls), board: [], table, notes,
      range: rangeOfSet(set, `Range de push de Nash (${S} BB, ${k} atrás)`, `O BB paga com ~${num(D.callPct, 0)}% das mãos.`),
      question: `${foldedToYou(n, heroIdx)} Push ou fold?`,
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'push', label: pushLabel }],
      evs: { fold: 0, push: ev }, unit: 'BB', tol: NASH_TOL,
      why: nashEdge(ev) ? `${nomeMao(cls)} fica na borda do range de push com ${S} BB e ${k} jogador${k > 1 ? 'es' : ''} atrás: all-in e fold valem quase o mesmo (${sgn(ev)}), as duas respostas contam como certas.` : `${nomeMao(cls)} ${set.has(cls) ? 'está' : 'não está'} no range de push de Nash com ${S} BB e ${k} jogador${k > 1 ? 'es' : ''} atrás (~${num(D.pushPct, 0)}% das mãos).`,
      explanation: `<p>${n === 2 ? 'Heads-up, você no SB.' : `Você está em ${POS_NAME[pos[heroIdx]]} com <b>${k}</b> jogador${k > 1 ? 'es' : ''} atrás.`} Range de push de Nash: <b>${num(D.pushPct, 0)}%</b> das mãos.</p>` +
        `<p><b>${cls}</b> ${set.has(cls) ? 'está' : 'não está'} no range.</p>` +
        `<p class="mono small">Push: ${D.push.join(', ')}</p>` +
        `<p class="small">Com stack curto, o all-in ganha muito pelo fold equity: blinds e antes já valem bastante em relação ao seu stack. Com ante, o pote é maior e o range abre.</p>` + nashNote,
    });
  }

  // ======================= PÓS-FLOP =======================
  const VILLAIN_TYPES = {
    tight: { name: 'Tight (aposta quase só com valor)', desc: 'top pair ou melhor' },
    regular: { name: 'Regular', desc: 'top pair+, segundo par às vezes, draws fortes e alguns blefes' },
    agressivo: { name: 'Agressivo (blefa muito)', desc: 'qualquer par, qualquer draw e muitos blefes' },
  };
  // Quanto o agressor blefa conforme a textura: em board seco ele tem vantagem de range e blefa mais.
  const AIR_BY_TEXTURE = { dry: 1.3, drytop: 1.2, ace: 1.2, paired: 1.4, monotone: 0.8, wet: 0.7, middle: 0.7 };

  // Quanto de uma mão aposta, pelo tipo de jogador, a força (madeClass) e os outs. air = fator de blefe do board.
  function betWeight(type, m, outs, air, { multiway = false, big = false, small = false } = {}) {
    const strong = m === 'forte' || m === 'overpair' || m === 'toppair';
    if (type === 'tight') return strong ? 1 : (small && m === 'midpair') ? 0.3 : 0;
    if (type === 'regular') {
      if (strong) return 1;
      if (m === 'midpair') return big ? 0.15 : small ? 0.8 : 0.4;
      if (outs >= 8) return multiway ? 0.7 : 1;
      if (outs >= 4) return (small ? 0.45 : 0.3) * (multiway ? 0.6 : 1);
      return 0.1 * air;
    }
    if (m !== 'fraca') return (big && m === 'midpair') ? 0.6 : 1;
    if (outs >= 4) return multiway ? 0.7 : 1;
    return 0.35 * air;
  }

  // Range do apostador e de quem pagou, partindo do range pré-flop de cada um.
  // sizeFrac (aposta ÷ pote, opcional): aposta grande é polarizada (mais mãos fortes e blefes, menos mãos médias);
  // aposta pequena é "merged" (mais mãos médias e draws fracos, menos blefes puros).
  function rangesFor(type, board, dead, bettorPre, callerPres, multiway, sizeFrac = 0) {
    const tex = E.textureOf(board);
    const big = sizeFrac >= 0.7, small = sizeFrac > 0 && sizeFrac <= 0.4;
    const air = (AIR_BY_TEXTURE[tex.kind] || 1) * (multiway ? 0.3 : 1) * (big ? 1.5 : small ? 0.7 : 1);
    const bettor = [], callers = callerPres.map(() => []);
    for (const cards of E.allCombos([...board, ...dead])) {
      const cls = E.handClass(cards[0], cards[1]);
      const inB = bettorPre.has(cls);
      const inC = callerPres.map(s => s.has(cls));
      if (!inB && !inC.some(Boolean)) continue;
      const m = E.madeClass(cards, board);
      const outs = board.length < 5 ? E.drawOuts(cards, board).length : 0;
      if (inB) {
        const w = betWeight(type, m, outs, air, { multiway, big, small });
        if (w > 0) bettor.push({ cards, w });
      }
      // quem paga uma aposta: pares e draws, raramente nada; mãos muito fortes às vezes só pagam (slowplay)
      let wc = 0;
      if (m === 'toppair' || m === 'overpair' || m === 'midpair') wc = 1;
      else if (m === 'forte') wc = multiway ? 0.15 : 0.4;
      else if (outs >= 8) wc = 1;
      else if (outs >= 4) wc = 0.5;
      else wc = 0.03;
      inC.forEach((ok, i) => { if (ok) callers[i].push({ cards, w: wc }); });
    }
    return { bettor, callers, tex };
  }
  const sizeNote = (kind) => kind === 'big' ? 'Aposta grande costuma ser polarizada: mãos fortes ou blefes, poucas mãos médias.'
    : kind === 'small' ? 'Aposta pequena é mais "merged": muitas mãos médias e draws, poucos blefes puros.' : 'Aposta média: um pouco de tudo.';
  const MADE_PT = { forte: 'dois pares ou melhor', overpair: 'overpair', toppair: 'top pair', midpair: 'par médio/baixo', fraca: 'mão fraca / só draw' };
  const preRangeBettor = (n, pos) => pos === 'BB' ? rng(BB_FLAT) : rng((SO ? MTT_RFI_BY_BEHIND : RFI_BY_BEHIND)[rfiKey(n, pos)]);
  const preRangeCaller = (pos) => rng(pos === 'BB' ? BB_FLAT : COLD_CALL);

  // Mãos com que alguém chega ao flop naquela posição: as que abre e as que paga. Sem isso apareciam 6-2 no CO.
  const heroPreCache = {};
  const heroPre = (n, pos) => heroPreCache[n + pos] || (heroPreCache[n + pos] = new Set([...preRangeCaller(pos), ...(pos === 'BB' ? [] : preRangeBettor(n, pos))]));
  function dealPostflop(street, pre) {
    let hole, board, made;
    for (let t = 0; t < 4000; t++) {
      const cards = E.deal(2 + street);
      hole = cards.slice(0, 2); board = cards.slice(2);
      if (!pre.has(E.handClass(hole[0], hole[1]))) continue;
      made = E.madeClass(hole, board);
      const outs = street < 5 ? E.drawOuts(hole, board).length : 0;
      if (made !== 'fraca' || outs >= 8) break;
    }
    return { hole, board, made };
  }

  function postflopCash(format = 'cash') {
    const cash = format === 'cash';
    // rascunho do spot com a equity estimada rápido; a conta final vem depois, com o spot escolhido
    const S = search(() => {
      const street = pick([3, 4, 4, 5, 5]);
      const multi = SUB ? SUB === 'call_multiway' : Math.random() < 0.5;
      const n = multi ? pick([9, 9, 9, 8, 8, 7, 6, 6, 5, 4, 3]) : randomTableSize();
      const spot = multiwaySpot(n, multi ? pick([2, 2, 2, 3, 3]) : 1);
      const { hole, board, made } = dealPostflop(street, heroPre(n, spot.heroPos));
      const k = spot.callers.length;
      const vt = pick(Object.keys(VILLAIN_TYPES));
      // o tamanho vem antes: o range de quem aposta depende dele
      const sizeKind = pick(['small', 'mid', 'big', 'big']);
      const FRACS = { small: [0.25, 0.33], mid: [0.5, 0.66], big: [0.75, 1, 1.25, 1.5, 2] }[sizeKind];
      const repFrac = { small: 0.33, mid: 0.58, big: 1 }[sizeKind];
      const preB = preRangeBettor(n, spot.bettor);
      const R = rangesFor(vt, board, hole, preB, spot.callers.map(preRangeCaller), k > 0, repFrac);
      // heads-up no turn/river: ele apostou em todas as ruas, então o range é o que sobrevive a cada aposta
      const barrel = !k && street >= 4;
      const bettorR = barrel ? barrelRange(vt, hole, board, preB, repFrac) : R.bettor;
      const ranges = [bettorR, ...R.callers];
      if (ranges.some(r => !r.length)) return null;
      const eq = eqDraft(hole, board, ranges);
      const pot = pick(cash ? [6, 8, 10, 14, 20, 30, 40] : [5, 6, 7, 8, 10, 12, 15, 18]);
      const finalOf = (b) => pot + b * (k + 2);
      const bets = FRACS.map(f => Math.max(0.5, Math.round(pot * varied(f) * 2) / 2));
      const bet = pickSide(bets, b => eq * finalOf(b) - b, b => cashTol(finalOf(b), street), wants('call')) || pick(bets);
      return { street, hole, board, made, n, spot, k, vt, sizeKind, preB, R, barrel, bettorR, ranges, pot, bet, finalOf, evs: { fold: 0, call: eq * finalOf(bet) - bet }, tol: cashTol(finalOf(bet), street) };
    });
    const { street, hole, board, made, n, spot, k, vt, sizeKind, R, barrel, bettorR, ranges, pot, bet, finalOf } = S;
    const frac = bet / pot;
    let equity, eqNote = '';
    if (street === 3) {
      const eqNext = eqMulti(hole, board, ranges, 2500, 1);
      const eqRiver = eqMulti(hole, board, ranges, 3000);
      equity = (eqNext + eqRiver) / 2;
      eqNote = `<p class="small">No flop a aposta não é all-in: usamos a média entre a equity até o turn (${pct(eqNext)}) e até o river (${pct(eqRiver)}), porque ainda haverá apostas no turn. Esta conta não desconta a sua posição: em "${SO ? 'Pagar ou aumentar?' : 'Fold, Call ou Raise'}", fora de posição, a mesma mão vale um pouco menos.</p>`;
    } else {
      equity = eqMulti(hole, board, ranges, k ? 3500 : 5000);
    }
    const streetName = { 3: 'Flop', 4: 'Turn', 5: 'River' }[street];
    const finalPot = finalOf(bet);
    const required = bet / finalPot;
    const evCall = equity * finalPot - bet;
    const defs = {};
    const stackBase = betStack(format, pot, bet);
    defs[spot.heroPos] = { state: 'hero', stack: stackBase - pot / 2 };
    defs[spot.bettor] = { state: 'villain', bet, stack: stackBase - pot / 2 - bet };
    for (const c of spot.callers) defs[c] = { state: 'caller', bet, stack: stackBase - pot / 2 - bet + extraStack(format, 40) };
    const table = makeTable(n, defs, pot, cash ? 100 : stackBase);
    return finalize({
      module: 'postflop', format, subtype: k ? 'call_multiway' : 'call_vs_range', title: streetName, hero: hole, board, table,
      notes: [{ label: 'Apostador', value: VILLAIN_TYPES[vt].name }].concat(deepNote(format)),
      range: rangeOfCombos(bettorR, `Range com que o ${spot.bettor} aposta ${pct(frac, 0)} do pote`, sizeNote(sizeKind), [...hole, ...board]),
      question: k ? `Aposta e ${k === 1 ? '1 call' : k + ' calls'} antes de você. O que você faz?` : barrel ? `O vilão apostou em todas as ruas e você pagou. No ${streetName.toLowerCase()} ele apostou de novo. O que você faz?` : 'O vilão apostou. O que você faz?',
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'call', label: 'Pagar (call)' }],
      evs: { fold: 0, call: evCall }, unit: 'BB', tol: cashTol(finalPot, street),
      why: whyEq(equity, required),
      explanation: `<p>Sua mão: <b>${handName(hole, board)}</b> (${MADE_PT[made]}). Flop ${R.tex.label}.</p>` +
        `<p>Range do apostador: começa no range pré-flop do ${spot.bettor} e, por ser ${VILLAIN_TYPES[vt].name.split(' (')[0].toLowerCase()}, aposta com ${VILLAIN_TYPES[vt].desc}.` +
        (k ? ' Em pote multiway quase ninguém blefa, e quem só pagou costuma ter pares e draws (raramente slowplay).' : ` Neste tipo de flop ele blefa ${AIR_BY_TEXTURE[R.tex.kind] >= 1.1 ? 'mais' : AIR_BY_TEXTURE[R.tex.kind] <= 0.8 ? 'menos' : 'o normal'}.`) + '</p>' +
        `<p>Tamanho: ${num(bet)} BB num pote de ${num(pot)} (${pct(frac, 0)}). ${sizeNote(sizeKind)}${barrel ? ' Como ele apostou em todas as ruas, só sobram as mãos que apostariam ' + (street === 5 ? 'três vezes: as fortes e os draws que viraram blefe.' : 'duas vezes: as fortes e os draws.') : ''}</p>` +
        `<p>Sua equity contra ${PLAYERS_PT(k + 1)}: <b>${pct(equity)}</b>.${k ? ' Quanto mais gente na mão, menor a sua chance de ganhar.' : ''}</p>` + eqNote +
        `<p>Equity necessária: ${num(bet)} / ${num(finalPot)} = <b>${pct(required)}</b>. EV(call) = ${pct(equity)} × ${num(finalPot)} − ${num(bet)} = <b>${sgn(evCall)}</b>.</p>`,
    });
  }

  function postflopTournament() {
    const S = search(() => {
      const street = pick([3, 4, 4, 5]);
      const vt = pick(Object.keys(VILLAIN_TYPES));
      const wantCall = wants('call');
      let best = null;
      for (let t = 0; t < 4; t++) {
        const phase = pickPhase();
        const n = phase.n;
        const spot = multiwaySpot(n, 1);
        const pos = POSITIONS[n];
        const hero = pos.indexOf(spot.heroPos), vil = pos.indexOf(spot.bettor);
        const { hole, board, made } = dealPostflop(street, heroPre(n, spot.heroPos));
        const R = rangesFor(vt, board, hole, preRangeBettor(n, spot.bettor), [], false);
        if (!R.bettor.length) continue;
        const eq = eqDraft(hole, board, [R.bettor]);
        // mesma equity, várias fichas e potes: a decisão muda com o preço e com a premiação
        for (let u = 0; u < 6; u++) {
          const stacks = pos.map(() => phaseStack(phase));
          const pot0 = pick([4, 6, 8, 10, 14, 18]);
          const B = Math.max(3, Math.round(stacks[hero] * pick([0.3, 0.5, 0.8, 1, 1.3])));
          if (Math.min(B, stacks[hero]) > pot0 * 2.5 && (best || u < 5)) continue; // all-in de muitos potes pede outro range
          stacks[vil] = 0;
          const r = allInCall({ stacks, hero, vil, pot0, B, eq, phase });
          const diff = r.evs.call - r.evs.fold;
          const cand = { street, hole, board, made, vt, phase, n, spot, hero, vil, stacks, pot0, B, tex: R.tex, combos: R.bettor, evs: r.evs, tol: r.tol };
          if (!best) best = cand;
          if (Math.abs(diff) > r.tol.ok && (diff > 0) === wantCall) return cand;
        }
      }
      return best;
    });
    const { street, hole, board, made, vt, phase, n, spot, hero, vil, stacks, pot0, B, tex, combos } = S;
    const eq = eqMulti(hole, board, [combos], 3000);
    const r = allInCall({ stacks, hero, vil, pot0, B, eq, phase });
    const pos = POSITIONS[n];
    const defs = {};
    pos.forEach((p, i) => { defs[p] = { state: 'folded', stack: stacks[i] }; });
    defs[spot.heroPos].state = 'hero';
    defs[spot.bettor] = { state: 'villain', stack: 0, bet: B, allIn: true };
    const table = makeTable(n, defs, pot0);
    const notes = [{ label: 'Fase', value: phase.name }, { label: 'Apostador', value: VILLAIN_TYPES[vt].name }];
    if (phase.pay) notes.push({ label: 'Premiação', value: phase.pay.map((p, i) => `${i + 1}º ${money(p)}`).join(' · ') });
    return finalize({
      module: 'postflop', format: 'tournament', subtype: 'allin_call', title: { 3: 'Flop', 4: 'Turn', 5: 'River' }[street], hero: hole, board, table, notes,
      range: rangeOfCombos(combos, `Range com que o ${spot.bettor} vai all-in`, `Sua equity contra ele: ${pct(eq)}.`, [...hole, ...board]),
      question: 'O vilão foi all-in. O que você faz?',
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'call', label: 'Pagar (call)' }],
      evs: r.evs, unit: r.unit, tol: r.tol,
      why: whyEq(eq, r.req, phase.kind !== 'chip'),
      explanation: `<p>Sua mão: <b>${handName(hole, board)}</b> (${MADE_PT[made]}). Flop ${tex.label}.</p>` +
        `<p>Range do vilão: range pré-flop do ${spot.bettor}, apostando com ${VILLAIN_TYPES[vt].desc}. Sua equity: <b>${pct(eq)}</b>.</p>` + r.html,
    });
  }

  // C-bet: o herói abriu antes do flop, o BB pagou e deu check.
  const CBET = {
    dry: { short: 'aposte pequeno com quase todo o range.', size: 'small', why: 'Board seco e baixo: poucos draws, e quem abriu tem mais overpairs e cartas altas. Aposta pequena com quase todo o range funciona.' },
    drytop: { short: 'quem abriu tem vantagem; aposte pequeno e com frequência.', size: 'small', why: 'Carta alta em board seco: vantagem de range de quem abriu (tem mais broadways). Aposta pequena e frequente.' },
    ace: { short: 'o Ás favorece quem abriu; aposte pequeno e com frequência.', size: 'small', why: 'Ás no board favorece quem abriu, que tem muito mais Ax que o BB. Aposta pequena e frequente.' },
    paired: { short: 'difícil o BB ter acertado; aposte pequeno.', size: 'small', why: 'Board pareado: é difícil o BB ter acertado. Aposta pequena com frequência; mãos sem nada podem dar check.' },
    monotone: { short: 'aposte pequeno com valor ou com o naipe, check com o resto.', size: 'small', why: 'Monotone: os ranges ficam parecidos e qualquer carta do naipe muda tudo. Aposta pequena com mãos de valor ou com o naipe, check com o resto.' },
    wet: { short: 'aposte grande com valor e draws, check com mãos fracas.', size: 'big', why: 'Board molhado: muitos draws. Quando apostar, aposte grande para cobrar dos draws; mãos fracas sem draw dão check.' },
    // mesma ideia dos dois primeiros, mas a mesa tem draw possível: não é seca, e o check sem nada também vale
    drydraw: { short: 'há draw possível, mas quem abriu ainda tem vantagem; aposte pequeno. Sem nada na mão, o check também vale.', size: 'small', why: 'Há draw possível nesta mesa, então ela não é seca. Quem abriu ainda tem mais overpairs e cartas altas: a aposta pequena funciona com boa parte do range, e a mão sem nada pode dar check.' },
    middle: { short: 'acerta o range do BB; dê mais check e aposte grande só com mão forte ou draw bom.', size: 'check', why: 'Cartas médias conectadas acertam muito o range do BB, que defende muitas mãos conectadas. Faça mais check; aposte grande só com mãos fortes e draws bons.' },
  };
  // Mão: strong (top pair ou melhor), draw (8+ outs), pair (par médio ou baixo) ou air (nada).
  // Com um par, o check guarda o valor de showdown e também vale; sem nada, no board que favorece quem abriu,
  // o check abre mão de um pote que a aposta pequena leva muitas vezes.
  const CBET_GRADES = {
    small: { strong: { small: 'best', big: 'ok', check: 'inacc' }, draw: { small: 'best', check: 'ok', big: 'inacc' }, pair: { small: 'best', check: 'ok', big: 'inacc' }, air: { small: 'best', check: 'inacc', big: 'inacc' } },
    smallMono: { strong: { small: 'best', big: 'ok', check: 'inacc' }, draw: { small: 'best', check: 'ok', big: 'inacc' }, pair: { check: 'best', small: 'ok', big: 'blunder' }, air: { check: 'best', small: 'inacc', big: 'blunder' } },
    big: { strong: { big: 'best', small: 'inacc', check: 'inacc' }, draw: { big: 'best', check: 'ok', small: 'inacc' }, pair: { check: 'best', small: 'inacc', big: 'inacc' }, air: { check: 'best', small: 'inacc', big: 'inacc' } },
    check: { strong: { big: 'best', small: 'inacc', check: 'ok' }, draw: { big: 'best', check: 'ok', small: 'inacc' }, pair: { check: 'best', small: 'inacc', big: 'blunder' }, air: { check: 'best', small: 'inacc', big: 'blunder' } },
  };
  // Frequência aproximada de c-bet de quem abriu, heads-up e em posição (estudos de solver).
  const CBET_FREQ = { dry: 0.8, drytop: 0.75, ace: 0.7, paired: 0.8, monotone: 0.45, wet: 0.45, middle: 0.35 };
  // Fora de posição e multiway: menos apostas e mãos fracas dão check.
  const CBET_ADJ = {
    oop: { pair: { check: 'best', small: 'inacc', big: 'blunder' }, air: { check: 'best', small: 'inacc', big: 'blunder' } },
    multi: { pair: { check: 'best', small: 'blunder', big: 'blunder' }, air: { check: 'best', small: 'blunder', big: 'blunder' }, draw: { check: 'best', big: 'ok', small: 'inacc' } },
  };
  // Dificuldade de cada tipo de mão no c-bet: valor é a decisão mais clara, par e draw as mais discutíveis.
  // Varia um pouco a cada spot: com um número fixo, o nível 5 seria sempre o mesmo tipo de mão e de board.
  const CBET_HARD = { strong: 0.25, air: 0.4, draw: 0.6, pair: 0.65 };
  // Leitura do flop para quem abriu: textura, força da mão e a nota de cada jogada.
  function cbetSpot(hole, board, mode = 'ip') {
    const tex = E.textureOf(board);
    const made = E.madeClass(hole, board);
    const outs = E.drawOuts(hole, board).length;
    const hand = (made === 'forte' || made === 'overpair' || made === 'toppair') ? 'strong' : outs >= 8 ? 'draw' : made === 'midpair' ? 'pair' : 'air';
    const plan = (tex.kind === 'dry' || tex.kind === 'drytop') && !tex.dry ? CBET.drydraw : CBET[tex.kind];
    const table = plan.size === 'small' ? (tex.kind === 'monotone' ? 'smallMono' : 'small') : plan.size;
    let grades = (CBET_ADJ[mode] && CBET_ADJ[mode][hand]) || CBET_GRADES[table][hand];
    // fora de posição, onde quem abriu tem vantagem, a aposta pequena com par também entra na estratégia
    if (mode === 'oop' && hand === 'pair' && table === 'small') grades = { ...grades, small: 'ok', big: 'inacc' };
    if (plan === CBET.drydraw && hand === 'air' && grades.small === 'best') grades = { ...grades, check: 'ok' };
    // contra dois, com valor em board seco, a aposta grande só é paga por mãos melhores
    if (mode === 'multi' && hand === 'strong' && grades.small === 'best') grades = { ...grades, big: 'inacc' };
    const hard = clamp(CBET_HARD[hand] + (made === 'toppair' ? 0.2 : 0) + (['monotone', 'middle'].includes(tex.kind) ? 0.1 : 0) + (mode === 'ip' ? 0 : 0.05) + (Math.random() - 0.5) * 0.5, 0.05, 0.95);
    return { tex, made, outs, hand, plan, grades, hard, best: Object.keys(grades).find(k => grades[k] === 'best') };
  }
  const cbetWhy = ({ tex, plan, hand, best }) => `Board ${tex.label}: ${plan.short}` + (best === 'small' && hand === 'pair' ? ' Com um par, o check também vale.'
    : best === 'small' && hand === 'air' && plan !== CBET.drydraw ? ' Sem nada na mão, a aposta pequena leva o pote muitas vezes; o check desiste dele.' : '');
  function cbetExercise(format) {
    const r = Math.random();
    const mode = SUB ? { cbet: 'ip', cbet_oop: 'oop', cbet_multi: 'multi' }[SUB] || 'ip' : r < 0.2 ? 'multi' : r < 0.45 ? 'oop' : 'ip';
    const n = mode === 'ip' ? pick([9, 8, 7, 6, 6, 5, 4, 3, 2]) : pick([9, 8, 7, 6, 6, 5]);
    const pos = POSITIONS[n];
    // ip: o BB pagou e deu check. oop: alguém em posição pagou e você fala primeiro.
    // multi: o BB e alguém em posição pagaram; o BB deu check e ainda falta um depois de você.
    const heroPos = mode === 'ip' ? pick(n === 2 ? ['SB'] : pos.slice(0, n - 2)) : pick(pos.slice(0, n - 4));
    const callerPos = mode === 'ip' ? 'BB' : pick(pos.slice(pos.indexOf(heroPos) + 1, n - 2));
    const set = rng(openRangeFor(format, n, heroPos));
    // Sorteia mão e flop até a melhor jogada ser a pedida: no baralho puro, "apostar pequeno" valeria em
    // mais de 80% dos flops. Se a melhor é apostar, em dois terços das vezes o check é erro: a dificuldade
    // sozinha escolheria só pares e draws nos níveis altos, em que o check também vale.
    const classes = E.ALL_CLASSES.filter(c => set.has(c));
    let hole, board, C;
    for (let t = 0; t < 250; t++) {
      hole = E.cardsForClass(pick(classes));
      board = shuffle(E.deck(hole)).slice(0, 3);
      C = cbetSpot(hole, board, mode);
      if (!WANT || (C.best === WANT && (WANT === 'check' || t > 200 || (C.grades.check === 'inacc') === PLAN.clear))) break;
    }
    const { tex, hand, plan, grades } = C;
    const freq = CBET_FREQ[tex.kind] * (mode === 'oop' ? 0.7 : mode === 'multi' ? 0.45 : 1);
    const open = openSizeFor(format, n, heroPos);
    const ante = format === 'tournament' ? 1 : 0;
    const pot = (mode === 'multi' ? 3 * open + 0.5 : 2 * open + (n === 2 ? 0 : heroPos === 'SB' || callerPos === 'SB' ? 0 : 0.5) + (mode === 'oop' ? 1 : 0)) + ante;
    const stack = format === 'cash' ? 100 : pick([25, 30, 40, 50]);
    const small = round1(pot * 0.33), big = round1(pot * 0.75);
    const defs = {};
    pos.forEach(p => { defs[p] = { state: 'folded', stack: format === 'cash' ? undefined : stack * (0.6 + Math.random()) }; });
    defs[heroPos] = { state: 'hero', stack: stack - open };
    defs[callerPos] = { state: 'caller', stack: stack * (0.7 + Math.random() * 0.8) - open };
    if (mode === 'multi') defs.BB = { state: 'caller', stack: stack * (0.7 + Math.random() * 0.8) - open };
    const table = makeTable(n, defs, pot);
    const handTxt = { strong: 'mão de valor', draw: 'draw forte', pair: 'par médio ou baixo, sem draw forte', air: 'nada ainda, sem draw forte' }[hand];
    const weak = hand === 'pair' || hand === 'air';
    const modeTxt = { ip: `heads-up e em posição`, oop: `fora de posição (o ${callerPos} joga depois de você)`, multiway: '', multi: `contra dois oponentes (BB e ${callerPos})` }[mode];
    return finalize({
      module: 'postflop', format, subtype: mode === 'ip' ? 'cbet' : mode === 'oop' ? 'cbet_oop' : 'cbet_multi', title: 'Flop', hero: hole, board, table,
      notes: [{ label: 'Pré-flop', value: mode === 'ip' ? 'você abriu, o BB pagou' : mode === 'oop' ? `você abriu, o ${callerPos} pagou` : `você abriu, o ${callerPos} e o BB pagaram` }],
      range: rangeOfSet(preRangeCaller(callerPos), `Range com que o ${callerPos} pagou`, 'Antes do flop. Compare com o board: quem tem mais mãos fortes aqui, você ou ele?'),
      question: mode === 'ip' ? 'O BB deu check. Qual a sua jogada?' : mode === 'oop' ? `Você fala primeiro no flop (o ${callerPos} está em posição). Qual a sua jogada?` : `O BB deu check e o ${callerPos} ainda fala depois de você. Qual a sua jogada?`,
      options: [{ id: 'check', label: 'Check' }, { id: 'small', label: `Apostar pequeno (33%: ${num(small)} BB)` }, { id: 'big', label: `Apostar grande (75%: ${num(big)} BB)` }],
      grades, hard: C.hard,
      why: mode === 'ip' ? cbetWhy(C) : mode === 'oop' ? `Fora de posição você aposta menos (~${pct(freq, 0)} do range): ${hand === 'pair' && grades.small === 'ok' ? 'com par médio ou baixo, o check é o padrão e a aposta pequena também vale.' : weak ? 'mão fraca sem draw dá check.' : plan.short}` : `Contra dois oponentes, aposte bem menos (~${pct(freq, 0)} do range): ${weak ? 'sem mão forte nem draw, check.' : hand === 'draw' ? 'draw forte pode dar check e ver a carta, ou apostar grande.' : `com valor, aposte ${grades.small === 'best' ? (tex.dry ? 'pequeno neste board seco' : 'pequeno neste board') : 'grande neste board com draws'}.`}`,
      explanation: `<p>Board <b>${tex.label}</b>. ${plan.why}</p>` +
        `<p>Frequência: heads-up e em posição, quem abriu aposta ~<b>${pct(CBET_FREQ[tex.kind], 0)}</b> do range neste tipo de board. ${mode === 'ip' ? '' : `Aqui você está ${modeTxt}, então a frequência cai para ~<b>${pct(freq, 0)}</b>: ${mode === 'oop' ? 'fora de posição você realiza menos e leva raise com mais frequência.' : 'com mais gente, a chance de alguém ter acertado sobe e os blefes rendem pouco.'}`}</p>` +
        `<p>Sua mão: <b>${handName(hole, board)}</b> (${handTxt}).</p>` +
        `<p class="small">Regra geral: quem tem vantagem de range aposta pequeno e muito; em boards que favorecem quem pagou, aposte menos vezes e maior. Contra mais de um oponente, aposte bem menos.</p>`,
    });
  }

  // ======================= EV =======================
  function evCash(format = 'cash') {
    const cash = format === 'cash';
    const r = Math.random();
    const kind = SUB ? { ev_call: 'call', ev_call_multiway: 'call', mdf: 'mdf' }[SUB] || 'bluff' : r < 0.35 ? 'call' : r < 0.7 ? 'bluff' : 'mdf';
    const pot = pick(cash ? [10, 12, 14, 16, 18, 20, 24, 27, 30, 36, 40, 50] : [6, 8, 9, 10, 11, 12, 14, 15, 16, 18, 20, 24]);
    // tamanhos variados: só com 1/3, meio pote, pote... o MDF certo era sempre um de sete números
    const frac = varied(pick([0.33, 0.5, 0.66, 0.75, 1, 1.25, 1.5, 2]));
    const bet = Math.max(1, cash ? Math.round(pot * frac) : Math.round(pot * frac * 2) / 2);
    const fmt = (v) => sgn(v).replace(/,(\d)0 BB/, ',$1 BB');
    const n = randomTableSize();
    const stackBase = betStack(format, pot, bet);
    if (kind === 'call' || kind === 'mdf') {
      const spot = multiwaySpot(n, kind === 'mdf' || SUB === 'ev_call' ? 1 : SUB ? pick([2, 2, 3]) : randomOpponents());
      const k = spot.callers.length;
      const defs = { [spot.heroPos]: { state: 'hero', stack: stackBase - pot / 2 }, [spot.bettor]: { state: 'villain', bet, stack: stackBase - pot / 2 - bet } };
      for (const c of spot.callers) defs[c] = { state: 'caller', bet, stack: stackBase - pot / 2 - bet + extraStack(format, 30) };
      const table = makeTable(n, defs, pot, cash ? 100 : stackBase);
      if (kind === 'mdf') {
        const mdf = pot / (pot + bet);
        const no = numericOptions(mdf, v => pct(v, 0), 0.08, [0.05, 0.97]);
        return finalize({
          module: 'ev', format, subtype: 'mdf', title: 'River', hero: [], board: [], table,
          notes: [{ label: 'Sua mão', value: 'só ganha de blefe (bluff-catcher)' }].concat(deepNote(format)),
          question: 'Com que frequência você precisa continuar (MDF) para o blefe dele não lucrar automaticamente?', ...no,
          why: `MDF = pote ÷ (pote + aposta) = ${num(pot)} ÷ ${num(pot + bet)} = ${pct(mdf)}.`,
          explanation: teach([
              `<b>O que o blefe dele arrisca e o que ganha:</b> arrisca ${num(bet)} BB para ganhar o pote de ${num(pot)} BB.`,
              `<b>Quantas vezes o blefe precisa funcionar:</b> ${num(bet)} ÷ (${num(pot)} + ${num(bet)}) = ${pct(1 - mdf)}.`,
              `<b>MDF = o resto:</b> 100% − ${pct(1 - mdf)} = <b>${pct(mdf)}</b>. Na fórmula: ${num(pot)} ÷ ${num(pot + bet)}.`,
            ]) + plainP(`de cada 10 vezes que ele apostar assim, continue (pague ou aumente) em pelo menos <b>${num(mdf * 10, 1)}</b>. Se desistir mais que isso, ele lucra apostando com qualquer carta.`) +
            `<p class="small">O MDF vale contra um oponente equilibrado. Contra quem quase não blefa (comum em limites baixos), desistir mais que o MDF é o certo; contra quem blefa demais, pague mais.${format === 'tournament' ? ' Perto do prêmio, desista mais que o MDF: cair custa caro.' : ''}</p>`,
        });
      }
      const eq = pick([0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45]);
      const win = pot + bet * (k + 1);
      const ev = eq * win - (1 - eq) * bet;
      const no = numericOptions(ev, fmt, Math.max(1, Math.round(bet * 0.25)), [-bet, win]);
      return finalize({
        module: 'ev', format, subtype: k ? 'ev_call_multiway' : 'ev_call', title: 'River', hero: [], board: [], table,
        notes: [{ label: 'Sua equity', value: pct(eq, 0) }].concat(deepNote(format)),
        question: 'Qual o EV de pagar essa aposta?', ...no,
        why: `EV = ${pct(eq, 0)} × ${num(win)} − ${pct(1 - eq, 0)} × ${num(bet)} = ${fmt(ev)}.`,
        explanation: `<div class="formula">EV(call) = equity × (o que você ganha) − (1 − equity) × (o que você paga)</div>` +
          teach([
            `<b>Quanto você ganha quando vence:</b> o pote (${num(pot)}) + a aposta dele (${num(bet)})${k ? ` + ${k} call${k > 1 ? 's' : ''} de ${num(bet)}` : ''} = <b>${num(win)} BB</b>.`,
            `<b>Quanto você perde quando perde:</b> o seu call, <b>${num(bet)} BB</b>.`,
            `<b>Pese cada lado pela chance:</b> ${pct(eq, 0)} × ${num(win)} = ${num(eq * win, 2)} e ${pct(1 - eq, 0)} × ${num(bet)} = ${num((1 - eq) * bet, 2)}.`,
            `<b>Subtraia:</b> ${num(eq * win, 2)} − ${num((1 - eq) * bet, 2)} = <b>${fmt(ev)}</b>.`,
          ]) + hundred(eq, win, bet) +
          `<p>${Math.abs(ev) < 0.005 ? 'Empate: pagar e desistir valem o mesmo.' : ev > 0 ? 'EV positivo: pagar é lucrativo a longo prazo, mesmo perdendo a maioria das vezes.' : 'EV negativo: pagar perde a longo prazo; desistir (EV 0) é melhor.'}</p>`,
      });
    }
    // blefe: o herói aposta e 1 a 3 oponentes ainda vão falar
    const opp = Math.min(randomOpponents(), n - 1);
    const chosen = shuffle(postflopOrder(n).slice()).slice(0, opp + 1);
    const heroPos = chosen[0];
    const defs = { [heroPos]: { state: 'hero', bet, stack: stackBase - pot / 2 - bet } };
    const order = postflopOrder(n);
    for (const c of chosen.slice(1)) defs[c] = { state: order.indexOf(c) < order.indexOf(heroPos) ? 'villain' : 'waiting', bet: 0, stack: stackBase - pot / 2 + extraStack(format, 30) };
    const table = makeTable(n, defs, pot, cash ? 100 : stackBase);
    const fe = pick(opp === 1 ? [0.2, 0.3, 0.4, 0.5, 0.6, 0.7] : [0.15, 0.2, 0.25, 0.3, 0.4, 0.5]);
    const ev = fe * pot - (1 - fe) * bet;
    const breakeven = bet / (pot + bet);
    const who = opp === 1 ? 'o vilão' : `os ${opp} oponentes`;
    if (SUB ? SUB === 'bluff_breakeven' : Math.random() < 0.4) {
      const no = numericOptions(breakeven, v => pct(v, 0), 0.07, [0.03, 0.95]);
      return finalize({
        module: 'ev', format, subtype: 'bluff_breakeven', title: 'River', hero: [], board: [], table,
        notes: [{ label: 'Sua mão', value: 'blefe puro (nunca ganha se pagarem)' }].concat(deepNote(format)),
        question: `Com que frequência ${who} precisa${opp > 1 ? 'm' : ''} desistir${opp > 1 ? ' ao mesmo tempo' : ''} para o blefe empatar (EV = 0)?`, ...no,
        why: `Fold necessário${opp > 1 ? ' (todos juntos)' : ''} = aposta ÷ (pote + aposta) = ${num(bet)} ÷ ${num(pot + bet)} = ${pct(breakeven)}.`,
        explanation: teach([
            `<b>O que você arrisca:</b> a aposta, ${num(bet)} BB (se pagarem, você perde).`,
            `<b>O que você ganha:</b> o pote, ${num(pot)} BB (se todos desistirem).`,
            `<b>Risco ÷ (risco + prêmio):</b> ${num(bet)} ÷ (${num(bet)} + ${num(pot)}) = <b>${pct(breakeven)}</b>.`,
          ]) + plainP(`o blefe empata se funcionar <b>${oneIn(breakeven)}</b>. Mais que isso, lucra; menos, perde.`) +
          `<p>${opp > 1 ? 'Contra vários oponentes, essa é a chance de <b>todos</b> desistirem, o que é bem mais difícil. Blefar multiway raramente funciona.' : 'Se o vilão desiste mais que isso, o blefe tem EV positivo.'}</p>`,
      });
    }
    const no = numericOptions(ev, fmt, Math.max(1, Math.round(pot * 0.15)), [-bet, pot]);
    return finalize({
      module: 'ev', format, subtype: 'ev_bluff', title: 'River', hero: [], board: [], table,
      notes: [{ label: opp > 1 ? 'Todos desistem' : 'Vilão desiste', value: pct(fe, 0) + ' das vezes' }, { label: 'Sua mão', value: 'blefe puro' }].concat(deepNote(format)),
      question: 'Qual o EV desse blefe?', ...no,
      why: `EV = ${pct(fe, 0)} × ${num(pot)} − ${pct(1 - fe, 0)} × ${num(bet)} = ${fmt(ev)}.`,
      explanation: `<div class="formula">EV(blefe) = fold% × pote − (1 − fold%) × aposta</div>` +
        teach([
          `<b>Quando ${who} desiste${opp > 1 ? 'm' : ''}</b> (${pct(fe, 0)}): você leva o pote, <b>+${num(pot)} BB</b>.`,
          `<b>Quando pagam</b> (${pct(1 - fe, 0)}): você perde a aposta, <b>−${num(bet)} BB</b>.`,
          `<b>Pese e subtraia:</b> ${pct(fe, 0)} × ${num(pot)} − ${pct(1 - fe, 0)} × ${num(bet)} = <b>${fmt(ev)}</b>.`,
        ]) + hundred(fe, pot, bet, 'blefar') +
        `<p>Ponto de equilíbrio: ${who} precisa${opp > 1 ? 'm' : ''} desistir ${pct(breakeven)} das vezes${opp > 1 ? ' (todos juntos)' : ''}.</p>`,
    });
  }

  // Stack da tabela de all-in: o de quem empurra ou, se for menor, o maior de quem ainda fala depois dele.
  const nashStack = (T, vil) => nearestOf(N.stacks, Math.min(T[vil], Math.max(...T.slice(vil + 1))));

  // Torneio: chip EV vs ICM ($EV) num all-in pré-flop, você no BB. Às vezes com bounty (PKO).
  function evTournament() {
    let best = null;
    const wantDisagree = Math.random() < 0.6;
    const wantCall = wants('call');
    for (let t = 0; t < 60; t++) {
      const phase = pickPhase(['bubble', 'ft']);
      const n = phase.n;
      const pos = POSITIONS[n];
      const T = pos.map(() => phaseStack(phase));
      const hero = pos.indexOf('BB');
      const vil = rand(n - 1);
      T[vil] = Math.min(T[vil], 20); // a tabela de all-in vai até 20 BB
      const sb = pos.indexOf('SB');
      // mão de verdade contra o range de push de Nash do vilão (pelo stack dele e por quem fica atrás)
      const nashS = nashStack(T, vil);
      const pushSet = new Set(N.data.none[nashS][n - 1 - vil].push);
      const cls = pick(E.ALL_CLASSES.filter(c => { const v = eqVsClassesClass(c, pushSet); return v !== null && v > (wantCall ? 0.42 : 0.3) && v < (wantCall ? 0.72 : 0.6); }));
      if (!cls) continue;
      const hole = E.cardsForClass(cls);
      const eq = eqClasses(hole, pushSet);
      const pko = SUB ? SUB === 'icm_pko' : Math.random() < 0.35;
      const bounty = pko ? Math.round(phase.prize * pick([0.03, 0.05, 0.08])) : 0;
      const stacks = T.slice();
      let pot0 = 0;
      if (vil !== sb && sb >= 0) { stacks[sb] -= 0.5; pot0 += 0.5; }
      stacks[hero] -= 1;
      const B = T[vil];
      stacks[vil] = 0;
      if (stacks[hero] <= 0 || (vil !== sb && sb >= 0 && stacks[sb] <= 0)) continue;
      const r = allInCall({ stacks, hero, vil, pot0, B, heroBet: 1, eq, phase, bounty });
      const icmCall = r.evs.call > r.evs.fold;
      const disagree = (r.chipEV > 0) !== icmCall;
      const cand = { phase, n, pos, T, stacks, hero, vil, sb, eq, bounty, B, pot0, r, hole, cls, pushSet, nashS };
      if (!best) best = cand;
      if (Math.abs(r.evs.call - r.evs.fold) <= r.tol.ok || icmCall !== wantCall) continue;
      best = cand;
      if (disagree === wantDisagree || t > 25) break;
    }
    const { phase, n, pos, stacks, vil, sb, eq, bounty, B, pot0, r, hole, cls, pushSet, nashS } = best;
    const defs = {};
    pos.forEach((p, i) => { defs[p] = { state: 'folded', stack: stacks[i] }; });
    defs.BB = { state: 'hero', stack: stacks[pos.indexOf('BB')], bet: 1 };
    if (vil !== sb && sb >= 0) defs.SB.bet = 0.5;
    defs[pos[vil]] = { state: 'villain', stack: 0, bet: B, allIn: true };
    const table = makeTable(n, defs, pot0 - (vil !== sb && sb >= 0 ? 0.5 : 0));
    const notes = [
      { label: 'Fase', value: phase.name },
      { label: 'Premiação', value: phase.pay.map((p, i) => `${i + 1}º ${money(p)}`).join(' · ') },
      { label: 'Ele dá all-in com', value: `~${num(E.rangePercent(pushSet), 0)}% das mãos` },
    ];
    if (bounty) notes.push({ label: 'Bounty dele', value: r.bountyWin ? `${money(bounty)} (você leva ${money(r.bountyWin)} na hora)` : `${money(bounty)} (não vale: ele tem mais fichas)` });
    return finalize({
      module: 'ev', format: 'tournament', subtype: bounty ? 'icm_pko' : 'icm_call', title: 'Pré-flop', hero: hole, board: [], table, notes,
      range: rangeOfSet(pushSet, `Range de push do ${pos[vil]} (Nash, ${nashS} BB)`, `Sua equity com ${cls} contra ele: ${pct(eq)}.`),
      question: `O ${pos[vil]} foi all-in com ${num(B)} BB. Considerando o ICM (valor em dinheiro), você paga ou desiste?`,
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'call', label: 'Pagar (call)' }],
      evs: r.evs, unit: r.unit, tol: r.tol,
      why: whyEq(eq, r.req, true) + (bounty && r.bountyWin ? (r.evs.call > r.evs.fold ? ' O bounty ajuda a pagar.' : ' Nem com o bounty compensa.') : ''),
      explanation: `<p>O ${pos[vil]} empurra com ~${num(E.rangePercent(pushSet), 0)}% das mãos (Nash com ${nashS} BB: o stack dele ou, se for menor, o maior de quem ainda falava). Sua mão <b>${cls}</b> tem <b>${pct(eq)}</b> contra esse range.</p>` +
        `<p>Chip EV do call: <b>${sgn(r.chipEV)}</b> (${r.chipEV > 0 ? 'positivo' : 'negativo'} em fichas).</p>` + r.html +
        ((r.chipEV > 0) !== (r.evs.call > r.evs.fold) ? '<p>Repare que o chip EV e o ICM discordam: no torneio, as fichas que você perde valem mais do que as que você ganha.</p>' : '') +
        `<p class="small">Limites do ICM: ele ignora a sua habilidade, a posição nas próximas mãos e os blinds subindo. Stacks curtos que ainda vão pagar blinds valem um pouco menos do que o ICM diz.</p>`,
    });
  }

  // ======================= AÇÃO: FOLD, CALL OU RAISE =======================
  // Cada spot tem as três ações; a nota vem do EV estimado de cada uma (em BB, relativo a desistir).
  const ACTION_TOL = { ok: 0.15, inacc: 0.6 };

  // Quanto da equity você realiza pagando um open. Depende da mão: par, naipe igual e cartas ligadas jogam bem;
  // carta baixa solta de naipes diferentes quase nunca chega ao showdown, ainda mais com stack curto.
  function callRealization(cls, { heroPos, ip, leftBehind = 0, S = 100 }) {
    const hi = E.RANKS.indexOf(cls[0]), lo = E.RANKS.indexOf(cls[1]), off = cls[2] === 'o';
    const jeito = bbRealization(cls, false) - (heroPos === 'BB' ? 0.7 : 0.77); // acima ou abaixo de uma mão média
    let r = (heroPos === 'BB' ? (ip ? 0.85 : 0.75) : ip ? 0.9 : 0.62) + jeito - 0.03 * leftBehind;
    if (off && hi < 12 && hi - lo > 1 && lo < 7) r -= S <= 25 ? 0.1 : 0.03;
    if (off && heroPos === 'BB' && lo < 3 && hi < 9) r -= 0.03; // 32o, 42o, 82o
    if (off && heroPos !== 'BB' && lo < 8) r -= 0.12; // A5o, K7o: fora do BB costumam estar dominadas
    return clamp(r, 0.3, 0.95);
  }
  // 3-bet que não é all-in: a mão fraca realiza menos quando é paga, e quem aumenta com mãos fora da lista usual
  // (valor, Ás baixo do mesmo naipe, cartas ligadas) é pago mais vezes, porque o range fica largo demais.
  // k multiplica a chance de quem abriu desistir.
  function threeBetPlan(cls, { ip, eqC, kind }) {
    const base = bbRealization(cls, ip);
    return { R3: clamp(base + (eqC >= 0.45 ? 0.08 : eqC >= 0.38 ? 0 : -0.1), 0.35, 0.95), k: rng(THREEBET[kind]).has(cls) ? 1 : 0.5 };
  }

  // Alguém abriu; o herói está em qualquer posição depois dele. force.hero = 'SB': o herói no SB contra
  // um open de posição final (spot próprio: o SB joga fora de posição e ainda tem o BB atrás).
  function acaoPreflop(format, force = {}) {
    const heroWant = force.hero || (FORCE.pos && FORCE.pos !== 'UTG' ? FORCE.pos : null);
    let n, oIdx, hIdx;
    if (heroWant === 'SB') {
      n = pick([9, 9, 8, 7, 6, 6, 5, 4, 3]);
      hIdx = POSITIONS[n].indexOf('SB');
      oIdx = Math.max(0, hIdx - pick([1, 1, 2, 2, 3])); // BTN, CO ou HJ
    } else if (heroWant && forcedN(heroWant, [9, 8, 7, 6, 5, 4, 3])) {
      // só mesas em que alguém fala antes da posição pedida (o CO de uma mesa de 4 é o primeiro)
      n = pick([9, 9, 8, 7, 6, 6, 5, 4, 3].filter(k => POSITIONS[k].indexOf(heroWant) > 0));
      hIdx = POSITIONS[n].indexOf(heroWant);
      oIdx = rand(hIdx);
    } else {
      n = pick([9, 9, 9, 8, 7, 6, 6, 5, 4, 3]);
      oIdx = rand(n - 1);
      hIdx = oIdx + 1 + rand(n - 1 - oIdx);
    }
    const pos = POSITIONS[n];
    const opener = pos[oIdx], heroPos = pos[hIdx];
    const subtype = heroPos === 'SB' ? 'sb_vs_open' : 'pre_vs_open';
    const tourn = format === 'tournament';
    const S = tourn ? (FORCE.stack ? nearestOf([12, 15, 18, 20, 25], FORCE.stack) : pick([12, 15, 18, 20, 25])) : 100;
    const ante = tourn ? 1 : 0;
    const open = openSizeFor(format, n, opener, S);
    const openSet = rng(openRangeFor(format, n, opener));
    if (SUB === 'pre_vs_open' && heroPos === 'SB') throw new NoCombos('spot do SB'); // tem tipo próprio
    let cls;
    for (let t = 0; t < 20; t++) {
      cls = pick(E.ALL_CLASSES);
      if (rng(RFI_BY_BEHIND[3]).has(cls) || Math.random() < 0.35) break;
    }
    const hole = E.cardsForClass(cls);
    const posted = heroPos === 'BB' ? 1 : heroPos === 'SB' ? 0.5 : 0;
    const openerPosted = opener === 'SB' ? 0.5 : 0; // já está dentro do open
    // dinheiro morto que não é do herói nem de quem abriu
    const deadOther = (heroPos !== 'SB' && opener !== 'SB' ? 0.5 : 0) + (heroPos !== 'BB' ? 1 : 0) + ante;
    const leftBehind = n - 1 - hIdx; // quem ainda fala depois do herói
    // em posição: fora dos blinds, ou no BB contra um open do SB
    const ip = (heroPos !== 'SB' && heroPos !== 'BB') || (heroPos === 'BB' && opener === 'SB');
    const R = callRealization(cls, { heroPos, ip, leftBehind, S });
    const eq = eqClasses(hole, openSet, 2500);
    const callPot = 2 * open + deadOther;
    const callCost = open - posted;
    const evCall = R * eq * (callPot) - callCost;
    let size3, fe, eqC, ev3, raiseLabel, raiseTxt;
    if (tourn) {
      // 3-bet all-in
      // fichas do herói para o all-in (no BB, o ante já saiu do stack); quem abriu sempre cobre o herói
      const H = S - (heroPos === 'BB' ? ante : 0);
      // quem ainda fala depois do herói pode acordar com mão grande (~2,5% cada), como no all-in contra open
      const wake = 1 - Math.pow(0.975, leftBehind);
      const { callSet } = reshoveEquilibrium({ openSet, potFold: open + deadOther + posted, potCalled: 2 * H + deadOther, risk: H - posted,
        need: (H - open) / (2 * H + deadOther), wake });
      const comb = (set) => { let k = 0; for (const c of set) k += E.comboCount(c); return k; };
      const contFrac = callSet.size ? comb(callSet) / comb(openSet) : 0;
      fe = 1 - contFrac;
      eqC = callSet.size ? eqClasses(hole, callSet, 2500) : eq;
      size3 = H;
      ev3 = (1 - wake) * (fe * (open + deadOther + posted) + (1 - fe) * (eqC * (2 * H + deadOther) - (H - posted))) + wake * (-0.6 * (H - posted));
      raiseLabel = `All-in (${num(H)} BB)`;
      raiseTxt = `All-in: o ${opener} paga com as mãos que têm equity suficiente contra um range de all-in equilibrado (${callSet.size ? [...callSet].join(', ') : 'nenhuma'}), ~${pct(1 - fe, 0)} do range de open, e desiste ${pct(fe, 0)}. Quando paga, sua equity é ${pct(eqC)} e não há mais decisões: EV ≈ ${pct(fe, 0)} × ${num(open + deadOther + posted)} + ${pct(1 - fe, 0)} × (${pct(eqC)} × ${num(2 * H + deadOther)} − ${num(H - posted)})${leftBehind ? `, descontando a chance (${pct(wake, 0)}) de alguém atrás acordar com mão grande` : ''} = <b>${sgn(ev3)}</b>.`;
    } else {
      size3 = round1(open * (ip ? 3 : 4));
      // quem abriu continua mais largo quando vai jogar em posição (o 3-bet veio dos blinds)
      const contSet = new Set([...openSet].filter(c => contVs3bet(!ip).has(c)));
      const contFrac = contSet.size ? E.rangePercent(contSet) / E.rangePercent(openSet) : 0.3;
      fe = clamp(1 - contFrac, 0.2, 0.5);
      eqC = contSet.size ? eqClasses(hole, contSet, 2500) : eq;
      const { R3, k: foraDaLista } = threeBetPlan(cls, { ip, eqC, kind: kindOfOpen(n, opener) });
      fe *= foraDaLista;
      // quem ainda fala depois do herói pode acordar com mão grande (~2,5% cada) e dar 4-bet: aí o 3-bet se perde
      const wake = 1 - Math.pow(0.975, leftBehind);
      ev3 = (1 - wake) * (fe * (open + deadOther + posted) + (1 - fe) * (R3 * eqC * (2 * size3 + deadOther) - (size3 - posted))) - wake * (size3 - posted);
      raiseLabel = `3-bet (${num(size3)} BB)`;
      raiseTxt = `3-bet: o ${opener} continua com ~${pct(1 - fe, 0)} (desiste ${pct(fe, 0)}, já contando 4-bets${foraDaLista < 1 ? '; com mão fora da lista usual de 3-bet ele desiste menos, porque o seu range fica largo demais' : ''}). Contra a parte que continua sua equity é ${pct(eqC)}${leftBehind ? `; e há ${pct(wake, 0)} de chance de alguém atrás acordar com mão grande` : ''}: EV ≈ <b>${sgn(ev3)}</b>.`;
    }
    const defs = {};
    pos.forEach((p, i) => {
      const bet = p === 'SB' ? 0.5 : p === 'BB' ? 1 : 0;
      const st = tourn ? S * (0.8 + Math.random()) : 100;
      defs[p] = { state: i < hIdx && i !== oIdx ? 'folded' : i > hIdx ? 'waiting' : 'folded', bet, stack: st - bet - (tourn && p === 'BB' ? ante : 0) };
    });
    defs[opener] = { state: 'villain', bet: open, stack: (tourn ? S * (1 + Math.random()) : 100) - open };
    defs[heroPos] = { state: 'hero', bet: posted, stack: S - posted - (tourn && heroPos === 'BB' ? ante : 0) };
    const table = makeTable(n, defs, ante);
    const notes = tourn ? [{ label: 'Stack efetivo', value: `${S} BB` }, { label: 'Ante', value: 'BB ante (1 BB)' }, { label: 'Fase', value: 'início do torneio (chip EV)' }] : [];
    return finalize({
      module: 'acao', format, subtype, title: 'Pré-flop', hero: hole, board: [], table, notes,
      range: rangeOfSet(openSet, `Range de open do ${opener}`, `Sua equity contra este range: ${pct(eq)}.`),
      question: heroPos === 'SB' ? `${opener} abriu para ${num(open)} BB. Você está no SB, com o BB ainda para falar. Qual a melhor ação?` : `${opener} abriu para ${num(open)} BB. Qual a melhor ação?`,
      options: [{ id: 'fold', label: 'Fold' }, { id: 'call', label: `Call (${num(callCost)} BB)` }, { id: 'raise', label: `Raise: ${raiseLabel}` }],
      evs: { fold: 0, call: evCall, raise: ev3 }, unit: 'BB', tol: ACTION_TOL,
      why: (b) => b.includes('raise') ? (tourn ? `All-in rende mais: o ${opener} desiste ${pct(fe, 0)} das vezes e, quando paga, você ainda tem ${pct(eqC)}.` : `3-bet rende mais: o ${opener} desiste ${pct(fe, 0)} das vezes e você tem ${pct(eqC)} contra quem continua.`) : b.includes('call') ? `Call rende mais: ${cls} tem ${pct(eq)} contra o range e joga bem ${ip ? 'em posição' : 'pelo bom preço'}, mas não aguenta um raise.` : `${cls} tem só ${pct(eq)} contra o range de ${opener}: nem o call nem o raise têm EV positivo.`,
      explanation: `<p>Range de open do ${opener}: ~${num(E.rangePercent(openSet), 0)}% das mãos. Sua equity contra ele: <b>${pct(eq)}</b>.</p>` +
        `<p>Call: custa ${num(callCost)} BB por um pote de ${num(callPot)} BB. ${ip ? 'Em posição' : 'Fora de posição'}${leftBehind ? `, com ${leftBehind} jogador${leftBehind > 1 ? 'es' : ''} ainda para falar` : ''}, você realiza ~${pct(R, 0)} da equity: EV ≈ ${pct(R, 0)} × ${pct(eq)} × ${num(callPot)} − ${num(callCost)} = <b>${sgn(evCall)}</b>.</p>` +
        `<p>${raiseTxt}</p>` +
        (heroPos === 'SB' ? `<p class="small">No SB o padrão é <b>3-bet ou fold</b>: pagando, você joga fora de posição o resto da mão e ainda deixa o BB entrar barato atrás de você (squeeze). Por isso a realização de equity do call no SB é a mais baixa da mesa.</p>` : '') +
        `<p class="small">Regra prática: mãos muito fortes dão raise por valor; mãos boas que jogam bem depois do flop pagam, principalmente em posição; mãos fracas desistem. Algumas mãos com Ás baixo (A5s) viram 3-bet de blefe porque bloqueiam AA e AK.</p>`,
    });
  }

  // Quanto de cada mão do vilão continua contra um aumento: as fortes e os draws fortes sempre; parte dos pares
  // médios também paga (quem é tight larga mais), e um pouco dos draws fracos.
  function raiseWeight(vt, m, outs) {
    if (m === 'forte' || m === 'overpair' || m === 'toppair' || outs >= 8) return 1;
    if (m === 'midpair') return { tight: 0.3, regular: 0.5, agressivo: 0.65 }[vt];
    return outs >= 4 ? { tight: 0, regular: 0.1, agressivo: 0.2 }[vt] : 0;
  }
  // Depois de um aumento pago, mão fraca sem draw forte realiza menos: quase nunca aguenta mais uma aposta.
  const raiseReal = (eqC, outs) => outs >= 8 ? 1 : clamp(0.55 + (eqC - 0.2) * 1.5, 0.55, 1);

  // O vilão apostou; o herói pode desistir, pagar ou aumentar (3× a aposta).
  function acaoPostflop(format) {
    const tourn = format === 'tournament';
    const S = search(() => {
      const street = pick([3, 3, 4, 4, 5]);
      const n = randomTableSize();
      const spot = multiwaySpot(n, 1);
      const { hole, board, made } = dealPostflop(street, heroPre(n, spot.heroPos));
      const vt = pick(Object.keys(VILLAIN_TYPES));
      const preB = preRangeBettor(n, spot.bettor);
      const stack = tourn ? pick([30, 40, 50]) : 100;
      // no torneio o pote não pode ser grande demais para o stack (senão a aposta já seria all-in)
      const pot = pick([6, 8, 10, 14, 20, 30].filter(p => p <= stack * 0.4));
      const bet = Math.max(1, Math.round(pot * varied(pick([0.33, 0.5, 0.66, 0.75, 1])) * 2) / 2);
      const betFrac = bet / pot;
      const R0 = rangesFor(vt, board, hole, preB, [], false, betFrac);
      // no turn/river ele já vinha apostando: o range é o que aposta em todas as ruas
      const range = street >= 4 ? barrelRange(vt, hole, board, preB, betFrac) : R0.bettor;
      if (!range.length) return null;
      const order = postflopOrder(n);
      const heroIP = order.indexOf(spot.heroPos) > order.indexOf(spot.bettor);
      // diante de um raise, o vilão continua com mão feita boa e draws fortes
      const cont = [], folds = [];
      for (const c of range) {
        const m = E.madeClass(c.cards, board);
        const outs = street < 5 ? E.drawOuts(c.cards, board).length : 0;
        const k = raiseWeight(vt, m, outs);
        if (k > 0) cont.push({ ...c, w: c.w * k });
        if (k < 1) folds.push({ ...c, w: c.w * (1 - k) });
      }
      const heroOuts = street < 5 ? E.drawOuts(hole, board).length : 0;
      const W = (a) => a.reduce((s, c) => s + c.w, 0);
      const fe = W(folds) / W(range);
      const real = realization({ ip: heroIP, street });
      const heroStack = stack - pot / 2;
      const vilTotal = Math.max(bet, stack * (0.8 + Math.random() * 0.6) - pot / 2);
      // raise de 3× a aposta, limitado ao stack efetivo (aí vira all-in e não há mais ruas para jogar)
      const raise = round1(Math.min(bet * 3, heroStack, vilTotal));
      const raiseAllIn = raise >= Math.min(heroStack, vilTotal) - 0.05;
      const evsOf = (eq, eqC) => ({ fold: 0, call: real * eq * (pot + 2 * bet) - bet,
        raise: fe * (pot + bet) + (1 - fe) * ((raiseAllIn || street === 5 ? 1 : real * raiseReal(eqC, heroOuts)) * eqC * (pot + 2 * raise) - raise) });
      const evs = evsOf(eqDraft(hole, board, [range]), cont.length ? eqDraft(hole, board, [cont]) : 1);
      return { street, hole, board, made, n, spot, vt, R0, range, cont, heroIP, fe, real, stack, pot, bet, betFrac, heroStack, vilTotal, raise, raiseAllIn, heroOuts, evsOf, evs,
        tol: { ok: Math.max(0.15, (pot + 2 * bet) * 0.02), inacc: Math.max(0.6, (pot + 2 * bet) * 0.06) } };
    });
    const { street, hole, board, made, n, spot, vt, R0, range, cont, heroIP, fe, real, stack, pot, bet, betFrac, heroStack, vilTotal, raise, raiseAllIn, heroOuts, evsOf } = S;
    const eq = eqMulti(hole, board, [range], 3000);
    const eqC = cont.length ? eqMulti(hole, board, [cont], 3000) : 1;
    const { call: evCall, raise: evRaise } = evsOf(eq, eqC);
    const defs = {
      [spot.heroPos]: { state: 'hero', stack: heroStack },
      [spot.bettor]: { state: 'villain', bet, stack: vilTotal - bet },
    };
    const table = makeTable(n, defs, pot, tourn ? stack : 100);
    const streetName = { 3: 'Flop', 4: 'Turn', 5: 'River' }[street];
    return finalize({
      module: 'acao', format, subtype: 'post_vs_bet', title: streetName, hero: hole, board, table,
      notes: [{ label: 'Apostador', value: VILLAIN_TYPES[vt].name }].concat(tourn ? [{ label: 'Fase', value: 'início do torneio (chip EV)' }] : []),
      range: rangeOfCombos(range, `Range com que o ${spot.bettor} aposta`, sizeNote(betFrac >= 0.7 ? 'big' : betFrac <= 0.4 ? 'small' : 'mid'), [...hole, ...board]),
      question: street >= 4 ? `O vilão vem apostando desde o flop e apostou de novo no ${streetName.toLowerCase()}. Qual a melhor ação?` : 'O vilão apostou. Qual a melhor ação?',
      options: [{ id: 'fold', label: 'Fold' }, { id: 'call', label: `Call (${num(bet)} BB)` }, { id: 'raise', label: raiseAllIn ? `Raise all-in (${num(raise)} BB)` : `Raise (${num(raise)} BB)` }],
      evs: { fold: 0, call: evCall, raise: evRaise }, unit: 'BB', tol: { ok: Math.max(0.15, (pot + 2 * bet) * 0.02), inacc: Math.max(0.6, (pot + 2 * bet) * 0.06) },
      why: (b) => b.includes('raise') ? (eqC >= 0.5 ? `Raise por valor: você ainda tem ${pct(eqC)} contra as mãos que continuam.` : `Raise: o vilão desiste ${pct(fe, 0)} das vezes${eqC > 0.3 ? ` e você ainda tem ${pct(eqC)} quando ele continua` : ''}.`) : b.includes('call') ? `Call: sua equity (${pct(eq)}) paga a aposta, mas quem paga um raise tem mão melhor (você teria ${pct(eqC)}).` : `Fold: sua equity (${pct(eq)}) não paga a aposta e o raise não gera folds suficientes.`,
      explanation: `<p>Sua mão: <b>${handName(hole, board)}</b> (${MADE_PT[made]}). Flop ${R0.tex.label}.</p>` +
        `<p>O vilão (${VILLAIN_TYPES[vt].name.split(' (')[0].toLowerCase()}) aposta com ${VILLAIN_TYPES[vt].desc}. Sua equity contra esse range: <b>${pct(eq)}</b>.</p>` +
        `<p>Call: ${street < 5 ? `${heroIP ? 'em posição' : 'fora de posição'}, você realiza ~${pct(real, 0)} da equity (ainda há ruas), ` : ''}EV ≈ ${street < 5 ? `${num(real, 2)} × ` : ''}${pct(eq)} × ${num(pot + 2 * bet)} − ${num(bet)} = <b>${sgn(evCall)}</b>.</p>` +
        `<p>Raise para ${num(raise)} BB: ${fe < 0.005 ? `ele não desiste de nada, e sua equity segue em ${pct(eqC)}` : `ele desiste ${pct(fe, 0)} das vezes (mãos fracas e blefes). Quando continua, tem mão boa, draw forte ou às vezes um par médio, e sua equity ${eqC < eq - 0.005 ? 'cai para' : 'é'} ${pct(eqC)}`}${!raiseAllIn && street < 5 && raiseReal(eqC, heroOuts) < 0.95 ? '. Mão fraca realiza menos depois de um aumento pago' : ''}. EV ≈ <b>${sgn(evRaise)}</b>.</p>` +
        `<p class="small">Raise funciona em dois casos: por valor, quando você ainda está na frente das mãos que pagam; e como semi-blefe, com draws que ganham fold equity e ainda podem melhorar.${evCall > 0 && evCall >= evRaise ? ' Mão média que só ganha de blefe prefere call: o raise faz as piores desistirem e só as melhores pagarem.' : ''}</p>`,
    });
  }

  // ======================= 3-BET, 4-BET, LIMPERS (v0.19) =======================
  // 3-bet do vilão conforme a posição de quem abriu: contra posição inicial é quase só valor;
  // contra posição final, largo e com blefes (Ás suited baixo, suited connectors).
  const THREEBET = {
    tight: 'QQ+,AKs,AKo,A5s-A4s,KQs',
    mid: 'JJ+,AQs+,AQo+,A5s-A2s,KQs,KJs,QJs,JTs,T9s',
    wide: '99+,ATs+,A5s-A2s,KTs+,QTs+,J9s+,T9s,98s,87s,76s,65s,AJo+,KQo',
  };
  // Parte do range de 3-bet que continua contra um 4-bet (all-in ou call); o resto desiste.
  // Inclui quem só paga o 4-bet (em posição, um range largo de 3-bet paga bastante).
  const CONT_VS_4BET = { tight: 'QQ+,AKs,AKo', mid: 'JJ+,AQs+,AKo,KQs', wide: 'TT+,AJs+,KQs,AQo+' };
  // 4-bet de quem abriu contra um 3-bet: valor e alguns blefes com Ás baixo.
  const FOURBET = { tight: 'KK+,AKs,AKo,A5s', mid: 'QQ+,AKs,AKo,A5s-A4s', wide: 'JJ+,AQs+,AKo,A5s-A3s,KQs' };
  // Mãos que pagam um all-in (5-bet) contra o 4-bet.
  const CALL_5BET = 'QQ+,AKs,AKo';
  // Quem dá limp (jogador passivo): pares, Ás suited, broadways e conectores; as mãos premium dão raise.
  const LIMP_RANGE = '22-TT,A2s-AJs,K7s+,Q8s+,J8s+,T8s+,97s+,86s+,75s+,65s,54s,A2o-AJo,KTo+,QTo+,JTo';
  const kindOfOpen = (n, pos) => { const b = n === 2 ? 1 : behindOf(n, pos); return b >= 5 ? 'tight' : b >= 3 ? 'mid' : 'wide'; };
  const combosOf = (set) => { let k = 0; for (const c of set) k += E.comboCount(c); return k; };
  // Combos de uma classe que ainda existem com as suas cartas fora do baralho (efeito de blocker).
  function liveOf(cls, hole) {
    const R = E.RANKS, r1 = R.indexOf(cls[0]), r2 = R.indexOf(cls[1]);
    const left = (r) => 4 - hole.filter(c => E.rankOf(c) === r).length;
    if (r1 === r2) { const a = left(r1); return a * (a - 1) / 2; }
    const a = left(r1), b = left(r2);
    if (cls[2] === 's') { let k = 0; for (let su = 0; su < 4; su++) if (!hole.includes(r1 * 4 + su) && !hole.includes(r2 * 4 + su)) k++; return k; }
    let suited = 0; for (let su = 0; su < 4; su++) if (!hole.includes(r1 * 4 + su) && !hole.includes(r2 * 4 + su)) suited++;
    return a * b - suited;
  }
  const liveCombos = (set, hole) => { let k = 0; for (const c of set) k += liveOf(c, hole); return k; };
  const interSet = (a, b) => new Set([...a].filter(c => b.has(c)));
  const isBlind = (p) => p === 'SB' || p === 'BB';
  // Escolhe a mão do herói entre candidatas já avaliadas: sorteia qual ação deve ser a melhor (variedade)
  // e, dentro dela, a folga pelo nível (nível alto = decisão apertada).
  function pickActionSpot(cands, tol) {
    const byBest = {};
    for (const c of cands) {
      const ids = Object.keys(c.evs).sort((a, b) => c.evs[b] - c.evs[a]);
      c.gap = c.evs[ids[0]] - c.evs[ids[1]];
      (byBest[ids[0]] = byBest[ids[0]] || []).push(c);
    }
    const g = byBest[WANT] || pick(Object.values(byBest));
    return pickByLevel(g, c => c.gap / tol.inacc);
  }

  // O herói abriu e alguém atrás deu 3-bet. Fold, call ou 4-bet (no torneio, all-in)?
  function vs3bet(format) {
    const tourn = format === 'tournament';
    let n, hIdx;
    const fp = FORCE.pos && FORCE.pos !== 'BB' ? forcedN(FORCE.pos, [9, 9, 8, 7, 6, 6, 5, 4]) : null;
    if (fp) { n = fp; hIdx = POSITIONS[n].indexOf(FORCE.pos); } else { n = pick([9, 9, 8, 7, 6, 6, 6, 5, 4]); hIdx = rand(n - 1); }
    const pos = POSITIONS[n];
    const vIdx = hIdx + 1 + rand(n - 1 - hIdx);
    const heroPos = pos[hIdx], vilPos = pos[vIdx];
    const S = tourn ? (FORCE.stack ? nearestOf([25, 30, 35, 40, 50], FORCE.stack) : pick([25, 30, 35, 40, 50])) : 100;
    const ante = tourn ? 1 : 0;
    const open = openSizeFor(format, n, heroPos, S);
    const openSet = rng(openRangeFor(format, n, heroPos));
    const kind = kindOfOpen(n, heroPos);
    const tbSet = rng(THREEBET[kind]);
    // depois do flop o herói só fica em posição se o 3-bet veio dos blinds (e ele não é o SB)
    const heroIP = isBlind(vilPos) && heroPos !== 'SB';
    const size3 = round1(open * (tourn ? (heroIP ? 3 : 2.5) : (heroIP ? 4 : 3)));
    const dead = (heroPos !== 'SB' && vilPos !== 'SB' ? 0.5 : 0) + (heroPos !== 'BB' && vilPos !== 'BB' ? 1 : 0) + ante;
    const potNow = open + size3 + dead;
    const R = realization({ ip: heroIP, street: 3, threeBet: true });
    const callCost = size3 - open;
    let size4, contSet, raiseInfo;
    if (tourn) {
      size4 = S;
      const { callSet } = reshoveEquilibrium({ openSet: tbSet, potFold: potNow, potCalled: 2 * S + dead, risk: S - open, need: (S - size3) / (2 * S + dead), wake: 0 });
      contSet = callSet;
    } else {
      size4 = round1(size3 * (heroIP ? 2.2 : 2.5));
      contSet = interSet(tbSet, rng(CONT_VS_4BET[kind]));
    }
    const evOf = (cls) => {
      const hole = E.cardsForClass(cls);
      // blockers: com um Ás na mão, ele tem menos AA/AK para continuar
      const fc = liveCombos(contSet, hole) / Math.max(1, liveCombos(tbSet, hole));
      const fe = 1 - fc;
      const eq = eqClasses(hole, tbSet);
      const eqC = contSet.size ? eqClasses(hole, contSet) : eq;
      const evCall = R * (eq < 0.4 ? 0.85 : 1) * eq * (2 * size3 + dead) - callCost;
      let ev4;
      if (tourn) ev4 = fe * potNow + fc * (eqC * (2 * S + dead) - (S - open));
      else {
        // quando ele continua, vai all-in: você paga se a equity compensar, senão desiste do 4-bet
        const contEV = Math.max(eqC * (2 * S + dead) - (S - open), -(size4 - open));
        ev4 = fe * potNow + fc * contEV;
      }
      return { cls, hole, eq, eqC, fc, fe, evs: { fold: 0, call: evCall, raise: ev4 } };
    };
    const cands = shuffle([...openSet]).slice(0, 40).map(evOf);
    const c = pickActionSpot(cands, ACTION_TOL);
    const { cls, hole, eq, eqC, evs, fc, fe } = c;
    const blocks = hole.some(x => E.rankOf(x) === 12) && liveCombos(contSet, hole) < combosOf(contSet);
    const defs = {};
    pos.forEach((p) => {
      const bet = p === 'SB' ? 0.5 : p === 'BB' ? 1 : 0;
      defs[p] = { state: 'folded', bet, stack: (tourn ? S * (0.7 + Math.random()) : 100) - bet - (tourn && p === 'BB' ? ante : 0) };
    });
    defs[heroPos] = { state: 'hero', bet: open, stack: S - open - (tourn && heroPos === 'BB' ? ante : 0) };
    // quem deu 3-bet sempre cobre o all-in do herói (o spot é calculado com o stack do herói)
    defs[vilPos] = { state: 'villain', bet: size3, stack: (tourn ? S * (1 + Math.random() * 0.5) : 100) - size3 };
    const table = makeTable(n, defs, ante);
    const raiseLabel = tourn ? `All-in (${num(S)} BB)` : `4-bet (${num(size4)} BB)`;
    const notes = tourn ? [{ label: 'Stack efetivo', value: `${S} BB` }, { label: 'Fase', value: 'início do torneio (chip EV)' }] : [];
    const kindTxt = { tight: 'contra quem abre de posição inicial, o 3-bet é quase só valor', mid: 'contra open do meio da mesa, o 3-bet mistura valor e alguns blefes', wide: 'contra open de posição final, o 3-bet é largo e tem bastante blefe' }[kind];
    return finalize({
      module: 'acao', format, subtype: 'vs_3bet', title: 'Pré-flop', hero: hole, board: [], table, notes,
      range: rangeOfSet(tbSet, `Range de 3-bet do ${vilPos}`, `${kindTxt[0].toUpperCase() + kindTxt.slice(1)}. Sua equity contra ele: ${pct(eq)}.`),
      question: `Você abriu para ${num(open)} BB no ${heroPos} e o ${vilPos} deu 3-bet para ${num(size3)} BB. Qual a melhor ação?`,
      options: [{ id: 'fold', label: 'Fold' }, { id: 'call', label: `Call (${num(callCost)} BB)` }, { id: 'raise', label: raiseLabel }],
      evs, unit: 'BB', tol: ACTION_TOL,
      why: (b) => b.includes('raise') ? `${tourn ? 'All-in' : '4-bet'}: o ${vilPos} desiste ${pct(fe, 0)} das vezes e você tem ${pct(eqC)} contra o que continua.`
        : b.includes('call') ? `Call: ${cls} tem ${pct(eq)} contra o range de 3-bet e ${heroIP ? 'joga em posição' : 'o preço compensa mesmo fora de posição'}; o ${tourn ? 'all-in' : '4-bet'} faz as piores desistirem e só as melhores continuarem.`
          : `Fold: ${cls} tem só ${pct(eq)} contra o range de 3-bet${heroIP ? '' : ', fora de posição'}; nem o call nem o ${tourn ? 'all-in' : '4-bet'} se pagam.`,
      explanation: `<p>Range de 3-bet do ${vilPos}: ~${num(E.rangePercent(tbSet), 1)}% das mãos (${kindTxt}). Sua equity contra ele: <b>${pct(eq)}</b>.</p>` +
        `<p>Call: custa ${num(callCost)} BB por um pote de ${num(2 * size3 + dead)} BB. ${heroIP ? 'Em posição' : 'Fora de posição'}, num pote de 3-bet, você realiza ~${pct(R, 0)} da equity: EV ≈ ${num(R, 2)} × ${pct(eq)} × ${num(2 * size3 + dead)} − ${num(callCost)} = <b>${sgn(evs.call)}</b>.</p>` +
        (tourn ? `<p>All-in de ${num(S)} BB: o ${vilPos} paga com ~${pct(fc, 0)} do range de 3-bet (${[...contSet].join(', ') || 'nada'}) e desiste ${pct(fe, 0)}. Quando paga, você tem ${pct(eqC)}: EV ≈ ${pct(fe, 0)} × ${num(potNow)} + ${pct(fc, 0)} × (${pct(eqC)} × ${num(2 * S + dead)} − ${num(S - open)}) = <b>${sgn(evs.raise)}</b>.</p>`
          : `<p>4-bet para ${num(size4)} BB: o ${vilPos} continua (all-in) com ~${pct(fc, 0)} do range (${[...contSet].join(', ') || 'nada'}) e desiste ${pct(fe, 0)}. Contra quem continua você tem ${pct(eqC)} e ${eqC * (2 * S + dead) - (S - open) > -(size4 - open) ? 'paga o all-in' : 'desiste'}: EV ≈ <b>${sgn(evs.raise)}</b>.</p>`) +
        (blocks ? `<p>Blocker: o seu Ás tira combinações de AA e AK do range dele, então ele continua menos vezes (${pct(fc, 0)}).</p>` : '') +
        `<p class="small">Contra 3-bet: mãos fortes demais para desistir e que dominam o range dele vão de 4-bet; mãos boas que jogam bem depois do flop pagam, principalmente em posição; Ás suited baixo é um bom 4-bet de blefe (bloqueia AA e AK). Modelo simplificado: quem continua contra o 4-bet vai sempre all-in.</p>`,
    });
  }

  // O herói deu 3-bet e quem abriu voltou com 4-bet (cash, 100 BB). Fold, call ou all-in?
  function vs4bet() {
    const n = pick([9, 9, 8, 6, 6, 6, 5]);
    const pos = POSITIONS[n];
    const oIdx = rand(n - 2);
    const hIdx = oIdx + 1 + rand(n - 1 - oIdx);
    const opener = pos[oIdx], heroPos = pos[hIdx];
    const S = 100;
    const open = openSizeFor('cash', n, opener);
    const kind = kindOfOpen(n, opener);
    const heroSet = rng(THREEBET[kind]);
    const fbSet = rng(FOURBET[kind]);
    const heroInBlinds = isBlind(heroPos);
    const heroIP = !heroInBlinds || (heroPos === 'BB' && opener === 'SB');
    const size3 = round1(open * (heroInBlinds ? 4 : 3));
    const size4 = round1(size3 * (heroIP ? 2.5 : 2.2));
    const dead = (heroPos !== 'SB' && opener !== 'SB' ? 0.5 : 0) + (heroPos !== 'BB' && opener !== 'BB' ? 1 : 0);
    const potNow = size3 + size4 + dead;
    const callSet = interSet(fbSet, rng(CALL_5BET));
    // SPR ~1,5 depois do call: mão forte realiza quase tudo; mão dominada desiste em muitos flops
    const R = heroIP ? 0.92 : 0.85;
    const evOf = (cls) => {
      const hole = E.cardsForClass(cls);
      const fc = liveCombos(callSet, hole) / Math.max(1, liveCombos(fbSet, hole)), fe = 1 - fc;
      const eq = eqClasses(hole, fbSet);
      const eqC = callSet.size ? eqClasses(hole, callSet) : eq;
      const evCall = R * (eq < 0.4 ? 0.85 : 1) * eq * (2 * size4 + dead) - (size4 - size3);
      const ev5 = fe * potNow + fc * (eqC * (2 * S + dead) - (S - size3));
      return { cls, hole, eq, eqC, fc, fe, evs: { fold: 0, call: evCall, raise: ev5 } };
    };
    const c = pickActionSpot([...heroSet].map(evOf), ACTION_TOL);
    const { cls, hole, eq, eqC, evs, fc, fe } = c;
    const defs = {};
    pos.forEach((p) => { const bet = p === 'SB' ? 0.5 : p === 'BB' ? 1 : 0; defs[p] = { state: 'folded', bet, stack: 100 - bet }; });
    defs[opener] = { state: 'villain', bet: size4, stack: 100 - size4 };
    defs[heroPos] = { state: 'hero', bet: size3, stack: 100 - size3 };
    const table = makeTable(n, defs, 0);
    return finalize({
      module: 'acao', format: 'cash', subtype: 'vs_4bet', title: 'Pré-flop', hero: hole, board: [], table, notes: [],
      range: rangeOfSet(fbSet, `Range de 4-bet do ${opener}`, `Valor e alguns blefes com Ás baixo. Sua equity contra ele: ${pct(eq)}.`),
      question: `O ${opener} abriu, você deu 3-bet para ${num(size3)} BB e ele voltou com 4-bet para ${num(size4)} BB. Qual a melhor ação?`,
      options: [{ id: 'fold', label: 'Fold' }, { id: 'call', label: `Call (${num(size4 - size3)} BB)` }, { id: 'raise', label: `All-in (${num(S)} BB)` }],
      evs, unit: 'BB', tol: ACTION_TOL,
      why: (b) => b.includes('raise') ? `All-in: ele desiste ${pct(fe, 0)} das vezes (os blefes) e, quando paga, você ainda tem ${pct(eqC)}.`
        : b.includes('call') ? `Call: ${cls} tem ${pct(eq)} contra o range de 4-bet; o all-in só seria pago pelas mãos que te dominam (${pct(eqC)}).`
          : `Fold: ${cls} tem ${pct(eq)} contra o range de 4-bet; pagar ${num(size4 - size3)} BB não compensa.`,
      explanation: `<p>Range de 4-bet do ${opener}: ~${num(E.rangePercent(fbSet), 1)}% das mãos, com valor (${FOURBET[kind].split(',').filter(x => !/A[2-5]s/.test(x)).join(', ')}) e blefes de Ás baixo. Sua equity contra ele: <b>${pct(eq)}</b>.</p>` +
        `<p>Call: ${num(size4 - size3)} BB por um pote de ${num(2 * size4 + dead)} BB. O SPR depois do call fica perto de ${num((S - size4) / (2 * size4 + dead), 1)}: você realiza ~${pct(R * (eq < 0.4 ? 0.85 : 1), 0)} da equity${eq < 0.4 ? ' (mão dominada desiste em muitos flops)' : ''}. EV ≈ ${num(R * (eq < 0.4 ? 0.85 : 1), 2)} × ${pct(eq)} × ${num(2 * size4 + dead)} − ${num(size4 - size3)} = <b>${sgn(evs.call)}</b>.</p>` +
        `<p>All-in: ele paga com ${[...callSet].join(', ') || 'nada'} (${pct(fc, 0)} do range) e desiste com o resto. EV ≈ ${pct(fe, 0)} × ${num(potNow)} + ${pct(fc, 0)} × (${pct(eqC)} × ${num(2 * S + dead)} − ${num(S - size3)}) = <b>${sgn(evs.raise)}</b>.</p>` +
        `<p class="small">Com 100 BB, depois de um 4-bet sobra pouco: o pote já é ~um terço do stack. Mãos premium vão all-in; mãos boas que não aguentam o all-in (TT, AQs) muitas vezes pagam em posição ou desistem.</p>`,
    });
  }

  // Limpers antes do herói (cash). Fold, pagar também (over-limp) ou isolar com raise?
  const specHand = (cls) => /^([2-9])\1$/.test(cls) || (cls[2] === 's' && E.RANKS.indexOf(cls[0]) - E.RANKS.indexOf(cls[1]) <= 2 && E.RANKS.indexOf(cls[0]) < 10);
  function isoLimp() {
    const n = pick([9, 9, 8, 6, 6, 6]);
    const pos = POSITIONS[n];
    const L = pick([1, 1, 1, 2]);
    const heroIdx = L + rand(n - 2 - L); // fora dos blinds e depois dos limpers
    const limpIdx = shuffle([...Array(heroIdx).keys()]).slice(0, L).sort((a, b) => a - b);
    const heroPos = pos[heroIdx];
    const iso = 3 + L; // 3 BB + 1 BB por limper
    const limpSet = rng(LIMP_RANGE);
    const pFoldEach = 0.35; // quem dá limp paga muito raise (é passivo)
    const pBlinds = 0.8 * 0.8; // os blinds costumam desistir do isolamento
    const pAll = Math.pow(pFoldEach, L) * pBlinds;
    const potNow = L + 1.5;
    const potCalled = 2 * iso + (L - 1) + 1.5;
    const Riso = realization({ ip: true, street: 3 }) + 0.02; // em posição e com a iniciativa contra jogador passivo
    // mão fraca realiza menos (fica sem saber onde está em muitos flops)
    const rIso = (eqL) => Riso * (eqL < 0.45 ? 0.9 : 1);
    const evIsoOf = (hole) => {
      const eqL = eqClasses(hole, limpSet);
      return { eqL, ev: pAll * potNow + (1 - pAll) * (rIso(eqL) * eqL * potCalled - iso) };
    };
    // mão: de qualquer parte do baralho que não seja lixo total, escolhida pela folga conforme o nível
    const pool = E.ALL_CLASSES.filter(c => rng(RFI_BY_BEHIND.HU).has(c));
    const all = shuffle(pool.slice()).slice(0, 60).map(cls => { const hole = E.cardsForClass(cls); return { cls, hole, ...evIsoOf(hole) }; });
    // para o limp junto ser a melhor, só mãos especulativas que não ganham isolando
    const side = all.filter(x => WANT === 'raise' ? x.ev > 0 : WANT === 'call' ? x.ev < 0.2 && specHand(x.cls) : WANT === 'fold' ? x.ev < 0 && !specHand(x.cls) : true);
    const ch = pickByLevel(side.length ? side : all, x => Math.abs(x.ev) / 0.6);
    const { cls, hole, eqL, ev: evIso } = ch;
    // over-limp: pote multiway (limpers + você + SB completa + BB dá check), sem iniciativa
    const anyTwo = E.allCombos(hole).map(cards => ({ cards, w: 1 }));
    const limpCombos = E.allCombos(hole).filter(cs => limpSet.has(E.handClass(cs[0], cs[1]))).map(cards => ({ cards, w: 1 }));
    const ranges = [...Array(L).fill(limpCombos), anyTwo, anyTwo];
    const eqM = eqMulti(hole, [], ranges, 2500, 5);
    const potLimp = L + 1 + 1 + 1;
    // pares baixos e suited connectors ganham com implied odds em pote multiway (trinca, sequência, flush)
    const spec = specHand(cls);
    const Rlimp = (realization({ ip: true, street: 3, multiway: true }) - 0.08) * (spec ? 1.3 : 1);
    const evLimp = Rlimp * eqM * potLimp - 1;
    const defs = {};
    pos.forEach((p, i) => {
      const bet = p === 'SB' ? 0.5 : p === 'BB' ? 1 : 0;
      defs[p] = { state: i < heroIdx ? 'folded' : i > heroIdx ? 'waiting' : 'hero', bet, stack: 100 - bet };
    });
    limpIdx.forEach(i => { defs[pos[i]] = { state: 'caller', bet: 1, stack: 99 }; });
    defs[heroPos] = { state: 'hero', bet: 0, stack: 100 };
    const table = makeTable(n, defs, 0);
    const lp = limpIdx.map(i => pos[i]).join(' e ');
    return finalize({
      module: 'acao', format: 'cash', subtype: 'iso_limp', title: 'Pré-flop', hero: hole, board: [], table, notes: [],
      range: rangeOfSet(limpSet, 'Range típico de quem dá limp', 'Jogador passivo: pares, Ás suited, broadways e conectores. As mãos premium ele aumenta.'),
      question: `${lp} ${L > 1 ? 'deram' : 'deu'} limp (só pagou 1 BB). Você está no ${heroPos}. Qual a melhor ação?`,
      options: [{ id: 'fold', label: 'Fold' }, { id: 'call', label: 'Call (limp também, 1 BB)' }, { id: 'raise', label: `Raise: isolar (${num(iso)} BB)` }],
      evs: { fold: 0, call: evLimp, raise: evIso }, unit: 'BB', tol: ACTION_TOL,
      why: (b) => b.includes('raise') ? `Isolar: o raise ganha o pote ${pct(pAll, 0)} das vezes e, quando pagam, você joga em posição com ${pct(eqL)} contra o range de limp.`
        : b.includes('call') ? `Limp também: ${cls} ganha pouco isolando, mas joga bem em pote multiway barato (${pct(eqM)} contra ${L + 2} jogadores).`
          : `Fold: ${cls} tem ${pct(eqL)} contra o range de limp; nem isolar nem pagar dão lucro.`,
      explanation: `<p>Quem dá limp costuma ter um range largo e fraco (~${num(E.rangePercent(limpSet), 0)}% das mãos, sem as premium). Sua equity contra ele: <b>${pct(eqL)}</b>.</p>` +
        `<p>Isolar com ${num(iso)} BB (3 BB + 1 por limper): cada limper desiste ~${pct(pFoldEach, 0)} das vezes e os blinds ~80%; todos desistem ${pct(pAll, 0)} das vezes e você leva ${num(potNow)} BB. Quando um paga, você joga em posição e com a iniciativa (~${pct(rIso(eqL), 0)} de realização): EV ≈ <b>${sgn(evIso)}</b>.</p>` +
        `<p>Limp também: pote de ~${num(potLimp)} BB contra ${L + 2} jogadores, sem iniciativa. Sua equity multiway é ${pct(eqM)} e você realiza ~${pct(Rlimp, 0)}${spec ? ' (mão especulativa: quando acerta, ganha muito com os stacks fundos)' : ''}: EV ≈ ${num(Rlimp, 2)} × ${pct(eqM)} × ${num(potLimp)} − 1 = <b>${sgn(evLimp)}</b>.</p>` +
        `<p class="small">Contra limpers, a jogada padrão é isolar com mãos fortes e com mãos que jogam bem em posição. Pagar junto (over-limp) é para mãos especulativas (pares baixos, suited connectors) que lucram em pote multiway barato. Mãos fracas offsuit desistem.</p>`,
    });
  }

  // ======================= TAMANHO DA APOSTA NO RIVER (v0.19) =======================
  // Você apostou no flop e no turn, o BB pagou as duas e deu check no river. De quanto apostar?
  // Modelo: ele defende pelo MDF com a parte de cima do range (contra aposta grande, um pouco menos).
  const SIZE_OPTS = [{ id: 'check', f: 0 }, { id: 's33', f: 0.33 }, { id: 's75', f: 0.75 }, { id: 's150', f: 1.5 }];
  const DEFEND_ADJ = { 0.33: 1, 0.75: 0.92, 1.5: 0.85 };
  function betSizeRiver(format) {
    const n = pick([9, 6, 6, 5, 4]);
    const heroPos = 'BTN';
    const heroSet = rng(openRangeFor(format, n, heroPos));
    const bbSet = rng(BB_FLAT);
    // a mão que costuma pedir cada resposta (o EV confirma); sem pedido, sorteia
    const cats = { check: ['medium'], s33: ['thin'], s75: ['thin', 'good', 'nuts'], s150: ['nuts', 'nuts', 'air'] }[WANT] || [pick(['nuts', 'good', 'thin', 'medium', 'air'])];
    let spare = null;
    for (let tries = 0; tries < 30; tries++) {
      const board = E.deal(5);
      // range do BB: pagou c-bet no flop e aposta no turn (pesos de "quem paga" em cada rua)
      const w = new Map();
      for (let st = 3; st <= 4; st++) {
        const R = rangesFor('regular', board.slice(0, st), board.slice(st), new Set(), [bbSet], false);
        const m = new Map(R.callers[0].map(c => [ckey(c.cards), c]));
        if (st === 3) { for (const [k, c] of m) w.set(k, { cards: c.cards, w: c.w }); continue; }
        for (const [k, c] of w) { const x = m.get(k); if (x) c.w *= x.w; else w.delete(k); }
      }
      const vil = [...w.values()].filter(c => c.w > 0.01).map(c => ({ ...c, v: E.evaluate([...c.cards, ...board]) }));
      if (vil.length < 30) continue;
      let found = 0;
      for (let t = 0; t < 90 && found < 8; t++) {
        const cls = pick([...heroSet]);
        const hole = E.cardsForClass(cls);
        if (hole.some(c => board.includes(c))) continue;
        const live = vil.filter(c => !c.cards.some(x => hole.includes(x)));
        const hv = E.evaluate([...hole, ...board]);
        const tot = live.reduce((a, c) => a + c.w, 0);
        const eqVs = (list) => { let s = 0, t2 = 0; for (const c of list) { s += c.w * (hv > c.v ? 1 : hv === c.v ? 0.5 : 0); t2 += c.w; } return t2 ? s / t2 : 0; };
        const eqAll = eqVs(live);
        const cat = eqAll >= 0.9 ? 'nuts' : eqAll >= 0.8 ? 'good' : eqAll >= 0.6 ? 'thin' : eqAll >= 0.3 ? 'medium' : eqAll < 0.12 ? 'air' : '';
        if (!cats.includes(cat)) continue;
        found++;
        const pot = pick(SO ? [14, 16, 18, 20] : [18, 22, 26, 30]);
        const sorted = live.slice().sort((a, b) => b.v - a.v);
        const evs = {}, info = {};
        for (const o of SIZE_OPTS) {
          if (!o.f) { evs.check = eqAll * pot; continue; }
          const b = round1(pot * o.f);
          const d = Math.min(1, (1 / (1 + o.f)) * DEFEND_ADJ[o.f]);
          const eqC = eqVs(topOf(sorted, d * tot));
          evs[o.id] = (1 - d) * pot + d * (eqC * (pot + 2 * b) - b);
          info[o.id] = { b, d, eqC };
        }
        // guarda o primeiro que serviu, mas segue procurando um em que a melhor é a pedida
        const spot = { board, hole, live, eqAll, cat, pot, evs, info };
        if (WANT && gapOf(evs, { ok: pot * 0.03, inacc: pot * 0.1 }).best !== WANT) { spare = spare || spot; continue; }
        return betSizeEx(format, n, heroPos, spot);
      }
      if (spare && tries >= 7) break;
    }
    return spare ? betSizeEx(format, n, heroPos, spare) : cbetExercise(format);
  }
  // A parte de cima do range (list já em ordem de força) até completar o peso pedido.
  function topOf(list, weight) {
    const out = []; let acc = 0;
    for (const c of list) { if (acc >= weight) break; const take = Math.min(c.w, weight - acc); out.push({ ...c, w: take }); acc += take; }
    return out;
  }
  function betSizeEx(format, n, heroPos, { board, hole, live, eqAll, cat, pot, evs, info }) {
    const defs = {};
    // no torneio o stack é menor, mas a maior aposta (1,5 pote) ainda cabe
    const stack = SO ? pick([42, 50, 60]) : 100;
    POSITIONS[n].forEach(p => { defs[p] = { state: 'folded', stack: SO ? stack * (0.6 + Math.random()) : 100 }; });
    const left = stack - (pot / 2);
    defs[heroPos] = { state: 'hero', stack: left };
    defs.BB = { state: 'villain', stack: left };
    const table = makeTable(n, defs, pot);
    const catTxt = { nuts: 'mão muito forte: quase nada do range dele ganha de você', good: 'mão forte: ganha da maior parte do range dele', thin: 'mão boa, mas parte do range dele ganha de você', medium: 'mão média: ganha dos blefes que não entraram e perde das mãos boas', air: 'mão sem valor de showdown: só ganha se ele desistir' }[cat];
    // Sem valor, só uma parte das mãos blefa: dar check também é aceitável, então a margem alcança o check.
    const tolOk = cat === 'air' ? Math.max(pot * 0.03, Math.max(...Object.values(evs)) - evs.check + 0.01) : pot * 0.03;
    const L = (id) => id === 'check' ? 'Check' : `Apostar ${id.slice(1)}% (${num(info[id].b)} BB)`;
    return finalize({
      module: 'postflop', format, subtype: 'bet_size', title: 'River', hero: hole, board, table,
      notes: [{ label: 'Linha', value: 'você apostou flop e turn, o BB pagou' }],
      range: rangeOfCombos(live, 'Range do BB no river', 'Pagou o flop e o turn: pares, draws e algumas mãos fortes em slowplay.', [...hole, ...board]),
      question: 'Você apostou no flop e no turn, o BB pagou as duas e deu check no river. Qual a sua jogada?',
      options: SIZE_OPTS.map(o => ({ id: o.id, label: L(o.id) })),
      evs, unit: 'BB', tol: { ok: tolOk, inacc: Math.max(pot * 0.1, tolOk) },
      why: (best) => best.includes('s150') ? (cat === 'air' ? `Blefe grande: ${catTxt}. Quanto maior a aposta, mais vezes ele desiste. Dar check também é aceitável: só uma parte das mãos sem valor blefa.` : `Overbet: ${catTxt}. Quanto maior a aposta, mais você ganha das mãos que ainda pagam.`)
        : best.includes('s75') ? `Aposta grande: ${catTxt}. 75% tira o máximo das mãos que pagam sem afastar demais.`
          : best.includes('s33') ? `Aposta pequena por valor: ${catTxt}. Num tamanho pequeno, mãos piores ainda pagam.`
            : `Check: ${catTxt}. Apostando, as piores desistem e só as melhores pagam.`,
      explanation: `<p>Sua mão: <b>${handName(hole, board)}</b> (${catTxt}). Contra o range inteiro dele você ganha <b>${pct(eqAll)}</b> no showdown.</p>` +
        `<p>Check: o pote vai para o showdown: ${pct(eqAll)} × ${num(pot)} = <b>${sgn(evs.check)}</b>.</p>` +
        SIZE_OPTS.filter(o => o.f).map(o => { const x = info[o.id]; return `<p>${L(o.id)}: ele paga ${pct(x.d, 0)} das vezes (a parte de cima do range) e você ganha ${pct(x.eqC)} contra quem paga: EV ≈ ${pct(1 - x.d, 0)} × ${num(pot)} + ${pct(x.d, 0)} × (${pct(x.eqC)} × ${num(pot + 2 * x.b)} − ${num(x.b)}) = <b>${sgn(evs[o.id])}</b>.</p>`; }).join('') +
        `<p class="small">Regra geral: mão muito forte ou blefe → aposta grande (range polarizado); mão boa mas não a melhor → aposta pequena; mão média → check. Nem toda mão sem valor deve blefar: as melhores para isso são os draws que falharam. Modelo simplificado: ele nunca dá raise e paga pelo MDF com as melhores mãos, um pouco menos contra apostas grandes.</p>`,
    });
  }

  // ======================= COMBINAÇÕES E BLOCKERS (v0.19) =======================
  function combosQuestion(format) {
    const R = E.RANKS;
    for (let tries = 0; tries < 50; tries++) {
      const street = pick([3, 3, 4, 5]);
      const cards = E.deal(2 + street);
      const hole = cards.slice(0, 2), board = cards.slice(2);
      const seen = (r) => [...hole, ...board].filter(c => E.rankOf(c) === r).length;
      const bRanks = [...new Set(board.map(E.rankOf))].sort((a, b) => b - a);
      if (bRanks.length < board.length) continue; // com par na mesa, "trinca" já seria full ou quadra
      const top = bRanks[0];
      const targets = [];
      // trinca: par na mão com uma carta do board
      for (const r of bRanks) if (4 - seen(r) >= 2) targets.push({ cls: R[r] + R[r], name: `trinca de ${R[r]} (${R[r]}${R[r]})`, pair: true, r1: r, r2: r });
      // dois pares com as duas maiores cartas do board
      if (bRanks.length >= 2) targets.push({ cls: R[bRanks[0]] + R[bRanks[1]], name: `dois pares (${R[bRanks[0]]}${R[bRanks[1]]}, suited e offsuit)`, r1: bRanks[0], r2: bRanks[1] });
      // top pair com kicker Ás (ou rei, se o board tem Ás)
      const k = top === 12 ? 11 : 12;
      if (top !== k) targets.push({ cls: R[Math.max(top, k)] + R[Math.min(top, k)], name: `top pair com kicker ${R[k]} (${R[Math.max(top, k)]}${R[Math.min(top, k)]}, suited e offsuit)`, r1: Math.max(top, k), r2: Math.min(top, k) });
      // overpair
      for (const r of [12, 11]) if (r > top) { targets.push({ cls: R[r] + R[r], name: `overpair ${R[r]}${R[r]}`, pair: true, r1: r, r2: r }); break; }
      const T = pick(targets);
      if (!T) continue;
      const a = 4 - seen(T.r1), b = 4 - seen(T.r2);
      const count = T.pair ? a * (a - 1) / 2 : a * b;
      const full = T.pair ? 6 : 16;
      if (count === full && Math.random() < 0.6) continue; // prefere spots em que você bloqueia algo
      const no = numericOptions(count, v => String(Math.round(v)), count <= 3 ? 1 : 2, [0, 18], 1);
      const blockTxt = (r) => { const h = hole.filter(c => E.rankOf(c) === r).length, bd = board.filter(c => E.rankOf(c) === r).length; return `${R[r]}: ${bd ? `${bd} no board` : ''}${bd && h ? ' e ' : ''}${h ? `${h} na sua mão` : ''}${!bd && !h ? 'nenhum à vista' : ''} → sobram ${4 - seen(r)}`; };
      const defs = {};
      const n = 6;
      POSITIONS[n].forEach(p => { defs[p] = { state: 'folded', stack: SO ? 40 * (0.6 + Math.random()) : 100 }; });
      defs.BTN = { state: 'hero', stack: SO ? 35 : 90 }; defs.BB = { state: 'villain', stack: SO ? 35 : 90 };
      const table = makeTable(n, defs, SO ? 11.5 : 20);
      return finalize({
        module: 'leitura', format, subtype: 'combos', title: { 3: 'Flop', 4: 'Turn', 5: 'River' }[street], hero: hole, board, table, notes: [],
        question: `Quantas combinações de ${T.name} o vilão pode ter? Conte as cartas que você vê.`, ...no,
        why: T.pair ? `Par: ${a} cartas ${R[T.r1]} sobrando → ${a} × ${a - 1} ÷ 2 = ${count} ${count === 1 ? 'combinação' : 'combinações'} (de ${full} sem nada à vista).`
          : `Não-par: ${a} × ${b} = ${count} ${count === 1 ? 'combinação' : 'combinações'} (de ${full} sem nada à vista).`,
        explanation: teach(T.pair ? [
          `Um par tem <b>6 combinações</b> quando as 4 cartas estão livres (4 × 3 ÷ 2).`,
          `${blockTxt(T.r1)}.`,
          `Combinações = ${a} × ${a - 1} ÷ 2 = <b>${count}</b>.`,
        ] : [
          `Uma mão não-par tem <b>16 combinações</b> (4 × 4): 4 suited e 12 offsuit.`,
          `${blockTxt(T.r1)}.`, `${blockTxt(T.r2)}.`,
          `Combinações = ${a} × ${b} = <b>${count}</b>.`,
        ]) + plainP(`cada carta que você vê (na sua mão ou no board) tira combinações do vilão. Isso é o <b>blocker</b>: ${hole.some(c => [T.r1, T.r2].includes(E.rankOf(c))) ? `a sua carta ${R[E.rankOf(hole.find(c => [T.r1, T.r2].includes(E.rankOf(c))))]} bloqueia parte dessas mãos, então ele tem menos delas do que parece` : 'aqui as suas cartas não bloqueiam essa mão; só o board tira combinações'}.`) +
          `<p class="small">Use isso para pesar valor contra blefe: se as mãos fortes dele têm poucas combinações (porque você bloqueia), a chance de ser blefe sobe.</p>`,
      });
    }
    return leitura(format, { noCombos: true });
  }

  // ======================= ICM: PUSH/FOLD NA BOLHA E SATÉLITE (v0.19) =======================
  // Equilíbrio do all-in do SB contra o call do BB em dinheiro (média das melhores respostas, como na tabela de Nash).
  function icmEquilibrium({ start, bbReq, uFold, uSteal, uWin, uLose }) {
    const C = E.ALL_CLASSES, n = C.length, W = C.map(E.comboCount), st = new Set(start);
    if (!icmEquilibrium.m) icmEquilibrium.m = C.map(a => C.map(b => { const v = E.classEquity(a, b); return v === null ? 0.5 : v; }));
    const M = icmEquilibrium.m, push = C.map(c => st.has(c) ? 1 : 0), call = new Array(n).fill(0);
    for (let it = 1; it <= 40; it++) {
      const k = 2 / (it + 1); // as voltas mais novas pesam mais
      for (let j = 0; j < n; j++) {
        let w = 0, t = 0;
        for (let h = 0; h < n; h++) if (push[h] > 0.001) { const x = W[h] * push[h]; w += x * M[j][h]; t += x; }
        call[j] += ((t && w / t >= bbReq ? 1 : 0) - call[j]) * k;
      }
      let cw = 0; for (let j = 0; j < n; j++) cw += W[j] * call[j];
      const pCall = cw / 1326;
      for (let h = 0; h < n; h++) {
        let w = 0; for (let j = 0; j < n; j++) if (call[j] > 0.001) w += W[j] * call[j] * M[h][j];
        const eq = cw ? w / cw : 0.5, ev = (1 - pCall) * uSteal + pCall * (eq * uWin + (1 - eq) * uLose);
        push[h] += ((ev > uFold ? 1 : 0) - push[h]) * k;
      }
    }
    return { pushSet: new Set(C.filter((c, i) => push[i] >= 0.5)), callSet: new Set(C.filter((c, i) => call[i] >= 0.5)) };
  }

  // Você no SB contra o BB, perto do dinheiro. O BB paga só quando a equity dele bate a exigência do ICM.
  function nashIcm() {
    for (let tries = 0; tries < 20; tries++) {
      const phase = pickPhase(['bubble', 'ft']);
      const n = phase.n;
      if (n < 3) continue;
      const pos = POSITIONS[n];
      const S = FORCE.stack ? nearestOf(N.stacks, FORCE.stack) : pick(N.stacks.filter(x => x >= 5 && x <= 15));
      const D = N.data.bb[S][1];
      const sb = pos.indexOf('SB'), bbI = pos.indexOf('BB');
      const stacks = pos.map(() => phaseStack(phase));
      stacks[sb] = S;
      if (stacks[bbI] < 3) stacks[bbI] = 3;
      const Sbb = stacks[bbI];
      const eff = Math.min(S, Sbb - 1);
      const after = (heroDelta, bbDelta) => { const s = stacks.slice(); s[sb] += heroDelta; s[bbI] += bbDelta; return icmEval(s.map(x => Math.max(0, x)), phase.pay); };
      // resultados (fichas): fold, ele desiste, call e você ganha, call e você perde
      const uFold = after(-0.5, 0.5), uSteal = after(2, -2), uWin = after(eff + 1, -1 - eff), uLose = after(-eff, eff);
      // exigência do BB para pagar: (desistir − perder) / (ganhar − perder), do ponto de vista dele
      const bbReq = (uSteal[bbI] - uWin[bbI]) / (uLose[bbI] - uWin[bbI]);
      // os dois lados contam o ICM: o seu all-in e o call dele são resolvidos juntos, um contra o outro
      const { pushSet, callSet } = icmEquilibrium({ start: D.push, bbReq, uFold: uFold[sb], uSteal: uSteal[sb], uWin: uWin[sb], uLose: uLose[sb] });
      const pCall = combosOf(callSet) / 1326;
      const evOf = (cls) => {
        const hole = E.cardsForClass(cls);
        const eqC = callSet.size ? eqClasses(hole, callSet) : 0.5;
        const push = (1 - pCall) * uSteal[sb] + pCall * (eqC * uWin[sb] + (1 - eqC) * uLose[sb]);
        return { cls, hole, eqC, evs: { fold: uFold[sb], push } };
      };
      const tol = moneyTolFor(phase, uWin[sb], uLose[sb]);
      const cands = E.ALL_CLASSES.map(evOf).filter(c => Math.abs(c.evs.push - c.evs.fold) > tol.ok);
      if (!cands.length) continue;
      const wantPush = wants('push');
      const side = cands.filter(c => (c.evs.push > c.evs.fold) === wantPush);
      const ch = pickByLevel(side.length ? side : cands, c => Math.abs(c.evs.push - c.evs.fold) / tol.inacc);
      const { cls, hole, eqC, evs } = ch;
      const chipPush = D.pushEV[N.classes.indexOf(cls)] > 0;
      const icmPush = evs.push > evs.fold;
      const defs = {};
      pos.forEach((p, i) => { defs[p] = { state: 'folded', stack: stacks[i] }; });
      defs.SB = { state: 'hero', bet: 0.5, stack: S - 0.5 };
      defs.BB = { state: 'villain', bet: 1, stack: Sbb - 2 };
      const table = makeTable(n, defs, 1);
      return finalize({
        module: 'preflop', format: 'tournament', subtype: 'nash_icm', title: 'Pré-flop', hero: hole, board: [], table,
        notes: [{ label: 'Fase', value: phase.name }, { label: 'Premiação', value: phase.pay.map((p, i) => `${i + 1}º ${money(p)}`).join(' · ') }, { label: 'Stack', value: `você ${S} BB · BB ${num(Sbb)} BB` }],
        range: rangeOfSet(callSet, 'Range com que o BB paga pelo ICM', `Ele precisa de ${pct(bbReq)} de equity contra o seu range de push para pagar (no chip EV seriam ~${pct((eff - 1) / (2 * eff + 1))}).`),
        question: 'Todos desistiram até você no SB. Considerando o ICM, push ou fold?',
        options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'push', label: `All-in (${S} BB)` }],
        evs, unit: '$', tol,
        why: icmPush ? `Push: pelo ICM o BB paga com ~${num(pCall * 100, 0)}% das mãos${pCall < 0.4 ? ' (o ICM pesa para ele também)' : ''} e, quando paga, ${cls} ainda tem ${pct(eqC)}.`
          : `Fold: quando o BB paga, ${cls} tem ${pct(eqC)}, e perder custa mais em dinheiro do que ganhar rende.`,
        explanation: `<p>${phase.n} jogadores, ${phase.paid} pagos. Você tem ${S} BB no SB e o BB tem ${num(Sbb)} BB.</p>` +
          `<p>Pelo ICM o BB precisa de <b>${pct(bbReq)}</b> de equity para pagar o seu all-in (contra o seu range de push, ~${num(combosOf(pushSet) / 13.26, 0)}% das mãos: os dois lados jogando certo pelo ICM). Ele paga com ~${num(pCall * 100, 0)}% das mãos: ${[...callSet].join(', ') || 'nenhuma'}.</p>` +
          `<p>Seu valor em dinheiro: desistindo <b>${money(evs.fold)}</b>; com all-in, ${pct(1 - pCall, 0)} × ${money(uSteal[sb])} (ele desiste) + ${pct(pCall, 0)} × (${pct(eqC)} × ${money(uWin[sb])} + ${pct(1 - eqC)} × ${money(uLose[sb])}) = <b>${money(evs.push)}</b>.</p>` +
          (chipPush !== icmPush ? `<p>No chip EV (tabela de Nash) a resposta seria <b>${chipPush ? 'push' : 'fold'}</b>. O ICM muda a decisão aqui.</p>` : `<p>No chip EV a resposta seria a mesma (${chipPush ? 'push' : 'fold'}).</p>`) +
          `<p class="small">Perto do dinheiro quem paga sofre mais que quem empurra: o BB arrisca o torneio e só pode ganhar alguns BB. Por isso, na bolha, o push do SB costuma ficar largo e o call do BB, apertado. Limites: o ICM ignora habilidade e blinds subindo.</p>`,
      });
    }
    return pushFoldTournament();
  }
  // equity de uma classe contra um conjunto de classes (matriz pré-calculada; null se não houver combos)
  function eqVsClassesClass(cls, set) {
    let w = 0, t = 0;
    for (const o of set) { const v = E.classEquity(cls, o); if (v === null) continue; const k = E.comboCount(o); w += k * v; t += k; }
    return t ? w / t : null;
  }

  // Satélite: todas as vagas valem o mesmo. Com stack grande perto da bolha, quase tudo é fold.
  function satellite() {
    for (let tries = 0; tries < 60; tries++) {
      const seats = pick([3, 4, 5, 6, 8]);
      const n = Math.min(9, seats + 1 + (Math.random() < 0.3 ? 1 : 0));
      const pos = POSITIONS[n];
      const seatValue = pick([200, 500, 1000]);
      const phase = { kind: 'sat', name: `Satélite: ${seats} vagas iguais (${money(seatValue)} cada)`, n, paid: seats, prize: seats * seatValue, pay: Array(seats).fill(seatValue) };
      const hero = pos.indexOf('BB');
      const vil = pick([pos.indexOf('SB'), Math.max(0, pos.indexOf('SB') - 1)]);
      // vilão grande: o call arrisca a sua vaga; vilão curto: ganhar estoura a bolha
      const bigVil = WANT === 'call' ? Math.random() < 0.15 : Math.random() < 0.6;
      const stacks = pos.map(() => bigVil ? pick([2, 3, 4, 5, 6]) : pick([8, 10, 12, 15, 20]));
      // nem sempre você está folgado: com stack médio e um vilão curto, o call volta a valer
      stacks[hero] = bigVil ? pick([15, 18, 20, 22, 25]) : pick([12, 15, 20, 25, 30, 40]);
      stacks[vil] = bigVil ? Math.min(20, round1(stacks[hero] * (0.75 + Math.random() * 0.45))) : pick([3, 4, 5, 6, 8, 10]);
      const S = nashStack(stacks, vil);
      const k = n - 1 - vil;
      const pushSet = new Set(N.data.none[S][k].push);
      const cls = pick(E.ALL_CLASSES.filter(c => { const v = eqVsClassesClass(c, pushSet); return v !== null && v > 0.5; }));
      const hole = E.cardsForClass(cls);
      const eq = eqClasses(hole, pushSet);
      const st = stacks.slice();
      let pot0 = 0;
      const sb = pos.indexOf('SB');
      if (vil !== sb && sb >= 0) { st[sb] -= 0.5; pot0 += 0.5; }
      st[hero] -= 1;
      const B = stacks[vil];
      st[vil] = 0;
      const r = allInCall({ stacks: st, hero, vil, pot0, B, heroBet: 1, eq, phase });
      if (Math.abs(r.evs.call - r.evs.fold) <= r.tol.ok) continue;
      if (WANT && tries < 50 && (r.evs.call > r.evs.fold) !== (WANT === 'call')) continue;
      const defs = {};
      pos.forEach((p, i) => { defs[p] = { state: 'folded', stack: st[i] }; });
      defs.BB = { state: 'hero', stack: st[hero], bet: 1 };
      if (vil !== sb && sb >= 0) defs.SB.bet = 0.5;
      defs[pos[vil]] = { state: 'villain', stack: 0, bet: B, allIn: true };
      const table = makeTable(n, defs, pot0 - (vil !== sb && sb >= 0 ? 0.5 : 0));
      const icmCall = r.evs.call > r.evs.fold;
      return finalize({
        module: 'ev', format: 'tournament', subtype: 'satellite', title: 'Pré-flop', hero: hole, board: [], table,
        notes: [{ label: 'Fase', value: phase.name }, { label: 'Jogadores', value: `${n} na mesa, ${seats} vagas` }],
        range: rangeOfSet(pushSet, `Range de push do ${pos[vil]} com ${S} BB`, `Sua equity contra ele: ${pct(eq)}.`),
        question: `Satélite: ${seats} vagas iguais e ${n} jogadores. O ${pos[vil]} foi all-in com ${num(B)} BB e você tem ${num(stacks[hero])} BB no BB. Paga?`,
        options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'call', label: 'Pagar (call)' }],
        evs: r.evs, unit: r.unit, tol: r.tol,
        why: icmCall ? `Pagar: mesmo no satélite, com ${pct(eq)} de equity o call vale (você precisa de ${pct(r.req)}).`
          : `Desistir: no satélite a vaga vale o mesmo para todos; ${stacks[hero] >= 1.5 * stacks.reduce((a, x) => a + x, 0) / n ? `com ${num(stacks[hero])} BB você já está quase classificado, e ganhar fichas não rende nada` : 'perder o all-in custa muito mais do que ganhar rende'}. Você precisaria de ${pct(r.req)}.`,
        explanation: `<p>Num satélite todas as vagas valem igual: ${money(seatValue)}. Fichas a mais não aumentam o prêmio; perder fichas pode custar a vaga.</p>` +
          `<p>Sua mão <b>${cls}</b> tem <b>${pct(eq)}</b> contra o range de push dele (~${num(E.rangePercent(pushSet), 0)}%). Pelo chip EV o call seria ${r.chipEV > 0 ? 'lucrativo' : 'ruim'} (${sgn(r.chipEV)}).</p>` + r.html +
          `<p class="small">Regra do satélite: com stack confortável, desista até de AK e QQ quando quem vai all-in pode eliminar você ou levar quase tudo. Contra um stack curto, perder custa pouco e ganhar pode garantir a vaga: pague com mão boa.</p>`,
      });
    }
    return evTournament();
  }

  // ======================= MÃO COMPLETA =======================
  // Uma mão do pré-flop ao river contra o BB, uma decisão por rua. Cada passo é avaliado como os outros
  // exercícios; a mão segue pela melhor jogada (se a melhor for desistir, a mão termina ali).
  // No turn e no river o BB às vezes aposta (você paga, desiste ou aumenta) e às vezes dá check (você aposta
  // ou dá check atrás). Até a v0.19 ele apostava sempre, e apostar de novo nunca era uma decisão sua.
  // Com que frequência ele aposta, pelo tipo de jogador e pelo que aconteceu na rua anterior:
  const BB_BETS = {
    lead: { tight: 0.1, regular: 0.25, agressivo: 0.4 }, // você apostou e ele pagou: quase sempre dá check de novo
    probe: { tight: 0.3, regular: 0.5, agressivo: 0.68 }, // os dois deram check: ele tenta levar o pote mais vezes
    barrel: { tight: 0.45, regular: 0.6, agressivo: 0.75 }, // ele apostou e você pagou: costuma continuar
  };
  const STREET_PT = { 3: 'flop', 4: 'turn', 5: 'river' };
  const wsum = (list) => list.reduce((a, c) => a + c.w, 0);
  // Range do BB numa rua: cada combo com a categoria, os outs e a sua equity contra ele.
  function bbRange(range, hole, board) {
    const live = range.filter(c => !c.cards.some(x => board.includes(x)));
    const eq = board.length > 3 ? E.equityByCombo(hole, board, live) : [];
    return live.map((c, i) => ({ cards: c.cards, w: c.w, m: E.madeClass(c.cards, board), outs: board.length < 5 ? E.drawOuts(c.cards, board).length : 0, eq: eq[i] }));
  }
  const avgEq = (list) => { const t = wsum(list); return t ? list.reduce((a, c) => a + c.w * c.eq, 0) / t : 0; };
  const isStrong = (c) => c.m === 'forte' || c.m === 'overpair' || c.m === 'toppair';
  // Quanto de cada combo paga uma aposta de f do pote. Quem é tight larga mais; quem é agressivo paga mais.
  function callWeight(vt, c, f) {
    const stick = { tight: 0.85, regular: 1, agressivo: 1.1 }[vt], small = f <= 0.45;
    if (isStrong(c) || c.outs >= 8) return 1;
    if (c.m === 'midpair') return Math.min(1, (small ? 0.9 : 0.6) * stick);
    if (c.outs >= 4) return (small ? 0.65 : 0.3) * stick;
    return small ? 0.12 : 0.04;
  }
  // Divide o range entre as mãos que apostam e as que dão check, na frequência da linha (BB_BETS).
  function splitBets(vt, list, board, line) {
    const air = AIR_BY_TEXTURE[E.textureOf(board).kind] || 1;
    const f = list.map(c => {
      const x = betWeight(vt, c.m, c.outs, air);
      return line === 'barrel' && c.m === 'fraca' && c.outs < 4 ? Math.max(x, BLUFF_CONTINUE[vt]) : x;
    });
    const total = wsum(list), base = list.reduce((a, c, i) => a + c.w * f[i], 0);
    const k = base ? Math.min(1, BB_BETS[line][vt] * total / base) : 0;
    const part = (g) => list.map((c, i) => ({ ...c, w: c.w * g(f[i] * k) })).filter(c => c.w > 0.002);
    return { bets: part(x => x), checks: part(x => 1 - x), freq: total ? base * k / total : 0 };
  }
  const rangeOfList = (list, title, note, dead) => { const top = Math.max(...list.map(c => c.w)); return rangeOfCombos(list.map(c => ({ cards: c.cards, w: c.w / top })), title, note, dead); };
  // Sorteia rascunhos de uma rua até a melhor jogada ser a pedida (as respostas saem com frequência parecida).
  function steer(want, tries, draft, fits = () => true) {
    let d = null;
    for (let t = 0; t < tries; t++) {
      const x = draft();
      if (!x) continue;
      x.hit = x.best === want;
      if (x.hit && fits(x)) return x;
      if (!d || x.hit || !d.hit) d = x;
    }
    if (!d) throw new NoCombos('sem range');
    return d;
  }

  // O BB apostou: fold, call ou raise. st = { pot, hero, bb } em BB antes da aposta dele.
  function bbBetsSpot(vt, hole, board, list, st) {
    const { pot } = st, river = board.length === 5;
    const eff = Math.min(st.hero, st.bb);
    const bet = Math.min(Math.max(1, round1(pot * pick(river ? [0.5, 0.66, 0.75, 1] : [0.33, 0.5, 0.66, 0.75]))), round1(eff));
    const raise = Math.min(round1(bet * 3), round1(eff));
    const canRaise = raise >= bet * 1.5, allIn = raise >= eff - 0.05;
    const real = realization({ ip: true, street: board.length });
    const eq = avgEq(list), total = wsum(list);
    let cont;
    if (river) {
      // contra um raise no river ele defende um pouco mais que o MDF, com a parte de cima do range de aposta
      const sorted = list.map(c => ({ ...c, v: E.evaluate([...c.cards, ...board]) })).sort((a, b) => b.v - a.v);
      cont = topOf(sorted, Math.min(1, (pot + bet) / (pot + bet + raise) * 1.15) * total);
    } else cont = list.map(c => ({ ...c, w: c.w * raiseWeight(vt, c.m, c.outs) })).filter(c => c.w > 0.002);
    const fe = total ? 1 - wsum(cont) / total : 0, eqC = cont.length ? avgEq(cont) : 1;
    const evs = { fold: 0, call: real * eq * (pot + 2 * bet) - bet };
    const realR = allIn || river ? 1 : real * raiseReal(eqC, E.drawOuts(hole, board).length);
    if (canRaise) evs.raise = fe * (pot + bet) + (1 - fe) * (realR * eqC * (pot + 2 * raise) - raise);
    const fin = pot + 2 * bet;
    const tol = river ? { ok: Math.max(0.15, fin * 0.01), inacc: Math.max(0.6, fin * 0.04) } : { ok: Math.max(0.15, fin * 0.02), inacc: Math.max(0.6, fin * 0.06) };
    return { kind: 'bet', bet, raise, canRaise, allIn, real, eq, eqC, fe, cont, list, evs, tol, best: gapOf(evs, tol).best };
  }
  // O BB deu check: check atrás, aposta pequena ou aposta grande.
  function bbChecksSpot(vt, hole, board, list, st) {
    const { pot } = st, river = board.length === 5;
    const eff = round1(Math.min(st.hero, st.bb));
    const real = realization({ ip: true, street: board.length });
    const eq = avgEq(list), total = wsum(list);
    // controle do pote: no turn, se a aposta é paga, uma mão média realiza menos da equity quanto maior o pote
    const medium = !river && !isStrong({ m: E.madeClass(hole, board) }) && E.drawOuts(hole, board).length < 8;
    const sorted = river ? list.map(c => ({ ...c, v: E.evaluate([...c.cards, ...board]) })).sort((a, b) => b.v - a.v) : null;
    const evs = { check: real * eq * pot }, info = {};
    const sizes = eff <= pot * 0.5 ? [['big', 0.75]] : [['small', 0.33], ['big', 0.75]];
    for (const [id, f0] of sizes) {
      const b = Math.min(Math.max(1, round1(pot * f0)), eff), f = b / pot, allIn = b >= eff - 0.05;
      const cont = river ? topOf(sorted, Math.min(1, 1 / (1 + f) * (f <= 0.45 ? 1 : 0.92)) * total)
        : list.map(c => ({ ...c, w: c.w * callWeight(vt, c, f) })).filter(c => c.w > 0.002);
      const fe = total ? 1 - wsum(cont) / total : 0, eqC = cont.length ? avgEq(cont) : 1;
      const realC = allIn ? 1 : real * (medium ? (f <= 0.45 ? 0.95 : 0.88) : 1);
      evs[id] = fe * pot + (1 - fe) * (realC * eqC * (pot + 2 * b) - b);
      info[id] = { b, f, fe, eqC, cont, allIn, realC };
    }
    const tol = { ok: Math.max(0.15, pot * 0.03), inacc: Math.max(0.6, pot * 0.1) };
    return { kind: 'check', info, medium, real, eq, list, evs, tol, best: gapOf(evs, tol).best };
  }

  function maoCompleta(format) {
    const tourn = format === 'tournament';
    const n = pick([9, 9, 8, 6, 6]);
    const pos = POSITIONS[n];
    const heroIdx = rand(n - 2); // qualquer posição antes do SB: o herói joga em posição contra o BB
    const heroPos = pos[heroIdx];
    const S = tourn ? pick([30, 35, 40]) : 100;
    const openTable = tourn ? MTT_RFI_BY_BEHIND : RFI_BY_BEHIND;
    const openSet = rng(openTable[rfiKey(n, heroPos)]);
    const open = openSizeFor(format, n, heroPos, S);
    const ante = tourn ? 1 : 0;
    const vt = PLAN.vt;
    let miss = 0; // ruas em que não saiu a resposta sorteada no plano
    const vtName = VILLAIN_TYPES[vt].name.split(' (')[0], vtLow = vtName.toLowerCase();
    // uma em cada três mãos fica fora do range (nos níveis altos, por pouco); as outras seguem para o flop
    const outside = E.ALL_CLASSES.filter(c => !openSet.has(c) && (LEVEL < 3 || isBorder(c, openSet)));
    const cls = !PLAN.inside && outside.length ? pick(outside) : pick(E.ALL_CLASSES.filter(c => openSet.has(c)));
    const hole = E.cardsForClass(cls);
    const bbStack = S * (0.8 + Math.random() * 0.8);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const steps = [];
    const others = {}; pos.forEach(p => { others[p] = S * (0.6 + Math.random()); });
    const seatDefs = (bbBet, st) => {
      const defs = {};
      pos.forEach(p => { defs[p] = { state: 'folded', bet: 0, stack: others[p] - (p === 'SB' ? 0.5 : 0) }; });
      defs[heroPos] = { state: 'hero', bet: 0, stack: st.hero };
      defs.BB = { state: 'villain', bet: bbBet, stack: st.bb - bbBet, allIn: bbBet > 0 && st.bb - bbBet < 0.05 };
      return makeTable(n, defs, st.pot);
    };
    const notes = () => [{ label: 'Mão completa', value: `decisão ${steps.length + 1}` }, { label: 'Vilão', value: vtName }];
    // end: por que a mão parou aqui (o app mostra no resumo da mão)
    const done = (end = '') => { steps.forEach((x, i) => { x.hand = { id, step: i + 1, total: steps.length }; }); if (end) steps[steps.length - 1].hand.end = end; steps[0].miss = miss; return steps; };

    // ---- 1. pré-flop: abrir ou desistir ----
    const { inR, border, grades: grades1 } = openGrades(cls, openSet);
    const defs1 = preflopDefs(n, heroIdx, (p) => p === heroPos ? S : others[p]);
    defs1.BB.stack = bbStack - 1;
    steps.push(finalize({
      module: 'mao', format, subtype: 'mao_pre', title: 'Pré-flop', hero: hole, board: [], table: makeTable(n, defs1, ante),
      notes: [{ label: 'Mão completa', value: 'decisão 1' }].concat(tourn ? [{ label: 'Stack', value: `${S} BB` }] : []),
      question: `${foldedToYou(n, heroIdx)} Abre ou desiste?`,
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'raise', label: `Abrir (raise ${num(open)} BB)` }],
      grades: grades1,
      why: inR ? `${nomeMao(cls)} está no range de abertura de ${heroPos} (~${num(E.rangePercent(openSet), 0)}% das mãos).` : `${nomeMao(cls)} fica fora do range de ${heroPos}: o padrão é desistir.`,
      explanation: `<p>Range de open de ${POS_NAME[heroPos]}${tourn ? ` com ${S} BB` : ''}: ~<b>${num(E.rangePercent(openSet), 0)}%</b> das mãos. <b>${cls}</b> ${inR ? 'está' : 'não está'} no range${border ? ' (fica na borda)' : ''}.</p>` +
        `<p class="mono small">${openTable[rfiKey(n, heroPos)].replace(/,/g, ', ')}</p>`,
    }));
    if (!inR) return done('A mão terminou porque a melhor jogada era desistir.');

    // o BB paga com o range de defesa
    const flat = rng(BB_FLAT);
    const st = { pot: 2 * open + 0.5 + ante, hero: S - open, bb: bbStack - open };

    // ---- 2. flop: o BB dá check para quem abriu; c-bet ou check ----
    const flopSpot = steer(PLAN.flop, 40, () => { const board = E.deal(3, hole); return { board, ...cbetSpot(hole, board) }; },
      (x) => x.best === 'check' || (x.hand === 'strong') === PLAN.value);
    if (!flopSpot.hit) miss++;
    let board = flopSpot.board;
    const small = round1(st.pot * 0.33), big = round1(st.pot * 0.75);
    steps.push(finalize({
      module: 'mao', format, subtype: 'mao_flop', title: 'Flop', hero: hole, board, table: seatDefs(0, st), notes: notes(),
      question: 'Você abriu e o BB pagou. No flop, o BB deu check. Qual a sua jogada?',
      options: [{ id: 'check', label: 'Check' }, { id: 'small', label: `Apostar pequeno (33%: ${num(small)} BB)` }, { id: 'big', label: `Apostar grande (75%: ${num(big)} BB)` }],
      grades: flopSpot.grades, hard: flopSpot.hard,
      why: cbetWhy(flopSpot),
      explanation: `<p>Board <b>${flopSpot.tex.label}</b>. ${flopSpot.plan.why}</p><p>Sua mão: <b>${handName(hole, board)}</b>.</p>`,
    }));
    let range = bbRange(E.allCombos([...hole, ...board]).filter(c => flat.has(E.handClass(c[0], c[1]))).map(cards => ({ cards, w: 1 })), hole, board);
    let line = 'probe', story = 'No flop, os dois deram check.';
    if (flopSpot.best !== 'check') {
      const b = flopSpot.best === 'small' ? small : big, f = b / st.pot;
      // paga com pares e draws; metade das mãos muito fortes teria dado raise
      range = range.map(c => ({ cards: c.cards, w: c.w * callWeight(vt, c, f) * (c.m === 'forte' ? 0.5 : 1) }));
      st.pot = round1(st.pot + 2 * b); st.hero -= b; st.bb -= b;
      line = 'lead'; story = `No flop, você apostou ${num(b)} BB e o BB pagou.`;
    }

    // ---- 3 e 4. turn e river: o BB aposta ou dá check, e você responde ----
    for (const len of [4, 5]) {
      const name = STREET_PT[len], Name = name[0].toUpperCase() + name.slice(1), river = len === 5;
      if (Math.min(st.hero, st.bb) < 1) return done('A mão terminou: não sobraram fichas para apostar.');
      const plan = PLAN[name], bets = plan.u < BB_BETS[line][vt];
      const spot = steer(bets ? plan.bet : plan.check, 6, () => {
        const b = [...board, pick(E.deck([...hole, ...board]))];
        const list = bbRange(range, hole, b);
        if (list.length < 5) return null;
        const sp = splitBets(vt, list, b, line);
        // sem nenhuma mão para apostar neste board, ele dá check
        const part = bets && sp.bets.length >= 3 ? sp.bets : sp.checks;
        if (!part.length) return null;
        return { board: b, freq: sp.freq, ...(part === sp.bets ? bbBetsSpot : bbChecksSpot)(vt, hole, b, part, st) };
      });
      if (!spot.hit) miss++;
      board = spot.board;
      const { evs, tol, eq, best } = spot, P = st.pot;
      const head = { module: 'mao', format, title: Name, hero: hole, board, notes: notes(), evs, unit: 'BB', tol };
      const madeH = E.madeClass(hole, board), outsH = river ? 0 : E.drawOuts(hole, board).length;
      const handP = `<p>Sua mão: <b>${handName(hole, board)}</b>.`;
      const lineTxt = { lead: `você apostou no ${STREET_PT[len - 1]}, então o mais comum é ele dar check e esperar`, probe: `ninguém apostou no ${STREET_PT[len - 1]}, então ele tenta levar o pote mais vezes`, barrel: `ele apostou no ${STREET_PT[len - 1]} e muitas vezes continua` }[line];
      const freqP = `<p class="small">Um vilão ${vtLow} aposta ~${pct(spot.freq, 0)} das vezes aqui: ${lineTxt}.</p>`;
      let next = null; // como a mão segue pela melhor jogada
      if (spot.kind === 'bet') {
        const { bet, raise, canRaise, allIn, real, fe, eqC, cont } = spot, fin = P + 2 * bet, price = bet / fin;
        steps.push(finalize({ ...head, subtype: river ? 'mao_river' : 'mao_turn', table: seatDefs(bet, st),
          range: rangeOfList(spot.list, `Range com que o BB aposta no ${name}`, `Sua equity contra ele: ${pct(eq)}.`, [...hole, ...board]),
          question: `${story} No ${name}, o BB apostou ${num(bet)} BB. Qual a melhor ação?`,
          options: [{ id: 'fold', label: 'Fold' }, { id: 'call', label: `Call (${num(bet)} BB)` }].concat(canRaise ? [{ id: 'raise', label: allIn ? `Raise all-in (${num(raise)} BB)` : `Raise (${num(raise)} BB)` }] : []),
          why: (b) => b.includes('raise') ? (eqC >= 0.5 ? `Raise por valor: você ganha ${pct(eqC)} das vezes mesmo quando ele continua.` : `Raise: ele desiste ${pct(fe, 0)} das vezes e você tem ${pct(eqC)} quando ele continua.`)
            : b.includes('call') ? `Call: você ganha ${pct(eq)} das vezes e precisa de ${pct(price)}.${canRaise ? ` Um raise seria pago quase só por mãos melhores (você teria ${pct(eqC)}).` : ''}` : `Fold: você ganha só ${pct(eq)} das vezes e precisa de ${pct(price)}.`,
          explanation: `${handP} Contra o range com que o BB ${vtLow} aposta no ${name}, você ganha <b>${pct(eq)}</b>. Pelo preço (${num(bet)} BB num pote final de ${num(fin)}), precisa de ${pct(price)}.</p>` +
            `<p>Call: ${river ? '' : `em posição você realiza ~${pct(real, 0)} da equity: ${num(real, 2)} × `}${pct(eq)} × ${num(fin)} − ${num(bet)} = <b>${sgn(evs.call)}</b>.</p>` +
            (canRaise ? `<p>Raise para ${num(raise)} BB: ele desiste ${pct(fe, 0)}; quando continua, você tem ${pct(eqC)}. EV ≈ <b>${sgn(evs.raise)}</b>.</p>` : '') + freqP,
        }));
        if (best === 'fold') return done('A mão terminou porque a melhor jogada era desistir.');
        const paid = best === 'call' ? bet : raise;
        if (best === 'raise' && !river && plan.end < fe) return done('A mão terminou: o BB desistiu do seu raise.');
        next = { paid, range: best === 'call' ? spot.list : cont, line: best === 'call' ? 'barrel' : 'lead',
          story: best === 'call' ? `No ${name}, o BB apostou ${num(bet)} BB e você pagou.` : `No ${name}, você aumentou para ${num(raise)} BB e o BB pagou.` };
      } else {
        const { info, real } = spot, ids = Object.keys(info);
        const L = (k) => info[k].allIn ? `Apostar all-in (${num(info[k].b)} BB)` : `Apostar ${k === 'small' ? 'pequeno' : 'grande'} (${pct(info[k].f, 0)}: ${num(info[k].b)} BB)`;
        const x = info[best] || info[ids.reduce((a, k) => evs[k] > evs[a] ? k : a)]; // a aposta escolhida ou, no check, a melhor das apostas
        steps.push(finalize({ ...head, subtype: river ? 'mao_river_bet' : 'mao_turn_bet', table: seatDefs(0, st),
          range: rangeOfList(spot.list, `Range com que o BB dá check no ${name}`, `Sua equity contra ele: ${pct(eq)}.`, [...hole, ...board]),
          question: `${story} No ${name}, o BB deu check. Qual a sua jogada?`,
          options: [{ id: 'check', label: 'Check' }].concat(ids.map(k => ({ id: k, label: L(k) }))),
          why: best === 'check' ? (Math.max(...ids.map(k => evs[k])) > 0 ? `Check: sua mão ganha ${pct(eq, 0)} das vezes no showdown, e quem paga uma aposta costuma ter mão melhor (você teria ${pct(x.eqC, 0)}).`
            : `Check: ele desistiria só ${pct(x.fe, 0)} das vezes, pouco para um blefe${river ? '' : '; com o check você vê o river de graça'}.`)
            : x.eqC >= 0.5 ? `Aposta por valor: mãos piores pagam, e você ganha ${pct(x.eqC, 0)} das vezes quando ele continua.`
              : `${river || (outsH < 4 && madeH === 'fraca') ? 'Blefe' : outsH >= 4 ? 'Semi-blefe' : 'Aposta de proteção'}: ele desiste ${pct(x.fe, 0)} das vezes${river ? '' : `, e você ainda tem ${pct(x.eqC, 0)} quando ele paga`}.`,
          explanation: `${handP} Contra o range com que o BB ${vtLow} dá check no ${name}, você ganha <b>${pct(eq)}</b>.</p>` +
            `<p>Check: ${river ? 'a mão vai para o showdown: ' : `você realiza ~${pct(real, 0)} da equity: ${num(real, 2)} × `}${pct(eq)} × ${num(P)} = <b>${sgn(evs.check)}</b>.</p>` +
            ids.map(k => { const o = info[k]; return `<p>${L(k)}: ele desiste ${pct(o.fe, 0)}; quando paga, você tem ${pct(o.eqC)}. EV ≈ ${pct(o.fe, 0)} × ${num(P)} + ${pct(1 - o.fe, 0)} × (${river || o.allIn ? '' : `${num(o.realC, 2)} × `}${pct(o.eqC)} × ${num(P + 2 * o.b)} − ${num(o.b)}) = <b>${sgn(evs[k])}</b>.</p>`; }).join('') +
            (spot.medium ? '<p class="small">Controle do pote: com mão média, quanto maior o pote, menos da equity você realiza no river (por isso o fator menor nas apostas).</p>' : '') + freqP +
            '<p class="small">Regra geral: aposte por valor se mãos piores pagam, blefe se mãos melhores desistem, e dê check com mão média, que só é paga por melhores.</p>',
        }));
        // às vezes a aposta leva o pote na hora
        if (best !== 'check' && !river && plan.end < x.fe * 0.5) return done('A mão terminou: o BB desistiu da sua aposta.');
        next = best === 'check' ? { paid: 0, range: spot.list, line: 'probe', story: `No ${name}, os dois deram check.` }
          : { paid: x.b, range: x.cont.map(c => ({ ...c, w: c.w * (c.m === 'forte' ? 0.6 : 1) })), line: 'lead', story: `No ${name}, você apostou ${num(x.b)} BB e o BB pagou.` };
      }
      st.pot = round1(st.pot + 2 * next.paid); st.hero -= next.paid; st.bb -= next.paid;
      ({ range, line, story } = next);
      if (!river && next.paid && Math.min(st.hero, st.bb) < 1) return done('A mão terminou: com o all-in pago, não há mais decisões.');
    }
    return done();
  }
  // o módulo devolve o primeiro passo; os próximos vão em 'next' (o app tira 'next' antes de salvar)
  function mao(format) {
    const steps = maoCompleta(format);
    steps[0].next = steps.slice(1);
    return steps[0];
  }

  // ======================= LEITURA DE RANGE =======================
  // O vilão abriu antes do flop, o herói pagou, e o vilão apostou em todas as ruas até agora.
  // O treino pede para ler o range dele (não só olhar a própria mão).
  const READ_CATS = [
    { id: 'forte', name: 'Dois pares ou melhor' },
    { id: 'top', name: 'Top pair ou overpair' },
    { id: 'mid', name: 'Par médio ou baixo' },
    { id: 'draw', name: 'Draws (sem par)' },
    { id: 'air', name: 'Nada (blefe)' },
  ];
  const READ_NAME = Object.fromEntries(READ_CATS.map(c => [c.id, c.name]));
  function readCat(cards, board) {
    const m = E.madeClass(cards, board);
    if (m === 'forte') return 'forte';
    if (m === 'overpair' || m === 'toppair') return 'top';
    if (m === 'midpair') return 'mid';
    if (board.length < 5 && E.drawOuts(cards, board).length >= 4) return 'draw';
    return 'air';
  }
  const ckey = (cards) => Math.min(cards[0], cards[1]) * 52 + Math.max(cards[0], cards[1]);
  // Range que aposta em todas as ruas: o peso de cada combo é o produto dos pesos de cada rua.
  // Quem já blefou numa rua continua o blefe na seguinte com esta frequência (draws que não entraram viram blefe).
  const BLUFF_CONTINUE = { tight: 0, regular: 0.45, agressivo: 0.7 };
  function barrelRange(vt, hole, board, pre, lastFrac = 0) {
    let w = null;
    for (let st = 3; st <= board.length; st++) {
      const b = board.slice(0, st);
      const R = rangesFor(vt, b, [...hole, ...board.slice(st)], pre, [], false, st === board.length ? lastFrac : 0);
      const m = new Map(R.bettor.map(c => [ckey(c.cards), c]));
      if (!w) { w = m; continue; }
      for (const [k, c] of w) {
        const x = m.get(k);
        let f = x ? x.w : 0;
        if (BLUFF_CONTINUE[vt] && readCat(c.cards, b) === 'air') f = Math.max(f, BLUFF_CONTINUE[vt]);
        if (f > 0) c.w *= f; else w.delete(k);
      }
    }
    return [...w.values()].filter(c => c.w > 0.001);
  }
  const BUCKETS = {
    air: { cuts: [0.1, 0.25, 0.4], labels: ['Menos de 10%', 'Entre 10% e 25%', 'Entre 25% e 40%', 'Mais de 40%'] },
    ahead: { cuts: [0.25, 0.5, 0.75], labels: ['Menos de 25%', 'Entre 25% e 50%', 'Entre 50% e 75%', 'Mais de 75%'] },
  };
  function bucketQuestion(kind, v) {
    const { cuts, labels } = BUCKETS[kind];
    const idx = cuts.filter(c => v >= c).length;
    const grades = {};
    labels.forEach((_, i) => {
      const d = Math.abs(i - idx);
      const border = i < idx ? cuts[i] : cuts[i - 1]; // divisa entre a faixa certa e esta
      grades['b' + i] = d === 0 ? 'best' : d === 1 ? (Math.abs(v - border) < 0.03 ? 'ok' : 'inacc') : 'blunder';
    });
    const near = Math.min(...cuts.map(c => Math.abs(v - c)));
    return { options: labels.map((l, i) => ({ id: 'b' + i, label: l })), grades, hard: clamp(1 - near / 0.1, 0, 1) };
  }
  function rangeGridHtml(classes) {
    const R = E.RANKS;
    let h = '<div class="rgrid read" aria-label="Grade do range que aposta">';
    for (let i = 12; i >= 0; i--) for (let j = 12; j >= 0; j--) {
      const cls = i === j ? R[i] + R[j] : i > j ? R[i] + R[j] + 's' : R[j] + R[i] + 'o';
      const c = classes[cls];
      h += c && c.avg > 0.02 ? `<span class="k-${c.top}" style="--w:${Math.max(0.25, Math.min(1, c.avg)).toFixed(2)}" title="${cls}: ${READ_NAME[c.top]}">${cls}</span>` : `<span>${cls}</span>`;
    }
    return h + '</div>';
  }
  // Parte de blefe no range que aposta, medida por tipo de jogador e rua: o tight nunca blefa, o regular fica
  // quase sempre abaixo de 15% e o agressivo passa de 40% em alguns boards de flop e de river.
  const BLUFF_PLANS = {
    b0: [['tight', 3], ['tight', 4], ['tight', 5], ['regular', 3], ['regular', 4], ['regular', 4], ['regular', 5], ['regular', 5], ['agressivo', 4], ['agressivo', 4], ['agressivo', 5]],
    b1: [['regular', 3], ['regular', 5], ['agressivo', 3], ['agressivo', 4], ['agressivo', 5]],
    b2: [['agressivo', 3], ['agressivo', 3], ['agressivo', 5], ['agressivo', 4]],
    b3: [['agressivo', 3], ['agressivo', 5]],
  };
  function leitura(format, opts = {}) {
    if (!opts.noCombos && (SUB ? SUB === 'combos' : Math.random() < 0.15)) return combosQuestion(format);
    // "Quanto é blefe": sorteia o tipo de jogador e a rua em que a faixa pedida costuma acontecer
    const plan = SUB === 'read_bluff' && WANT ? pick(BLUFF_PLANS[WANT]) : null;
    const street = SUB === 'read_ahead' ? 5 : plan ? plan[1] : pick([3, 3, 4, 4, 5, 5]);
    const n = pick([9, 9, 8, 6, 6, 6]);
    const pos = POSITIONS[n];
    const vIdx = rand(n - 2); // quem abriu: qualquer um antes do SB
    const opener = pos[vIdx];
    const heroPos = pick(pos.slice(vIdx + 1));
    const behind = rfiKey(n, opener);
    const preStr = openRangeFor(format, n, opener);
    const pre = rng(preStr);
    const callSet = rng(heroPos === 'BB' ? BB_FLAT : COLD_CALL);
    const hole = E.cardsForClass(pick(E.ALL_CLASSES.filter(c => callSet.has(c))));
    const board = shuffle(E.deck(hole)).slice(0, street);
    const vt = plan ? plan[0] : pick(Object.keys(VILLAIN_TYPES));
    const betFrac = pick([0.5, 0.66, 0.75]);
    const combos = barrelRange(vt, hole, board, pre, betFrac);
    // partes do range
    const share = { forte: 0, top: 0, mid: 0, draw: 0, air: 0 };
    const classes = {};
    let total = 0;
    for (const c of combos) {
      const k = readCat(c.cards, board);
      c.cat = k; share[k] += c.w; total += c.w;
      const cls = E.handClass(c.cards[0], c.cards[1]);
      const o = classes[cls] || (classes[cls] = { w: 0, by: {} });
      o.w += c.w; o.by[k] = (o.by[k] || 0) + c.w;
    }
    for (const k in share) share[k] = total ? share[k] / total : 0;
    // peso médio de cada classe (combos vivos), para a grade e para a pergunta "qual mão ele não tem"
    const live = {};
    for (const cards of E.allCombos([...hole, ...board])) { const cls = E.handClass(cards[0], cards[1]); live[cls] = (live[cls] || 0) + 1; }
    for (const cls in classes) { const o = classes[cls]; o.avg = o.w / live[cls]; o.top = Object.entries(o.by).sort((a, b) => b[1] - a[1])[0][0]; }

    const streetName = { 3: 'Flop', 4: 'Turn', 5: 'River' }[street];
    const streetsBet = ['flop', 'turn', 'river'].slice(0, street - 2);
    const noList = streetsBet.map(x => 'no ' + x);
    const lineTxt = `abriu do ${opener}, apostou ${noList.length > 1 ? noList.slice(0, -1).join(', ') + ' e ' + noList[noList.length - 1] : noList[0]}`;
    // pote: open pago (mesmo tamanho de open do resto do app), e apostas de ~2/3 do pote pagas nas ruas anteriores
    const open = openSizeFor(format, n, opener);
    let pot = 2 * open + (heroPos === 'BB' ? 0.5 : heroPos === 'SB' ? 1 : 1.5) + (format === 'tournament' ? 1 : 0);
    for (let st = 3; st < street; st++) pot += 2 * round1(pot * 0.66);
    pot = round1(pot);
    const bet = round1(pot * betFrac);
    const stackBase = format === 'cash' ? 100 : Math.max(pick([30, 40, 50]), SO ? round1(pot / 2 + bet + 8) : 0);
    const defs = {};
    pos.forEach(p => { defs[p] = { state: 'folded', stack: format === 'cash' ? undefined : stackBase * (0.6 + Math.random()) }; });
    defs[opener] = { state: 'villain', bet, stack: Math.max(5, stackBase - pot / 2 - bet) };
    defs[heroPos] = { state: 'hero', stack: Math.max(5, stackBase - pot / 2) };
    const table = makeTable(n, defs, pot);

    // tipo de pergunta
    const kinds = ['maior', 'maior', 'maior', 'air', 'air', 'mao'];
    if (street === 5) kinds.push('ahead', 'ahead', 'ahead');
    let kind = { read_main: 'maior', read_bluff: 'air', read_ahead: 'ahead', read_hand: 'mao' }[SUB] || pick(kinds);
    if (!SUB && kind === 'air' && street < 5 && share.air < 0.02 && Math.random() < 0.6) kind = 'maior';
    const sorted = READ_CATS.map(c => ({ ...c, v: share[c.id] })).sort((a, b) => b.v - a.v);
    let q = {}, why = '';
    if (kind === 'maior') {
      const max = sorted[0].v;
      const grades = {};
      READ_CATS.forEach(c => { const v = share[c.id]; grades[c.id] = v >= max - 1e-9 ? 'best' : v >= max - 0.04 ? 'ok' : v >= max - 0.12 ? 'inacc' : 'blunder'; });
      const cats = READ_CATS.filter(c => street < 5 || c.id !== 'draw'); // no river não existe mais draw
      cats.forEach(c => { if (!(c.id in grades)) grades[c.id] = 'blunder'; });
      Object.keys(grades).forEach(k => { if (!cats.some(c => c.id === k)) delete grades[k]; });
      q = { subtype: 'read_main', question: `Qual grupo de mãos é a maior parte do range dele aqui?`,
        options: cats.map(c => ({ id: c.id, label: c.name })), grades, hard: clamp(1 - (sorted[0].v - sorted[1].v) / 0.3, 0, 1) };
      why = `A maior parte do range que aposta é <b>${sorted[0].name.toLowerCase()}</b> (${pct(sorted[0].v, 0)}), seguida de ${sorted[1].name.toLowerCase()} (${pct(sorted[1].v, 0)}).`;
    } else if (kind === 'air') {
      q = { subtype: 'read_bluff', question: street === 5 ? 'Que parte do range dele é blefe (sem par no river)?' : 'Que parte do range dele é blefe puro (sem par e sem draw)?', ...bucketQuestion('air', share.air) };
      // draw que ainda pode completar não é blefe puro, mas também não é mão pronta: os dois números aparecem
      const semi = street < 5 && share.draw >= 0.02 ? `, e mais ${pct(share.draw, 0)} são draws (semiblefe)` : '';
      const tipo = VILLAIN_TYPES[vt].name.split(' (')[0].toLowerCase(), tudo = share.air + (street < 5 ? share.draw : 0);
      why = `Blefe puro é ${pct(share.air, 0)} do range${semi}: um vilão ${tipo} ${share.air >= 0.25 ? 'blefa bastante aqui' : tudo >= 0.25 ? 'aposta bastante sem mão pronta aqui, quase sempre com draw' : tudo < 0.1 ? 'quase não blefa nessa linha' : 'blefa pouco aqui'}.`;
    } else if (kind === 'ahead') {
      const hs = E.evaluate([...hole, ...board]);
      let win = 0;
      for (const c of combos) { const v = E.evaluate([...c.cards, ...board]); win += c.w * (hs > v ? 1 : hs === v ? 0.5 : 0); }
      const ahead = total ? win / total : 0;
      q = { subtype: 'read_ahead', question: 'Contra o range que aposta, de que parte você ganha no showdown?', ...bucketQuestion('ahead', ahead), aheadV: ahead };
      const need = bet / (pot + 2 * bet);
      why = `Sua mão ganha de ${pct(ahead, 0)} do range que aposta. Para pagar você precisa de ${pct(need, 0)}, então o call ${ahead >= need ? 'é lucrativo' : 'perde dinheiro'}.`;
    } else {
      const has = Object.keys(classes).filter(c => classes[c].avg >= 0.5);
      const outPre = E.ALL_CLASSES.filter(c => live[c] && !pre.has(c) && !classes[c]);
      const folded = E.ALL_CLASSES.filter(c => live[c] && pre.has(c) && !(classes[c] && classes[c].avg > 0.03));
      const useFolded = folded.length && (LEVEL >= 3 || !outPre.length) ? Math.random() < lv([0.1, 0.3, 0.7, 0.85, 1]) || !outPre.length : false;
      // mãos fora do range pré-flop mas "jogáveis" (com carta alta ou conectadas) confundem mais que lixo
      const outNice = outPre.filter(c => isBorder(c, pre));
      const never = useFolded ? pick(folded) : pick(LEVEL >= 3 && outNice.length ? outNice : outPre);
      if (has.length < 3 || !never) { if (SUB) throw new NoCombos('poucas mãos'); return leitura(format); }
      const picks = shuffle(has).slice(0, 3);
      const opts = shuffle([never, ...picks]);
      const grades = {}; opts.forEach(c => { grades[c] = c === never ? 'best' : 'blunder'; });
      q = { subtype: 'read_hand', question: 'Qual destas mãos ele quase nunca tem nesta linha?', options: opts.map(c => ({ id: c, label: c })), grades, hard: clamp((useFolded ? 0.8 : outNice.includes(never) ? 0.5 : 0.2) + (Math.random() - 0.5) * 0.3, 0, 1) };
      why = useFolded ? `${never} está no range de open do ${opener}, mas com ela um vilão ${VILLAIN_TYPES[vt].name.split(' (')[0].toLowerCase()} não apostaria ${streetsBet.length > 1 ? 'todas as ruas' : 'aqui'}: daria check ou desistiria.`
        : `${never} fica fora do range de open do ${opener} (~${num(E.rangePercent(pre), 0)}% das mãos): ele desistiria antes do flop.`;
    }
    const bar = `<div class="rbar" aria-hidden="true">${READ_CATS.filter(c => share[c.id] > 0.005).map(c => `<i class="k-${c.id}" style="width:${(share[c.id] * 100).toFixed(1)}%"></i>`).join('')}</div>` +
      `<ul class="rlegend">${sorted.map(c => `<li><i class="k-${c.id}"></i>${c.name} <b>${pct(c.v, 0)}</b></li>`).join('')}</ul>`;
    return finalize({
      module: 'leitura', format, subtype: q.subtype, title: streetName, hero: hole, board, table,
      notes: [{ label: 'Vilão', value: VILLAIN_TYPES[vt].name.split(' (')[0] }, { label: 'Linha', value: lineTxt }],
      question: q.question, options: q.options, grades: q.grades, hard: q.hard, why,
      explanation: `<p><b>1. Antes do flop:</b> o ${opener} abriu, então começa com ~${num(E.rangePercent(pre), 0)}% das mãos.</p>` +
        `<p><b>2. Cada aposta filtra:</b> um vilão ${VILLAIN_TYPES[vt].name.split(' (')[0].toLowerCase()} aposta com ${VILLAIN_TYPES[vt].desc}. ${streetsBet.length > 1 ? `Ele apostou ${streetsBet.length} vezes, e a cada rua as mãos fracas saem do range.` : ''}</p>` +
        `<p><b>3. O que sobra</b> (flop ${E.textureOf(board).label}):</p>${bar}${rangeGridHtml(classes)}` +
        `<p class="small">Cores da grade: a parte mais comum de cada mão. Quanto mais forte a cor, mais combos dela apostam.</p>`,
    });
  }

  // ======================= SPR (stack-to-pot ratio) =======================
  // SPR = stack efetivo que sobra ÷ pote no flop. Diz quanto "espaço" ainda há para apostar:
  // SPR baixo → pouca coisa já basta para ir all-in; SPR alto → só mãos muito fortes querem colocar tudo.
  // Linhas pré-flop que levam ao flop (tudo em BB). dead = blinds de quem desistiu; ante = BB ante do torneio.
  function sprLine(format) {
    const tour = format === 'tournament';
    const n = pick([9, 9, 8, 7, 6, 6, 5]);
    const P = POSITIONS[n];
    const S = tour ? pick([15, 20, 25, 30, 35, 40, 50, 60]) : pick([40, 60, 80, 100, 100, 100, 150, 200]);
    const ante = tour ? 1 : 0;
    const openOf = (pos) => openSizeFor(format, n, pos);
    const kinds = ['srp_bb', 'srp_bb', 'srp_ip', 'multi'];
    if (S >= 25) kinds.push('3bet', '3bet'); // com menos que isso, o 3-bet costuma ser all-in
    if (S >= 40) kinds.push('4bet');
    const kind = pick(kinds);
    const early = P.filter(p => !['BTN', 'SB', 'BB'].includes(p));
    let opener, others, invest, pot, desc;
    if (kind === 'srp_bb') {
      opener = pick(P.filter(p => p !== 'BB' && p !== 'SB'));
      const o = openOf(opener); others = ['BB']; invest = o;
      pot = 2 * o + 0.5 + ante;
      desc = `${opener} abriu para ${num(o)} BB e o BB pagou`;
    } else if (kind === 'srp_ip') {
      opener = pick(early); const o = openOf(opener); others = ['BTN']; invest = o;
      pot = 2 * o + 1.5 + ante;
      desc = `${opener} abriu para ${num(o)} BB e o BTN pagou`;
    } else if (kind === 'multi') {
      opener = pick(early); const o = openOf(opener); others = ['BTN', 'BB']; invest = o;
      pot = 3 * o + 0.5 + ante;
      desc = `${opener} abriu para ${num(o)} BB, o BTN e o BB pagaram`;
    } else {
      opener = pick(early); const o = openOf(opener);
      const tb = pick(['BTN', 'BTN', 'SB', 'BB']);
      const ip = tb === 'BTN';
      const x = round1(o * (ip ? 3 : 4) * (tour ? 0.85 : 1));
      const dead = tb === 'BTN' ? 1.5 : tb === 'SB' ? 1 : 0.5;
      others = [tb];
      if (kind === '3bet') { invest = x; pot = 2 * x + dead + ante; desc = `${opener} abriu para ${num(o)} BB, o ${tb} deu 3-bet para ${num(x)} BB e o ${opener} pagou`; }
      else { const f = round1(x * 2.3); invest = f; pot = 2 * f + dead + ante; desc = `${opener} abriu para ${num(o)} BB, o ${tb} deu 3-bet para ${num(x)} BB, o ${opener} deu 4-bet para ${num(f)} BB e o ${tb} pagou`; }
    }
    pot = round1(pot);
    const players = [opener, ...others];
    // o BB paga o ante do próprio stack: quando ele está na mão, é o menor stack
    const anteBB = ante && players.includes('BB') ? ante : 0;
    const eff = round1(S - invest - anteBB);
    const order = postflopOrder(n);
    players.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const hero = pick(players);
    return { n, S, ante, kind, pot, eff, spr: eff / pot, players, hero, desc, invest, anteBB, potParts: potPartsOf(kind, invest, pot, ante) };
  }
  function potPartsOf(kind, invest, pot, ante) {
    const k = kind === 'multi' ? 3 : 2;
    const rest = round1(pot - k * invest - ante);
    return `${k} × ${num(invest)}${rest > 0 ? ` + ${num(rest)} dos blinds` : ''}${ante ? ` + ${num(ante)} de ante` : ''}`;
  }
  // Mesa do flop: quem já agiu dá check; o herói fala na vez dele.
  function sprTable(L, opts = {}) {
    const defs = {};
    const order = postflopOrder(L.n);
    const hi = order.indexOf(L.hero);
    POSITIONS[L.n].forEach(p => { defs[p] = { state: 'folded', stack: opts.iguais ? L.S - (p === 'SB' ? 0.5 : p === 'BB' ? 1 + L.ante : 0) : L.S * (0.6 + Math.random() * 1.2) }; });
    // quem não pagou o ante tem 1 BB a mais que o BB
    const extra = (p) => L.anteBB && p !== 'BB' ? L.anteBB : 0;
    L.players.forEach(p => {
      if (p === L.hero) defs[p] = { state: 'hero', bet: 0, stack: L.eff + extra(p) };
      else if (opts.shover === p) defs[p] = { state: 'villain', bet: L.eff, stack: 0, allIn: true };
      else if (opts.iguais) defs[p] = { state: order.indexOf(p) < hi ? 'villain' : 'waiting', bet: 0, stack: L.eff + extra(p) };
      else defs[p] = { state: order.indexOf(p) < hi ? 'villain' : 'waiting', bet: 0, stack: L.eff + extra(p) + (Math.random() < 0.5 ? round1(Math.random() * L.S * 0.5) : 0) };
    });
    return makeTable(L.n, defs, L.pot);
  }
  function unpairedFlop(twoTone) {
    for (;;) {
      const f = E.deal(3);
      const r = f.map(E.rankOf);
      if (new Set(r).size < 3) continue;
      const suits = f.map(E.suitOf), maxS = Math.max(...[0, 1, 2, 3].map(s => suits.filter(x => x === s).length));
      if (twoTone ? maxS !== 2 : maxS === 3) continue;
      return f.sort((a, b) => b - a);
    }
  }
  // Mãos do treino de comprometimento. yes = até que SPR colocar tudo é bom; border = zona do "depende".
  // Regra prática (Miller, Professional No-Limit Hold'em): quanto maior o SPR, mais forte precisa ser a mão.
  const SPR_HANDS = {
    set: { name: 'trinca (set)', short: 'trinca', yes: 99, border: 99, cat: 3 },
    twopair: { name: 'dois pares', short: 'dois pares', yes: 10, border: 15, cat: 2 },
    overpair: { name: 'overpair (par na mão maior que a mesa)', short: 'overpair', yes: 5, border: 8, cat: 1 },
    tptk: { name: 'top pair com kicker forte', short: 'top pair com kicker forte', yes: 4, border: 6, cat: 1 },
    tpweak: { name: 'top pair com kicker fraco', short: 'top pair com kicker fraco', yes: 2, border: 3.5, cat: 1 },
    midpair: { name: 'par do meio', short: 'par do meio', yes: 1, border: 2, cat: 1 },
    nfd: { name: 'draw de flush com ás (nut flush draw)', short: 'draw de flush com ás', yes: 3, border: 5, cat: 0 },
  };
  // As faixas de SPR (baixo < 4, médio 4 a 10, alto > 10) descritas a partir da mesma tabela que corrige
  // o treino, para o texto nunca contradizer a nota.
  function sprZoneRows() {
    const H = SPR_HANDS, n0 = (x) => num(x, x % 1 ? 1 : 0);
    const lim = (k) => H[k].yes >= 99 ? 'qualquer SPR' : `até ~${n0(H[k].yes)} (depende até ~${n0(H[k].border)})`;
    return {
      low: `${H.tptk.short[0].toUpperCase() + H.tptk.short.slice(1)} (até ~${n0(H.tptk.yes)}), overpair e draw de flush com ás (até ~${n0(H.nfd.yes)}) já bastam para ir all-in.`,
      mid: `Overpair vai all-in até ~${n0(H.overpair.yes)} e fica no "depende" até ~${n0(H.overpair.border)}; top pair vira mão de controle de pote. Dois pares ou mais para colocar tudo.`,
      high: `Só trinca, sequência ou flush querem o all-in sempre. Dois pares fica no "depende" até ~${n0(H.twopair.border)}; um par vira mão de pote pequeno.`,
      limits: Object.keys(H).map(k => `${H[k].short}: ${lim(k)}`).join('; ') + '.',
    };
  }
  function buildSprHand(kind) {
    const card = (r, notSuits) => { const s = shuffle([0, 1, 2, 3]).find(x => !notSuits.includes(x)); return r * 4 + s; };
    for (let t = 0; t < 300; t++) {
      const flop = unpairedFlop(kind === 'nfd');
      const br = flop.map(E.rankOf);
      const used = (r) => flop.filter(c => E.rankOf(c) === r).map(E.suitOf);
      const free = (lo, hi) => { const a = []; for (let r = lo; r <= hi; r++) if (!br.includes(r)) a.push(r); return a; };
      let hole = null;
      if (kind === 'set') { const r = pick(br); const s = shuffle([0, 1, 2, 3].filter(x => !used(r).includes(x))).slice(0, 2); hole = s.map(x => r * 4 + x); }
      else if (kind === 'overpair') { if (br[0] >= 12) continue; const r = pick(free(br[0] + 1, 12)); const s = shuffle([0, 1, 2, 3]).slice(0, 2); hole = s.map(x => r * 4 + x); }
      else if (kind === 'twopair') { const r2 = pick([br[1], br[2]]); hole = [card(br[0], used(br[0])), card(r2, used(r2))]; }
      else if (kind === 'tptk') { const ks = free(10, 12).filter(r => r !== br[0]); if (!ks.length) continue; hole = [card(br[0], used(br[0])), card(pick(ks), [])]; }
      else if (kind === 'tpweak') { const ks = free(0, Math.min(6, br[0] - 1)); if (!ks.length || br[0] < 8) continue; hole = [card(br[0], used(br[0])), card(pick(ks), [])]; }
      else if (kind === 'midpair') { const ks = free(0, br[0] - 1); if (!ks.length) continue; hole = [card(br[1], used(br[1])), card(pick(ks), [])]; }
      else if (kind === 'nfd') {
        const fs = [0, 1, 2, 3].find(s => flop.filter(c => E.suitOf(c) === s).length === 2);
        if (br.includes(12)) continue;
        const ks = free(0, 11); if (!ks.length) continue;
        hole = [12 * 4 + fs, pick(ks) * 4 + fs];
      }
      if (!hole || hole[0] === hole[1] || hole.some(c => flop.includes(c))) continue;
      if (E.category(E.evaluate([...hole, ...flop])) !== SPR_HANDS[kind].cat) continue;
      if (kind === 'nfd' && E.drawOuts(hole, flop).length < 9) continue;
      // par com draw forte vale bem mais que o par sozinho: a regra do treino não serve para ele
      if (['overpair', 'tptk', 'tpweak', 'midpair'].includes(kind) && E.drawOuts(hole, flop).length >= 8) continue;
      return { hole, flop };
    }
    return null;
  }
  // perto de 4 e de 10, duas casas: 3,97 é baixo e 4,05 é médio, e os dois viravam "4"
  const sprTxt = (s) => num(s, Math.abs(s - 4) < 0.06 || Math.abs(s - 10) < 0.06 ? 2 : 1);
  const sprZone = (s) => s < 4 ? 'baixo' : s <= 10 ? 'médio' : 'alto';
  const SPR_Z = sprZoneRows();
  const SPR_ZONES = `<p class="small">Faixas usadas no treino: SPR <b>baixo</b> (menos de 4): ${SPR_Z.low} <b>Médio</b> (4 a 10): ${SPR_Z.mid} <b>Alto</b> (mais de 10): ${SPR_Z.high}</p>`;

  function sprCalc(format) {
    const L = sprLine(format);
    const flop = unpairedFlop(Math.random() < 0.5);
    const hole = E.deal(2, flop);
    const s = L.spr;
    const no = numericOptions(s, v => num(v, 1), Math.max(0.3, s * 0.22), [0.2, Infinity]);
    return finalize({
      module: 'spr', format, subtype: 'spr_calc', title: 'Flop', hero: hole, board: flop, table: sprTable(L, { iguais: true }),
      notes: [{ label: 'Stack inicial', value: `${L.S} BB` }],
      question: `${L.desc}. Todos começaram com ${L.S} BB${L.anteBB ? ', e o BB pagou 1 BB de ante' : ''}. Qual é o SPR no flop?`, ...no,
      why: `SPR = stack que sobra ÷ pote = ${num(L.eff)} ÷ ${num(L.pot)} = ${sprTxt(s)} (${sprZone(s)}).`,
      explanation: teach([
        `<b>Pote no flop</b>: ${L.potParts} = <b>${num(L.pot)} BB</b>.`,
        `<b>Stack efetivo que sobra</b>: ${L.S} − ${num(L.invest)}${L.anteBB ? ` − ${num(L.anteBB)} do ante, que o BB pagou` : ''} = <b>${num(L.eff)} BB</b> (o menor stack entre quem está na mão; todos começaram com ${L.S}).`,
        `<b>SPR</b> = ${num(L.eff)} ÷ ${num(L.pot)} = <b>${sprTxt(s)}</b>: SPR ${sprZone(s)}.`,
      ]) + plainP(`o SPR diz quantos "potes" ainda cabem no seu stack. Com SPR ${num(s, 1)}, ${s < 4 ? 'duas apostas já colocam todo mundo all-in: você está praticamente comprometido com qualquer mão boa.' : s <= 10 ? 'ainda cabem algumas apostas: pense bem antes de colocar tudo só com um par.' : 'há muito espaço para apostar: um par sozinho raramente vale o stack inteiro.'}`) +
        `<p class="small">Pote de 3-bet tem SPR bem menor que pote simples, e 4-bet menor ainda. Por isso o tamanho do pote pré-flop já define como a mão vai ser jogada.</p>` + SPR_ZONES,
    });
  }

  function sprNeed(format) {
    let L = sprLine(format);
    // SPR alto dá sempre 45% a 48% (all-in que quase ninguém daria): sorteia até ter conta de verdade
    for (let i = 0; i < 40 && L.spr > 3.5; i++) L = sprLine(format);
    const vill = pick(L.players.filter(p => p !== L.hero)), fora = L.players.filter(p => p !== L.hero && p !== vill);
    L.players = [L.hero, vill];
    const flop = unpairedFlop(Math.random() < 0.5);
    const hole = E.deal(2, flop);
    const s = L.spr, need = s / (1 + 2 * s), finalPot = L.pot + 2 * L.eff;
    const no = numericOptions(need, v => pct(v, 0), 0.04, [0.05, 0.5]);
    return finalize({
      module: 'spr', format, subtype: 'spr_need', title: 'Flop', hero: hole, board: flop, table: sprTable(L, { shover: vill }),
      notes: [{ label: 'SPR', value: num(s, 1) }],
      question: `${L.desc}. No flop o ${vill} foi all-in (${num(L.eff)} BB num pote de ${num(L.pot)} BB, SPR ${num(s, 1)})${fora.length ? ` e o ${fora[0]} desistiu` : ''}. Quanto de equity você precisa para pagar?`, ...no,
      why: `Você paga ${num(L.eff)} para disputar ${num(finalPot)}: ${num(L.eff)} ÷ ${num(finalPot)} = ${pct(need)}. Atalho: SPR ÷ (1 + 2 × SPR).`,
      explanation: teach([
        `<b>O que você paga</b>: o all-in inteiro, <b>${num(L.eff)} BB</b>.`,
        `<b>Pote final</b>: pote ${num(L.pot)} + all-in dele ${num(L.eff)} + seu call ${num(L.eff)} = <b>${num(finalPot)} BB</b>.`,
        `<b>Equity necessária</b> = ${num(L.eff)} ÷ ${num(finalPot)} = <b>${pct(need)}</b>.`,
        `Atalho com o SPR: SPR ÷ (1 + 2 × SPR) = ${num(s, 2)} ÷ ${num(1 + 2 * s, 2)} = ${pct(need)}.`,
      ]) + plainP(`você precisa ganhar pelo menos <b>${oneIn(need)}</b>. Quanto maior o SPR, mais perto de 50% fica essa conta (SPR 1 → 33%, SPR 3 → 43%, SPR 10 → 48%), e mais forte o all-in costuma ser: SPR alto pede mão forte.`) + SPR_ZONES,
    });
  }

  const SPR_WEIGHT = { set: 1, twopair: 1, overpair: 1.5, tptk: 2, tpweak: 1.5, midpair: 1, nfd: 1.5 };
  function sprGrade(kind, s) {
    const H = SPR_HANDS[kind];
    const ans = s <= H.yes ? 'yes' : s <= H.border ? 'border' : 'no';
    // dificuldade: quanto mais perto do limite da mão, mais apertada a decisão
    const nearHard = (thr) => clamp(1 - Math.abs(Math.log(s / thr)) / Math.log(4), 0.05, 0.85);
    if (ans === 'yes') return { ans, grades: { yes: 'best', no: s > H.yes * 0.7 ? 'inacc' : 'blunder' }, hard: H.yes >= 99 ? 0.05 : nearHard(H.yes) };
    if (ans === 'no') return { ans, grades: { no: 'best', yes: s < H.border * 1.4 ? 'inacc' : 'blunder' }, hard: nearHard(H.border) };
    const lean = s <= (H.yes + H.border) / 2 ? 'yes' : 'no';
    return { ans, grades: lean === 'yes' ? { yes: 'best', no: 'ok' } : { no: 'best', yes: 'ok' }, hard: 0.92 };
  }
  function sprCommit(format) {
    // sorteia alguns spots e fica com o mais perto da dificuldade do nível, com sim/não equilibrados
    const target = LEVEL_TARGET[clamp(LEVEL, 1, 5) - 1], wantYes = wants('yes');
    const kinds = Object.keys(SPR_WEIGHT).flatMap(k => Array(Math.round(SPR_WEIGHT[k] * 2)).fill(k));
    let best = null;
    for (let t = 0; t < 40; t++) {
      const L = sprLine(format), kind = pick(kinds), G = sprGrade(kind, L.spr);
      // na zona do "depende" as duas respostas valem: só entra se não achar outro spot (no nível 5 era quase
      // sempre ela, e qualquer resposta contava como certa)
      const d = Math.abs(G.hard - target) + (G.ans === 'border' ? 0.45 : (G.ans === 'yes') === wantYes ? 0 : 0.5);
      if (!best || d < best.d) best = { L, kind, G, d };
    }
    let h = null;
    for (let t = 0; t < 5 && !h; t++) h = buildSprHand(best.kind);
    if (!h) { best.kind = 'tptk'; best.G = sprGrade('tptk', best.L.spr); h = buildSprHand('tptk'); }
    const { L, kind } = best, { ans, grades, hard } = best.G;
    const s = L.spr, H = SPR_HANDS[kind];
    const need = s / (1 + 2 * s);
    const handTxt = H.name;
    const verdict = ans === 'yes' ? `Com SPR ${num(s, 1)} e ${handTxt}, <b>sim</b>: você está comprometido. Se o dinheiro entrar, ótimo.`
      : ans === 'no' ? `Com SPR ${num(s, 1)}, ${handTxt} <b>não</b> vale o stack inteiro. Jogue para controlar o pote: aposte ou pague pequeno, e desista contra muita ação.`
      : `SPR ${num(s, 1)} com ${handTxt} é a zona do "depende": ${grades.yes === 'best' ? 'colocar tudo é um pouco melhor' : 'controlar o pote é um pouco melhor'}, e as duas respostas valem.`;
    const limit = H.yes >= 99 ? 'qualquer SPR' : `SPR até ~${num(H.yes, H.yes % 1 ? 1 : 0)} (zona do "depende" até ~${num(H.border, H.border % 1 ? 1 : 0)})`;
    return finalize({
      module: 'spr', format, subtype: 'spr_commit', title: 'Flop', hero: h.hole, board: h.flop, table: sprTable(L),
      notes: [{ label: 'Pote', value: `${num(L.pot)} BB` }, { label: 'Stack efetivo', value: `${num(L.eff)} BB` }],
      question: `${L.desc}. SPR no flop: ${num(s, 1)}. Você tem ${handTxt}. Aceita colocar todas as fichas nesta mão?`,
      options: [{ id: 'no', label: 'Não: controlar o pote' }, { id: 'yes', label: 'Sim: estou comprometido' }],
      grades, hard,
      why: `${handTxt[0].toUpperCase() + handTxt.slice(1)} aceita o all-in com ${limit}. Aqui o SPR é ${num(s, 1)}.`,
      explanation: teach([
        `<b>Calcule o SPR</b>: ${num(L.eff)} ÷ ${num(L.pot)} = <b>${sprTxt(s)}</b> (SPR ${sprZone(s)}).`,
        `<b>Classifique a mão</b>: ${handTxt}.`,
        `<b>Compare com a regra</b>: ${handTxt} quer o all-in com ${limit}.`,
        verdict,
      ]) + plainP(`com SPR baixo o pote já é grande perto do seu stack: se você paga um all-in, só precisa de ${pct(need)} de equity, e mãos como top pair ganham de muita coisa que o vilão coloca. Com SPR alto, o vilão só põe ${SO ? 'o stack inteiro' : '100 BB'} com mãos muito fortes, e um par vira um bluff-catcher caro.`) +
        `<p class="small">Regra prática (Ed Miller): quanto maior o SPR, mais forte precisa ser a mão para colocar tudo. Limites deste treino: ${SPR_Z.limits} Draws fortes gostam de SPR baixo, porque o all-in ganha pelo fold equity e pela equity.</p>` + SPR_ZONES,
    });
  }

  // ======================= ABRIR OU NÃO? (mesa de 2 a 9, blinds variados) =======================
  // Os valores aparecem em fichas ou dólares e o herói precisa converter para BB: a decisão depende do
  // tamanho da mesa, da posição, do stack em BB e de haver ante.
  const CASH_STAKES = [[0.01, 0.02], [0.05, 0.1], [0.1, 0.2], [0.25, 0.5], [0.5, 1], [1, 2], [2, 4], [5, 10], [10, 20], [25, 50]];
  // [sb, bb, ante (BB ante = 1 BB)]: começo sem ante, depois BB ante.
  const MTT_LEVELS = [[25, 50, 0], [50, 100, 0], [75, 150, 0], [100, 200, 200], [150, 300, 300], [200, 400, 400], [300, 600, 600], [500, 1000, 1000],
    [1000, 2000, 2000], [1500, 3000, 3000], [2500, 5000, 5000], [5000, 10000, 10000]];
  const fmtChips = (v, cur) => {
    if (cur === '$') return '$' + (v < 100 && Math.round(v * 100) % 100 ? v.toFixed(2).replace('.', ',') : Number(v.toFixed(0)).toLocaleString('pt-BR'));
    return Number(Math.round(v)).toLocaleString('pt-BR');
  };

  function abrir(format) {
    const n = pick([9, 9, 8, 7, 6, 5, 4, 3, 2]);
    const heroIdx = rand(n - 1);
    const pos = POSITIONS[n][heroIdx];
    const behind = n - 1 - heroIdx;
    const tour = format === 'tournament';
    let sb, bbv, anteV = 0, depth, cur = tour ? '' : '$';
    if (tour) {
      const L = pick(MTT_LEVELS.filter(l => !SUB || (SUB === 'abrir_cash') === !l[2]));
      [sb, bbv, anteV] = L;
      const short = SUB ? SUB === 'abrir_push' : Math.random() < 0.5;
      depth = !anteV ? pick([30, 40, 50, 60, 80, 100]) : short ? pick([5, 6, 8, 10, 12, 14, 15]) : pick([20, 25, 30, 35, 40, 50, 60]);
    } else {
      [sb, bbv] = pick(CASH_STAKES);
      depth = pick([40, 60, 100, 100, 100, 100, 150, 200]);
    }
    const anteBB = anteV ? 1 : 0;
    const c = (x) => fmtChips(x * bbv, cur);
    const stackStr = c(depth);
    const mode = tour && depth <= 15 ? 'push' : tour && anteV ? 'mtt' : 'cash';
    let rangeStr, set, cls, grades, evs, size, tol, optRaise, why, rule;
    if (mode === 'push') {
      const D = N.data[anteV ? 'bb' : 'none'][depth][behind];
      set = new Set(D.push);
      cls = pickHandForRange(set);
      evs = { fold: 0, raise: D.pushEV[N.classes.indexOf(cls)] }; tol = { ok: 0.05, inacc: 0.3 };
      optRaise = `All-in (${stackStr})`;
      rangeStr = D.push.join(', ');
      rule = `Com ${depth} BB ou menos, abrir é ir <b>all-in</b>: um raise pequeno compromete boa parte do stack e você não consegue desistir depois. Range de push de Nash: ~${num(D.pushPct, 0)}% das mãos.`;
    } else {
      const tbl = mode === 'mtt' ? MTT_RFI_BY_BEHIND : RFI_BY_BEHIND;
      rangeStr = tbl[rfiKey(n, pos)];
      set = rng(rangeStr);
      cls = pickHandForRange(set);
      grades = openGrades(cls, set).grades;
      size = openSizeFor(mode === 'mtt' ? 'tournament' : 'cash', n, pos, depth);
      optRaise = `Abrir (${c(size)})`;
      rangeStr = rangeStr.replace(/,/g, ', ');
      rule = mode === 'mtt'
        ? `Torneio com ${depth} BB e ante: open pequeno de ${num(size)} BB (${c(size)}). O ante deixa o pote maior, então as posições finais abrem mais. Range: ~${num(E.rangePercent(set), 0)}% das mãos.`
        : `${SO ? `Início do torneio: sem ante${depth >= 60 ? ' e com stack fundo' : ''}, há menos para roubar e o range fica um pouco mais apertado.` : tour ? `Sem ante${depth >= 60 ? ' e com stack fundo' : ''}, o torneio se joga quase como cash.` : 'Cash: o limite (os blinds) não muda o range, porque tudo se mede em BB.'} Open de ${num(size)} BB (${c(size)}). Range: ~${num(E.rangePercent(set), 0)}% das mãos.`;
    }
    const inRange = set.has(cls);
    const defs = preflopDefs(n, heroIdx, (p) => p === pos ? depth : depth * (mode === 'push' ? 1 + Math.random() * 0.8 : 0.5 + Math.random() * 1.3) + (p === 'BB' ? anteBB : 0));
    if (anteBB) defs.BB.stack -= anteBB;
    const table = makeTable(n, defs, anteBB);
    table.chips = { sb, bb: bbv, ante: anteV, cur };
    const blindsTxt = `${fmtChips(sb, cur)}/${fmtChips(bbv, cur)}${anteV ? ` (ante ${fmtChips(anteV, cur)})` : ''}`;
    const behindTxt = n === 2 ? 'heads-up, você está no SB (que também é o botão)' : `mesa de ${n}, você em ${POS_NAME[pos]} com <b>${behind}</b> jogador${behind > 1 ? 'es' : ''} atrás`;
    const showBB = LEVEL <= 2;
    why = `${nomeMao(cls)} ${inRange ? 'está' : 'não está'} no range de ${mode === 'push' ? 'all-in' : 'abertura'} de ${pos} com ${depth} BB${n === 2 ? ' (heads-up)' : ` e ${behind} atrás`}.`;
    const ex = {
      module: 'abrir', format, subtype: mode === 'push' ? 'abrir_push' : mode === 'mtt' ? 'abrir_mtt' : 'abrir_cash', title: 'Pré-flop',
      hero: E.cardsForClass(cls), board: [], table,
      notes: [{ label: 'Blinds', value: blindsTxt }, { label: 'Seu stack', value: showBB ? `${stackStr} (${depth} BB)` : stackStr }],
      question: `${foldedToYou(n, heroIdx)} Blinds ${blindsTxt}, você tem ${stackStr}. É para abrir?`,
      options: [{ id: 'fold', label: 'Desistir (fold)' }, { id: 'raise', label: optRaise }],
      why,
      explanation: teach([
        `<b>Converta o stack para BB</b>: ${stackStr} ÷ ${fmtChips(bbv, cur)} = <b>${depth} BB</b>.`,
        `<b>Conte quem fala depois</b>: ${behindTxt}.`,
        `<b>Escolha a ação</b>: ${rule}`,
        `<b>${cls}</b> ${inRange ? 'está' : 'não está'} no range${isEdge(cls, set) ? ' (fica na borda)' : ''} → <b>${inRange ? (mode === 'push' ? 'all-in' : 'abrir') : 'desistir'}</b>.`,
      ]) + `<p class="mono small">${rangeStr}</p>` +
        plainP(`o tamanho dos blinds só importa para converter as fichas em BB. ${mode === 'push' ? 'Com poucas fichas, o all-in rouba os blinds e o ante sem precisar ver flop.' : 'O que muda o range é quantos jogadores faltam falar, o stack em BB e o ante.'} Quanto menos gente atrás, mais mãos você pode abrir.`),
    };
    if (evs) Object.assign(ex, { evs, unit: 'BB', tol }); else ex.grades = grades;
    return finalize(ex);
  }

  const MODULES = {
    potodds: { name: 'Pot Odds', short: 'Preço x chance do draw', desc: 'Compare o preço da aposta com a chance do seu draw. No torneio, com ICM.' },
    preflop: { name: 'Pré-flop', short: 'Open, defesa, push/fold', desc: 'Open, tamanho e defesa do BB no cash; no torneio, push/fold, open com 20 a 40 BB e all-in contra open.' },
    postflop: { name: 'Pós-flop', short: 'Pagar, desistir e c-bet', desc: 'Pague ou desista contra o range do vilão, e c-bet por textura.' },
    ev: { name: 'EV', short: 'Calls, blefes, MDF e ICM', desc: 'Calcule EV de calls e blefes, MDF, e spots de ICM com bounty.' },
    acao: { name: 'Fold, Call ou Raise', short: 'A melhor das três ações', desc: 'Escolha a melhor das três ações, antes e depois do flop.' },
    mao: { name: 'Mão completa', short: 'Do pré-flop ao river', desc: 'Jogue uma mão inteira contra o BB, com uma decisão em cada rua.' },
    leitura: { name: 'Leitura de range', short: 'O que o vilão tem', desc: 'Leia o range do adversário pela posição, pelo tipo dele e pelas apostas, rua a rua.' },
    abrir: { name: 'Abrir ou não?', short: 'Mesas de 2 a 9, blinds variados', desc: 'Uma mão e a pergunta: abrir ou desistir? Mesas de 9 a 2 jogadores, blinds e stacks variados (fichas ou dólares).' },
    spr: { name: 'SPR', short: 'Stack ÷ pote no flop', desc: 'Calcule o SPR, o preço de um all-in pelo SPR e quando a sua mão está comprometida.' },
  };
  if (SO) {
    // no celular as jogadas têm sempre o nome dos botões: Desistir, Passar, Pagar, Aumentar e All-in
    Object.assign(MODULES.acao, { name: 'Pagar ou aumentar?', desc: 'Escolha a melhor das três: desistir, pagar ou aumentar, antes e depois do flop.' });
    MODULES.preflop.short = 'Abrir, defender e all-in'; MODULES.ev.short = 'Pagar, blefar, MDF e ICM';
    MODULES.potodds.desc = 'Compare o preço da aposta com a chance do seu draw. No all-in perto da premiação, com ICM.';
    MODULES.preflop.desc = 'Abrir com 20 a 40 BB, defender o BB, all-in contra quem abriu e all-in ou desistir com stack curto.';
    MODULES.postflop.desc = 'Pague ou desista contra o range do vilão, all-in com ICM e c-bet por textura.';
    MODULES.ev.desc = 'Calcule o EV de pagar e de blefar, MDF, e spots de ICM com bounty e satélite.';
    MODULES.abrir.desc = 'Uma mão e a pergunta: abrir ou desistir? Mesas de 9 a 2 jogadores, blinds e stacks variados, em fichas.';
  }
  // os dois nomes ficam sempre: quem usou o app antes tem respostas de cash guardadas
  const FORMATS = { cash: 'Cash game', tournament: 'Torneio' };
  const NASH_STACKS = N.stacks;

  // Quanto cada tipo de spot aparece em cada treino (peso). O tipo é sorteado antes da dificuldade: quando a
  // dificuldade escolhia entre tipos misturados, alguns sumiam em certos níveis e outros tomavam metade do treino.
  const SUB_MIX = {
    potodds: { cash: { call_fold: 65, required_equity: 35 }, tournament: { call_fold: 100 } },
    preflop: { cash: { rfi: 55, bb_defense: 30, open_size: 15 }, tournament: { mtt_open: 22, mtt_reshove: 22, nash_push: 24, nash_call: 16, nash_icm: 16 } },
    postflop: { cash: { call_vs_range: 30, call_multiway: 25, cbet: 16, cbet_oop: 8, cbet_multi: 7, bet_size: 14 }, tournament: { allin_call: 50, cbet: 18, cbet_oop: 9, cbet_multi: 8, bet_size: 15 } },
    ev: { cash: { ev_call: 20, ev_call_multiway: 16, ev_bluff: 22, bluff_breakeven: 18, mdf: 24 }, tournament: { icm_call: 48, icm_pko: 32, satellite: 20 } },
    acao: { cash: { post_vs_bet: 45, pre_vs_open: 20, sb_vs_open: 10, vs_3bet: 12, vs_4bet: 6, iso_limp: 7 }, tournament: { post_vs_bet: 45, pre_vs_open: 26, sb_vs_open: 12, vs_3bet: 17 } },
    leitura: { cash: { read_main: 28, read_bluff: 21, read_ahead: 18, read_hand: 18, combos: 15 }, tournament: { read_main: 28, read_bluff: 21, read_ahead: 18, read_hand: 18, combos: 15 } },
    spr: { cash: { spr_calc: 30, spr_need: 20, spr_commit: 50 }, tournament: { spr_calc: 30, spr_need: 20, spr_commit: 50 } },
    abrir: { cash: { abrir_cash: 100 }, tournament: { abrir_push: 38, abrir_mtt: 38, abrir_cash: 24 } },
  };
  // Só torneio: entram também os spots de conta e de pós-flop que valem igual nos dois formatos, com stacks e
  // potes de torneio. Ficam de fora os de cash com 100 BB (open sem ante, tamanho do open, contra 4-bet e limpers).
  if (SO) {
    SUB_MIX.potodds.tournament = { call_fold: 72, required_equity: 28 };
    SUB_MIX.preflop.tournament = { mtt_open: 20, bb_defense: 17, mtt_reshove: 18, nash_push: 20, nash_call: 12, nash_icm: 13 };
    SUB_MIX.postflop.tournament = { allin_call: 28, call_vs_range: 19, call_multiway: 10, cbet: 15, cbet_oop: 8, cbet_multi: 7, bet_size: 13 };
    SUB_MIX.ev.tournament = { icm_call: 24, icm_pko: 17, satellite: 12, ev_call: 11, ev_call_multiway: 5, ev_bluff: 10, bluff_breakeven: 9, mdf: 12 };
  }
  // Quanto cada resposta aparece como a melhor (peso). Quem responde sempre igual não pode ir bem.
  // As perguntas de conta não entram aqui: numericOptions sorteia o lugar da resposta certa.
  const even = (...ids) => Object.fromEntries(ids.map(i => [i, 1]));
  const ANSWER_MIX = {
    call_fold: even('fold', 'call'), rfi: even('fold', 'raise'), bb_defense: even('fold', 'call', 'raise'), open_size: { s0: 30, s1: 18, s2: 20, s3: 32 },
    mtt_open: even('fold', 'raise'), mtt_reshove: even('fold', 'push'), nash_push: even('fold', 'push'), nash_call: even('fold', 'call'), nash_icm: even('fold', 'push'),
    abrir_cash: even('fold', 'raise'), abrir_mtt: even('fold', 'raise'), abrir_push: even('fold', 'raise'),
    call_vs_range: even('fold', 'call'), call_multiway: even('fold', 'call'), allin_call: even('fold', 'call'),
    cbet: even('check', 'small', 'big'), cbet_oop: even('check', 'small', 'big'), cbet_multi: { check: 40, small: 30, big: 30 }, bet_size: { check: 30, s33: 25, s75: 15, s150: 30 },
    icm_call: even('fold', 'call'), icm_pko: even('fold', 'call'), satellite: { fold: 60, call: 40 }, // no satélite desistir é mesmo mais comum
    pre_vs_open: even('fold', 'call', 'raise'), sb_vs_open: { fold: 46, call: 8, raise: 46 }, // no SB o padrão é 3-bet ou fold
    vs_3bet: even('fold', 'call', 'raise'), vs_4bet: even('fold', 'call', 'raise'), iso_limp: { fold: 38, call: 17, raise: 45 }, post_vs_bet: even('fold', 'call', 'raise'),
    read_main: { forte: 22, top: 26, mid: 26, draw: 11, air: 15 }, read_bluff: { b0: 28, b1: 28, b2: 24, b3: 20 }, read_ahead: even('b0', 'b1', 'b2', 'b3'),
    spr_commit: even('yes', 'no'),
  };
  if (SO) ANSWER_MIX.bb_defense = { fold: 38, call: 40, raise: 22 }; // com o ante, o 3-bet do BB é quase só valor
  function weighted(mix) {
    const ks = Object.keys(mix);
    let x = Math.random() * ks.reduce((a, k) => a + mix[k], 0);
    for (const k of ks) { x -= mix[k]; if (x < 0) return k; }
    return ks[ks.length - 1];
  }
  const wantedAnswer = (sub) => ANSWER_MIX[sub] ? weighted(ANSWER_MIX[sub]) : null;

  // Gerador direto de cada tipo de spot: o treino dirigido e o ponto fraco não precisam sortear o módulo
  // inteiro até cair no tipo pedido (spots raros, como contra 4-bet, levavam dezenas de tentativas).
  const SUB_GEN = {
    rfi: () => rfi(), open_size: () => openSize(), bb_defense: (f) => f === 'cash' ? bbDefense() : bbDefenseMtt(), mtt_open: () => mttOpen(), mtt_reshove: () => mttReshove(),
    nash_push: () => pushFoldTournament(), nash_call: () => pushFoldTournament(), nash_icm: () => nashIcm(),
    pre_vs_open: (f) => acaoPreflop(f), sb_vs_open: (f) => acaoPreflop(f, { hero: 'SB' }), vs_3bet: (f) => vs3bet(f), vs_4bet: () => vs4bet(), iso_limp: () => isoLimp(),
    post_vs_bet: (f) => acaoPostflop(f), cbet: (f) => cbetExercise(f), cbet_oop: (f) => cbetExercise(f), cbet_multi: (f) => cbetExercise(f), bet_size: (f) => betSizeRiver(f),
    call_vs_range: (f) => postflopCash(f), call_multiway: (f) => postflopCash(f), allin_call: () => postflopTournament(),
    icm_call: () => evTournament(), icm_pko: () => evTournament(), satellite: () => satellite(), combos: (f) => combosQuestion(f),
    // no torneio, a maior parte dos draws é contra all-in; só no app de torneio entram também as apostas comuns
    call_fold: (f) => f === 'cash' || (SO && Math.random() < 0.4) ? potOddsCash(f) : potOddsTournament(), required_equity: (f) => potOddsCash(f),
    ev_call: (f) => evCash(f), ev_call_multiway: (f) => evCash(f), mdf: (f) => evCash(f), bluff_breakeven: (f) => evCash(f), ev_bluff: (f) => evCash(f),
    read_main: (f) => leitura(f), read_bluff: (f) => leitura(f), read_ahead: (f) => leitura(f), read_hand: (f) => leitura(f),
    spr_calc: (f) => sprCalc(f), spr_need: (f) => sprNeed(f), spr_commit: (f) => sprCommit(f),
    abrir_cash: (f) => abrir(f), abrir_mtt: (f) => abrir(f), abrir_push: (f) => abrir(f),
  };
  // Um spot do tipo pedido. Se o sorteio cai num spot impossível (range vazio) ou em outro tipo, tenta de novo.
  function genOne(module, format, subtype, want) {
    const make = module === 'mao' ? mao : SUB_GEN[subtype] || SUB_GEN[pickSub(module, format)];
    let ex;
    SUB = module === 'mao' ? null : subtype; WANT = want || null;
    try {
      for (let i = 0; i < 40; i++) {
        try { ex = make(format); } catch (e) { if (!(e instanceof NoCombos)) throw e; continue; }
        if (module === 'mao' || ex.subtype === subtype) return ex;
      }
    } finally { SUB = null; WANT = null; }
    if (!ex) throw new NoCombos('nenhum spot de ' + module + '/' + subtype);
    return ex;
  }
  const pickSub = (module, format) => weighted(SUB_MIX[module][format]);
  // Tipos de spot de cada treino, por formato (lista do treino dirigido).
  const DRILL = {
    potodds: { cash: ['required_equity', 'call_fold'], tournament: ['call_fold'] },
    preflop: { cash: ['rfi', 'open_size', 'bb_defense'], tournament: ['mtt_open', 'mtt_reshove', 'nash_push', 'nash_call', 'nash_icm'] },
    abrir: { cash: ['abrir_cash'], tournament: ['abrir_mtt', 'abrir_push', 'abrir_cash'] },
    postflop: { cash: ['call_vs_range', 'call_multiway', 'cbet', 'cbet_oop', 'cbet_multi', 'bet_size'], tournament: ['allin_call', 'cbet', 'cbet_oop', 'cbet_multi', 'bet_size'] },
    leitura: { cash: ['read_main', 'read_bluff', 'read_ahead', 'read_hand', 'combos'], tournament: ['read_main', 'read_bluff', 'read_ahead', 'read_hand', 'combos'] },
    spr: { cash: ['spr_calc', 'spr_need', 'spr_commit'], tournament: ['spr_calc', 'spr_need', 'spr_commit'] },
    ev: { cash: ['ev_call', 'ev_call_multiway', 'mdf', 'bluff_breakeven', 'ev_bluff'], tournament: ['icm_call', 'icm_pko', 'satellite'] },
    acao: { cash: ['pre_vs_open', 'sb_vs_open', 'vs_3bet', 'vs_4bet', 'iso_limp', 'post_vs_bet'], tournament: ['pre_vs_open', 'sb_vs_open', 'vs_3bet', 'post_vs_bet'] },
  };
  if (SO) {
    DRILL.potodds.tournament = ['required_equity', 'call_fold'];
    DRILL.preflop.tournament = ['mtt_open', 'bb_defense', 'mtt_reshove', 'nash_push', 'nash_call', 'nash_icm'];
    DRILL.postflop.tournament = ['call_vs_range', 'call_multiway', 'allin_call', 'cbet', 'cbet_oop', 'cbet_multi', 'bet_size'];
    DRILL.ev.tournament = ['ev_call', 'ev_call_multiway', 'mdf', 'bluff_breakeven', 'ev_bluff', 'icm_call', 'icm_pko', 'satellite'];
  }
  // Em quais tipos de spot o treino dirigido aceita posição e/ou stack.
  const DRILL_POS = ['rfi', 'mtt_open', 'nash_push', 'nash_call', 'pre_vs_open', 'vs_3bet'];
  const DRILL_STACK = ['mtt_open', 'nash_push', 'nash_call', 'nash_icm', 'pre_vs_open', 'vs_3bet'];
  // Dificuldade de um exercício, de 0 (decisão óbvia) a 1 (decisão apertada).
  function hardness(ex) {
    if (ex.next && ex.next.length) { const all = [ex, ...ex.next]; return all.reduce((a, e) => a + hardness1(e), 0) / all.length; }
    return hardness1(ex);
  }
  // Um pouco mais de dificuldade para o que pesa na cabeça além do gap de EV: vários oponentes,
  // ICM/bounty e as ruas finais.
  const ICM_SUBS = ['icm_call', 'icm_pko', 'allin_call', 'nash_icm', 'satellite'];
  function complexity(ex) {
    const opps = ex.table && Array.isArray(ex.table.seats) ? ex.table.seats.filter(x => x.state === 'villain' || x.state === 'caller').length : 1;
    return 0.04 * Math.max(0, opps - 1) + (ICM_SUBS.includes(ex.subtype) || /icm|pko|bounty/i.test(ex.subtype || '') ? 0.06 : 0) + ((ex.board || []).length === 5 ? 0.03 : 0);
  }
  // A melhor resposta, a dificuldade pela folga até a segunda melhor, e se é empate (as duas valem).
  // Empate conta como dificuldade média: antes valia 0,1 e o nível Básico preferia justo esses spots.
  function gapOf(evs, tol) {
    const ids = Object.keys(evs).sort((a, b) => evs[b] - evs[a]);
    const gap = evs[ids[0]] - evs[ids[1]], tie = gap <= tol.ok;
    return { best: ids[0], tie, hard: tie ? 0.5 : 1 - Math.log2(1 + gap / tol.inacc) / Math.log2(7) };
  }
  function hardness1(ex) {
    if (typeof ex.hard === 'number') return ex.hard;
    if (ex.evs) return clamp(gapOf(ex.evs, ex.tol).hard + complexity(ex), 0, 1);
    if (ex.grades) {
      const alts = Object.values(ex.grades).filter(g => g !== 'best');
      return alts.includes('inacc') && !alts.includes('ok') ? 0.8 : alts.includes('ok') ? 0.3 : 0.4;
    }
    return 0.5;
  }
  const LEVEL_TARGET = [0.1, 0.3, 0.5, 0.72, 0.9];
  const LEVEL_NAME = ['Básico', 'Fácil', 'Médio', 'Difícil', 'Expert'];
  // level (1 a 5): gera alguns spots e fica com o de dificuldade mais perto do alvo do nível.
  // deterministic: sem limite de tempo (o desafio do dia precisa sair igual para todos).
  function generate(module, format, subtype, level, opts = {}) {
    // um pedido antigo de cash (ponto fraco, revisão, rotina salva) vira o treino de torneio do mesmo assunto
    if (SO && format !== 'tournament') { format = 'tournament'; if (subtype && !((DRILL[module] || {}).tournament || []).includes(subtype)) subtype = null; }
    FORCE = opts.force || {};
    // no treino dirigido, "contra open" com você no SB é um tipo próprio (o SB joga fora de posição e tem o BB atrás)
    if (subtype === 'pre_vs_open' && FORCE.pos === 'SB') subtype = 'sb_vs_open';
    PACE = clamp(opts.pace || 1, 1, 5); FACIL = !!opts.facil;
    try { return generateInner(module, format, subtype, level, opts); } finally { FORCE = {}; PACE = 1; FACIL = false; }
  }
  function generateInner(module, format, subtype, level, opts) {
    if (level) LEVEL = clamp(Math.round(level), 1, 5);
    NO_CLOCK = !!opts.deterministic;
    // 1º o tipo de spot, 2º a resposta que deve ser a certa, 3º a dificuldade
    const sub = module === 'mao' ? null : subtype && SUB_GEN[subtype] ? subtype : pickSub(module, format);
    const want = wantedAnswer(sub);
    PLAN = newPlan();
    const tries = opts.tries || (level ? 40 : 6);
    const budget = opts.deterministic ? Infinity : level ? 300 * PACE : 120;
    const t0 = Date.now(), target = LEVEL_TARGET[LEVEL - 1];
    let best = null, bd = Infinity;
    try {
      for (let i = 0; i < tries; i++) {
        const ex = genOne(module, format, sub, want);
        const steps = [ex, ...(ex.next || [])];
        // quanto mais respostas valem, menos o spot ensina: só fica se não aparecer outro (0: uma certa; 1: todas)
        const free = steps.reduce((a, e) => a + (e.correct.length - 1) / (e.options.length - 1), 0) / steps.length;
        const d = (level ? Math.abs(hardness(ex) - target) : 0) + free * 0.8 + (want && !ex.best.includes(want) ? 1 : 0) + 0.5 * (ex.miss || 0);
        delete ex.miss;
        if (d < bd) { best = ex; bd = d; }
        if (bd < 0.08 || Date.now() - t0 > budget) break;
      }
      if (level) {
        best.level = LEVEL;
        best.hardness = Number(hardness(best).toFixed(3)); // vai junto com a resposta salva
        if (best.next) best.next.forEach(e => { e.level = LEVEL; e.hardness = Number(hardness1(e).toFixed(3)); });
      }
    } finally { LEVEL = 3; NO_CLOCK = false; PLAN = null; }
    return best;
  }
  const SUBTYPE_LABEL = {
    required_equity: 'Equity necessária', call_fold: 'Pagar ou desistir com draw', rfi: 'Abrir ou desistir', open_size: 'Tamanho do open',
    bb_defense: 'Defesa do BB', nash_push: 'Push/fold (Nash)', nash_call: 'Call do BB contra push', call_vs_range: 'Call contra 1 oponente',
    call_multiway: 'Call em pote multiway', allin_call: 'Call de all-in com ICM', cbet: 'C-bet por textura', mdf: 'MDF', ev_call: 'EV do call',
    ev_call_multiway: 'EV do call multiway', bluff_breakeven: 'Fold necessário do blefe', ev_bluff: 'EV do blefe', icm_call: 'Call com ICM',
    icm_pko: 'Call com ICM e bounty', read_main: 'Leitura: maior parte do range', read_bluff: 'Leitura: quanto é blefe', read_ahead: 'Leitura: de quanto você ganha', read_hand: 'Leitura: mãos fora do range', mtt_open: 'Abrir com 20 a 40 BB', mtt_reshove: 'All-in contra open (3-bet shove)', mao_pre: 'Mão completa: pré-flop', mao_flop: 'Mão completa: flop', mao_turn: 'Mão completa: turn contra aposta', mao_river: 'Mão completa: river contra aposta', mao_turn_bet: 'Mão completa: apostar no turn', mao_river_bet: 'Mão completa: apostar no river', pre_vs_open: 'Fold/call/raise contra open', post_vs_bet: 'Fold/call/raise contra aposta',
    sb_vs_open: 'SB contra open', vs_3bet: 'Contra 3-bet', vs_4bet: 'Contra 4-bet', iso_limp: 'Contra limpers (isolar)',
    nash_icm: 'Push/fold com ICM (bolha)', satellite: 'Satélite: pagar all-in?', cbet_oop: 'C-bet fora de posição', cbet_multi: 'C-bet multiway',
    bet_size: 'Tamanho da aposta no river', combos: 'Combinações e blockers',
    spr_calc: 'Calcular o SPR', spr_need: 'Equity para pagar all-in pelo SPR', spr_commit: 'Comprometido pelo SPR?', abrir_cash: 'Abrir ou não (cash, blinds variados)', abrir_mtt: 'Abrir ou não (torneio com ante)', abrir_push: 'All-in ou fold (stack curto)',
  };

  if (SO) Object.assign(SUBTYPE_LABEL, { abrir_cash: 'Abrir ou não (início do torneio, sem ante)', abrir_push: 'All-in ou desistir (stack curto)', open_size: 'Tamanho da abertura', nash_push: 'All-in ou desistir (Nash)', nash_icm: 'All-in ou desistir com ICM (bolha)', nash_call: 'BB contra all-in (Nash)',
    call_vs_range: 'Pagar contra 1 adversário', call_multiway: 'Pagar com mais gente na mão', allin_call: 'Pagar all-in com ICM', icm_call: 'Pagar com ICM', icm_pko: 'Pagar com ICM e bounty', ev_call: 'EV de pagar', ev_call_multiway: 'EV de pagar com mais gente', bluff_breakeven: 'Quanto o blefe precisa funcionar',
    mtt_reshove: 'All-in contra quem abriu', pre_vs_open: 'Contra quem abriu', sb_vs_open: 'SB contra quem abriu', post_vs_bet: 'Contra uma aposta' });

  // ======================= DESAFIO DIÁRIO =======================
  // Escada de 5 degraus: o mesmo spot para a mesma data e degrau (sorteio fixo), cada degrau num nível mais difícil.
  // Quem erra para no degrau; quem acerta sobe.
  function seededRandom(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hashStr(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  const DAILY_THEMES = [
    ['postflop', 'cash'], ['preflop', 'tournament'], ['acao', 'cash'], ['leitura', 'cash'], ['potodds', 'tournament'], ['postflop', 'tournament'],
    ['acao', 'tournament'], ['preflop', 'cash'], ['ev', 'tournament'], ['leitura', 'tournament'], ['potodds', 'cash'], ['acao', 'cash'],
    ['spr', 'cash'], ['abrir', 'tournament'], ['mao', 'cash'], ['postflop', 'cash'],
  ];
  if (SO) for (const t of DAILY_THEMES) t[1] = 'tournament';
  const DAILY_STEPS = 5;
  function themeOf(dateStr) {
    const day = Math.floor(Date.parse(dateStr + 'T12:00:00Z') / 86400000);
    return DAILY_THEMES[((day % DAILY_THEMES.length) + DAILY_THEMES.length) % DAILY_THEMES.length];
  }
  function dailyTheme(dateStr) { const [m, f] = themeOf(dateStr); return SO ? MODULES[m].name : `${MODULES[m].name} · ${FORMATS[f]}`; }
  // No celular, os dois primeiros degraus são de assuntos básicos, seja qual for o tema do dia: abrir ou não, e o preço da aposta
  const DAILY_FACIL = SO ? [['preflop', 'mtt_open', 1], ['potodds', 'call_fold', 1]] : [];
  function daily(dateStr, step = 0) {
    const facil = DAILY_FACIL[step], [module, format] = facil ? [facil[0], 'tournament'] : themeOf(dateStr);
    const orig = Math.random;
    Math.random = seededRandom(hashStr(`poker-trainer-${dateStr}-${step}`));
    let ex;
    try {
      ex = generate(module, format, facil ? facil[1] : null, facil ? facil[2] : step + 1, { tries: module === 'postflop' || module === 'acao' ? 4 : 10, deterministic: true, facil: !!facil });
      // Mão completa: cada degrau é uma decisão só. Sorteia a rua, em vez de ficar sempre no pré-flop.
      if (ex.next) { const { level, hardness: h } = ex; ex = E.pick([ex, ...ex.next]); delete ex.next; delete ex.hand; Object.assign(ex, { level, hardness: ex.hardness ?? h }); ex.notes = ex.notes.filter(x => x.label !== 'Mão completa'); }
    } finally { Math.random = orig; }
    ex.daily = dateStr;
    ex.dailyStep = step;
    ex.theme = dailyTheme(dateStr);
    return ex;
  }

  return { MODULES, FORMATS, SUBTYPE_LABEL, generate, hardness, LEVEL_NAME, DAILY_STEPS, READ_CATS, daily, dailyTheme, grade, GRADE_LABEL, POSITIONS, RFI_BY_BEHIND, MTT_RFI_BY_BEHIND, VILLAIN_TYPES, PHASES, CBET, NASH_STACKS, PAYS, icmEval,
    RANGES: { BB_FLAT, COLD_CALL, CONTINUE_VS_3BET, CONTINUE_VS_3BET_IP, THREEBET, FOURBET, LIMP_RANGE }, SPR_HANDS, DRILL, DRILL_POS, DRILL_STACK, SOURCES, realization, rangeOfSet, rangeOfCombos, moneyTolFor, liveOf, sprZoneRows, openSizeFor, openRangeFor, fmtChips, rng, isBorder, rangesFor, POS_NAME };
})();
if (typeof module !== 'undefined') module.exports = Exercises;
