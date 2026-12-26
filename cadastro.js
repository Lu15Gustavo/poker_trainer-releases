// O cadastro do celular: criar conta com e-mail e senha, entrar com a senha, criar uma senha nova com um código, e escolher
// a foto e o nome de usuário (também de quem entra com o Google). As telas aparecem dentro da tela de entrar (web/login.js);
// a troca de perfil e de senha, dentro do Perfil. As regras do nome são as mesmas da tabela perfis, em supabase.sql.
const Cadastro = (() => {
  const { esc } = UI, MIN = 8;
  let f = null, entrou = null; // o fluxo da tela de entrar e o que fazer quando a pessoa entra
  // dig: o que já foi digitado, só na memória, para voltar sem perder. espera: a senha que ainda falta gravar na conta
  let dig = {}, espera = null, pede = 'criar';
  const liga = (fluxo, aoEntrar) => { f = fluxo; entrou = aoEntrar; };

  // ---------- regras ----------
  const nomeOk = (s) => /^[A-Za-z0-9][A-Za-z0-9._]{1,18}[A-Za-z0-9]$/.test(s);
  const REGRA = 'De 3 a 20 letras ou números, sem espaço.';
  function porqueNome(s) {
    if (!s) return 'Escolha um nome de usuário.';
    if (s.length < 3) return 'O nome precisa de 3 letras ou mais.';
    if (/[À-ɏ]/.test(s)) return 'Use letras sem acento.';
    if (/\s/.test(s)) return 'O nome não pode ter espaço. Use ponto ou traço baixo.';
    return nomeOk(s) ? '' : 'Use só letras, números, ponto e traço baixo, com letra ou número nas pontas.';
  }
  // "Luís Gustavo Alves" vira "luis.gustavo.alves"
  const sugere = (s) => { let r = ''; for (const p of String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)) { const n = r ? `${r}.${p}` : p; if (n.length > 20) break; r = n; } return nomeOk(r) ? r : ''; };
  // As senhas que qualquer um tenta primeiro: uma letra só, sequências e as mais usadas
  const COMUNS = ['password', 'password1', 'senha123', 'senha1234', 'minhasenha', '12341234', '11223344', '12344321', '1q2w3e4r', 'qwerty123', 'brasil123', 'poker123', 'flamengo', 'corinthians', 'palmeiras', 'saopaulo', 'iloveyou', 'teamomuito', 'pokerleke', 'pokertrainer'];
  const fraca = (s) => { const x = s.toLowerCase(); return /^(.{1,3})\1+$/.test(x) || ['01234567890123456789', '98765432109876543210', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm'].some(q => q.includes(x)) || COMUNS.includes(x); };
  const campoSenha = (a) => a.length < MIN || fraca(a) ? 'senha' : 'senha2';
  const porqueSenha = (a, b) => a.length < MIN ? `A senha precisa de ${MIN} caracteres ou mais.` : fraca(a) ? 'Essa senha é fácil de adivinhar. Escolha outra.' : a !== b ? 'As duas senhas estão diferentes.' : '';

  // ---------- peças ----------
  const campo = (nome, rotulo, { tipo = 'text', valor = '', ac = 'off', tecla = 'next', dica = '', max = 72, mostra = false } = {}) => `<div class="cad-campo"><label for="c-${nome}">${rotulo}${dica ? ` <span>${dica}</span>` : ''}</label><input id="c-${nome}" name="${nome}" type="${tipo}" ${tipo === 'email' ? 'inputmode="email"' : ''} value="${esc(valor)}" autocomplete="${ac}" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="${tecla}" maxlength="${max}" aria-describedby="${nome === 'usuario' ? 'cad-nome ' : ''}ent-erro">${mostra ? '<button type="button" class="cad-olho" data-mostra aria-pressed="false" aria-label="Mostrar a senha">Mostrar</button>' : ''}</div>`;
  const erroP = (t) => `<p class="ent-erro" id="ent-erro" role="alert">${esc(t || '')}</p>`;
  const caixa = (on) => `<div class="cad-ck"><input type="checkbox" id="c-aceite" name="aceite" ${on ? 'checked' : ''} aria-describedby="ent-erro"><label for="c-aceite">Tenho 18 anos ou mais, aceito os <a href="#" data-lei="termos">Termos de uso</a> e li a <a href="#" data-lei="privacidade">Política de privacidade</a>.</label></div>`;
  const fotos = (sel) => `<div class="cad-fotos" role="radiogroup" aria-label="Foto de perfil">${Art.FOTOS.map(id => `<button type="button" role="radio" data-foto="${id}" aria-checked="${id === sel}" tabindex="${id === sel ? 0 : -1}" aria-label="${Art.fotoNome(id)}">${Art.foto(id)}</button>`).join('')}</div>`;
  // el: a tela com as fotos. Toque ou setas escolhem uma
  function ligaFotos(el, ao) {
    const bs = [...el.querySelectorAll('[data-foto]')];
    const pega = (b, foco) => { bs.forEach(x => { x.setAttribute('aria-checked', x === b); x.tabIndex = x === b ? 0 : -1; }); if (foco) b.focus(); UI.fx.tap(); ao(b.dataset.foto); };
    bs.forEach((b, i) => { b.onclick = () => pega(b); b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); pega(bs[(i + d + bs.length) % bs.length], true); } }; });
  }
  function ligaSenhas(el) {
    el.querySelectorAll('[data-mostra]').forEach(b => { b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.textContent = on ? 'Esconder' : 'Mostrar'; b.setAttribute('aria-label', on ? 'Esconder a senha' : 'Mostrar a senha'); el.querySelectorAll('input[data-senha], input[type="password"]').forEach(i => { i.dataset.senha = ''; i.type = on ? 'text' : 'password'; }); }; });
  }
  // Diz o que está errado e leva a pessoa até o campo
  function reclama(el, nome, texto) {
    const i = nome && el.querySelector(`[name="${nome}"]`), n = nome === 'usuario' && el.querySelector('#cad-nome'), p = n || el.querySelector('#ent-erro'); // o do nome vai na linha que já fica embaixo do campo
    if (n) { n.className = 'cad-nome nao'; el.querySelector('#ent-erro').textContent = ''; } p.textContent = texto;
    if (i) { i.setAttribute('aria-invalid', 'true'); i.focus({ preventScroll: true }); } p.scrollIntoView({ block: 'nearest' }); UI.fx.bad();
  }
  function limpaErros(el) { el.querySelectorAll('input').forEach(i => { i.addEventListener('input', () => { i.removeAttribute('aria-invalid'); el.querySelector('#ent-erro').textContent = ''; }); }); }
  const v = (el, n) => { const i = el.querySelector(`[name="${n}"]`); return !i ? '' : i.type === 'checkbox' ? i.checked : n === 'email' ? i.value.trim() : i.value; };
  // O nome livre aparece enquanto a pessoa digita; quem decide mesmo é o servidor, ao salvar
  function ligaNome(el, meu) {
    const i = el.querySelector('[name="usuario"]'), s = el.querySelector('#cad-nome'); let vez = 0, t = 0;
    const diz = (txt, cls = '') => { s.textContent = txt; s.className = `cad-nome ${cls}`; };
    const olha = () => {
      const n = i.value.trim(), eu = ++vez; clearTimeout(t);
      if (!n || (meu && n.toLowerCase() === meu.toLowerCase())) return diz(REGRA);
      const p = porqueNome(n); if (p) return n.length < 3 ? diz(REGRA) : diz(p, 'nao');
      diz('Conferindo…'); t = setTimeout(async () => { const r = await Api.usuarioLivre(n); if (eu !== vez) return; if (!r.ok) diz(REGRA); else if (r.livre) diz('Esse nome está livre.', 'sim'); else diz('Esse nome não está disponível. Tente outro.', 'nao'); }, 450);
    };
    i.addEventListener('input', olha); olha();
  }

  // ---------- criar conta e entrar ----------
  const quadro = (nome, titulo, corpo) => { const el = f.tela(nome, Entrar.moldura(corpo, { nome: titulo, passo: nome })); el.querySelector('.ent').classList.add('cad-tela'); return el; };
  function tela(modo, { erro = '', campoErro = '' } = {}) {
    pede = modo; const cria = modo === 'criar';
    const el = quadro(modo, cria ? 'Crie sua conta' : 'Entre na sua conta', `<form class="ent-form cad" data-form="${modo}" novalidate>
      ${campo('email', 'E-mail', { tipo: 'email', valor: dig.email, ac: 'username', max: 254 })}
      ${campo('senha', 'Senha', { tipo: 'password', valor: dig.senha, ac: cria ? 'new-password' : 'current-password', tecla: cria ? 'next' : 'go', dica: cria ? `${MIN} caracteres ou mais` : '', mostra: true })}
      ${cria ? campo('senha2', 'Confirme a senha', { tipo: 'password', valor: dig.senha2, ac: 'new-password', tecla: 'go' }) + caixa(dig.aceite) : ''}
      ${erroP(erro)}<button class="ent-bt email">${cria ? 'Criar conta' : 'Entrar'}</button></form>
      <div class="cad-pe">${cria ? '' : '<button type="button" class="ent-volta" data-esqueci>Esqueci a senha</button>'}<button type="button" class="ent-volta" data-modo="${cria ? 'entrar">Já tenho conta' : 'criar">Criar conta'}</button><button type="button" class="ent-volta" data-volta>Voltar</button></div>`);
    const fr = el.querySelector('form'), guarda = () => { for (const n of ['email', 'senha', 'senha2', 'aceite']) if (el.querySelector(`[name="${n}"]`)) dig[n] = v(el, n); };
    fr.addEventListener('input', guarda); limpaErros(el); ligaSenhas(el); leis(el);
    el.querySelectorAll('[data-modo]').forEach(b => { b.onclick = () => { UI.fx.tap(); guarda(); tela(b.dataset.modo); }; });
    const esq = el.querySelector('[data-esqueci]'); if (esq) esq.onclick = () => { UI.fx.tap(); guarda(); esqueci(el); };
    fr.onsubmit = (e) => { e.preventDefault(); UI.fx.tap(); guarda(); (cria ? criar : entrar)(el); };
    if (campoErro) { const i = el.querySelector(`[name="${campoErro}"]`); i.setAttribute('aria-invalid', 'true'); i.focus({ preventScroll: true }); }
    else { const vazio = [...el.querySelectorAll('.cad-campo input')].find(i => !i.value); if (vazio) vazio.focus({ preventScroll: true }); }
  }
  const leis = (el) => el.querySelectorAll('[data-lei]').forEach(a => { a.onclick = (e) => { e.preventDefault(); UI.fx.tap(); Login.legal(a.dataset.lei); }; });
  // Quem nunca entrou neste aparelho provavelmente veio criar a conta
  const abre = (email = '', erro = '') => { if (email) dig.email = email; tela((email ? pede !== 'criar' : f.guarda('pt-ultimo-login') === 'email') ? 'entrar' : 'criar', { erro }); };
  const emailRuim = (el) => { if (Entrar.emailOk(dig.email)) return false; reclama(el, 'email', 'Escreva o e-mail inteiro, como nome@exemplo.com.'); return true; };

  async function criar(el) {
    if (emailRuim(el)) return;
    const p = porqueSenha(dig.senha, dig.senha2); if (p) return reclama(el, campoSenha(dig.senha), p);
    if (!dig.aceite) return reclama(el, 'aceite', 'Para criar a conta, marque que aceita os termos.');
    const { email, senha } = dig; espera = { email, senha }; f.guarda('pt-aceite', { v: Legal.VIGENCIA, email: email.toLowerCase() }); f.guarda('pt-esqueci', null); // o aceite vale só para este e-mail
    const eu = f.espera('Criando sua conta…', { atras: () => tela('criar') }), r = await Api.loginCria(email, senha); if (!f.vale(eu)) return;
    if (r.ok && r.entrou) return dentro(true);
    if (r.ok && r.jaTem) { // já é de alguém: se a senha for a mesma, entra direto
      const x = await Api.loginSenha(email, senha); if (!f.vale(eu)) return; espera = null;
      return x.ok && !x.confirmar ? dentro() : tela('entrar', { erro: 'Esse e-mail já tem conta. Digite a senha dela ou toque em Esqueci a senha.', campoErro: 'senha' });
    }
    if (r.ok) return f.codigo(email);
    const s = /^Espere (\d+) segundos/.exec(r.error); // pediu há pouco: o código que já foi ainda vale
    if (s) return f.codigo(email, { em: Date.now() - (60 - s[1]) * 1000, erro: 'Um código já foi enviado há pouco. Use o que chegou.' });
    tela('criar', { erro: r.error });
  }
  async function entrar(el) {
    if (emailRuim(el)) return; if (!dig.senha) return reclama(el, 'senha', 'Digite a sua senha.');
    const { email, senha } = dig, eu = f.espera('Entrando…', { atras: () => tela('entrar') }), r = await Api.loginSenha(email, senha); if (!f.vale(eu)) return;
    if (r.ok && r.confirmar) { espera = { email, senha }; f.guarda('pt-esqueci', null); return f.envia(email); } // criou a conta e não chegou a digitar o código
    if (r.ok) return dentro();
    tela('entrar', { erro: /senha incorretos/.test(r.error) ? 'E-mail ou senha incorretos. Se entrou antes com o Google ou com um código, toque em Esqueci a senha para criar uma.' : r.error, campoErro: /senha incorretos/.test(r.error) ? 'senha' : '' });
  }
  function esqueci(el) {
    if (!Entrar.emailOk(dig.email)) return reclama(el, 'email', 'Escreva o seu e-mail aqui, e mandamos um código para ele.');
    pede = 'esqueci'; espera = null; f.guarda('pt-esqueci', true); f.envia(dig.email);
  }
  // Os pedidos que a tela do código faz: outro código para quem esqueceu a senha, ou para quem está criando a conta
  const esqueceu = () => pede === 'esqueci' || f.guarda('pt-esqueci') === true; // o app pode ter fechado enquanto a pessoa lia o e-mail
  const codigo = (email) => esqueceu() ? Api.loginEsqueci(email) : Api.loginReenvia(email);

  // O código estava certo: o e-mail é da pessoa. Falta a senha, que ela já digitou ou digita agora
  async function confirmado(email) {
    if (!espera || espera.email !== email) return novaSenha();
    const eu = f.espera('Guardando sua senha…'), r = await Api.loginNovaSenha(espera.senha); if (!f.vale(eu)) return;
    espera = null; if (r.ok) dentro(!esqueceu()); else novaSenha(r.error);
  }
  function novaSenha(erro = '') {
    const el = quadro('senha', 'Crie sua senha', `<form class="ent-form cad" data-form="senha" novalidate><p class="cad-sub">${esqueceu() ? 'Seu e-mail está confirmado. Falta só a senha da conta.' : 'Seu e-mail está confirmado. Por segurança, o app não guarda a senha quando fecha: escolha a senha de novo.'}</p>
      ${campo('senha', 'Senha nova', { tipo: 'password', ac: 'new-password', dica: `${MIN} caracteres ou mais`, mostra: true })}${campo('senha2', 'Confirme a senha', { tipo: 'password', ac: 'new-password', tecla: 'go' })}
      ${erroP(erro)}<button class="ent-bt email">Salvar a senha</button></form><button type="button" class="ent-volta" data-volta>Cancelar</button>`);
    limpaErros(el); ligaSenhas(el); el.querySelector('[name="senha"]').focus({ preventScroll: true });
    el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault(); UI.fx.tap(); const a = v(el, 'senha'), p = porqueSenha(a, v(el, 'senha2')); if (p) return reclama(el, campoSenha(a), p);
      const eu = f.espera('Guardando sua senha…'), r = await Api.loginNovaSenha(a); if (!f.vale(eu)) return; if (r.ok) dentro(!esqueceu()); else novaSenha(r.error);
    };
  }
  // nova: a conta acabou de ser criada, então não há progresso antigo para esperar
  const dentro = (nova = false) => { dig = {}; espera = null; pede = 'criar'; f.guarda('pt-esqueci', null); entrou('email', nova); };

  // ---------- foto e nome de usuário ----------
  // Aparece uma vez por conta, logo depois de entrar. Devolve true quando salvou, ou false se a pessoa quis usar outra conta
  const perfil = () => new Promise((ok) => {
    const p = Api.db.profile || {}, s = Api.cloudStatus(), ac = f.guarda('pt-aceite') || {}, aceitou = ac.v === Legal.VIGENCIA && ac.email === String(s.email || '').toLowerCase();
    let foto = Art.FOTOS.includes(p.foto) ? p.foto : 'leke';
    const el = f.tela('perfil', `<div class="ent passo cad-tela cad-perfil"><div class="ent-base"><h1 class="ent-nome" tabindex="-1">Seu perfil</h1><form class="ent-form cad" data-form="perfil" novalidate>
      <p class="cad-sub">Escolha uma foto e um nome. Seus amigos veem os dois no ranking.</p>${fotos(foto)}
      ${campo('usuario', 'Nome de usuário', { valor: sugere(p.name && p.name !== 'Jogador' ? p.name : s.nome), tecla: 'done', max: 20 })}<p class="cad-nome" id="cad-nome" aria-live="polite"></p>
      ${aceitou ? '' : caixa(false)}${erroP('')}<button class="ent-bt email">Continuar</button></form><button type="button" class="ent-volta" data-outra>Usar outra conta</button></div></div>`);
    limpaErros(el); leis(el); ligaFotos(el, id => { foto = id; }); ligaNome(el); el.querySelector('.ent-nome').focus({ preventScroll: true });
    el.querySelector('[data-outra]').onclick = () => { UI.fx.tap(); ok(false); };
    let indo = false; const b = el.querySelector('form .ent-bt');
    el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault(); UI.fx.tap(); if (indo) return;
      const nome = v(el, 'usuario').trim(), r1 = porqueNome(nome); if (r1) return reclama(el, 'usuario', r1);
      if (!aceitou && !v(el, 'aceite')) return reclama(el, 'aceite', 'Para continuar, marque que aceita os termos.');
      indo = true; b.disabled = true; b.textContent = 'Salvando…';
      const r = await Api.perfilGrava({ usuario: nome, foto, termos: Legal.VIGENCIA }); indo = false; b.disabled = false; b.textContent = 'Continuar';
      if (!r.ok) return reclama(el, /nome/.test(r.error) ? 'usuario' : '', r.error);
      f.guarda('pt-aceite', null); UI.fx.ok(); ok(true);
    };
  });

  // No Perfil: muda a foto, o nome e o naipe. Sem conta (modo de teste), o nome é livre e fica só no aparelho
  function editar() {
    const p = Api.db.profile || {}, conta = Api.cloudStatus().linked && Login.ligado, N = { s: 'Espadas', h: 'Copas', d: 'Ouros', c: 'Paus' };
    let suit = p.suit || 's', foto = Art.FOTOS.includes(p.foto) ? p.foto : '';
    const antes = conta ? p.usuario || sugere(p.name) : p.name === 'Jogador' ? '' : p.name || '';
    const sh = UI.sheet({ name: 'editar', label: 'Seu perfil', html: `<h2>Seu perfil</h2><form class="cad-edita" novalidate>${fotos(foto || 'leke')}<label class="field">${conta ? 'Nome de usuário' : 'Seu nome'}<input name="usuario" maxlength="20" autocomplete="off" ${conta ? 'autocapitalize="none" autocorrect="off" spellcheck="false"' : ''} enterkeyhint="done" value="${esc(antes)}" aria-describedby="cad-nome ent-erro"></label>${conta ? '<p class="cad-nome" id="cad-nome" aria-live="polite"></p>' : ''}
      <div class="optrow"><b>Naipe da sua carta</b><div class="suits" role="group">${Object.entries(N).map(([k, t]) => `<button type="button" data-s="${k}" aria-label="${t}" aria-pressed="${k === suit}">${Art.suit(k)}</button>`).join('')}</div></div><p class="err" id="ent-erro" role="alert"></p><button class="btn gold wide">Salvar</button></form>` });
    const el = sh.el, b = el.querySelector('form .btn'); limpaErros(el); ligaFotos(el, id => { foto = id; }); if (conta) ligaNome(el, p.usuario);
    el.querySelectorAll('[data-s]').forEach(x => { x.onclick = () => { UI.fx.tap(); suit = x.dataset.s; el.querySelectorAll('[data-s]').forEach(y => y.setAttribute('aria-pressed', y === x)); }; });
    let indo = false;
    el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault(); UI.fx.tap(); if (indo) return; const nome = v(el, 'usuario').trim();
      if (conta) {
        const r1 = porqueNome(nome); if (r1) return reclama(el, 'usuario', r1);
        if (nome !== p.usuario || foto !== (p.foto || '')) { indo = true; b.disabled = true; b.textContent = 'Salvando…'; const r = await Api.perfilGrava({ usuario: nome, foto: foto || 'leke' }); indo = false; b.disabled = false; b.textContent = 'Salvar'; if (!r.ok) return reclama(el, /nome/.test(r.error) ? 'usuario' : '', r.error); }
        await Api.setProfile({ suit });
      } else await Api.setProfile({ name: nome || 'Jogador', suit, ...(foto ? { foto } : {}) });
      Conta.later(); sh.close(); App.renderAll(); UI.toast('Perfil salvo.');
    };
  }

  // ---------- trocar a senha, nos Ajustes ----------
  function senha() {
    const l = UI.screen({ name: 'senha', label: 'Trocar a senha', felt: 'perfil', html: `${UI.head('Trocar a senha', { close: 'back' })}<div class="body"><form class="paper stack cad-senha" novalidate><input type="email" name="email" autocomplete="username" value="${esc(Api.cloudStatus().email)}" hidden>
      ${[['atual', 'Senha atual', 'current-password', 'next'], ['senha', `Senha nova, com ${MIN} caracteres ou mais`, 'new-password', 'next'], ['senha2', 'Confirme a senha nova', 'new-password', 'go']].map(([n, t, ac, k]) => `<label class="field">${t}<input name="${n}" type="password" autocomplete="${ac}" autocapitalize="none" spellcheck="false" maxlength="72" enterkeyhint="${k}" aria-describedby="ent-erro"></label>`).join('')}
      <button type="button" class="link" data-mostra aria-pressed="false">Mostrar</button><p class="err" id="ent-erro" role="alert"></p><button class="btn gold wide">Trocar a senha</button><p class="small muted">Os outros aparelhos vão pedir para você entrar de novo. Esqueceu a atual? Saia da conta e toque em Esqueci a senha ao entrar.</p></form></div>` });
    const el = l.el, b = el.querySelector('form .btn'); limpaErros(el); ligaSenhas(el); el.querySelector('[data-close]').onclick = () => l.close();
    let indo = false;
    el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault(); UI.fx.tap(); if (indo) return; const atual = v(el, 'atual'), nova = v(el, 'senha');
      if (!atual) return reclama(el, 'atual', 'Digite a senha atual.');
      const p = porqueSenha(nova, v(el, 'senha2')); if (p) return reclama(el, campoSenha(nova), p);
      if (nova === atual) return reclama(el, 'senha', 'A senha nova precisa ser diferente da atual.');
      indo = true; b.disabled = true; b.textContent = 'Trocando…'; const r = await Api.trocaSenha(atual, nova); indo = false; b.disabled = false; b.textContent = 'Trocar a senha';
      if (!r.ok) return reclama(el, /atual/.test(r.error) ? 'atual' : '', r.error);
      l.close(); UI.fx.ok(); UI.toast('Senha trocada.');
    };
  }

  return { liga, abre, codigo, confirmado, perfil, editar, senha, sugere, porqueNome };
})();
