// As abas Aprender, Rotina, Treinar e Perfil (com a Evolução dentro). Cada função desenha dentro do elemento recebido.
const Telas = (() => {
  const L = Logic, { esc, seg, onSeg } = UI;
  const on = (el, sel, fn) => el.querySelectorAll(sel).forEach(b => { b.onclick = (e) => { UI.fx.tap(); fn(b, e); }; });
  const profile = () => ({ suit: 's', ...(Api.db.profile || {}), name: Api.nome() });
  const pcard = (cls = '') => { const p = profile(); return p.foto ? `<span class="pcard comfoto ${cls}" aria-hidden="true">${Art.foto(p.foto)}</span>` : `<span class="pcard ${cls} s-${p.suit || 's'}" aria-hidden="true"><span>${esc((p.name || '?')[0].toUpperCase())}</span>${Art.suit(p.suit || 's')}</span>`; };
  const ladderBars = (lad) => `<span class="ladder" aria-hidden="true">${Array.from({ length: lad.steps }, (_, i) => `<i class="${i < lad.list.length ? (lad.list[i].correct ? 'ok' : 'ko') : ''}"></i>`).join('')}</span>`;
  const FMT = [['cash', 'Cash game'], ['tournament', 'Torneio']];
  const segFmt = (cur) => L.SO ? '' : seg('format', FMT, cur, { label: 'Formato' });
  // A chama da sequência. Quem está parado vê só a chama, sem um zero
  const chama = (st) => `<button class="pill num" data-go="perfil" data-parte="evolucao" aria-label="${!st.cur && st.best ? 'Sequência de treino: comece hoje' : `${L.pl(st.cur, 'dia seguido', 'dias seguidos')} de treino`}. Ver a evolução">${Art.flame()}${!st.cur && st.best ? '' : st.cur}</button>`;

  // A carta de um treino: desenho, nome, a ficha do nível e o acerto recente
  function modCard(info, { tag = 'button', cls = '', attrs = '' } = {}) {
    const { id, n, acc, level, done } = info;
    const label = `${L.modName(id)}. ${level ? `Nível ${level} de 5, ${L.X.LEVEL_NAME[level - 1]}. ` : ''}${n ? `Acerto recente ${L.fmtPct(acc)}.` : 'Ainda não treinado.'}`;
    return `<${tag} class="mc ${n ? '' : 'new'} ${cls}" ${tag === 'button' ? `aria-label="${esc(label)}"` : 'aria-hidden="true"'} ${attrs}>${level ? Art.chip(level) : ''}${done ? `<span class="tick">${Art.icon('check')}</span>` : n ? `<span class="acc num ${L.accClass(acc)}">${L.fmtPct(acc)}</span>` : ''}${Art.pic(id)}<span class="n">${L.modName(id)}</span></${tag}>`;
  }

  // Mesa em perspectiva, com o próximo treino no centro
  const TABLE = `<svg class="arena-table" viewBox="0 0 360 216" aria-hidden="true"><defs><radialGradient id="tg" cx=".5" cy=".36" r=".75"><stop offset="0" stop-color="#27a56b"/><stop offset=".65" stop-color="#127046"/><stop offset="1" stop-color="#0a4a2e"/></radialGradient><linearGradient id="rg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5c3a2c"/><stop offset="1" stop-color="#2b1712"/></linearGradient></defs>
    <ellipse cx="180" cy="188" rx="170" ry="26" fill="#000" opacity=".28"/><path d="M10 128c0-50 76-86 170-86s170 36 170 86v18c0 40-76 62-170 62S10 186 10 146z" fill="#1c0e0b"/><ellipse cx="180" cy="126" rx="170" ry="77" fill="url(#rg)"/><ellipse cx="180" cy="122" rx="158" ry="67" fill="none" class="costura" stroke="#ffd668" stroke-opacity=".5" stroke-width="1.6" stroke-dasharray="6 5"/><ellipse cx="180" cy="122" rx="146" ry="58" fill="url(#tg)"/><ellipse cx="180" cy="122" rx="112" ry="41" fill="none" stroke="#fffaf0" stroke-opacity=".28" stroke-width="2"/>
    ${[[56, 136, 3], [73, 146, 2]].map(([x, y, n], k) => Art.stackOf(x, y, n + 2, 21, ['#cf2f3c', '#2456c7'][k])).join('')}${[[283, 146, 3], [265, 153, 2]].map(([x, y, n], k) => Art.stackOf(x, y, n + 1, 21, ['#ffbf2e', '#211c2b'][k])).join('')}</svg>`;

  // ---------------- TREINAR ----------------
  // Com duas colunas a lista de treinos tem lugar próprio e fica sempre aberta; no celular abre pela seta
  const LARGA = matchMedia('(min-width: 860px) and (min-aspect-ratio: 1/1)');
  LARGA.addEventListener('change', () => App.render('treinar'));
  let vista = null;
  function treinar(el) {
    const s = App.set(), fmt = s.format, lv = L.levels(), act = L.nextAction(fmt), tr = L.track(fmt), lad = L.ladder(), due = L.dueReviews().length;
    const st = L.streak(), nToday = L.todayCount(), goal = s.dailyGoal, T = App.S.training;
    const info = (id) => L.moduleInfo(id, fmt, lv);
    // As cartas em volta da mesa: todos os treinos, na ordem da trilha. O próximo passo pode ser outra coisa
    // (ler, revisar, desafio do dia): aí ele entra como uma carta a mais, na frente.
    const ids = [...L.trilha(), 'mix'], meu = ids.includes(act.module) ? act.module : 'passo', roda = meu === 'passo' ? ['passo', ...ids] : ids;
    if (!roda.includes(App.S.roda)) App.S.roda = null;
    // Fora da trilha (o quiz mostrou que a pessoa já domina o tema) a carta não tem número de passo
    const passo = (id) => { const l = tr ? tr.steps.map(x => x.m) : L.TRACK, k = l.indexOf(id); return k < 0 ? '' : `Passo ${k + 1} de ${l.length} · `; };
    const texto = (id) => {
      if (id === meu) return { t: act.title, d: act.why, go: act.go || 'Jogar' };
      if (id === 'mix') return { t: L.modName(id), d: 'Um pouco de cada treino, sorteado', go: 'Jogar' };
      const i = info(id); return { t: L.modName(id), d: `${passo(id)}${i.n ? `${L.fmtPct(i.acc)} de acerto` : 'ainda não jogado'}`, go: 'Jogar' };
    };
    const cartas = roda.map(id => id === 'passo' ? `<span class="mc" aria-hidden="true">${Art.pic(act.pic)}<span class="n">${esc(act.title)}</span></span>` : modCard(info(id), { tag: 'span', cls: tr && id === meu ? 'next' : '' })).join('');
    const agora = App.S.roda || meu, tx = texto(agora), aberta = LARGA.matches || App.S.lista;
    const resume = T && !T.over && !T.fase && !T.daily && !T.review && T.played > 0;
    const later = L.laterReviews().length, am = s.duelo && s.duelo.d === L.todayKey() ? s.duelo.n : null, amanha = `Amanhã: ${esc(L.temaDeAmanha(L.todayKey()))}`;
    const dia = am !== null ? (lad.done ? `Seu amigo: ${am} de ${lad.steps} · você: ${lad.passed} de ${lad.steps}` : `Seu amigo fez ${am} de ${lad.steps}. Sua vez`)
      : lad.done ? `${lad.passed >= lad.steps ? 'Escada completa!' : `${lad.passed} de ${lad.steps} degraus.`} ${amanha}` : lad.step ? `Continue no degrau ${lad.step + 1}` : '5 mãos. Errou, acabou';
    el.innerHTML = `<h1 class="sr-only">Treinar</h1><div class="col">
      <div class="hud"><button class="me" data-go="perfil" aria-label="${esc(profile().name)}, ${nToday} de ${goal} decisões hoje. Abrir perfil">${pcard()}<span><b>${esc(profile().name)}</b><span class="small num">${nToday >= goal ? 'Meta de hoje batida!' : `${nToday} de ${goal} decisões hoje`}</span></span></button>
        ${chama(st)}</div>
      <div class="hud"><span class="meter" style="flex:1;height:8px" role="progressbar" aria-label="Meta de hoje" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${Math.min(nToday, goal)}"><i style="width:${Math.min(100, nToday / goal * 100)}%"></i></span></div>
      ${segFmt(fmt)}
      <div class="arena" role="group" aria-label="Escolher o treino">${TABLE}<span class="fan">${cartas}</span><button class="gira e" data-q="-1" aria-label="Treino anterior">${Art.icon('back')}</button><button class="gira d" data-q="1" aria-label="Próximo treino">${Art.icon('chev')}</button></div>
      <p class="nexttxt" aria-live="polite"><b>${esc(tx.t)}</b><span class="sub">${esc(tx.d)}</span></p>
      <button class="btn gold big wide playbtn" data-play><span>${tx.go}</span></button>
      ${resume ? `<button class="btn dark wide" data-resume>Continuar a sessão de ${esc(L.modName(T.module))} · ${L.pl(T.played, 'mão', 'mãos')}</button>` : ''}
      <div class="duo">
        <button data-daily><span class="t">${Art.pic('daily')}<b>Desafio do dia</b></span>${ladderBars(lad)}<span class="small">${dia}</span></button>
        <button data-review><span class="t">${Art.pic('review')}<b>Revisar erros</b></span><span class="small">${due ? `<b class="num rdue">${due}</b>${due === 1 ? 'mão para refazer hoje' : 'mãos para refazer hoje'}` : later ? `${L.pl(later, 'erro guardado', 'erros guardados')}. Toque para rever` : 'Nada para hoje. As mãos que você errar voltam aqui'}</span></button>
      </div></div>
      <div class="col">${LARGA.matches ? `<h2>${tr ? 'Treinos, na ordem da trilha' : 'Seus treinos'}</h2>` : `<h2 class="abre"><button data-lista aria-expanded="${!!aberta}" aria-controls="lista">Todos os treinos<span>${Art.icon('down')}</span></button></h2>`}
      <div class="deck" id="lista" ${aberta ? '' : 'hidden'}>${L.trilha().map(id => modCard(info(id), { attrs: `data-mod="${id}"`, cls: tr && tr.next === id ? 'next' : '' })).join('')}${modCard(info('mix'), { attrs: 'data-mod="mix"' })}</div></div>`;
    onSeg(el, (_k, v) => { App.save({ format: v }); App.renderAll(); });
    on(el, '[data-go]', b => App.go(b.dataset.go, b.dataset.parte));
    const joga = () => { const id = App.S.roda || meu; if (id === meu) Treino.runAction(act, fmt); else Treino.start(id, fmt); };
    on(el, '[data-play]', joga);
    const mesa = Roda.monta(el.querySelector('.arena'), { inicio: roda.indexOf(agora),
      mudou: (i) => { const id = roda[i], x = texto(id), q = (c) => el.querySelector(c); App.S.roda = id === meu ? null : id; q('.nexttxt b').textContent = x.t; q('.nexttxt .sub').textContent = x.d; q('.playbtn span').textContent = x.go; if (!App.set().tipRoda) App.save({ tipRoda: true }); },
      toque: (i) => roda[i] === 'passo' ? joga() : Ferramentas.module(roda[i]) });
    if (vista) vista.disconnect();
    if (!App.set().tipRoda && window.IntersectionObserver) { vista = new IntersectionObserver((es) => { if (es.some(x => x.isIntersecting) && !UI.busy) { vista.disconnect(); setTimeout(mesa.chama, 900); } }, { threshold: 0.95 }); vista.observe(el.querySelector('.arena')); }
    on(el, '[data-lista]', b => {
      const l = el.querySelector('#lista'), abre = l.hidden; App.S.lista = abre; l.hidden = !abre; b.setAttribute('aria-expanded', abre);
      if (abre) el.scrollBy({ top: b.getBoundingClientRect().top - el.getBoundingClientRect().top - 24, behavior: UI.still() ? 'auto' : 'smooth' });
    });
    on(el, '[data-resume]', () => Treino.open());
    on(el, '[data-daily]', () => Treino.daily());
    on(el, '[data-review]', () => due ? Treino.review(L.dueReviews().slice(0, L.teto())) : Ferramentas.review());
    on(el, '[data-mod]', b => Ferramentas.module(b.dataset.mod));
  }

  // ---------------- ROTINA ----------------
  function rotina(el) {
    L.tick();
    const s = App.set(), plan = L.routine(), due = L.dueReviews().length, later = L.laterReviews().length, st = L.streak(), n = L.todayCount(), goal = s.dailyGoal;
    const seq = n >= goal ? `Batida! ${L.pl(st.cur, 'dia seguido', 'dias seguidos')}.`
      : st.pend ? `Ontem foi a sua folga. Uma mão hoje mantém ${st.cur === 1 ? 'o seu dia' : `os ${st.cur} dias`}.`
      : st.cur ? `${L.pl(st.cur, 'dia seguido', 'dias seguidos')} · ${st.freeze ? 'folga da semana usada' : '1 folga por semana'}`
      : st.best > 1 ? `Seu recorde: ${st.best} dias. Uma mão começa outra sequência.` : 'Uma mão já começa a sua sequência';
    const goalCard = `<button class="paper goalc" data-goal aria-label="Meta diária: ${n} de ${goal} decisões. Mudar a meta"><span class="gt"><b>Meta de hoje</b><span class="num"><strong>${n}</strong> de ${goal} decisões</span></span><span class="meter"><i style="width:${Math.min(100, n / goal * 100)}%"></i></span><span class="small muted">${seq}</span></button>`;
    const revCard = `<button class="row" data-rev>${Art.pic('review')}<span class="tx"><b>Revisão de erros</b><span class="small">${due ? `${L.pl(due, 'mão', 'mãos')} para refazer hoje` : later ? `Nada vence hoje. Toque para rever ${L.pl(later, 'mão', 'mãos')}` : 'As mãos que você errar voltam aqui'}</span></span>${due ? `<span class="cnt num">${due}</span>` : Art.icon('chev')}</button>`;
    if (!plan) {
      el.innerHTML = `<h1>Rotina</h1><div class="col"><div class="paper empty">${Mascote.svg('aponta')}<h3>Monte a sua rotina</h3><p class="muted">Me responda ${Inicio.curto() ? 'duas' : L.OB.STEPS.length === 6 ? 'seis' : 'cinco'} perguntas rápidas e eu monto o que estudar e treinar em cada dia.</p><button class="btn gold big wide" data-quiz>Montar minha rotina</button></div></div><div class="col">${goalCard}<div class="rows">${revCard}</div></div>`;
    } else {
      const tasks = L.todayTasks(); if (plan.doneOn) tasks.forEach(t => { t.pr.done = true; }); // dia fechado: um erro novo não reabre a tarefa de revisão
      const done = tasks.filter(t => t.pr.done).length, next = plan.doneOn ? null : tasks.find(t => !t.pr.done), total = Math.max(7, plan.days.length), week = Math.floor(plan.day / 7) * 7;
      const track = Array.from({ length: 7 }, (_, i) => { const d = week + i, st = d < plan.day || (d === plan.day && plan.doneOn) ? 'done' : d === plan.day ? 'now' : ''; return `<li class="${st}" ${d === plan.day ? 'aria-current="step"' : ''}>${Art.chip(st === 'done' ? 5 : st === 'now' ? 2 : 0, { text: st === 'done' ? '' : d + 1 })}${st === 'done' ? `<i>${Art.icon('check')}</i>` : ''}<span class="sr-only">Dia ${d + 1}${st === 'done' ? ', feito' : st === 'now' ? ', hoje' : ''}</span></li>`; }).join('');
      const amanha = plan.days[plan.day + 1] || L.OB.maintenanceDay(plan);
      const hero = next ? `<section class="paper nowc"><div class="nt">${Art.pic(next.L.pic)}<div><span class="small muted">${next.i ? 'Agora' : 'Comece por aqui'}</span><h2>${esc(next.L.t)}</h2><p class="small muted">${esc(next.L.d)}</p></div></div>${next.pr.total && next.pr.cur ? `<div class="meter"><i style="width:${next.pr.cur / next.pr.total * 100}%"></i></div><p class="small muted num">${next.pr.cur} de ${next.pr.total}</p>` : ''}<button class="btn gold big wide" data-task="${next.i}">${next.L.go}</button></section>`
        : `<section class="paper nowc done"><div class="nt">${Art.pic('nota')}<div><h2>Tudo feito hoje!</h2><p class="small muted">O dia ${plan.day + 2} abre amanhã: ${esc(L.taskLabel(amanha[0]).t)}${amanha.length > 1 ? ` e mais ${amanha.length - 1}` : ''}.</p></div></div><button class="btn flat wide" data-play>Seguir na Jornada</button></section>`;
      el.innerHTML = `<div class="htitle"><h1>Rotina</h1><button class="btn dark sm" data-week>Ver a semana</button></div><div class="col">
        <ol class="days" aria-label="Dia ${plan.day + 1} da rotina">${track}</ol>
        ${L.leve() && next ? '<p class="sub ctr">Dia leve para retomar. O plano continua de onde parou.</p>' : ''}${hero}</div>
        <div class="col"><h2>Dia ${plan.day + 1} <span class="cap num">${done} de ${tasks.length} feitas</span></h2>
        <div class="group">${tasks.filter(t => t !== next).map(t => `<button class="row ${t.pr.done ? 'isdone' : ''}" data-task="${t.i}">${Art.pic(t.L.pic)}<span class="tx"><b>${esc(t.L.t)}</b><span class="small">${esc(t.L.d)}</span></span>${t.pr.done ? `<span class="okmk">${Art.icon('check')}<span class="sr-only">Feita</span></span>` : t.pr.total ? `<span class="num small muted">${t.pr.cur}/${t.pr.total}</span>` : Art.icon('chev')}</button>`).join('')}</div>
        ${goalCard}<div class="rows">${revCard}</div></div>`;
    }
    on(el, '[data-quiz]', () => Inicio.quiz());
    on(el, '[data-task]', b => Ferramentas.task(Number(b.dataset.task)));
    on(el, '[data-play]', () => App.go('jornada'));
    on(el, '[data-rev]', () => Ferramentas.review());
    on(el, '[data-goal]', () => pickSetting('dailyGoal'));
    on(el, '[data-week]', weekSheet);
  }
  // Um dia em duas linhas: o treino principal e o que mais entra
  const dayTitle = (d) => { const t = d.filter(x => x.kind === 'train').map(x => L.modName(x.module)); return t.length ? t.join(' e ') : d.some(x => x.kind === 'weak') ? 'Seu ponto fraco' : L.taskLabel(d[0]).t; };
  const dayParts = (d) => { const n = (f) => d.filter(f).length, a = n(x => x.kind === 'learn' && L.AULA_DE[x.topic]), r = n(x => x.kind === 'learn' || x.kind === 'terms') - a, h = d.reduce((s, x) => s + (x.kind === 'train' || x.kind === 'weak' ? x.n : 0), 0);
    return [a ? L.pl(a, 'aula', 'aulas') : '', r ? L.pl(r, 'leitura', 'leituras') : '', h ? `${h} decisões` : '', n(x => x.kind === 'daily') ? 'desafio' : '', n(x => x.kind === 'review') ? 'revisão' : '', n(x => x.kind === 'hands') ? 'histórico' : ''].filter(Boolean).join(' · '); };
  function weekSheet() {
    const plan = L.routine(), from = Math.floor(plan.day / 7) * 7, days = L.semana(plan, from);
    const sh = UI.sheet({ name: 'semana', label: 'A semana da sua rotina', html: `<h2>Sua semana</h2><p class="muted">Cada dia abre quando você termina o anterior.</p>
      <ol class="wk">${days.map((d, i) => { const k = from + i, st = k < plan.day || (k === plan.day && plan.doneOn) ? 'done' : k === plan.day ? 'now' : ''; return `<li class="${st}">${Art.chip(st === 'done' ? 5 : st === 'now' ? 2 : 0, { text: k + 1 })}<span class="tx"><span class="sr-only">Dia ${k + 1}${st === 'done' ? ', feito' : st === 'now' ? ', hoje' : ''}. </span><b>${esc(dayTitle(d))}</b><span class="small">${dayParts(d)}</span></span></li>`; }).join('')}</ol>
      <button class="btn flat wide" data-redo>Refazer o quiz e montar outra</button>` });
    on(sh.el, '[data-redo]', () => { sh.close(true); Inicio.quiz(); });
  }

  // ---------------- APRENDER ----------------
  function aprender(el) {
    const s = App.set(), cur = App.S.learn || 'aulas', seen = (id) => Intros.seen(s.intros || {}, id, s.format), read = s.read || {};
    let body = '';
    if (cur === 'aulas') {
      const T = L.trilha(), novo = Aulas.novato(), next = novo ? 'comojoga' : T.find(m => !seen(m)), n = T.filter(seen).length, d = next && Aulas.pega(next, s.format);
      body = `<div class="col">${next ? `<section class="paper nowc"><div class="nt">${Art.pic(next)}<div><span class="small muted">${novo ? 'Comece por aqui' : `Aula ${T.indexOf(next) + 1} de ${T.length}`}</span><h2>${L.aulaNome(next)}</h2><p class="small muted">${esc(d.sub)}</p></div></div><button class="btn gold big wide" data-aula="${next}">Começar a aula</button></section>` : `<section class="paper nowc"><div class="nt">${Art.pic('nota')}<div><h2>Você viu todas as aulas</h2><p class="small muted">Dá para rever qualquer uma quando quiser.</p></div></div></section>`}</div>
        <div class="col"><h2>Todas as aulas <span class="cap num">${n} de ${T.length}</span></h2>
        <div class="deck">${T.map(id => `<button class="mc" data-aula="${id}" aria-label="Aula: ${esc(L.modName(id))}${seen(id) ? ', já vista' : ''}">${seen(id) ? `<span class="tick">${Art.icon('check')}</span>` : ''}${Art.pic(id)}<span class="n">${L.modName(id)}</span></button>`).join('')}</div>
        ${novo ? '' : `<div class="rows"><button class="row" data-aula="comojoga">${Art.pic('comojoga')}<span class="tx"><b>Como se joga</b><span class="small">As regras em dois minutos, tocando</span></span>${seen('comojoga') ? `<span class="okmk">${Art.icon('check')}<span class="sr-only">Vista</span></span>` : Art.icon('chev')}</button></div>`}</div>`;
    } else if (cur === 'textos') {
      const G = [['Comece aqui', null], ['Conceitos e contas', null], ['Guias dos treinos', null], ['Ferramentas', 'Sobre as ferramentas']];
      body = '<div class="blocos">' + G.map(([g, name]) => { const list = Tutorial.TOPICS.filter(t => t.group === g); return `<div><h2>${name || g}</h2><div class="group">${list.map(t => `<button class="row" data-topic="${t.id}">${Art.pic(L.TOPIC_PIC[t.id] || 'termos')}<span class="tx"><b>${esc(Simples.nomes(t.title))}</b></span>${read[t.id] ? `<span class="okmk">${Art.icon('check')}<span class="sr-only">Lido</span></span>` : Art.icon('chev')}</button>`).join('')}</div></div>`; }).join('') + '</div>';
    } else {
      const T = [['ranges', 'ranges', 'Monte seu range', 'Pinte as mãos que abriria e compare'], ['hands', 'hands', 'Analisar histórico', 'Os erros das suas mãos reais']];
      const C = [['potodds', 'Pot odds'], ['ev', 'EV de um blefe'], ['icm', 'ICM do torneio'], ['preflop', 'All-in ou desistir'], ['variancia', 'Variância']];
      body = `<div class="col"><div class="duo big">${T.map(([a, pic, t, d]) => `<button data-tool="${a}">${Art.pic(pic)}<b>${t}</b><span class="small">${d}</span></button>`).join('')}</div></div>
        <div class="col"><h2>Calculadoras</h2><div class="group">${C.map(([id, t]) => `<button class="row" data-calc="${id}">${Art.pic(id === 'preflop' ? 'preflop' : id)}<span class="tx"><b>${t}</b><span class="small">${CALC_TXT[id]}</span></span>${Art.icon('chev')}</button>`).join('')}</div></div>`;
    }
    el.innerHTML = `<h1>Aprender</h1>${seg('learn', [['aulas', 'Aulas'], ['textos', 'Textos'], ['ferr', 'Ferramentas']], cur, { label: 'O que ver' })}${body}`;
    onSeg(el, (_k, v) => { App.S.learn = v; UI.keepFocus(el, () => aprender(el)); el.scrollTop = 0; });
    on(el, '[data-aula]', b => Aulas.intro(b.dataset.aula, App.set().format, () => App.renderAll(), 'Concluir', { treinar: b.dataset.aula !== 'comojoga' }));
    on(el, '[data-topic]', b => Aulas.article(b.dataset.topic, { onClose: () => App.renderAll() }));
    on(el, '[data-calc]', b => Aulas.calc(b.dataset.calc));
    on(el, '[data-tool]', b => Ferramentas[b.dataset.tool]());
  }
  const CALC_TXT = { potodds: 'Que chance de vencer você precisa para pagar', ev: 'Quanto a jogada rende em média', icm: 'Fichas viram prêmio', preflop: L.SO ? 'Que mãos abrem ou dão all-in com o seu stack' : 'Que mãos dão all-in com o seu stack', variancia: 'Quanto é sorte e quanto é jogo' };

  // ---------------- EVOLUÇÃO (parte do Perfil) ----------------
  const PERIODS = [[7, '7 dias'], [30, '30 dias'], [90, '90 dias'], [0, 'Tudo']];
  function delta(cur, prev, { unit = 'pp', up = true } = {}) {
    if (cur === null || prev === null || cur === undefined || prev === undefined) return '';
    const d = cur - prev, v = unit === 'pp' ? Math.round(d * 100) : unit === 's' ? Math.round(d / 1000) : unit === 'n' ? d : Math.round(d * 10) / 10;
    if (!v) return '<span class="dl">igual a antes</span>';
    const good = up ? v > 0 : v < 0;
    if (unit === 'pp') return `<span class="dl ${good ? 'good' : 'badc'}">${L.pl(Math.abs(v), 'ponto', 'pontos')} a ${v > 0 ? 'mais' : 'menos'} que nos ${App.S.stats.days} dias antes</span>`;
    return `<span class="dl ${unit === 'n' ? '' : good ? 'good' : 'badc'}">${v > 0 ? '▲' : '▼'} ${L.num(Math.abs(v))}${unit === 's' ? ' s' : ''}</span>`;
  }
  function evolucao(el) {
    const F = App.S.stats, all = Stats.filter(Stats.training(App.results()), F.module || '', F.format);
    if (!App.results().length) {
      el.innerHTML = `<div class="paper empty">${Mascote.svg('aponta')}<h3>Seu gráfico começa na primeira mão</h3><p class="muted">Jogue a primeira mão e eu mostro aqui seu acerto, seus BB perdidos e onde você mais erra.</p><button class="btn gold big wide" data-play>Jogar agora</button></div>`;
      return on(el, '[data-play]', () => App.go('jornada'));
    }
    const { cur: list, prev } = Stats.period(all, F.days), P = F.days > 0, chart = F.chart || 'acc';
    const acc = Stats.acc(list), ev = Stats.evPer100(list), ms = Stats.avgMs(list), g = Stats.grades(list), gt = g.best + g.ok + g.inacc + g.blunder;
    const series = Stats.dailyFull(list, F.days || list.length).filter(d => (chart === 'acc' ? d.acc : d.ev100) !== null), key = chart === 'acc' ? 'acc' : 'ev100';
    const spots = Stats.weakSpots(list.filter(L.ligado)), weak = spots.filter(w => w.acc < 1).slice(0, 3);
    // as mãos de uma fase ficam juntas, contem ou não para a ficha
    const sess = Stats.sessions(list.map(r => String(r.session).startsWith('fase0-') ? { ...r, session: r.session.replace('fase0-', 'fase-') } : r)).slice(0, 5), ds = Stats.dailySummary(App.results(), L.X.DAILY_STEPS);
    // Só compara com 20 respostas ou mais de cada lado: com menos, é a sorte que pinta o verde e o vermelho
    const nA = Stats.answered(list).length, nB = Stats.answered(prev).length, compara = P && nA >= 20 && nB >= 20, dif = compara ? Math.round((acc - Stats.acc(prev)) * 100) : 0;
    const frase = !P ? '' : !compara ? 'Continue treinando para comparar' : dif >= 3 ? 'Você está melhorando' : dif <= -3 ? 'Caiu um pouco neste período' : 'Você está estável';
    const rec = L.recordes(all), marcaRec = (agora, melhor, txt) => agora >= melhor ? `Agora ${txt(agora)} · é o seu melhor` : `Agora ${txt(agora)} · melhor ${txt(melhor)}`;
    const mods = L.TRACK.map(id => { const l = list.filter(r => r.module === id); return { id, n: Stats.answered(l).length, acc: Stats.acc(l), ev: Stats.evPer100(l) }; }).filter(m => m.n).sort((a, b) => b.n - a.n);
    const goal = App.set().dailyGoal, cal = Stats.calendar(App.results(), 15), lvC = (n) => n === 0 ? 0 : n < goal / 3 ? 1 : n < goal ? 2 : 3;
    const weeks = []; for (let i = 0; i < cal.length; i += 7) weeks.push(cal.slice(i, i + 7));
    const GN = [['best', 'Melhor jogada'], ['ok', 'Correta'], ['inacc', 'Imprecisão'], ['blunder', 'Erro']];
    const filt = [F.format ? L.X.FORMATS[F.format] : '', F.module ? L.modName(F.module) : ''].filter(Boolean).join(' · ');
    el.innerHTML = `<div class="evotopo">${seg('days', PERIODS, F.days, { label: 'Período' })}<button class="btn dark sm wide" data-filter>${filt ? esc(filt) : 'Todos os treinos'} ${Art.icon('down')}</button></div>
      ${!list.length ? `<div class="paper empty"><h3>Nenhuma mão neste período</h3><p class="muted">${App.results().some(r => r.daily) && !F.module ? 'O desafio do dia fica fora desta conta. Jogue uma fase ou um treino, ou escolha um período maior.' : 'Escolha um período maior ou outro treino.'}</p></div>` : `
      ${weak.length ? `<div class="group"><button class="row" data-weak="0">${Art.pic(weak[0].module)}<span class="tx"><b>Treine agora: ${esc(L.subName(weak[0].subtype))}</b><span class="small">${esc(L.rotulo(weak[0].format, `${L.fmtPct(weak[0].acc)} em ${L.pl(weak[0].n, 'mão', 'mãos')}`))}</span></span>${Art.icon('chev')}</button></div>` : ''}
      <div class="blocos"><section class="paper chartc"><div class="bignum"><span><b class="num">${chart === 'acc' ? L.fmtPct(acc) : ev === null ? '—' : L.num(ev, 1)}</b>${compara ? (chart === 'acc' ? delta(acc, Stats.acc(prev)) : delta(ev, Stats.evPer100(prev), { unit: 'bb', up: false })) : ''}</span><span class="small muted">${chart === 'acc' ? `de acerto${frase ? ` · <b>${frase}</b>` : ''}` : `BB perdidos a cada 100 decisões. Contam só as que têm valor em BB: ${L.num(Stats.evCount(list), 0)} de ${L.num(nA, 0)}. Quanto menor, melhor`}</span></div>
        ${Graf.line(series, key)}${seg('chart', [['acc', 'Acerto'], ['ev', 'BB perdidos']], chart, { label: 'Gráfico' })}</section>
      <div class="kpis three"><div><b class="num">${L.num(nA, 0)}</b><span>${nA === 1 ? 'mão' : 'mãos'}</span>${compara ? delta(nA, nB, { unit: 'n' }) : ''}</div><div><b class="num">${ms === null ? '—' : L.num(ms / 1000, 0) + ' s'}</b><span>por decisão</span>${compara ? delta(ms, Stats.avgMs(prev), { unit: 's', up: false }) : ''}</div><div><b class="num">${L.streak().best}</b><span>recorde de dias seguidos</span></div></div>
      <div><h2>Seus recordes</h2><div class="group recs">
        <div class="row"><span class="tx"><b>Acerto em 7 dias</b><span class="small">${rec.agora.acc !== null ? marcaRec(rec.agora.acc, rec.melhor.acc, L.fmtPct) : rec.melhor.acc !== null ? `Melhor: ${L.fmtPct(rec.melhor.acc)}` : 'Aparece com 30 decisões em 7 dias'}</span></span></div>
        <div class="row"><span class="tx"><b>Decisões em 7 dias</b><span class="small">${marcaRec(rec.agora.n, rec.melhor.n, v => L.num(v, 0))}</span></span></div>
        <div class="row"><span class="tx"><b>Acertos seguidos</b><span class="small">Melhor: ${rec.seguidos}</span></span></div></div></div>
      <section class="paper"><h3>Suas respostas</h3><div class="gbar" role="img" aria-label="${GN.map(([k, l]) => `${l}: ${Math.round(g[k] / (gt || 1) * 100)}%`).join(', ')}">${GN.map(([k]) => g[k] ? `<i class="g-${k}" style="flex:${g[k]}"></i>` : '').join('')}</div><ul class="gleg">${GN.map(([k, l]) => `<li><i class="g-${k}"></i>${l}<b class="num">${Math.round(g[k] / (gt || 1) * 100)}%</b></li>`).join('')}</ul></section>
      ${weak.length === 1 ? '' : `<div><h2>${weak.length ? 'Onde você também erra' : 'Onde você mais erra'}</h2>
      ${weak.length ? `<div class="group">${weak.slice(1).map((w, i) => `<button class="row" data-weak="${i + 1}">${Art.pic(w.module)}<span class="tx"><b>${esc(L.subName(w.subtype))}</b><span class="small">${esc(L.rotulo(w.format, L.pl(w.n, 'mão', 'mãos')))}</span></span><span class="num wacc ${L.accClass(w.acc)}">${L.fmtPct(w.acc)}</span>${Art.icon('chev')}</button>`).join('')}</div>` : `<p class="sub">${spots.length ? 'Nenhum ponto fraco por aqui. Bom sinal!' : 'Aparece depois de 12 mãos do mesmo tipo. Com menos que isso, a sorte pesa demais.'}</p>`}</div>`}
      ${!F.module && mods.length > 1 ? `<div><h2>Por treino</h2><section class="paper bars">${(F.all ? mods : mods.slice(0, 4)).map(m => `<button data-m="${m.id}" aria-label="${esc(L.modName(m.id))}: ${L.fmtPct(m.acc)} em ${L.pl(m.n, 'mão', 'mãos')}"><span class="bl"><b>${esc(L.modName(m.id))}</b><span class="small muted num">${L.pl(m.n, 'mão', 'mãos')}</span></span><span class="br"><span class="meter"><i style="width:${m.acc * 100}%"></i></span><b class="num ${L.accClass(m.acc)}">${L.fmtPct(m.acc)}</b></span></button>`).join('')}${mods.length > 4 && !F.all ? `<button class="more" data-all>Ver os ${mods.length} treinos</button>` : ''}</section></div>` : ''}`}
      ${list.length ? '' : '<div class="blocos">'}<div><h2>Dias de treino</h2>
      <section class="paper"><div class="cal" role="group" tabindex="0" aria-label="Calendário das últimas 15 semanas. Use as setas para ver cada dia">${weeks.map(w => `<div>${w.map(d => `<i class="l${lvC(d.n)}" data-d="${d.day}" data-n="${d.n}"></i>`).join('')}</div>`).join('')}</div><p class="small muted calread" aria-live="polite">${L.pl(cal.filter(d => d.n).length, 'dia', 'dias')} com treino, ${cal.filter(d => d.n >= goal).length} com a meta batida. Toque num quadrado para ver o dia.</p><p class="small muted">Fase, treino ou desafio: qualquer decisão conta o dia. Refazer os erros fica de fora. Uma falta por semana não quebra a sequência.</p></section></div>
      ${ds.days ? `<div><h2>Desafio do dia</h2><div class="kpis three"><div><b class="num">${ds.days}</b><span>${ds.days === 1 ? 'jogado' : 'jogados'}</span></div><div><b class="num">${L.num(ds.avg, 1)}</b><span>degraus em média</span></div><div><b class="num">${ds.full}</b><span>${ds.full === 1 ? 'escada completa' : 'escadas completas'}</span></div></div></div>` : ''}
      ${sess.length ? `<div><h2>Últimas sessões</h2><div class="group">${sess.map(x => `<div class="row">${Art.pic(x.module)}<span class="tx"><b>${esc(L.modName(x.module))}</b><span class="small">${new Date(x.start).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}${L.SO ? '' : ` · ${esc(L.X.FORMATS[x.format])}`}</span></span><span class="num wacc ${L.accClass(x.ok / x.n)}">${x.ok}/${x.n}</span></div>`).join('')}</div></div>` : ''}</div>`;
    onSeg(el, (k, v) => { F[k] = v; UI.keepFocus(el, () => evolucao(el)); });
    on(el, '[data-all]', () => { F.all = true; evolucao(el); });
    Graf.bind(el);
    on(el, '[data-weak]', b => { const w = weak[Number(b.dataset.weak)]; Treino.start(w.module, w.format, w.subtype); });
    on(el, '[data-m]', b => { F.module = b.dataset.m; evolucao(el); el.closest('.tab').scrollTop = 0; });
    on(el, '[data-filter]', filterSheet);
    const cbox = el.querySelector('.cal'), cells = [...cbox.querySelectorAll('i')];
    const pick = (c) => { const d = c.dataset; cells.forEach(x => x.classList.toggle('sel', x === c)); el.querySelector('.calread').textContent = `${new Date(d.d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}: ${Number(d.n) ? L.pl(Number(d.n), 'decisão', 'decisões') : 'sem treino'}.`; };
    const near = (e) => { const r = cbox.getBoundingClientRect(), i = Math.floor((e.clientX - r.left) / r.width * weeks.length) * 7 + Math.floor((e.clientY - r.top) / r.height * 7); return cells[Math.max(0, Math.min(cells.length - 1, i))]; };
    cbox.onpointerdown = (e) => { try { cbox.setPointerCapture(e.pointerId); } catch (_) {} cbox.onpointermove = (m) => pick(near(m)); pick(near(e)); };
    cbox.onpointerup = cbox.onpointercancel = () => { cbox.onpointermove = null; };
    cbox.onkeydown = (e) => { const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!step) return; e.preventDefault(); const i = cells.findIndex(c => c.classList.contains('sel')); pick(cells[Math.max(0, Math.min(cells.length - 1, (i < 0 ? cells.length - 1 : i + step)))]); };
  }
  function filterSheet() {
    const F = App.S.stats, picks = (key, list) => `<div class="picks" role="group">${list.map(([v, l]) => `<button data-p="${key}" data-v="${v}" aria-pressed="${(F[key] || '') === v}">${esc(l)}</button>`).join('')}</div>`;
    const sh = UI.sheet({ name: 'filtro', label: 'Filtrar a evolução', html: `<h2>O que mostrar</h2>${L.SO ? '' : `<div class="optrow"><b>Formato</b>${picks('format', [['', 'Cash e torneio'], ...FMT])}</div>`}<div class="optrow"><b>Treino</b>${picks('module', [['', 'Todos'], ...L.TRACK.map(m => [m, L.modName(m)])])}</div><button class="btn flat wide" data-ok>Ver a evolução</button>` });
    on(sh.el, '[data-p]', b => { F[b.dataset.p] = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); App.render('perfil'); });
    on(sh.el, '[data-ok]', () => sh.close());
  }

  // ---------------- PERFIL ----------------
  const PARTES = [['fichas', 'Fichas'], ['evolucao', 'Evolução'], ['amigos', 'Amigos'], ['ajustes', 'Ajustes']];
  const LV = { beginner: 'Iniciante', inter: 'Intermediário', adv: 'Avançado' };
  // Ajustes: título, explicação e opções. Os de duas opções viram interruptor na própria linha.
  const SET = {
    dailyGoal: ['Meta diária', 'Quantas decisões você quer fazer por dia. Muda também as tarefas de treino da rotina.', [[10, '10'], [15, '15'], [30, '30'], [50, '50'], [100, '100']], v => `${v} decisões`],
    level: ['Sua experiência', 'Define onde os treinos começam. Iniciante e intermediário seguem a trilha.', [['beginner', 'Iniciante'], ['inter', 'Intermediário'], ['adv', 'Avançado']], v => LV[v]],
    timer: ['Tempo por decisão', 'Se o relógio zerar, a mão vai para a revisão e não conta no acerto.', [[0, 'Livre'], [10, '10 s'], [20, '20 s'], [30, '30 s']], v => v ? v + ' s' : 'Livre'],
    sessionLen: ['Decisões por sessão', 'No fim aparece o resumo da sessão.', [[0, 'Livre'], [10, '10'], [25, '25'], [50, '50']], v => v ? String(v) : 'Livre'],
    autoNext: ['Avançar sozinho', 'Depois de um acerto, passa para a próxima mão. Os erros esperam você ler.', [[0, 'Não'], [2, '2 s'], [4, '4 s']], v => v ? v + ' s' : 'Não'],
    units: ['Valores da mesa', 'Automático mostra fichas só nas mesas com blinds de verdade.', [['auto', 'Automático'], ['bb', 'BB'], ['chips', 'Fichas']], v => ({ auto: 'Automático', bb: 'BB', chips: 'Fichas' })[v]],
    deck: ['Baralho', 'Quatro cores separam melhor os naipes.', [[4, '4 cores'], [2, '2 cores']], v => v + ' cores'],
  };
  function pickSetting(key) {
    const [t, d, opts] = SET[key];
    const cards = key === 'deck' ? '<div class="seen deckp"></div>' : '';
    const sh = UI.sheet({ name: 'ajuste', label: t, html: `<h2>${t}</h2><p class="muted">${key === 'level' && L.base() ? 'O quiz deu um começo a cada tema. Escolher aqui põe todos os treinos no mesmo nível.' : d}</p>${cards}${seg(key, opts, App.set()[key], { label: t })}` });
    const paintDeck = () => { const c = sh.el.querySelector('.deckp'); if (c) c.innerHTML = Mesa.mini(['As', 'Kh', 'Qd', 'Jc'].map(Engine.parseCard)); };
    paintDeck();
    // a experiência escolhida à mão vale para tudo, e o ponto de partida que o quiz deu a cada tema sai
    onSeg(sh.el, (k, v, b) => { b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); if (k === 'dailyGoal') L.meta(v); else App.save({ [k]: v, ...(k === 'level' && L.base() ? { intros: L.soBase(App.set().intros, false) } : {}) }); App.renderAll(); paintDeck(); });
  }
  function perfil(el) {
    const s = App.set(), p = profile(), st = L.streak(), parte = App.S.me;
    // a ficha mais alta conta só treino já jogado, em cada formato do app
    const lvs = L.levels(), alta = Math.max(0, ...L.TRACK.flatMap(m => Engine.FORMATS_ON.filter(f => L.moduleInfo(m, f, lvs).n).map(f => Stats.levelOf(lvs, m, f, L.startLevel(m)))));
    el.innerHTML = `<h1 class="sr-only">Perfil</h1><div class="col gruda">
      <section class="mecard"><button class="bigcard s-${p.suit || 's'}" data-edit aria-label="${esc(p.name)}. Mudar foto, nome e naipe"><span class="co">${esc((p.name || '?')[0].toUpperCase())}${Art.suit(p.suit || 's')}</span>${p.foto ? Art.foto(p.foto, 'mid') : Art.suit(p.suit || 's', 'mid')}<span class="co b">${esc((p.name || '?')[0].toUpperCase())}${Art.suit(p.suit || 's')}</span></button>
        <div><b class="nm">${esc(p.name)}</b><span class="lvl">${LV[s.level] || ''}</span>${alta ? `<span class="alta small">Sua ficha mais alta: ${Art.CHIP_NAME[alta]}</span>` : ''}
        <dl><div><dt>fases da jornada</dt><dd class="num">${Fases.quantas()}</dd></div><div><dt>estrelas</dt><dd class="num">${Fases.total()}</dd></div><div><dt>dias seguidos</dt><dd class="num">${st.cur}${st.best > st.cur ? `<small> · recorde ${st.best}</small>` : ''}</dd></div></dl></div></section>
      ${seg('me', PARTES, parte, { label: 'Parte do perfil' })}</div>
      <div class="col meb p-${parte}"></div>`;
    onSeg(el, (_k, v) => { App.S.me = v; UI.keepFocus(el, () => perfil(el)); });
    on(el, '[data-edit]', Cadastro.editar);
    ({ fichas, evolucao, ajustes, amigos: Amigos.desenha })[parte](el.querySelector('.meb'));
  }
  const act = (a, pic, t, d) => `<button class="row" data-a="${a}">${Art.pic(pic)}<span class="tx"><b>${t}</b><span class="small">${d}</span></span>${Art.icon('chev')}</button>`;
  function fichas(el) {
    const s = App.set(), lv = L.levels();
    el.innerHTML = `${segFmt(s.format)}
      <p class="sub">4 acertos seguidos sobem a ficha. Fases mais fáceis que a sua ficha não contam.</p>
      <div class="chips">${L.TRACK.map(id => { const l = Stats.levelOf(lv, id, s.format, L.startLevel(id)), joga = L.moduleInfo(id, s.format, lv).n > 0, up = (lv[`${id}|${s.format}`] || {}).up || 0;
        const como = !joga ? 'ainda não jogado' : l >= 5 ? 'nível 5 de 5, o máximo' : `nível ${l} de 5, ${up} de 4 acertos seguidos`;
        return `<button data-mod="${id}" class="${joga ? '' : 'nova'}" aria-label="${esc(L.modName(id))}: ${como}">${Art.chip(l)}<span>${L.modName(id)}</span>${!joga ? '<small>não jogado</small>' : l >= 5 ? '<small>máximo</small>' : `<i class="sobe">${[0, 1, 2, 3].map(i => `<b class="${i < up ? 'on' : ''}"></b>`).join('')}</i>`}</button>`; }).join('')}</div>`;
    onSeg(el, (_k, v) => { App.save({ format: v }); App.renderAll(); });
    on(el, '[data-mod]', b => Ferramentas.module(b.dataset.mod));
  }
  function ajustes(el) {
    const s = App.set(), c = Api.cloudStatus();
    const row = (key) => `<button class="row" data-set="${key}"><span class="tx"><b>${SET[key][0]}</b></span><span class="val">${SET[key][3](s[key])}</span>${Art.icon('chev')}</button>`;
    const parado = matchMedia('(prefers-reduced-motion: reduce)').matches; // o aparelho manda: com o movimento reduzido nele, o app não anima
    const dm = (ts) => new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    const sw = (key, t, d, trava) => `<button class="row" role="switch" aria-checked="${!!s[key] && !trava}" ${trava ? 'disabled' : ''} data-sw="${key}"><span class="tx"><b>${t}</b>${d ? `<span class="small">${d}</span>` : ''}</span><span class="sw" aria-hidden="true"></span></button>`;
    el.innerHTML = `<div class="blocos">${!Login.ligado ? '' : `<div><h2>Conta</h2><div class="group">${act('perfil', 'regras', 'Seu perfil', c.linked ? 'Foto, nome de usuário e naipe' : 'Foto, nome e naipe')}${c.linked && c.senha ? act('senha', 'senha', 'Trocar a senha', 'A senha de entrar com e-mail') : ''}${c.linked ? act('online', 'cloud', 'Sua conta', `${c.email ? `${esc(c.email)}<br>` : ''}Sincronizar, ranking, sair ou excluir`) : act('saiTeste', 'cloud', 'Sair do modo de teste', 'Volta para a tela de entrar. Sem conta, o progresso fica só neste aparelho')}</div></div>`}<div><h2>Treino</h2><div class="group">${['dailyGoal', 'level', 'timer', 'sessionLen', 'autoNext'].map(row).join('')}${Lembrete.cabe() ? `<button class="row" data-a="lembrete"><span class="tx"><b>Lembrete diário</b></span><span class="val">${Lembrete.ligado() ? `${Lembrete.hora()}h` : 'Desligado'}</span>${Art.icon('chev')}</button>` : ''}</div></div>
      <div><h2>Mesa e aparência</h2><div class="group">${['units', 'deck'].map(row).join('')}${sw('sound', 'Sons')}${navigator.vibrate ? sw('haptic', 'Vibração') : ''}${sw('anim', 'Animações', parado ? 'Desligadas pelo ajuste de movimento do aparelho' : '', parado)}</div></div>
      <div><h2>Seus dados</h2><div class="group">
        ${BUILD.previa ? '' : act('backup', 'hands', 'Salvar backup', `Para não perder tudo ao trocar de celular. ${s.backupEm ? `Último: ${dm(s.backupEm)}` : 'Nunca salvo'}`)}
        ${act('restore', 'review', 'Restaurar backup', 'Junta o arquivo ao que já está aqui, sem apagar')}
        ${BUILD.previa ? '' : act('csv', 'variancia', 'Exportar planilha', 'Todas as respostas em CSV')}
        ${Login.ligado || BUILD.previa ? '' : act('online', 'cloud', 'Conta online', c.linked ? `Conectada: ${esc(c.email)}` : 'Avançado: precisa do app de Windows e de um servidor')}</div>
        ${Login.ligado || c.linked ? '' : '<p class="sub">Seu progresso fica só neste aparelho. Antes de trocar de celular ou limpar o navegador, salve o backup.</p>'}</div>
      ${BUILD.previa ? '' : `<div><h2>App</h2><div class="group">${Conta.installed() ? '' : act('install', 'phone', 'Instalar na tela inicial', 'Abre em tela cheia, funciona sem internet e guarda melhor os dados')}${act('indicar', 'nota', 'Indicar a um amigo', 'Mande o endereço do app')}${act('versao', 'phone', 'Procurar atualização', esc(Versao.nome()))}</div></div>`}
      <div><h2>Ajuda e rotina</h2><div class="group"><button class="row" data-a="tour"><span class="tx"><b>Rever o tour com o Leke</b></span>${Art.icon('chev')}</button>${BUILD.previa ? `<button class="row" data-a="entrada"><span class="tx"><b>Ver a primeira entrada de novo</b><span class="small">Só existe nesta prévia</span></span>${Art.icon('chev')}</button>` : ''}${Fases.atual() < Jornada.longe() ? `<button class="row" data-a="salto"><span class="tx"><b>Prova para pular fases</b><span class="small">Para quem já joga bem</span></span>${Art.icon('chev')}</button>` : ''}<button class="row" data-a="quiz"><span class="tx"><b>${s.plan ? 'Refazer o quiz da rotina' : 'Fazer o quiz da rotina'}</b></span>${Art.icon('chev')}</button><button class="row" data-a="intros"><span class="tx"><b>Mostrar as aulas de novo antes dos treinos</b></span>${Art.icon('chev')}</button></div></div>
      ${Login.ligado ? '<div><h2>Privacidade</h2><div class="group">' + [['privacidade', 'Política de privacidade'], ['termos', 'Termos de uso']].map(([k, t]) => `<button class="row" data-a="${k}"><span class="tx"><b>${t}</b></span>${Art.icon('chev')}</button>`).join('') + '</div></div>' : ''}
      <div><h2>Apagar dados</h2><div class="group"><button class="row danger" data-a="wipe"><span class="tx"><b>Apagar tudo deste aparelho</b></span>${Art.icon('chev')}</button></div></div></div>
      <p class="sub foottxt">Treino de estudo para maiores de 18 anos, sem dinheiro e sem apostas. Usar ajuda durante uma partida a dinheiro é proibido na maioria dos sites.</p>`;
    on(el, '[data-set]', b => pickSetting(b.dataset.set));
    on(el, '[data-sw]', b => { const k = b.dataset.sw; App.save({ [k]: !App.set()[k] }); b.setAttribute('aria-checked', App.set()[k]); });
    const A = { lembrete: () => Lembrete.abre(), salto: () => Jornada.salto(), quiz: () => Inicio.quiz(), online: () => Conta.open(), perfil: () => Cadastro.editar(), senha: () => Cadastro.senha(), saiTeste: () => Login.saiTeste(), privacidade: () => Login.legal('privacidade'), termos: () => Login.legal('termos'), backup: () => Conta.backup(), restore: () => Conta.restore(), csv: () => Conta.csv(), install: () => Conta.install(), indicar: () => UI.shareText(`Estou treinando poker neste app. É grátis, sem dinheiro, sem aposta e sem anúncio: ${UI.endereco()}`), versao: () => Versao.botao(), tour: () => Mascote.tour(false, { tudo: true }), entrada: () => { App.save({ onboarded: false, tour: false }); Inicio.open(); },
      intros: () => { App.save({ intros: L.soBase(App.set().intros), aulas: true, puladas: null }); App.renderAll(); UI.toast('Pronto. A aula aparece antes de cada treino outra vez.'); },
      wipe: async () => { if (!await enviaAntes()) return; if (await UI.ask({ title: 'Apagar tudo?', text: `Saem deste aparelho: nome, respostas, fases, revisão, rotina, análises e ajustes${Login.ligado ? ', de todas as contas que já entraram aqui' : ''}. ${!c.linked ? '' : Login.ligado ? 'Você também sai da conta, e o que já foi para ela continua lá. ' : 'O que já foi para a conta online continua lá. '}${BUILD.previa ? '' : 'Para guardar uma cópia, cancele e toque em Salvar backup. '}Não dá para desfazer.`, yes: 'Apagar tudo', danger: true })) { if (Login.ligado && c.linked) await Api.sair(); await Api.wipe(); App.S.training = null; App.S.me = 'fichas'; App.applySettings(); App.renderAll(); App.go('jornada'); if (Login.precisa()) Login.abre(); else Inicio.open(); } } };
    on(el, '[data-a]', b => A[b.dataset.a]());
  }

  // Antes de apagar tudo: o que ainda não chegou à conta tenta subir, e sem internet a pessoa decide
  async function enviaAntes() {
    if (BUILD.previa || !Api.cloudStatus().linked || !Api.falta()) return true;
    UI.toast('Enviando o que falta para a conta…');
    const s = await Promise.race([Conta.sync(true, false), new Promise(ok => setTimeout(() => ok({}), 6000))]); UI.toast('');
    return (s.ok && !Api.falta()) || UI.ask({ title: 'Apagar sem enviar?', text: 'Uma parte do que você treinou ainda não chegou à conta. Se apagar agora, ela se perde.', yes: 'Continuar mesmo assim', no: 'Esperar', danger: true });
  }

  return { treinar, aprender, rotina, perfil, modCard, pcard, ladderBars, chama, on, segFmt, profile };
})();
