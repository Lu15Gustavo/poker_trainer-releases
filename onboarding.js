// Primeiro uso (v0.14): quiz de perfil, glossário de termos e rotina de estudos.
// Sem acesso à interface: o app.js desenha as telas e este módulo só guarda as perguntas,
// calcula o perfil e monta/avança a rotina. Funciona no Node para os testes.
const Onboarding = (() => {
  // só torneio (app de celular, web/formatos.js): sem a pergunta do formato e com exemplos de torneio
  const SO = ((typeof Engine !== 'undefined') ? Engine : require('./engine.js')).SO_TORNEIO;
  // ---------- glossário: o que cada termo quer dizer, em palavras simples e com exemplo ----------
  // topic = tópico do Aprender que aprofunda; tourn = só aparece para quem joga torneio
  const TERMS = [
    { id: 'blinds', name: 'Blinds e BB', topic: 'mesa',
      simple: 'Apostas obrigatórias que dois jogadores põem antes das cartas: o small blind (SB) e o big blind (BB). O app mede tudo em BB, para valer em qualquer limite.',
      example: SO ? 'Com blinds 500/1.000, 1 BB = 1.000 fichas. Quem tem 30.000 fichas tem 30 BB.' : 'Num jogo de 1/2, 1 BB = 2 fichas. Quem tem 200 fichas tem 100 BB.' },
    { id: 'posicao', name: 'Posição', topic: 'mesa',
      simple: 'Onde você senta em relação ao botão do dealer (D). Quem fala por último vê o que os outros fizeram antes de decidir, e isso é uma vantagem enorme.',
      example: 'No botão (BTN) você fala por último depois do flop. No UTG você é o primeiro a falar antes do flop, sem saber nada dos outros.' },
    { id: 'range', name: 'Range', topic: 'preflop',
      simple: 'O conjunto de todas as mãos que um jogador pode ter numa situação. Ninguém sabe a mão exata do outro, então pensamos em todas as possíveis.',
      example: 'Quem abre do UTG numa mesa cheia costuma ter pares altos, AK, AQ, KQ do mesmo naipe… e quase nunca 7-2.' },
    { id: 'outs', name: 'Outs', topic: 'potodds',
      simple: 'As cartas que ainda podem sair e transformam a sua mão na vencedora.',
      example: 'Você tem A♥ K♥ e o flop tem duas copas. Restam 9 copas no baralho: 9 outs para o flush.' },
    { id: 'equity', name: 'Equity', topic: 'postflop',
      simple: 'A sua chance de ganhar o pote se as cartas forem abertas até o fim. É a "sua parte" do pote.',
      example: 'AA contra KK tem cerca de 80% de equity: em 10 vezes, ganha umas 8.' },
    { id: 'potodds', name: 'Pot odds', topic: 'potodds',
      simple: 'O preço de pagar uma aposta: quanto você coloca comparado com o pote que pode ganhar. Diz quantas vezes você precisa ganhar para o call se pagar.',
      example: 'Pagar 10 para disputar um pote final de 40 = 10 ÷ 40 = 25%. Vale a pena se você ganha mais de 1 em cada 4 vezes.' },
    { id: 'ev', name: 'EV (valor esperado)', topic: 'ev',
      simple: 'Quanto uma jogada ganha ou perde em média, se você repetir a mesma situação muitas vezes. EV positivo = lucro a longo prazo.',
      example: 'Uma moeda que paga 3 na cara e cobra 1 na coroa: EV = ½ × 3 − ½ × 1 = +1 por jogada. Você perde às vezes, mas ganha no total.' },
    { id: 'spr', name: 'SPR', topic: 'g-spr',
      simple: 'Stack-to-pot ratio: o stack que sobra dividido pelo pote no flop. Diz quanto espaço ainda há para apostar e com que mãos vale colocar tudo.',
      example: 'Pote de 10 BB no flop e 40 BB no stack: SPR 4. Com SPR baixo, top pair já vale o all-in; com SPR 15, não.' },
    { id: 'cbet', name: 'C-bet', topic: 'postflop',
      simple: 'Aposta de continuação: quem deu o último raise antes do flop aposta de novo no flop, acertando ou não.',
      example: 'Você abriu do botão, o BB pagou e deu check no flop K-7-2. Apostar agora é c-bet.' },
    { id: '3bet', name: '3-bet', topic: 'acao',
      simple: 'O re-aumento antes do flop: alguém abriu com raise e você aumenta de novo. (O BB é a 1ª aposta, o open é a 2ª, o re-aumento é a 3ª.) Aumentar mais uma vez, por cima do 3-bet, é o 4-bet.',
      example: 'O CO abre para 2,3 BB e você, no botão, aumenta para 7 BB: isso é 3-bet.' },
    { id: 'foldeq', name: 'Fold equity', topic: 'ev',
      simple: 'O que você ganha porque o adversário desiste. Uma aposta pode lucrar mesmo com mão ruim se ele largar a dele vezes suficientes.',
      example: 'Apostar 5 num pote de 10 lucra se o vilão desistir mais de 1 em cada 3 vezes (5 ÷ 15 = 33%).' },
    { id: 'mdf', name: 'MDF', topic: 'ev',
      simple: 'Frequência mínima de defesa: quanto do seu range você precisa continuar (pagar ou aumentar) para o adversário não lucrar blefando com qualquer coisa.',
      example: 'Contra uma aposta do tamanho do pote, continue com pelo menos metade das suas mãos (MDF = 50%).' },
    { id: 'pushfold', name: 'Push/fold', topic: 'preflop', tourn: true,
      simple: 'Com poucas fichas no torneio (até uns 15–20 BB), as únicas jogadas são all-in (push) ou desistir (fold). Existem tabelas com o range certo de cada posição.',
      example: 'Com 8 BB no botão e todos desistindo até você, A-4 de naipes diferentes já é all-in.' },
    { id: 'icm', name: 'ICM', topic: 'icm', tourn: true,
      simple: 'Modelo que converte fichas de torneio em dinheiro. Perto da premiação, perder fichas dói mais do que ganhar ajuda.',
      example: 'Na bolha, dobrar de 10 mil para 20 mil fichas não dobra o seu prêmio esperado, mas cair zera tudo. Por isso se paga menos all-ins.' },
    // extra: só no glossário. Não entram no quiz nem na rotina
    { id: 'vilao', name: 'Vilão', extra: true, simple: 'O adversário contra quem você está jogando a mão.', example: 'Você abre e o BB paga: o BB é o vilão.' },
    { id: 'board', name: 'Board (mesa)', extra: true, simple: 'As cartas abertas no meio da mesa, que valem para todos.', example: 'No flop o board tem três cartas; no turn, quatro; no river, cinco.' },
    { id: 'draw', name: 'Draw', extra: true, simple: 'Mão que ainda precisa de uma carta para se completar.', example: 'Quatro cartas de copas esperando a quinta: um draw de flush, com 9 outs.' },
    { id: 'gutshot', name: 'Gutshot', extra: true, simple: 'Sequência que só se completa com uma carta no meio.', example: 'Você tem 9-8 e o flop é J-7-2: só um 10 completa. São 4 outs.' },
    { id: 'kicker', name: 'Kicker', extra: true, simple: 'A carta que desempata mãos iguais.', example: 'Num flop com Ás, AK ganha de AQ: o par é o mesmo, e o Rei desempata.' },
    { id: 'stack', name: 'Stack', extra: true, simple: 'As fichas que um jogador tem na mesa.', example: 'Quem tem 40 BB tem um stack de 40 big blinds.' },
    { id: 'limp', name: 'Limp', extra: true, simple: 'Entrar na mão pagando só o big blind, sem aumentar.', example: 'O primeiro a falar paga 1 BB em vez de abrir com raise: isso é um limp.' },
  ];
  const termById = Object.fromEntries(TERMS.map(t => [t.id, t]));
  const termsFor = (formats) => TERMS.filter(t => !t.extra && (!t.tourn || SO || formats !== 'cash'));

  // ---------- perguntas ----------
  const EXPERIENCE = [
    { v: 'zero', title: 'Nunca joguei', desc: 'Sei pouco ou só as regras' },
    { v: 'casual', title: 'Jogo por diversão', desc: 'Com amigos ou online, sem estudar' },
    { v: 'regular', title: 'Jogo com frequência', desc: 'Já estudei um pouco' },
    { v: 'serious', title: 'Jogo sério', desc: 'Estudo, uso ranges e calculo EV' },
  ];
  const FORMATS = [
    { v: 'cash', title: 'Cash game', desc: 'Mesas a dinheiro, 100 BB' },
    { v: 'tournament', title: 'Torneio', desc: 'Push/fold, ICM e bounty' },
    { v: 'both', title: 'Os dois', desc: 'Treino nos dois formatos' },
  ];
  const FOCUS = [
    { v: 'basics', title: 'Entender as contas', desc: 'Pot odds, equity e EV' },
    { v: 'preflop', title: 'Saber que mãos jogar', desc: 'Ranges antes do flop' },
    { v: 'postflop', title: 'Jogar depois do flop', desc: 'Pagar, desistir, apostar' },
    SO ? { v: 'tourn', title: 'Jogar a reta final', desc: 'Stack curto, push/fold e ICM' } : { v: 'tourn', title: 'Ir mais longe em torneios', desc: 'Push/fold e ICM' },
    { v: 'leaks', title: 'Achar meus erros', desc: 'Pontos fracos e histórico' },
  ];
  const TIME = [
    { v: 15, title: '10 minutos', desc: 'Cerca de 15 decisões por dia' },
    { v: 30, title: '20 minutos', desc: 'Cerca de 30 decisões por dia' },
    { v: 50, title: '40 minutos', desc: 'Cerca de 50 decisões por dia' },
  ];
  // Teste rápido: três perguntas que mostram se a pessoa já faz as contas básicas.
  const QUIZ = [
    { id: 'q-potodds', q: 'O pote tem 10 BB e o vilão aposta 5 BB. Quanto você precisa ganhar, no mínimo, para pagar valer a pena?',
      options: [['20%', false], ['25%', true], ['33%', false], ['50%', false]],
      why: 'Se pagar, o pote final é 10 + 5 + 5 = 20. Você paga 5 para disputar 20: 5 ÷ 20 = 25%, ou seja, ganhar 1 em cada 4 vezes.' },
    { id: 'q-outs', q: 'No flop você tem um flush draw (9 outs). Qual a chance de completar já no turn?',
      options: [['Uns 10%', false], ['Uns 20%', true], ['Uns 35%', false], ['Uns 50%', false]],
      why: 'Faltam 47 cartas que você não vê, e 9 servem: 9 ÷ 47 ≈ 19%. Atalho: outs × 2 para uma carta (9 × 2 = 18%).' },
    { id: 'q-pos', q: 'Todos desistiram até você. De qual posição você deve entrar com MAIS mãos?',
      options: [['UTG (primeiro a falar)', false], ['Botão (BTN)', true], ['Tanto faz', false]],
      why: 'No botão só faltam os blinds para falar e você joga o resto da mão em posição. Do UTG ainda há a mesa inteira atrás de você.' },
  ];
  const STEPS = ['exp', 'formats', 'terms', 'quiz', 'focus', 'time'].filter(s => !SO || s !== 'formats');
  // Quem nunca jogou pula a lista de termos e o teste de contas (não há o que medir ainda).
  const stepsFor = (a = {}) => a.exp === 'zero' ? STEPS.filter(s => s !== 'terms' && s !== 'quiz') : STEPS;
  // Termos que só entram depois da 1ª semana para iniciantes (pesados demais no começo).
  const LATE_TERMS = ['ev', 'mdf', 'icm', 'foldeq'];
  const TERMS_PER_DAY = 2;

  // ---------- perfil ----------
  const EXP_PTS = { zero: 0, casual: 1, regular: 2, serious: 3 };
  function profile(a) {
    const pool = termsFor(a.formats);
    const known = (a.known || []).filter(id => pool.some(t => t.id === id));
    const quizOk = QUIZ.filter(q => (a.quiz || {})[q.id] === true).length;
    const score = (EXP_PTS[a.exp] || 0) + 3 * known.length / pool.length + quizOk; // 0 a 9
    const level = a.exp === 'zero' || score < 3.5 ? 'beginner' : score < 6.5 ? 'inter' : 'adv';
    const unknown = pool.filter(t => !known.includes(t.id)).map(t => t.id);
    return { level, score, quizOk, unknown };
  }
  const LEVEL_NAME = { beginner: 'Iniciante', inter: 'Intermediário', adv: 'Avançado' };
  const LEVEL_WHY = {
    beginner: 'Vamos começar pela base: o que é cada termo, como ler a mesa e as contas simples. As mãos começam fáceis e ficam mais difíceis conforme você acerta.',
    inter: 'Você já conhece o básico. A rotina passa por todos os treinos para firmar as contas e mostra onde você mais erra.',
    adv: 'Você já domina o básico. A rotina começa com um diagnóstico misto e depois foca nos seus pontos fracos, com o desafio do dia e a revisão.',
  };

  // ---------- rotina ----------
  // Termos que cada treino usa (para ensinar o que falta antes de treinar)
  const MODULE_TERMS = { potodds: ['potodds', 'outs', 'equity'], preflop: ['blinds', 'posicao', 'range', 'pushfold'], postflop: ['range', 'equity', 'cbet'], leitura: ['range'], ev: ['ev', 'foldeq', 'mdf', 'icm'], acao: ['3bet', 'foldeq'], mao: ['cbet'], abrir: ['blinds', 'posicao', 'range'], spr: ['spr'] };
  const GUIDE = { potodds: 'g-potodds', preflop: 'g-preflop', postflop: 'g-postflop', leitura: 'g-leitura', ev: 'g-ev', acao: 'g-acao', mao: 'g-mao', abrir: 'g-abrir', spr: 'g-spr' };
  const BASE_ORDER = ['potodds', 'preflop', 'abrir', 'postflop', 'spr', 'leitura', 'ev', 'acao', 'mao'];
  const FOCUS_FIRST = { basics: ['potodds', 'ev'], preflop: ['preflop', 'abrir'], postflop: ['postflop', 'spr', 'leitura'], tourn: ['preflop', 'ev'], leaks: [] };

  function moduleOrder(focus) {
    const first = FOCUS_FIRST[focus] || [];
    return [...first, ...BASE_ORDER.filter(m => !first.includes(m))];
  }

  // Cada dia é uma lista de tarefas:
  // learn {topic} · terms {terms} · train {module, n} · weak {n} · daily · review · hands
  function buildPlan(a, now = Date.now()) {
    const p = profile(a);
    const goal = a.goal || 30;
    const beginner = p.level === 'beginner';
    // iniciante: EV entra depois da 1ª semana (antes vêm as contas e os ranges)
    const order = moduleOrder(a.focus).filter(m => !beginner || m !== 'ev');
    // termos ainda não ensinados (iniciante: EV, MDF, ICM e fold equity ficam para depois da semana 1)
    const pending = new Set(p.unknown.filter(id => !beginner || !LATE_TERMS.includes(id)));
    const termsTask = (m, max = TERMS_PER_DAY) => {
      const list = (MODULE_TERMS[m] || []).filter(id => pending.has(id)).slice(0, Math.max(0, max));
      list.forEach(id => pending.delete(id));
      return list.length ? [{ kind: 'terms', terms: list }] : [];
    };
    const days = [];
    if (beginner) {
      // 1 treino por dia, com o guia e os termos que ele usa. Quem nunca jogou começa pelas regras.
      const first = [...(a.exp === 'zero' ? [{ kind: 'learn', topic: 'regras' }] : []), { kind: 'learn', topic: 'mesa' }];
      // blinds e posição: a lição "Como se joga"/"A mesa" já ensina; para quem já jogou vira tarefa de termos
      const basics = ['blinds', 'posicao'].filter(id => pending.has(id));
      basics.forEach(id => pending.delete(id));
      if (basics.length && a.exp !== 'zero') first.unshift({ kind: 'terms', terms: basics });
      const used0 = a.exp !== 'zero' ? basics.length : 0;
      order.slice(0, 7).forEach((m, i) => {
        const tasks = i === 0 ? first.slice() : [];
        tasks.push(...termsTask(m, i === 0 ? TERMS_PER_DAY - used0 : TERMS_PER_DAY), { kind: 'learn', topic: GUIDE[m] }, { kind: 'train', module: m, n: goal });
        if (i >= 2) tasks.push({ kind: 'review' });
        days.push(tasks);
      });
    } else if (p.level === 'inter') {
      // 2 treinos por dia; o segundo é mais curto. Desafio do dia a partir do 2º dia.
      const mods = order.slice(0, 7);
      const big = Math.round(goal * 0.6 / 5) * 5 || 10, small = Math.max(5, goal - big);
      for (let d = 0; d < 6; d++) {
        const a1 = mods[d % mods.length], a2 = mods[(d + 1) % mods.length];
        const tasks = [...termsTask(a1)];
        if (d < 4) tasks.push({ kind: 'learn', topic: GUIDE[a1] });
        tasks.push({ kind: 'train', module: a1, n: big }, { kind: 'train', module: a2, n: small });
        if (d >= 1) tasks.push({ kind: 'daily' });
        if (d >= 2) tasks.push({ kind: 'review' });
        days.push(tasks);
      }
      days.push([{ kind: 'weak', n: goal }, { kind: 'daily' }, { kind: 'review' }]);
    } else {
      // diagnóstico misto e depois pontos fracos
      // termos que faltam entram aos poucos (2 por dia) pela distribuição do fim
      days.push([{ kind: 'train', module: 'mix', n: goal }, { kind: 'daily' }]);
      for (let d = 1; d < 7; d++) {
        const tasks = [{ kind: 'weak', n: Math.round(goal * 0.6) }];
        tasks.push(d % 3 === 2 ? { kind: 'train', module: 'mix', n: goal - Math.round(goal * 0.6) } : { kind: 'train', module: order[d % order.length], n: goal - Math.round(goal * 0.6) });
        tasks.push({ kind: 'daily' }, { kind: 'review' });
        if (d === 3 && a.exp !== 'zero' && a.exp !== 'casual') tasks.push({ kind: 'hands' });
        days.push(tasks);
      }
    }
    // termos que sobraram vão nos dias com menos termos, no máximo 2 por dia
    const rest = [...pending];
    for (let d = 0; d < days.length && rest.length; d++) {
      const t = days[d].find(x => x.kind === 'terms');
      const room = TERMS_PER_DAY - (t ? t.terms.length : 0);
      if (room <= 0) continue;
      const add = rest.splice(0, room);
      if (t) t.terms.push(...add); else days[d].unshift({ kind: 'terms', terms: add });
    }
    if (rest.length) days.push([{ kind: 'terms', terms: rest.splice(0, TERMS_PER_DAY) }, { kind: 'review' }]);
    const d0 = dateKey(new Date(now));
    return { v: 1, created: now, level: p.level, goal, formats: a.formats, focus: a.focus, unknown: p.unknown, days, day: 0, dayStart: now, dayDate: d0, doneOn: null, read: {} };
  }

  // Depois da 1ª semana: rotina contínua (revisão, ponto fraco, um treino e o desafio). O treino muda de um dia para o
  // outro: misto, um assunto em rodízio, mão completa; e um dia por semana é curto, só revisão e desafio.
  const RODIZIO = ['preflop', 'potodds', 'postflop', 'abrir', 'acao', 'leitura', 'spr', 'ev'];
  function maintenanceDay(plan, i = plan.days.length) {
    const g = plan.goal || 30, k = i % 7;
    if (k === 6) return [{ kind: 'review' }, { kind: 'daily' }];
    const module = k === 3 ? 'mao' : k % 2 ? 'mix' : RODIZIO[Math.floor(i / 2) % RODIZIO.length];
    return [{ kind: 'review' }, { kind: 'weak', n: Math.round(g * 0.6) }, { kind: 'train', module, n: g - Math.round(g * 0.6) }, { kind: 'daily' }];
  }

  function dateKey(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

  // Progresso de cada tarefa do dia atual.
  // ctx = { results, dailyDone:boolean, reviewOpen:number, reviewedToday:number, handsToday:boolean }
  // Cada resposta conta para uma tarefa só: primeiro as tarefas de um módulo específico, depois as de
  // qualquer módulo (mix e pontos fracos). Antes, a mesma mão contava duas vezes.
  function allocate(plan, ctx) {
    const tasks = plan.days[plan.day] || [];
    const pool = (ctx.results || []).filter(r => r.ts >= plan.dayStart && !r.daily && r.session !== 'review' && !r.timeout);
    const used = new Set(), got = {};
    const order = tasks.map((t, i) => ({ t, i })).filter(x => x.t.kind === 'train' || x.t.kind === 'weak')
      .sort((a, b) => ((a.t.kind === 'train' && a.t.module !== 'mix') ? 0 : 1) - ((b.t.kind === 'train' && b.t.module !== 'mix') ? 0 : 1));
    for (const { t, i } of order) {
      let n = 0;
      pool.forEach((r, k) => {
        if (n >= t.n || used.has(k)) return;
        if (t.kind === 'train' && t.module !== 'mix' && r.module !== t.module) return;
        used.add(k); n++;
      });
      got[i] = n;
    }
    return got;
  }
  function taskProgress(plan, task, i, ctx) {
    switch (task.kind) {
      case 'learn': case 'terms': return { done: !!plan.read[i] };
      case 'train': case 'weak': {
        const n = (plan.days[plan.day] || [])[i] === task ? allocate(plan, ctx)[i] || 0
          : (ctx.results || []).filter(r => r.ts >= plan.dayStart && !r.daily && r.session !== 'review' && !r.timeout && (task.kind === 'weak' || task.module === 'mix' || r.module === task.module)).length;
        return { done: n >= task.n, cur: Math.min(n, task.n), total: task.n };
      }
      case 'daily': return { done: !!ctx.dailyDone };
      // sem nada vencido, a tarefa só fica feita junto com o resto do dia: um erro de hoje ainda pode cair nela
      case 'review': return { done: !!plan.read[i] || (ctx.reviewOpen === 0 && (plan.days[plan.day] || []).every((t, k) => k === i || t.kind === 'review' || taskProgress(plan, t, k, ctx).done)), nada: ctx.reviewOpen === 0 };
      case 'hands': return { done: !!plan.read[i] };
      default: return { done: true };
    }
  }

  // Porta de domínio: um treino só fica para trás com 70% de acerto nas últimas 20 decisões dele.
  // Ao virar o dia, o treino de ontem que ficou abaixo disso ganha uma repetição curta hoje.
  const MASTERY = 0.7;
  function gate(plan, ctx) {
    const prev = plan.days[plan.day - 1] || [], today = plan.days[plan.day];
    for (const t of prev) {
      if (t.kind !== 'train' || t.module === 'mix' || today.some(x => x.kind === 'train' && x.module === t.module)) continue;
      const l = (ctx.results || []).filter(r => r.module === t.module && !r.daily && !r.timeout && r.session !== 'review').slice(-20);
      if (l.length < 10) continue;
      const acc = l.filter(r => r.correct).length / l.length;
      if (acc < MASTERY) today.unshift({ kind: 'train', module: t.module, n: Math.max(10, Math.round((plan.goal || 30) / 2)), repeat: true });
    }
  }
  // Avança a rotina: dia concluído num dia anterior → próximo dia. Devolve true quando mudou.
  function tick(plan, today, ctx, now = Date.now()) {
    if (!plan) return false;
    let changed = false;
    let advanced = false;
    if (plan.doneOn && plan.doneOn < today) {
      plan.day++; plan.dayStart = now; plan.dayDate = today; plan.doneOn = null; plan.read = {};
      changed = advanced = true;
    }
    while (plan.day >= plan.days.length) { plan.days.push(maintenanceDay(plan)); changed = true; }
    if (advanced) gate(plan, ctx);
    const tasks = plan.days[plan.day];
    if (!plan.doneOn && tasks.every((t, i) => taskProgress(plan, t, i, ctx).done)) { plan.doneOn = today; changed = true; }
    return changed;
  }

  return { TERMS, termById, termsFor, EXPERIENCE, FORMATS, FOCUS, TIME, QUIZ, STEPS, stepsFor, LATE_TERMS, MASTERY, profile, LEVEL_NAME, LEVEL_WHY, buildPlan, maintenanceDay, taskProgress, tick, MODULE_TERMS };
})();
if (typeof module !== 'undefined') module.exports = Onboarding;
