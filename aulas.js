// Aulas: a tela que passa a aula de cada treino e os textos do Aprender (os mesmos do app de Windows).
const Aulas = (() => {
  const L = Logic, { esc } = UI;
  // Os textos nasceram no app de Windows: troca o que só faz sentido com mouse e teclado.
  const SWAP = [[/, com borda azul\./g, ', com as cartas abertas.'], [/em azul, as que entram/g, 'em verde, as que entram'], [/A tecla M guarda qualquer mão/g, 'O marcador ao lado de "Próxima mão" guarda qualquer mão'], [/Clique em "Enviar arquivos"/g, 'Toque em "Escolher arquivo"'], [/Clique em <b>Comparar<\/b>/g, 'Toque em <b>Conferir</b>'], [/Em "Comparar"/g, 'Em "Conferir"'], [/"Ver as contas"/g, '"As contas"'], [/Os tracinhos no card do treino mostram/g, 'A ficha colorida na carta do treino mostra'], [/"Revisar 10 agora"/g, '"Revisar agora"'], [/\bClique\b/g, 'Toque'], [/\bclique\b/g, 'toque'], [/\bclicar\b/g, 'tocar'], [/estão no topo, destacados/g, 'aparecem primeiro, destacados'], [/ \(V\)/g, ''], [/<li>Use "← Anterior"[^<]*<\/li>/g, '']];
  const mob = (h) => Art.textSuits(SWAP.reduce((s, [a, b]) => s.replace(a, b), String(h)));

  // Nos textos também, as jogadas têm o nome dos botões. Ficam como estão os que ensinam a palavra em inglês
  const texto = (t) => mob(['termos', 'regras', 'mesa'].includes(t.id) ? t.html({}) : Simples.nomes(t.html({})));

  // Se a aula se abre sozinha antes do treino, na primeira vez. A de pot odds não: era a primeira coisa que aparecia para quem
  // acabava de chegar. Ela fica no Aprender e na folha da fase, a menos que a pessoa peça todas as aulas de volta nos Ajustes
  // Quem pulou a aula não a vê abrir sozinha de novo, mas ela não conta como vista nem cumpre a tarefa da rotina
  const pulou = (module) => !!(App.set().puladas || {})[module];
  const sozinha = (module, format) => Intros.has(module) && !Intros.seen(App.set().intros || {}, module, format) && !pulou(module) && (module !== 'potodds' || !!App.set().aulas);

  // Quem respondeu que nunca jogou vê "Como se joga" antes das primeiras fases, uma vez só, e pode pular
  const novato = () => { const s = App.set(); return (s.quiz || {}).exp === 'zero' && !Intros.seen(s.intros || {}, 'comojoga', 'tournament') && !pulou('comojoga') && !(s.read || {}).regras; };

  // No torneio valem as aulas curtas do celular (licoes.js); as de intros.js, as mesmas do Windows, ficam para o cash
  const pega = (m, f) => ((Engine.SO_TORNEIO || f === 'tournament') && Licoes.get(m)) || Intros.get(m, f || 'cash');
  const ESPERA = { toca: 'Toque nas cartas', arrasta: 'Arraste a ficha', abas: 'Toque em cada um', raio: 'Escolha uma resposta', moeda: 'Jogue a moeda', acha: 'Toque na grade' };

  // after: ao concluir. quit: ao sair no meio (não marca como vista). pula: a aula abre antes de jogar e dá para pular
  // treinar: a aula veio da aba Aprender, e no fim dá para ir direto ao treino
  function intro(module, format, after, doneLabel = 'Começar o treino', { quit, pula = false, treinar = false } = {}) {
    const d = pega(module, format);
    if (!d) return after && after();
    const chave = Intros.key(module, format || 'cash'), onde = d.slides[0].html ? chave : 'c:' + chave, pos = { ...(App.set().aulaPos || {}) };
    const revendo = Intros.seen(App.set().intros || {}, module, format || 'cash'), feitas = new Set(), guia = Tutorial.FOR_MODULE[module];
    let i = Math.min(pos[onde] || 0, d.slides.length - 1), ans = null, dir = '', fim = false, joga = false, salta = false; // quem saiu no meio volta para a mesma tela
    const guarda = (k) => { if (k) pos[onde] = k; else delete pos[onde]; App.save({ aulaPos: { ...pos } }); };
    const leave = () => { App.save({ intros: { ...(App.set().intros || {}), [chave]: true } }); if (pos[onde]) guarda(0); if (L.aulaFeita(module)) L.tick(); };
    const l = UI.screen({ name: 'aula', label: 'Aula', cls: 'aula', felt: 'aprender', onBack: () => { if (i > 0) { move(-1); return false; } }, onClose: () => { if (!fim) return quit && quit(); if (salta) App.save({ puladas: { ...(App.set().puladas || {}), [module]: true } }); else leave(); if (after) after(); if (joga) Treino.start(module, format || 'cash'); } });
    const conclui = () => { fim = true; l.close(); };
    function move(k) {
      const s = d.slides[i];
      if (k > 0) {
        if (s.try && ans === null) return;
        if (i === d.slides.length - 1) return conclui();
        i++; dir = ''; guarda(i);
      } else { if (!i) return; i--; dir = 'rev'; }
      ans = null; draw();
    }
    // As partes que mudam de uma aula para a outra: o texto com pergunta, ou a frase com algo para fazer
    const corpo = (s) => s.html ? mob(`${s.html}${(s.steps || []).length ? `<ol class="i-steps">${s.steps.map((x, k) => `<li style="--k:${k}">${x}</li>`).join('')}</ol>` : ''}${s.close || ''}${s.after || ''}`) : `${s.p ? `<p>${s.p}</p>` : ''}${s.v || ''}${s.faz ? Licoes.html(s.faz) : ''}`;
    const pergunta = (T) => `<p class="i-q">${mob(T.q)}</p>${UI.qopts(T.opts, ans, 'ia')}${ans !== null ? `<div class="qwhy ${T.opts[ans][1] ? 'ok' : ''}" tabindex="-1"><b>${T.opts[ans][1] ? 'Isso mesmo!' : 'Não exatamente.'}</b> ${mob(T.why)}</div>` : ''}`;
    function draw(same = false) {
      const s = d.slides[i], n = d.slides.length, last = i === n - 1, T = s.try, F = s.faz, wait = T ? ans === null : !!F && !revendo && !feitas.has(i), novo = pula && !i && module !== 'comojoga' && !Intros.seen(App.set().intros || {}, 'comojoga', 'tournament') && !(App.set().read || {}).regras && (App.set().quiz || { exp: 'zero' }).exp === 'zero';
      const y = same ? l.el.querySelector('.body').scrollTop : 0, segue = last ? (treinar ? 'Treinar agora' : doneLabel) : 'Continuar';
      l.set(`<header class="head"><button class="iconbtn" data-close aria-label="Sair da aula">${Art.icon('x')}</button><span class="prog" role="img" aria-label="Tela ${i + 1} de ${n}" style="--p:${wait ? 0.5 : 1}">${d.slides.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'on' : ''}"></i>`).join('')}</span><span style="width:44px"></span></header>
        <div class="body">${i === 0 ? `<div class="cap">${Art.pic(module)}<span><b>${esc(d.title)}</b><span class="small">${esc(d.sub)}</span></span></div>` : ''}
        <article class="paper prose ${same ? 'again' : dir}"><h2 tabindex="-1">${mob(s.t)}</h2>${corpo(s)}${T ? pergunta(T) : ''}</article>${novo ? `<button class="btn dark wide" data-regras>Nunca jogou? Veja como se joga</button>` : ''}${last && !s.html && guia ? '<button class="link maisaula" data-guia>Ver a explicação completa</button>' : ''}</div>
        <footer class="foot ${i ? 'two' : ''}">${i ? `<button class="btn dark" data-prev aria-label="Voltar uma tela">${Art.icon('back')}</button>` : ''}<button class="btn gold big" data-next ${wait ? 'disabled' : ''}>${wait ? (F ? ESPERA[F.tipo] || segue : 'Escolha uma resposta') : segue}</button>${treinar && last && (F || !wait) ? `<button class="btn dark fim" data-conclui ${wait ? 'hidden' : ''}>${doneLabel}</button>` : ''}${pula && !i && !last ? '<button class="btn dark" data-pula>Pular a aula</button>' : ''}</footer>`);
      if (s.bind) s.bind(l.el.querySelector('article'));
      marca(l.el.querySelector('article'));
      const q = (x) => l.el.querySelector(x), b = q('.body'), vai = q('[data-next]'), segueAula = () => { UI.fx.tap(); joga = treinar && last; move(1); };
      const mostra = (w) => { if (!w) return; const r = w.getBoundingClientRect(), R = b.getBoundingClientRect(); if (r.bottom > R.bottom - 12) b.scrollBy({ top: r.bottom - R.bottom + 28, behavior: UI.still() ? 'auto' : 'smooth' }); };
      q('[data-close]').onclick = () => l.close();
      vai.onclick = segueAula;
      if (q('[data-conclui]')) q('[data-conclui]').onclick = () => { UI.fx.tap(); conclui(); };
      if (q('[data-regras]')) q('[data-regras]').onclick = () => { UI.fx.tap(); intro('comojoga', format, () => draw(true), 'Voltar para a aula'); };
      if (q('[data-guia]')) q('[data-guia]').onclick = () => { UI.fx.tap(); if (T ? ans !== null : !F || revendo || feitas.has(i)) leave(); article(guia); };
      if (q('[data-prev]')) q('[data-prev]').onclick = () => move(-1);
      if (q('[data-pula]')) q('[data-pula]').onclick = () => { UI.fx.tap(); salta = true; conclui(); };
      l.el.querySelectorAll('[data-ia]').forEach(o => { o.onclick = () => { ans = Number(o.dataset.ia); UI.fx[T.opts[ans][1] ? 'ok' : 'bad'](); draw(true); }; });
      // O botão dourado acompanha o que a pessoa faz na tela: espera, anda dentro dela ou segue a aula
      if (F) {
        const botao = (txt, liga, fn) => { vai.textContent = txt; vai.disabled = !liga; vai.onclick = fn; };
        Licoes.liga(q('.faz'), F, {
          espera: () => { if (wait) botao(ESPERA[F.tipo], false, segueAula); else botao(segue, true, segueAula); },
          passo: (txt, fn) => { botao(txt, true, () => { UI.fx.tap(); fn(); }); mostra(q('.lz-diz')); },
          fim: () => { feitas.add(i); botao(segue, true, segueAula); q('.prog').style.setProperty('--p', 1); if (q('[data-conclui]')) q('[data-conclui]').hidden = false; const w = q('.lz-diz'); if (w) marca(w, 1); mostra(w && w.textContent ? w : null); },
        });
      }
      b.scrollTop = y;
      const w = same && q('.qwhy'); mostra(w);
      (w || q('article h2')).focus({ preventScroll: true });
    }
    draw();
    return l;
  }

  // ---------- o que uma palavra quer dizer ----------
  // A primeira vez que um termo aparece num texto, ele vira um botão (no máximo três por texto) que abre a explicação
  const PALAVRAS = [['vilao', /\bvilão\b/i], ['potodds', /\bpot odds\b/i], ['equity', /\bequity\b/i], ['foldeq', /\bfold equity\b/i], ['range', /\brange\b/i], ['outs', /\bouts\b/i], ['spr', /\bSPR\b/], ['mdf', /\bMDF\b/], ['icm', /\bICM\b/], ['ev', /\bEV\b/], ['3bet', /\b3-bet\b/i], ['cbet', /\bc-bet\b/i], ['draw', /\bdraw\b/i], ['board', /\bboard\b/i], ['kicker', /\bkicker\b/i], ['stack', /\bstack\b/i], ['limp', /\blimp\b/i]];
  function marca(el, max = 3) {
    let n = 0;
    const nos = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (x) => x.parentElement.closest('button, h2, h3, table, .cmp, .sr-only, .calc, .i-spot, .potbar, .rgrid, .i-leg, .rlegend, svg') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT }), lista = []; while (nos.nextNode()) lista.push(nos.currentNode);
    for (const [id, re] of PALAVRAS) {
      if (n >= max) return; if (!Onboarding.termById[id]) continue;
      for (let k = 0; k < lista.length; k++) {
        const m = re.exec(lista[k].data); if (!m) continue;
        const resto = lista[k].splitText(m.index), depois = resto.splitText(m[0].length), b = document.createElement('button'); b.className = 'gl'; b.dataset.termo = id; b.textContent = m[0];
        resto.replaceWith(b); b.onclick = () => { UI.fx.tap(); termo(id); }; lista.splice(k + 1, 0, depois); n++; break;
      }
    }
  }
  function termo(id) {
    const x = Onboarding.termById[id], t0 = App.S.training;
    const sh = UI.sheet({ name: 'termo', label: x.name, html: `<h2>${esc(x.name)}</h2><p>${mob(x.simple)}</p><p class="muted"><b>Exemplo:</b> ${mob(x.example)}</p><button class="btn flat wide" data-ok>Voltar</button>`, onClose: () => { if (t0 && !t0.answered) t0.t0 = Date.now(); } });
    sh.el.querySelector('[data-ok]').onclick = () => { UI.fx.tap(); sh.close(); };
  }

  const keys = (el) => { el.querySelectorAll('.calc-out').forEach(o => { o.setAttribute('aria-live', 'polite'); o.setAttribute('aria-atomic', 'true'); }); el.querySelectorAll('input:not([type=range])').forEach(i => { i.inputMode = ['va-wr', 'icm-st', 'icm-pay'].includes(i.id) ? 'text' : 'decimal'; /* o teclado de números do iPhone não tem o sinal de menos nem espaço */ i.autocomplete = 'off'; i.onfocus = () => { i.select(); if (innerHeight < 700) { const c = i.closest('.calc'); if (c) setTimeout(() => c.scrollIntoView({ block: 'start' }), 250); } }; /* com o teclado aberto a conta continua à vista */ }); };

  // Um texto do Aprender. only = só estes termos do glossário; onDone = tarefa da rotina cumprida
  const TOOL = { hands: () => Ferramentas.hands(), ranges: () => Ferramentas.ranges(), review: () => Ferramentas.review(), stats: () => { UI.closeAll(); App.go('perfil', 'evolucao'); } };
  function article(id, { only, onClose, done, onDone } = {}) {
    const t = Tutorial.TOPICS.find(x => x.id === id) || Tutorial.TOPICS[0];
    const training = !!UI.find('treino');
    // A leitura de hoje da rotina, aberta por outro caminho: dá para marcar daqui mesmo
    if (!only && !onDone && !training && L.pendente('learn', id) >= 0) { done = 'Li, marcar na rotina'; onDone = () => { L.marca('learn', id); L.tick(); App.renderAll(); }; }
    // Tarefa de termos: só os de hoje, e não o glossário inteiro
    const html = only ? only.map(x => Onboarding.termById[x]).map(x => `<section class="term"><h3>${esc(x.name)}</h3><p>${mob(x.simple)}</p><p class="ex"><b>Exemplo:</b> ${mob(x.example)}</p></section>`).join('') : texto(t);
    const title = only ? (only.length > 1 ? 'Termos de hoje' : 'Termo de hoje') : Simples.nomes(t.title);
    const l = UI.screen({ name: 'artigo', label: esc(title), cls: 'artigo', felt: 'aprender', onClose, html: `${UI.head(esc(title), { close: 'back' })}<div class="body"><article class="paper prose">${html}</article>${only ? '<button class="btn dark wide" data-topic="termos">Ver o glossário inteiro</button>' : ''}</div>${done ? `<footer class="foot"><button class="btn gold big wide" data-done>${done}</button></footer>` : ''}` });
    const el = l.el, all = (s, fn) => el.querySelectorAll(s).forEach(b => { b.onclick = () => { UI.fx.tap(); fn(b); }; });
    if (id === 'termos' && !only) { // o glossário é longo: um índice no topo leva direto à palavra
      const art = el.querySelector('article'), ts = Onboarding.TERMS.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      const ix = UI.el(`<nav class="picks indice" aria-label="Índice">${ts.map(x => `<button data-ir="${x.id}">${esc(x.name)}</button>`).join('')}</nav>`);
      art.insertBefore(ix, art.querySelector('.glossary'));
      ix.onclick = (e) => { const b = e.target.closest('[data-ir]'); if (!b) return; UI.fx.tap(); const s = art.querySelector('#term-' + b.dataset.ir), h = s.querySelector('h3'); s.scrollIntoView({ block: 'start', behavior: UI.still() ? 'auto' : 'smooth' }); h.tabIndex = -1; h.focus({ preventScroll: true }); };
    }
    if (t.bind && !only) t.bind(el.querySelector('article'));
    keys(el);
    all('[data-close]', () => l.close());
    all('[data-done]', () => { if (onDone) onDone(); l.close(); });
    all('[data-topic]', b => article(b.dataset.topic));
    all('[data-guide-train]', b => { if (training) return l.close(); if (onDone) onDone(); UI.closeAll(); Treino.start(b.dataset.guideTrain, App.set().format); });
    all('[data-guide-tool]', b => { if (training) return UI.toast('Termine o treino para abrir esta ferramenta.'); (TOOL[b.dataset.guideTool] || (() => {}))(); });
    if (!only && !App.set().read[id]) App.save({ read: { ...App.set().read, [id]: true } });
    return l;
  }
  // A calculadora de um texto, sozinha na tela; a explicação fica num "Entender a conta"
  function calc(id) {
    const t = Tutorial.TOPICS.find(x => x.id === id), box = UI.el(`<div>${texto(t)}</div>`), row = box.querySelector('.calc-row');
    if (!row) return article(id);
    let c = box.querySelector('.calc');
    if (!c) { c = UI.el('<div class="calc"></div>'); const g = row.nextElementSibling; row.replaceWith(c); c.append(row, g); }
    const l = UI.screen({ name: 'calc', label: esc(t.title), felt: 'aprender', html: `${UI.head(esc(t.title), { close: 'back' })}<div class="body"><article class="paper prose calcp"></article></div>` });
    const art = l.el.querySelector('article'), det = UI.el('<details class="det"><summary>Entender a conta</summary></details>');
    const h = c.previousElementSibling; if (!c.querySelector('h3') && h && h.tagName === 'H3') c.prepend(h);
    art.append(c); while (box.firstChild) det.append(box.firstChild); art.append(det);
    if (t.bind) t.bind(art);
    l.el.querySelector('[data-close]').onclick = () => l.close();
    const $ = (s) => art.querySelector(s);
    if (id === 'preflop') { // "Push/fold" abre no torneio; stack e ante só aparecem quando valem
      const f = $('#pf-fmt') || $('.calc select'), sync = () => { art.querySelectorAll('.calc-row label').forEach((x, k) => { if (k > 1) x.hidden = f.value === 'cash' || f.value === 'open'; }); };
      const push = [...f.options].find(o => o.value === 'push' || /push|torneio/i.test(o.text)); if (push) { f.value = push.value; f.dispatchEvent(new Event('change', { bubbles: true })); f.dispatchEvent(new Event('input', { bubbles: true })); }
      f.addEventListener('change', sync); sync();
    }
    if (id === 'icm') { // uma linha por jogador, com o prêmio à direita
      const out = $('#icm-out'), rows = () => { const ls = out.innerHTML.split('<br>').map(x => /^(.+?): (.+?) → (.+)$/.exec(x)); if (ls.every(Boolean)) out.innerHTML = `<ul class="icmr">${ls.map(m => `<li><span><b>${m[1]}</b><span class="small muted">${m[2]}</span></span>${m[3]}</li>`).join('')}</ul>`; };
      art.querySelectorAll('.calc input').forEach(i => i.addEventListener('input', rows)); rows();
    }
    art.querySelectorAll('[data-topic]').forEach(b => { b.onclick = () => article(b.dataset.topic); });
    keys(art);
    return l;
  }
  return { intro, pega, sozinha, novato, article, calc, mob, marca, termo };
})();
