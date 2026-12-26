// A mesa em pé: cartas, assentos em volta do feltro, fichas e o pote.
// Tudo é medido em porcentagem da caixa (container queries), então serve do iPhone SE ao tablet.
const Mesa = (() => {
  const E = Engine, X = Exercises;
  const SUIT_NAME = { s: 'espadas', h: 'copas', d: 'ouros', c: 'paus' };
  const rankOf = (c) => { const r = E.RANKS[E.rankOf(c)]; return r === 'T' ? '10' : r; };
  const suitOf = (c) => E.SUITS[E.suitOf(c)];
  const cardName = (c) => `${E.RANK_NAMES_PT[E.rankOf(c)]} de ${SUIT_NAME[suitOf(c)]}`;
  const card = (c, cls = '', delay = 0) => `<span class="pc s-${suitOf(c)} ${cls}" role="img" aria-label="${cardName(c)}" style="--dl:${delay}ms"><b aria-hidden="true">${rankOf(c)}</b>${Art.suit(suitOf(c))}</span>`;
  const mini = (cards) => (cards || []).map(c => card(c, 'mini')).join('');
  // Códigos do motor ("9h Kd") viram cartas de verdade no texto
  const codes = (t) => String(t).replace(/\b[2-9TJQKA][shdc]\b/g, (c) => card(Engine.parseCard(c), 'mini'));

  const MEIO = 39; // altura das cartas da mesa, em % (igual ao --meio do CSS)
  const pow = (v, p) => Math.sign(v) * Math.abs(v) ** p;
  // k = quantas cadeiras depois de você (sentido horário); 0 é você, embaixo
  function seatXY(k, n) {
    const a = (90 + k * 360 / n) * Math.PI / 180;
    const x = 50 + 41 * pow(Math.cos(a), 0.72); let y = 44 + 38 * pow(Math.sin(a), 0.9);
    // Dos lados fica livre a faixa das cartas da mesa
    if (Math.abs(x - 50) > 25 && Math.abs(y - MEIO) < 11) y = y < MEIO ? MEIO - 11 : MEIO + 11;
    return [x, y];
  }
  // Blinds para mostrar em fichas: os da mesa ou um exemplo ($1/$2 no cash, 500/1.000 no torneio)
  function chipsOf(ex) {
    if (ex.table.chips) return ex.table.chips;
    return ex.format === 'tournament' ? { sb: 500, bb: 1000, ante: ex.title === 'Pré-flop' && ex.module === 'preflop' ? 1000 : 0, cur: '' } : { sb: 1, bb: 2, ante: 0, cur: '$' };
  }
  const inChips = (ex, units) => units === 'chips' || (units !== 'bb' && !!ex.table.chips);
  function formatter(ex, units) {
    const ch = chipsOf(ex);
    return inChips(ex, units) ? (x) => X.fmtChips(x * ch.bb, ch.cur) : (x) => (Math.round(x * 10) / 10).toLocaleString('pt-BR') + ' BB';
  }
  // O que a pessoa fez, em uma palavra (o valor está nas fichas à frente dela)
  function actTag(s, pre) {
    if (s.allIn) return '<span class="act t-allin">All-in</span>';
    if (pre && s.bet <= 1 && s.state !== 'caller') return ''; // só o blind: ainda não fez nada
    if (s.state === 'villain') return s.bet > 0 ? `<span class="act t-bet">${pre ? 'Aumentou' : 'Aposta'}</span>` : '<span class="act">Passou</span>';
    if (s.state === 'caller' && s.bet > 0) return '<span class="act t-call">Pagou</span>';
    return '';
  }
  const chipsPile = (v, big) => { const n = v >= 20 ? 3 : v >= 4 ? 2 : 1, lv = big ? 5 : v >= 40 ? 5 : v >= 10 ? 4 : v >= 3 ? 3 : 2; return `<span class="pile" aria-hidden="true">${Array.from({ length: n }, (_, i) => Art.chip(Math.max(1, lv - i), { text: '' })).join('')}</span>`; };

  // O que quer dizer cada lugar: aparece ao tocar na placa dele
  const LUGAR = {
    UTG: ['UTG', 'O primeiro a falar antes do flop. Com a mesa toda atrás, só entra com mão forte.'],
    'UTG+1': ['UTG+1', 'Fala logo depois do UTG. Ainda é cedo: pede mão forte.'],
    'UTG+2': ['UTG+2', 'O terceiro a falar. Ainda pede mão boa.'],
    LJ: ['LJ, o lojack', 'Fica três lugares antes do botão. Dá para jogar um pouco mais de mãos.'],
    HJ: ['HJ, o hijack', 'Fica dois lugares antes do botão. Já dá para jogar mais mãos.'],
    CO: ['CO, o cutoff', 'Fala logo antes do botão. Quase todos já falaram, então joga mais mãos.'],
    BTN: ['BTN, o botão', 'O melhor lugar: depois do flop, é sempre o último a falar.'],
    SB: ['SB, o small blind', 'Põe metade da aposta obrigatória. Depois do flop, é o primeiro a falar.'],
    BB: ['BB, o big blind', 'Põe a aposta obrigatória inteira. É o último a falar antes do flop.'],
  };
  const lugar = (pos, n) => n > 2 ? LUGAR[pos] : pos === 'BB' ? ['BB, o big blind', 'Põe a aposta obrigatória inteira. Um contra um, é o primeiro a falar depois do flop.'] : ['SB e BTN, o botão', 'Um contra um, o botão também é o small blind. Depois do flop, é o último a falar.'];
  // Um balãozinho perto da placa. Outro toque em qualquer lugar fecha, e o toque segue valendo para o botão que recebeu
  let fechou = ''; // tocar de novo no mesmo lugar só fecha
  function explica(mesa, alvo) {
    const x = lugar(alvo.dataset.pos, Number(mesa.dataset.n)); if (!x) return;
    const b = UI.el(`<div class="lugar"><b>${x[0]}</b> ${x[1]}</div>`), placa = alvo.querySelector('.pod') || alvo, M = mesa.getBoundingClientRect(), P = placa.getBoundingClientRect();
    mesa.appendChild(b); UI.fx.tap();
    const w = b.offsetWidth, h = b.offsetHeight, meio = P.left - M.left + P.width / 2, baixo = P.bottom - M.top + 9, cima = P.top - M.top - h - 9, desce = P.top - M.top < M.height / 2 || cima < 0;
    const left = Math.max(4, Math.min(M.width - w - 4, meio - w / 2)); b.classList.toggle('desce', desce);
    b.style.left = `${left}px`; b.style.top = `${desce ? baixo : cima}px`; b.style.setProperty('--bico', `${Math.max(16, Math.min(w - 16, meio - left))}px`);
    const fecha = () => { document.removeEventListener('pointerdown', fecha, true); b.remove(); fechou = alvo.dataset.pos; setTimeout(() => { fechou = ''; }, 500); };
    setTimeout(() => document.addEventListener('pointerdown', fecha, true), 0);
  }
  const ligaLugares = (mesa) => mesa.addEventListener('click', (e) => { const a = e.target.closest('[data-pos]'); if (a && a.dataset.pos !== fechou) explica(mesa, a); });

  function html(ex, { units = 'auto', deal = true } = {}) {
    const t = ex.table, n = t.seats.length, f = formatter(ex, units), ch = chipsOf(ex), hi = Math.max(0, t.seats.findIndex(s => s.state === 'hero'));
    const pre = ex.title === 'Pré-flop', hasBoard = ex.board && ex.board.length > 0, antes = !pre && t.seats.some(s => s.bet > 0); // o pote do centro não conta as apostas da rua
    let seats = '', hero = '';
    t.seats.forEach((s, i) => {
      const k = (i - hi + n) % n, [x, y] = seatXY(k, n);
      const dealer = s.pos === t.dealer, pos = dealer && n === 2 ? 'SB · BTN' : s.pos;
      const D = dealer ? `<span class="dealer" title="Botão do dealer">D</span>` : '';
      if (s.state === 'hero') {
        const cs = ex.hero && ex.hero.length ? ex.hero.map((c, j) => card(c, 'big', j * 70)).join('') : '<span class="pc big back"></span><span class="pc big back"></span>';
        hero = `<div class="hero">${s.bet > 0 ? `<span class="hbet">${chipsPile(s.bet)}<b class="num">${f(s.bet)}</b></span>` : ''}<div class="hcards">${cs}</div><div class="hpod num" data-pos="${UI.esc(s.pos)}"><b>${pos}</b> · você <span>${f(s.stack)}</span>${D}</div></div>`;
        return;
      }
      const side = x < 40 ? 'l' : x > 60 ? 'r' : 'm';
      const live = s.state !== 'folded';
      // a placa de quem está na borda encosta nela, para sobrar feltro no meio
      const beira = Math.abs(x - 50) > 30, borda = live && beira ? 'borda' : '', alto = y < 20 && !beira; // no alto e no meio, a placa deita para não descer até o pote
      seats += `<div class="seat ${s.state} ${side} ${borda} ${dealer ? 'btn-d' : ''} ${alto ? 'alto' : y > 62 && !beira ? 'baixo' : y > 62 || y < MEIO - 10 ? 'cima' : ''}" data-pos="${UI.esc(s.pos)}" style="--x:${x.toFixed(1)}%;left:${x.toFixed(1)}%;top:${y < 20 ? `max(${y.toFixed(1)}%, 2.5em)` : `${y.toFixed(1)}%`}">${live ? '<span class="backs" aria-hidden="true"><i></i><i></i></span>' : ''}<div class="pod num"><span><b>${pos}</b>${live ? `<span>${f(s.allIn ? 0 : s.stack)}</span></span>${actTag(s, pre)}` : '<span class="sr-only"> desistiu</span></span>'}</div>${D}</div>`;
      if (s.bet > 0) {
        seats += `<span class="bet num" data-k="${x.toFixed(1)},${y.toFixed(1)}" style="left:${(x + (50 - x) * 0.4).toFixed(1)}%;top:${(y + (42 - y) * 0.42).toFixed(1)}%">${chipsPile(s.bet)}<b>${f(s.bet)}</b></span>`;
      }
    });
    const board = hasBoard ? `<div class="board">${ex.board.map((c, j) => card(c, 'bd', 90 + j * 60)).join('')}${Array.from({ length: 5 - ex.board.length }, () => '<span class="pc bd slot"></span>').join('')}</div>` : '';
    const showBlinds = pre && (inChips(ex, units) || t.chips);
    const fc = (v) => X.fmtChips(v, ch.cur);
    const ante = pre && ex.format === 'tournament' && ex.module === 'preflop' && !showBlinds ? '<span class="blinds">Ante de 1 BB no pote</span>' : '';
    const center = `<div class="center ${hasBoard ? 'comb' : ''}"><span class="pot num"><i class="street">${UI.esc(ex.title)}</i>${t.pot > 0 ? `<span>${hasBoard ? '' : chipsPile(t.pot, true)}${antes ? 'Pote antes' : 'Pote'} <b>${f(t.pot)}</b></span>` : ''}</span>${board}${showBlinds ? `<span class="blinds num">Blinds ${fc(ch.sb)}/${fc(ch.bb)}${ch.ante ? ` · ante ${fc(ch.ante)}` : ''}</span>` : ante}</div>`;
    return `<p class="sr-only" id="mesa-txt">${UI.esc(describe(ex, f))}</p><div class="mesa ${deal ? 'deal' : ''} n${n}" data-n="${n}" aria-hidden="true"><div class="feltro"></div>${center}${seats}${hero}</div>`;
  }
  // A mesa em palavras, para quem usa leitor de tela
  const POS_NAME = { SB: 'small blind', BB: 'big blind', BTN: 'botão', CO: 'cutoff', HJ: 'hijack', LJ: 'lojack' };
  function describe(ex, f) {
    const pre = ex.title === 'Pré-flop';
    // antes do flop, quem só tem o blind na frente ainda não agiu
    const did = (s) => s.allIn ? `foi all-in de ${f(s.bet)}` : (pre && s.bet <= 1 && s.state !== 'caller') || s.state === 'waiting' ? (s.bet > 0 ? `pôs o blind de ${f(s.bet)}` : 'ainda não agiu') : s.state === 'caller' ? (s.bet > 0 ? `pagou ${f(s.bet)}` : 'está na mão') : s.bet > 0 ? `apostou ${f(s.bet)}` : 'deu check';
    const t = ex.table, name = (p) => POS_NAME[p] || p, me = t.seats.find(s => s.state === 'hero'), names = (cs) => cs.map(cardName).join(', ');
    const live = t.seats.filter(s => s.state !== 'folded' && s !== me).map(s => `${name(s.pos)} ${did(s)}${s.allIn ? '' : `, tem ${f(s.stack)}`}`);
    const out = t.seats.filter(s => s.state === 'folded').length;
    return [`${ex.title}.`, t.pot > 0 ? `Pote ${!pre && t.seats.some(s => s.bet > 0) ? 'antes das apostas ' : ''}${f(t.pot)}.` : '', ex.board && ex.board.length ? `Na mesa: ${names(ex.board)}.` : '', me ? `Você está no ${name(me.pos)}${ex.hero && ex.hero.length ? ` com ${names(ex.hero).replace(', ', ' e ')}` : ''}, tem ${f(me.stack)}${me.bet > 0 ? ` e já pôs ${f(me.bet)}` : ''}.` : '',
      live.length ? live.join('. ') + '.' : '', out ? `${out === 1 ? 'Um jogador desistiu' : `${out} jogadores desistiram`}.` : '', `Botão do dealer: ${name(t.dealer)}.`].filter(Boolean).join(' ');
  }
  // As fichas de cada aposta vão para o lugar livre mais perto do dono, no caminho do centro:
  // nunca em cima das cartas, do pote ou do nome de alguém. Refaz quando a mesa muda de tamanho.
  function settle(root) {
    const mesa = root.querySelector('.mesa'); if (!mesa) return; ligaLugares(mesa);
    const bets = [...mesa.querySelectorAll('.bet')]; if (!bets.length) return;
    const place = (nova) => {
      // Mede com as cartas já no lugar: no meio da distribuição elas estão menores e deslocadas
      mesa.classList.remove('deal'); measure(); if (nova && deal) mesa.classList.add('deal');
    };
    const deal = mesa.classList.contains('deal');
    const measure = () => {
      const M = mesa.getBoundingClientRect(); if (!M.width) return;
      const rect = (el) => { const r = el.getBoundingClientRect(); return [r.left - M.left, r.top - M.top, r.right - M.left, r.bottom - M.top]; };
      const busy = [...mesa.querySelectorAll('.pod, .backs, .board .pc, .pot, .blinds, .hcards, .hbet, .hpod, .dealer')].map(rect);
      const over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + 3) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + 2);
      for (const el of bets) {
        const [x, y] = el.dataset.k.split(',').map(Number), sx = x / 100 * M.width, sy = y / 100 * M.height, dx = M.width / 2 - sx, dy = M.height * 0.42 - sy, len = Math.hypot(dx, dy) || 1;
        const w = el.offsetWidth, h = el.offsetHeight; let best = null;
        for (let t = 10; t < len; t += 5) for (const o of [0, -10, 10, -20, 20, -32, 32, -46, 46, -60, 60, -78, 78, -98, 98]) {
          const cx = Math.max(w / 2 + 2, Math.min(M.width - w / 2 - 2, sx + dx / len * t - dy / len * o)), cy = sy + dy / len * t + dx / len * o, b = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
          const cost = busy.reduce((a, r) => a + over(b, r), 0) * 4 + Math.hypot(cx - sx, cy - sy) + Math.abs(o) * 0.4 + (b[1] < 0 ? 400 : 0);
          if (!best || cost < best.cost) best = { cost, cx, cy, b };
        }
        if (best) { el.style.left = best.cx.toFixed(1) + 'px'; el.style.top = best.cy.toFixed(1) + 'px'; busy.push(best.b); }
      }
    };
    place(true);
    if (window.ResizeObserver) { let first = true; new ResizeObserver(() => { if (first) { first = false; return; } place(); }).observe(mesa); }
  }
  return { html, settle, card, mini, codes, cardName, formatter, inChips, chipsOf };
})();
