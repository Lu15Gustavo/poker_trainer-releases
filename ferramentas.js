// Ferramentas: a folha de cada treino, revisão, monte seu range, histórico de mãos e calculadoras.
const Ferramentas = (() => {
  const L = Logic, X = Exercises, { esc, seg, onSeg } = UI;

  // ---------- folha de um treino ----------
  const DESC = { mix: 'Um pouco de cada treino, sorteado: o melhor teste do que você já sabe.' };
  function module(id) {
    const s = App.set(), info = L.moduleInfo(id, s.format), lv = info.level;
    const falta = 4 - Math.min(3, (L.levels()[`${id}|${s.format}`] || {}).up || 0);
    const next = lv && lv < 5 ? `${falta === 1 ? 'Falta 1 acerto' : `Faltam ${falta} acertos seguidos`} para a ficha ${Art.CHIP_NAME[lv + 1]}` : lv ? 'Você está na ficha mais alta' : '';
    const sh = UI.sheet({ name: 'modulo', label: L.modName(id), html: `<div class="mhead">${Art.pic(id)}<div><h2>${L.modName(id)}</h2><p class="small muted">${esc(id === 'mix' ? DESC.mix : X.MODULES[id].desc || X.MODULES[id].short)}</p></div></div>
      ${lv ? `<div class="lvrow" role="img" aria-label="Nível ${lv} de 5">${[1, 2, 3, 4, 5].map(i => `<span class="${i === lv ? 'on' : i < lv ? 'past' : ''}">${Art.chip(i)}</span>`).join('')}</div><p class="small muted" style="text-align:center;margin-top:6px">Nível ${lv}, ${X.LEVEL_NAME[lv - 1].toLowerCase()} · ${info.n ? `<b class="${L.accClass(info.acc)}">${L.fmtPct(info.acc)}</b> de acerto em ${L.pl(info.n, 'mão', 'mãos')}` : 'ainda não jogado'}<br>${next}</p>` : info.n ? `<p class="small muted">${L.pl(info.n, 'mão treinada', 'mãos treinadas')} · <b class="${L.accClass(info.acc)}">${L.fmtPct(info.acc)}</b> de acerto recente</p>` : ''}
      ${Telas.segFmt(s.format)}
      <button class="btn gold big wide" data-a="go">Jogar</button>
      <div class="group flatg">${Intros.has(id) ? `<button class="row" data-a="intro">${Art.pic('aula')}<span class="tx"><b>Aula interativa</b><span class="small">A conta passo a passo, com teste no fim</span></span>${Art.icon('chev')}</button>` : ''}
      ${Tutorial.FOR_MODULE[id] ? `<button class="row" data-a="guide">${Art.pic('termos')}<span class="tx"><b>Guia</b><span class="small">Como decidir e erros mais comuns</span></span>${Art.icon('chev')}</button>` : ''}
      ${X.DRILL[id] ? `<button class="row" data-a="drill">${Art.pic('leitura')}<span class="tx"><b>Escolher a situação</b><span class="small">Só um tipo de mão, posição ou stack</span></span>${Art.icon('chev')}</button>` : ''}</div>` });
    onSeg(sh.el, (_k, v) => { App.save({ format: v }); App.renderAll(); sh.close(true); module(id); });
    const a = (n, fn) => { const b = sh.el.querySelector(`[data-a="${n}"]`); if (b) b.onclick = () => { UI.fx.tap(); fn(); }; };
    a('go', () => { sh.close(true); Treino.start(id, App.set().format); });
    a('intro', () => { sh.close(true); Aulas.intro(id, App.set().format, () => App.renderAll(), 'Entendi'); });
    a('guide', () => { sh.close(true); Aulas.article(Tutorial.FOR_MODULE[id]); });
    a('drill', () => { sh.close(true); drill(id); });
  }

  // ---------- treino dirigido ----------
  const posDe = L.drillPos, stkDe = L.drillStk;
  const ultima = {}; // a última situação escolhida em cada treino
  function drill(id) {
    const d = ultima[id] || (ultima[id] = { module: id, format: App.set().format, subtype: '', pos: '', stack: '' }); let foi = false;
    const sh = UI.sheet({ name: 'dirigido', label: 'Escolher a situação', html: '', onClose: () => { if (!foi) module(id); } });
    const chips = (key, list, cur) => `<div class="picks" role="group">${list.map(([v, l]) => `<button data-p="${key}" data-v="${esc(String(v))}" aria-pressed="${String(v) === String(cur)}">${esc(l)}</button>`).join('')}</div>`;
    const draw = () => {
      const subs = (X.DRILL[id] || {})[d.format] || [];
      if (d.subtype && !subs.includes(d.subtype)) d.subtype = '';
      const posOk = d.subtype && X.DRILL_POS.includes(d.subtype), stOk = d.format === 'tournament' && d.subtype && X.DRILL_STACK.includes(d.subtype);
      if (!posOk || !posDe(d.subtype).includes(d.pos)) d.pos = ''; if (!stOk || !stkDe(d.subtype).includes(Number(d.stack))) d.stack = '';
      sh.body.innerHTML = `<h2>${L.modName(id)}: escolher a situação</h2>${Telas.segFmt(d.format)}
        <div class="optrow"><b>Tipo de mão</b>${chips('subtype', [['', 'Todas'], ...subs.map(x => [x, L.subName(x).replace(/^Leitura: ./, m => m.slice(-1).toUpperCase())])], d.subtype)}</div>
        ${posOk && posDe(d.subtype).length > 1 ? `<div class="optrow"><b>Sua posição</b>${chips('pos', [['', 'Qualquer'], ...posDe(d.subtype).map(x => [x, x])], d.pos)}</div>` : ''}
        ${stOk ? `<div class="optrow"><b>Seu stack</b>${chips('stack', [['', 'Qualquer'], ...stkDe(d.subtype).map(x => [x, x + ' BB'])], d.stack)}</div>` : ''}
`;
      onSeg(sh.body, (_k, v) => { d.format = v; draw(); });
      sh.body.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => { UI.fx.tap(); d[b.dataset.p] = b.dataset.v; const y = sh.body.scrollTop; draw(); sh.body.scrollTop = y; }; });
    };
    draw();
    // As opções rolam; "Jogar" fica sempre à vista no pé da folha
    const pe = UI.el('<div class="sfoot"><button class="btn gold big wide" data-go>Jogar</button></div>'); sh.el.appendChild(pe);
    pe.firstChild.onclick = () => { foi = true; UI.fx.tap(); sh.close(true); Treino.start(d.module, d.format, d.subtype || undefined, d.pos || d.stack ? { pos: d.pos || undefined, stack: d.stack ? Number(d.stack) : undefined } : null); };
  }

  // ---------- tarefas da rotina ----------
  function task(i) {
    const plan = L.routine(); if (!plan) return;
    const t = plan.days[plan.day][i], fmt = App.set().format;
    // Só marca se ainda for o mesmo dia da rotina (o texto pode ter ficado aberto de um dia para o outro)
    const id = plan.created, day0 = plan.day;
    const mark = () => { const p = L.routine(); if (!p || p.created !== id || p.day !== day0) return; p.read[i] = true; Api.setSettings({ plan: p }); Conta.later(); };
    const after = () => { mark(); const day = L.tick(); App.renderAll(); if (day) { UI.fx.win(); UI.rain(); UI.toast('Rotina de hoje completa!'); } };
    const tarefa = { i, id, dia: day0 }; // o treino acaba quando a tarefa se cumpre e leva à próxima
    switch (t.kind) {
      case 'learn': if (L.AULA_DE[t.topic]) return Aulas.intro(L.AULA_DE[t.topic], fmt, after, 'Concluir', { quit: () => App.renderAll() });
        return Aulas.article(t.topic, { done: 'Li, próxima tarefa', onDone: after, onClose: () => App.renderAll() });
      case 'terms': return Aulas.article('termos', { only: t.terms, done: 'Li, próxima tarefa', onDone: after });
      case 'train': return Treino.start(t.module, fmt, undefined, null, tarefa);
      case 'weak': { const w = L.weakest(fmt); return w ? Treino.start(w.module, w.format, w.subtype, null, tarefa) : Treino.start('mix', fmt, undefined, null, tarefa); }
      case 'daily': return Treino.daily();
      case 'review': { const due = L.dueReviews(); if (due.length) return Treino.review(due.slice(0, L.teto()), { after: mark }); after(); return UI.toast('Nada para revisar hoje. Tarefa feita!'); }
      case 'hands': mark(); return hands(after); // vale ao abrir: nem todo mundo tem histórico
    }
  }

  // ---------- revisão ----------
  function review() {
    const porData = (a, b) => a.due - b.due, linha = (r, i, k) => `<button class="row" data-${k}="${i}"><span class="tx"><b>${esc(L.subName(r.ex.subtype))}</b><span class="small">${k === 'later' ? `volta ${L.dueTxt(r.due)} · ` : ''}${esc(L.modName(r.ex.module))}${r.stage ? ` · ${DataUtil.REVIEW_DAYS.length + 1 - r.stage === 1 ? 'falta 1 acerto' : `faltam ${DataUtil.REVIEW_DAYS.length + 1 - r.stage} acertos`} para fixar` : k === 'later' ? '' : ' · nova'}${r.source === 'hands' ? ' · do seu histórico' : ''}</span></span><span class="seen">${Mesa.mini(r.ex.hero)}</span></button>`;
    const l = UI.screen({ name: 'revisao', label: 'Revisão de erros', felt: 'rotina' });
    let so = ''; // só os erros deste treino; vazio = todos
    const draw = () => {
      const y = l.el.querySelector('.body') ? l.el.querySelector('.body').scrollTop : 0;
      const vencidas = L.dueReviews(), depois = L.laterReviews().sort(porData), todas = [...vencidas, ...depois], fixed = Api.db.reviews.filter(r => r.fixed).length;
      const mods = [...new Set(todas.map(r => r.ex.module))].map(m => [m, todas.filter(r => r.ex.module === m).length]).sort((a, b) => b[1] - a[1]);
      const cabe = (r) => !so || r.ex.module === so, open = vencidas.filter(cabe), later = depois.filter(cabe), n = Math.min(L.teto(), open.length), nl = Math.min(10, later.length);
      l.set(`${UI.head('Revisão de erros', { close: 'back' })}<div class="body">
        ${mods.length > 1 ? `<div class="picks felt" role="group" aria-label="Escolher o treino"><button data-m="" aria-pressed="${!so}">Todos (${todas.length})</button>${mods.map(([m, k]) => `<button data-m="${m}" aria-pressed="${m === so}">${esc(L.modName(m))} (${k})</button>`).join('')}</div>` : ''}
        ${!todas.length ? `<div class="paper empty">${Mascote.svg('oi', 'pronto')}<h3>Nenhum erro guardado</h3><p class="muted">Quando você errar uma mão, eu guardo aqui e trago de volta em 1, 3, 7, 16 e 35 dias até fixar.${fixed ? ` Você já fixou ${L.pl(fixed, 'mão', 'mãos')} neste mês.` : ''}</p><button class="btn gold wide" data-train>Treinar agora</button></div>`
        : open.length ? `<p class="sub">Cada acerto afasta a mão: 1, 3, 7, 16 e 35 dias.</p><div class="group">${open.slice(0, 60).map((r, i) => linha(r, i, 'one')).join('')}</div>`
        : `<div class="paper empty">${Mascote.svg('oi', 'pronto')}<h3>Nada vence hoje</h3><p class="muted">Por hoje está em dia.${fixed ? ` Você já fixou ${L.pl(fixed, 'mão', 'mãos')} neste mês.` : ''}</p><button class="btn flat wide" data-train>Treinar agora</button></div>`}
        ${later.length ? `<h2>Para depois</h2><p class="sub">Rever antes da data não adianta a contagem.</p><div class="group">${later.slice(0, 60).map((r, i) => linha(r, i, 'later')).join('')}</div>${open.length ? '<button class="btn dark wide" data-antes>Rever sem esperar</button>' : ''}` : ''}</div>
        ${open.length ? `<footer class="foot"><button class="btn gold big wide" data-go>Revisar ${n === 1 ? 'a mão' : `${n} mãos`}${so ? ` de ${esc(L.modName(so))}` : ' agora'}</button></footer>` : later.length ? '<footer class="foot"><button class="btn gold big wide" data-antes>Rever sem esperar</button></footer>' : ''}`);
      l.el.querySelector('.body').scrollTop = y;
      const q = (s, fn) => l.el.querySelectorAll(s).forEach(b => { b.onclick = () => { UI.fx.tap(); fn(b); }; });
      q('[data-close]', () => l.close());
      q('[data-m]', b => { so = b.dataset.m; draw(); });
      q('[data-go]', () => { l.close(true); Treino.review(open.slice(0, n)); });
      q('[data-antes]', () => { l.close(true); Treino.review(later.slice(0, nl)); });
      q('[data-one]', b => { l.close(true); Treino.review([open[Number(b.dataset.one)]]); });
      q('[data-later]', b => { l.close(true); Treino.review([later[Number(b.dataset.later)]]); });
      q('[data-train]', () => { l.close(true); Treino.start('mix', App.set().format); });
    };
    draw();
  }

  // ---------- monte seu range ----------
  const BEHIND = [[8, 'UTG, mesa de 9'], [7, 'UTG+1, mesa de 9'], [6, 'UTG+2, mesa de 9'], [5, 'UTG, mesa de 6, ou LJ'], [4, 'HJ'], [3, 'CO'], [2, 'BTN'], [1, 'SB'], ['HU', 'Só dois jogadores']];
  const RN = (r) => Engine.RANK_NAMES_PT[Engine.RANKS.indexOf(r)];
  const handName = (c) => c.length === 2 ? `Par de ${RN(c[0])}` : `${RN(c[0])} e ${RN(c[1])} ${c[2] === 's' ? 'do mesmo naipe' : 'de naipes diferentes'}`;
  const combos = (c) => c.length === 2 ? 6 : c[2] === 's' ? 4 : 12;
  // Ordem aproximada de força antes do flop (fórmula de Chen), para o controle "mais fortes"
  const ORDER = (() => {
    const R = Engine.RANKS, base = { A: 10, K: 8, Q: 7, J: 6, T: 5 };
    const chen = (c) => {
      const hi = c[0], lo = c[1]; let s = base[hi] !== undefined ? base[hi] : (R.indexOf(hi) + 2) / 2;
      if (hi === lo) return Math.max(5, s * 2) + 0.01;
      if (c[2] === 's') s += 2;
      const gap = R.indexOf(hi) - R.indexOf(lo) - 1; s -= [0, 1, 2, 4][gap] !== undefined ? [0, 1, 2, 4][gap] : 5;
      if (gap <= 1 && R.indexOf(hi) < R.indexOf('Q')) s += 1;
      return s + R.indexOf(hi) / 100 + R.indexOf(lo) / 1000;
    };
    return Engine.ALL_CLASSES.slice().sort((a, b) => chen(b) - chen(a));
  })();
  const topPct = (p) => { const set = new Set(); let n = 0; for (const c of ORDER) { if (n / 1326 * 100 >= p - 0.3) break; set.add(c); n += combos(c); } return set; };
  const QUICK = [['Pares', (c) => c.length === 2], ['Ás do mesmo naipe', (c) => c[0] === 'A' && c[2] === 's'], ['Figuras', (c) => 'AKQJT'.includes(c[0]) && 'AKQJT'.includes(c[1])], ['Seguidas do mesmo naipe', (c) => c[2] === 's' && Engine.RANKS.indexOf(c[0]) - Engine.RANKS.indexOf(c[1]) === 1]];
  // Só torneio: o range de abrir é o de 20 a 40 BB com ante; com os dois formatos, o do cash
  const ABRIR = L.SO ? X.MTT_RFI_BY_BEHIND : X.RFI_BY_BEHIND;
  let rg = null;
  const newRange = (keep) => { rg = { mode: rg ? rg.mode : App.set().format === 'tournament' && !L.SO ? 'push' : 'abrir', behind: keep && rg ? rg.behind : Engine.pick(BEHIND)[0], stack: keep && rg ? rg.stack : Engine.pick([6, 8, 10, 12, 15, 20]), picked: new Set(), checked: false, top: 0, antes: null }; };
  function ranges() {
    if (!rg) newRange();
    const l = UI.screen({ name: 'ranges', label: 'Monte seu range', felt: 'aprender', cls: 'ranges' });
    const target = () => rg.mode === 'abrir' ? Engine.parseRange(ABRIR[rg.behind]) : new Set(NashData.data.bb[rg.stack][rg.behind === 'HU' ? 1 : rg.behind].push);
    const pct = (set) => Math.round(Engine.rangePercent(set)), posName = () => BEHIND.find(b => b[0] === rg.behind)[1];
    const draw = (fica) => {
      const y = fica ? l.el.querySelector('.body').scrollTop : 0;
      const tgt = target(), R = Engine.RANKS; let inter = 0, uni = 0, grid = '';
      if (rg.checked) for (const c of Engine.ALL_CLASSES) { const a = rg.picked.has(c), b = tgt.has(c); if (a && b) inter += combos(c); if (a || b) uni += combos(c); }
      const score = uni ? inter / uni : 1;
      for (let i = 12; i >= 0; i--) for (let j = 12; j >= 0; j--) { const c = i === j ? R[i] + R[j] : i > j ? R[i] + R[j] + 's' : R[j] + R[i] + 'o', p = rg.picked.has(c), t = tgt.has(c); const res = !rg.checked ? '' : p && t ? 'hit' : p ? 'extra' : t ? 'miss' : '';
        grid += rg.checked ? `<span class="${res} ${i === j ? 'pair' : ''}">${c}</span>` : `<button data-c="${c}" tabindex="${c === 'AA' ? 0 : -1}" aria-pressed="${p}" aria-label="${handName(c)}" class="${p ? 'in' : ''} ${i === j ? 'pair' : ''}">${c}</button>`; }
      l.set(`${UI.head('Monte seu range', { close: 'back' })}<div class="body"><button class="row" data-cfg>${Art.pic(rg.mode === 'abrir' ? 'abrir' : 'preflop')}<span class="tx"><b>${esc(posName())}</b><span class="small">${rg.mode === 'abrir' ? (L.SO ? '20 a 40 BB com ante, todos desistiram: que mãos você abre com raise?' : 'Cash game: que mãos você abre com raise?') : `${L.SO ? '' : 'Torneio, '}${rg.stack} BB com ante, todos desistiram: quais dão all-in?`}</span></span><span class="val">Trocar</span></button>
        <section class="paper rpaper"><div class="rgrid ${rg.checked ? 'cmpg' : 'paint'}" id="pgrid" ${rg.checked ? 'aria-hidden="true"' : 'role="group" aria-label="Grade de mãos. Setas para andar, espaço para marcar"'}>${grid}</div>
        ${rg.checked ? `<div class="rscore" tabindex="-1"><b class="num ${score >= 0.9 ? 'good' : score >= 0.65 ? 'meh' : 'badc'}">${Math.round(score * 100)}%</b><span>de semelhança. O range certo tem ${pct(tgt)}% das mãos; o seu, ${pct(rg.picked)}%.</span></div><ul class="gleg rl"><li><i class="hit"></i>Acertou</li><li><i class="miss"></i>Faltou</li><li><i class="extra"></i>Sobrou</li></ul><p class="sr-only">Faltou: ${Engine.ALL_CLASSES.filter(c => tgt.has(c) && !rg.picked.has(c)).map(handName).join(', ') || 'nada'}. Sobrou: ${Engine.ALL_CLASSES.filter(c => !tgt.has(c) && rg.picked.has(c)).map(handName).join(', ') || 'nada'}.</p>`
        : `<p class="rread num"><b id="rnow">Arraste o dedo</b><span><b id="rpct">${pct(rg.picked)}%</b> das mãos</span></p><label class="i-slider"><span>As mais fortes</span><output id="rtop">${rg.top}%</output><input type="range" min="0" max="100" value="${rg.top}" aria-label="Porcentagem das mãos mais fortes"></label><div class="picks">${QUICK.map(([n], i) => `<button data-q="${i}">${n}</button>`).join('')}<button data-clear>Limpar</button><button data-undo ${rg.antes ? '' : 'hidden'}>Desfazer</button></div>`}</section></div>
        <footer class="foot ${rg.checked ? 'two' : ''}">${rg.checked ? '<button class="btn dark" data-retry>Tentar de novo</button><button class="btn gold big" data-new>Outro desafio</button>' : `<button class="btn gold big" data-check ${rg.picked.size ? '' : 'disabled'}>Conferir</button>`}</footer>`);
      if (fica) l.el.querySelector('.body').scrollTop = y;
      const q = (s, fn) => l.el.querySelectorAll(s).forEach(b => { b.onclick = () => { UI.fx.tap(); fn(b); }; });
      q('[data-close]', () => l.close());
      q('[data-cfg]', config);
      q('[data-check]', () => { rg.checked = true; draw(); const b = l.el.querySelector('.body'); b.scrollTop = b.scrollHeight; l.el.querySelector('.rscore').focus({ preventScroll: true }); const g = l.el.querySelector('.rscore b').classList; UI.fx[g.contains('good') ? 'win' : g.contains('meh') ? 'ok' : 'bad'](); if (g.contains('good')) UI.rain(); });
      q('[data-retry]', () => { newRange(true); draw(); });
      q('[data-new]', () => { newRange(); draw(); });
      // limpar, um atalho ou o controle trocam a grade inteira de uma vez: um toque desfaz
      const guarda = () => { rg.antes = { picked: new Set(rg.picked), top: rg.top }; };
      q('[data-clear]', () => { if (!rg.picked.size) return; guarda(); rg.picked = new Set(); rg.top = 0; draw(true); });
      q('[data-undo]', () => { Object.assign(rg, rg.antes, { antes: null }); draw(true); });
      q('[data-q]', b => { guarda(); Engine.ALL_CLASSES.filter(QUICK[Number(b.dataset.q)][1]).forEach(c => rg.picked.add(c)); draw(true); });
      if (rg.checked) return;
      let mexendo = false;
      const g = l.el.querySelector('#pgrid'), upd = () => { l.el.querySelector('#rpct').textContent = pct(rg.picked) + '%'; l.el.querySelector('[data-check]').disabled = !rg.picked.size; };
      l.el.querySelector('input[type=range]').onchange = () => { mexendo = false; };
      l.el.querySelector('input[type=range]').oninput = (e) => { if (!mexendo) { mexendo = true; guarda(); l.el.querySelector('[data-undo]').hidden = false; } rg.top = Number(e.target.value); rg.picked = topPct(rg.top); l.el.querySelector('#rtop').textContent = rg.top + '%'; g.querySelectorAll('[data-c]').forEach(x => { const p = rg.picked.has(x.dataset.c); x.classList.toggle('in', p); x.setAttribute('aria-pressed', p); }); upd(); };
      let on = null; const now = l.el.querySelector('#rnow');
      const apply = (el) => { const c = el.dataset.c; now.textContent = handName(c); if (el.classList.contains('in') === on) return; if (on) rg.picked.add(c); else rg.picked.delete(c); el.classList.toggle('in', on); el.setAttribute('aria-pressed', on); upd(); };
      // Pela posição do dedo, e não pelo elemento: assim o vão entre as casas não interrompe a pintura
      const cellAt = (e) => { const r = g.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 13), y = Math.floor((e.clientY - r.top) / r.height * 13); return x >= 0 && x < 13 && y >= 0 && y < 13 ? g.children[y * 13 + x] : null; };
      g.onpointerdown = (e) => { const el = cellAt(e); if (!el) return; finger = true; on = !rg.picked.has(el.dataset.c); try { g.setPointerCapture(e.pointerId); } catch (_) {} apply(el); };
      g.onpointermove = (e) => { if (on === null) return; const c = cellAt(e); if (c) apply(c); };
      g.onpointerup = g.onpointercancel = () => { on = null; };
      // Teclado e leitor de tela: o clique sem dedo marca uma casa por vez
      let finger = false;
      g.onclick = (e) => { if (finger) { finger = false; return; } const c = e.target.closest('[data-c]'); if (!c) return; on = !rg.picked.has(c.dataset.c); apply(c); on = null; };
      g.onkeydown = (e) => { const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -13, ArrowDown: 13 }[e.key], i = [...g.children].indexOf(e.target); if (!step || i < 0) return; e.preventDefault(); const n = g.children[i + step]; if (!n || (Math.abs(step) === 1 && Math.floor(i / 13) !== Math.floor((i + step) / 13))) return; e.target.tabIndex = -1; n.tabIndex = 0; n.focus(); };
    };
    const config = () => {
      const sh = UI.sheet({ name: 'rcfg', label: 'Escolher o desafio', html: '' });
      const picks = (k, list, cur) => `<div class="picks" role="group">${list.map(([v, t]) => `<button data-p="${k}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${esc(t)}</button>`).join('')}</div>`;
      const paint = () => {
        sh.body.innerHTML = `<h2>Escolher o desafio</h2>${seg('mode', L.SO ? [['abrir', 'Abrir'], ['push', 'All-in']] : [['abrir', 'Cash: abrir'], ['push', 'Torneio: all-in']], rg.mode)}<div class="optrow"><b>Posição</b>${picks('behind', BEHIND, rg.behind)}</div>${rg.mode === 'push' ? `<div class="optrow"><b>Stack</b>${picks('stack', NashData.stacks.map(v => [v, v + ' BB']), rg.stack)}</div>` : ''}<button class="btn gold wide" data-ok>Montar o range</button>`;
        const reset = () => { rg.picked = new Set(); rg.checked = false; rg.top = 0; rg.antes = null; draw(); paint(); };
        onSeg(sh.body, (_k, v) => { if (v !== rg.mode) { rg.mode = v; reset(); } });
        sh.body.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => { UI.fx.tap(); if (String(rg[b.dataset.p]) === b.dataset.v) return; /* o que já vale não apaga a grade */ rg[b.dataset.p] = b.dataset.v === 'HU' ? 'HU' : Number(b.dataset.v); reset(); }; });
        sh.body.querySelector('[data-ok]').onclick = () => sh.close();
      };
      paint();
    };
    const go = () => draw();
    if (!(App.set().intros || {}).ranges) { go(); Aulas.intro('ranges', 'cash', null, 'Montar meu range', { pula: true }); } else go();
  }

  // ---------- analisar histórico ----------
  const REF = { vpip: ['Entra no pote (VPIP)', 0.18, 0.30], pfr: ['Aumenta no pré-flop (PFR)', 0.14, 0.25], threebet: ['3-bet', 0.05, 0.12], cbet: ['C-bet no flop', 0.5, 0.75], foldCbet: ['Desiste para c-bet', 0.35, 0.55] };
  const STREET = { pre: 'Pré-flop', flop: 'Flop', turn: 'Turn', river: 'River' };
  const kind = (f) => f === 'tournament' ? 'Torneio' : f === 'cash' ? 'Cash game' : 'Cash e torneio';
  const SUIT_WORD = { '♠': 'espadas', '♥': 'copas', '♦': 'ouros', '♣': 'paus' };
  const suitTxt = (t) => esc(t || '').replace(/([0-9TJQKA]{1,2})([♠♥♦♣])\uFE0E?/g, (_, r, s) => `<span class="hc s-${{ '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' }[s]}">${r === 'T' ? '10' : r}${Art.suit({ '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' }[s])}<span class="sr-only"> de ${SUIT_WORD[s]} </span></span>`);
  function decode(ab) {
    const u = new Uint8Array(ab);
    if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(u.subarray(2));
    if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder('utf-16be').decode(u.subarray(2));
    let z = 0; for (let i = 1; i < Math.min(u.length, 400); i += 2) if (u[i] === 0) z++;
    if (z > 50) return new TextDecoder('utf-16le').decode(u);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (_) { return new TextDecoder('windows-1252').decode(u); }
  }
  function hands(after) {
    const st = { report: null, last: null, meta: null, vez: 0, colado: '' }; // vez: voltar durante a análise cancela o resultado dela
    const l = UI.screen({ name: 'historico', label: 'Analisar histórico', felt: 'evolucao', onClose: () => { App.renderAll(); if (after) after(); } });
    const q = (s, fn) => l.el.querySelectorAll(s).forEach(b => { b.onclick = () => { UI.fx.tap(); fn(b); }; });
    const shell = (h) => { l.set(`${UI.head('Analisar histórico', { close: 'back' })}<div class="body">${h}</div>`); q('[data-close]', () => st.report ? home() : l.close()); };
    l.onBack = () => { if (!st.report) return; home(); return false; };
    function home(err = '') {
      st.report = null; st.vez++; const hist = Api.db.hands.slice().reverse().slice(0, 10);
      shell(`<section class="paper nowc"><div class="nt">${Art.pic('hands')}<div><h2>Seus erros nas mãos reais</h2><p class="small muted">Envie o histórico ${L.SO ? 'dos seus torneios' : 'do site'} e cada decisão sua é refeita com as contas do treino. Nada sai do aparelho.</p></div></div>${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}<button class="btn gold big wide" data-pick>Escolher arquivo</button><button class="btn flat wide" data-paste style="margin-top:12px">Colar o texto das mãos</button></section>
        <details class="paper det"><summary>Como pegar meu histórico</summary><div class="prose"><p><b>No celular:</b> abra o e-mail ou o .txt, selecione tudo, copie e toque em Colar o texto das mãos. Se vier um .zip, toque nele em Arquivos para extrair e escolha os .txt.</p><p><b>PokerStars:</b> peça ao suporte e envie aqui o e-mail (.eml) que eles mandam, ou pegue os .txt da pasta HandHistory do computador.</p><p><b>GGPoker:</b> abra o PokerCraft, escolha a sessão e baixe o histórico. Vem um .zip: extraia e envie os .txt.</p><p><b>Outros sites:</b> procure "hand history" nas configurações. O formato do PokerStars funciona.</p></div></details>
        ${hist.length ? `<h2>Análises anteriores</h2><div class="group">${hist.map((h, i) => `<button class="row" data-hist="${i}"><span class="tx"><b>${h.leaks && h.leaks[0] ? esc(h.leaks[0].title) : 'Nenhum erro claro'}</b><span class="small">${new Date(h.ts).toLocaleDateString('pt-BR')} · ${L.pl(h.hands, 'mão', 'mãos')} · ${kind(h.format)}</span></span>${Art.icon('chev')}</button>`).join('')}</div>` : ''}
        <p class="sub foottxt">Use depois de jogar. Consultar ajuda durante uma partida a dinheiro é proibido na maioria dos sites.</p>`);
      q('[data-pick]', async () => { const fs = await UI.pickFile('.txt,.eml,text/plain,message/rfc822', true); if (!fs.length) return; const out = []; for (const f of fs) { try { out.push(/\.zip$/i.test(f.name) ? { name: f.name, zip: true } : { name: f.name, text: decode(await f.arrayBuffer()) }); } catch (_) { out.push({ name: f.name, error: 'não consegui ler' }); } } analyze(out); });
      q('[data-paste]', () => { const sh = UI.sheet({ name: 'colar', label: 'Colar mãos', html: `<h2>Colar o texto</h2><label class="field">Texto do histórico, com uma ou mais mãos<textarea rows="8" spellcheck="false">${esc(st.colado)}</textarea></label><p class="err" role="alert" hidden>Cole o texto de pelo menos uma mão.</p><button class="btn gold wide" data-ok>Analisar</button>` }); sh.el.querySelector('[data-ok]').onclick = () => { const t = sh.el.querySelector('textarea').value; if (!t.trim()) { sh.el.querySelector('.err').hidden = false; return; } st.colado = t; sh.close(); analyze([{ name: 'texto colado', text: t }]); }; });
      q('[data-hist]', b => { st.report = hist[Number(b.dataset.hist)]; st.last = null; report(); });
    }
    const loading = (n) => shell(`<div class="deal-wait" role="status">${Art.chip(4, { text: '', cls: 'spin' })}<span>Analisando suas mãos…</span><span class="meter" style="width:220px"><i style="width:4%"></i></span><span class="small num" data-pg>0 de ${n}</span></div>`);
    const progress = (i, n) => { const b = l.el.querySelector('.deal-wait .meter i'); if (b) { b.style.width = Math.round(i / n * 100) + '%'; l.el.querySelector('[data-pg]').textContent = `${i} de ${n}`; } };
    const motivos = (r) => [r.nohero ? `${r.nohero} sem as suas cartas (mãos só observadas)` : '', r.cash ? `${r.cash} de cash game (aqui só entram mãos de torneio)` : '', r.game ? `${r.game} de outro jogo` : '', r.broken ? `${r.broken} incompletas ou em formato não reconhecido` : ''].filter(Boolean).join(', ');
    async function analyze(files, hero) {
      if (files) {
        const ok = files.filter(f => f.text), all = [], reasons = { game: 0, nohero: 0, broken: 0 }; let skipped = 0;
        for (const f of ok) { const p = HandHistory.parse(f.text), hs = L.SO ? p.hands.filter(h => h.tourn) : p.hands, fora = p.hands.length - hs.length; all.push(...hs); if (fora) { skipped += fora; reasons.cash = (reasons.cash || 0) + fora; } skipped += p.skipped; for (const k in p.reasons || {}) reasons[k] = (reasons[k] || 0) + p.reasons[k]; }
        if (!all.length) { const bad = files.filter(f => f.error), pq = motivos(reasons); return home(files.some(f => f.zip) && !ok.length ? 'Esse é um .zip. Extraia e escolha os .txt de dentro dele.' : bad.length ? `Não consegui abrir ${bad.map(f => f.name).join(', ')}.` : pq ? `Li o texto, mas nenhuma mão serve: ${pq}.` : 'Não encontrei mãos de Texas Hold\'em aí. Use o .txt do histórico ou o e-mail (.eml) com ele.'); }
        const seen = new Set(); st.last = all.filter(h => { const k = h.site + h.id; if (h.id && seen.has(k)) return false; seen.add(k); return true; });
        st.meta = { files: ok.map(f => f.name), skipped, reasons };
      }
      const vez = ++st.vez;
      loading(st.last.length);
      const rep = await HandHistory.analyzeAsync(st.last, { files: st.meta.files, skipped: st.meta.skipped, ...(hero ? { hero } : {}) }, progress);
      rep.skipReasons = st.meta.reasons;
      // Análise muito grande não cabe no aparelho: guarda com menos exemplos e, se preciso, sem a mão na mesa
      const corta = (n, mesa) => ({ ...rep, leaks: rep.leaks.map(x => ({ ...x, examples: x.examples.slice(0, n).map(e => mesa ? e : { ...e, replay: null }) })) });
      const pronta = corta(8, true); let salva = await Api.handsSave(pronta);
      if (salva.grande) salva = await Api.handsSave(corta(4, true));
      if (salva.grande) salva = await Api.handsSave(corta(4, false));
      if (salva.ok) { pronta.id = salva.id; st.colado = ''; } else UI.toast('Não consegui guardar esta análise. Ela vale só até você sair.');
      if (UI.find('historico') && st.vez === vez) { st.report = pronta; report(); } else if (salva.ok) UI.toast('Análise do histórico pronta.');
    }
    function report() {
      const rep = st.report, n = rep.stats || {}, others = (rep.heroCandidates || []).filter(c => c.name !== rep.hero).slice(0, 3);
      const leak = (x, i) => `<section class="paper leak"><div class="nt"><span class="rk num">${i + 1}</span><div><h3>${esc(x.title)}</h3><p class="small muted">${x.note ? esc(x.note) : `${L.pl(x.errors, 'vez', 'vezes')} em ${L.pl(x.opps, 'chance', 'chances')}${x.loss ? ` · cerca de ${L.num(x.loss, 1)} BB perdidos` : ''}`}</p></div></div><p>${esc(x.why)}</p><div class="lb">${x.examples.length ? `<button class="btn flat sm" data-ex="${esc(x.id)}">Ver ${L.pl(Math.min(8, x.examples.length), 'mão', 'mãos')}</button>` : ''}${x.train ? `<button class="btn ${i ? 'flat' : 'gold'} sm" data-tr="${esc(x.id)}">Treinar isso</button>` : ''}</div></section>`;
      const rows = Object.keys(REF).filter(k => n[k] !== null && n[k] !== undefined).map(k => { const [t, lo, hi] = REF[k], v = n[k]; return `<tr><td>${t}</td><td><b class="${v < lo || v > hi ? 'badc' : 'good'}">${L.fmtPct(v)}</b></td><td class="muted">${Math.round(lo * 100)} a ${Math.round(hi * 100)}%</td></tr>`; }).join('');
      shell(`<p class="sub">${L.pl(rep.hands, 'mão', 'mãos')} · ${kind(rep.format)}${rep.hero ? ` · você é ${esc(rep.hero)}` : ''}${rep.skipped ? ` · ${rep.skipped} de fora` : ''}</p>${rep.skipped && motivos(rep.skipReasons || {}) ? `<p class="sub">De fora: ${motivos(rep.skipReasons)}.</p>` : ''}
        ${rep.hands < 30 ? '<p class="warnp">Com menos de 30 mãos a sorte pesa muito. Trate como pista, não como diagnóstico.</p>' : ''}
        ${others.length && st.last ? `<p class="sub">Não é ${esc(rep.hero)}? ${others.map(c => `<button class="link" data-hero="${esc(c.name)}">Analisar ${esc(c.name)}</button>`).join(' ')}</p>` : ''}
        ${rep.leaks.length ? `<h2>O que você mais erra</h2>${rep.leaks.slice(0, 3).map(leak).join('')}${rep.leaks.length > 3 ? `<details class="moredet"><summary>Mais ${L.pl(rep.leaks.length - 3, 'ponto', 'pontos')}</summary>${rep.leaks.slice(3).map((x, i) => leak(x, i + 3)).join('')}</details>` : ''}` : `<div class="paper empty">${Art.pic('nota')}<h3>Nenhum erro claro</h3><p class="muted">${rep.hands < 50 ? 'Com uma sessão inteira a análise fica mais confiável.' : 'Bom trabalho!'}</p></div>`}
        ${rows && n.n && n.n.hands >= 20 ? `<h2>Seus números</h2><section class="paper prose"><table><thead><tr><th></th><th>Você</th><th>Normal</th></tr></thead><tbody>${rows}</tbody></table></section>` : ''}
        ${rep.id || !st.last ? `<button class="btn dark wide" data-del>Excluir esta análise</button>` : ''}`);
      const by = (id) => rep.leaks.find(x => x.id === id);
      q('[data-tr]', b => { const t = (HandHistory.LEAKS[b.dataset.tr] || by(b.dataset.tr)).train; UI.closeAll(); Treino.start(t[0], t[1], t[2]); });
      q('[data-ex]', b => examples(by(b.dataset.ex)));
      q('[data-hero]', b => analyze(null, b.dataset.hero));
      q('[data-del]', async () => { if (await UI.ask({ title: 'Excluir esta análise?', text: 'O arquivo original continua com você.', yes: 'Excluir', danger: true })) { await Api.handsDelete(rep.id); home(); } });
    }
    function examples(x) {
      const sh = UI.sheet({ name: 'exemplos', label: x.title, html: `<h2>${esc(x.title)}</h2><div class="exs">${x.examples.map((e, j) => `<article><p class="exh"><b>${suitTxt(e.cards)}</b> <span class="small muted">${esc(e.pos || '')}${e.stackBB ? ` · ${L.num(e.stackBB, 0)} BB` : ''}${e.street && e.street !== 'pre' ? ` · ${STREET[e.street]}` : ''}</span> ${e.board ? suitTxt(e.board) : ''}</p><p>${Art.textSuits(esc(e.text))}</p>${e.replay ? `<button class="btn flat sm" data-rp="${j}">Ver na mesa</button>` : ''}</article>`).join('')}</div>` });
      sh.el.querySelectorAll('[data-rp]').forEach(b => { b.onclick = () => replay(x.examples[Number(b.dataset.rp)]); });
    }
    home();
  }
  // A mão do histórico na mesa, decisão por decisão, até o erro
  function replay(e) {
    const R = e.replay; let f = R.frames.length - 1;
    const l = UI.screen({ name: 'replay', label: 'A mão na mesa', cls: 'train', felt: 'treinar' });
    const draw = () => {
      const fr = R.frames[f], last = f === R.frames.length - 1, n = fr.seats.length;
      const ex = { title: STREET[fr.street], hero: R.hero, board: fr.board, format: R.tourn ? 'tournament' : 'cash', module: 'hands', table: { n, seats: fr.seats, pot: fr.pot, dealer: n === 2 ? 'SB' : 'BTN' } };
      l.set(`${UI.head(`Decisão ${f + 1} de ${R.frames.length}`, { close: 'back' })}<div class="mesa-wrap">${Mesa.html(ex, { deal: false, units: 'bb' })}</div><div class="dock"><p class="rlog">${fr.log.length ? fr.log.map(a => a.street ? `<b class="st">${Mesa.codes(esc(a.text))}</b>` : `<span><b>${esc(a.pos)}</b> ${esc(a.text)}</span>`).join(' ') : 'Ninguém agiu antes de você.'}</p><p class="ryou ${last ? 'err' : ''}">${last ? `<b>Você ${esc(R.heroDid || '')}</b> ${esc(e.text)}` : '<b>Sua vez de decidir</b>'}</p><div class="opts n2"><button class="btn opt" data-p ${f === 0 ? 'disabled' : ''}>Antes</button><button class="btn opt" data-n ${last ? 'disabled' : ''}>Depois</button></div></div>`);
      Mesa.settle(l.el);
      l.el.querySelector('[data-close]').onclick = () => l.close();
      l.el.querySelector('[data-p]').onclick = () => { f--; draw(); }; l.el.querySelector('[data-n]').onclick = () => { f++; draw(); };
    };
    draw();
  }
  return { module, drill, task, review, hands, ranges };
})();
