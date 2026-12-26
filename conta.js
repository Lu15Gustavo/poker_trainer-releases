// Conta e dados: backup em arquivo, planilha, instalar na tela inicial e a conta online (a mesma do app de Windows,
// então celular e computador se juntam). A tela de entrar é de login.js; sem ela, a pessoa liga um servidor próprio aqui.
const Conta = (() => {
  const L = Logic, X = Exercises, { esc } = UI;
  const ios = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  // Link aberto dentro do Instagram, Facebook, Line e outros: ali não dá para instalar e os dados podem sumir
  const embutido = () => !installed() && !BUILD.previa && (/Instagram|FBAN|FBAV|FB_IAB|\bLine\/|TikTok|musical_ly|BytedanceWebview|LinkedInApp|; wv\)/.test(navigator.userAgent) || (ios() && !/Safari\//.test(navigator.userAgent)));
  let prompt = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
  addEventListener('appinstalled', () => { prompt = null; App.renderAll(); });

  const passos = (st) => `<ol class="wk ins">${st.map(([i, t]) => `<li><span class="rk">${Art.icon(i)}</span><span>${t}</span></li>`).join('')}</ol>`;
  // email: veio da tela de entrar, onde o código no e-mail funciona mesmo aqui dentro
  function abreFora(email) {
    const link = UI.endereco() + (/^#d=/.test(location.hash) ? location.hash : '');
    const sh = UI.sheet({ name: 'fora', label: 'Abrir no navegador', html: `<div class="mhead">${Art.pic('phone')}<div><h2>Abra no navegador</h2>${email ? '<p class="small muted">A Apple e o Google não deixam entrar por dentro deste app. Com e-mail dá, e seu progresso fica na conta.</p>' : ''}</div></div>${passos([['dots', 'Toque nos três pontinhos, no alto da tela.'], ['share', `Escolha "Abrir no navegador" ou "Abrir no ${ios() ? 'Safari' : 'Chrome'}".`], ['save', 'Lá, instale em Perfil, Ajustes.']])}
      ${email ? '<button class="btn gold big wide" data-email>Continuar com e-mail</button>' : ''}<button class="btn ${email ? 'flat' : 'gold big'} wide" data-link>Copiar link</button>${App.results().length ? '<button class="btn flat wide" data-bk>Salvar backup</button>' : ''}` });
    sh.el.querySelector('[data-link]').onclick = async () => { UI.fx.tap(); UI.toast(await UI.copia(link) ? 'Link copiado.' : `Copie o endereço: ${link}`); };
    const em = sh.el.querySelector('[data-email]'); if (em) em.onclick = () => { UI.fx.tap(); sh.close(); email(); };
    const bk = sh.el.querySelector('[data-bk]'); if (bk) bk.onclick = () => { UI.fx.tap(); backup(); };
  }
  // Um convite só, depois da 3ª fase vencida e nunca no meio de uma mão. Devolve true quando abriu
  function convida() {
    if (!(ios() || /Android/.test(navigator.userAgent)) || installed() || embutido() || BUILD.previa || Api.memoryOnly || Fases.quantas() < 3 || App.set().convite || UI.busy) return false;
    App.save({ convite: true });
    const sh = UI.sheet({ name: 'convite', label: 'Instalar na tela inicial', html: `<div class="mhead">${Art.pic('phone')}<div><h2>Instalar na tela inicial</h2><p class="small muted">Abre pelo ícone, em tela cheia, e funciona sem internet.</p></div></div>
      <button class="btn gold big wide" data-y>${prompt ? 'Instalar' : 'Ver como'}</button><button class="btn flat wide" data-n>Agora não</button><p class="small muted ctr">Depois, fica em Perfil, Ajustes.</p>` });
    sh.el.querySelector('[data-y]').onclick = () => { UI.fx.tap(); sh.close(true); install(); };
    sh.el.querySelector('[data-n]').onclick = () => { UI.fx.tap(); sh.close(); };
    return true;
  }

  async function install() {
    if (embutido()) return abreFora();
    if (prompt) { const p = prompt; prompt = null; p.prompt(); await p.userChoice.catch(() => {}); return App.renderAll(); }
    const st = ios() ? [['share', 'Toque em Compartilhar. Se ele não aparecer, toque antes nos três pontinhos.'], ['save', 'Escolha "Adicionar à Tela de Início".'], ['check', 'Confirme em "Adicionar". O app abre em tela cheia pelo ícone.']]
      : [['dots', 'Abra o menu do navegador, nos três pontinhos.'], ['save', 'Escolha "Instalar app" ou "Adicionar à tela inicial".'], ['check', 'Confirme. O app abre em tela cheia pelo ícone.']];
    const sh = UI.sheet({ name: 'instalar', label: 'Instalar na tela inicial', html: `<div class="mhead">${Art.pic('phone')}<div><h2>Instalar na tela inicial</h2></div></div>${passos(st)}${ios() ? (Api.ligado && Api.cloudStatus().linked ? '<p class="small muted">No app instalado, entre com a mesma conta: seu progresso aparece lá.</p>' : App.results().length ? '<p class="warnp"><b>Leve o seu progresso.</b> No iPhone e no iPad o app instalado começa vazio. Salve o backup aqui e, no app novo, toque em "Já tenho um backup".</p><button class="btn flat wide" data-bk>Salvar backup</button>' : '<p class="small muted">O Safari pode apagar os dados de um site que fica uma semana sem uso. Instalado, isso não acontece.</p>') : ''}` });
    const bk = sh.el.querySelector('[data-bk]'); if (bk) bk.onclick = () => { UI.fx.tap(); backup(); };
  }

  const stamp = () => L.todayKey();
  const backup = async () => { if (await UI.saveFile(`poker-trainer-backup-${stamp()}.json`, Api.backupText(), 'application/json')) { App.save({ backupEm: Date.now() }); App.renderAll(); UI.toast('Backup pronto. Guarde o arquivo num lugar seguro.'); } };
  async function restore() {
    const [f] = await UI.pickFile('.json,application/json'); if (!f) return false;
    const txt = await f.text().catch(() => ''), o = Api.olhaBackup(txt), meu = (Api.db.profile || {}).name || '';
    // Arquivo com outro nome e sem nada em comum com o que está aqui: pode ser de outra pessoa
    if (o && o.novas && !o.comuns && App.results().length && (!o.user || o.user !== meu) && !await UI.ask({ title: o.user ? `Este backup é de ${o.user}` : 'De quem é este backup?', text: `Ele traz ${L.pl(o.novas, 'resposta', 'respostas')}, e as fases dele se juntam às suas${Api.cloudStatus().linked ? ', também na sua conta' : ''}. Não dá para separar depois.`, yes: 'É meu, pode juntar', no: 'Cancelar' })) return false;
    const r = await Api.restoreText(txt);
    if (!r.ok) { UI.toast(r.error); return false; }
    if (r.user && (!Api.db.profile || Api.db.profile.name === 'Jogador')) await Api.setProfile({ name: r.user });
    if (r.ajustes && await UI.ask({ title: 'Usar a rotina do backup?', text: 'A rotina e os ajustes do arquivo entram no lugar dos daqui. Respostas e fases já se juntaram.', yes: 'Usar os do backup', no: 'Manter os daqui' })) await Api.setSettings(r.ajustes);
    App.applySettings(); L.tick(); App.renderAll();
    UI.toast(r.added ? `Backup restaurado: ${L.pl(r.added, 'resposta nova', 'respostas novas')}.` : 'Backup restaurado. Nenhuma resposta nova nele.');
    return true;
  }
  const csv = () => UI.saveFile(`poker-trainer-${stamp()}.csv`, '\uFEFF' + Stats.toCsv(App.results(), { modules: Object.fromEntries(Object.entries(X.MODULES).map(([k, m]) => [k, m.name])), formats: X.FORMATS, subtypes: X.SUBTYPE_LABEL, grades: X.GRADE_LABEL }), 'text/csv');

  // ---------- conta online ----------
  let busy = null, wait = null; // busy: { id, pull, p }, a conversa com o servidor que está acontecendo e de quem ela é
  function sync(quiet, pull = true, ja = false) {
    const id = Api.db.meta.dono || '';
    if (busy && busy.id === id && ja) return busy.p.then(() => sync(quiet, true, true));
    if (busy && busy.id === id) return pull && !busy.pull ? busy.p.then(() => sync(quiet, true)) : busy.p; // o envio automático não baixa nada: quem pediu tudo espera a vez
    const b = busy = { id, pull };
    b.p = Api.cloudSync({ pull, ja }).then(r => { if (busy === b) busy = null; if (!r.acabou && (Api.db.meta.dono || '') !== id) return r; if (r.ok) { placar(L.todayKey()); Amigos.sincroniza(pull); if (r.mudou) { App.applySettings(); L.tick(); const i = UI.find('inicio'); if (i && App.set().onboarded) i.close(true); } /* o progresso chegou: quem já usa o app não passa pelas boas-vindas */ Login.pedePerfil(); if ((r.pulled || r.mudou) && !UI.find('treino')) App.renderAll(); if (!quiet) UI.toast(`Tudo em dia: ${r.pushed} enviadas, ${r.pulled} recebidas.`); } else if (!Login.talvez(r.error) && !quiet) UI.toast(r.error); return r; });
    return b.p;
  }
  // Põe o desafio do dia no ranking do grupo; sem internet na hora, vai na próxima sincronização
  async function placar(day) {
    const s = Api.cloudStatus(), lad = Stats.dailyLadder(App.results(), day, X.DAILY_STEPS), l = Api.db.cloud.link;
    if (!s.linked || !s.group || !lad.done || (l && l.placar === `${day}|${s.group}|${s.display}`)) return { ok: true };
    const sum = (f) => lad.list.reduce((a, x) => a + (Number(x[f]) || 0), 0);
    return Api.cloudDaily({ day, grade: 'n' + lad.passed, evLoss: Number(sum('evLoss').toFixed(3)), ms: sum('ms') });
  }
  const later = () => { if (BUILD.previa || !Api.cloudStatus().linked) return; clearTimeout(wait); wait = setTimeout(() => sync(true, false), 8000); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && wait) { clearTimeout(wait); wait = null; if (Api.cloudStatus().linked) sync(true, false); } });

  // ---------- a conta de quem entrou pela tela de entrar ----------
  async function minha() {
    const l = UI.screen({ name: 'online', label: 'Conta', felt: 'perfil', onClose: () => App.renderAll() });
    let deFora = await Api.doAparelho();
    const draw = (msg = '', bad = false) => {
      const s = Api.cloudStatus(), quando = s.lastSync ? `Última sincronização: ${new Date(s.lastSync).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(', ', ' às ')}` : 'Ainda não sincronizada';
      l.set(`${UI.head('Conta', { close: 'back' })}<div class="body">
        <section class="paper stack"><div class="mhead">${Art.foto((Api.db.profile || {}).foto)}<div><h2>${esc(Api.nome())}</h2><p class="small muted mail">${esc(s.email || 'Conta conectada')}</p></div></div><p class="small muted">${s.provider ? `Você entrou com ${Entrar.NOME[s.provider]}. ` : ''}${quando}.</p>${msg ? `<p class="${bad ? 'err' : 'okm'}" role="status">${esc(msg)}</p>` : ''}<button class="btn gold wide" data-a="sync">Sincronizar agora</button></section>
        ${deFora ? `<section class="paper stack"><h2>Progresso de antes da conta</h2><p>${deFora.respostas ? `Há ${L.pl(deFora.respostas, 'resposta', 'respostas')} deste aparelho fora da conta.` : 'Há um progresso deste aparelho fora da conta.'}</p><button class="btn flat wide" data-a="traz">Juntar à conta</button></section>` : ''}
        <section class="paper stack"><h2>Grupo do desafio</h2><p>Quem usa o mesmo código aparece no fim do desafio do dia. No Windows as mãos do dia são outras, então a disputa vale mais entre celulares. O ranking com os amigos fica em Perfil, Amigos.</p><label class="field">Código do grupo<input name="group" value="${esc(s.group)}" placeholder="mesa-da-ana-27" maxlength="30" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go"></label><p class="small muted">Você aparece com o seu nome de usuário.</p><button class="btn flat wide" data-a="prof">Salvar</button></section>
        <p class="small ctr perdeu">Faltou progresso? Você pode ter outra conta: saia e entre do mesmo jeito que usou da primeira vez.${/@privaterelay\.appleid\.com$/i.test(s.email) ? ' Esta usa o e-mail oculto da Apple: entre sempre com Continuar com Apple.' : ''}</p>
        <button class="btn dark wide" data-a="sai">Sair da conta</button><button class="link" data-a="saiApaga">Sair e apagar deste aparelho</button><button class="link" data-a="exclui">Excluir a conta</button></div>`);
      l.el.querySelector('[data-close]').onclick = () => l.close();
      const val = (n) => l.el.querySelector(`[name="${n}"]`).value;
      const A = { sync: async () => { const r = await sync(true, true, true); draw(r.ok ? (r.revisao === false ? 'As respostas subiram, mas uma parte da revisão não. Tente de novo mais tarde.' : r.pushed || r.pulled || r.mudou || r.gravou ? 'Tudo em dia.' : 'Já estava tudo em dia.') : r.error, !r.ok || r.revisao === false); },
        traz: async () => { if (!await Api.trazDoAparelho()) return draw('Não consegui juntar agora. Libere espaço e tente de novo.', true); deFora = null; App.applySettings(); L.tick(); sync(true); draw('Pronto, está tudo na conta.'); },
        prof: async () => { const r = await Api.cloudProfile(val('group'), Api.nome()); const p = r.ok ? await placar(L.todayKey()) : r; if (r.ok) later(); draw(p.ok ? (r.group ? `Você está no grupo ${r.group}.` : 'Pronto, você está sem grupo.') : p.error, !p.ok); },
        sai: () => Login.sair(), saiApaga: () => Login.sair(true), exclui: () => Login.excluir() };
      l.el.querySelectorAll('[data-a]').forEach(b => { b.onclick = async () => { UI.fx.tap(); if (b.disabled) return; b.disabled = true; try { await A[b.dataset.a](); } finally { b.disabled = false; } }; });
      l.el.querySelectorAll('input').forEach(i => { i.onkeydown = (e) => { if (e.key === 'Enter') { i.blur(); l.el.querySelector('[data-a="prof"]').click(); } }; });
    };
    draw();
  }

  function open() {
    if (Login.ligado) return minha();
    const l = UI.screen({ name: 'online', label: 'Conta online', felt: 'perfil', onClose: () => App.renderAll() });
    let conf = false;
    const val = (n) => l.el.querySelector(`[name="${n}"]`).value;
    const F = (n, t, type = 'text', v = '', ph = '', ac = 'off') => `<label class="field">${t}<input name="${n}" type="${type}" value="${esc(v)}" placeholder="${ph}" autocomplete="${ac}" autocapitalize="none" spellcheck="false" enterkeyhint="go"></label>`;
    const draw = (msg = '', bad = false) => {
      const s = Api.cloudStatus(), note = msg ? `<p class="${bad ? 'err' : 'okm'}" role="status">${esc(msg)}</p>` : '';
      let h;
      if (!s.configured || conf) h = `<section class="paper stack"><h2>Ligar ao servidor</h2><p><b>Só quer não perder o progresso?</b> Use Salvar backup, em Ajustes.</p><p>É o mesmo da conta online do app de Windows. Copie de lá o <b>Project URL</b> e a chave <b>anon</b> (ou publishable).</p>${F('url', 'Project URL', 'url', s.url, 'https://xxxx.supabase.co')}${F('key', 'Chave anon ou publishable')}${note}<button class="btn gold wide" data-a="cfg">Salvar servidor</button></section><details class="paper det"><summary>Ainda não tenho um servidor</summary><div class="prose"><p>É grátis e leva uns 5 minutos num computador: no app de Windows, abra Configurações, Conta online, e siga os quatro passos. Depois volte aqui com o endereço e a chave.</p></div></details>`;
      else if (!s.linked) h = `<section class="paper stack"><h2>Entrar</h2><p>Use o mesmo e-mail e senha do computador. As respostas dos dois aparelhos se juntam. Fases, revisão e rotina vão pelo backup, em Ajustes.</p>${F('email', 'E-mail', 'email', s.email, '', 'username')}${F('pw', 'Senha, com 6 letras ou mais', 'password', '', '', 'current-password')}${note}<button class="btn gold wide" data-a="in">Entrar</button><button class="btn flat wide" data-a="up">Criar conta</button><button class="link" data-a="reconf">Trocar o servidor</button></section>`;
      else h = `<section class="paper stack"><h2>Conta conectada</h2><p>${esc(s.email)}<br><span class="small muted">${s.lastSync ? `Última vez em dia: ${new Date(s.lastSync).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : 'Ainda não sincronizada'}</span></p>${note}<button class="btn gold wide" data-a="sync">Sincronizar agora</button></section>
        <section class="paper stack"><h2>Ranking entre amigos</h2><p>Quem usa o mesmo código aparece no ranking do desafio do dia.</p>${F('group', 'Código do grupo', 'text', s.group, 'mesa-dos-amigos')}${F('display', 'Seu nome no ranking', 'text', s.display)}<button class="btn flat wide" data-a="prof">Salvar</button></section><button class="btn dark wide" data-a="out">Desconectar deste aparelho</button>`;
      const antes = {}; l.el.querySelectorAll('input[name]').forEach(i => { antes[i.name] = i.value; });
      l.set(`${UI.head('Conta online', { close: 'back' })}<div class="body">${h}</div>`);
      if (bad) for (const k in antes) { const i = l.el.querySelector(`[name="${k}"]`); if (i) i.value = antes[k]; } // deu erro: o que foi digitado fica
      l.el.querySelector('[data-close]').onclick = () => l.close();
      l.el.querySelectorAll('input[name]').forEach(i => { i.onkeydown = (e) => { if (e.key === 'Enter') { const b = i.closest('section').querySelector('.btn'); if (b) { i.blur(); b.click(); } } }; });
      const enter = (create) => async () => { if (!/^\S+@\S+\.\S+$/.test(val('email').trim())) return draw('Escreva o seu e-mail, como nome@exemplo.com.', true); if (val('pw').length < 6) return draw('A senha tem 6 caracteres ou mais.', true); const r = await Api.cloudSignIn(val('email'), val('pw'), create); if (!r.ok) return draw(/Confirm email/i.test(r.error) ? 'Conta criada, mas o servidor pede confirmação por e-mail. No app de Windows, siga o passo a passo para desligar essa opção e depois toque em Entrar.' : r.error, true); const y = await sync(true); draw(y.ok ? `Pronto: ${y.pushed} respostas enviadas, ${y.pulled} recebidas.` : y.error, !y.ok); };
      const A = { cfg: async () => { const r = await Api.cloudConfig(val('url'), val('key')); if (r.ok) conf = false; draw(r.ok ? 'Servidor salvo. Agora entre com a sua conta.' : r.error, !r.ok); }, in: enter(false), up: enter(true), reconf: () => { conf = true; draw(); },
        sync: async () => { const r = await sync(true); draw(r.ok ? `Tudo em dia: ${r.pushed} enviadas, ${r.pulled} recebidas.` : r.error, !r.ok); },
        out: async () => { await Api.cloudSignOut(); draw('Você saiu da conta. Suas respostas continuam neste aparelho.'); },
        prof: async () => { const r = await Api.cloudProfile(val('group'), val('display')); const p = r.ok ? await placar(L.todayKey()) : r; draw(p.ok ? 'Ranking salvo.' : p.error, !p.ok); } };
      l.el.querySelectorAll('[data-a]').forEach(b => { b.onclick = async () => { UI.fx.tap(); if (b.disabled) return; b.disabled = true; try { await A[b.dataset.a](); } finally { b.disabled = false; } }; });
    };
    draw();
  }
  return { ios, installed, embutido, abreFora, install, convida, backup, restore, csv, sync, later, placar, open };
})();
