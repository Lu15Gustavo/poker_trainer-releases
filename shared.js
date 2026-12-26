// Gerado por tools/build-web.js a partir de src/datautil.js, src/cloud.js, src/progresso.js e src/servidor.js
const BUILD = {"version":"0.22.0","previa":false,"id":"0.22.0-8c2eaf150a","data":"2026-12-26T06:21:04.780Z"};
const DataUtil = (() => {
  const module = { exports: {} };
  const require = () => ({ randomUUID: () => (globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12)) });
// Regras dos dados salvos, sem Electron (testáveis no Node): validação das respostas e revisão espaçada.
const crypto = require('crypto');

// Resposta salva: só os campos conhecidos, com tipos conferidos (usado ao gravar, restaurar e baixar da nuvem).
const GRADES = ['best', 'ok', 'inacc', 'blunder', 'timeout'];
function sanitizeResult(r, { keepId = false, keepTs = false } = {}) {
  if (!r || typeof r !== 'object') return null;
  // o caractere nulo e meia letra (par Unicode partido) fazem o servidor recusar o lote inteiro
  const str = (v, max = 40) => String(v == null ? '' : v).slice(0, max).replace(/[\u0000-\u001f"\\]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
  const ts = Math.round(Number(r.ts)), hora = Number.isSafeInteger(ts) && ts > 1.4e12 && ts < 4.2e12; // entre 2014 e 2103
  const timeout = r.timeout ? true : undefined;
  const rec = {
    id: keepId && typeof r.id === 'string' && /^[\w.:-]{1,64}$/.test(r.id) ? r.id : crypto.randomUUID(),
    ts: keepTs && hora ? ts : Date.now(),
    session: str(r.session, 60),
    module: str(r.module), format: r.format === 'tournament' ? 'tournament' : 'cash', subtype: str(r.subtype),
    correct: !!r.correct && !timeout, ms: Math.round(Math.max(0, Math.min(3600000, Number(r.ms) || 0))),
    grade: timeout ? 'timeout' : GRADES.includes(r.grade) ? r.grade : (r.correct ? 'best' : 'blunder'),
    daily: /^\d{4}-\d{2}-\d{2}$/.test(String(r.daily || '')) ? String(r.daily) : undefined,
    evLoss: Number.isFinite(r.evLoss) && r.evLoss >= 0 && r.evLoss < 1e6 ? r.evLoss : null, unit: r.unit === '$' ? '$' : r.unit === 'BB' ? 'BB' : null,
    timeout,
    level: Number.isInteger(r.level) && r.level >= 1 && r.level <= 5 ? r.level : undefined,
    hard: Number.isFinite(r.hard) ? Math.round(Math.max(0, Math.min(1, r.hard)) * 1000) / 1000 : undefined,
    dailyStep: r.daily && Number.isInteger(r.dailyStep) && r.dailyStep >= 0 && r.dailyStep < 10 ? r.dailyStep : undefined,
  };
  if (!rec.module) return null;
  if (r.synced) rec.synced = true;
  for (const k of Object.keys(rec)) if (rec[k] === undefined) delete rec[k];
  return rec;
}

// ---------- revisão espaçada ----------
// Cada acerto empurra a mão para daqui a 1, 3, 7, 16 e 35 dias; depois do último ela sai da lista.
// Reaprendizado: acertar no mesmo dia em que errou não avança o estágio (só marca para amanhã).
// Um erro volta um estágio e a mão aparece de novo hoje.
const REVIEW_DAYS = [1, 3, 7, 16, 35];
const DAY = 86400000;
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
// Assinatura de uma mão: mesmo tipo de spot, mesmas cartas e mesma pergunta = mesma mão.
const reviewSig = (ex) => [ex.module, ex.format, ex.subtype, (ex.hero || []).join('.'), (ex.board || []).join('.'), String(ex.question || '').slice(0, 160)].join('|');
function reviewStep(r, ok, now = Date.now()) {
  r.tries = (r.tries || 0) + 1;
  if (ok) {
    if (r.lapse && sameDay(r.lapse, now)) { r.due = now + DAY; r.lapse = null; }
    else {
      r.stage = (r.stage || 0) + 1; r.lapse = null;
      if (r.stage > REVIEW_DAYS.length) { r.fixed = true; r.fixedAt = now; r.due = null; }
      else r.due = now + REVIEW_DAYS[r.stage - 1] * DAY;
    }
  } else { r.stage = Math.max(0, (r.stage || 0) - 1); r.due = now; r.lapse = now; }
  return r;
}

module.exports = { sanitizeResult, reviewSig, reviewStep, REVIEW_DAYS, GRADES };

  return module.exports;
})();
const CloudKit = (() => {
  const module = { exports: {} };
  const require = () => ({ randomUUID: () => (globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12)) });
// Conta online (Supabase): entrar com Apple, Google ou e-mail, métricas e progresso na nuvem e o ranking do desafio do dia.
// No Windows roda no processo principal, e a página do app nunca vê as chaves nem a sessão. No celular roda na própria página.
// Tabelas esperadas: veja supabase.sql na pasta do projeto.

// getConfig devolve { url, key, oficial }. oficial: é o servidor do app, então nenhum erro fala de painel nem de ajuste do servidor.
// beforeRefresh: chamada antes de trocar uma sessão vencida por outra (no celular, relê o que outra janela já trocou).
function createCloud({ getConfig, getLink, setLink, beforeRefresh }) {
  const base = () => {
    const c = getConfig();
    if (!c || !c.url || !c.key) throw new Error('Configure o endereço e a chave do Supabase primeiro.');
    return { url: c.url.replace(/\/+$/, ''), key: c.key, oficial: !!c.oficial };
  };

  const SEM_REDE = 'Sem conexão. Confira a internet e tente de novo.', DEMOROU = 'O servidor demorou a responder. Confira a internet e tente de novo.';
  async function http(method, path, { body, token, prefer } = {}) {
    const { url, key, oficial } = base(), entrada = path.startsWith('/auth/');
    const headers = { apikey: key, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (prefer) headers.Prefer = prefer;
    let res, text;
    const ctl = new AbortController(), relogio = setTimeout(() => ctl.abort(), entrada ? 20000 : 45000); // o prazo vale até o fim da resposta
    try {
      res = await fetch(url + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
      text = await res.text();
    } catch (e) {
      throw Object.assign(new Error(ctl.signal.aborted ? DEMOROU : SEM_REDE), { rede: true });
    } finally { clearTimeout(relogio); }
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
    if (!res.ok) {
      const msg = (data && (data.msg || data.message || data.error_description || data.error)) || `Erro ${res.status}`;
      throw Object.assign(new Error(frase(String(msg), res.status, oficial, entrada)), { status: res.status, original: String(msg), codigo: (data && (data.error_code || data.code)) || '' });
    }
    return data;
  }

  // No servidor do app a pessoa só vê frases nossas. Num servidor próprio, o texto original ajuda quem o montou.
  function frase(msg, status, oficial, entrada) {
    const t = translate(msg, oficial);
    if (!oficial) return t;
    if (/Confirme o e-mail|supabase\.sql/i.test(t) || (t === msg && status >= 500)) return 'O servidor está com um problema. Tente de novo mais tarde.';
    if (t !== msg) return t;
    return entrada ? 'Não consegui entrar agora. Tente de novo daqui a pouco.' : 'Não consegui falar com a sua conta agora. Tente de novo daqui a pouco.';
  }
  function translate(msg, oficial) {
    if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
    if (/already registered/i.test(msg)) return 'Esse e-mail já tem conta. Use "Entrar".';
    if (/Email not confirmed/i.test(msg)) return 'Confirme o e-mail (ou desligue "Confirm email" no Supabase).';
    if (/New password should be different/i.test(msg)) return 'A senha nova precisa ser diferente da atual.';
    if (/Password (should|is known|cannot|must)|weak.?password/i.test(msg)) return oficial ? 'Essa senha é fraca demais. Use mais letras e números.' : 'A senha online precisa ter pelo menos 6 caracteres.';
    if (/reauthenticat|current password/i.test(msg)) return 'Para trocar a senha, saia da conta e use "Esqueci a senha" ao entrar.';
    if (/perfis_usuario/i.test(msg)) return FRASES.TEM_DONO;
    if (/perfis_(campos|reservados)/i.test(msg)) return FRASES.NOME_RUIM;
    if (/signups not allowed for otp/i.test(msg)) return FRASES.SEM_CONTA;
    if (/Token has expired or is invalid|otp_expired/i.test(msg)) return 'Código errado ou vencido. Confira os números ou peça outro.';
    const wait = /only request this after (\d+) second/i.exec(msg);
    if (wait) return `Espere ${wait[1]} segundos para pedir outro código.`;
    if (/rate limit|too many requests/i.test(msg)) return 'Muita gente pediu código agora. Espere alguns minutos ou use outro jeito de entrar.';
    if (/address .*not authorized/i.test(msg)) return 'O servidor ainda não consegue enviar e-mail para esse endereço.';
    if (/address .*invalid|validate email|invalid format/i.test(msg)) return 'Esse e-mail não parece certo. Confira e tente de novo.';
    if (/Error sending/i.test(msg)) return 'Não consegui enviar o e-mail agora. Tente de novo daqui a pouco.';
    if (/provider is not enabled|Unsupported provider|(logins|signups|provider) (are|is) disabled|otp_disabled/i.test(msg)) return 'Esse jeito de entrar ainda não está ligado. Use outro.';
    if (/signups? not allowed|signup is disabled/i.test(msg)) return 'As contas novas estão fechadas agora. Tente de novo mais tarde.';
    if (/user is banned/i.test(msg)) return 'Essa conta está bloqueada.';
    if (/captcha/i.test(msg)) return 'O servidor pediu uma verificação que o app ainda não faz. Use outro jeito de entrar.';
    if (/code verifier|flow.?state|invalid flow/i.test(msg)) return FRASES.VENCEU;
    if (/relation .* does not exist|Could not find the table/i.test(msg)) return 'As tabelas não existem no Supabase. Rode o arquivo supabase.sql no SQL Editor.';
    return msg;
  }

  // O servidor não conhece mais esta sessão (a pessoa saiu em outro lugar, ou a conta foi excluída)
  const FIM = /refresh.?token|session.*not (found|exist)|session_(not_found|expired)|user.*not (found|exist)|violates foreign key constraint.*user/i;
  const SUMIU = /user.*not (found|exist)|violates foreign key constraint.*user/i;
  function acabou(user, refresh, porque = '') {
    const excluida = SUMIU.test(porque);
    const l = getLink(user); if (l && (!refresh || l.refresh === refresh)) setLink(user, { ...l, access: null, refresh: null, exp: 0 });
    return Object.assign(new Error(excluida ? 'Esta conta foi excluída em outro aparelho.' : 'Sua sessão acabou. Entre de novo.'), { acabou: true, excluida });
  }

  function saveSession(user, s, provider) {
    const old = getLink(user) || {}, u = s.user, meta = (u && u.user_metadata) || {}, como = provider || old.provider;
    const prev = !u || !old.userId || old.userId === u.id ? old : {}; // entrou outra pessoa: nada da conta anterior fica
    setLink(user, { ...prev, email: u ? u.email : prev.email, userId: u ? u.id : prev.userId, name: /^(google|apple)$/.test(como || '') ? String(meta.full_name || meta.name || prev.name || '').slice(0, 60) : '' /* no e-mail, quem cadastrou o endereço antes da dona pode ter escolhido o nome */, senha: u ? meta.senha === true : prev.senha, provider: provider || prev.provider, access: s.access_token, refresh: s.refresh_token, exp: Date.now() + (s.expires_in || 3600) * 1000 - 60000 });
  }

  // ---------- entrar com Apple, Google ou e-mail ----------
  // O que está ligado no servidor. Também serve para saber, antes de sair do app, se há internet e se ele responde.
  async function providers() {
    const s = await http('GET', '/auth/v1/settings');
    const e = (s && s.external) || {};
    return { apple: !!e.apple, google: !!e.google, email: e.email !== false };
  }
  const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  // Endereço para abrir no navegador e o segredo que fica neste aparelho (PKCE): sem ele o código da volta não vale nada
  async function oauthStart(provider, redirectTo) {
    if (provider !== 'apple' && provider !== 'google') throw new Error('Jeito de entrar desconhecido.');
    if (!(await providers())[provider]) throw new Error(`Entrar com ${provider === 'apple' ? 'Apple' : 'Google'} ainda não está ligado. Use outro jeito.`);
    const { subtle } = globalThis.crypto, verifier = b64url(globalThis.crypto.getRandomValues(new Uint8Array(48)));
    const q = new URLSearchParams({ provider, redirect_to: redirectTo, code_challenge: b64url(await subtle.digest('SHA-256', new TextEncoder().encode(verifier))), code_challenge_method: 's256' });
    if (provider === 'google') q.set('prompt', 'select_account'); // num aparelho de duas pessoas, o Google pergunta qual conta
    return { url: `${base().url}/auth/v1/authorize?${q}`, verifier };
  }
  async function oauthFinish(user, code, verifier, provider) {
    saveSession(user, await http('POST', '/auth/v1/token?grant_type=pkce', { body: { auth_code: String(code), code_verifier: String(verifier) } }), provider);
    return getLink(user);
  }
  // E-mail sem senha: o servidor manda um código, e quem tem o código tem o e-mail. Cria a conta na primeira vez.
  const sendCode = (email) => http('POST', '/auth/v1/otp', { body: { email, create_user: true } });
  // Outro código para quem está criando a conta. Pelo otp, o servidor jogaria fora a senha que a pessoa já escolheu
  const resend = (email) => http('POST', '/auth/v1/resend', { body: { type: 'signup', email } });
  async function verifyCode(user, email, code) {
    saveSession(user, await http('POST', '/auth/v1/verify', { body: { type: 'email', email, token: String(code) } }), 'email');
    return getLink(user);
  }
  // E-mail com senha (o app de celular). O servidor manda um código para confirmar que o e-mail é da pessoa.
  // jaTem: esse e-mail já é de uma conta confirmada, e o servidor não mandou nada. senha: marca na conta que ela tem uma
  async function signUp(email, password) {
    const s = await http('POST', '/auth/v1/signup', { body: { email, password, data: { senha: true } } }), u = (s && s.user) || s || {};
    return { sessao: s && s.access_token ? s : null, jaTem: Array.isArray(u.identities) && !u.identities.length };
  }
  // Só manda o código para quem já tem conta (esqueci a senha)
  const sendCodeOld = (email) => http('POST', '/auth/v1/otp', { body: { email, create_user: false } });
  // Grava a senha da conta. O servidor encerra a sessão dos outros aparelhos. Repetir a mesma senha não é erro
  async function setPassword(user, password) {
    const grava = (body) => authed(user, 'PUT', '/auth/v1/user', { body });
    try { await grava({ password, data: { senha: true } }); } catch (e) { if (e.codigo !== 'same_password' && !/New password should be different/i.test(e.original || '')) throw e; await grava({ data: { senha: true } }); }
    setLink(user, { ...getLink(user), senha: true });
  }

  // O perfil que os amigos veem: nome de usuário, foto (o id de um desenho do app) e o aceite dos termos
  const getPerfil = async (user) => { const r = await authed(user, 'GET', '/rest/v1/perfis?select=usuario,foto,termos&limit=1'); return (r && r[0]) || null; };
  const putPerfil = async (user, { usuario, foto, termos }) => { const r = await authed(user, 'POST', '/rest/v1/perfis?on_conflict=user_id&select=usuario,foto,termos', { body: { usuario, foto, ...(termos ? { termos } : {}) }, prefer: 'resolution=merge-duplicates,return=representation' }); return (r && r[0]) || { usuario, foto, termos }; };
  const usuarioLivre = (user, nome) => authed(user, 'POST', '/rest/v1/rpc/usuario_livre', { body: { nome } });

  // Encerra a sessão deste aparelho no servidor. Sem internet, ela só deixa de existir aqui
  // o que falta enviar já foi: quem chama cuida disso antes
  async function signOut(user) { try { await http('POST', '/auth/v1/logout?scope=local', { token: await token(user) }); } catch (_) {} }
  // Apaga a conta e tudo o que é dela no servidor (função apagar_minha_conta do supabase.sql)
  const deleteAccount = (user) => authed(user, 'POST', '/rest/v1/rpc/apagar_minha_conta', { body: {} });

  // Pergunta se a conta ainda existe: com ela excluída, a sessão ainda lê (vazio) por até uma hora
  const confirma = (user) => authed(user, 'GET', '/auth/v1/user');

  async function signIn(user, email, password, create) {
    let s;
    if (create) {
      s = await http('POST', '/auth/v1/signup', { body: { email, password } });
      if (!s.access_token) {
        if (s.session) s = s.session;
        else throw new Error('Conta criada, mas o Supabase pediu confirmação de e-mail. Desligue "Confirm email" (passo a passo no app) e clique em Entrar.');
      }
    } else {
      s = await http('POST', '/auth/v1/token?grant_type=password', { body: { email, password } });
    }
    saveSession(user, s, 'email');
    return getLink(user);
  }

  const valid = (user) => { const l = getLink(user); if (!l || !l.refresh) throw new Error('Conta online não conectada.'); return l.access && l.exp > Date.now() ? l.access : null; };
  // Uma troca por vez: a chave de renovação só vale uma vez, e dois pedidos juntos derrubariam a sessão
  const renewing = new Map();
  async function token(user) {
    const ok = valid(user); if (ok) return ok;
    if (!renewing.has(user)) renewing.set(user, renew(user).finally(() => renewing.delete(user)));
    return renewing.get(user);
  }
  async function renew(user) {
    if (beforeRefresh) { await beforeRefresh(user); const ok = valid(user); if (ok) return ok; }
    const { refresh } = getLink(user);
    const s = await http('POST', '/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: refresh } }).catch(e => { throw e.status >= 400 && e.status < 500 && FIM.test(`${e.original} ${e.codigo}`) ? acabou(user, refresh, `${e.original} ${e.codigo}`) : e; });
    if ((getLink(user) || {}).refresh !== refresh) throw new Error('Conta online não conectada.'); // saiu da conta no meio do caminho
    saveSession(user, s);
    return s.access_token;
  }

  // quem: a conta para a qual o pedido foi feito. Se a pessoa saiu ou entrou com outra no meio do caminho, ele não vai
  const quem = (user) => (getLink(user) || {}).userId;
  const aindaE = (user, id) => { if (quem(user) !== id) throw new Error('Conta online não conectada.'); };
  async function authed(user, method, path, opts = {}, id = quem(user)) {
    aindaE(user, id);
    try {
      const t = await token(user); aindaE(user, id);
      return await http(method, path, { ...opts, token: t });
    } catch (e) {
      if ((e.status === 409 || e.status === 403) && FIM.test(`${e.original} ${e.codigo}`)) { aindaE(user, id); throw acabou(user, null, `${e.original} ${e.codigo}`); } // a conta não existe mais
      if (e.status !== 401) throw e;
      aindaE(user, id); setLink(user, { ...getLink(user), exp: 0 });
      const t = await token(user); aindaE(user, id);
      return http(method, path, { ...opts, token: t });
    }
  }

  // Envia o que ainda não subiu e baixa o que veio de outros computadores.
  // pull: false só envia (o app do celular faz isso depois de cada resposta, para não gastar dados).
  // desde: a hora do servidor da última resposta que este aparelho já viu. Baixa só o que chegou depois dela, com 10 minutos
  // de folga para um envio que ainda estava no meio. Sem ela, ou num servidor com o SQL antigo, baixa tudo
  async function sync(user, results, { pull = true, desde = '' } = {}) {
    const toPush = results.filter(r => !r.synced), id = quem(user);
    for (let i = 0; i < toPush.length; i += 400) {
      const chunk = toPush.slice(i, i + 400).map(r => { const { synced, ...data } = r; return { id: r.id, ts: r.ts, data }; });
      await authed(user, 'POST', '/rest/v1/results', { body: chunk, prefer: 'resolution=merge-duplicates,return=minimal' }, id);
    }
    if (toPush.length) aindaE(user, id);
    for (const r of toPush) r.synced = true;
    if (!pull) return { pushed: toPush.length, pulled: [] };
    const have = new Set(results.map(r => r.id));
    const pulled = [];
    let visto = desde || '', novo = true;
    const de = Date.parse(desde) ? `&chegou=gte.${encodeURIComponent(new Date(Date.parse(desde) - 600000).toISOString())}` : '';
    for (let offset = 0; ; offset += 1000) {
      const pede = (q) => authed(user, 'GET', `/rest/v1/results?select=${q}&limit=1000&offset=${offset}`, {}, id);
      const rows = await (novo ? pede(`id,ts,data,chegou${de}&order=chegou.asc,id.asc`).catch(e => { if (e.status !== 400 || offset) throw e; novo = false; }) : null) || await pede('id,ts,data&order=ts.asc');
      if (novo && rows.length) visto = rows[rows.length - 1].chegou || visto;
      for (const row of rows) if (!have.has(row.id)) { pulled.push({ ...row.data, id: row.id, ts: Number(row.ts), synced: true }); have.add(row.id); }
      if (rows.length < 1000) break;
    }
    return { pushed: toPush.length, pulled, visto: novo ? visto : '' };
  }

  async function submitDaily(user, { day, display, group, grade, evLoss, ms }) {
    const l = getLink(user);
    const body = { user_id: l.userId, day, display, grp: group, grade, ev_loss: evLoss, ms };
    try {
      // Reenvio (mudou o grupo ou o nome): o SQL novo deixa atualizar só no próprio dia, e um gatilho
      // mantém a nota da primeira vez. Sem o SQL novo, cai no envio antigo, que ignora repetições.
      await authed(user, 'POST', '/rest/v1/daily_scores?on_conflict=user_id,day', { body, prefer: 'resolution=merge-duplicates,return=minimal' });
    } catch (e) {
      await authed(user, 'POST', '/rest/v1/daily_scores', { body, prefer: 'resolution=ignore-duplicates,return=minimal' });
    }
  }

  // Tira do ranking os resultados da pessoa (quando ela sai do grupo)
  const leaveDaily = (user) => authed(user, 'DELETE', `/rest/v1/daily_scores?user_id=eq.${encodeURIComponent(quem(user))}`, { prefer: 'return=minimal' });

  // Ranking do grupo. A função ranking_do_dia (SQL novo) só mostra o grupo pedido e diz qual linha é sua sem mandar
  // o id de ninguém; num servidor com o SQL antigo, usa a visão ou a tabela.
  async function ranking(user, day, group) {
    try { return await authed(user, 'POST', '/rest/v1/rpc/ranking_do_dia', { body: { dia: day, grupo: group } }); } catch (e) { if (e.status !== 404) throw e; }
    const f = `day=eq.${encodeURIComponent(day)}&grp=eq.${encodeURIComponent(group)}&limit=200`;
    try { return await authed(user, 'GET', `/rest/v1/daily_ranking?select=display,grade,ev_loss,ms,me&${f}`); }
    catch (_) { return authed(user, 'GET', `/rest/v1/daily_scores?select=display,grade,ev_loss,ms,user_id&${f}`); }
  }

  // Progresso da conta (nome, Jornada, rotina e ajustes de treino): uma linha por pessoa
  const getProgress = async (user) => { const r = await authed(user, 'GET', '/rest/v1/progresso?select=data&limit=1'); return (r && r[0] && r[0].data) || null; };
  const putProgress = (user, data) => authed(user, 'POST', '/rest/v1/progresso?on_conflict=user_id', { body: { user_id: getLink(user).userId, data, updated_at: new Date().toISOString() }, prefer: 'resolution=merge-duplicates,return=minimal' });
  const clearResults = (user) => authed(user, 'DELETE', `/rest/v1/results?user_id=eq.${encodeURIComponent(getLink(user).userId)}`, { prefer: 'return=minimal' });

  // A fila de revisão do celular, uma linha por mão. O índice (id e hora da última mudança) diz o que vale a pena baixar
  const lista = (ids) => `id=in.(${encodeURIComponent(ids.map(x => `"${String(x).replace(/["\\]/g, '\\$&')}"`).join(','))})`;
  const revisoesIndice = (user) => authed(user, 'GET', '/rest/v1/revisoes?select=id,mudou&limit=1000');
  const revisoesLe = (user, ids) => authed(user, 'GET', `/rest/v1/revisoes?select=id,mudou,data&${lista(ids)}`);
  const revisoesGrava = (user, linhas) => authed(user, 'POST', '/rest/v1/revisoes?on_conflict=user_id,id', { body: linhas, prefer: 'resolution=merge-duplicates,return=minimal' });
  const revisoesApaga = (user, ids) => authed(user, 'DELETE', `/rest/v1/revisoes?${lista(ids)}`, { prefer: 'return=minimal' });

  // Amigos e ranking do celular (fim do supabase.sql)
  const rpc = (user, nome, body = {}) => authed(user, 'POST', `/rest/v1/rpc/${nome}`, { body });
  // Servidor que ainda não tem as colunas da semana (PGRST204): o resto do ranking vai mesmo assim
  const putRanking = (user, d) => {
    const vai = (x) => authed(user, 'POST', '/rest/v1/ranking?on_conflict=user_id', { body: { user_id: quem(user), ...x, mudou_em: new Date().toISOString() }, prefer: 'resolution=merge-duplicates,return=minimal' });
    return vai(d).catch(e => { if (e.codigo !== 'PGRST204' || !('semana' in d)) throw e; const { semana, certas, maos, ...resto } = d; return vai(resto); });
  };

  return { signIn, sync, submitDaily, leaveDaily, ranking, providers, oauthStart, oauthFinish, sendCode, sendCodeOld, resend, verifyCode, signUp, saveSession, setPassword, getPerfil, putPerfil, usuarioLivre, signOut, deleteAccount, confirma, getProgress, putProgress, clearResults, revisoesIndice, revisoesLe, revisoesGrava, revisoesApaga, rpc, putRanking };
}

// Frases da tela de entrar que os dois apps usam
const FRASES = { CANCELOU: 'Você cancelou a entrada. Escolha como quer entrar.', FALHOU: 'Não consegui entrar agora. Tente de novo ou use outro jeito.', VENCEU: 'Essa tentativa de entrar venceu. Escolha de novo como quer entrar.',
  TEM_DONO: 'Esse nome não está disponível. Tente outro.', NOME_RUIM: 'Esse nome não está disponível. Tente outro.', SEM_CONTA: 'Não achei conta com esse e-mail. Toque em Criar conta.' };

module.exports = { createCloud, FRASES };

  return module.exports;
})();
const Progresso = (() => {
  const module = { exports: {} };
  const require = () => ({ randomUUID: () => (globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12)) });
// O progresso que acompanha a conta (nome, Jornada, rotina e nível) e como dois aparelhos se juntam sem perder nada.
// Regras puras, sem tela nem rede: o celular (web/api.js) e o Windows (src/contas.js) usam as mesmas.
const ULTIMA = ['level', 'dailyGoal', 'quiz']; // vale a mudança mais nova
const LISTAS = ['intros', 'read']; // vão se somando, e o que a pessoa zerou continua zerado
const objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

// O servidor devolve os campos em outra ordem: compara sem depender dela
const arruma = (x) => Array.isArray(x) ? x.map(arruma) : objeto(x) ? Object.fromEntries(Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => [k, arruma(x[k])])) : x;
const igual = (a, b) => JSON.stringify(arruma(a)) === JSON.stringify(arruma(b));

// Retrato do que está neste aparelho. link: a conta online, de onde saem o grupo e o nome do ranking
function foto({ profile, settings, link }) {
  const p = profile || {}, s = settings || {}, l = link || {};
  const o = { v: 1, nome: p.name && p.name !== 'Jogador' ? p.name : undefined, naipe: p.suit, grupo: l.group || undefined, apelido: l.display || undefined, jornada: s.jornada || undefined, portao: s.portao || undefined, plan: s.plan || undefined, tour: s.tour || undefined, onboarded: s.onboarded || undefined };
  for (const k of ULTIMA) if (s[k] !== undefined && s[k] !== null) o[k] = s[k];
  for (const k of LISTAS) if (objeto(s[k]) && Object.keys(s[k]).length) o[k] = s[k]; // lista vazia é o mesmo que nenhuma
  return JSON.parse(JSON.stringify(o));
}

const fases = (a = '', b = '') => { let r = ''; for (let i = 0; i < Math.max(a.length, b.length); i++) r += Math.max(Number(a[i]) || 0, Number(b[i]) || 0); return r; };
function rotina(a, b, base) {
  if (!a || !b || igual(a, b)) return a || b;
  if (base && igual(a, base)) return b;
  if (base && igual(b, base)) return a;
  if (!base && !a.day && !a.doneOn && !Object.keys(a.read || {}).length) return b; // aparelho novo, rotina recém-criada: vale a da conta
  if (a.created !== b.created) return (a.created || 0) > (b.created || 0) ? a : b;
  return (a.day || 0) !== (b.day || 0) ? (a.day > b.day ? a : b) : { ...b, ...a, doneOn: a.doneOn || b.doneOn || null, read: { ...b.read, ...a.read } };
}
// aqui: este aparelho; la: o servidor; base: a última versão em que os dois eram iguais (diz quem mudou o quê)
function junta(aqui, la, base) {
  if (!la) return aqui;
  const o = { v: 1 }, mudei = (k) => !!base && !igual(aqui[k] ?? null, base[k] ?? null);
  for (const k of ['nome', 'naipe', 'grupo', 'apelido', ...ULTIMA]) o[k] = mudei(k) ? aqui[k] : la[k] ?? aqui[k];
  for (const k of LISTAS) {
    const a = aqui[k] || {}, tudo = { ...la[k], ...a };
    if (base) for (const x of Object.keys(base[k] || {})) if (!(x in a)) delete tudo[x];
    if (Object.keys(tudo).length) o[k] = tudo;
  }
  o.jornada = fases(aqui.jornada, la.jornada) || undefined;
  o.portao = Math.max(aqui.portao || 0, la.portao || 0) || undefined;
  o.plan = rotina(aqui.plan, la.plan, base && base.plan);
  o.tour = aqui.tour || la.tour || undefined; o.onboarded = aqui.onboarded || la.onboarded || undefined;
  return JSON.parse(JSON.stringify(o));
}
// O que muda nos ajustes deste aparelho
function ajustes(p) {
  const o = {};
  for (const k of [...ULTIMA, 'jornada', 'portao', 'plan', 'tour', 'onboarded']) if (p[k] !== undefined) o[k] = p[k];
  for (const k of LISTAS) o[k] = p[k] || {};
  return o;
}

// Uma volta completa: lê o servidor, junta com o que está aqui e manda de volta o que faltava lá.
// vale: a pessoa ainda é a mesma? (ela pode sair da conta no meio do caminho). Devolve null quando não é mais.
async function acerta({ le, grava, foto, base, vale }) {
  const la = await le(); if (!vale()) return null;
  const agora = foto(), junto = junta(agora, la, base);
  if (!la || !igual(junto, la)) { await grava(junto); if (!vale()) return null; }
  // mexeu no app enquanto a rede respondia: fica como está e junta na próxima
  const depois = foto(), mudou = !igual(junto, agora) && igual(depois, agora);
  return { junto, mudou, gravou: !la || !igual(junto, la), base: mudou || igual(junto, depois) ? junto : base || null };
}

module.exports = { foto, junta, ajustes, igual, acerta };

  return module.exports;
})();
const Servidor = (() => {
  const module = { exports: {} };
  const require = () => ({ randomUUID: () => (globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12)) });
// O servidor de contas do Poker Trainer (um projeto no Supabase) e como a tela de entrar se comporta.
// Vale para o celular (tools/build-web.js embrulha este arquivo) e para o Windows (src/main.js).
//
// Enquanto "ligado" for false a tela de entrar não aparece e o app funciona como sempre, sem conta.
// O que falta fazer no painel antes de ligar está no README.md, em "Ligar o login".
module.exports = {
  ligado: true, // true: a tela de entrar aparece para todo mundo
  url: 'https://qubyijofbmfiijfhczjf.supabase.co', // Project URL
  chave: 'sb_publishable_GuYrLCDTj3DCP-II_s5vCQ_ekizOgsu', // chave pública, feita para ir dentro do app. A secreta (sb_secret_ ou service_role) nunca entra aqui
  apple: false, // mostra "Continuar com Apple". Só ligar com a conta paga de desenvolvedor configurada no painel
  google: true, // mostra "Continuar com Google"
  email: true, // mostra "Continuar com e-mail"
  digitos: 8, // quantos números tem o código que chega no e-mail (Authentication > Providers > Email). O celular diz isso na tela
  teste: true, // botão "Entrar para testar", que entra sem conta. Trocar para false antes de divulgar o app
  responsavel: 'Luís Gustavo', // quem assina a política de privacidade e os termos
  contato: 'pokerleke@gmail.com', // e-mail que aparece na política de privacidade e nos termos (obrigatório para ligar)
  site: 'https://lu15gustavo.github.io/poker_trainer-releases/',
};

  return module.exports;
})();
