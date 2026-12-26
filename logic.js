// Regras do app sem tela: próximo passo, trilha, níveis e rotina (as mesmas do app de Windows).
const Logic = (() => {
  const X = Exercises, OB = Onboarding;
  // SO: o app só com torneio (formatos.js). O que foi jogado no cash continua guardado e conta como progresso do treino,
  // mas nada do que o app propõe agora vem de lá.
  const SO = Engine.SO_TORNEIO, ligado = (x) => Engine.FORMATS_ON.includes(x.format);
  const doFormato = (f) => SO ? '' : f; // filtro das contas de progresso: com um formato só, juntam os dois
  const rotulo = (f, resto = '') => SO ? resto : X.FORMATS[f] + (resto ? ' · ' + resto : ''); // sem escolha, o formato não aparece
  const S = () => App.set();
  const R = () => App.results();
  const todayKey = () => Stats.dayKey(Date.now());
  const fmtPct = (x) => x === null || x === undefined ? '—' : Math.round(x * 100) + '%';
  const accClass = (x) => x === null || x === undefined ? '' : x >= 0.75 ? 'good' : x >= 0.55 ? 'meh' : 'badc';
  const num = (x, d = 1) => (Math.round(x * 10 ** d) / 10 ** d).toLocaleString('pt-BR', { maximumFractionDigits: d });
  const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const modName = (m) => m === 'mix' ? 'Treino misto' : X.MODULES[m] ? X.MODULES[m].name : m;
  const subName = (s) => X.SUBTYPE_LABEL[s] || (X.MODULES[s] || {}).name || s || '—';
  const START = { beginner: 1, inter: 2, adv: 3 };
  // O quiz da primeira vez dá um nível de partida (1 a 3) a cada tema, e cada treino começa no nível do seu tema. Ele fica junto
  // das aulas vistas ("q:contas:b" = contas no nível 2) porque essa lista já vai para a conta e para o backup
  const TEMAS = { contas: ['potodds', 'spr', 'ev'], pre: ['preflop', 'abrir', 'acao'], pos: ['postflop', 'mao'], ler: ['leitura'] };
  const TEMA_DE = Object.fromEntries(Object.entries(TEMAS).flatMap(([t, l]) => l.map(m => [m, t])));
  const marcaBase = (t, n) => `q:${t}:${'abc'[n - 1]}`;
  function base() {
    const v = S().intros || {}, o = {};
    for (const t of Object.keys(TEMAS)) for (const n of [1, 2, 3]) if (v[marcaBase(t, n)]) o[t] = n;
    return Object.keys(o).length ? o : null;
  }
  // As aulas vistas sem as marcas do quiz, ou só com elas
  const soBase = (v, sim = true) => Object.fromEntries(Object.entries(v || {}).filter(([k]) => k.startsWith('q:') === sim));
  const startLevel = (m) => { const b = TEMA_DE[m] && base(); return (b && b[TEMA_DE[m]]) || START[S().level] || 2; };
  // A Jornada não muda com o quiz: quem o fez joga as mesmas fases, na mesma dificuldade, de quem começa do zero
  const nivelJornada = () => base() ? 1 : startLevel();
  // Mão de fase mais fácil que o seu nível não mexe na ficha (a sessão dela começa com "fase0-")
  const levels = () => {
    const l = R().filter(r => !String(r.session).startsWith('fase0-')), junta = SO ? 'tournament' : null, b = base();
    if (!b) return Stats.levels(l, startLevel(), junta);
    return Object.assign({}, ...[1, 2, 3].map(n => Stats.levels(l.filter(r => startLevel(r.module) === n), n, junta)));
  };
  const levelOf = (m, f) => Stats.levelOf(levels(), m, f, startLevel(m));
  const TRACK = ['potodds', 'preflop', 'abrir', 'postflop', 'leitura', 'spr', 'ev', 'acao', 'mao'];
  // A trilha do Treinar: com o quiz feito, os temas em que a pessoa sabe menos vêm primeiro
  const trilha = () => { const b = base(); return b ? TRACK.slice().sort((x, y) => startLevel(x) - startLevel(y)) : TRACK; };
  const todayCount = () => { const k = todayKey(); return R().filter(r => Stats.dayKey(r.ts) === k).length; };
  // A folga da semana pode já estar valendo: quem faltou só ontem continua com os seus dias, e não com um 0 na chama
  function streak() {
    const st = Stats.trainStreak(R()); if (st.cur) return st;
    const h = Stats.trainStreak([...R(), { ts: Date.now() }]);
    return h.cur > 1 ? { cur: h.cur - 1, best: st.best, freeze: true, pend: true } : st;
  }
  const ladder = () => Stats.dailyLadder(R(), todayKey(), X.DAILY_STEPS);

  // O maior intervalo é de 35 dias. Data além disso é de um relógio que esteve adiantado: a mão vale para hoje
  const isDue = (r) => !r.fixed && (r.due == null || r.due <= new Date().setHours(23, 59, 59, 999) || r.due > Date.now() + 36 * 86400000);
  const dueReviews = () => Api.db.reviews.filter(r => ligado(r.ex) && isDue(r)).sort((a, b) => (a.due || a.ts) - (b.due || b.ts));
  const laterReviews = () => Api.db.reviews.filter(r => ligado(r.ex) && !r.fixed && !isDue(r));
  function dueTxt(ts) { const d = Math.round((new Date(ts).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000); return d <= 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`; }

  // Números de um treino no formato escolhido
  function moduleInfo(id, fmt, lv) {
    const list = Stats.answered(Stats.filter(Stats.training(R()), id === 'mix' ? '' : id, doFormato(fmt)));
    const last = list.slice(-20); // a mesma janela que a trilha usa para o "70%"
    return { id, n: list.length, acc: Stats.acc(last), level: id === 'mix' ? 0 : Stats.levelOf(lv || levels(), id, fmt, startLevel(id)), done: id !== 'mix' && list.length >= 20 && Stats.acc(last) >= 0.7 };
  }
  function track(fmt) {
    const b = base(); if (!b && S().level === 'adv') return null;
    // o tema em que a pessoa já chegou no avançado fica fora da trilha
    const lv = levels(), steps = trilha().filter(m => !b || startLevel(m) < 3).map(m => ({ m, ...moduleInfo(m, fmt, lv) })), next = steps.find(s => !s.done);
    return next ? { steps, next: next.m } : null;
  }

  // ---------- rotina ----------
  const ctx = () => ({ results: R(), dailyDone: ladder().done, reviewOpen: dueReviews().length });
  // avança o dia da rotina quando preciso; devolve true quando o dia acabou de ser concluído
  function tick() {
    const plan = Api.db.settings.plan; if (!plan) return false;
    const hoje = todayKey(); let mudou = false;
    // o relógio esteve adiantado e voltou: o dia "do futuro" vira hoje, senão a rotina ficaria parada até lá
    if (plan.doneOn > hoje) { plan.doneOn = hoje; mudou = true; }
    if (plan.dayDate > hoje || plan.dayStart > Date.now()) { plan.dayDate = hoje; plan.dayStart = new Date().setHours(0, 0, 0, 0); mudou = true; }
    const was = plan.doneOn;
    mudou = OB.tick(plan, hoje, ctx()) || mudou;
    if (leve() && !plan.doneOn) for (const t of plan.days[plan.day]) if (t.n > 10) { t.n = 10; mudou = true; OB.tick(plan, hoje, ctx()); }
    if (mudou) Api.setSettings({ plan });
    return !was && !!plan.doneOn;
  }
  const routine = () => Api.db.settings.plan || null;
  // Trocar a meta diária refaz o tamanho dos treinos que faltam, na mesma divisão de quem montou a rotina (60% e 40%)
  function meta(v) {
    const plan = routine();
    if (plan) {
      for (let d = plan.day + (plan.doneOn ? 1 : 0); d < plan.days.length; d++) {
        const ts = plan.days[d].filter(t => t.n && !t.repeat), g = Math.max(5, Math.round(v * 0.6));
        ts.forEach((t, i) => { t.n = ts.length === 1 ? v : i ? Math.max(5, v - g) : g; });
        plan.days[d].filter(t => t.repeat).forEach(t => { t.n = Math.max(10, Math.round(v / 2)); });
      }
      plan.goal = v;
    }
    Api.setSettings({ dailyGoal: v, ...(plan ? { plan } : {}) }); tick(); Conta.later();
  }
  // Marca como feita a tarefa de ler ou de revisar, venha a pessoa de onde vier
  const pendente = (kind, topic) => { const p = routine(); return p && !p.doneOn ? p.days[p.day].findIndex((t, i) => t.kind === kind && (!topic || t.topic === topic) && !p.read[i]) : -1; };
  function marca(kind, topic) { const p = routine(), i = pendente(kind, topic); if (i < 0) return false; p.read[i] = true; Api.setSettings({ plan: p }); return true; }
  // A tarefa de ler vira a aula curta do mesmo assunto (licoes.js), que se faz tocando. O texto inteiro continua no Aprender
  const AULA_DE = { regras: 'comojoga', mesa: 'comojoga', 'g-potodds': 'potodds', 'g-preflop': 'preflop', 'g-postflop': 'postflop', 'g-leitura': 'leitura', 'g-ev': 'ev', 'g-acao': 'acao', 'g-mao': 'mao', 'g-abrir': 'abrir', 'g-spr': 'spr' };
  const aulaNome = (id) => id === 'comojoga' ? 'Como se joga' : modName(id);
  // Terminou a aula, venha de onde vier: as tarefas de hoje sobre ela ficam feitas ("regras" e "mesa" são a mesma aula)
  function aulaFeita(id) { const p = routine(); if (!p || p.doneOn) return false; let foi = false; p.days[p.day].forEach((t, i) => { if (t.kind === 'learn' && AULA_DE[t.topic] === id && !p.read[i]) p.read[i] = foi = true; }); if (foi) Api.setSettings({ plan: p }); return foi; }
  // Um plano novo não pede duas vezes a mesma aula, nem uma que a pessoa já fez
  function enxuga(plan, vistas = S().intros || {}) { const ja = new Set(); plan.days = plan.days.map(d => { const x = d.filter(t => { const a = t.kind === 'learn' && AULA_DE[t.topic]; if (!a) return true; if (ja.has(a) || Intros.seen(vistas, a, 'tournament')) return false; ja.add(a); return true; }); return x.length ? x : d; }); return plan; }
  // A semana sempre tem 7 dias: depois do plano montado, os dias de manutenção aparecem como vão ser
  const semana = (plan, de) => Array.from({ length: 7 }, (_, i) => plan.days[de + i] || OB.maintenanceDay(plan, de + i));

  // ---------- quem volta depois de uns dias ----------
  // revisar também é treinar: quem só refez os erros não está parado
  const parado = () => Stats.daysAway([...Stats.training(R()), ...(S().lastReview ? [{ ts: S().lastReview }] : [])]);
  const leve = () => (S().volta || {}).dia === todayKey();
  const teto = () => leve() ? 5 : 10; // mãos por revisão
  // 3 dias ou mais sem treinar: hoje é o dia da volta, com menos mãos. Fica gravado porque a primeira resposta zera a conta
  function volta() {
    const v = S().volta || {}, d = parado(), hoje = todayKey();
    if (d === null || d < 3 || v.dia === hoje) return;
    const x = new Date(); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - d);
    const mesma = v.dia > Stats.dayKey(x.getTime()); // já foi recebido e ainda não treinou: não repete a saudação
    Api.setSettings({ volta: { dia: hoje, vista: mesma && !!v.vista, fala: mesma ? v.fala || 0 : ((v.fala === undefined ? -1 : v.fala) + 1) % 3 } });
  }
  const temaDeAmanha = (dia) => { const d = new Date(dia + 'T12:00:00'); d.setDate(d.getDate() + 1); return X.dailyTheme(Stats.dayKey(d.getTime())); };
  const PIC_OF = { learn: 'aula', terms: 'termos', review: 'review', hands: 'hands', daily: 'daily', weak: 'nota' };
  const topicTitle = (id) => { const t = (Tutorial.TOPICS.find(t => t.id === id) || { title: id }).title; return typeof Simples === 'undefined' ? t : Simples.nomes(t); };
  function taskLabel(t) {
    const pic = PIC_OF[t.kind] || t.module;
    switch (t.kind) {
      case 'learn': if (AULA_DE[t.topic]) return { pic: AULA_DE[t.topic], t: `Aula: ${aulaNome(AULA_DE[t.topic])}`, d: 'Curta, para fazer tocando', go: 'Começar' };
        return { pic: TOPIC_PIC[t.topic] || pic, t: `Ler: ${topicTitle(t.topic)}`, d: 'Leitura rápida', go: 'Ler agora' };
      case 'terms': return { pic, t: `${t.terms.length > 1 ? 'Termos' : 'Termo'}: ${t.terms.map(id => OB.termById[id].name).join(' e ')}`, d: 'No glossário, com exemplo', go: 'Ler agora' };
      case 'train': return { pic, t: t.module === 'mix' ? 'Treino misto' : `Treinar ${modName(t.module)}`, d: t.repeat ? `Mais ${t.n} decisões para chegar a 70%` : `${t.n} decisões`, go: 'Jogar' };
      case 'weak': return { pic, t: 'Seu ponto fraco', d: `${t.n} decisões onde você mais erra`, go: 'Jogar' };
      case 'daily': return { pic, t: 'Desafio do dia', d: '5 mãos, cada uma mais difícil. Errou, acabou', go: 'Jogar' };
      case 'review': return { pic, t: 'Revisar os erros', d: 'Refazer as mãos que você errou', go: 'Revisar' };
      case 'hands': return { pic, t: 'Analisar seu histórico', d: 'Um arquivo do site em que você joga', go: 'Abrir' };
      default: return { pic: 'mix', t: t.kind, d: '', go: 'Abrir' };
    }
  }
  const TOPIC_PIC = { regras: 'regras', termos: 'termos', mesa: 'mesa', potodds: 'potodds', preflop: 'preflop', postflop: 'postflop', ev: 'ev', icm: 'icm', acao: 'acao', nota: 'nota', variancia: 'variancia', 'g-potodds': 'potodds', 'g-preflop': 'preflop', 'g-postflop': 'postflop', 'g-leitura': 'leitura', 'g-ev': 'ev', 'g-acao': 'acao', 'g-mao': 'mao', 'g-abrir': 'abrir', 'g-spr': 'spr', 'g-desafio': 'daily', 'g-niveis': 'nota', 'g-hist': 'hands', 'g-range': 'ranges', 'g-revisao': 'review', 'g-evolucao': 'variancia' };
  function todayTasks() {
    const plan = routine(); if (!plan) return [];
    const c = ctx();
    return plan.days[plan.day].map((t, i) => ({ t, i, L: taskLabel(t), pr: OB.taskProgress(plan, t, i, c) }));
  }

  // ---------- o próximo passo (o botão dourado do Treinar) ----------
  function nextAction(fmt) {
    const plan = routine();
    if (plan && !plan.doneOn) {
      const tasks = todayTasks(), k = tasks.find(x => !x.pr.done);
      if (k) return { kind: 'task', i: k.i, module: k.t.module, pic: k.L.pic, title: k.L.t, go: k.L.go, why: `Rotina de hoje, tarefa ${k.i + 1} de ${tasks.length}${k.pr.total ? ` · ${k.pr.cur}/${k.pr.total}` : ''}` };
    }
    const due = dueReviews().length;
    const rev = { kind: 'review', pic: 'review', title: `Revisar ${pl(Math.min(teto(), due), 'mão', 'mãos')}` };
    if (leve() && due) return { ...rev, why: 'Um começo leve para retomar o ritmo' };
    // Parado no portão da Jornada: o treino que está mais perto da ficha pedida
    const b = Fases.barrado();
    if (b) { const x = b.faltam[0]; return { kind: 'train', module: x.m, pic: x.m, title: modName(x.m), why: `Portão da Jornada: leve à ficha nível ${b.nivel}. ${b.faltam.length === 1 ? 'Só falta este' : `Faltam ${b.faltam.length} treinos`}` }; }
    const tr = track(fmt);
    if (tr) { const st = tr.steps.find(x => x.m === tr.next); return { kind: 'train', module: tr.next, pic: tr.next, title: modName(tr.next), why: `Passo ${tr.steps.indexOf(st) + 1} de ${tr.steps.length} da trilha${st.n ? ` · ${st.n >= 20 ? `${fmtPct(st.acc)} de acerto, falta chegar a 70%` : `${st.n}/20 decisões`}` : ''}` }; }
    if (due >= 5) return { ...rev, why: `${due} mãos erradas esperando` };
    const w = Stats.weakSpots(Stats.filter(Stats.training(R()), '', fmt)).find(x => x.acc < 0.75); // só do formato escolhido
    if (w) return { kind: 'weak', weak: w, module: w.module, pic: w.module, title: subName(w.subtype), why: `Seu ponto mais fraco: ${fmtPct(w.acc)} de acerto em ${w.n} mãos` };
    if (due) return { ...rev, why: 'Erros esperando na revisão' };
    return { kind: 'train', module: 'mix', pic: 'mix', title: 'Treino misto', why: 'Um pouco de cada treino, sorteado' };
  }
  // ---------- o botão "Hoje": uma fase, o desafio do dia e os erros para rever ----------
  const HOJE_PORTAO = 10; // parado no portão, no lugar da fase vão tantas mãos do treino que falta
  // Venceu uma fase hoje? Sai das respostas (sessão "fase-12-abc"), que chegam a todos os aparelhos da conta
  function faseHoje() {
    const k = todayKey(), g = new Map();
    for (const r of R()) { const m = r.ts > Date.now() - 2 * 86400000 && /^fase0?-(\d+)-(.+)$/.exec(String(r.session)); if (!m || Stats.dayKey(r.ts) !== k) continue; const id = m[1] + '-' + m[2], x = g.get(id) || { n: Number(m[1]), jogou: 0, errou: 0 }; x.jogou++; if (!r.correct) x.errou++; g.set(id, x); }
    return [...g.values()].some(x => x.n >= 1 && x.n <= Fases.MAX && x.errou < Fases.VIDAS && x.jogou >= Fases.fase(x.n).maos);
  }
  function hoje() {
    const k = todayKey(), b = Fases.barrado(), n = Fases.atual(), due = dueReviews().length, rev = S().revDia === k, q = Math.min(teto(), due);
    const treinou = b ? R().filter(r => Stats.dayKey(r.ts) === k && !/^fase/.test(String(r.session)) && !r.daily && b.faltam.some(x => x.m === r.module)).length : 0;
    const ok = faseHoje() || treinou >= HOJE_PORTAO, f = Fases.fase(n);
    return [
      b && !ok ? { id: 'portao', pic: b.faltam[0].m, t: modName(b.faltam[0].m), curto: 'treino', d: `${HOJE_PORTAO} mãos para a ficha do portão` } : { id: 'fase', pic: ok ? 'mix' : f.m, t: ok ? 'Uma fase da Jornada' : `Fase ${n}`, d: `Jornada, ${modName(f.m)}`, ok },
      { id: 'daily', pic: 'daily', t: 'Desafio do dia', curto: 'desafio do dia', d: `Até ${X.DAILY_STEPS} mãos, as mesmas para todos`, ok: ladder().done },
      { id: 'review', pic: 'review', t: 'Rever os erros', curto: 'rever os erros', d: due ? pl(q, 'mão', 'mãos') : 'Nada para rever agora', ok: rev, vazio: !rev && !due },
    ];
  }
  // Ponto fraco: o tipo de mão com pior acerto; sem amostra por tipo, o treino com pior acerto
  function weakest(fmt) {
    const w = Stats.weakSpots(Stats.filter(R(), '', fmt)).find(x => x.acc < 0.8); if (w) return w;
    const tr = track(fmt); if (tr) return { module: tr.next, format: fmt };
    let worst = null;
    for (const m of TRACK) { const l = Stats.filter(R(), m, fmt).slice(-30); if (l.length < 10) continue; const acc = Stats.acc(l); if (!worst || acc < worst.acc) worst = { module: m, format: fmt, acc }; }
    return worst && worst.acc < 0.8 ? worst : null;
  }

  // ---------- recordes da pessoa: os últimos 7 dias contra a sua melhor semana ----------
  function recordes(list) {
    const l = Stats.answered(list), dia = (ts) => new Date(ts).setHours(12, 0, 0, 0), dias = new Map();
    let seq = 0, maior = 0;
    for (const r of l) { const d = dia(r.ts), x = dias.get(d) || { n: 0, ok: 0 }; x.n++; if (r.correct) x.ok++; dias.set(d, x); seq = r.correct ? seq + 1 : 0; maior = Math.max(maior, seq); }
    const janela = (fim) => { let n = 0, ok = 0; for (let i = 0; i < 7; i++) { const d = new Date(fim); d.setDate(d.getDate() - i); const x = dias.get(d.getTime()); if (x) { n += x.n; ok += x.ok; } } return { n, acc: n >= 30 ? ok / n : null }; };
    const agora = janela(dia(Date.now())); let n = agora.n, acc = agora.acc;
    for (const d of dias.keys()) { const j = janela(d); n = Math.max(n, j.n); if (j.acc !== null) acc = Math.max(acc || 0, j.acc); }
    return { agora, melhor: { n, acc }, seguidos: maior };
  }

  // Treino dirigido: só as posições e os stacks que existem em cada tipo de mão (o motor trocaria os outros sem avisar)
  const POS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], STK = [5, 8, 10, 12, 15, 20, 25, 30, 40];
  const SEM_POS = { rfi: ['BB'], mtt_open: ['BB'], nash_push: ['BB'], nash_call: ['UTG', 'HJ', 'CO', 'BTN', 'SB'], pre_vs_open: ['UTG'], vs_3bet: ['BB'] };
  const STK_DE = { mtt_open: [20, 40], nash_push: [5, 20], nash_icm: [5, 20], nash_call: [5, 20], pre_vs_open: [12, 25], vs_3bet: [25, 40] };
  const drillPos = (s) => POS.filter(p => !(SEM_POS[s] || []).includes(p)), drillStk = (s) => STK.filter(v => v >= (STK_DE[s] || [0])[0] && v <= (STK_DE[s] || [0, 99])[1]);

  return { X, OB, SO, ligado, rotulo, todayKey, fmtPct, accClass, num, pl, modName, subName, TEMAS, base, soBase, marcaBase, startLevel, nivelJornada, levels, levelOf, TRACK, trilha, todayCount, streak, volta, leve, teto, parado, meta, pendente, marca, AULA_DE, aulaNome, aulaFeita, enxuga, semana, temaDeAmanha, recordes, ladder, isDue, dueReviews, laterReviews, dueTxt, moduleInfo, track, tick, routine, taskLabel, todayTasks, hoje, HOJE_PORTAO, nextAction, weakest, topicTitle, TOPIC_PIC, drillPos, drillStk };
})();
