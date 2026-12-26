// A tela de entrar do celular: Apple, Google ou e-mail com senha (web/cadastro.js). O desenho e os textos vêm de entrar.js (o
// mesmo do Windows), o servidor de src/cloud.js, e quem liga ou desliga tudo é src/servidor.js.
const Login = (() => {
  const { esc } = UI, S = Servidor;
  const ligado = Api.ligado, VALE = 15 * 60000;
  const teste = () => S.teste && !!Api.db.meta.teste;
  const precisa = () => ligado && !Api.cloudStatus().linked && !teste();
  const casa = () => location.origin + location.pathname.replace(/index\.html$/, '');

  const { CANCELOU, FALHOU, VENCEU } = CloudKit.FRASES, ESPACO = 'Não consegui guardar a conta neste aparelho. Libere espaço e tente de novo.';
  const quem = () => Api.db.meta.dono || '';
  let l = null, depois = null, era = null; // era: de quem eram os dados na última vez que esta janela olhou
  // cancela: a página da Apple ou do Google ainda estava carregando
  const f = Entrar.fluxo({ conf: S, toque: UI.fx.tap, tela: (html) => { l.set(html); l.el.scrollTop = 0; return l.el; }, pede: Cadastro.codigo, confere: Api.loginConfere, comEmail: Cadastro.abre, fora: entra, entrou: (_como, email) => Cadastro.confirmado(email), legal, cancela: () => { try { window.stop(); } catch (_) {} guarda('pt-entrando', null); }, lema: 'Aprenda poker em mãos curtas, sem apostas.', digitos: BUILD.previa ? 0 : S.digitos, dica: BUILD.previa ? 'Nesta prévia nada é enviado: digite 6 números quaisquer.' : '' });
  const { guarda } = f;
  Cadastro.liga(f, abreConta);

  async function entra(como) {
    if (como === 'teste') { f.espera('Entrando para testar…'); return await Api.entraTeste() ? pronto() : f.comeco(ESPACO); }
    if (BUILD.previa) { Api.loginDemo(como); return abreConta(como); }
    if (Conta.embutido()) return Conta.abreFora(S.email && f.email); // o Google e a Apple não abrem dentro do Instagram e parecidos
    const eu = f.espera(`Abrindo ${como === 'apple' ? 'a Apple' : 'o Google'}…`, { cancela: true });
    const r = await Api.loginVai(como, casa()); if (!f.vale(eu)) return;
    if (!r.ok) return f.comeco(r.error);
    guarda('pt-entrando', { como, segredo: r.verifier, hash: /^#[ad]=/.test(location.hash) ? location.hash : '', em: Date.now() });
    if (!f.gravou('pt-entrando')) return f.comeco('Este navegador não deixa guardar a entrada. Use Continuar com e-mail.');
    location.assign(r.url);
    setTimeout(() => { if (f.vale(eu)) f.comeco('A página não abriu. Confira a internet e tente de novo.'); }, 20000);
  }

  // ---------- já sabemos quem é ----------
  async function abreConta(como, nova = false) {
    f.usou(como); f.espera('Abrindo sua conta…');
    const p = Api.loginPergunta(); let levar = false;
    if (p && p.sumiu) levar = await UI.ask({ title: 'Este progresso é seu?', text: `Este aparelho ainda guarda ${Logic.pl(p.respostas, 'resposta', 'respostas')} de uma conta que foi excluída. Se for sua, dá para juntar à conta ${esc(p.email || '')}. Se não for, ele sai deste aparelho.`, yes: 'É meu, juntar', no: 'Apagar daqui', presa: true });
    else if (p) levar = await UI.ask({ title: 'Levar o seu progresso?', text: `Este aparelho já tem ${[p.fases ? Logic.pl(p.fases, 'fase vencida', 'fases vencidas') : '', p.respostas ? Logic.pl(p.respostas, 'resposta', 'respostas') : ''].filter(Boolean).join(' e ') || 'uma rotina montada'}. Quer juntar à conta ${esc(p.email || '')}? Se preferir, dá para juntar depois, na página Conta.`, yes: 'Levar para a conta', no: 'Não levar agora', presa: true });
    if (!await Api.loginAbre(levar)) return f.comeco(ESPACO);
    if (await busca(nova) && await completa()) { Legal.novidade(); pronto(!levar && !!Api.db.settings.onboarded); }
  }
  // Conta sem nome de usuário (a primeira entrada, ou quem já usava o app antes de ele existir): escolhe agora, com a foto.
  // Sem resposta do servidor, a pessoa entra do mesmo jeito e escolhe na próxima vez que houver internet
  async function completa() {
    if (!Api.faltaPerfil() || await Cadastro.perfil()) return true;
    f.espera('Saindo…'); const r = await Api.sair(); f.comeco(r.ok ? '' : r.error); return false;
  }
  // Com internet ruim a pessoa entra do mesmo jeito e o resto chega depois. Num aparelho novo ela precisa saber que não perdeu nada
  async function busca(nova) {
    for (;;) {
      f.espera(nova ? 'Preparando sua conta…' : 'Buscando seu progresso…');
      const vem = Conta.sync(true), r = await Promise.race([vem, new Promise(ok => setTimeout(() => ok({}), 12000))]);
      if (r.acabou) { f.comeco(r.error); return false; }
      if (r.ok || nova || Api.db.settings.onboarded) return true;
      vem.then(x => { const s = UI.find('sem-progresso'); if (x.ok && s) s.close(); }); // chegou com a pergunta aberta: ela some
      if (!await UI.ask({ name: 'sem-progresso', title: 'Seu progresso ainda não chegou', text: 'Se você já usa o app em outro aparelho, ele continua guardado na sua conta. Confira a internet e tente de novo.', yes: 'Tentar de novo', no: 'Entrar assim mesmo', presa: true })) return true;
    }
  }
  // Tudo certo: sai a tela de entrar e aparece o app (ou o Leke, na primeira vez)
  function pronto(voltou) {
    f.nova(); const fim = depois; depois = null; era = quem();
    App.S.training = null; App.applySettings(); Logic.tick(); App.renderAll();
    if (l) { const x = l; l = null; x.close(true); }
    const nome = Api.nome();
    if (voltou) UI.toast(nome !== 'Jogador' ? `Que bom te ver, ${nome}!` : 'Você entrou.');
    if (fim) fim();
  }

  // ---------- abrir ----------
  // fim: o que fazer depois que a pessoa entra. A tela não fecha com o "voltar": na primeira parte ele sai do app
  // perfil: já está na conta e só falta escolher o nome de usuário
  function abre({ fim = null, erro = '', aviso = '', perfil = false } = {}) {
    if (l) return;
    depois = fim || App.primeira; pediu = ''; era = quem();
    if (!erro && !aviso) aviso = chamou() ? 'Um amigo desafiou você. Entre para jogar as mesmas mãos.' : convidou() ? 'Um amigo chamou você para o ranking. Entre para aceitar.' : quem() ? 'Entre de novo para continuar. Seu progresso está guardado neste aparelho.' : Api.loginPergunta() ? 'Seu progresso continua neste aparelho. Entre para levá-lo para a sua conta.' : '';
    UI.closeAll();
    l = UI.screen({ name: 'login', label: 'Entrar no Poker Trainer', cls: 'login', onBack: () => { if (f.passo === 'inicio' || f.passo === 'perfil') return 'sai'; if (f.passo !== 'espera' || l.el.querySelector('[data-volta]')) f.volta(); return false; } });
    if (perfil) completa().then(ok => { if (ok) pronto(); }); else f.abre({ erro, aviso });
  }
  const chamou = () => /^#d=/.test(location.hash), convidou = () => /^#a=/.test(location.hash);
  // A sessão acabou no servidor: pede para entrar de novo, mas nunca no meio de uma mão
  let pediu = '';
  function talvez(aviso = '') { if (!precisa() || l) return false; if (UI.busy) { pediu = aviso || pediu || ' '; return false; } pediu = ''; abre({ aviso: aviso.trim() }); return true; }
  UI.onLayers(() => { if (pediu && !UI.busy) setTimeout(() => talvez(pediu), 300); });
  // Descobriu, já com o app aberto, que a conta não tem nome de usuário: pede assim que nada estiver aberto por cima
  let falta = false;
  function pedePerfil() { if (!ligado || l || !Api.faltaPerfil()) return; if (UI.busy) { falta = true; return; } falta = false; abre({ perfil: true, fim: App.primeira }); }
  UI.onLayers(() => { if (falta && !UI.busy) setTimeout(pedePerfil, 300); });

  // Outra janela do app entrou, saiu ou trocou de conta: esta acompanha, menos no meio de uma mão
  function outraJanela() {
    if (!ligado) return;
    if (l) { if (!precisa() && !Api.faltaPerfil() && f.passo !== 'espera') pronto(true); return; }
    if (era !== null && era !== quem() && !UI.find('treino')) { UI.closeAll(); App.S.training = null; App.renderAll(); }
    era = quem(); talvez();
  }

  // Voltou da Apple ou do Google com ?code= (ou ?error=) no endereço. Devolve true quando era isso
  function retorno() {
    const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1)), g = guarda('pt-entrando');
    const code = q.get('code'), erro = [q, h].flatMap(x => [x.get('error'), x.get('error_code'), x.get('error_description')]).filter(Boolean).join(' ');
    if (!ligado || (!code && !erro)) return false;
    guarda('pt-entrando', null);
    history.replaceState(history.state, '', location.pathname + ((g && g.hash) || ''));
    if (!precisa() && !(g && code)) return false;
    return { code, erro, tinha: !!g, g: g && Date.now() - g.em < VALE ? g : null };
  }
  async function termina(r, fim) {
    // sem o segredo guardado, a volta caiu em outra janela (o iPhone faz isso no app instalado): aqui não dá para terminar
    const erro = r.code ? (r.g ? '' : r.tinha ? VENCEU : 'Não deu para concluir a entrada por aqui. Feche esta janela e, no app, use Continuar com e-mail.') : /state|expired|not.?found/i.test(r.erro) ? VENCEU : /access_denied|cancel/i.test(r.erro) ? CANCELOU : FALHOU;
    abre({ fim, erro });
    if (erro) return;
    const eu = f.espera('Entrando…', { cancela: true });
    const x = await Api.loginVolta(r.code, r.g.segredo, r.g.como); if (!f.vale(eu)) return;
    if (!x.ok) return f.comeco(x.error);
    abreConta(r.g.como);
  }
  // Voltou da página do Google pelo "voltar": sem entrar, ou já com a conta aberta em outra janela
  addEventListener('pageshow', async (e) => { if (!e.persisted || !l) return; if (await Api.refresh()) App.applySettings(); if (!l) return; if (!precisa() && !Api.faltaPerfil()) pronto(true); else if (f.passo === 'espera') f.comeco(); });

  // ---------- política e termos ----------
  function legal(id) {
    const s = UI.screen({ name: 'legal', label: Legal.titulo(id), felt: 'treinar', cls: 'legal', html: `${UI.head(Legal.titulo(id), { close: 'back' })}<div class="body"><article class="paper prose lg">${Legal.html(id, S)}</article></div>` });
    s.el.querySelector('[data-close]').onclick = () => s.close();
    const b = s.el.querySelector('.body'); b.tabIndex = -1; b.focus({ preventScroll: true }); // as setas do teclado já rolam o texto
  }
  // A política ou os termos mudaram desde a última vez que o app abriu com a conta
  async function termos() { if (ligado && !BUILD.previa && Api.cloudStatus().linked && Legal.novidade() && await UI.ask({ title: 'Os termos mudaram', text: `A política de privacidade e os termos de uso têm uma versão nova, de ${Legal.VIGENCIA}.`, yes: 'Ver a política', no: 'Fechar' })) legal('privacidade'); }

  // ---------- sair e excluir ----------
  const deNovo = (aviso) => { UI.closeAll(); App.S.training = null; App.S.me = 'fichas'; App.applySettings(); App.go('jornada'); App.renderAll(); if (precisa()) abre({ aviso }); };
  // Enquanto o servidor responde, nada mais na tela pode ser tocado
  const ocupado = (texto) => UI.screen({ name: 'ocupado', label: texto, cls: 'login', html: Entrar.espera({ texto }), onBack: () => false });
  // apaga: além de sair, tira deste aparelho tudo o que é da pessoa
  async function sair(apaga = false) {
    if (!await UI.ask({ title: apaga ? 'Sair e apagar daqui?' : 'Sair da conta?', text: apaga ? 'Seu progresso continua na conta. Saem deste aparelho as respostas, as fases, a revisão, a rotina e também as análises de mãos, que não ficam na conta.' : 'Seu progresso fica guardado na conta e uma cópia fica neste aparelho, com as análises de mãos, para quando você entrar de novo.', yes: apaga ? 'Sair e apagar' : 'Sair', no: 'Continuar aqui', danger: apaga })) return;
    let t = ocupado('Saindo…');
    const s = await Promise.race([Conta.sync(true, false), new Promise(ok => setTimeout(() => ok({}), 6000))]);
    if (!s.ok && Api.falta()) {
      t.close(); if (!await UI.ask({ title: 'Sair sem enviar?', text: apaga ? 'Uma parte do que você treinou ainda não chegou à conta e vai se perder.' : 'Uma parte do que você treinou ainda não chegou à conta. Ela fica guardada neste aparelho e sobe quando você entrar de novo aqui.', yes: 'Sair assim mesmo', no: 'Continuar aqui', fica: true })) return;
      t = ocupado('Saindo…');
    }
    const r = await Api.sair(apaga); if (!r.ok) { t.close(); return UI.toast(r.error); }
    deNovo(apaga ? 'Você saiu, e seus dados saíram deste aparelho.' : 'Você saiu da conta.');
  }
  async function excluir() {
    const s = Api.cloudStatus();
    if (!await UI.ask({ title: 'Excluir a conta?', text: `A conta ${esc(s.email)} e tudo o que é dela somem do servidor e deste aparelho: respostas, fases, rotina, revisão, análises, ranking e amigos. Para guardar uma cópia, cancele e use Salvar backup, em Ajustes. Não dá para desfazer.`, yes: 'Excluir a conta', danger: true })) return;
    const t = ocupado('Excluindo…'), r = await Api.excluir();
    if (!r.ok) { t.close(); if (r.acabou) return deNovo(r.error); return UI.toast(r.error); }
    f.usou(null); deNovo(`Conta excluída. Seus dados foram apagados.${r.provider === 'apple' ? ` ${Entrar.APPLE}` : ''}`);
  }
  async function saiTeste() { if (await Api.saiTeste()) deNovo(''); else UI.toast('Não consegui sair agora. Libere espaço e tente de novo.'); }

  // parado: na primeira tela, sem nada por cima. Aí o app pode se atualizar sozinho
  const parado = () => !!l && f.passo === 'inicio' && UI.top() === l && !l.el.querySelector('.ent-erro');
  return { ligado, precisa, teste, abre, talvez, pedePerfil, outraJanela, retorno, termina, legal, termos, sair, excluir, saiTeste, parado };
})();
