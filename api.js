// Dados do app no celular: tudo fica no próprio aparelho (IndexedDB), com as mesmas regras do app de
// Windows (validação das respostas, revisão espaçada, backup). DataUtil e CloudKit vêm de src/ pelo build.
const Api = (() => {
  const { sanitizeResult, reviewSig, reviewStep } = DataUtil;
  const KEYS = ['profile', 'settings', 'results', 'reviews', 'hands', 'cloud', 'meta'];
  const LISTS = ['results', 'reviews', 'hands'];
  const DADOS = ['profile', 'settings', 'results', 'reviews', 'hands']; // o que é de cada pessoa
  // meta.dono: de quem são os dados que estão abertos (o id da conta, ou nada: deste aparelho, sem conta)
  const blank = () => ({ profile: null, settings: {}, results: [], reviews: [], hands: [], cloud: { config: null, link: null }, meta: { rev: 0, wipedAt: 0 } });
  const LOCAL = 'local', dono = (m = db.meta) => m.dono || LOCAL;
  let db = blank();
  let idb = null;
  let memoryOnly = false;
  let known = 0; // última gravação que esta janela leu ou fez
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12));

  // ---------- armazenamento ----------
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open('poker-trainer', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const d = r.result; d.onclose = () => { if (idb === d) idb = null; }; ok(d); };
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error('bloqueado'));
  });
  // Junta os ajustes de duas janelas (ou do plano B): vale o melhor de cada fase e a rotina mais adiantada
  function joinSettings(other) {
    if (!other || typeof other !== 'object') return;
    const j = Fases.junta(db.settings.jornada, other.jornada), a = db.settings.plan, b = other.plan;
    if (j) db.settings.jornada = j;
    if (other.portao > (db.settings.portao || 0)) db.settings.portao = other.portao; // portão da Jornada que já abriu continua aberto
    if (a && b && a.created === b.created && b.day > a.day) db.settings.plan = b;
  }
  const getAll = (st, keys, done) => { const out = {}; let left = keys.length; for (const k of keys) { const r = st.get(k); r.onsuccess = () => { out[k] = r.result; if (!--left) done(out); }; } };
  const readAll = () => new Promise((ok, no) => { const tx = idb.transaction('kv'); tx.onabort = () => no(tx.error); getAll(tx.objectStore('kv'), KEYS, ok); });
  // Junta o que outra janela gravou: por id, sem trazer de volta o que foi apagado
  function join(k, disk, wipedAt) {
    const mine = db[k], have = new Set(mine.map(x => x.id)), extra = (disk || []).filter(x => !have.has(x.id));
    const keep = wipedAt > (db.meta.wipedAt || 0) ? mine.filter(x => x.ts > wipedAt) : mine;
    if (!extra.length && keep.length === mine.length) return;
    db[k] = [...extra, ...keep].sort((a, b) => a.ts - b.ts);
  }
  const write = (keys) => new Promise((ok, no) => {
    const tx = idb.transaction('kv', 'readwrite'), st = tx.objectStore('kv');
    tx.oncomplete = () => ok(true); tx.onerror = tx.onabort = () => no(tx.error || new Error('gravação'));
    getAll(st, ['meta', ...LISTS.filter(k => keys.includes(k)), ...(keys.includes('settings') ? ['settings'] : [])], (disk) => {
      const m = disk.meta || {};
      if (m.rev && dono(m) !== dono()) { trocaram = true; return tx.abort(); } // outra janela entrou em outra conta: nada desta pode cair lá
      if ((m.rev || 0) > known) { for (const k of LISTS) if (keys.includes(k)) join(k, disk[k], m.wipedAt || 0); if ((m.wipedAt || 0) <= (db.meta.wipedAt || 0)) joinSettings(disk.settings); db.meta.wipedAt = Math.max(m.wipedAt || 0, db.meta.wipedAt || 0); }
      known = db.meta.rev = Math.max(m.rev || 0, db.meta.rev || 0) + 1;
      for (const k of keys) st.put(db[k], k);
      st.put(db.meta, 'meta');
    });
  });
  let trocaram = false, avisa = () => {};
  const bus = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('poker-trainer') : null;
  // Uma gravação por vez. Se a conexão caiu (o iPhone faz isso em segundo plano), abre de novo e repete.
  let line = Promise.resolve(), pending = 0;
  const saveLocal = (keys) => { try { for (const k of [...keys, 'meta']) localStorage.setItem('pt-' + k, JSON.stringify(db[k])); return true; } catch (_) { memoryOnly = true; return false; } };
  function save(...names) {
    const keys = [...new Set(names)].filter(k => k !== 'meta');
    pending++;
    const run = async () => {
      pending--;
      if (mode === 'local') return saveLocal(keys);
      for (let i = 0; i < 2; i++) {
        try { if (!idb) idb = await open(); await write(keys); if (bus) bus.postMessage(known); if (db.settings.onboarded) try { localStorage.setItem(MARCA, '1'); } catch (e) {} return true; } catch (_) {
          if (trocaram) { trocaram = false; try { adopt(await readAll()); avisa(); } catch (e) {} return false; }
          try { if (idb) idb.close(); } catch (e) {} idb = null; }
      }
      return false;
    };
    return (line = line.then(run, run));
  }
  const adopt = (raw) => { const b = blank(); for (const k of KEYS) if (raw[k] !== undefined && raw[k] !== null) b[k] = raw[k]; db = b; known = db.meta.rev || 0; };
  const readLocal = () => { const raw = {}; for (const k of KEYS) { const v = localStorage.getItem('pt-' + k); if (v) raw[k] = JSON.parse(v); } return raw; };
  // Respostas que ficaram no plano B (localStorage) voltam para o lugar certo assim que der
  async function rescue() {
    let raw = {}; try { raw = readLocal(); } catch (_) {}
    if (!Object.keys(raw).length || dono(raw.meta || {}) !== dono()) return; // de outra conta: espera ela voltar
    for (const k of LISTS) if (Array.isArray(raw[k])) { const have = new Set(db[k].map(x => x.id)); db[k].push(...raw[k].filter(x => x && x.id && !have.has(x.id))); db[k].sort((a, b) => a.ts - b.ts); }
    joinSettings(raw.settings);
    if (!db.settings.onboarded && raw.settings) db.settings = { ...raw.settings, ...db.settings };
    if (!db.profile && raw.profile) db.profile = raw.profile;
    if (await save('profile', 'settings', ...LISTS)) for (const k of KEYS) localStorage.removeItem('pt-' + k);
  }
  // As gavetas de outras contas que ficaram no plano B também voltam, sem apagar o que já havia na de verdade
  const chaves = (inicio) => { try { return Object.keys(localStorage).filter(k => k.startsWith(inicio)); } catch (_) { return []; } };
  async function resgataGavetas() {
    for (const k of chaves('pt-conta:')) {
      const id = k.slice(9), o = JSON.parse(localStorage.getItem(k)); if (!o) continue;
      if (dono() === id) { absorve(o); if (!await save('profile', 'settings', ...LISTS)) continue; }
      else {
        const tem = await guardado(id);
        if (tem) for (const l of LISTS) { const ids = new Set((tem[l] || []).map(x => x.id)); tem[l] = [...(tem[l] || []), ...(o[l] || []).filter(x => !ids.has(x.id))].sort((a, b) => a.ts - b.ts); }
        await new Promise((ok, no) => { const tx = idb.transaction('kv', 'readwrite'); tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); tx.objectStore('kv').put(tem || o, gaveta(id)); });
      }
      localStorage.removeItem(k);
    }
  }
  let mode = 'idb', falhou = false; // falhou: há dados guardados aqui, mas não deu para abrir
  const MARCA = 'pt-temdados';
  async function init() { await carrega(); if (OFICIAL && db.cloud.config) { if (db.cloud.config.url.replace(/\/+$/, '') !== OFICIAL.url) { db.cloud.link = null; for (const r of db.results) delete r.synced; } db.cloud.config = null; await save('cloud', 'results'); } return db; }
  async function carrega() {
    try { idb = await Promise.race([open(), new Promise((_, no) => setTimeout(() => no(new Error('tempo')), 10000))]); adopt(await readAll()); await rescue(); try { await resgataGavetas(); } catch (_) {} }
    catch (_) {
      idb = null; mode = 'local';
      try { const raw = readLocal(); falhou = !Object.keys(raw).length && !!localStorage.getItem(MARCA); adopt(raw); } catch (e) { memoryOnly = true; }
    }
    // pede para o navegador não apagar os dados quando faltar espaço
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (_) {}
  }
  // Com gravação na fila não troca nada: ela mesma junta o que a outra janela tem.
  // Duas janelas abertas: relê o que a outra gravou (ao voltar para esta, ou na hora, pelo aviso dela).
  const refresh = () => (line = line.then(async () => {
    if (mode === 'local') return false;
    try { if (!idb) idb = await open(); const raw = await readAll(); if (!pending && raw.meta && raw.meta.rev > known) { adopt(raw); return true; } } catch (_) { idb = null; }
    return false;
  }));
  const onOther = (fn) => { avisa = fn; if (bus) bus.onmessage = async () => { if (await refresh()) fn(); }; };

  // ---------- perfil e preferências ----------
  const setProfile = (patch) => { db.profile = { ...(db.profile || { createdAt: Date.now() }), ...patch }; return save('profile'); };
  // O nome que o app mostra: o de usuário, que vem da conta, ou o que a pessoa disse ao Leke
  const nome = () => { const p = db.profile || {}; return p.usuario || p.name || 'Jogador'; };
  const setSettings = (patch) => { db.settings = { ...db.settings, ...clone(patch) }; return save('settings'); };

  // ---------- respostas ----------
  async function addResult(r) {
    const rec = sanitizeResult(r);
    if (!rec) return { ok: false };
    db.results.push(rec);
    return { ok: await save('results'), rec };
  }
  const resetResults = () => { db.results = []; db.reviews = []; db.meta.wipedAt = Date.now(); if (db.cloud.link) delete db.cloud.link.visto; return save('results', 'reviews', 'cloud'); };
  const wipe = async () => { await naFila(async () => { try { await abre(); } catch (_) {} const meta = { ...db.meta, wipedAt: Date.now() }; delete meta.dono; delete meta.teste; const config = db.cloud.config; db = blank(); db.meta = meta; db.cloud.config = config; await gravaTudo({}, true); }).catch(() => {}); try { for (const k of [...chaves('pt-conta:'), ...(mode === 'local' ? [] : KEYS.map(k => 'pt-' + k)), MARCA]) localStorage.removeItem(k); } catch (_) {} };

  // ---------- um aparelho, várias contas ----------
  // Os dados de quem não está aberto ficam guardados em "conta:<id>" e voltam quando a pessoa entra de novo.
  const naFila = (fn) => { const p = line.then(fn, fn); line = p.catch(() => {}); return p; };
  const gaveta = (id) => 'conta:' + id;
  const guardado = (id) => {
    if (mode === 'local') { try { return Promise.resolve(JSON.parse(localStorage.getItem('pt-' + gaveta(id)))); } catch (_) { return Promise.resolve(null); } }
    return new Promise((ok, no) => { const r = idb.transaction('kv').objectStore('kv').get(gaveta(id)); r.onsuccess = () => ok(r.result || null); r.onerror = () => no(r.error); });
  };
  // Sem espaço é diferente de sem armazenamento nenhum (navegação privada): neste, o app segue só na memória
  const semNada = (e) => { try { return !(e && /quota/i.test(e.name) && localStorage.length); } catch (_) { return true; } };
  // Grava tudo de uma vez, junto com as gavetas que mudaram (null apaga). limpa: apaga as gavetas de todo mundo
  async function gravaTudo(gavetas, limpa) {
    db.meta.rev = Math.max(known, db.meta.rev || 0) + 1;
    if (mode === 'local') {
      // O plano B não grava em bloco: se faltar espaço no meio, volta tudo como estava. As gavetas só saem no fim
      const novos = [...Object.entries(gavetas).filter(([, v]) => v).map(([id, v]) => ['pt-' + gaveta(id), v]), ...KEYS.map(k => ['pt-' + k, db[k]])], antes = [];
      try {
        if (limpa) chaves('pt-conta:').forEach(k => localStorage.removeItem(k));
        for (const [k, v] of novos) { antes.push([k, localStorage.getItem(k)]); localStorage.setItem(k, JSON.stringify(v)); }
        for (const [id, v] of Object.entries(gavetas)) if (!v) localStorage.removeItem('pt-' + gaveta(id));
      } catch (e) {
        if (semNada(e)) { memoryOnly = true; return; }
        antes.forEach(([k]) => localStorage.removeItem(k)); antes.forEach(([k, v]) => { if (v !== null) localStorage.setItem(k, v); });
        throw e;
      }
      return;
    }
    await new Promise((ok, no) => {
      const tx = idb.transaction('kv', 'readwrite'), st = tx.objectStore('kv');
      tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error || new Error('gravação'));
      if (limpa) st.delete(IDBKeyRange.bound('conta:', 'conta:\uffff'));
      for (const [id, v] of Object.entries(gavetas)) if (v) st.put(v, gaveta(id)); else st.delete(gaveta(id));
      for (const k of KEYS) st.put(db[k], k);
    });
    known = db.meta.rev; if (bus) bus.postMessage(known);
  }
  const abre = async () => { if (mode === 'local') return; if (!idb) idb = await open(); const raw = await readAll(); if (raw.meta && raw.meta.rev > known) adopt(raw); };
  // Do grupo e do nome no ranking a pessoa não abre mão ao sair; a sessão, sim
  const semSessao = (l) => l ? { group: l.group, display: l.display, placar: l.placar } : null;
  const pacote = () => { const o = { base: db.cloud.base || null, rev: db.cloud.rev || null, link: semSessao(db.cloud.link) }; for (const k of DADOS) o[k] = db[k]; return o; };
  // Junta aos dados abertos os de uma gaveta: listas por id, e o melhor de cada fase. vence: nos ajustes vale a gaveta
  function absorve(o, vence) {
    if (!o) return;
    for (const k of LISTS) { const have = new Set(db[k].map(x => x.id)); db[k] = [...db[k], ...(o[k] || []).filter(x => !have.has(x.id))].sort((a, b) => a.ts - b.ts); }
    const s = o.settings || {}, meu = db.settings, soma = {};
    joinSettings(s); for (const k of ['jornada', 'portao']) if (meu[k]) soma[k] = meu[k];
    for (const k of ['intros', 'read']) if (s[k] || meu[k]) soma[k] = { ...s[k], ...meu[k] };
    db.settings = { ...(meu.onboarded && !vence ? { ...s, ...meu } : { ...meu, ...s }), ...soma };
    if (!db.profile || (vence && o.profile) || (db.profile.name === 'Jogador' && o.profile)) db.profile = o.profile || db.profile;
  }
  // Abre os dados de outra pessoa neste aparelho. levar: os que estão abertos agora vão junto para ela
  const trocaConta = (id, { link = null, levar = false, teste = false, some = false } = {}) => naFila(async () => {
    await abre();
    const copia = clone(db), de = dono(), gavetas = {}; let ranking = semSessao(db.cloud.link);
    try {
      if (de !== id) {
        const novo = await guardado(id); ranking = novo && novo.link;
        // a conta já foi usada aqui: os ajustes dela valem mais que os de quem estava sem conta, e o servidor decide o resto
        if (levar) { for (const r of db.results) delete r.synced; absorve(novo, true); db.cloud.base = null; db.cloud.rev = null; }
        else {
          const { config } = db.cloud, meta = db.meta;
          if (!some) gavetas[de] = pacote();
          db = blank(); db.meta = meta; db.cloud.config = config;
          if (novo) { for (const k of DADOS) if (novo[k]) db[k] = novo[k]; db.cloud.base = novo.base || null; db.cloud.rev = novo.rev || null; }
        }
        gavetas[id] = null; // aberta: sai da gaveta
      }
      if (id === LOCAL) delete db.meta.dono; else db.meta.dono = id;
      if (teste) db.meta.teste = true; else delete db.meta.teste;
      delete db.meta.excluindo; delete db.meta.sumiu;
      db.cloud.link = link && { ...ranking, ...link };
      await gravaTudo(gavetas);
    } catch (e) { db = copia; throw e; }
    if (some) try { for (const k of ['pt-' + gaveta(de), ...(mode === 'local' ? [] : KEYS.map(k => 'pt-' + k))]) localStorage.removeItem(k); } catch (_) {}
    return true;
  }).catch(async () => { if (mode !== 'local') try { idb = await open(); adopt(await readAll()); } catch (_) {} return false; }); // sem espaço: fica tudo como estava
  const temDados = (o) => !!o && ((o.results || []).length > 0 || !!(o.settings || {}).jornada || !!(o.settings || {}).plan || (o.hands || []).length > 0);
  // Progresso de antes da conta, que a pessoa deixou de fora ao entrar
  const doAparelho = () => dono() === LOCAL ? Promise.resolve(null) : naFila(async () => { try { await abre(); const o = await guardado(LOCAL); return temDados(o) ? { respostas: o.results.length } : null; } catch (_) { return null; } });
  const trazDoAparelho = () => naFila(async () => { await abre(); const o = await guardado(LOCAL); if (!o) return false; for (const r of o.results || []) delete r.synced; absorve(o); await gravaTudo({ [LOCAL]: null }); return true; }).catch(() => false);

  // ---------- revisão espaçada (mesmas regras do app de Windows) ----------
  const REVIEW_MAX = 300;
  // em: a hora da última mudança da mão. Entre dois aparelhos vale a versão mais nova
  const emDe = (r) => r.em || Math.max(r.ts || 0, r.lapse || 0, r.fixedAt || 0);
  const carimba = (r) => { r.em = Math.max(Date.now(), emDe(r) + 1); };
  const tetoRevisao = () => { const open = db.reviews.filter(r => !r.fixed); if (open.length > REVIEW_MAX) { const drop = new Set(open.slice(0, open.length - REVIEW_MAX).map(r => r.id)); db.reviews = db.reviews.filter(r => !drop.has(r.id)); } };
  async function reviewAdd(ex, opts = {}) {
    if (!ex || typeof ex !== 'object') return { ok: false };
    const now = Date.now(), sig = reviewSig(ex);
    const dup = db.reviews.find(r => !r.fixed && (r.sig || reviewSig(r.ex)) === sig);
    if (dup) { dup.stage = Math.max(0, (dup.stage || 0) - 1); dup.due = now; dup.lapse = now; carimba(dup); return { ok: await save('reviews'), id: dup.id, dup: true }; }
    const id = uuid();
    db.reviews.push({ id, ts: now, em: now, sig, ex: clone(ex), fixed: false, tries: 0, stage: 0, due: now, lapse: now, ...(opts.source === 'hands' ? { source: 'hands' } : {}) });
    tetoRevisao();
    db.reviews = db.reviews.filter(r => !r.fixed || now - r.fixedAt < 30 * 86400000);
    return { ok: await save('reviews'), id };
  }
  async function reviewUpdate(id, ok) {
    const r = db.reviews.find(x => x.id === id);
    if (!r) return { ok: false };
    reviewStep(r, !!ok, Date.now()); carimba(r);
    return { ok: await save('reviews') };
  }

  // ---------- análises de histórico ----------
  async function handsSave(rep) {
    const json = JSON.stringify(rep);
    if (json.length > 400000) return { ok: false, grande: true };
    const item = { ...JSON.parse(json), id: uuid() };
    db.hands.push(item);
    if (db.hands.length > 30) db.hands.splice(0, db.hands.length - 30);
    return { ok: await save('hands'), id: item.id };
  }
  const handsDelete = (id) => { db.hands = db.hands.filter(x => x.id !== id); return save('hands'); };

  // ---------- backup (o mesmo arquivo do app de Windows) ----------
  const backupText = () => JSON.stringify({ app: 'poker-trainer', version: 1, user: (db.profile || {}).name || '', results: db.results, reviews: db.reviews, hands: db.hands, settings: db.settings });
  const leBackup = (text) => JSON.parse(String(text).replace(/^\uFEFF/, ''));
  // De quem é o arquivo e quanto ele traz de novo, sem mexer em nada: quem restaura confirma antes de misturar
  function olhaBackup(text) {
    try { const d = leBackup(text), have = new Set(db.results.map(x => x.id)), rs = Array.isArray(d.results) ? d.results : []; return { user: String(d.user || '').slice(0, 24), novas: rs.filter(x => x && x.id && !have.has(x.id)).length, comuns: rs.filter(x => x && have.has(x.id)).length }; } catch (_) { return null; }
  }
  async function restoreText(text) {
    let data;
    try { data = leBackup(text); } catch (_) { return { ok: false, error: 'Não consegui ler esse arquivo. Escolha o .json que o app salva em "Salvar backup".' }; }
    if (!data || data.app !== 'poker-trainer' || !Array.isArray(data.results)) return { ok: false, error: 'Esse arquivo não é um backup do Poker Trainer.' };
    const have = new Set(db.results.map(x => x.id));
    let added = 0;
    for (const x of data.results) {
      if (!x || !x.id || have.has(x.id) || !Number.isFinite(x.ts)) continue;
      const c = sanitizeResult({ ...x, synced: false }, { keepId: true, keepTs: true });
      if (c) { db.results.push(c); have.add(c.id); added++; }
    }
    db.results.sort((a, b) => a.ts - b.ts);
    const haveR = new Set(db.reviews.map(x => x.id));
    for (const x of (Array.isArray(data.reviews) ? data.reviews : []).slice(-REVIEW_MAX).map(Backup.review)) if (x && !haveR.has(x.id)) { haveR.add(x.id); db.reviews.push(x); }
    db.reviews.sort((a, b) => a.ts - b.ts); // o teto de mãos abertas tira sempre as mais antigas
    const haveH = new Set(db.hands.map(x => x.id));
    for (const x of (Array.isArray(data.hands) ? data.hands : []).slice(-30).map(Backup.report)) if (x && !haveH.has(x.id)) { haveH.add(x.id); db.hands.push(x); }
    db.hands.sort((a, b) => a.ts - b.ts);
    // rotina, nível e tutoriais vistos no PC entram quando o celular ainda não tem os seus
    const s = Backup.settings(data.settings), j = Fases.junta(db.settings.jornada, s.jornada);
    // com uma rotina já montada aqui, quem chama pergunta antes de trocar a rotina e os ajustes
    const { jornada: _j, portao: _p, ...outros } = s, ajustes = db.settings.plan && s.plan ? outros : null;
    const pt = Math.max(s.portao || 0, db.settings.portao || 0);
    if (!db.settings.plan) Object.assign(db.settings, s);
    if (j) db.settings.jornada = j; if (pt) db.settings.portao = pt;
    const ok = await save('results', 'reviews', 'hands', 'settings');
    return { ok, added, ajustes, user: String(data.user || '').slice(0, 24), error: ok ? null : 'Não consegui salvar os dados neste aparelho.' };
  }

  // ---------- conta online (Supabase, opcional; a mesma do app de Windows) ----------
  // OFICIAL: o servidor do app, quando ele está ligado (src/servidor.js). Sem ele, vale o endereço que a pessoa digitou.
  const OFICIAL = Servidor.ligado && Servidor.url && Servidor.chave && !BUILD.previa ? { url: Servidor.url, key: Servidor.chave, oficial: true } : null;
  let novo = null; // quem acabou de entrar, até a gente saber de quem são os dados deste aparelho
  const cloud = CloudKit.createCloud({ getConfig: () => OFICIAL || db.cloud.config, getLink: (u) => u === 'novo' ? novo : db.cloud.link, setLink: (u, l) => { if (u === 'novo') { novo = l; return; } db.cloud.link = l; save('cloud'); }, beforeRefresh: (u) => u === 'novo' ? null : refresh() });
  const cloudStatus = () => { const l = db.cloud.link, c = OFICIAL || db.cloud.config || {}; return { oficial: !!OFICIAL || BUILD.previa, configured: !!(c.url && c.key), provider: (l && l.provider) || '', nome: (l && l.name) || '', senha: !!(l && l.senha), url: c.url || '', linked: !!(l && l.refresh), email: l ? l.email : '', group: (l && l.group) || '', display: (l && l.display) || (db.profile ? nome() : ''), lastSync: l ? l.lastSync || 0 : 0 }; };
  const guard = async (fn) => { try { return { ok: true, ...(await fn()) }; } catch (e) { return { ok: false, error: e.message || String(e), acabou: !!e.acabou }; } };
  // Há algo aqui que o servidor da conta ainda não tem?
  const falta = () => !!db.cloud.link && (db.results.some(r => !r.synced) || !db.cloud.base || !Progresso.igual(foto(), db.cloud.base) || (!!db.cloud.rev && sobeRev().length > 0));
  const cloudConfig = (url, key) => guard(async () => {
    url = String(url || '').trim(); key = String(key || '').trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)) throw new Error('O endereço deve ser algo como https://xxxx.supabase.co');
    if (key.length < 20) throw new Error('A chave parece incompleta.');
    let role = '';
    try { role = JSON.parse(atob((key.split('.')[1] || '').replace(/-/g, '+').replace(/_/g, '/'))).role || ''; } catch (_) {}
    if (/^sb_secret_/i.test(key) || role === 'service_role') throw new Error('Essa é a chave secreta (service_role). Use a chave pública: "anon" ou "publishable".');
    db.cloud.config = { url, key }; await save('cloud');
    return cloudStatus();
  });
  const cloudSignIn = (email, password, create) => guard(async () => {
    const antes = (db.cloud.link || {}).userId;
    await cloud.signIn('me', String(email || '').trim(), String(password || ''), !!create);
    if (antes && antes !== db.cloud.link.userId) { for (const r of db.results) delete r.synced; await save('results'); } // outra conta: nada daqui subiu para ela
    return cloudStatus();
  });
  const cloudSignOut = async () => { db.cloud.link = null; for (const r of db.results) delete r.synced; await save('cloud', 'results'); return { ok: true }; };
  const cloudProfile = (group, display) => guard(async () => {
    let l = db.cloud.link; if (!l) throw new Error('Conta online não conectada.');
    const g = String(group || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '').slice(0, 30), id = l.userId;
    // saiu do grupo ou trocou: os resultados dele saem do ranking antigo. Num servidor próprio com o SQL antigo, isso não existe
    if (l.group && l.group !== g && l.refresh && !BUILD.previa) await cloud.leaveDaily('me').catch(e => { if (OFICIAL) throw e; });
    l = db.cloud.link; if (!l || l.userId !== id) throw new Error('Conta online não conectada.');
    if (l.group !== g) delete l.placar; // o resultado de hoje vai de novo para o grupo novo, ou para o mesmo na volta
    l.group = g;
    l.display = String(display || '').trim().slice(0, 30) || (db.profile || {}).name;
    await save('cloud'); return cloudStatus();
  });
  // O app fechou no meio de uma exclusão que o servidor já tinha feito: termina de apagar aqui
  const fim = async (e) => { if (e.excluida && !db.meta.excluindo && dono() !== LOCAL) { db.meta.sumiu = dono(); await save(); } if (e.acabou && db.meta.excluindo && db.meta.excluindo === dono() && await trocaConta(LOCAL, { some: true })) throw Object.assign(new Error('Conta excluída. Seus dados foram apagados.'), { acabou: true }); throw e; };
  // baixar tudo gasta dados: logo depois de uma resposta só envia o que falta
  // ja: a pessoa tocou no botão, então nada de confiar no que foi lido há menos de um minuto
  const cloudSync = ({ pull = true, ja = false } = {}) => guard(async () => {
    if (ja) lido = perfilLido = 0; gravou = false; revFalhou = false;
    if (BUILD.previa) return { pushed: 0, pulled: 0 };
    const wiped = db.meta.wipedAt, id = (db.cloud.link || {}).userId, meu = () => !!db.cloud.link && db.cloud.link.userId === id && db.meta.wipedAt === wiped;
    if (db.meta.excluindo && meu()) { await cloud.confirma('me').catch(fim); delete db.meta.excluindo; await save(); } // o pedido de exclusão não chegou ao servidor: a conta continua
    const mudou = [await progresso(meu).catch(fim), pull && await perfil(meu).catch(e => e.acabou ? fim(e) : false), await revisoes(meu, pull).catch(e => { if (e.acabou) return fim(e); revFalhou = true; return false; })].some(Boolean), { pushed, pulled: raw, visto } = meu() ? await cloud.sync('me', db.results, { pull, desde: db.cloud.link.tudo > Date.now() - 7 * 86400000 ? db.cloud.link.visto : '' }).catch(fim) : { pushed: 0, pulled: [] };
    if (!meu()) return { pushed, pulled: 0 }; // saiu da conta ou apagou tudo no meio do caminho
    const have = new Set(db.results.map(r => r.id));
    const pulled = raw.map(r => sanitizeResult(r, { keepId: true, keepTs: true })).filter(r => r && !have.has(r.id)).map(r => ({ ...r, synced: true }));
    if (pulled.length) { db.results.push(...pulled); db.results.sort((a, b) => a.ts - b.ts); }
    const l = db.cloud.link; l.lastSync = Date.now();
    if (pull) { if (!l.visto || !(l.tudo > Date.now() - 7 * 86400000)) l.tudo = Date.now(); l.visto = visto || ''; } // uma vez por semana baixa todas, e não só as novas
    await save('results', 'cloud');
    return { pushed, pulled: pulled.length, mudou, gravou, revisao: !revFalhou };
  });
  // O progresso que acompanha a conta (src/progresso.js). db.cloud.base é a última versão igual à do servidor
  const foto = () => Progresso.foto({ profile: db.profile, settings: db.settings, link: db.cloud.link });
  let lido = 0, gravou = false, revFalhou = false; // da última conversa: subiu progresso? a revisão ficou para trás?
  async function progresso(meu) {
    if (!OFICIAL) return false;
    if (db.cloud.base && Progresso.igual(foto(), db.cloud.base) && lido > Date.now() - 60000) return false; // nada novo aqui, e o servidor foi lido há pouco
    const r = await Progresso.acerta({ le: async () => Ajustes.progresso(await cloud.getProgress('me'), Fases.limpa), grava: (p) => cloud.putProgress('me', p), foto, base: db.cloud.base, vale: meu }); if (!r) return false;
    const { junto, mudou } = r; if (r.gravou) gravou = true;
    if (mudou) {
      if (junto.nome || junto.naipe) db.profile = { createdAt: Date.now(), name: 'Jogador', ...(db.profile || {}), ...(junto.nome ? { name: junto.nome } : {}), ...(junto.naipe ? { suit: junto.naipe } : {}) };
      Object.assign(db.settings, clone(Progresso.ajustes(junto))); Object.assign(db.cloud.link, { group: junto.grupo, display: junto.apelido });
    }
    db.cloud.base = r.base; lido = Date.now();
    await save('cloud', ...(mudou ? ['profile', 'settings'] : []));
    return mudou;
  }

  // ---------- a revisão na conta (tabela revisoes): a lista de erros acompanha a pessoa ----------
  // db.cloud.rev: o que o servidor tinha na última conversa ({ id: hora da mudança }). Diz o que falta subir e o que foi apagado
  const bytes = new TextEncoder(), cabe = (r) => bytes.encode(JSON.stringify(r)).length < 19000, // o servidor aceita até 20 mil bytes por mão
    sobeRev = () => { const v = db.cloud.rev || {}; return db.reviews.filter(r => emDe(r) !== v[r.id] && cabe(r)); };
  const partes = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
  let semRevisoes = false; // servidor sem a tabela: a revisão fica só no aparelho, como antes
  async function revisoes(meu, pull) {
    if (!OFICIAL || semRevisoes || !meu()) return false;
    let mudou = false;
    try {
      if (pull || !db.cloud.rev) mudou = await baixaRev(meu);
      if (!meu()) return mudou;
      const v = db.cloud.rev, sobe = sobeRev(), tem = new Set(db.reviews.map(r => r.id)), some = Object.keys(v).filter(id => !tem.has(id));
      for (const p of partes(sobe, 40)) { const l = p.map(r => { const { em, ...data } = r; return { id: r.id, mudou: emDe(r), data }; }), t = JSON.parse(JSON.stringify(l)); await sobeUmas(t, v); if (!meu()) return mudou; }
      for (const p of partes(some, 40)) { await cloud.revisoesApaga('me', p); if (!meu()) return mudou; for (const id of p) delete v[id]; }
      if (sobe.length || some.length || mudou) await save('cloud', ...(mudou ? ['reviews'] : []));
    } catch (e) { if (e.status !== 404) throw e; semRevisoes = true; }
    return mudou;
  }
  // Uma mão que o servidor recusa não segura as outras do mesmo envio: vão uma a uma, e só ela fica de fora
  async function sobeUmas(t, v) {
    try { await cloud.revisoesGrava('me', t); for (const x of t) v[x.id] = x.mudou; }
    catch (e) { if (e.status !== 400) throw e; if (t.length === 1) { revFalhou = true; return; } for (const x of t) await sobeUmas([x], v); }
  }
  async function baixaRev(meu) {
    const la = new Map((await cloud.revisoesIndice('me')).map(x => [x.id, Number(x.mudou) || 0])); if (!meu()) return false;
    const v = db.cloud.rev || {}, aqui = new Map(db.reviews.map(r => [r.id, r])), chegou = [];
    const quer = [...la].filter(([id, em]) => aqui.has(id) ? em > emDe(aqui.get(id)) : !v[id]).map(([id]) => id);
    for (const p of partes(quer, 40)) { chegou.push(...await cloud.revisoesLe('me', p)); if (!meu()) return false; }
    // o que outro aparelho apagou sai daqui também, se não mudou neste
    const antes = db.reviews.length; db.reviews = db.reviews.filter(r => !(v[r.id] && !la.has(r.id) && emDe(r) === v[r.id])); let mudou = db.reviews.length !== antes;
    for (const x of chegou) {
      const r = Backup.review({ ...x.data, id: x.id }), em = Number(x.mudou) || 0; if (!r) { la.delete(x.id); continue; } // de uma versão mais nova do app: fica no servidor
      r.em = em; const i = db.reviews.findIndex(y => y.id === r.id); if (i >= 0) { if (em > emDe(db.reviews[i])) { db.reviews[i] = r; mudou = true; } continue; }
      // a mesma mão errada nos dois aparelhos: fica uma só, a que mudou por último
      const k = r.fixed ? -1 : db.reviews.findIndex(y => !y.fixed && (y.sig || reviewSig(y.ex)) === r.sig);
      if (k >= 0 && emDe(db.reviews[k]) >= em) continue; if (k >= 0) db.reviews.splice(k, 1);
      db.reviews.push(r); mudou = true;
    }
    if (mudou) { db.reviews.sort((a, b) => a.ts - b.ts); tetoRevisao(); }
    db.cloud.rev = Object.fromEntries(la); return mudou;
  }

  // ---------- o perfil da conta: nome de usuário e foto (web/cadastro.js) ----------
  // db.profile.name continua sendo o nome que vai junto com o progresso para o Windows: acompanha o de usuário enquanto os dois forem iguais
  function poePerfil(p) {
    const a = db.profile || { createdAt: Date.now() }, segue = !a.name || a.name === 'Jogador' || a.name === a.usuario;
    const novo = { ...a, usuario: String(p.usuario).slice(0, 20), foto: /^[a-z0-9-]{1,20}$/.test(p.foto) ? p.foto : 'leke' }; if (segue) novo.name = novo.usuario;
    if (db.cloud.link) delete db.cloud.link.semPerfil;
    const mudou = a.usuario !== novo.usuario || a.foto !== novo.foto; db.profile = novo; return mudou;
  }
  let perfilLido = 0;
  async function perfil(meu) {
    if (!OFICIAL || !meu() || ((db.profile || {}).usuario && perfilLido > Date.now() - 60000)) return false;
    const p = await cloud.getPerfil('me'); if (!meu()) return false;
    perfilLido = Date.now();
    if (!p) { db.cloud.link.semPerfil = true; await save('cloud'); return false; }
    const mudou = poePerfil(p); await save('profile', 'cloud'); return mudou;
  }
  // O servidor já disse que esta conta não tem nome de usuário
  const faltaPerfil = () => { const l = db.cloud.link; return !!(l && l.refresh && l.semPerfil && !(db.profile || {}).usuario); };
  const perfilGrava = ({ usuario, foto, termos }) => guard(async () => {
    const l = db.cloud.link, id = l && l.userId; if (!l || !l.refresh) throw new Error('Entre na conta para mudar o nome de usuário.');
    const p = BUILD.previa ? { usuario, foto } : await cloud.putPerfil('me', { usuario, foto, termos });
    if (!db.cloud.link || db.cloud.link.userId !== id) throw new Error('Conta online não conectada.');
    poePerfil(p); await save('profile', 'cloud'); return {};
  });
  const usuarioLivre = (nome) => guard(async () => ({ livre: BUILD.previa || await cloud.usuarioLivre('me', nome) === true }));

  // ---------- entrar, sair e excluir (web/login.js) ----------
  const demo = (provider, email) => { novo = { userId: 'demo', email: email || 'voce@exemplo.com', name: '', provider, senha: provider === 'email', semPerfil: true, access: 'demo', refresh: 'demo', exp: Infinity }; };
  const loginVai = (provider, volta) => guard(() => cloud.oauthStart(provider, volta));
  const loginVolta = (code, verifier, provider) => guard(async () => { novo = null; await cloud.oauthFinish('novo', code, verifier, provider); return {}; });
  const loginCodigo = (email) => guard(async () => { if (!BUILD.previa) await cloud.sendCode(email); return {}; });
  const loginReenvia = (email) => guard(async () => { if (!BUILD.previa) await cloud.resend(email); return {}; });
  const loginConfere = (email, codigo) => guard(async () => { novo = null; if (BUILD.previa) demo('email', email); else await cloud.verifyCode('novo', email, codigo); return {}; });
  // E-mail com senha. Criar a conta manda um código, que confirma que o e-mail é da pessoa
  const loginCria = (email, senha) => guard(async () => { novo = null; if (BUILD.previa) return {}; const r = await cloud.signUp(email, senha); if (r.sessao) cloud.saveSession('novo', r.sessao, 'email'); return { entrou: !!r.sessao, jaTem: r.jaTem }; });
  // confirmar: a senha está certa, mas o e-mail ainda não foi confirmado com o código
  const loginSenha = (email, senha) => guard(async () => { novo = null; if (BUILD.previa) { demo('email', email); return {}; } try { await cloud.signIn('novo', email, senha); } catch (e) { if (e.codigo === 'email_not_confirmed' || /not confirmed/i.test(e.original || '')) return { confirmar: true }; throw e; } return {}; });
  const loginEsqueci = (email) => guard(async () => { if (!BUILD.previa) await cloud.sendCodeOld(email); return {}; });
  // Grava a senha de quem acabou de entrar com o código
  const loginNovaSenha = (senha) => guard(async () => { if (!novo) throw new Error('A entrada venceu. Peça outro código.'); if (!BUILD.previa) await cloud.setPassword('novo', senha); return {}; });
  // Troca a senha de quem está na conta. A senha atual é conferida com uma sessão nova, que passa a ser a deste aparelho:
  // ao trocar, o servidor encerra todas as outras
  const trocaSenha = (atual, senha) => guard(async () => {
    const l = db.cloud.link; if (!l || !l.refresh) throw new Error('Conta online não conectada.'); if (BUILD.previa) return {};
    try { await cloud.signIn('novo', l.email, atual); } catch (e) { throw e.status === 400 ? new Error('A senha atual não confere.') : e; }
    try { await cloud.setPassword('novo', senha); } catch (e) { await cloud.signOut('novo'); novo = null; throw e; }
    const { access, refresh, exp } = novo; novo = null;
    if (!db.cloud.link || db.cloud.link.userId !== l.userId) return {};
    Object.assign(db.cloud.link, { access, refresh, exp, senha: true }); await save('cloud'); return {};
  });
  // Quem entrou é outra pessoa? Então, antes de abrir os dados dela, pode ser preciso perguntar o que fazer com os daqui
  // sumiu: os dados abertos são de uma conta que já não existe no servidor
  const sumiu = () => dono() !== LOCAL && db.meta.sumiu === dono();
  const loginPergunta = () => (dono() === LOCAL || sumiu()) && temDados(db) ? { respostas: db.results.length, fases: Fases.quantas(), email: (novo || {}).email, ...(sumiu() ? { sumiu: true } : {}) } : null;
  const loginAbre = async (levar) => { const link = novo; if (!link) return false; novo = null; lido = 0; perfilLido = 0; const velha = sumiu() && link.userId !== dono(); if (velha && levar && db.profile) { delete db.profile.usuario; delete db.cloud.link; } return trocaConta(link.userId, { levar, link, some: velha && !levar }); };
  const loginDemo = (provider) => demo(provider);
  const entraTeste = () => trocaConta(LOCAL, { teste: true });
  const saiTeste = () => trocaConta(LOCAL);
  // Sair: guarda os dados da pessoa numa gaveta, até ela voltar, e encerra a sessão no servidor
  // some: os dados da pessoa saem deste aparelho também
  const sair = async (some = false) => {
    await semLembrete(); const l = db.cloud.link; if (!await trocaConta(LOCAL, { some })) return { ok: false, error: 'Não consegui sair neste aparelho. Libere espaço e tente de novo.' };
    if (!BUILD.previa && l && l.refresh) { novo = l; await Promise.race([cloud.signOut('novo'), new Promise(ok => setTimeout(ok, 4000))]); novo = null; }
    return { ok: true };
  };
  const excluir = () => guard(async () => {
    const { provider } = db.cloud.link || {};
    if (!BUILD.previa) { db.meta.excluindo = dono(); await save(); try { await cloud.deleteAccount('me'); } catch (e) { if (!e.rede) { delete db.meta.excluindo; await save(); } throw e; } }
    await semLembrete();
    if (!await trocaConta(LOCAL, { some: true })) throw new Error('A conta foi excluída do servidor, mas não consegui apagar os dados deste aparelho. Use Apagar tudo, em Ajustes.');
    return { provider };
  });
  const cloudDaily = (d) => guard(async () => { const l = db.cloud.link; if (BUILD.previa) return { skipped: true }; if (!l || !l.refresh || !l.group) return { skipped: true }; await cloud.submitDaily('me', { day: d.day, display: l.display || nome(), group: l.group, grade: d.grade, evLoss: Number.isFinite(d.evLoss) ? d.evLoss : null, ms: Number(d.ms) || 0 }); l.placar = `${d.day}|${l.group}|${l.display}`; await save('cloud'); return {}; });
  const cloudRanking = (day) => guard(async () => { const l = db.cloud.link; if (BUILD.previa) return { rows: [] }; if (!l || !l.refresh || !l.group) return { rows: null }; const rows = await cloud.ranking('me', day, l.group); return { rows: rows.map(r => ({ display: r.display, grade: r.grade, evLoss: r.ev_loss, ms: r.ms, me: r.me === true || (!!r.user_id && r.user_id === l.userId) })) }; });

  // ---------- o lembrete diário (web/lembrete.js) ----------
  // db.cloud.lembrete: { hora, visto }, o que está ligado neste aparelho para esta conta
  const lembrete = {
    get hora() { const l = db.cloud.lembrete; return l ? l.hora : null; }, get visto() { return (db.cloud.lembrete || {}).visto || 0; },
    chave: () => guard(async () => ({ chave: await cloud.rpc('me', 'lembrete_publica') })),
    liga: (aparelho, hora) => guard(async () => { const id = dono(); await cloud.rpc('me', 'lembrete_liga', { aparelho, a_hora: hora, o_fuso: Intl.DateTimeFormat().resolvedOptions().timeZone || '' }); if (dono() !== id) throw new Error('Conta online não conectada.'); db.cloud.lembrete = { hora, visto: Date.now() }; await save('cloud'); return {}; }),
    desliga: (aparelho) => guard(async () => { if (db.cloud.lembrete) { delete db.cloud.lembrete; await save('cloud'); } if (aparelho) await cloud.rpc('me', 'lembrete_desliga', { aparelho }); return {}; }),
  };
  const semLembrete = () => db.cloud.lembrete ? Promise.race([Lembrete.desliga().catch(() => {}), new Promise(ok => setTimeout(ok, 3000))]) : null; // quem saiu não recebe mais neste aparelho

  // ---------- amigos e ranking (web/amigos.js) ----------
  // A última resposta fica em db.cloud.amigos, para a lista abrir sem internet
  const amigos = () => guard(async () => { if (BUILD.previa) return {}; const id = dono(), d = await cloud.rpc('me', 'meus_amigos'); if (dono() !== id) throw new Error('Conta online não conectada.'); db.cloud.amigos = d; await save('cloud'); return {}; });
  const amizade = (nome, body) => guard(async () => ({ r: BUILD.previa ? Amigos.demo.faz(nome, body) : await cloud.rpc('me', nome, body) }));
  // Meus números no ranking: só vão quando mudaram, ou quando o servidor tem outros (de um aparelho atrasado)
  const rankingManda = (meus) => guard(async () => {
    const id = dono(), la = ((db.cloud.amigos || {}).amigos || []).find(p => p.eu), igual = (x) => !!x && Object.keys(meus).every(k => Progresso.igual(x[k] ?? null, meus[k]));
    if (!(db.cloud.link || {}).refresh || (igual(db.cloud.ranking) && (!la || igual(la)))) return {};
    await cloud.putRanking('me', meus); if (dono() !== id) return {};
    db.cloud.ranking = clone(meus); if (la) Object.assign(la, clone(meus)); await save('cloud'); return {};
  });

  return { init, refresh, onOther, get db() { return db; }, get memoryOnly() { return memoryOnly; }, get falhou() { return falhou; }, setProfile, nome, setSettings, addResult, resetResults, wipe, reviewAdd, reviewUpdate, handsSave, handsDelete, backupText, olhaBackup, restoreText,
    cloudStatus, falta, cloudConfig, cloudSignIn, cloudSignOut, cloudProfile, cloudSync, cloudDaily, cloudRanking, amigos, amizade, rankingManda, lembrete,
    faltaPerfil, perfilGrava, usuarioLivre, loginCria, loginSenha, loginEsqueci, loginNovaSenha, trocaSenha,
    loginVai, loginVolta, loginCodigo, loginReenvia, loginConfere, loginPergunta, loginAbre, loginDemo, entraTeste, saiTeste, sair, excluir, doAparelho, trazDoAparelho, get ligado() { return !!OFICIAL || BUILD.previa; } };
})();
