// Amigos: a parte do Perfil com o ranking (a semana, Jornada, cada treino e desafio do dia), os pedidos de amizade e o convite.
// Só amigos aceitos veem os números um do outro. As regras estão em ranking.js.
const Amigos = (() => {
  const L = Logic, { esc, seg, onSeg } = UI, FRESCO = 60000;
  const S = { tipo: 'semana', modulo: L.TRACK[0] };
  const TIPOS = [['semana', 'Semana'], ['jornada', 'Jornada'], ['treinos', 'Treinos'], ['desafio', 'Desafio']];
  const REGRA = {
    semana: 'Conta as mãos certas desde segunda-feira, em qualquer treino. Toda segunda começa de novo.',
    jornada: 'Na frente fica quem venceu mais fases. No empate, quem tem mais estrelas.',
    treinos: 'Na frente fica a ficha mais alta. No empate, quem está mais perto da próxima.',
    desafio: 'Conta os dias seguidos terminando o desafio do dia, acertando ou não.',
  };
  let em = 0, marca = '', erro = '', indo = null, puxou = null; // em: hora da última busca que deu certo; marca: quem eu era nela; puxou: de quem já chegou tudo do servidor
  const dono = () => Api.db.meta.dono || '', perfil = () => Api.db.profile || {}, eu = () => perfil().usuario || (chegou().amigos.find(p => p.eu) || {}).usuario || '';
  const quemSou = () => [dono(), perfil().usuario, perfil().foto].join('|'); // trocou de conta, de nome ou de foto: busca de novo
  const ligado = () => BUILD.previa || Api.cloudStatus().linked;
  const chegou = () => Ranking.limpa(BUILD.previa ? demo.d : Api.db.cloud.amigos);
  // O meu nome, a foto e os números saem daqui, que está sempre mais em dia que o servidor
  const dados = () => { const d = chegou(), x = d.amigos.find(p => p.eu), p = perfil(); if (x) Object.assign(x, Ranking.meus(), p.usuario ? { usuario: p.usuario, foto: p.foto } : {}); return d; };
  const pedidos = () => ligado() ? chegou().recebidos.length : 0;
  const naTela = () => App.S.tab === 'perfil' && App.S.me === 'amigos';
  const quem = (p) => `<b class="arroba">${esc(p.usuario)}</b>`;

  // ---------- conversa com o servidor ----------
  function busca(jaja) {
    if (!ligado() || (!jaja && marca === quemSou() && Date.now() - em < FRESCO)) return Promise.resolve();
    if (indo) return indo;
    const antes = chegou(), id = dono(); marca = quemSou();
    return (indo = Api.amigos().then(r => {
      indo = null; if (dono() !== id) return;
      if (r.ok) { em = Date.now(); erro = ''; } else { if (r.acabou) return Login.talvez(r.error); em = Date.now() - FRESCO + 8000; erro = r.error; }
      const novo = chegou(), aceitou = antes.enviados.filter(p => novo.amigos.some(a => a.usuario === p.usuario));
      if (r.ok && aceitou.length) UI.toast(aceitou.length === 1 ? `${aceitou[0].usuario} aceitou seu pedido!` : `${aceitou.length} pessoas aceitaram seu pedido!`);
      if (naTela()) App.render('perfil'); else if (App.S.tab === 'jornada' && !UI.busy) App.render('jornada'); else App.badges(); // as fotos dos amigos estão no mapa
    }));
  }
  // Depois de cada conversa com o servidor (Conta.sync). Num aparelho novo, os números só sobem quando tudo já chegou:
  // antes disso a sequência e as fichas sairiam menores do que são
  function sincroniza(tudo) {
    if (BUILD.previa || !ligado()) return;
    if (tudo) puxou = dono();
    if (puxou !== dono()) return;
    Api.rankingManda(Ranking.meus()).then(() => { if (tudo) busca(true); });
  }
  const FALA = { nao_achei: 'Não achei ninguém com esse nome. Confira com o seu amigo.', voce: 'Esse é você. Escreva o nome de um amigo.', ja: 'Vocês já são amigos.', limite: 'Você chegou ao limite de amigos ou de pedidos. Desfaça algum para abrir espaço.', sem_perfil: 'Escolha primeiro o seu nome de usuário, no seu perfil.' };
  async function pede(nome) {
    nome = String(nome).trim().replace(/^@/, '');
    if (!Ranking.NOME.test(nome)) return { ok: false, msg: 'O nome tem de 3 a 20 letras, números, pontos ou traços baixos.' };
    const r = await Api.amizade('pede_amizade', { quem: nome }); if (!r.ok) return { ok: false, msg: r.error };
    const ok = r.r === 'pedido' || r.r === 'amigos'; if (ok) await busca(true);
    return { ok, msg: r.r === 'pedido' ? `Pedido enviado. Quando ${nome} aceitar, vocês aparecem no ranking.` : r.r === 'amigos' ? `Você e ${nome} agora são amigos!` : FALA[r.r] || 'Não deu certo. Tente de novo.' };
  }
  async function muda(nome, funcao, body) { const r = await Api.amizade(funcao, { quem: nome, ...body }); if (!r.ok) UI.toast(r.error); else if (r.r === 'nao_achei' && funcao === 'responde_amizade') UI.toast('Este pedido foi cancelado.'); else if (FALA[r.r] && r.r !== 'nao_achei') UI.toast(FALA[r.r]); await busca(true); return r.ok; }

  // ---------- a tela ----------
  const vale = (x) => S.tipo === 'treinos' ? (x.v ? Art.chip(x.v[0], { label: `Nível ${x.v[0]}` }) : '<small>não jogou</small>')
    : S.tipo === 'jornada' ? (x.v ? `<span class="v"><b class="num">${x.v[0]}</b><small>${x.v[0] === 1 ? 'fase' : 'fases'}, ${L.pl(x.v[1], 'estrela', 'estrelas')}</small></span>` : '<small>não começou</small>')
      : S.tipo === 'semana' ? (x.v ? `<span class="v"><b class="num">${x.v[0]}</b><small>${x.v[0] === 1 ? 'mão certa' : 'mãos certas'}</small></span>` : '<small>ainda não jogou</small>')
      : x.v ? `<span class="v fogo">${Art.flame()}<b class="num">${x.v[0]}</b><small>${x.v[0] === 1 ? 'dia' : 'dias'}</small></span>` : '<small>sem sequência</small>';
  function linha(x) {
    const miolo = `<span class="ps p${x.pos}">${x.pos ? `${x.pos}º` : '–'}</span><span class="ft">${Art.foto(x.p.foto)}</span><span class="tx">${quem(x.p)}${x.p.eu ? '<small>você</small>' : ''}</span>${vale(x)}`;
    return `<li class="${x.p.eu ? 'eu' : ''}">${x.p.eu ? `<div class="row">${miolo}</div>` : `<button class="row" data-amigo="${esc(x.p.usuario)}">${miolo}</button>`}</li>`;
  }
  function desenha(el) {
    if (!ligado()) { el.innerHTML = `<section class="paper stack"><h2>Dispute com os amigos</h2><p>O ranking compara fases, fichas e a sequência do desafio do dia. Para ter amigos aqui, entre com uma conta.</p><button class="btn gold wide" data-entrar>Entrar com uma conta</button></section>`; el.querySelector('[data-entrar]').onclick = () => { UI.fx.tap(); Login.saiTeste(); }; return; }
    busca();
    if (em && !eu()) { el.innerHTML = '<section class="paper stack"><h2>Falta o seu nome de usuário</h2><p>É por ele que os amigos acham você no ranking.</p><button class="btn gold wide" data-nome>Escolher agora</button></section>'; el.querySelector('[data-nome]').onclick = () => { UI.fx.tap(); Cadastro.editar(); }; return; }
    const d = dados(), so = d.amigos.length < 2, l = Ranking.ordena(d.amigos, S.tipo, S.modulo);
    el.innerHTML = `${d.recebidos.length ? `<section class="paper stack"><h2>${d.recebidos.length === 1 ? 'Pedido de amizade' : 'Pedidos de amizade'}</h2>${d.recebidos.map(p => `<div class="pede"><span class="ft">${Art.foto(p.foto)}</span>${quem(p)}<button class="btn flat sm" data-nega="${esc(p.usuario)}" aria-label="Recusar ${esc(p.usuario)}">Recusar</button><button class="btn green sm" data-aceita="${esc(p.usuario)}" aria-label="Aceitar ${esc(p.usuario)}">Aceitar</button></div>`).join('')}<p class="small muted">Quem você aceita vê suas fases, fichas e sequência, e mostra as próprias para você.</p></section>` : ''}
      ${seg('tipo', TIPOS, S.tipo, { label: 'Classificação' })}
      ${S.tipo === 'treinos' ? `<button class="row" data-treino>${Art.pic(S.modulo)}<span class="tx"><b>${esc(L.modName(S.modulo))}</b><span class="small">Trocar de treino</span></span>${Art.icon('down')}</button>` : ''}
      ${l.length ? `<ol class="group rkl">${l.map(linha).join('')}</ol>` : `<section class="paper"><p>${erro ? esc(erro) : 'Carregando seus amigos…'}</p>${erro ? '<button class="btn flat wide" data-denovo>Tentar de novo</button>' : ''}</section>`}
      <p class="sub">${erro && l.length ? `${esc(erro)} Estes são os últimos números que chegaram.` : so && l.length ? 'Por enquanto só você está aqui. Adicione um amigo para a disputa começar.' : REGRA[S.tipo]}</p>
      <button class="btn gold big wide" data-add>Adicionar amigo</button>`;
    onSeg(el, (_k, v) => { S.tipo = v; UI.keepFocus(el, () => desenha(el)); });
    const on = (sel, fn) => el.querySelectorAll(sel).forEach(b => { b.onclick = async () => { UI.fx.tap(); if (b.disabled) return; b.disabled = true; try { await fn(b); } finally { b.disabled = false; } }; });
    on('[data-treino]', treinos); on('[data-add]', () => adiciona()); on('[data-denovo]', () => busca(true));
    on('[data-amigo]', b => amigo(b.dataset.amigo));
    on('[data-aceita]', async b => { if (await muda(b.dataset.aceita, 'responde_amizade', { aceita: true })) UI.fx.ok(); });
    on('[data-nega]', b => muda(b.dataset.nega, 'responde_amizade', { aceita: false }));
  }
  // Escolher o treino, já com a posição da pessoa em cada um
  function treinos() {
    const g = dados().amigos;
    const sh = UI.sheet({ name: 'rktreino', label: 'Escolher o treino', html: `<h2>Ranking de qual treino?</h2><div class="group flatg">${L.TRACK.map(m => { const eu = Ranking.ordena(g, 'treinos', m).find(x => x.p.eu); return `<button class="row" data-m="${m}" ${m === S.modulo ? 'aria-current="true"' : ''}>${Art.pic(m)}<span class="tx"><b>${esc(L.modName(m))}</b><span class="small">${eu && eu.pos ? `Você está em ${eu.pos}º` : 'Você ainda não jogou'}</span></span>${m === S.modulo ? Art.icon('check') : ''}</button>`; }).join('')}</div>` });
    sh.el.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => { UI.fx.tap(); S.modulo = b.dataset.m; sh.close(); App.render('perfil'); }; });
  }
  // Um amigo de perto, lado a lado com você
  function amigo(nome) {
    const g = dados().amigos, p = g.find(x => x.usuario === nome), eu = g.find(x => x.eu); if (!p || !eu) return;
    const hoje = L.todayKey(), quanto = (tipo) => (x) => { const v = Ranking.ordena([x], tipo, '', hoje)[0].v; return v ? v[0] : 0; };
    const f = (x, m) => x.fichas[m] ? Art.chip(x.fichas[m][0], { label: `nível ${x.fichas[m][0]}` }) : '<small>não jogou</small>';
    const sh = UI.sheet({ name: 'amigo', label: nome, html: `<div class="mhead"><span class="ft g">${Art.foto(p.foto)}</span><h2>${quem(p)}</h2></div>
      <table class="vs"><thead><tr><th><span class="sr-only">O quê</span></th><th>${esc(nome)}</th><th>Você</th></tr></thead><tbody>
      ${[['Mãos certas na semana', quanto('semana')], ['Fases da Jornada', x => x.fases], ['Estrelas', x => x.estrelas], ['Dias de desafio', quanto('desafio')]].map(([t, v]) => `<tr><th>${t}</th><td class="num">${v(p)}</td><td class="num">${v(eu)}</td></tr>`).join('')}
      ${L.TRACK.filter(m => p.fichas[m] || eu.fichas[m]).map(m => `<tr><th>${esc(L.modName(m))}</th><td>${f(p, m)}</td><td>${f(eu, m)}</td></tr>`).join('')}</tbody></table>
      <button class="btn flat wide" data-tira>Desfazer amizade</button>` });
    sh.el.querySelector('[data-tira]').onclick = async () => { UI.fx.tap(); if (!await UI.ask({ title: 'Desfazer a amizade?', text: `Você e ${esc(nome)} saem do ranking um do outro. Para voltar, um dos dois precisa pedir de novo.`, yes: 'Desfazer', danger: true })) return; sh.close(); muda(nome, 'remove_amizade'); };
  }
  const link = () => `${UI.endereco()}#a=${eu()}`;
  // O nome que veio num link de desafio, quando ainda cabe um pedido: tem conta, não sou eu e não somos amigos
  const podePedir = (nome) => { if (!nome || !ligado() || !Ranking.NOME.test(nome)) return ''; const n = nome.toLowerCase(), d = chegou(); return n === eu().toLowerCase() || [...d.amigos, ...d.enviados].some(p => p.usuario.toLowerCase() === n) ? '' : nome; };
  // Adicionar pelo nome de usuário ou mandar um convite; os pedidos que ainda esperam resposta ficam aqui também
  function adiciona() {
    const sh = UI.sheet({ name: 'addamigo', label: 'Adicionar amigo', html: '' });
    const draw = (msg = '', ok = false, valor = '') => {
      const env = dados().enviados;
      sh.body.innerHTML = `<h2>Adicionar amigo</h2><label class="field">Nome de usuário do seu amigo<input id="an" maxlength="21" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="send" value="${esc(valor)}"></label>${msg ? `<p class="${ok ? 'okm' : 'err'}" role="status">${esc(msg)}</p>` : ''}
        <button class="btn gold wide" data-ok>Enviar pedido</button>${eu() ? `<button class="btn flat wide" data-link>Mandar um convite</button><p class="small muted ctr">Seu nome de usuário é <b>${esc(eu())}</b></p>` : ''}
        ${env.length ? `<h3>Esperando resposta</h3><div class="group flatg">${env.map(p => `<div class="row"><span class="ft">${Art.foto(p.foto)}</span><span class="tx">${quem(p)}</span><button class="link" data-cancela="${esc(p.usuario)}" aria-label="Cancelar o pedido para ${esc(p.usuario)}">Cancelar</button></div>`).join('')}</div>` : ''}`;
      const i = sh.el.querySelector('#an'), b = sh.el.querySelector('[data-ok]');
      const vai = async () => { if (b.disabled) return; b.disabled = true; const r = await pede(i.value); if (r.ok) UI.fx.ok(); draw(r.msg, r.ok, r.ok ? '' : i.value); if (!r.ok) sh.el.querySelector('#an').focus(); };
      b.onclick = () => { UI.fx.tap(); vai(); }; i.onkeydown = (e) => { if (e.key === 'Enter') vai(); };
      const c = sh.el.querySelector('[data-link]'); if (c) c.onclick = () => { UI.fx.tap(); UI.shareText(`Vamos disputar no Poker Trainer? Me adicione: meu nome de usuário é ${eu()}. Treino de poker grátis, sem apostas: ${link()}`, 'Convite copiado. Cole na conversa.'); };
      sh.el.querySelectorAll('[data-cancela]').forEach(x => { x.onclick = async () => { UI.fx.tap(); x.disabled = true; await muda(x.dataset.cancela, 'remove_amizade'); draw(); }; });
    };
    draw();
  }
  // Veio por um convite (#a=nome). Devolve true quando abriu a folha
  function convite(depois) {
    const m = /^#a=([A-Za-z0-9._]{3,20})$/.exec(location.hash); if (!m || Login.precisa() || Api.faltaPerfil()) return false; // espera a pessoa entrar e escolher o nome dela
    history.replaceState(history.state, '', location.pathname + location.search);
    const nome = m[1]; if (UI.find('treino') || !Ranking.NOME.test(nome)) return false;
    if (!ligado()) { UI.toast(`Para adicionar ${nome}, entre com uma conta.`); return false; }
    if (dados().amigos.some(x => !x.eu && x.usuario.toLowerCase() === nome.toLowerCase())) { UI.toast(`Você e ${nome} já são amigos.`); return false; }
    if (nome.toLowerCase() === eu().toLowerCase()) { UI.toast('Este é o seu convite. Mande para um amigo.'); return false; }
    const sh = UI.sheet({ name: 'convite', label: 'Convite de um amigo', onClose: depois, html: `<h2>${esc(nome)} chamou você para o ranking</h2><p>Vocês passam a ver as fases, as fichas e a sequência do desafio um do outro. Falta só ${esc(nome)} aceitar.</p><button class="btn gold big wide" data-s>Adicionar ${esc(nome)}</button><button class="btn flat wide" data-n>Agora não</button>` });
    sh.el.querySelector('[data-s]').onclick = async (e) => { UI.fx.tap(); e.currentTarget.disabled = true; const r = await pede(nome); UI.toast(r.msg); sh.close(); };
    sh.el.querySelector('[data-n]').onclick = () => { UI.fx.tap(); sh.close(); };
    return true;
  }
  // Uma linha com a posição da pessoa, para o fim do desafio do dia. Sem amigos, nada
  function posicao(tipo) {
    if (!ligado()) return ''; const l = Ranking.ordena(dados().amigos, tipo, S.modulo), x = l.find(y => y.p.eu);
    return l.length < 2 || !x || !x.pos ? '' : `<button class="row" data-ranking="${tipo}">${Art.pic('icm')}<span class="tx"><b>Você está em ${x.pos}º em dias seguidos</b><span class="small">Ver o ranking com os amigos</span></span>${Art.icon('chev')}</button>`;
  }
  // Os amigos no mapa da Jornada: cada um na fase que vai jogar agora, a seguinte às que já venceu
  function noMapa() {
    if (!ligado()) return []; const fases = new Map();
    for (const p of chegou().amigos) if (!p.eu) { const n = Math.min(Fases.MAX, p.fases + 1); if (!fases.has(n)) fases.set(n, []); fases.get(n).push({ usuario: p.usuario, foto: p.foto }); }
    return [...fases].map(([n, l]) => ({ n, l }));
  }
  const abre = (tipo) => { S.tipo = tipo; App.go('perfil', 'amigos'); };

  // Amigos de mentira para a prévia, que não fala com o servidor
  const demo = { d: null, faz(nome, { quem: q, aceita }) {
    const d = demo.d, tira = (k) => { const p = d[k].find(x => x.usuario.toLowerCase() === q.toLowerCase()); d[k] = d[k].filter(x => x !== p); return p; };
    if (nome === 'pede_amizade') { if (d.amigos.some(x => x.usuario.toLowerCase() === q.toLowerCase())) return 'ja'; d.enviados.push({ usuario: q, foto: '' }); return 'pedido'; }
    if (nome === 'responde_amizade') { const p = tira('recebidos'); if (aceita && p) d.amigos.push({ ...p, semana: Ranking.segunda(), certas: 23, maos: 31, fases: 21, estrelas: 48, fichas: { potodds: [2, 1], preflop: [3, 0], ev: [1, 2] }, desafio: 2, desafio_dia: L.todayKey() }); return aceita ? 'amigos' : 'recusado'; }
    tira('amigos'); tira('enviados'); return null;
  } };
  if (BUILD.previa) {
    const h = L.todayKey(), sem = (certas, maos) => ({ semana: Ranking.segunda(), certas, maos }), f = (...n) => Object.fromEntries(L.TRACK.map((m, i) => [m, [n[i % n.length], i % 4]]));
    demo.d = { amigos: [{ usuario: 'voce', foto: '', eu: true }, { usuario: 'bia.fold', foto: 'dama', ...sem(41, 52), fases: 64, estrelas: 151, fichas: f(4, 3, 5), desafio: 12, desafio_dia: h }, { usuario: 'Caio_AK', foto: 'tubarao', ...sem(58, 90), fases: 33, estrelas: 80, fichas: f(2, 3), desafio: 5, desafio_dia: h }, { usuario: 'duda77', foto: 'gato', ...sem(12, 15), fases: 3, estrelas: 19, fichas: { potodds: [1, 2] }, desafio: 0 }], recebidos: [{ usuario: 'rafa.river', foto: 'raposa' }], enviados: [] };
  }
  return { desenha, sincroniza, pedidos, convite, posicao, abre, noMapa, amigo, podePedir, pede, get nome() { return ligado() ? eu() : ''; }, demo };
})();
