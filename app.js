// Casca do app: estado, abas que deslizam de lado e a barra de baixo.
const App = (() => {
  const { $, esc } = UI;
  const DEFAULTS = { deck: 4, sound: true, haptic: true, anim: true, timer: 0, sessionLen: 0, dailyGoal: 30, level: 'inter', formats: 'both', format: 'cash', units: 'auto', autoNext: 0, plan: null, quiz: null, intros: {}, read: {}, onboarded: false, tipTable: false, tipAnswer: false, tour: false };
  const TABS = [
    { id: 'aprender', name: 'Aprender', theme: '#4a2584' },
    { id: 'rotina', name: 'Rotina', theme: '#0a5863' },
    { id: 'jornada', name: 'Jornada', theme: '#1b3f93' },
    { id: 'treinar', name: 'Treinar', theme: '#0c5a39' },
    { id: 'perfil', name: 'Perfil', theme: '#7f2037' },
  ];
  const INICIO = 'jornada';
  const S = { tab: INICIO, me: 'fichas', roda: null, lista: false, dia: false, training: null, stats: { days: 30, format: '' } };
  // Só torneio (formatos.js): vale por cima do que estava salvo, sem apagar a escolha antiga de quem jogava cash
  const UM = Engine.SO_TORNEIO ? { formats: 'tournament', format: 'tournament' } : {};
  const set = () => ({ ...DEFAULTS, ...Api.db.settings, ...UM });
  const results = () => Api.db.results;
  const save = (patch) => { const p = Api.setSettings(patch); applySettings(); Conta.later(); return p; };

  function applySettings() {
    const s = set();
    document.body.classList.toggle('deck2', s.deck === 2);
    document.body.classList.toggle('still', s.anim === false || matchMedia('(prefers-reduced-motion: reduce)').matches);
    UI.prefs.sound = !!s.sound; UI.prefs.haptic = !!s.haptic;
  }

  // ---------- barra e deslize ----------
  let pager, btns = [], felts = [], raf = 0, target = null;
  const idx = (id) => TABS.findIndex(t => t.id === id);
  function buildShell() {
    pager = $('pager');
    $('felts').innerHTML = TABS.map(t => `<i class="felt-bg" data-felt="${t.id}"></i>`).join('');
    pager.innerHTML = TABS.map(t => `<section class="tab" id="tab-${t.id}" aria-label="${t.name}" tabindex="-1"></section>`).join('');
    $('bar').innerHTML = TABS.map(t => `<button data-tab="${t.id}">${Art.nav(t.id)}<span class="l">${t.name}</span></button>`).join('');
    btns = [...$('bar').children]; felts = [...$('felts').children];
    btns.forEach((b, i) => { b.onclick = () => { if (S.tab === TABS[i].id) { if (S.tab === 'jornada') return document.querySelector('#tab-jornada .volta').click(); $('tab-' + S.tab).scrollTo({ top: 0, behavior: UI.still() ? 'auto' : 'smooth' }); return; } UI.fx.tap(); go(TABS[i].id); }; });
    pager.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(track); }, { passive: true });
    pager.addEventListener('pointerdown', () => { target = null; }, { passive: true });
    new ResizeObserver(() => { pager.scrollTo({ left: idx(S.tab) * pager.clientWidth, behavior: 'instant' }); paint(idx(S.tab)); }).observe(pager);
  }
  // p = posição entre as abas (2,4 = 40% do caminho entre a 3ª e a 4ª)
  function paint(p) {
    btns.forEach((b, i) => { const a = Math.max(0, 1 - Math.abs(p - i)); b.style.setProperty('--a', a.toFixed(3)); b.style.flexGrow = (1 + a * 0.5).toFixed(3); });
    const lo = Math.floor(p), f = p - lo;
    felts.forEach((el, i) => { el.style.opacity = i === lo ? 1 : i === lo + 1 ? f.toFixed(3) : 0; el.style.zIndex = i === lo + 1 ? 1 : 0; });
  }
  function track() {
    raf = 0;
    const p = Math.max(0, Math.min(TABS.length - 1, pager.scrollLeft / (pager.clientWidth || 1)));
    paint(p);
    const near = Math.round(p);
    if (target !== null) { if (Math.abs(p - target) > 0.02) return; target = null; }
    if (Math.abs(p - near) < 0.3 && TABS[near].id !== S.tab) current(TABS[near].id);
  }
  function current(id) {
    S.tab = id;
    btns.forEach((b, i) => { if (TABS[i].id === id) { b.setAttribute('aria-current', 'page'); b.classList.remove('pop'); if (!UI.still()) { void b.offsetWidth; b.classList.add('pop'); } } else { b.removeAttribute('aria-current'); b.classList.remove('pop'); } });
    TABS.forEach(t => { $('tab-' + t.id).inert = t.id !== id; });
    tema(); voltar(); Mascote.chegou(id);
  }
  // A barra de status do Android acompanha a tela que está na frente
  function tema() {
    const m = document.querySelector('meta[name="theme-color"]'), t = UI.top(), n = t && t.name !== 'tour' && t.el; if (!m || (n && n.matches('.sheet'))) return;
    m.content = !n ? TABS[idx(S.tab)].theme : n.matches('.train') ? '#0a3322' : getComputedStyle(n).getPropertyValue('--f2').trim() || TABS[idx(S.tab)].theme;
  }
  // "Voltar" do Android fora da Jornada leva para ela, em vez de fechar o app
  let vigia = null;
  function voltar() {
    if (typeof CloseWatcher === 'undefined' || BUILD.previa || UI.top()) return; // com uma camada aberta o "voltar" é dela
    if (S.tab === INICIO) { if (vigia) { const w = vigia; vigia = null; w.destroy(); } return; }
    if (vigia) return;
    try { const w = vigia = new CloseWatcher(); w.onclose = () => { if (vigia !== w) return; vigia = null; if (S.tab !== INICIO && !UI.top()) go(INICIO); }; } catch (_) {}
  }
  // parte: qual pedaço do Perfil abrir (fichas, evolucao ou ajustes)
  function go(id, parte) {
    const i = idx(id); if (i < 0) return;
    if (parte) S.me = parte;
    const de = document.activeElement && document.activeElement.closest('.tab');
    target = i; render(id); current(id);
    if (de && de.id !== 'tab-' + id) $('tab-' + id).focus({ preventScroll: true }); // quem usa leitor de tela vai junto para a aba nova
    pager.scrollTo({ left: i * pager.clientWidth, behavior: UI.still() ? 'instant' : 'smooth' });
    if (UI.still()) { target = null; paint(i); }
    clearTimeout(go.t); go.t = setTimeout(() => { target = null; track(); }, 700);
  }

  // ---------- desenho das abas ----------
  function render(id) { const el = $('tab-' + id), y = el.scrollTop; let feito; UI.keepFocus(el, () => { feito = Telas[id](el); }); if (feito !== true) el.scrollTop = y; badges(); }
  // Depois de qualquer mudança: a aba aberta na hora, as outras quando o aparelho estiver livre
  function renderAll() {
    render(S.tab);
    const rest = TABS.map(t => t.id).filter(id => id !== S.tab);
    const step = () => { const id = rest.shift(); if (!id) return; render(id); idle(step); };
    idle(step);
  }
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 500 }) : setTimeout(fn, 30));
  function badges() {
    const due = Logic.dueReviews().length, plan = Logic.routine();
    const left = plan && !plan.doneOn ? Logic.todayTasks().filter(t => !t.pr.done).length : 0;
    const put = (id, n, label) => { const b = btns[idx(id)]; let d = b.querySelector('.dot'); if (!n) { if (d) d.remove(); return; } if (!d) { d = document.createElement('span'); d.className = 'dot num'; b.appendChild(d); } d.textContent = n > 99 ? '99+' : n; d.setAttribute('aria-label', label); };
    // Desafio de hoje por jogar: uma bolinha sem número, que some quando ele termina
    const t = btns[idx('treinar')], so = t.querySelector('.so'), falta = !Logic.ladder().done && set().onboarded;
    if (!falta && so) so.remove(); else if (falta && !so) t.appendChild(UI.el('<span class="dot so" role="img" aria-label="Desafio de hoje por jogar"></span>'));
    const am = Amigos.pedidos(); put('perfil', am, Logic.pl(am, 'pedido de amizade', 'pedidos de amizade'));
    put('rotina', left || due, left ? `${left} tarefas para hoje` : `${due} mãos para revisar`);
  }

  // iPhone com o app na tela inicial: o iOS às vezes entrega uma tela mais curta que o vidro. A sobra de baixo mostra
  // só a cor de fundo do html, então ela acompanha o que estiver encostado nela: a barra, uma folha ou a mesa.
  function bordas() {
    const falta = screen.height - innerHeight, topo = parseFloat(getComputedStyle($('phone')).getPropertyValue('scroll-padding-top')) || 0;
    // com a barra de status por fora do app a diferença é ela, e não uma sobra embaixo
    const curta = navigator.standalone === true && innerHeight > innerWidth && falta > 15 && falta < 110 && topo > 0;
    document.documentElement.classList.toggle('curta', curta);
    const t = UI.top(), n = t && t.name !== 'tour' && t.el;
    const cor = !n ? '' : n.matches('.sheet') || n.querySelector('.res') ? '#fffdf6' : n.matches('.train') ? '#072417' : getComputedStyle(n).getPropertyValue('--f3').trim();
    if (cor) document.documentElement.style.setProperty('--borda', cor); else document.documentElement.style.removeProperty('--borda');
  }
  // Link "Desafiar um amigo": #d=AAAA-MM-DD.N.nome, o dia do desafio, quantos degraus o amigo subiu e quem ele é.
  // Com o nome, jogar também manda o pedido de amizade. Os links antigos, sem ele, continuam valendo. Só vale o de hoje:
  // as mãos saem da data, então são as mesmas nos dois aparelhos. Devolve true quando abriu a folha.
  // No iPhone o link abre no navegador, com dados separados do app instalado: por isso a folha não promete sequência.
  function chamado() {
    if (Amigos.convite(entrada)) return true;
    const m = /^#d=(\d{4}-\d\d-\d\d)\.([0-5])(?:\.([A-Za-z0-9._]{3,20}))?$/.exec(location.hash); if (!m || Login.precisa() || Api.faltaPerfil()) return false; // o convite espera a pessoa entrar e escolher o nome dela
    history.replaceState(history.state, '', location.pathname + location.search);
    if (UI.find('treino')) return false; // não interrompe uma mão
    const hoje = m[1] === Logic.todayKey(), n = Number(m[2]), feito = Logic.ladder().done;
    const quem = Amigos.podePedir(m[3]), nome = m[3] && Ranking.NOME.test(m[3]) ? m[3] : '', chama = nome ? esc(nome) : 'Um amigo';
    if (hoje) save({ duelo: { d: m[1], n, ...(nome ? { de: nome } : {}) } });
    const sh = UI.sheet({ name: 'chamado', label: `${chama} desafiou você`, html: `<div class="mhead">${Art.pic('daily')}<div><h2>${hoje ? `${chama} desafiou você` : 'Este desafio já passou'}</h2><p class="small muted">${hoje ? `${nome ? chama : 'Seu amigo'} acertou ${n} de ${Exercises.DAILY_STEPS} no desafio de hoje. As mãos são as mesmas para você.` : 'Mas o de hoje está aberto, com mãos novas.'}</p></div></div>
      <button class="btn gold big wide" data-j>${feito ? 'Ver a comparação' : hoje ? 'Jogar as mesmas mãos' : 'Jogar o de hoje'}</button><button class="btn flat wide" data-n>Agora não</button>${quem ? `<p class="small ctr">Ao jogar, você também manda um pedido de amizade para ${chama}.</p>` : ''}<p class="small muted ctr">${Login.ligado ? 'Grátis e sem apostas.' : 'Grátis, sem apostas e sem cadastro.'}</p>`, onClose: entrada });
    sh.el.querySelector('[data-j]').onclick = () => { UI.fx.tap(); sh.close(true); if (quem) Amigos.pede(quem).then(r => { if (r.ok) UI.toast(r.msg); }); Treino.daily(); };
    sh.el.querySelector('[data-n]').onclick = () => { UI.fx.tap(); sh.close(); };
    renderAll();
    return true;
  }
  // Tocou no lembrete diário: abre no que falta hoje, sem interromper nada
  function lembrou() {
    if (location.hash === '#hoje') history.replaceState(history.state, '', location.pathname + location.search);
    if (Login.precisa() || UI.busy || !Hoje.ligado()) return; go('jornada'); Hoje.abre();
  }
  const pelaHash = () => { if (location.hash === '#hoje') lembrou(); else chamado(); };
  // Quem ainda não passou pela entrada passa agora: diz o nome e conhece o app com o Leke
  const primeira = () => { if (!chamado()) entrada(); };
  const entrada = () => { if (UI.busy) return; if (Login.precisa()) Login.talvez(); else if (!set().onboarded) Inicio.open(); };
  // Ao voltar para o app ou quando a internet volta: traz o que foi treinado em outro aparelho, no máximo a cada 5 minutos
  let buscou = Date.now();
  function busca(ja) { if (!Api.cloudStatus().linked || (!ja && Date.now() - buscou < 300000)) return; buscou = Date.now(); Conta.sync(true); }
  async function start() {
    await Api.init();
    const retorno = Login.retorno(); // voltou da Apple ou do Google
    applySettings();
    Abertura.fala(Abertura.saudacao(Api.nome(), !set().onboarded));
    buildShell();
    const volta = Versao.volta(); // acabou de trocar de versão: abre onde a pessoa estava
    if (volta && idx(volta.aba) >= 0) { S.tab = volta.aba; S.me = volta.me || S.me; }
    const aba = S.tab;
    current(aba);
    Logic.volta();
    try { Logic.tick(); Logic.todayTasks(); } catch (_) { save({ plan: null }); } // rotina estragada não pode travar a abertura
    renderAll();
    requestAnimationFrame(() => { pager.scrollTo({ left: idx(aba) * pager.clientWidth, behavior: 'instant' }); paint(idx(aba)); });
    document.addEventListener('visibilitychange', async () => { if (document.visibilityState !== 'visible') { if (Logic.tick()) S.dia = true; return; } if (await Api.refresh()) applySettings(); Login.outraJanela(); Logic.volta(); Logic.tick(); Lembrete.confere(); busca(); if (!UI.find('treino')) { renderAll(); setTimeout(Jornada.saudacao, 400); } });
    addEventListener('online', () => busca(true));
    Api.onOther(() => { applySettings(); Login.outraJanela(); if (!UI.find('treino')) renderAll(); });
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => { applySettings(); if (!UI.find('treino')) renderAll(); });
    Versao.liga();
    document.addEventListener('touchstart', () => {}, { passive: true }); // o Safari do iPhone só afunda os botões ao toque se alguém ouvir o toque
    UI.onLayers(tema); UI.onLayers(voltar);
    idle(() => Treino.Gen.aquece()); // o gerador de mãos abre junto com o app, na mesma versão dele
    if (navigator.standalone === true) { new MutationObserver(bordas).observe($('stack'), { childList: true, subtree: true }); addEventListener('resize', bordas); bordas(); }
    if (Api.cloudStatus().linked) Conta.sync(true);
    Lembrete.confere();
    await Abertura.fim(!!volta || !!retorno); // tudo pronto atrás: o Leke termina de dar oi e a tela da vez aparece
    if (Api.falhou) UI.ask({ title: 'Não consegui abrir seus dados', text: 'Eles continuam guardados neste aparelho. Feche o app e abra de novo.', yes: 'Tentar de novo', no: 'Continuar sem eles' }).then(ok => { if (ok) location.reload(); else if (Login.precisa()) Login.abre(); });
    else if (retorno) Login.termina(retorno, primeira);
    else if (Login.precisa()) Login.abre({ fim: primeira });
    else if (Api.faltaPerfil()) Login.abre({ perfil: true, fim: primeira }); // fechou o app no meio do cadastro
    else { primeira(); if (location.hash === '#hoje') lembrou(); if (!UI.busy) Login.termos(); }
    addEventListener('hashchange', pelaHash);
    if (volta) UI.toast('App atualizado');
    Mascote.talvez(volta ? 2600 : 500);
    if (!volta) setTimeout(Jornada.saudacao, 700);
  }
  return { S, TABS, set, save, results, go, render, renderAll, badges, start, entrada, primeira, lembrou, applySettings, esc };
})();
App.start();
