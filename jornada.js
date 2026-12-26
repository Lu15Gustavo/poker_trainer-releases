// A aba do meio: o mapa de fases que sobe. Cada treino é uma mesa com o feltro de uma cor, e o caminho passa
// de mesa em mesa. As regras (o que cada fase treina, estrelas guardadas) ficam em fases.js.
const Jornada = (() => {
  const F = Fases, L = Logic, { esc } = UI;
  const PASSO = 112, PLACA = 100, FOLGA = 38, PORTAO = 140; // medidas do mapa, em pixels
  const COR = [['#2d61ce', '#1b3f93', '#0f2664'], ['#158252', '#0c5a39', '#063522'], ['#7040b3', '#4a2584', '#2c1456'], ['#b85a22', '#7e3913', '#4a1f08'], ['#0f818b', '#0a5863', '#053640'], ['#b0354f', '#7f2037', '#4c0f1f'], ['#4d53c9', '#30348c', '#1b1d57'], ['#6a7a22', '#454f13', '#272d08'], ['#a62f82', '#701c57', '#420c32'], ['#55506a', '#312d42', '#1a1726']];
  const XS = { 3: [70, 31, 66], 10: [68, 33, 64, 29, 60, 34, 71, 38, 66, 32] };
  const lado = (k) => (k % 2 ? 1 : -1);
  const xDe = (m, j) => { const x = XS[m.ate - m.de + 1][j]; return lado(m.k) > 0 ? x : 100 - x; };
  const yDe = (j) => PLACA + 80 + j * PASSO; // do pé da mesa até o centro da fase
  const alt = (m) => PLACA + (m.ate - m.de + 1) * PASSO + FOLGA + (m.k === F.GRANDE ? 170 : F.portao(m.k) ? PORTAO : 0); // no fim do caminho cabe a taça ou o portão
  const PES = [0, 0]; for (let k = 1; k <= F.GRANDE; k++) PES[k + 1] = PES[k] + alt(F.mesa(k)); // onde cada mesa começa, de baixo para cima
  const pe = (k) => PES[k];
  const lugar = (n) => { const m = F.mesa(F.fase(n).mesa), j = n - m.de; return { x: xDe(m, j), y: pe(m.k) + yDe(j) }; };
  const noPortao = 98; // do alto da mesa até o meio do portão
  // Onde a pessoa está: na fase da vez ou, com a mesa pronta e ficha faltando, parada no portão
  const aqui = (s) => { const b = F.barrado(s); return b ? { x: 50, y: pe(b.k + 1) - noPortao + 12 } : lugar(F.atual(s)); };

  const estrela = (on) => `<svg class="est ${on ? 'on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.800l3.1 6.5 7.1.9-5.2 4.9 1.3 7.100L12 17.700l-6.3 3.500L7 14.1 1.8 9.200l7.1-.9z"/></svg>`;
  const estrelas = (st, cls = '') => `<span class="ests ${cls}" role="img" aria-label="${L.pl(st, 'estrela', 'estrelas')} de 3">${[1, 2, 3].map(i => estrela(i <= st)).join('')}</span>`;

  // O caminho de uma mesa: sai do pé, passa pelas fases e sobe para a próxima
  function trilha(m, s) {
    const H = alt(m), pts = [[50, H], [50, H - PLACA + 6]], u = F.topo(s); let abertas = 0;
    for (let n = m.de; n <= m.ate; n++) { pts.push([xDe(m, n - m.de), H - yDe(n - m.de)]); if (F.livre(n, s)) abertas++; }
    if (F.portao(m.k)) pts.push([50, noPortao]);
    pts.push([50, m.k === F.GRANDE ? 188 : 0]);
    const d = (p) => p.map(([x, y], i) => { if (!i) return `M${x} ${y}`; const [a, b] = p[i - 1], c = (b + y) / 2; return `C${a} ${c} ${x} ${c} ${x} ${y}`; }).join('');
    const ate = m.k < u || (m.k === F.GRANDE && F.estrelas(m.ate)) ? pts.length : abertas ? abertas + 2 + (F.barrado(s) ? 1 : 0) : 0; // parado no portão, o ouro chega até ele
    return `<svg class="trilha" viewBox="0 0 100 ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="t0" d="${d(pts)}"/><path class="t1" d="${d(pts)}"/>${ate ? `<path class="t2" d="${d(pts.slice(0, ate))}"/>` : ''}</svg>`;
  }
  // Enfeites do lado vazio do caminho
  const CARTAS = (a, b) => `<svg viewBox="0 0 64 64" aria-hidden="true">${Art.card(9, 13, 27, 38, -12, a)}${Art.card(28, 13, 27, 38, 12, b)}</svg>`;
  const PILHA = (a, b) => `<svg viewBox="0 0 64 64" aria-hidden="true">${Art.stackOf(8, 58, 5, 22, a)}${Art.stackOf(34, 58, 3, 22, b)}</svg>`;
  function enfeite(m, j, n) {
    const x = xDe(m, j) < 50 ? 82 : 18, k = (m.k * 3 + j) % 4, C = Art.C;
    const h = m.m === null ? Art.pic(F.fase(n).m) : [() => PILHA(C.RED, C.BLUE), () => CARTAS('s', 'h'), () => PILHA(C.GOLD, C.GREEN), () => CARTAS('d', 'c')][k]();
    return `<span class="enf ${m.m === null ? 'tr' : ''} ${F.livre(n) ? '' : 'longe'}" style="left:${x}%;bottom:${yDe(j) + 4}px">${h}</span>`;
  }
  // Os amigos ao lado da fase em que cada um está, do lado de fora do caminho. Mais de três: o resto fica no ranking
  function turma({ n, l }) {
    const p = lugar(n), fora = p.x > 50 ? 1 : -1, fila = l.length > 3 ? l.slice(0, 2) : l, resto = l.length - fila.length;
    return `<span class="turma" style="left:calc(${p.x}% + ${fora * 59}px);bottom:${p.y}px">${fila.map(a => `<button data-amigo="${esc(a.usuario)}" aria-label="${esc(a.usuario)} está na fase ${n}">${Art.foto(a.foto)}</button>`).join('')}${resto ? `<button class="num" data-amigos aria-label="Mais ${resto} amigos na fase ${n}. Ver o ranking">+${resto}</button>` : ''}</span>`;
  }
  const FIM = { aula: 'play', prova: 'coroa', final: 'coroa', grande: 'coroa' };
  function no(m, n, atual, s) {
    const f = F.fase(n), st = F.estrelas(n), vez = n === atual && !F.barrado(s), est = vez ? 'agora' : st ? 'feita' : F.livre(n, s) ? 'livre' : 'trava', j = n - m.de;
    const aria = `Fase ${n}. ${L.modName(f.m)}, ${F.TIPO[f.tipo].toLowerCase()}. ${st ? `Feita, ${L.pl(st, 'estrela', 'estrelas')} de 3` : est === 'trava' ? 'Fechada' : 'Jogar'}.`;
    return `<button class="fase ${est} d${String(n).length} ${FIM[f.tipo] === 'coroa' ? 'chefe' : ''}" data-fase="${n}" ${vez ? 'aria-current="step"' : ''} tabindex="${vez ? 0 : -1}" ${est === 'trava' ? 'aria-disabled="true"' : ''} aria-label="${esc(aria)}" style="left:${xDe(m, j)}%;bottom:${yDe(j)}px">${Art.chip(0, { text: n })}${FIM[f.tipo] ? `<i class="sel">${Art.icon(FIM[f.tipo])}</i>` : ''}${st ? estrelas(st) : ''}${vez ? `<b class="jogar">${st && st < 3 ? 'Melhorar' : 'Jogar'}</b>` : ''}</button>`;
  }
  // O portão atravessa o caminho no fim da mesa: diz o nível de ficha que pede e quantos treinos já chegaram nele
  function cancela(m, s) {
    const g = F.portao(m.k), passou = m.k < F.topo(s), b = F.barrado(s), preso = !!b && b.k === m.k, n = L.TRACK.length, ok = n - F.faltam(g).length;
    const txt = passou ? 'Portão aberto' : ok === n ? 'Fichas prontas' : `${ok} de ${n} prontos`;
    return `<button class="portao ${passou ? 'aberto' : preso ? 'agora' : ''}" data-portao="${m.k}" tabindex="${preso ? 0 : -1}" ${preso ? 'aria-current="step"' : ''} aria-label="Portão depois da fase ${m.ate}: ficha nível ${g} em todos os treinos. ${txt}." style="bottom:${alt(m) - noPortao}px">${Art.chip(g)}<span><b>Ficha nível ${g}</b><span class="small">${txt}</span>${passou || ok === n ? '' : `<span class="meter" aria-hidden="true"><i style="width:${ok / n * 100}%"></i></span>`}</span>${Art.icon(passou ? 'check' : 'cadeado')}${preso ? '<i class="jogar">Estudar</i>' : ''}</button>`;
  }
  // O que falta para abrir a mesa seguinte à última aberta
  const pede = (u, p) => p.restam && !p.falta ? (p.restam === 1 ? 'Falta 1 fase' : `Faltam ${p.restam} fases`) : `Abre com ${F.minimo(u)} estrelas`;
  function placa(m, s) {
    const u = F.topo(s), p = F.placar(m.k, s), min0 = F.minimo(u);
    const dif = m.m || m.k === F.GRANDE ? '' : ` · ${L.X.LEVEL_NAME[F.fase(m.ate).lv - 1]}`; // quanto mais fundo, mais difícil: a placa mostra o nível das mãos
    // Na mesa em que a pessoa está, o que falta para a próxima
    if (m.k === u && u < F.GRANDE && (p.restam || p.falta)) return p.falta ? `<span class="small">${p.tem} de ${min0} estrelas para avançar</span><span class="meter" aria-hidden="true"><i style="width:${p.tem / min0 * 100}%"></i></span>` : `<span class="small">${p.restam === 1 ? 'Falta 1 fase' : `Faltam ${p.restam} fases`} para avançar</span>`;
    if (m.k <= u) return `<span class="small">${p.tem} de ${p.max} estrelas${dif}</span>`;
    if (m.k > u + 1 || F.barrado(s)) return `<span class="small">${Art.icon('cadeado')}Mesa ${m.k}${dif}</span>`;
    const q = F.placar(u, s), min = F.minimo(u);
    return `<span class="small">${Art.icon('cadeado')}${pede(u, q)}</span><span class="meter" role="img" aria-label="${Math.min(q.tem, min)} de ${min} estrelas"><i style="width:${Math.min(1, q.tem / min) * 100}%"></i></span>`;
  }
  // A mesa entra vazia no mapa, só com o tamanho, e é desenhada quando a pessoa chega perto dela
  const casca = (k, u) => { const m = F.mesa(k), C = COR[(k - 1) % COR.length]; return `<li class="mj ${k > u ? 'fechada' : ''}" data-mesa="${k}" style="--f1:${C[0]};--f2:${C[1]};--f3:${C[2]};height:${alt(m)}px"></li>`; };
  function recheio(k, atual, s) {
    const m = F.mesa(k), ns = Array.from({ length: m.ate - m.de + 1 }, (_, i) => m.de + i);
    return `<div class="mi">${trilha(m, s)}${ns.map((n, j) => enfeite(m, j, n)).join('')}${k === F.GRANDE ? `<span class="enf tr taca ${F.estrelas(m.ate) ? '' : 'longe'}" style="left:50%;bottom:${alt(m) - 156}px">${Art.pic('icm')}</span>` : ''}
      <div class="placa">${Art.pic(m.m || (k === F.GRANDE ? 'icm' : 'mix'))}<span><h2>${esc(m.nome)}</h2>${placa(m, s)}</span></div>
      ${ns.map(n => no(m, n, atual, s)).join('')}${F.portao(k) ? cancela(m, s) : ''}</div>`;
  }

  // ---------- a aba ----------
  let alvo = null, raf = 0, visto = 0; // visto: onde a pessoa estava no último desenho (a fase, ou a fase e meia no portão)
  const meio = (el, n) => { const mp = el.querySelector('.mapa'); return mp.offsetTop + mp.offsetHeight - (n === F.atual() ? aqui() : lugar(n)).y - el.clientHeight * 0.52; };
  let medida = null, marca = ''; // marca: o que o mapa mostrava no último desenho; igual, não refaz
  const posiciona = (el, n) => { const v = el.querySelector('.voce'), p = n === F.atual() ? aqui() : lugar(n); v.classList.remove('anda'); v.style.left = p.x + '%'; v.style.bottom = p.y + 'px'; };
  const mostra = (el, n, suave) => el.scrollTo({ top: meio(el, n), behavior: suave && !UI.still() ? 'smooth' : 'instant' });
  function desenha(el) {
    const s = F.feitas(), atual = F.atual(s), st = L.streak(), pos = aqui(s), preso = !!F.barrado(s), onde = preso ? atual + 0.5 : atual, gente = Amigos.noMapa();
    const novo = !el.querySelector('.mapa'), doPe = el.scrollHeight - el.scrollTop;
    const agora = [s, st.cur, st.best > 0, App.set().formats, L.nivelJornada(), F.fichas().map(x => x.lv).join(''), App.set().portao, Telas.pcard(), JSON.stringify(gente), Hoje.botao()].join('|');
    if (!novo && agora === marca) { if (visto === onde && !alvo) posiciona(el, atual); return true; }
    marca = agora;
    el.innerHTML = `<div class="jhud"><div><h1>Jornada</h1><span class="small num">${F.quantas(s)} de ${F.MAX} fases</span></div><button class="pill num" data-est aria-label="${L.pl(F.total(), 'estrela', 'estrelas')}. Ver o que falta para avançar">${estrela(true)}${F.total()}</button>${Telas.chama(st)}</div>
      <ol class="mapa">${Array.from({ length: F.GRANDE }, (_, i) => casca(i + 1, F.topo(s))).join('')}<li class="mi solo" role="presentation">${gente.map(turma).join('')}<span class="voce" style="left:${pos.x}%;bottom:${pos.y}px">${F.quantas(s) < 3 ? '<i class="vc">Você</i>' : ''}${Telas.pcard()}</span></li></ol>
      ${Hoje.botao()}<button class="volta off" data-volta aria-label="${preso ? 'Voltar para o portão' : `Voltar para a fase ${atual}`}">${Art.icon('down')}</button>`;
    const mapa = el.querySelector('.mapa'), lis = [...mapa.querySelectorAll('.mj')];
    const enche = (k) => { const li = lis[k - 1]; if (li && !li.firstChild) li.innerHTML = recheio(k, atual, s); };
    // Desenha as mesas à vista e as que ficam a até duas telas dali
    const perto = () => { const H = el.clientHeight || 800, pe0 = mapa.offsetTop + PES[F.GRANDE + 1], de = pe0 - el.scrollTop - 3 * H, ate = pe0 - el.scrollTop + 2 * H; for (let k = 1; k <= F.GRANDE; k++) if (PES[k + 1] >= de && PES[k] <= ate) enche(k); };
    enche(F.mesaDe(atual));
    mapa.onclick = (e) => { const am = e.target.closest('.turma button'); if (am) { UI.fx.tap(); return am.dataset.amigo ? Amigos.amigo(am.dataset.amigo) : Amigos.abre('jornada'); } const b = e.target.closest('[data-fase]'); if (b) return abre(Number(b.dataset.fase), b); const g = e.target.closest('[data-portao]'); if (g) return portao(Number(g.dataset.portao)); if (e.target.closest('.placa')) { UI.fx.tap(); oQueFalta(); } }; // a placa responde com o que falta para avançar
    el.querySelector('[data-parte]').onclick = () => { UI.fx.tap(); App.go('perfil', 'evolucao'); };
    el.querySelector('[data-est]').onclick = () => { UI.fx.tap(); if (F.topo() === F.GRANDE) UI.toast(`${L.pl(F.total(), 'estrela', 'estrelas')} em ${F.MAX} fases.`); else oQueFalta(); };
    const hj = el.querySelector('[data-hoje]'); if (hj) hj.onclick = () => { UI.fx.tap(); Hoje.abre(); };
    const v = el.querySelector('.volta');
    v.onclick = () => { UI.fx.tap(); mostra(el, atual, true); el.querySelector('[aria-current="step"]').focus({ preventScroll: true }); };
    const olha = () => { raf = 0; perto(); const d = el.scrollTop - meio(el, atual), longe = Math.abs(d) > el.clientHeight * 0.55; v.classList.toggle('off', !longe); v.classList.toggle('vira', d > 0); v.tabIndex = longe ? 0 : -1; };
    el.onscroll = () => { if (!raf) raf = requestAnimationFrame(olha); };
    if (novo || visto !== onde) mostra(el, atual); else el.scrollTop = el.scrollHeight - doPe;
    visto = onde; olha();
    // Girou o aparelho ou mudou a janela: a fase atual continua à vista
    el.olha = olha;
    if (!medida && window.ResizeObserver) { let h = el.clientHeight; medida = new ResizeObserver(() => { if (el.clientHeight === h || !el.clientHeight) return; h = el.clientHeight; if (el.querySelector('.volta').classList.contains('off')) mostra(el, F.atual()); el.olha(); }); medida.observe(el); }
    // Teclado: Tab entra só na fase atual, e as setas andam pelo mapa
    mapa.onkeydown = (e) => { const k = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key], g = Number(e.target.dataset && e.target.dataset.portao), n = g ? F.mesa(g).ate + (k < 0 ? 1 : 0) : Number(e.target.dataset && e.target.dataset.fase); if (!k || !n) return; e.preventDefault(); if (n + k >= 1 && n + k <= F.MAX) enche(F.mesaDe(n + k)); const b = el.querySelector(`[data-fase="${n + k}"]`); if (b) { b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'center', behavior: UI.still() ? 'auto' : 'smooth' }); } };
    return true; // a posição da rolagem já foi cuidada aqui
  }
  // Numa mesa nova a chegada fica à vista: a folha da fase só abre no toque
  function chegou(n, de) { if (Conta.convida()) return; if (F.mesaDe(n) > F.mesaDe(de)) UI.toast(`Mesa nova: ${F.mesa(F.mesaDe(n)).nome}.`.replace('?.', '?')); else abre(n); }
  // A carta anda da fase "de" até a atual, e a próxima fase se apresenta
  function anda(de) {
    if (App.S.tab !== 'jornada') App.go('jornada');
    const el = document.getElementById('tab-jornada'), v = el.querySelector('.voce'), n = F.atual(), a = lugar(de), b = lugar(n);
    if (UI.still()) { mostra(el, n); return chegou(n, de); }
    v.style.transition = 'none'; v.style.left = a.x + '%'; v.style.bottom = a.y + 'px'; mostra(el, de); void v.offsetWidth;
    v.style.transition = ''; v.classList.add('anda');
    clearTimeout(alvo);
    // tocou no mapa durante a caminhada: ela termina na hora e a folha não abre por cima do toque
    el.addEventListener('pointerdown', () => { if (!alvo) return; clearTimeout(alvo); alvo = null; posiciona(el, n); }, { once: true });
    alvo = setTimeout(() => { v.style.left = b.x + '%'; v.style.bottom = b.y + 'px'; mostra(el, n, true); UI.fx.tap(); alvo = setTimeout(() => { alvo = null; v.classList.remove('anda'); if (!UI.top() && App.S.tab === 'jornada') chegou(n, de); }, 1150); }, 320);
  }

  // ---------- antes da fase ----------
  const Q = (f) => `${f.maos} ${F.unidade(f)}`;
  const QUE = { aula: (f) => f.aula && Aulas.sozinha(f.m, f.format) ? `Uma aula curta e ${Q(f)} com calma` : f.m === 'mix' ? `${Q(f)}, um pouco de cada treino` : `${Q(f)} com calma`, pratica: (f) => `${Q(f)} para pegar o jeito`, prova: (f) => `Prova: ${Q(f)} mais difíceis`, sorteio: (f) => `${Q(f)} de um treino sorteado`, final: (f) => `Final: ${Q(f)}, um pouco de cada treino`, grande: (f) => `Grande final: ${Q(f)} no nível mais difícil, um pouco de cada treino` };
  // Por que a fase ainda está fechada
  function motivo(geral) {
    const u = F.topo(), m = F.mesa(u), p = F.placar(u);
    if (!p.restam) return `${p.falta === 1 ? 'Falta 1 estrela' : `Faltam ${p.falta} estrelas`} nas fases ${m.de} a ${m.ate}.`;
    const g = F.portao(u), e = F.faltam(g).length ? ` Depois, o portão pede ficha nível ${g} em todos os treinos.` : '';
    if (geral) return `Mesa atual: ${p.tem} de ${p.max} estrelas. A próxima abre com as fases ${m.de} a ${m.ate} feitas e ${F.minimo(u)} estrelas.${e}`;
    return u < F.SOLTAS ? `Passe da fase ${F.atual()} para chegar nesta.` : `Faça as fases ${m.de} a ${m.ate} e junte ${F.minimo(u)} estrelas.`;
  }
  const oQueFalta = () => F.barrado() ? portao() : UI.toast(motivo(true));
  // A folha do portão: os treinos que ainda não chegaram no nível pedido, do mais perto ao mais longe, cada um a um toque
  function portao(k = F.barrado().k) {
    UI.fx.tap();
    const g = F.portao(k), m = F.mesa(k), fs = F.faltam(g), b = F.barrado(), preso = !!b && b.k === k, fm = App.set().format;
    if (k < F.topo()) return UI.toast('Este portão já está aberto.');
    if (!fs.length) return UI.toast(`Suas fichas já bastam. Este portão abre quando você terminar as fases ${m.de} a ${m.ate}.`);
    const falta = (x) => x.lv === g - 1 ? (x.up === 3 ? 'falta 1 acerto' : `faltam ${4 - x.up} acertos seguidos`) : `faltam ${g - x.lv} níveis`;
    const sh = UI.sheet({ name: 'portao', label: `Portão da fase ${m.ate}`, html: `<div class="mhead">${Art.chip(g)}<div><h2>Ficha nível ${g} em tudo</h2><p class="small muted">Portão depois da fase ${m.ate}</p></div></div>
      <p>${preso ? `Para jogar a fase ${m.ate + 1}` : `Para passar da fase ${m.ate}`}, leve ${fs.length === 1 ? 'este treino' : `estes ${fs.length} treinos`} ao nível ${g}. Cada 4 acertos seguidos sobem um nível.</p>
      <div class="group flatg">${fs.map(x => `<button class="row" data-m="${x.m}">${Art.pic(x.m)}<span class="tx"><b>${esc(L.modName(x.m))}</b><span class="small">Nível ${x.lv}, ${falta(x)}</span></span>${Art.chip(x.lv)}${Art.icon('chev')}</button>`).join('')}</div>` });
    const pe = UI.el(`<div class="sfoot"><button class="btn gold big wide">Treinar ${esc(L.modName(fs[0].m))}</button></div>`); sh.el.appendChild(pe);
    pe.firstChild.onclick = () => { UI.fx.tap(); sh.close(true); Treino.start(fs[0].m, fm); };
    sh.el.querySelectorAll('[data-m]').forEach(x => { x.onclick = () => { UI.fx.tap(); sh.close(true); Ferramentas.module(x.dataset.m); }; });
  }
  // A prova para pular fases: o que ela pede e até onde leva
  const longe = () => Fases.SALTO.metas[Fases.SALTO.metas.length - 1][1]; // a fase mais longe aonde a prova chega
  function salto() {
    const n = F.atual(), S = F.SALTO, sh = UI.sheet({ name: 'salto', label: 'Prova para pular fases', html: `<div class="mhead">${Art.pic('mix')}<div><h2>Prova para pular fases</h2><p class="small muted">Para quem já joga bem</p></div></div>
      <p>São ${S.maos} mãos, quase todas de assuntos diferentes. Quanto mais você acertar, mais longe começa.</p>
      <table class="metas"><tbody>${S.metas.map(([c, f]) => `<tr class="${f <= n ? 'ja' : ''}"><th>${c === S.maos ? `As ${c}` : `${c} certas`}</th><td>Fase ${f}</td></tr>`).join('')}</tbody></table>
      <button class="btn gold big wide" data-j>Fazer a prova</button><button class="btn flat wide" data-n>Agora não</button><p class="small muted ctr">Se não passar, sua Jornada continua igual. Os acertos e erros contam nas suas fichas.</p>` });
    sh.el.querySelector('[data-j]').onclick = () => { UI.fx.tap(); sh.close(true); Treino.salto(); }; sh.el.querySelector('[data-n]').onclick = () => { UI.fx.tap(); sh.close(); };
  }
  function abre(n, b) {
    const f = F.fase(n), atual = F.atual(), st = F.estrelas(n), p = F.placar(f.mesa);
    if (!F.livre(n)) { if (F.barrado()) return portao(); UI.fx.tap(); UI.toast(motivo()); if (b && !UI.still()) { b.classList.remove('nega'); void b.offsetWidth; b.classList.add('nega'); } return; }
    UI.fx.tap(); if (alvo) { clearTimeout(alvo); alvo = null; posiciona(document.getElementById('tab-jornada'), atual); } // tocou no meio da caminhada
    const vista = Intros.has(f.m) && Intros.seen(App.set().intros || {}, f.m, f.format), atalho = n === atual && !st && n <= F.FIXAS && f.tipo !== 'prova' && f.m !== 'mix';
    const aula = vista ? 'Rever a aula' : f.aula && !Aulas.sozinha(f.m, f.format) ? 'Ver a aula antes' : '';
    // Direto para a prova: com quantos corações ela abre a próxima mesa
    const prova = atalho && F.fase(f.mesa * 3), cor = atalho && ([1, 2, 3].find(v => !F.placar(f.mesa, F.grava(F.feitas(), prova.n, v)).falta) || 3);
    const tb = App.set().tombos || {}, ajuda = f.m !== 'mix' && !st && tb.n === n && tb.q >= 2;
    const joga = n === atual && !st && n <= F.FIXAS && !['zero', undefined].includes((App.set().quiz || {}).exp); // quem disse que nunca jogou não vê a prova aqui
    const sh = UI.sheet({ name: 'fase', label: `Fase ${n}`, html: `<div class="mhead">${Art.pic(f.m)}<div><h2>Fase ${n}</h2><p class="small muted">${esc(L.modName(f.m))}${L.SO ? '' : ` · ${esc(L.X.FORMATS[f.format])}`}</p></div>${st ? estrelas(st) : ''}</div>
      <p>${QUE[f.tipo](f)}.${f.mesa === F.topo() && !p.restam && p.falta ? ` ${p.falta === 1 ? 'Falta 1 estrela' : `Faltam ${p.falta} estrelas`} para abrir a próxima mesa.${st === 3 ? ` Esta já tem as 3: melhore a fase ${atual}.` : ''}` : ''}${st && st < 3 ? ' Vale sempre o seu melhor resultado.' : ''}</p>
      <div class="dific"><span class="small">Dificuldade</span><span class="meter" aria-hidden="true"><i style="width:${Math.round(8 + (f.nivel - 1) / 4 * 92)}%"></i></span><b class="small">${L.X.LEVEL_NAME[f.lv - 1]}</b></div>
      <div class="regra"><span class="vidas" aria-hidden="true">${`<i>${Art.suit('h')}</i>`.repeat(F.VIDAS)}</span><span class="small">Cada erro${App.set().timer ? ` ou tempo esgotado (${App.set().timer} s)` : ''} tira um coração. Os que sobrarem viram estrelas.</span></div>
      <button class="btn gold big wide" data-j>${st ? 'Jogar de novo' : 'Jogar'}</button>
      ${ajuda ? '<p class="small ctr">Quer treinar este assunto antes? Sem corações e sem pressa de passar.</p>' : ''}
      ${aula || atalho || ajuda ? `<div class="maisf">${ajuda ? '<button class="btn flat wide" data-livre>Treinar sem corações</button>' : ''}${aula ? `<button class="btn flat wide" data-aula>${aula}</button>` : ''}${atalho ? `<button class="btn flat wide" data-pula>Já sei, ir para a prova (fase ${prova.n})</button>` : ''}</div>` : ''}
      ${atalho ? `<p class="small muted ctr">Prova: ${Q(prova)} mais difíceis. Passando com ${L.pl(cor, 'coração', 'corações')}, a próxima mesa abre.</p>` : ''}${joga ? '<p class="ctr"><button class="link" data-salto>Já joga bem? Pule várias fases</button></p>' : ''}` });
    const on = (a, fn) => { const x = sh.el.querySelector(`[data-${a}]`); if (x) x.onclick = () => { UI.fx.tap(); sh.close(true); fn(); }; };
    on('j', () => Treino.fase(f)); on('pula', () => Treino.fase(prova, true)); on('livre', () => Treino.start(f.m, f.format)); on('salto', salto);
    on('aula', () => Aulas.intro(f.m, f.format, () => abre(n), 'Concluir a aula', { quit: () => abre(n) }));
  }

  // Quem volta depois de uns dias: uma folha só, com o que ficou guardado e um começo curto
  function saudacao() {
    const v = App.set().volta; if (!v || v.vista || v.dia !== L.todayKey() || UI.busy || !App.set().onboarded || !App.set().tour) return false;
    App.save({ volta: { ...v, vista: true } });
    const n = F.atual(), e = F.total(), preso = F.barrado(), due = Math.min(L.teto(), L.dueReviews().length);
    if (App.S.tab !== 'jornada') App.go('jornada');
    const sh = UI.sheet({ name: 'volta', label: 'Bem-vindo de volta', cls: 'voltaf', html: `${Mascote.svg('oi', 'pronto')}<h2>${['Que bom te ver!', 'Boas-vindas de volta!', 'Oi de novo!'][v.fala % 3]}</h2><p>Está tudo guardado: você parou ${preso ? `no portão da fase ${n}` : `na fase ${n}`}${e ? `, com ${L.pl(e, 'estrela', 'estrelas')}` : ''}.</p>
      <button class="btn gold big wide" data-j>${preso ? 'Ver o que estudar' : `Jogar a fase ${n}`}</button>${due ? `<button class="btn flat wide" data-r>${due === 1 ? 'Rever a mão antiga' : `Rever ${due} mãos antigas`}</button>` : ''}<button class="btn flat wide" data-n>Agora não</button>` });
    const on = (a, fn) => { const x = sh.el.querySelector(`[data-${a}]`); if (x) x.onclick = () => { UI.fx.tap(); fn(); }; };
    on('j', () => { sh.close(true); if (preso) portao(); else Treino.fase(F.fase(n)); }); on('r', () => { sh.close(true); Treino.review(L.dueReviews().slice(0, L.teto())); }); on('n', () => sh.close());
    return true;
  }
  Telas.jornada = desenha;
  return { desenha, anda, abre, portao, salto, longe, saudacao, estrelas, estrela };
})();
