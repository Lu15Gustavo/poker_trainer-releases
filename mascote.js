// O Leke: um baralho meio aberto, com olhos e sorriso. Ele apresenta o app, uma fala por aba.
const Mascote = (() => {
  const { INK, RED, GREEN, GOLD, PAPER, EDGE } = Art.C;
  const CORPO = 'rx="8.5"';
  // As cartas de trás abrem em leque a partir do pé do baralho. a: quanto cada uma gira
  const LEQUE = [[-40, 'A', 'c', INK], [-21, 'K', 'd', RED], [58, 'J', 's', INK], [39, 'Q', 'h', RED], [20, '10', 'c', INK]];
  const atras = LEQUE.map(([a, t, s, c]) => `<g class="lq" style="--a:${a}deg"><rect x="51" y="34" width="58" height="82" ${CORPO} fill="${PAPER}" stroke="${INK}" stroke-width="2.6"/>${a < 0 ? `<text x="61" y="50" font-size="15" text-anchor="middle" fill="${c}" class="at">${t}</text>${Art.suitAt(s, 55, 52, 12, c)}` : `<text x="99" y="50" font-size="15" text-anchor="middle" fill="${c}" class="at">${t}</text>${Art.suitAt(s, 93, 52, 12, c)}`}</g>`).join('');
  const mao = (x, y) => `<circle cx="${x}" cy="${y}" r="8" fill="${GOLD}" stroke="${INK}" stroke-width="2.6"/>`;
  const braco = (d) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`;
  const BRACO = {
    oi: `<g class="ma">${braco('M108 88c11 0 19-7 22-19')}<ellipse cx="124" cy="55" rx="3.6" ry="5" transform="rotate(-38 124 55)" fill="${GOLD}" stroke="${INK}" stroke-width="2.6"/><rect x="123.500" y="46" width="17" height="21" rx="8" fill="${GOLD}" stroke="${INK}" stroke-width="2.6"/><path d="M129.500 47.500v6M134.700 47.500v6" stroke="${INK}" stroke-width="2" stroke-linecap="round"/></g>${braco('M52 90c-9 2-14 8-14 16')}${mao(38, 110)}`,
    aponta: `<g class="mp">${braco('M108 90c12 2 17 10 16 20')}${mao(124, 115)}<path d="M124 121v11" stroke="${INK}" stroke-width="7.600" stroke-linecap="round"/><path d="M124 118v13" stroke="${GOLD}" stroke-width="3.400" stroke-linecap="round"/></g>${braco('M52 90c-9 2-14 8-14 16')}${mao(38, 110)}`,
    festa: `<g class="ma">${braco('M108 86c11-2 18-10 20-21')}${mao(129, 58)}</g><g class="mb">${braco('M52 86c-11-2-18-10-20-21')}${mao(31, 58)}</g>`,
  };
  const olho = (x) => `<ellipse cx="${x}" cy="74" rx="6.8" ry="9.200" fill="${INK}"/><circle cx="${x + 2.2}" cy="70.200" r="2.7" fill="#fff"/><circle cx="${x - 2}" cy="77.500" r="1.4" fill="#fff"/>`;
  const feliz = (x) => `<path d="M${x - 7} 76q7-10 14 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
  function svg(pose = 'oi', cls = '') {
    return `<svg class="msc ${cls}" viewBox="0 0 160 152" aria-hidden="true"><ellipse cx="80" cy="146" rx="40" ry="5" fill="#000" opacity=".22"/>
      <path d="M69 118v18M91 118v18" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M58 143a9 8 0 0 1 15-6v6zM87 137a9 8 0 0 1 15 6H87z" fill="${RED}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <g class="mc0">${atras}${[5, 2.5].map(d => `<rect x="${51 + d}" y="${34 + d}" width="58" height="82" ${CORPO} fill="${EDGE}" stroke="${INK}" stroke-width="2.2"/>`).join('')}
      <rect x="51" y="34" width="58" height="82" ${CORPO} fill="${PAPER}" stroke="${INK}" stroke-width="2.8"/><rect x="55.500" y="38.500" width="49" height="73" rx="5.500" fill="none" stroke="${GOLD}" stroke-width="2"/>
      ${Art.suitAt('s', 57, 40, 13, INK)}<g transform="rotate(180 80 75)">${Art.suitAt('s', 57, 40, 13, INK)}</g>
      <ellipse cx="62.500" cy="87" rx="5" ry="3.4" fill="#ff8f86" opacity=".75"/><ellipse cx="97.500" cy="87" rx="5" ry="3.4" fill="#ff8f86" opacity=".75"/>
      <g class="mo">${pose === 'festa' ? feliz(69) + feliz(91) : olho(69) + olho(91)}</g>
      <path d="M68 87.500q12 3.500 24 0c0 9-5 14.500-12 14.500s-12-5.500-12-14.500z" fill="${INK}"/><path d="M72.500 97.500q7.500-6 15 0c-2 3-4.500 4.500-7.500 4.500s-5.500-1.500-7.500-4.500z" fill="#ff6b75"/></g>
      ${BRACO[pose] || BRACO.oi}</svg>`;
  }

  // O Leke comenta um fim de fase, de desafio ou de revisão. Nunca durante a decisão
  const fala = (texto, pose = 'oi', id = '') => `<div class="lkf" ${id ? `id="${id}"` : ''}>${svg(pose, 'pronto')}<p>${texto}</p></div>`;

  // ---------- o tour ----------
  // Na entrada ele já disse quem é: cumprimenta pelo nome. A Jornada fica por último, porque é nela que a pessoa começa
  const prazer = () => { const n = Api.nome(); return n !== 'Jogador' ? `Prazer, ${n}!` : 'Prazer!'; };
  // São dois balões na chegada, para a primeira mão vir logo. A frase das outras abas espera a pessoa abrir cada uma
  const ABAS = {
    aprender: () => 'Nunca jogou? As regras estão aqui, com aulas curtas, termos e calculadoras.',
    rotina: () => App.set().plan ? 'O seu plano da semana, com as tarefas de cada dia.' : `Responda ${Inicio.curto() ? 'duas perguntas' : 'um quiz rápido'} e saia com um plano para a semana.`,
    treinar: () => 'Gire a mesa, escolha um treino e jogue quanto quiser.',
    perfil: () => 'Suas fichas mudam de cor quando você sobe de nível. Os amigos e os ajustes também ficam aqui.',
  };
  const aba1 = (id) => ({ tab: id, t: App.TABS.find(t => t.id === id).name, d: ABAS[id]() });
  const FALAS = (novo, tudo) => [
    { t: novo ? prazer() : 'Oi, eu sou o Leke!', d: tudo ? 'Cinco abas, uma frase para cada.' : 'Você começa pela Jornada. Nas outras abas, eu apareço quando você abrir cada uma.', b: 'Vamos lá', pose: 'oi' },
    ...(tudo ? Object.keys(ABAS).map(aba1) : []),
    { tab: 'jornada', t: 'Jornada', d: `São ${Fases.MAX} fases. Junte estrelas e suba suas fichas para avançar. Agora é com você!`, b: 'Deixa comigo', pose: 'festa' },
  ];
  const guarda = (id) => App.save({ dicas: { ...App.set().dicas, ...(id ? { [id]: true } : {}) } });
  // tudo: o passeio inteiro, para quem pede de novo no Perfil. so: a frase de uma aba só
  function tour(novo = false, { tudo = false, so = '' } = {}) {
    const F = so ? [{ ...aba1(so), b: 'Entendi' }] : FALAS(novo, tudo), cl = document.body.classList; let i = 0;
    // no fim, ou se a pessoa pular, a Jornada é dela
    const fim = () => { cl.remove('em-tour'); removeEventListener('resize', lugar); if (so) return guarda(so); if (!tudo && !App.set().dicas) guarda(); App.save({ tour: true }); App.go('jornada'); };
    const l = UI.screen({ name: 'tour', label: 'Conhecer o app', cls: 'tour', onClose: fim, html: `<div class="fala"><div class="leque"></div><i class="bico"></i><div class="tx" aria-live="polite"><h2></h2><p></p></div><footer><span class="pts" aria-hidden="true">${so ? '' : F.map(() => '<i></i>').join('')}</span><button class="btn flat" data-pula>Pular</button><button class="btn gold" data-vai></button></footer></div>` });
    const q = (s) => l.el.querySelector(s);
    // O bico da fala aponta para a aba, e o Leke anda até ficar em cima dela
    function lugar() {
      const f = F[i], C = l.el.getBoundingClientRect(), W = C.width, fala = q('.fala'), w = q('.leque').offsetWidth, b = f.tab && document.querySelector(`#bar [data-tab="${f.tab}"]`), r = b && b.getBoundingClientRect();
      const x = r ? r.left + r.width / 2 - C.left : W / 2, L = Math.min(460, W - 24), e = Math.max(12, Math.min(W - 12 - L, x - L / 2)); // e: borda esquerda da fala
      fala.style.width = L + 'px'; fala.style.left = e + 'px';
      q('.bico').style.left = Math.max(26, Math.min(L - 26, x - e)) + 'px'; q('.bico').hidden = !r;
      q('.leque').style.left = Math.max(4 - e, Math.min(W - w - 4 - e, x - e - w / 2)) + 'px';
    }
    function mostra() {
      const f = F[i]; q('h2').textContent = f.t; q('.tx p').textContent = f.d; q('[data-vai]').textContent = f.b || 'Próximo';
      q('.leque').innerHTML = svg(f.pose || 'aponta', i ? 'pronto' : ''); q('[data-pula]').hidden = i === F.length - 1;
      l.el.querySelectorAll('.pts i').forEach((p, k) => p.classList.toggle('on', k === i));
      if (f.tab && !so) App.go(f.tab, f.tab === 'perfil' ? 'fichas' : undefined);
      lugar(); setTimeout(lugar, 320); // a aba da vez cresce na barra: confere o lugar dela depois
    }
    q('[data-vai]').onclick = () => { UI.fx.tap(); if (i === F.length - 1) return l.close(); i++; mostra(); };
    q('[data-pula]').onclick = () => { UI.fx.tap(); l.close(); };
    // o bico aponta para a aba: tocar nela (embaixo da fala) também passa adiante
    l.el.addEventListener('click', (e) => { if (e.target === l.el && (so || e.clientY > q('.fala').getBoundingClientRect().bottom)) q('[data-vai]').click(); });
    addEventListener('resize', lugar); cl.add('em-tour'); mostra(); q('[data-vai]').focus({ preventScroll: true });
    return l;
  }
  // Quem fechou o app no meio do tour, ou já usava o app antes dele existir: aparece na abertura, quando não há nada aberto
  const talvez = (ms) => setTimeout(() => { if (App.set().onboarded && !App.set().tour && !UI.busy) tour(); }, ms);
  // Primeira vez numa aba, para quem fez o passeio curto: a frase dela, uma vez só e com nada aberto por cima
  let espera = 0;
  const falta = (id) => { const d = App.set().dicas; return !!d && !d[id] && !!ABAS[id]; };
  function chegou(id) { clearTimeout(espera); if (falta(id)) espera = setTimeout(() => { if (App.S.tab === id && falta(id) && !UI.busy) tour(false, { so: id }); }, 650); }
  return { svg, fala, tour, talvez, chegou };
})();
