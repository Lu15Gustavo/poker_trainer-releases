// O treino: gera a mão, mostra a mesa, recebe a resposta e explica. Também cuida das fases da Jornada,
// do desafio do dia, da revisão de erros e do resumo da sessão.
const Treino = (() => {
  const L = Logic, X = Exercises, { esc, seg, onSeg } = UI;
  const T = () => App.S.training;
  let layer = null, timer = null, auto = null;

  // ---------- gerador em segundo plano (com plano B na própria página) ----------
  const Gen = (() => {
    let w = null, dead = false, seq = 0; const wait = new Map();
    const local = (kind, args) => new Promise((ok) => setTimeout(() => ok(kind === 'daily' ? X.daily(...args) : X.generate(...args)), 20));
    const fail = () => { dead = true; if (w) { try { w.terminate(); } catch (_) {} w = null; } for (const [, j] of wait) local(j.kind, j.args).then(j.ok); wait.clear(); };
    const boot = () => { try { w = new Worker('worker.js?v=' + BUILD.id); w.onmessage = (e) => { const j = wait.get(e.data.id); if (!j) return; wait.delete(e.data.id); if (e.data.error) local(j.kind, j.args).then(j.ok); else j.ok(e.data.ex); }; w.onerror = fail; } catch (_) { dead = true; } };
    return { aquece() { if (!w && !dead) boot(); }, ask(kind, ...args) { if (!w && !dead) boot(); if (dead) return local(kind, args); return new Promise((ok) => { const id = ++seq; wait.set(id, { kind, args, ok }); w.postMessage({ id, kind, args }); setTimeout(() => { if (wait.has(id)) fail(); }, 15000); }); } };
  })();

  const stop = () => { clearInterval(timer); clearTimeout(auto); timer = auto = null; };
  const newSession = (o) => ({ session: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, n: 0, ok: 0, played: 0, timeouts: 0, log: [], mistakes: [], history: [], streak: 0, best: 0, ex: null, answered: false, chosen: null, tab: 'why', hoje: !!App.S.hoje, ...o });
  const midHand = (t) => !t.daily && !!(t.ex && t.ex.next && t.ex.next.length); // no desafio, cada degrau é a mão sorteada do dia
  const ladder = (t) => Stats.dailyLadder(App.results(), t.daily, X.DAILY_STEPS); // a do dia em que começou, mesmo depois da meia-noite
  const plain = (ex) => { const { next, ...rest } = ex; return rest; };
  // tarefa: o treino aberto pela rotina acaba quando ela se cumpre. t.prog: quanto dela já foi feito
  const progresso = (t) => { const k = t.tarefa, p = L.routine(); if (!k || !p || p.created !== k.id || p.day !== k.dia) return null; const x = L.todayTasks()[k.i]; return x ? x.pr : null; };
  const sessionDone = (t) => (t.len > 0 && t.played >= t.len) || !!(t.prog && t.prog.done);
  const facil = (t) => !!(t && t.fase && t.fase.n <= Fases.FACEIS);
  const faseDone = (t) => !!t.fase && (t.vidas <= 0 || (sessionDone(t) && !midHand(t)));

  // ---------- entradas ----------
  // Na primeira vez a aula vem antes. Quem sai no meio dela não cai dentro do treino.
  function comAula(module, format, t, label, pula) {
    if (!pula && facil(t) && Aulas.novato()) return Aulas.intro('comojoga', format, () => comAula(module, format, t, label), label, { pula: true, quit: App.entrada });
    const run = () => { App.S.training = t; open(); next(); };
    // o quiz já mostrou que a pessoa domina o tema: no treino livre a aula não se abre sozinha (na Jornada, sim)
    if (!pula && (t.fase || !L.base() || L.startLevel(module) < 3) && Aulas.sozinha(module, format)) return Aulas.intro(module, format, run, label, { pula: true, quit: App.entrada });
    run();
  }
  function start(module, format, subtype, force, tarefa, maos) {
    const t = newSession({ module, format, subtype, force: force || null, len: tarefa ? 0 : maos || App.set().sessionLen || 0, tarefa });
    t.prog = progresso(t); if (!t.prog || t.prog.done) t.tarefa = t.prog = null; // tarefa já feita: é um treino livre
    comAula(module, format, t, 'Começar o treino');
  }
  // Uma fase da Jornada: poucas mãos, 3 corações, dificuldade da fase
  function fase(f, semAula) {
    const t = newSession({ module: f.m, format: f.format, fase: f, vidas: Fases.VIDAS, len: f.maos, base: Math.random().toString(36).slice(2, 8) });
    comAula(f.m, f.format, t, 'Começar a fase', semAula);
  }
  // A prova para pular fases: uma mão de cada assunto, todas no mesmo nível, sem corações
  function salto() {
    App.S.training = newSession({ module: 'mix', format: App.set().format, salto: Fases.assuntos(), len: Fases.SALTO.maos, base: Math.random().toString(36).slice(2, 8) });
    open(); next();
  }
  function daily() {
    const lad = L.ladder();
    if (lad.done) return dailyEnd();
    comAula('daily', 'cash', newSession({ module: 'daily', daily: L.todayKey(), step: lad.step, session: 'daily-' + L.todayKey(), len: 0 }), 'Jogar o desafio');
  }
  // after: tarefa da rotina, que só conta com a revisão terminada. volta: a fase de onde vieram os erros.
  // livres: mãos revistas antes da data. O acerto adiantado não muda a data; o erro conta como sempre
  function review(items, { after, volta } = {}) {
    if (!items.length) return;
    const ids = items.map(x => x.id).filter(Boolean), livres = new Set(ids.filter(id => { const r = Api.db.reviews.find(x => x.id === id); return r && !L.isDue(r); }));
    App.S.training = newSession({ module: 'review', review: true, queue: items.slice(), total: items.length, session: 'review', len: 0, after, volta, ids, livres, so: ids.length > 0 && livres.size === ids.length });
    open(); next();
  }
  function runAction(a, fmt) {
    if (a.kind === 'task') return Ferramentas.task(a.i);
    if (a.kind === 'review') return review(L.dueReviews().slice(0, L.teto()));
    if (a.kind === 'weak') return start(a.weak.module, a.weak.format, a.weak.subtype);
    return start(a.module, fmt);
  }

  // ---------- tela ----------
  function open() {
    if (layer && UI.find('treino') === layer) return;
    layer = UI.screen({ name: 'treino', label: 'Treino', cls: 'train', felt: 'treinar', onClose: () => { stop(); layer = null; const day = L.tick() || App.S.dia; App.S.dia = false; App.renderAll(); if (day) { UI.fx.win(); UI.rain(); UI.toast('Rotina de hoje completa!'); } App.entrada(); }, onBack: () => { leave(); return false; } });
    if (T().ex) draw();
  }
  async function leave() {
    const t = T();
    if (!layer) return;
    clearTimeout(auto); const barra = layer.el.querySelector('.res .auto'); if (barra) barra.remove(); // quem está saindo não é levado para a próxima mão
    if (t && t.fase && !t.over) {
      if (faseDone(t)) return faseEnd();
      if (t.played && !await UI.ask({ title: 'Sair da fase?', text: 'As respostas ficam guardadas, mas a fase recomeça do início.', yes: 'Sair da fase', no: 'Continuar jogando', fica: true })) return;
      if (T() === t) App.S.training = null;
      return layer && layer.close();
    }
    if (t && t.salto && !t.over) {
      if (sessionDone(t)) return saltoEnd();
      if (t.played && !await UI.ask({ title: 'Sair da prova?', text: 'A Jornada continua como está. Dá para fazer outra prova quando quiser.', yes: 'Sair da prova', no: 'Continuar', fica: true })) return;
      if (T() === t) App.S.training = null;
      return layer && layer.close();
    }
    if (!t || t.over || (!t.played && !t.answered)) { if (t && !t.over && !t.ex) App.S.training = null; if (t && !t.played) App.S.training = null; return layer.close(); }
    if (t.review && t.answered && !t.queue.length) return reviewEnd(); // a última já foi respondida: mostra o resultado
    if (t.review || t.daily) { App.S.training = null; return layer.close(); }
    summary();
  }
  const makeKey = (mod, t) => [mod, t.format, t.subtype || '', t.fase ? 'fase' : L.levelOf(mod, t.format), t.force ? JSON.stringify(t.force) : ''].join('|');
  // i: a posição da mão pedida. Na Jornada é ela que diz o quanto a mão é difícil
  function request(t, i = t.played) {
    if (t.salto) { const mod = t.salto[i]; return { mod, key: 's' + i, p: Gen.ask('gen', mod, t.format, null, Fases.SALTO.nivel, {}) }; }
    const mod = t.module === 'mix' ? Engine.pick(L.TRACK) : t.module, key = makeKey(mod, t);
    if (t.fase) { const h = Fases.mao(t.fase, mod, i); if (mod === 'potodds' && t.fase.n <= 3 && (App.set().quiz || {}).exp === 'zero') h.tipo = 'call_fold'; /* quem nunca jogou ainda não viu a conta da equity mínima */ return { mod, key, p: Gen.ask('gen', mod, t.format, h.tipo, h.lv, { pace: h.ritmo, facil: h.facil }) }; }
    return { mod, key, p: Gen.ask('gen', mod, t.format, t.subtype, L.levelOf(mod, t.format), t.force ? { force: t.force } : {}) };
  }
  async function next() {
    const t = T(); if (!t) return;
    stop();
    Object.assign(t, { answered: false, chosen: null, tab: 'why', marked: false, up: null });
    if (t.review) { t.item = t.queue.shift(); if (!t.item) return reviewEnd(); t.ex = t.item.ex; t.format = t.ex.format; return show(t); }
    if (midHand(t)) { const rest = t.ex.next; t.ex = rest[0]; t.ex.next = rest.slice(1); return show(t); }
    let job;
    if (t.daily) job = t.pre && t.pre.key === 'd' + t.step ? t.pre : { key: 'd' + t.step, p: Gen.ask('daily', t.daily, t.step) };
    else job = t.pre && t.pre.key === (t.salto ? 's' + t.played : makeKey(t.pre.mod, t)) ? t.pre : request(t);
    t.pre = null; t.ex = null;
    const slow = setTimeout(() => { if (layer && T() === t && !t.ex && !t.over) layer.set(`${bar(t)}<div class="deal-wait" role="status">${Art.chip(4, { text: '', cls: 'spin' })}<span>${t.daily ? `Preparando o degrau ${t.step + 1}…` : 'Embaralhando…'}</span></div>`), bindBar(t); }, 140);
    const ex = await job.p;
    clearTimeout(slow);
    if (T() !== t || !layer || t.over) return;
    t.ex = ex; if (t.daily) t.format = ex.format;
    show(t);
  }
  function show(t) { t.t0 = Date.now(); t.shownAt = Date.now(); draw(); const q = layer.el.querySelector('.q'); if (q && !layer.el.querySelector('.tip')) q.focus({ preventScroll: true }); if (t.fase || t.salto) prefetch(t, t.played + 1); }
  // Adianta a próxima mão enquanto a pessoa lê a explicação. Na Jornada, já enquanto ela decide: mão difícil demora mais para achar
  function prefetch(t, i = t.played) { if (t.pre || t.review || midHand(t)) return; if (t.daily) { if (!ladder(t).done) t.pre = { key: 'd' + (t.step + 1), p: Gen.ask('daily', t.daily, t.step + 1) }; return; } if (!(t.len > 0 && i >= t.len) && !faseDone(t)) t.pre = request(t, i); }

  // O que está sendo treinado, com a ficha do nível, no alto da tela
  const nome = (t) => { const ex = t.ex || {}, m = L.modName(ex.module || t.module); if (t.daily) return `Desafio · ${esc(ex.module ? m : 'cinco degraus')}`;
    if (!t.review && !t.fase && t.subtype) return `${ex.level ? Art.chip(ex.level) : ''}<span class="tn">${esc([L.subName(t.subtype), t.force && t.force.pos, t.force && t.force.stack && `${t.force.stack} BB`].filter(Boolean).join(' · '))}</span>`; // treino dirigido: mostra o recorte
    return `${!t.review && ex.level ? Art.chip(ex.level) : ''}${t.review ? 'Revisão · ' : t.fase ? `Fase ${t.fase.n} · ` : t.salto ? 'Prova · ' : ''}${esc(m)}`; };
  function bar(t) {
    const fila = t.review ? t.queue.length - (t.answered && t.g && !t.g.ok ? 1 : 0) : 0; // a mão errada volta para a fila, mas o contador não recua
    const h = t.history.slice(-8);
    const mid = t.daily ? Telas.ladderBars(ladder(t)) : t.review ? `<span class="meter"><i style="width:${(t.total - fila - (t.answered && t.g.ok ? 0 : 1)) / t.total * 100}%"></i></span>`
      : t.prog ? `<span class="meter"><i style="width:${t.prog.cur / t.prog.total * 100}%"></i></span>` : t.len ? `<span class="meter"><i style="width:${Math.min(100, t.played / t.len * 100)}%"></i></span>` : `<span class="beads" aria-hidden="true">${Array.from({ length: 8 }, (_, i) => `<i class="${i < h.length ? (h[i] === 't' ? 'to' : h[i] ? 'ok' : 'ko') : ''}"></i>`).join('')}</span>`;
    const vidas = t.fase ? `<span class="vidas" role="img" aria-label="${L.pl(t.vidas, 'coração', 'corações')} de ${Fases.VIDAS}">${Array.from({ length: Fases.VIDAS }, (_, i) => `<i class="${i < t.vidas ? '' : 'off'} ${i === t.vidas && t.answered && !t.g.ok ? 'foi' : ''}">${Art.suit('h')}</i>`).join('')}</span>` : '';
    const right = t.daily ? `${t.step + 1}/${X.DAILY_STEPS}` : t.review ? `${t.total - fila}/${t.total}` : sessionDone(t) && midHand(t) ? 'última' : t.prog ? `${Math.min(t.prog.total, t.prog.cur + (t.answered ? 0 : 1))}/${t.prog.total}` : t.len ? `${Math.min(t.len, t.played + (t.answered ? 0 : 1))}/${t.len}` : `${t.ok}/${t.n}`;
    const blank = !t.len && !t.prog && !t.daily && !t.review && !t.n;
    return `<header class="head thead"><button class="iconbtn" data-x aria-label="Sair do treino">${Art.icon('x')}</button><span class="tcol"><span class="tnome">${nome(t)}</span><span class="tmid ${t.fase ? 'comv' : ''}">${mid}${vidas}</span></span><span class="pill num ${blank ? 'blank' : ''}" role="img" aria-label="${/\D{5}/.test(right) ? '' : t.len || t.prog || t.daily || t.review ? 'Decisão ' : 'Acertos '}${right.replace('/', ' de ')}${t.streak >= 3 ? `, ${t.streak} acertos seguidos` : ''}">${t.streak >= 3 && !t.fase ? Art.flame() + t.streak : right}</span><button class="iconbtn" data-more aria-label="Opções do treino">${Art.icon('dots')}</button></header>`;
  }
  function bindBar(t) { layer.el.querySelector('[data-x]').onclick = leave; layer.el.querySelector('[data-more]').onclick = () => options(t); }

  // "Pagar (1 BB)" vira duas linhas: a ação grande e o valor embaixo
  const PT = { Fold: 'Desistir', Call: 'Pagar', Check: 'Passar', Raise: 'Aumentar' }; // português grande, inglês pequeno, sempre igual
  const split = (l) => { const m = /^(.+?) \((.+)\)$/.exec(l), a = (m ? m[1] : l).replace(/^Raise:? all-in$/i, 'All-in'), b = m ? m[2] : ''; return PT[a] ? [PT[a], [a.toLowerCase(), b].filter(Boolean).join(' · ')] : [a, b]; };
  const COLOR = { fold: 'red', call: 'green', check: 'green', raise: 'gold', push: 'gold' };
  function optionsHtml(ex) {
    const n = ex.options.length, long = n === 3 && ex.options.some(o => { const a = split(o.label)[0]; return a.length > 16 || a.split(' ').some(w => w.length > 9); });
    const lg = ex.options.some(o => split(o.label)[0].length > (n === 3 && !long ? 9 : 16)) ? 'lg' : ''; // todas as respostas com a mesma letra
    return `<div class="opts n${n === 3 ? (long ? '1' : '3') : '2'}">${ex.options.map(o => { const [a, b] = split(o.label); return `<button class="btn opt ${COLOR[o.id] || ''} ${lg}" data-opt="${esc(o.id)}"><span>${esc(a)}${b ? `<small>${esc(b)}</small>` : ''}</span></button>`; }).join('')}</div>`;
  }
  const notes = (ex) => (ex.notes || []).map(i => `<span class="tag note">${i.label === L.modName(ex.module) ? '' : `${esc(i.label === 'Fase' ? 'Momento' : i.label)}: `}<b>${esc(i.value)}</b></span>`).join('');
  function dock(t, ex) {
    const s = App.set(), q = esc(Simples.nomes(ex.question));
    return `<div class="dock">${ex.notes && ex.notes.length ? `<div class="tags">${notes(ex)}</div>` : ''}${s.timer && !t.review && !t.answered ? '<div class="timer" role="timer" aria-label="Tempo restante"><i></i></div>' : ''}<h2 class="q ${q.length > 105 ? 'long' : ''}" tabindex="-1" ${ex.table ? 'aria-describedby="mesa-txt"' : ''}>${Art.textSuits(q)}</h2>${optionsHtml(ex)}</div>`;
  }
  function draw() {
    const t = T(), ex = t.ex, s = App.set();
    clearInterval(timer);
    layer.set(`${bar(t)}<div class="mesa-wrap">${Mesa.html(ex, { units: s.units })}</div>${dock(t, ex)}`);
    Mesa.settle(layer.el);
    bindBar(t);
    layer.el.querySelectorAll('[data-opt]').forEach(b => { b.onclick = () => answer(b.dataset.opt); });
    if (!s.tipTable && !t.answered) tip();
    if (t.answered) { result(false); return; }
    if (s.timer && !t.review) runTimer(t, s.timer * 1000);
  }
  function runTimer(t, total) {
    clearInterval(timer);
    timer = setInterval(() => {
      if (!layer || T() !== t || t.answered) return clearInterval(timer);
      if (document.visibilityState === 'hidden') return;
      if (UI.top() !== layer || layer.el.querySelector('.tip')) { t.t0 += 100; return; } // com uma folha aberta o relógio espera
      const left = Math.max(0, t.t0 + total - Date.now()), i = layer.el.querySelector('.timer i');
      if (i) { i.style.width = left / total * 100 + '%'; i.className = left < 4000 ? 'low' : ''; }
      if (left <= 0) answer('__timeout');
    }, 100);
  }
  // Atender uma ligação ou trocar de app para o relógio
  let sumiu = 0;
  document.addEventListener('visibilitychange', () => { const t = T(); if (document.visibilityState === 'hidden') sumiu = Date.now(); else if (sumiu) { if (t && !t.answered && t.t0) t.t0 += Math.max(0, Date.now() - Math.max(sumiu, t.t0)); sumiu = 0; } });
  function tip() {
    const b = UI.el(`<div class="tip"><b>Como ler a mesa</b><p>Você é sempre o de baixo. As fichas na frente de cada um são a aposta desta rodada (o pote do meio ainda não as soma), e quem está apagado já desistiu.</p><p><b class="in">BB</b> é a aposta obrigatória maior: todo valor é contado nela. <b class="in">UTG, HJ, CO, BTN, SB</b> são os lugares na mesa: toque em um para saber o que é.</p><button class="btn gold sm wide">Entendi</button></div>`);
    layer.el.appendChild(b); const opts = layer.el.querySelector('.dock'); opts.inert = true;
    b.querySelector('button').focus({ preventScroll: true });
    b.querySelector('button').onclick = () => { b.remove(); opts.inert = false; layer.el.querySelector('.q').focus({ preventScroll: true }); App.save({ tipTable: true }); T().t0 = Date.now(); };
  }

  // ---------- resposta ----------
  const FOLGA = 450; // o segundo toque de um toque duplo cai na tela nova: nesse começo ele não vale
  async function answer(id) {
    const t = T(); if (!t || t.answered || !t.ex) return;
    const timeout = id === '__timeout';
    if (!timeout && Date.now() - t.shownAt < FOLGA) return;
    clearInterval(timer);
    const ex = t.ex, g = X.grade(ex, id), ok = g.ok, ms = Date.now() - t.t0;
    Object.assign(t, { answered: true, chosen: id, g }); t.played++;
    if (timeout) { t.timeouts++; t.streak = 0; t.history.push('t'); } else { t.n++; if (ok) t.ok++; t.history.push(ok); t.streak = ok ? t.streak + 1 : 0; t.best = Math.max(t.best, t.streak); }
    if (t.fase && !ok) t.vidas--;
    if (t.salto && sessionDone(t)) guardaSalto(t);
    if (faseDone(t)) guarda(t); // na hora: se o app fechar durante a leitura, a fase já está salva
    t.log.push({ ex: plain(ex), chosen: id, grade: g.grade, ok, loss: g.loss, unit: g.unit, ms, timeout });
    const five = ok && t.streak > 0 && t.streak % 5 === 0;
    const som = () => UI.fx[ok ? (five ? 'streak' : 'ok') : 'bad']();
    if (t.daily) { const d = App.set().dailyLog; App.save({ dailyLog: { day: t.daily, log: [...(d && d.day === t.daily && t.step ? d.log : []), t.log[t.log.length - 1]] } }); } // para rever as mãos depois de fechar o app
    if (t.review) { som(); if (!ok) t.queue.push(t.item); result(true); App.save({ lastReview: Date.now() }); if (ok && t.livres.has(t.item.id)) return; t.livres.delete(t.item.id); if (t.item.id) { const r = await Api.reviewUpdate(t.item.id, ok); if (!r.ok) UI.toast('Não consegui salvar esta revisão. Ela continua na lista.'); } return; }
    const rec = { session: t.session, module: ex.module, format: ex.format, subtype: ex.subtype, correct: ok, grade: g.grade, evLoss: g.loss === null ? null : Number(g.loss.toFixed(3)), unit: g.unit, ms };
    if (ex.level) rec.level = ex.level; if (Number.isFinite(ex.hardness)) rec.hard = ex.hardness; if (timeout) rec.timeout = true;
    if (t.daily) { rec.daily = t.daily; rec.dailyStep = t.step; }
    const before = t.daily ? 0 : L.levelOf(ex.module, ex.format), nBefore = L.todayCount(), feitas = tarefas(), seq = nBefore ? null : L.streak().cur, preso = Fases.barrado();
    // Na fase, mão mais fácil que a ficha não conta para ela, e errar uma mais difícil não a derruba
    if (t.fase || t.salto) { const lv = ex.level || (t.fase || Fases.SALTO).lv || Fases.SALTO.nivel; rec.session = `fase${lv < before || (!ok && lv > before) ? '0' : ''}-${t.fase ? t.fase.n : 0}-${t.base}`; } // a prova é a "fase 0"
    const saving = Api.addResult(rec);
    const after = t.daily ? 0 : L.levelOf(ex.module, ex.format), dias = L.streak().cur;
    t.prog = progresso(t);
    if (after !== before) t.up = { from: before, to: after, name: L.modName(ex.module) };
    result(true);
    if (after > before) avisaPortao(t, after, preso);
    if (after > before) { UI.fx.win(); UI.rain(after); } else { som(); if (five) UI.toast(`${t.streak} acertos seguidos!`); }
    if (seq !== null && dias > seq && (dias === 7 || dias === 30)) UI.toast(`${dias} dias seguidos de treino!`);
    if (nBefore < App.set().dailyGoal && L.todayCount() >= App.set().dailyGoal) UI.toast(`Meta de hoje batida: ${App.set().dailyGoal} decisões!`);
    if (tarefas() > feitas && !(t.prog && t.prog.done)) UI.toast('Tarefa da rotina concluída!');
    prefetch(t);
    const saved = await saving;
    if (!saved.ok) UI.toast('Não consegui salvar esta resposta no aparelho. Confira o espaço livre.');
    if (!ok) { const r = await Api.reviewAdd(plain(ex)); t.mistakes.push({ id: r && r.id, ex: plain(ex) }); }
    if (t.daily && ladder(t).done && Api.cloudStatus().linked) Conta.placar(t.daily);
    if (typeof Conta !== 'undefined') Conta.later();
  }
  // Subiu uma ficha: pode ser a que faltava no portão da Jornada, ou mais uma da lista dele
  function avisaPortao(t, nivel, preso) {
    if (!preso) return;
    const b = Fases.barrado();
    if (!b) { Fases.confere(); if (t.fim) Object.assign(t.fim, { abriu: Fases.topo(), anda: true }); UI.toast(`O portão da Jornada abriu! A fase ${Fases.atual()} espera você.`); }
    else if (nivel === b.nivel) UI.toast(`${L.modName(t.ex.module)} chegou ao nível ${nivel}. ${b.faltam.length === 1 ? 'Falta 1 treino' : `Faltam ${b.faltam.length} treinos`} para o portão.`);
  }
  const tarefas = () => L.todayTasks().filter(x => x.pr.done).length;
  const labelOf = (ex, id) => id === '__timeout' ? 'sem resposta' : Simples.rotulo((ex.options.find(o => o.id === id) || {}).label || id);
  const fmtEv = (v, u) => u === '$' ? (v < 0 ? '−$' : '$') + Math.round(Math.abs(v)).toLocaleString('pt-BR') : (v > 0.004 ? '+' : v < -0.004 ? '−' : '') + Math.abs(v).toFixed(2).replace('.', ',') + ' BB';
  const fmtLoss = (l, u) => u === '$' ? '$' + Math.round(l).toLocaleString('pt-BR') : l.toFixed(2).replace('.', ',') + ' BB';

  // leve: nas três primeiras fases da Jornada ninguém comete "erro grave"
  function verdict(ex, chosen, g, leve) {
    if (chosen === '__timeout') return { cls: 'time', icon: 'clock', title: 'Tempo esgotado' };
    if (g.ok) return { cls: 'ok', icon: 'check', title: g.grade === 'best' || ex.best.includes(chosen) ? 'Melhor jogada' : 'Correta, mas há melhor' };
    return g.grade === 'inacc' ? { cls: 'warn', icon: 'alert', title: leve ? 'Quase' : 'Imprecisão' } : { cls: 'bad', icon: 'x', title: !leve && (ex.evs || ex.grades) ? 'Erro grave' : 'Não é essa' };
  }
  // O porquê: primeiro em palavras simples, e logo abaixo, menor, com os números
  const porque = (ex) => { const f = Simples.frase(ex), w = Art.textSuits(Simples.porque(ex)); return f ? `<p class="why" id="res-w">${Art.textSuits(esc(f))}</p><p class="small muted nums">${w}</p>` : `<p class="why" id="res-w">${w}</p>`; };
  // O corpo da resposta: por quê, contas ou range
  function body(ex, chosen, g, tab) {
    if (tab === 'math') return `<div class="prose">${Art.textSuits(Simples.nomes(ex.explanation)).replace(/<span class="mono">([^<]*)<\/span>/g, (_, c) => `<span class="codes">${Mesa.codes(c)}</span>`)}${ex.source ? `<p class="small muted">Fonte: ${esc(ex.source)}</p>` : ''}</div>`;
    if (tab === 'range' && ex.range) return `<div class="prose">${rangeHtml(ex.range)}</div>`;
    const evs = ex.evs && ex.options.every(o => Number.isFinite(ex.evs[o.id]));
    const rows = ex.options.map(o => { const best = ex.best.includes(o.id), mine = o.id === chosen, okay = !best && ex.correct.includes(o.id);
      if (!evs && !best && !mine && !okay) return '';
      return `<li class="${best ? 'best' : mine ? (g.ok ? 'okay' : 'mine') : ''}"><span class="mk" aria-hidden="true">${best ? Art.icon('check') : mine && !g.ok ? Art.icon('x') : ''}</span><b>${esc(Simples.rotulo(o.label))}</b>${mine ? '<em>você</em>' : ''}${best ? '<em class="b">melhor</em>' : okay ? '<em>também vale</em>' : ''}${evs ? `<span class="num ev">${fmtEv(ex.evs[o.id], ex.unit)}</span>` : ''}</li>`; }).join('');
    const loss = ex.evs && Number.isFinite(g.loss) && g.loss > 1e-9 && chosen !== '__timeout' ? `<p class="small muted">Você deixou <b>${fmtLoss(g.loss, g.unit)}</b> de EV na mesa${g.ok ? ', pouco o bastante para contar como acerto' : ''}.</p>` : '';
    return `<div class="seen"><span>${Mesa.mini(ex.hero)}</span>${ex.board && ex.board.length ? `<i></i><span>${Mesa.mini(ex.board)}</span>` : ''}</div>${porque(ex)}<ul class="cmp">${rows}</ul>${loss}`;
  }
  function rangeHtml(r) {
    const R = Engine.RANKS, w = r.weights || {}; let h = '';
    for (let i = 12; i >= 0; i--) for (let j = 12; j >= 0; j--) { const c = i === j ? R[i] + R[j] : i > j ? R[i] + R[j] + 's' : R[j] + R[i] + 'o', v = w[c] || 0; h += v > 0.02 ? `<span class="in" style="--w:${Math.max(0.35, Math.min(1, v)).toFixed(2)}">${c}</span>` : `<span>${c}</span>`; }
    const titulo = esc(Simples.nomes(r.title)); return `<h3>${titulo}</h3>${r.pct ? `<p class="small muted">Cerca de ${L.num(r.pct, 0)}% das mãos. Verde mais forte = aparece mais vezes.</p>` : ''}<div class="rgrid mini" role="img" aria-label="${titulo}: ${Object.keys(w).filter(c => w[c] > 0.5).slice(0, 60).join(', ')}">${h}</div>${r.note ? `<p class="small">${esc(Simples.nomes(r.note))}</p>` : ''}`;
  }
  const tabs = (ex, cur) => seg('tab', [['why', 'Por quê'], ['math', 'As contas'], ...(ex.range ? [['range', 'O range']] : [])], cur, { label: 'O que mostrar' });

  function result(anim) {
    const t = T(), ex = t.ex, g = t.g || X.grade(ex, t.chosen), v = verdict(ex, t.chosen, g, facil(t)), more = midHand(t), s = App.set();
    layer.el.querySelectorAll('.res').forEach(r => r.remove());
    layer.el.querySelectorAll('.dock, .mesa-wrap').forEach(n => { n.inert = true; });
    const over = t.daily && ladder(t).done, sobe = t.up && t.up.to > t.up.from;
    // A subida de ficha vem antes da explicação; a volta de nível, depois dela. No fim, só para leitor de tela, a mesa da pergunta
    const ask = layer.el.querySelector('.dock .q'), mesa = layer.el.querySelector('#mesa-txt'), releia = `<div class="sr-only">${ask ? `<p>Pergunta: ${esc(ask.textContent)}</p>` : ''}${mesa ? `<p>Mesa: ${esc(mesa.textContent)}</p>` : ''}</div>`;
    const corpo = (tab) => `${tab === 'why' && sobe ? levelUp(t.up) : ''}${body(ex, t.chosen, g, tab)}${tab === 'why' ? handEnd(t, more) + (sobe ? '' : levelUp(t.up)) : ''}${releia}`;
    const label = t.daily ? (over ? 'Ver resultado' : 'Próximo degrau') : t.review ? (t.queue.length ? 'Próxima mão' : 'Terminar revisão') : faseDone(t) ? 'Ver resultado' : more ? 'Próxima rua' : sessionDone(t) ? 'Ver resumo' : 'Próxima mão';
    const autoOn = s.autoNext > 0 && g.ok && !more && !t.review && !t.daily && anim;
    const r = UI.el(`<section class="res ${v.cls} ${anim ? '' : 'still'}" aria-label="Resposta"><span class="sr-only" id="res-s">${v.title}. ${g.grade === 'best' ? '' : `Melhor: ${esc(ex.best.map(b => labelOf(ex, b)).join(' ou '))}.`}${t.fase && !g.ok ? (t.vidas > 0 ? ` ${t.vidas === 1 ? 'Resta 1 coração' : `Restam ${t.vidas} corações`}.` : ' Os corações acabaram.') : ''}${t.up ? ` ${levelTxt(t.up)}` : ''}</span><header><span class="vi">${Art.icon(v.icon)}</span><h2>${v.title}</h2>${t.streak >= 3 && g.ok ? `<span class="stk num">${Art.flame()}${t.streak}</span>` : ''}</header>${tabs(ex, t.tab)}<div class="rb" tabindex="0" role="region" aria-label="Explicação">${corpo(t.tab)}</div><footer>${t.review ? '' : `<button class="btn flat iconish" data-mark aria-label="Guardar esta mão na revisão">${Art.icon('save')}</button>`}<button class="btn gold big" data-next aria-describedby="res-s res-w">${label}${autoOn ? `<i class="auto" style="animation-duration:${s.autoNext}s"></i>` : ''}</button></footer></section>`);
    layer.el.appendChild(r);
    const rb = r.querySelector('.rb');
    const bindTabs = () => onSeg(r, (_k, val) => { clearTimeout(auto); const a = r.querySelector('.auto'); if (a) a.remove(); t.tab = val; if (val !== 'why') r.classList.add('tall'); /* só cresce: assim as abas não saem de baixo do dedo na volta */ rb.innerHTML = corpo(val); if (val === 'why') Aulas.marca(rb); rb.scrollTop = 0; r.querySelectorAll('[data-seg]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === val)); });
    bindTabs(); r.classList.toggle('tall', t.tab !== 'why'); if (t.tab === 'why') Aulas.marca(rb);
    const shown = Date.now();
    r.querySelector('[data-next]').onclick = () => { if (Date.now() - shown < FOLGA) return; UI.fx.tap(); advance(); };
    const mk = r.querySelector('[data-mark]'); // guardar na revisão
    if (mk) { const on = () => { mk.classList.add('on'); mk.setAttribute('aria-pressed', 'true'); }; mk.setAttribute('aria-pressed', 'false'); if (t.marked) on(); mk.onclick = async () => { if (t.marked || Date.now() - shown < FOLGA) return; t.marked = true; on(); const x = await Api.reviewAdd(plain(ex)); UI.toast(x.dup ? 'Essa mão já estava na sua revisão.' : 'Mão guardada na revisão.'); }; }
    r.querySelector('[data-next]').focus({ preventScroll: true });
    if (autoOn) auto = setTimeout(() => { if (layer && T() === t && t.answered && t.tab === 'why' && UI.top() === layer) advance(); }, s.autoNext * 1000);
    const b = layer.el.querySelector('.thead'); if (b) { b.outerHTML = bar(t); bindBar(t); }
  }
  // Mudança de nível, dentro da resposta: a ficha antiga vira a nova
  const levelTxt = (u) => u.to > u.from ? `${u.name} subiu para a ficha ${Art.CHIP_NAME[u.to]}: nível ${u.to}, ${X.LEVEL_NAME[u.to - 1].toLowerCase()}.` : `${u.name} voltou para o nível ${u.to}, com decisões mais claras para firmar a base.`;
  const levelUp = (u) => !u ? '' : u.to > u.from ? `<div class="lvup" aria-hidden="true"><span class="flip"><i>${Art.chip(u.from)}</i><i>${Art.chip(u.to)}</i></span><span><b>Você subiu de ficha!</b><span class="small">${esc(u.name)}: nível ${u.to}, ${X.LEVEL_NAME[u.to - 1].toLowerCase()}</span></span></div>` : `<p class="small muted lvdown">${esc(levelTxt(u))}</p>`;
  function handEnd(t, more) {
    // a mão continua pela jogada certa: quem escolheu outra precisa saber, senão a próxima rua conta uma história que não aconteceu
    const segue = more && !t.review && t.chosen !== t.ex.best[0] ? `<p class="small">A mão segue como se você tivesse escolhido <b>${esc(labelOf(t.ex, t.ex.best[0]))}</b>.</p>` : '';
    const custa = segue + (t.fase && t.g.grade === 'inacc' && !t.g.ok ? `<p class="small muted">${facil(t) ? 'Passou perto, mas' : 'Imprecisão'} também custa um coração.</p>` : '');
    if (t.review || t.daily || !t.ex.hand || more) return t.review && !t.g.ok ? '<p class="small muted">Esta mão volta no fim da fila até você acertar.</p>' : custa;
    const st = t.log.filter(h => h.ex.hand && h.ex.hand.id === t.ex.hand.id), ok = st.filter(h => h.ok).length;
    return `${custa}<p class="small muted">Fim da mão: <b>${ok} de ${st.length}</b> ${st.length === 1 ? 'decisão certa' : 'decisões certas'}.${t.ex.hand.end ? ` ${esc(Simples.nomes(t.ex.hand.end))}` : ''}</p>`;
  }
  function advance() {
    const t = T(); if (!t || !t.answered) return;
    clearTimeout(auto);
    if (t.daily) { if (ladder(t).done) return dailyEnd(); t.step++; return next(); }
    if (faseDone(t)) return faseEnd();
    if (t.salto && sessionDone(t)) return saltoEnd();
    if (!t.review && sessionDone(t) && !midHand(t)) return summary();
    next();
  }

  // ---------- opções ----------
  function options(t) {
    clearTimeout(auto); const barra = layer.el.querySelector('.res .auto'); if (barra) barra.remove(); // quem abriu as opções avança no toque
    const s = App.set(), ex = t.ex;
    const row = (l, h) => `<div class="optrow"><b>${l}</b>${h}</div>`;
    const sh = UI.sheet({ name: 'opcoes', label: 'Opções do treino', html: `<h2>Opções</h2>
      <div class="group flatg">${ex && Intros.has(ex.module) ? `<button class="row" data-a="intro">${Art.pic('aula')}<span class="tx"><b>Aula interativa</b><span class="small">Como fazer a conta deste treino</span></span>${Art.icon('chev')}</button>` : ''}
      ${ex ? `<button class="row" data-a="guide">${Art.pic('termos')}<span class="tx"><b>Guia de leitura</b><span class="small">Passo a passo e erros comuns</span></span>${Art.icon('chev')}</button><button class="row" data-a="gloss">${Art.pic('mesa')}<span class="tx"><b>Glossário</b><span class="small">O que cada palavra quer dizer</span></span>${Art.icon('chev')}</button>` : ''}</div>
      ${row('Tempo por decisão', seg('timer', [[0, 'Livre'], [10, '10 s'], [20, '20 s'], [30, '30 s']], s.timer))}
      ${t.daily || t.review || t.fase || t.salto || t.tarefa ? '' : row('Decisões na sessão', seg('len', [[0, 'Livre'], [10, '10'], [25, '25'], [50, '50']], t.len))}
      ${row('Valores da mesa', seg('units', [['auto', 'Automático'], ['bb', 'BB'], ['chips', 'Fichas']], s.units))}
      ${row('Avançar sozinho depois do acerto', seg('autoNext', [[0, 'Não'], [2, '2 s'], [4, '4 s']], s.autoNext))}
      ${t.played && !t.daily && !t.review && !t.fase && !t.salto ? '<button class="btn flat wide" data-a="end">Encerrar e ver o resumo</button>' : ''}` });
    onSeg(sh.el, (k, v, b) => { b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); if (k === 'len') { t.len = v; App.save({ sessionLen: v }); } else App.save({ [k]: v }); if (layer && t.ex) { if (k === 'timer') t.t0 = Date.now(); draw(); } });
    const a = (n, fn) => { const b = sh.el.querySelector(`[data-a="${n}"]`); if (b) b.onclick = fn; };
    a('intro', () => { sh.close(); const volta = () => { t.t0 = Date.now(); }; Aulas.intro(ex.module, ex.format, volta, 'Voltar ao treino', { quit: volta }); });
    a('guide', () => { sh.close(); Aulas.article(Tutorial.FOR_MODULE[ex.module] || 'nota', { onClose: () => { t.t0 = Date.now(); } }); });
    a('gloss', () => { sh.close(); Aulas.article('termos', { onClose: () => { t.t0 = Date.now(); } }); });
    a('end', () => { sh.close(); summary(); });
  }

  // ---------- fim: sessão, desafio e revisão ----------
  const handRow = (h, i, name) => { const v = verdict(h.ex, h.chosen, X.grade(h.ex, h.chosen), facil(T())); return `<button class="row" data-hand="${i}"><span class="vi ${v.cls}">${Art.icon(v.icon)}</span><span class="tx"><b>${esc(name || L.subName(h.ex.subtype))}</b><span class="small">${esc(v.title)}${h.ok ? '' : ` · Melhor: ${esc(h.ex.best.map(b => labelOf(h.ex, b)).join(' ou '))}`}${Number.isFinite(h.loss) && h.loss > 1e-9 && !h.ok ? ` · −${fmtLoss(h.loss, h.unit)}` : ''}</span></span><span class="seen">${Mesa.mini(h.ex.hero)}</span></button>`; };
  function finish(title, html, bind) {
    stop(); UI.toast('');
    layer.set(`<header class="head"><button class="iconbtn" data-x aria-label="Fechar">${Art.icon('x')}</button><h1 tabindex="-1">${title}</h1></header><div class="body endscreen">${html}</div>`);
    const t = T(); t.over = true;
    // O próximo passo fica no pé da tela, no lugar do "Próxima mão". O toque que sobrou da mão não vale aqui
    const g = layer.el.querySelector('.endscreen > .btn.gold'), at = Date.now();
    if (g) { const f = UI.el('<footer class="foot"></footer>'); f.append(g); layer.el.append(f); f.addEventListener('click', (e) => { if (Date.now() - at < FOLGA) e.stopPropagation(); }, true); }
    layer.el.querySelector('[data-x]').onclick = () => layer.close();
    layer.el.querySelectorAll('[data-hand]').forEach(b => { b.onclick = () => hand(t.log[Number(b.dataset.hand)]); });
    layer.el.querySelector('h1').focus({ preventScroll: true });
    layer.el.querySelectorAll('[data-home]').forEach(b => { b.onclick = () => layer.close(); });
    const hj = layer.el.querySelector('[data-hoje]'), px = Hoje.proximo(); if (hj && px) hj.onclick = () => { UI.fx.tap(); layer.close(true); layer = null; App.renderAll(); Hoje.vai(px.x); };
    if (bind) bind(layer.el);
    if (t.hoje && !Hoje.falta()) { t.hoje = false; UI.toast('Tudo de hoje feito!'); UI.rain(); }
  }
  function summary() {
    const t = T(); if (!layer) open();
    if (!t.log.length) return layer.close();
    const acc = t.n ? t.ok / t.n : null, bb = t.log.filter(h => h.unit === 'BB' && Number.isFinite(h.loss) && !h.timeout), semBB = t.log.some(h => !h.ok && !h.timeout && !(h.unit === 'BB' && Number.isFinite(h.loss))), usd = t.log.reduce((a, h) => a + (h.unit === '$' && !h.timeout && Number.isFinite(h.loss) ? h.loss : 0), 0), loss = bb.reduce((a, h) => a + h.loss, 0), tm = t.log.filter(h => !h.timeout), avg = tm.length ? tm.reduce((a, h) => a + h.ms, 0) / tm.length : null;
    const errs = t.mistakes.length, lento = t.timeouts > t.played / 4;
    const msg = acc === null ? 'O tempo acabou em todas. Experimente um relógio mais longo.' : acc >= 0.85 && !lento ? 'Sessão excelente!' : acc >= 0.7 ? 'Boa sessão!' : acc >= 0.5 ? 'Boa para aprender: vale rever os erros.' : 'Sessão difícil. Rever os erros agora ajuda a fixar.';
    // Treino aberto pela rotina: diz o que já foi feito hoje e leva à próxima tarefa
    const hoje = t.prog && t.prog.done ? L.todayTasks() : null, prox = hoje && hoje.find(x => !x.pr.done);
    const hj = Hoje.proximo(), B = [hj && ['hoje', hj.txt], hoje && (prox ? ['tarefa', 'Próxima tarefa'] : ['home', 'Voltar ao início']), errs && ['errs', `Rever ${L.pl(errs, 'erro', 'erros')}`], ['again', 'Jogar outra sessão'], !(hoje && !prox) && ['home', 'Voltar ao início']].filter(Boolean);
    const party = acc >= 0.85 && t.n >= 5 && !lento;
    finish('Resumo', `<div class="bigscore"><span class="num">${L.fmtPct(acc)}</span><p>${hoje ? `<b>${prox ? `Tarefa feita! ${hoje.filter(x => x.pr.done).length} de ${hoje.length} hoje.` : 'Tudo feito hoje!'}</b><br>` : ''}${msg}</p>${t.timeouts && acc !== null ? `<p class="small">${L.pl(t.timeouts, 'vez', 'vezes')} o tempo acabou, e isso não entra no percentual.</p>` : ''}${usd > 0.5 ? `<p class="small">Nas decisões em dinheiro, faltou $${L.num(usd, 0)} de prêmio esperado.</p>` : ''}</div>
      <div class="kpis"><div><b class="num">${t.ok}/${t.n}</b><span>acertos</span></div><div><b class="num">${bb.length && !(semBB && loss < 0.05) ? L.num(loss, 1) : '—'}</b><span>BB perdidos</span></div><div><b class="num">${avg === null ? '—' : L.num(avg / 1000, 0) + ' s'}</b><span>por decisão</span></div><div><b class="num">${t.best}</b><span>em sequência</span></div></div>
      ${B.map(([k, txt], i) => `<button class="btn ${i ? 'dark' : 'gold big'} wide" data-${k}>${txt}</button>`).join('')}
      <h2>Mãos da sessão</h2><div class="group">${t.log.map((h, i) => handRow(h, i)).reverse().join('')}</div>`, (el) => {
      const on = (a, fn) => { const b = el.querySelector(`[data-${a}]`); if (b) b.onclick = fn; };
      on('errs', () => { layer.close(true); layer = null; review(t.mistakes.slice()); });
      on('tarefa', () => { layer.close(true); layer = null; App.renderAll(); Ferramentas.task(prox.i); });
      on('again', () => { App.S.training = newSession({ module: t.module, format: t.format, subtype: t.subtype, force: t.force, len: App.set().sessionLen || 0 }); next(); });
    });
    if (party) { UI.fx.win(); UI.rain(); }
  }
  // Fim da fase: cada coração que sobrou é uma estrela
  function guarda(t) {
    if (t.fim) return t.fim;
    const f = t.fase, s = App.set(), st = Math.max(0, t.vidas), de = Fases.atual(), mesa = Fases.topo(), preso = !!Fases.barrado(), antes = Fases.estrelas(f.n), tb = s.tombos || {};
    // tombos: derrotas seguidas na mesma fase. Da segunda em diante a tela oferece ajuda, sem mexer na dificuldade
    const novo = { tombos: st ? null : { n: f.n, q: (tb.n === f.n ? tb.q : 0) + 1 } };
    if (st) novo.jornada = Fases.grava(s.jornada, f.n, st);
    // quem passou da prova já sabe o assunto: a aula não aparece mais antes dele
    if (st && f.tipo === 'prova' && f.m !== 'mix') novo.intros = { ...(s.intros || {}), [Intros.key(f.m, 'cash')]: true, [Intros.key(f.m, 'tournament')]: true };
    App.save(novo); Fases.confere();
    t.fim = { st, porta: !preso && !!Fases.barrado(), de, antes, nova: st > 0 && !antes, abriu: Fases.topo() > mesa ? Fases.topo() : 0, anda: Fases.atual() !== de, travou: !st && novo.tombos.q >= 2 && f.m !== 'mix' };
    return t.fim;
  }
  // Fim da prova para pular fases. Nunca volta para trás: só vale se levar além de onde a pessoa está
  function guardaSalto(t) {
    if (t.fim) return t.fim;
    const n = Fases.chega(t.ok), de = Fases.atual(), vai = n > de;
    if (vai) {
      const s = App.set(), sabe = t.log.filter(h => h.ok).map(h => h.ex.module); // a aula de quem já mostrou que sabe não aparece antes da fase
      App.save({ jornada: Fases.salta(s.jornada, n), tombos: null, intros: { ...(s.intros || {}), ...Object.fromEntries(sabe.map(m => [Intros.key(m, 'tournament'), true])) } }); Fases.confere();
    }
    return (t.fim = { n, de, vai });
  }
  function saltoEnd() {
    const t = T(), { n, de, vai } = guardaSalto(t), errs = t.mistakes.length, px = Fases.SALTO.metas.find(x => x[0] > t.ok);
    finish('Prova', `<div class="bigscore"><span class="num">${t.ok}/${t.len}</span><h2>${vai ? `Você pulou para a fase ${n}!` : n ? 'Boa prova!' : 'Ainda não foi desta vez'}</h2>${Mascote.fala(vai ? `As fases até a ${n - 1} ficaram feitas, e dá para voltar nelas quando quiser.` : n ? `Você já está na fase ${de}, então nada mudou na Jornada.` : `Com ${px[0]} certas você pula para a fase ${px[1]}. A Jornada continua como estava.`, vai ? 'festa' : 'oi')}</div>
      <button class="btn gold big wide" data-home>${vai ? `Ver a fase ${n} no mapa` : 'Voltar ao mapa'}</button>
      <div class="acoes">${errs ? `<button class="btn dark wide" data-errs>Rever ${L.pl(errs, 'erro', 'erros')}</button>` : ''}${t.ok < t.len ? '<button class="btn dark wide" data-de-novo>Fazer outra prova</button>' : ''}</div>
      <h2>Mãos da prova</h2><div class="group">${t.log.map((h, i) => handRow(h, i, L.modName(h.ex.module))).join('')}</div>`, (el) => {
      const on = (a, fn) => { const b = el.querySelector(`[data-${a}]`); if (b) b.onclick = fn; };
      on('errs', () => { layer.close(true); layer = null; App.renderAll(); review(t.mistakes.slice()); }); on('de-novo', salto);
    });
    if (vai) { UI.fx.win(); UI.rain(); }
  }
  // Para onde o botão dourado leva depois de uma fase vencida
  const rumo = (de, anda) => { const n = Fases.atual(); return Fases.barrado() ? 'Ver o que estudar' : Fases.estrelas(n) === 3 ? 'Voltar ao mapa' : Fases.estrelas(n) ? `Melhorar a fase ${n}` : anda ? `Ir para a fase ${n}` : 'Voltar ao mapa'; };
  const segue = (de, anda) => { const melhora = [1, 2].includes(Fases.estrelas(Fases.atual())); layer.close(); if (Fases.barrado()) Jornada.portao(); else if (anda) Jornada.anda(de); else if (melhora) Jornada.abre(Fases.atual()); else Conta.convida(); };
  function faseEnd() {
    const t = T(), f = t.fase, { st, de, nova, antes, abriu, anda, travou, porta } = guarda(t), hj = st ? Hoje.proximo() : null, b = Fases.barrado(), errs = t.mistakes.length, aula = !st && f.m !== 'mix' && Intros.has(f.m);
    const tm = t.log.filter(h => !h.timeout), avg = tm.length ? tm.reduce((a, h) => a + h.ms, 0) / tm.length : null;
    const tinha = `Seu melhor aqui continua: ${L.pl(antes, 'estrela', 'estrelas')}.`, p = Fases.placar(f.mesa), naMesa = p.falta > 0 && f.mesa === Fases.topo();
    // O que o Leke diz. Abriu a próxima mesa, ou as estrelas ainda não bastam: isso vem antes do resto
    const abre = () => { const m = Fases.mesa(abriu), g = Fases.portao(abriu - 1), px = Fases.portao(abriu), pf = Fases.faltam(px).length; return abriu === Fases.GRANDE ? 'A grande final abriu! São as 3 últimas fases.' : abriu === Fases.MODS.length + 1 ? 'Você passou pelos 10 treinos! Daqui para frente eu sorteio um em cada fase.' : abriu <= Fases.MODS.length ? `Treino concluído: ${L.modName(f.m)}. A próxima mesa abriu!`.replace('?.', '?') : g ? `O portão abriu!${g < 5 ? ` O próximo, depois da fase ${Fases.mesa(abriu + 5).ate}, pede ficha nível ${g + 1} em todos os treinos.` : ''}`
      : pf ? `As fases ${m.de} a ${m.ate} abriram. Depois delas, um portão pede ficha nível ${px} em todos os treinos. ${pf === 1 ? 'Falta 1' : `Faltam ${pf}`}.` : `As fases ${m.de} a ${m.ate} abriram. Vamos?`; };
    const txt = !st ? (travou ? 'Essa fase está difícil. Leia os erros ou treine o assunto sem corações.' : `Você acertou ${t.ok} de ${t.played} decisões. As mãos mudam a cada tentativa.${antes ? ` ${tinha}` : ''}`) : abriu ? abre()
      : porta && b ? `Mesa completa! Agora o portão pede ficha nível ${b.nivel} em todos os treinos. ${b.faltam.length === 1 ? 'Falta 1' : `Faltam ${b.faltam.length}`}.`
      : !p.restam && naMesa ? `Você tem ${p.tem} das ${p.max} estrelas desta mesa. Com mais ${p.falta}, a próxima abre.`
      : nova && Fases.quantas() === Fases.MAX ? `Você fez as ${Fases.MAX} fases, com ${Fases.total()} estrelas!`
      : st === 3 ? 'Nenhum erro! Mandou bem.' : antes > st ? tinha : st > antes && antes ? 'Melhor que da última vez!' : `${L.pl(Fases.VIDAS - st, 'erro', 'erros')}. Sem errar, são 3 estrelas.`;
    const maos = t.log.map((h, i) => ({ h, i })).sort((a, b) => a.h.ok - b.h.ok || a.i - b.i); // os erros primeiro
    finish(`Fase ${f.n}`, `<div class="bigscore fimf">${Jornada.estrelas(st, 'g')}<h2 id="fim-r">${['Os corações acabaram', 'Passou!', 'Muito bem!', 'Perfeito!'][st]}</h2>${Mascote.fala(txt, st === 3 || abriu ? 'festa' : 'oi', 'fim-t')}${st && p.restam && naMesa ? `<p class="small">Mesa: ${p.tem} de ${Fases.minimo(f.mesa)} estrelas para abrir a próxima.</p>` : ''}</div>
      ${hj ? `<button class="btn gold big wide" data-hoje>${hj.txt}</button>` : `<button class="btn gold big wide" data-go>${st ? rumo(de, anda) : 'Tentar de novo'}</button>`}
      <div class="acoes">${hj ? `<button class="btn dark wide" data-go>${rumo(de, anda)}</button>` : ''}${travou ? '<button class="btn dark wide" data-livre>Treinar sem corações</button>' : ''}
      ${errs ? `<button class="btn dark wide" data-errs>Rever ${L.pl(errs, 'erro', 'erros')}</button>` : ''}${aula ? '<button class="btn dark wide" data-aula>Ver a aula</button>' : ''}
      ${st && Math.max(st, antes) < 3 ? '<button class="btn dark wide" data-again>Jogar de novo por 3 estrelas</button>' : ''}${st ? '' : '<button class="btn dark wide" data-home>Voltar ao mapa</button>'}</div>
      <div class="kpis three"><div><b class="num">${t.ok}/${t.played}</b><span>acertos</span></div><div><b class="num">${avg === null ? '—' : L.num(avg / 1000, 0) + ' s'}</b><span>por decisão</span></div><div><b class="num">${t.best}</b><span>em sequência</span></div></div>
      <h2>Mãos da fase</h2><div class="group">${maos.map(({ h, i }) => handRow(h, i)).join('')}</div>`, (el) => {
      const on = (a, fn) => { const b = el.querySelector(`[data-${a}]`); if (b) b.onclick = fn; };
      on('go', () => st ? segue(de, anda) : t.hoje ? Hoje.marca(() => fase(f, true)) : fase(f, true));
      on('again', () => fase(f, true));
      on('livre', () => { layer.close(true); layer = null; App.renderAll(); start(f.m, f.format); });
      on('aula', () => Aulas.intro(f.m, f.format, null, 'Voltar'));
      el.querySelector('h1').setAttribute('aria-describedby', 'fim-r fim-t');
      on('errs', () => { layer.close(true); layer = null; App.renderAll(); review(t.mistakes.slice(), { volta: st ? { seguir: true, de, anda } : f }); });
    });
    const festa = nova || abriu || st === 3;
    if (st) { UI.fx[festa ? 'win' : 'ok'](); if (festa) UI.rain(); } else UI.fx.bad();
  }
  function dailyEnd() {
    const day = (T() && T().daily) || L.todayKey(), lad = ladder({ daily: day }), hoje = day === L.todayKey();
    if (!T() || !T().daily) App.S.training = newSession({ module: 'daily', daily: day });
    if (!layer) open();
    const t = T(), full = lad.passed >= lad.steps, st = L.streak(), linked = Api.cloudStatus(), s = App.set(), jogou = t.log.length > 0;
    if (s.dailyLog && s.dailyLog.day === day && s.dailyLog.log.length > t.log.length) t.log = s.dailyLog.log; // fechou o app no meio: as mãos de hoje continuam aqui
    // Contra si mesmo e, se veio por um link, contra o amigo
    const eu = App.results().filter(r => r.daily && r.daily !== day), sem = new Date(day + 'T12:00:00'); sem.setDate(sem.getDate() - 6);
    const semana = Stats.dailySummary([...eu, ...lad.list].filter(r => r.daily >= Stats.dayKey(sem.getTime()) && r.daily <= day), X.DAILY_STEPS), antes = Stats.dailySummary(eu.filter(r => r.daily < day), X.DAILY_STEPS);
    const hj = Hoje.proximo(), am = s.duelo && s.duelo.d === day ? s.duelo.n : null, de = am !== null && Ranking.NOME.test(s.duelo.de) ? esc(s.duelo.de) : 'Seu amigo', dif = am === null ? 0 : lad.passed - am;
    finish('Desafio do dia', `<div class="bigscore"><h2>${full ? 'Escada completa!' : lad.passed ? `${L.pl(lad.passed, 'degrau', 'degraus')} hoje` : 'Parou no primeiro degrau'}</h2>${Mascote.fala(`${full ? 'As 5 certas!' : 'A mão em que você parou foi para a revisão.'} ${hoje ? `Amanhã: ${esc(L.temaDeAmanha(day))}.`.replace('?.', '?') : 'O desafio de hoje já está aberto.'}`, full ? 'festa' : 'oi')}</div>
      <div class="paper">${Telas.ladderBars(lad)}<p class="small muted" style="margin-top:10px">Tema: ${esc(X.dailyTheme(day))}</p>${am === null ? '' : `<p class="duelo"><b>Você ${lad.passed} de ${lad.steps} · ${de} ${am} de ${lad.steps}</b>${dif > 0 ? 'Você foi mais longe hoje.' : dif < 0 ? `${de} foi ${dif === -1 ? 'um degrau' : `${-dif} degraus`} mais longe hoje.` : 'Empate hoje.'}</p>`}</div>
      ${hj ? `<button class="btn gold big wide" data-hoje>${hj.txt}</button><button class="btn dark wide" data-home>Voltar ao início</button>` : '<button class="btn gold big wide" data-home>Voltar ao início</button>'}
      ${lad.done && !BUILD.previa ? '<button class="btn dark wide" data-chama>Desafiar um amigo</button>' : ''}
      <div class="kpis two"><div><b class="num">${lad.passed}/${lad.steps}</b><span>degraus</span></div><div><b class="num">${st.cur}</b><span>${st.cur === 1 ? 'dia seguido' : 'dias seguidos'}</span></div></div>
      ${lad.done && semana.days >= 2 ? `<div class="paper"><h3>Você contra você</h3><p class="small muted">Últimos 7 dias: média de ${L.num(semana.avg, 1)} degraus em ${semana.days} desafios.<br>${antes.days && lad.passed > antes.best ? `Novo recorde: ${lad.passed} de ${lad.steps}.` : `Seu melhor: ${Math.max(antes.best || 0, lad.passed)} de ${lad.steps}.`}</p></div>` : ''}
      ${lad.done ? Amigos.posicao('desafio') : ''}
      ${linked.linked && linked.group ? '<div class="paper" id="rank"><p class="small muted">Carregando o ranking do grupo…</p></div>' : ''}
      ${t.log.length ? `<h2>As mãos ${hoje ? 'de hoje' : 'do desafio'}</h2><div class="group">${t.log.map((h, i) => handRow(h, i, `Degrau ${lad.list.length - t.log.length + i + 1}: ${L.subName(h.ex.subtype)}`)).join('')}</div>` : ''}`, (el) => {
      const rk = el.querySelector('[data-ranking]'); if (rk) rk.onclick = () => { UI.fx.tap(); layer.close(); Amigos.abre('desafio'); };
      const c = el.querySelector('[data-chama]'); // as mãos saem da data: o link leva o amigo às mesmas cinco
      if (c) c.onclick = () => { UI.fx.tap(); UI.shareText(`Fiz ${lad.passed} de ${lad.steps} no desafio de poker ${hoje ? 'de hoje' : `de ${day.slice(5).split('-').reverse().join('/')}`} (${X.dailyTheme(day)}). ${hoje ? 'Jogue as mesmas mãos.' : 'Tem um novo por dia.'} Treino grátis, sem apostas: ${UI.endereco()}${hoje ? `#d=${day}.${lad.passed}${Amigos.nome ? `.${Amigos.nome}` : ''}` : ''}`, 'Convite copiado. Cole na conversa.'); };
    });
    if (full && jogou) { UI.fx.win(); UI.rain(); }
    if (linked.linked && linked.group) Api.cloudRanking(day).then(r => { const el = document.getElementById('rank'); if (!el) return; const k = (g) => { const m = /^n(\d)$/.exec(g || ''); return m ? Number(m[1]) : 0; };
      el.innerHTML = !r.ok ? `<p class="small">Não consegui carregar o ranking: ${esc(r.error)}</p>` : `<h3>Ranking do grupo ${esc(linked.group)}</h3><ol class="rank">${(r.rows || []).sort((a, b) => k(b.grade) - k(a.grade) || (a.evLoss || 0) - (b.evLoss || 0) || a.ms - b.ms).map((x, i) => `<li class="${x.me ? 'me' : ''}"><b class="num">${i + 1}º</b><span>${esc(x.display)}${x.me ? ' (você)' : ''}</span><span class="num">${k(x.grade)} de 5</span></li>`).join('') || '<li>Ninguém do grupo jogou hoje ainda.</li>'}</ol>`; });
  }
  function reviewEnd() {
    const t = T(), left = L.dueReviews().length, f = t.volta, n = t.total;
    if (!t.so) App.save({ revDia: L.todayKey() });
    UI.fx.win(); if (t.after) t.after(); else if (n >= L.teto()) { L.marca('review'); L.tick(); } // revisão feita por outro caminho também conta na rotina
    const fila = Api.db.reviews.filter(r => t.ids.includes(r.id) && !r.fixed), errou = t.log.some(h => !h.ok), quando = fila.length ? L.dueTxt(Math.min(...fila.map(r => r.due))) : 'daqui a alguns dias';
    const txt = t.so ? `As datas das mãos que você acertou não mudaram.${errou ? ' As que você errou voltam amanhã.' : ''}`
      : t.ids.length && !fila.length ? (n === 1 ? 'Você fixou esta mão! Ela saiu da revisão.' : 'Você fixou estas mãos! Elas saíram da revisão.')
      : n === 1 ? `1 mão revista. Ela volta ${quando}, para ver se fixou.` : `${n} mãos revistas. A primeira volta ${quando}, para ver se fixou.`;
    const mais = Math.min(L.teto(), left), hj = !f && Hoje.proximo();
    finish('Revisão', `<div class="bigscore">${Art.pic('review')}<h2>${t.so ? 'Reforço feito!' : 'Revisão feita!'}</h2>${Mascote.fala(txt, 'festa')}</div>
      ${f ? `<button class="btn gold big wide" data-volta>${f.seguir ? rumo(f.de, f.anda) : `Tentar a fase ${f.n} de novo`}</button>${f.seguir && !f.anda && !Fases.barrado() ? '' : '<button class="btn dark wide" data-home>Voltar ao mapa</button>'}` : hj ? `<button class="btn gold big wide" data-hoje>${hj.txt}</button><button class="btn dark wide" data-home>Voltar ao início</button>` : left && !t.so ? `<button class="btn gold big wide" data-more-rev>Revisar mais ${mais}</button><button class="btn dark wide" data-home>Voltar ao início</button>` : '<button class="btn gold big wide" data-home>Voltar ao início</button>'}`, (el) => { const v = el.querySelector('[data-volta]'); if (v) v.onclick = () => f.seguir ? segue(f.de, f.anda) : fase(f, true); const m = el.querySelector('[data-more-rev]'); if (m) m.onclick = () => { layer.close(true); layer = null; review(L.dueReviews().slice(0, L.teto())); }; });
  }
  // Uma mão já respondida, só para rever
  function hand(h) {
    const ex = h.ex, g = X.grade(ex, h.chosen), v = verdict(ex, h.chosen, g, facil(T()));
    const l = UI.screen({ name: 'mao', label: 'Mão já jogada', cls: 'train', felt: 'treinar', html: `${UI.head(esc(L.subName(ex.subtype)), { close: 'back' })}<div class="mesa-wrap">${Mesa.html(ex, { units: App.set().units, deal: false })}</div><div class="dock"><div class="tags"><span class="tag">${esc(L.modName(ex.module))}</span>${notes(ex)}</div><h2 class="q ${ex.question.length > 105 ? 'long' : ''}">${Art.textSuits(esc(Simples.nomes(ex.question)))}</h2><button class="btn gold wide" data-ans>Ver a resposta</button></div>` });
    Mesa.settle(l.el);
    l.el.querySelector('[data-close]').onclick = () => l.close();
    l.el.querySelector('[data-ans]').onclick = () => { const s = UI.sheet({ name: 'resp', label: v.title, cls: 'resp', html: `<div class="vh ${v.cls}"><span class="vi">${Art.icon(v.icon)}</span><h2>${v.title}</h2></div>${tabs(ex, 'why')}<div class="rb2">${body(ex, h.chosen, g, 'why')}</div>` }); onSeg(s.el, (_k, val) => { s.el.querySelector('.rb2').innerHTML = body(ex, h.chosen, g, val); s.el.querySelectorAll('[data-seg]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === val)); }); };
  }
  document.addEventListener('keydown', (e) => {
    const t = T(); if (!layer || !t || !t.ex || t.over || UI.top() !== layer || layer.el.querySelector('.tip') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (!t.answered) { const o = /^[1-9]$/.test(e.key) ? t.ex.options[Number(e.key) - 1] : t.ex.options.find(x => ({ f: ['fold'], c: ['call', 'check'], r: ['raise', 'push'], a: ['push', 'raise'] }[e.key.toLowerCase()] || []).includes(x.id)); if (o) { e.preventDefault(); answer(o.id); } }
  });
  return { start, fase, salto, daily, review, open, runAction, Gen, rangeHtml, hand, _dock: (ex) => dock({}, ex), get layer() { return layer; } };
})();
