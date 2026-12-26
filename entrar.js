// A tela de entrar: o desenho de fundo, os botões e os passos do e-mail. Só monta o HTML; quem liga os botões é
// web/login.js (celular) e app.js (Windows). O visual está em entrar.css.
const Entrar = (() => {
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NOME = { apple: 'Apple', google: 'Google', email: 'e-mail' };
  // Depois de excluir a conta de quem entrou com a Apple: só a pessoa consegue desligar isso lá
  const APPLE = 'Para desligar também o acesso pela Apple, abra os ajustes da sua Conta Apple, em Iniciar sessão com a Apple, e remova o Poker Trainer.';
  // Os símbolos da Apple e do Google não mudam de forma nem de cor (o do Google, só colorido; o da Apple, de uma cor só)
  const LOGO = {
    apple: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>',
    google: '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
    email: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7.500l8 6 8-6"/></svg>',
  };

  // ---------- o fundo: o sol é uma ficha, as montanhas são cartas e o chão é a mesa ----------
  const SUIT = {
    s: 'M12 3C9 6.6 5 8.6 5 12.4a3.7 3.7 0 0 0 6.2 2.8L10 20h4l-1.2-4.8A3.7 3.7 0 0 0 19 12.4C19 8.6 15 6.6 12 3z',
    h: 'M12 20C6.4 15.7 3.8 12.7 3.8 9.2A4.3 4.3 0 0 1 12 7.1a4.3 4.3 0 0 1 8.2 2.1c0 3.5-2.6 6.5-8.2 10.8z',
    d: 'M12 3l6.6 9-6.6 9-6.6-9z',
    c: 'M12 3.4a3.9 3.9 0 0 1 3.6 5.500 3.9 3.9 0 1 1-2.7 6L14 20h-4l1.1-5.100a3.9 3.9 0 1 1-2.7-6A3.9 3.9 0 0 1 12 3.400z',
  };
  const naipe = (s, x, y, t, cor) => `<path d="${SUIT[s]}" fill="${cor}" transform="translate(${x} ${y}) scale(${t / 24})"/>`;
  // Uma carta em pé na quina: a quina de cima é o pico da montanha
  const monte = (cls, x, y, w, rot, dentro) => `<g class="${cls}"><g transform="translate(${x} ${y}) rotate(${rot})"><rect width="${w}" height="${w * 1.4}" rx="${w * .075}"/>${dentro}</g></g>`;
  const frente = (x, y, w, rot, v, s) => { const cor = s === 'h' || s === 'd' ? '#c8323f' : '#2a1c33'; return monte('m-frente', x, y, w, rot, `<text x="${w * .125}" y="${w * .2}" font-size="${w * .17}" text-anchor="middle" fill="${cor}">${v}</text>${naipe(s, w * .068, w * .215, w * .114, cor)}${naipe(s, w * .19, w * .2, w * .3, cor)}`); };
  const verso = (x, y, w, rot) => monte('m-verso', x, y, w, rot, `<rect class="v1" x="${w * .055}" y="${w * .055}" width="${w * .89}" height="${w * 1.29}" rx="${w * .045}"/><rect x="${w * .055}" y="${w * .055}" width="${w * .89}" height="${w * 1.29}" rx="${w * .045}" fill="url(#ent-trama)"/>`);
  const volta = (r) => 2 * Math.PI * r;
  const ficha = (cx, cy, r) => `<g class="m-sol"><g transform="rotate(-9 ${cx} ${cy})"><circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffe9b8"/><circle cx="${cx}" cy="${cy}" r="${r * .86}" fill="none" stroke="#d8433f" stroke-width="${r * .28}" stroke-dasharray="${volta(r * .86) / 16} ${volta(r * .86) / 16}"/><circle cx="${cx}" cy="${cy}" r="${r * .66}" fill="#fff6dd"/><circle cx="${cx}" cy="${cy}" r="${r * .57}" fill="none" stroke="#eab54a" stroke-width="${r * .035}"/>${naipe('s', cx - r * .43, cy - r * .42, r * .86, '#d8433f')}</g></g>`;
  const cena = () => `<svg class="ent-cena" viewBox="0 0 400 440" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
    <defs><pattern id="ent-trama" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 9h18M9 0v18" stroke="#ffffff" stroke-opacity=".13" stroke-width="2.4"/></pattern>
    <radialGradient id="ent-luz"><stop offset="0" stop-color="#ffd98a" stop-opacity=".7"/><stop offset=".4" stop-color="#ffb45e" stop-opacity=".22"/><stop offset=".7" stop-color="#ffb45e" stop-opacity=".06"/><stop offset="1" stop-color="#ffb45e" stop-opacity="0"/></radialGradient></defs>
    <circle class="m-luz" cx="272" cy="128" r="190" fill="url(#ent-luz)"/>${ficha(272, 128, 52)}
    ${verso(-1010, 240, 330, 46)}${verso(-820, 262, 330, 45)}${verso(-600, 214, 330, 46)}${verso(-395, 232, 330, 47)}${verso(-205, 196, 330, 44)}${verso(22, 214, 300, 48)}${verso(342, 176, 330, 43)}${verso(560, 214, 330, 48)}${verso(790, 190, 330, 44)}${verso(990, 226, 330, 47)}${verso(1200, 252, 330, 45)}${verso(1400, 236, 330, 46)}
    ${frente(-790, 292, 300, 45, 'J', 'h')}${frente(1130, 300, 300, 43, '8', 'd')}${frente(920, 276, 300, 48, 'Q', 'c')}${frente(-300, 280, 300, 43, 'Q', 'd')}${frente(-560, 262, 300, 47, '10', 'c')}${frente(700, 270, 300, 47, '9', 's')}${frente(480, 286, 300, 44, 'J', 'c')}${frente(330, 262, 300, 48, 'K', 'h')}${frente(118, 208, 330, 44, 'A', 's')}
    <path class="m-borda" d="M-2400 520Q200 268 2800 520V900H-2400z"/><path class="m-costura" d="M-2400 531Q200 279 2800 531"/><path class="m-feltro" d="M-2400 546Q200 294 2800 546V900H-2400z"/></svg>`;

  // ---------- os passos ----------
  const recado = (t) => t ? `<p class="ent-erro" role="alert">${esc(t)}</p>` : '';
  const moldura = (corpo, { nome = 'Poker Trainer', passo = '' } = {}) => `<div class="ent ${passo ? 'passo' : ''}"><div class="ent-ceu">${cena()}</div><div class="ent-base"><h1 class="ent-nome" tabindex="-1">${nome}</h1>${corpo}</div></div>`;
  // ultimo: jeito usado da última vez neste aparelho; teste: mostra o botão que entra sem conta;
  // aceite: diz que entrar já é aceitar os termos (no celular, o cadastro tem uma caixa para marcar); lema: o que o app faz, em uma linha
  function inicio({ apple = true, google = true, email = true, ultimo = '', teste = false, aceite = true, lema = '', erro = '', aviso = '' } = {}) {
    const on = { apple, google, email };
    const bt = (id) => !on[id] ? '' : `<button type="button" class="ent-bt ${id}" data-entra="${id}">${LOGO[id]}<span>Continuar com ${NOME[id]}</span>${ultimo === id ? '<i class="sr-so">, </i><em class="ent-ultimo">Último usado</em>' : ''}</button>`;
    return moldura(`${lema && !erro && !aviso ? `<p class="ent-lema">${esc(lema)}</p>` : ''}${aviso ? `<p class="ent-aviso">${esc(aviso)}</p>` : ''}${recado(erro)}<div class="ent-botoes">${bt('apple')}${bt('google')}${bt('email')}</div>
      <p class="ent-legal"><button type="button" data-legal="privacidade">Política de privacidade</button><i aria-hidden="true">·</i><button type="button" data-legal="termos">Termos de uso</button></p>
      ${!aceite ? '' : `<p class="ent-aceite">Ao entrar, você confirma que tem 18 anos ou mais, aceita os termos e leu a política de privacidade.</p>`}
      ${teste ? '<button type="button" class="ent-teste" data-entra="teste">Entrar para testar</button>' : ''}`);
  }
  const volta1 = (t = 'Voltar') => `<button type="button" class="ent-volta" data-volta>${t}</button>`;
  // invalido: o problema é o que foi digitado (sem internet, por exemplo, o campo não fica vermelho)
  const pedeEmail = ({ email = '', erro = '', invalido = false } = {}) => moldura(`<form class="ent-form" data-form="email" novalidate><label for="ent-email">Seu e-mail</label><input id="ent-email" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" enterkeyhint="send" maxlength="254" placeholder="nome@exemplo.com" value="${esc(email)}" ${invalido ? 'aria-invalid="true"' : ''} aria-describedby="ent-erro">
      <p class="ent-erro" id="ent-erro" role="alert">${esc(erro)}</p><button class="ent-bt email">Enviar código</button></form><p class="ent-dica">Sem senha: o código chega no seu e-mail. Já tem conta? Use o mesmo e-mail dela.</p>${volta1()}`, { passo: 'email' });
  // O e-mail pode levar um código de 6 a 10 números, conforme o servidor. digitos: quantos são, quando o app sabe
  const pedeCodigo = ({ email, codigo = '', erro = '', invalido = false, nota = '', dica = '', digitos = 0 }) => moldura(`<form class="ent-form" data-form="codigo" novalidate><label for="ent-codigo">Código ${digitos ? `de ${digitos} números ` : ''}enviado para <b>${esc(email).replace('@', '<wbr>@')}</b></label><input id="ent-codigo" name="codigo" class="ent-num" type="text" inputmode="numeric" autocomplete="one-time-code" enterkeyhint="go" value="${esc(codigo)}" ${invalido ? 'aria-invalid="true"' : ''} aria-describedby="ent-erro">
      <p class="ent-erro" id="ent-erro" role="alert">${esc(erro)}</p><button class="ent-bt email">Entrar</button></form><div class="ent-dica"><p role="status">${nota || dica || 'Não chegou? Olhe também no spam.'}</p><button type="button" data-reenvia>Enviar outro código</button></div>${volta1('Trocar o e-mail')}`, { passo: 'codigo' });
  const espera = ({ texto, dica = '', cancela = false }) => moldura(`<div class="ent-espera" role="status" tabindex="-1"><i class="ent-roda" aria-hidden="true"></i><p>${esc(texto)}</p>${dica ? `<p class="ent-dica">${esc(dica)}</p>` : ''}</div>${cancela ? volta1('Cancelar') : ''}`, { passo: 'espera' });

  const emailOk = (s) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(String(s).trim());
  const codigoLimpo = (s) => String(s).replace(/\D/g, '').slice(0, 10);

  // ---------- quem liga os botões, igual nos dois apps ----------
  // tela(html): mostra e devolve o elemento; conf: Servidor; pede/confere: falam com o servidor de contas;
  // fora(como): Apple, Google e teste, que cada app faz do seu jeito; cancela(): a pessoa desistiu no meio disso;
  // entrou(como): deu certo; legal(id): abre o texto; comEmail(e-mail, erro): a tela do e-mail de quem usa senha (web/cadastro.js)
  const CODIGO = 60 * 60000, DE_NOVO = 60;
  function fluxo({ tela, conf, pede, confere, fora, entrou, legal, cancela = () => {}, toque = () => {}, comEmail = null, dica = '', digitos = 0, lema = '' }) {
    // Com o armazenamento do navegador cheio ou bloqueado, o que se guarda vale só até fechar o app
    const memoria = {};
    const guarda = (k, v) => {
      if (v === undefined) { if (k in memoria) return memoria[k]; try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } }
      delete memoria[k];
      try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (_) { memoria[k] = v; }
      return null;
    };
    let el = null, passo = '', vez = 0, relogio = 0, atras = null, chegou = false;
    // Cada pedido leva um número: voltar ou trocar de tela descarta a resposta que ainda vem
    const nova = () => { clearInterval(relogio); return ++vez; }, vale = (eu) => eu === vez;
    // para: aonde o "voltar" leva; sem ele, ao começo
    const mostra = (nome, html, para = null) => { atras = para; passo = nome; el = tela(html); liga(); return el; };
    const foco = (n) => { const i = el.querySelector(`[name="${n}"]`); if (i) { i.focus({ preventScroll: true }); if (i.value.length >= 6 && n === 'codigo') i.select(); } };
    const olha = (s) => { const i = el.querySelector(s); if (i) i.focus({ preventScroll: true }); }; // o leitor de tela segue a troca de passo
    // atras: para onde o "Cancelar" leva; sem ele, avisa quem abriu o navegador e volta ao começo
    const espera_ = (texto, op = {}) => { const eu = nova(); mostra('espera', espera({ texto, dica: op.dica, cancela: op.cancela || !!op.atras }), op.atras); olha('.ent-espera'); return eu; };
    function comeco(erro = '', aviso = '') { nova(); guarda('pt-codigo', null); comeco_(erro, aviso); if (chegou) { el.querySelector('.ent').classList.add('voltou'); olha('.ent-nome'); } chegou = true; }
    function comeco_(erro, aviso) { mostra('inicio', inicio({ apple: conf.apple, google: conf.google, email: conf.email, ultimo: guarda('pt-ultimo-login') || '', teste: conf.teste, aceite: !comEmail, lema, erro, aviso })); }
    function email(valor = '', erro = '', invalido = false) { if (comEmail) return comEmail(valor, erro); nova(); mostra('email', pedeEmail({ email: valor, erro, invalido })); foco('email'); }
    function codigo(end, { em = Date.now(), erro = '', invalido = false, valor = '', nota = '' } = {}) {
      const eu = nova(); guarda('pt-codigo', { email: end, em });
      mostra('codigo', pedeCodigo({ email: end, erro, invalido, codigo: valor, nota, dica, digitos })); foco('codigo');
      // o servidor aceita um pedido por minuto: o botão conta o tempo em vez de dar erro
      const b = el.querySelector('[data-reenvia]'), conta = () => { if (!vale(eu)) return; const f = Math.ceil((em + DE_NOVO * 1000 - Date.now()) / 1000); b.disabled = f > 0; b.textContent = f > 0 ? `Enviar outro código em ${f} s` : 'Enviar outro código'; if (f <= 0) clearInterval(relogio); };
      conta(); relogio = setInterval(conta, 1000);
      b.onclick = () => { toque(); envia(end, true); };
    }
    function liga() {
      const q = (s, fn) => el.querySelectorAll(s).forEach(b => { b.onclick = () => { toque(); fn(b); }; });
      q('[data-entra]', b => b.dataset.entra === 'email' ? email() : fora(b.dataset.entra));
      q('[data-legal]', b => legal(b.dataset.legal));
      q('[data-volta]', volta);
      const f = el.querySelector('form'); if (!f || !/^(email|codigo)$/.test(f.dataset.form)) return;
      const campo = f.querySelector('input');
      campo.oninput = () => { if (campo.name === 'codigo') { const c = codigoLimpo(campo.value); if (c !== campo.value) campo.value = c; } campo.removeAttribute('aria-invalid'); el.querySelector('#ent-erro').textContent = ''; };
      f.onsubmit = (e) => { e.preventDefault(); toque(); if (f.dataset.form === 'email') envia(campo.value.trim()); else testa(codigoLimpo(campo.value)); };
    }
    function volta() {
      if (passo === 'codigo') return email((guarda('pt-codigo') || {}).email || '');
      if (atras) return atras();
      if (passo === 'espera') cancela();
      comeco();
    }
    async function envia(end, outro) {
      if (!emailOk(end)) return email(end, 'Escreva o e-mail inteiro, como nome@exemplo.com.', true);
      const g = guarda('pt-codigo'), antes = g && g.email === end && Date.now() - g.em < CODIGO ? g : null; // o código que já chegou ainda vale
      const eu = espera_('Enviando o código…', { atras: () => outro && antes ? codigo(end, { em: antes.em }) : email(end) }), r = await pede(end); if (!vale(eu)) return;
      if (r.ok) return codigo(end, { nota: outro ? 'Mandamos outro código. Só o mais novo vale.' : '' });
      // pediu cedo demais: o código anterior ainda vale, então a tela do código continua servindo
      const s = /^Espere (\d+) segundos/.exec(r.error);
      if (s) return codigo(end, { em: Date.now() - (DE_NOVO - s[1]) * 1000, erro: 'Um código já foi enviado há pouco. Use o que chegou.' });
      if (antes) return codigo(end, { em: antes.em, erro: r.error });
      email(end, r.error, /não parece certo/.test(r.error));
    }
    async function testa(cod) {
      const g = guarda('pt-codigo') || {}; if (!g.email) return email();
      if (cod.length < (digitos || 6)) return codigo(g.email, { em: g.em, valor: cod, erro: 'Digite o código inteiro que chegou no e-mail.', invalido: true });
      const eu = espera_('Conferindo o código…', { atras: () => codigo(g.email, { em: g.em, valor: cod }) }), r = await confere(g.email, cod); if (!vale(eu)) return;
      if (!r.ok) return codigo(g.email, { em: g.em, valor: cod, erro: r.error, invalido: /^Código/.test(r.error) });
      guarda('pt-codigo', null); entrou('email', g.email);
    }
    // Foi ler o e-mail e o app recarregou: continua na tela do código
    function abre({ erro = '', aviso = '' } = {}) { const g = guarda('pt-codigo'); if (!erro && g && g.email && Date.now() - g.em < CODIGO) codigo(g.email, { em: g.em }); else comeco(erro, aviso); }
    return { abre, comeco, email: () => email(), codigo, envia, tela: (nome, html, para) => { nova(); return mostra(nome, html, para); }, espera: espera_, volta, nova, vale, guarda, gravou: (k) => !(k in memoria), usou: (como) => guarda('pt-ultimo-login', como), get passo() { return passo; } };
  }
  return { NOME, APPLE, LOGO, cena, moldura, inicio, pedeEmail, pedeCodigo, espera, emailOk, codigoLimpo, fluxo };
})();
if (typeof module !== 'undefined') module.exports = Entrar;
