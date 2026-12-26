// A entrada do app: o Leke se apresenta, mede o que a pessoa já sabe, mostra as abas e a deixa na Jornada.
// Aqui também mora o quiz que monta a rotina.
const Inicio = (() => {
  const L = Logic, OB = Onboarding, { esc } = UI;
  const N = { s: 'Espadas', h: 'Copas', d: 'Ouros', c: 'Paus' };

  // ---------- o quiz da primeira vez ----------
  // Quatro temas. Em cada um, uma pergunta média e, para quem acerta, uma difícil. Cada nível tem duas versões (a 1ª média sai
  // sempre com a 1ª difícil, para as duas não se repetirem). O nível do tema vira o ponto de partida dos treinos dele
  const TEMA = { contas: 'Contas do pote', pre: 'Antes do flop', pos: 'Depois do flop', ler: 'Ler o adversário' };
  const PERGUNTAS = {
    contas: [[
      { q: 'O pote tem 10 e ele aposta 5. Qual a chance mínima de ganhar para valer a pena pagar?', ops: ['25%', '33%', '40%', '50%'], certa: 0, porque: 'Você paga 5 para disputar 20: 5 ÷ 20 = 25%.' },
      { q: 'O pote tem 20 e ele aposta 20. Qual a chance mínima de ganhar para valer a pena pagar?', ops: ['20%', '25%', '33%', '50%'], certa: 2, porque: 'Você paga 20 para disputar 60: 20 ÷ 60 = 33%.' },
    ], [
      { q: 'Você blefa 10 num pote de 20. Em que parte das vezes ele precisa desistir para o blefe se pagar?', ops: ['20%', '33%', '50%', '67%'], certa: 1, porque: 'Você arrisca 10 para levar 20: 10 ÷ 30 = 33%.' },
      { q: 'O pote tem 30 e ele aposta 10. Você ganha 40% das vezes. Quanto pagar rende em média?', ops: ['−2', '+4', '+7', '+10'], certa: 3, porque: '40% × 40 − 60% × 10 = +10.' },
    ]],
    pre: [[
      { mao: 'Ks Td', q: 'Mesa de 9, você tem 30 BB e todos desistiram. De onde você abre esta mão?', ops: ['Do UTG e do botão', 'Só do botão', 'De nenhum dos dois'], certa: 1, porque: 'Do UTG ainda falam 8 jogadores. Do botão, só 2.' },
      { mao: 'As Js', q: 'Mesa de 9, você tem 30 BB e todos desistiram. De onde você abre esta mão?', ops: ['Do UTG e do botão', 'Só do botão', 'De nenhum dos dois'], certa: 0, porque: 'Ela é forte o bastante até com 8 jogadores para falar.' },
    ], [
      { mao: 'Ac 4d', q: 'Você tem 8 BB no botão e todos desistiram. O que fazer?', ops: ['Desistir', 'Abrir para 2 BB', 'Ir all-in'], certa: 2, porque: 'Com 8 BB é tudo ou nada, e o botão vai all-in com quase metade das mãos.' },
      { mao: 'Kd 8c', q: 'Mesa de 9, você tem 8 BB e todos desistiram. De onde esta mão é all-in?', ops: ['Do UTG e do botão', 'Só do botão', 'De nenhum dos dois'], certa: 1, porque: 'Com 8 jogadores atrás, alguém quase sempre tem mão melhor.' },
    ]],
    pos: [[
      { mao: '9c 9d', mesa: 'Ah Kc 4s', q: 'Um jogador que só aposta com mão boa põe meio pote. E você?', ops: ['Desisto', 'Pago', 'Aumento'], certa: 0, porque: 'Ele quase sempre tem Ás ou Rei.' },
      { mao: 'Ah Qd', mesa: 'Qs 8h 3c', q: 'Você abriu, o BB pagou e agora passou. E você?', ops: ['Passo também', 'Aposto uma parte do pote', 'Vou all-in'], certa: 1, porque: 'Você tem o par mais alto com Ás, e mãos piores pagam.' },
    ], [
      { mao: '7s 7d', mesa: 'Kc Qh 9s Jd 4h', q: 'No river ele passou. Por que passar também?', ops: ['Para esconder a sua força', 'Porque só mãos melhores pagam', 'Porque um par nunca ganha'], certa: 1, porque: 'As piores desistem e as melhores pagam: apostar só perde.' },
      { q: 'Você abriu e o BB passou. Em qual flop vale apostar pequeno com quase tudo?', cartas: true, ops: ['Jh Td 9d', '8c 7c 5d', 'Ks 7h 2d'], certa: 2, porque: 'Rei alto e nada ligado: o BB quase nunca acertou.' },
    ]],
    ler: [[
      { q: 'Ele aposta no flop, no turn e no river. O que acontece com as mãos que ele pode ter?', ops: ['Ficam mais variadas', 'Continuam as mesmas', 'Diminuem a cada aposta'], certa: 2, porque: 'As mãos fracas e médias vão ficando pelo caminho.' },
      { q: 'Um jogador abre do UTG numa mesa de 9. Qual destas mãos ele tem mais vezes?', cartas: true, ops: ['Kd 9s', 'Ac Kh', 'Jh 8h'], certa: 1, porque: 'Com 8 jogadores para falar, ele só abre mão forte.' },
    ], [
      { mesa: 'Qd 9d 3s 4c Kh', q: 'Um jogador agressivo apostou as três ruas. Qual é o blefe mais natural dele?', cartas: true, ops: ['Ad 6d', '9h 8h', 'Kc Qs'], certa: 0, porque: 'O flush não veio. Sem apostar, essa mão nunca ganha.' },
      { q: 'Contando todos os naipes, de quantas formas alguém pode ter A-K?', ops: ['4', '12', '16', '24'], certa: 2, porque: '4 ases × 4 reis = 16.' },
    ]],
  };
  // O que cada nível de tema diz ao resto do app: os termos que a pessoa já conhece e as contas que já faz. Com isso o perfil
  // da rotina (Onboarding.profile) chega ao mesmo nível sem perguntar de novo
  const TERMOS = { contas: [['outs', 'potodds'], ['ev', 'spr', 'foldeq', 'mdf']], pre: [['blinds', 'posicao'], ['3bet', 'pushfold', 'icm']], pos: [['cbet'], ['equity']], ler: [['range'], []] };
  function perfil(exp, n) {
    const known = Object.entries(TERMOS).flatMap(([t, [b, c]]) => [...(n[t] > 1 ? b : []), ...(n[t] > 2 ? c : [])]), soma = Object.values(n).reduce((a, v) => a + v, 0);
    // o nível geral é a média dos quatro temas; as contas certas entram na medida que leva o perfil até ele
    const NV = ['beginner', 'inter', 'adv'], alvo = soma >= 10 ? 2 : soma >= 6 ? 1 : 0;
    const com = (certas) => ({ exp, formats: L.SO ? 'tournament' : 'both', known, quiz: Object.fromEntries(OB.QUIZ.map((q, i) => [q.id, i < certas])), focus: null, goal: null });
    const quiz = com([0, 1, 2].find(k => NV.indexOf(OB.profile(com(k)).level) >= alvo) ?? 3);
    return { quiz, level: OB.profile(quiz).level, intros: { ...L.soBase(App.set().intros, false), ...Object.fromEntries(Object.keys(TEMA).map(t => [L.marcaBase(t, n[t]), true])) } };
  }
  // Quem já respondeu na primeira vez monta a rotina com duas perguntas: o que quer melhorar e quanto tempo tem
  const curto = () => !!(L.base() && (App.set().quiz || {}).exp);

  // ---------- a primeira entrada ----------
  function open() {
    if (UI.find('inicio')) return;
    const p = { name: Api.cloudStatus().nome.split(' ')[0].slice(0, 20), ...(Api.db.profile || {}) }, semNome = ((Api.db.profile || {}).name || 'Jogador') === 'Jogador'; let suit = p.suit || 's';
    let passo = 'oi', exp = null, dir = '', fila = [], feitas = 0, nivel = {};
    // o "voltar" sai do app na primeira tela, volta nela a partir da segunda e não desfaz uma resposta
    const l = UI.screen({ name: 'inicio', label: 'Boas-vindas', cls: 'inicio entrada', felt: 'treinar', onBack: () => { if (passo === 'oi') return 'sai'; if (passo === 'exp') { dir = 'rev'; oi(); } else if (passo === 'quiz' && !feitas) { dir = 'rev'; experiencia(); } return false; } });
    const q = (s, fn) => l.el.querySelectorAll(s).forEach(b => { b.onclick = () => { UI.fx.tap(); fn(b); }; });
    const foco = () => { const h = l.el.querySelector('h1, .i-q'); h.tabIndex = -1; h.focus({ preventScroll: true }); };
    // O tour vem sempre depois do quiz. No fim dele a pessoa está na Jornada, e nada mais se abre sozinho
    const entra = (x) => { if (App.set().onboarded) { l.close(); return App.renderAll(); } /* o progresso da conta chegou com esta tela aberta: ele vale mais */ App.save({ onboarded: true, level: 'beginner', ...x }); l.close(); App.renderAll(); Mascote.tour(true); };

    function oi() {
      passo = 'oi'; l.el.classList.add('entrada');
      l.set(`<div class="body ${dir}"><div class="hello" aria-hidden="true">${Mascote.svg('oi')}<span class="bigcard s-${suit}"><span class="co"><i class="ini"></i>${Art.suit(suit)}</span>${!semNome && Art.FOTOS.includes(p.foto) ? Art.foto(p.foto, 'mid') : Art.suit(suit, 'mid')}<span class="co b"><i class="ini"></i>${Art.suit(suit)}</span></span></div>
      <h1 tabindex="-1">Oi, eu sou o Leke!</h1><p class="lead">Aqui você treina Texas Hold'em ${Login.ligado ? 'de graça e sem apostas' : 'de graça, sem apostas e sem cadastro'}.${semNome ? '' : ' Um quiz de um minuto e os treinos já começam no seu nível.'}</p>
      ${Conta.embutido() ? '<div class="paper avisoe"><p>Você está dentro de outro app. Para instalar e guardar seu progresso, abra no navegador.</p><button class="btn flat sm" data-fora>Como abrir</button></div>' : ''}
      ${!semNome ? '' : `<label class="field">Como posso te chamar?<input id="nm" maxlength="20" autocomplete="given-name" enterkeyhint="done" value="${esc(p.name && p.name !== 'Jogador' ? p.name : '')}"></label>
      <p class="naipe" id="np">Escolha o naipe da sua carta</p><div class="suits" role="group" aria-labelledby="np">${Object.entries(N).map(([k, t]) => `<button data-s="${k}" aria-label="${t}" aria-pressed="${k === suit}">${Art.suit(k)}</button>`).join('')}</div>`}</div>
      <footer class="foot"><button class="btn gold big" data-entra>Começar</button>${Api.cloudStatus().linked ? '' : '<button class="link" data-bk>Já tenho um backup</button>'}</footer>`);
      // Com nome de usuário do cadastro, esta tela não pergunta mais nada
      const i = l.el.querySelector('#nm'), nome = () => (i ? i.value.trim() : p.name), ini = () => l.el.querySelectorAll('.ini').forEach(x => { x.textContent = (nome()[0] || 'A').toUpperCase(); }); ini();
      if (i) { i.oninput = ini; i.onkeydown = (e) => { if (e.key === 'Enter') i.blur(); }; }
      const salva = () => { if (i) { p.name = nome() || 'Jogador'; Api.setProfile({ name: p.name, suit }); } };
      q('[data-s]', b => { // troca só o naipe, sem redesenhar a tela
        const c = l.el.querySelector('.bigcard'); c.classList.replace(`s-${suit}`, `s-${b.dataset.s}`); suit = b.dataset.s;
        c.querySelectorAll('.suit').forEach(x => { x.outerHTML = Art.suit(suit, x.classList.contains('mid') ? 'mid' : ''); });
        l.el.querySelectorAll('[data-s]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
      q('[data-entra]', () => { salva(); dir = ''; experiencia(); });
      q('[data-bk]', async () => { if (!await Conta.restore()) return; if (nome()) salva(); App.save({ onboarded: true }); l.close(); App.renderAll(); Mascote.talvez(300); });
      q('[data-fora]', () => Conta.abreFora());
      foco();
    }
    const topo = (x, volta) => `<header class="head">${volta ? `<button class="iconbtn" data-b aria-label="Voltar">${Art.icon('back')}</button>` : '<span style="width:44px"></span>'}<span class="meter" role="img" aria-label="Quiz ${Math.round(x * 100)}% feito"><i style="width:${Math.max(6, x * 100)}%"></i></span><button class="link pulaq" data-pula>Pular</button></header>`;
    const voltar = () => { UI.arm(); if (!l.cw) UI.vigia(l); };

    function experiencia() {
      passo = 'exp'; l.el.classList.remove('entrada'); voltar();
      l.set(`${topo(0, true)}<div class="body ${dir}"><h1>Qual a sua experiência com poker?</h1><p class="sub">Com um quiz rápido, os treinos já começam no seu nível.</p><div class="choices">${OB.EXPERIENCE.map(it => `<button class="choice" data-k="${it.v}" aria-pressed="${exp === it.v}"><b>${it.title}</b><span>${it.desc}</span></button>`).join('')}</div></div>`);
      q('[data-b]', () => { dir = 'rev'; oi(); }); q('[data-pula]', () => entra());
      let foi = false; const at = Date.now(); // toque duplo não escolhe duas vezes
      q('[data-k]', b => { if (foi || Date.now() - at < 250) return; foi = true; exp = b.dataset.k; b.setAttribute('aria-pressed', true); dir = '';
        nivel = Object.fromEntries(Object.keys(TEMA).map(t => [t, 1])); feitas = 0;
        fila = exp === 'zero' ? [] : Object.keys(TEMA).map(t => ({ t, n: 0, v: Math.random() < 0.5 ? 0 : 1 }));
        setTimeout(() => fila.length ? pergunta() : entra(perfil(exp, nivel)), UI.still() ? 0 : 160); });
      foco();
    }
    // Uma pergunta por tela. A difícil de cada tema acertado vai para o fim da fila: são de 4 a 8 perguntas
    function pergunta() {
      const x = fila[0], F = { tipo: 'raio', itens: [PERGUNTAS[x.t][x.n][x.v]], naosei: true, ao: (ok) => { if (ok) { nivel[x.t] = x.n + 2; if (!x.n) fila.push({ ...x, n: 1 }); } } };
      passo = 'quiz'; voltar();
      l.set(`${topo(feitas / (feitas + fila.length), !feitas)}<div class="body ${dir}"><section class="paper quizz"><p class="small muted">${TEMA[x.t]}</p>${Licoes.html(F)}</section></div><footer class="foot"><button class="btn gold big" data-n disabled>Escolha uma resposta</button></footer>`);
      const n = l.el.querySelector('[data-n]');
      Licoes.liga(l.el.querySelector('.faz'), F, { fim: () => {
        n.disabled = false; n.textContent = 'Continuar'; const w = l.el.querySelector('.lz-diz'), b = l.el.querySelector('.body'), r = w.getBoundingClientRect(), R = b.getBoundingClientRect();
        if (r.bottom > R.bottom - 12) b.scrollBy({ top: r.bottom - R.bottom + 28, behavior: UI.still() ? 'auto' : 'smooth' });
      } });
      n.onclick = () => { UI.fx.tap(); feitas++; fila.shift(); dir = ''; if (fila.length) pergunta(); else resultado(); };
      q('[data-b]', () => { dir = 'rev'; experiencia(); }); q('[data-pula]', () => entra());
      foco();
    }
    // Quem nunca jogou não passa por aqui: seria "Iniciante" em tudo
    function resultado() {
      const r = perfil(exp, nivel), fraco = Object.keys(TEMA).reduce((a, t) => nivel[t] < nivel[a] ? t : a), igual = Object.values(nivel).every(v => v === nivel[fraco]);
      passo = 'fim'; voltar(); UI.fx.win();
      const dica = igual ? (nivel[fraco] === 3 ? 'Você mandou bem em tudo. Os treinos já começam em mãos difíceis.' : 'Os treinos já começam nesse nível e sobem com os seus acertos.') : `Os treinos já começam nesses níveis. No Treinar, <b>${TEMA[fraco].toLowerCase()}</b> vem primeiro.`;
      l.set(`<div class="body resq"><div class="hello" aria-hidden="true">${Mascote.svg('festa')}</div><h1>Seu nível: ${OB.LEVEL_NAME[r.level]}</h1><p class="lead">${dica}</p>
        <div class="group niveis">${Object.keys(TEMA).map(t => `<div class="row"><span class="tx"><b>${TEMA[t]}</b></span><span class="small">${['Iniciante', 'Intermediário', 'Avançado'][nivel[t] - 1]}</span>${Art.chip(nivel[t])}</div>`).join('')}</div>
        <p class="sub ctr">A Jornada é igual para todo mundo e começa na fase 1.</p></div><footer class="foot"><button class="btn gold big" data-n>Conhecer o app</button></footer>`);
      const at = Date.now(); q('[data-n]', () => { if (Date.now() - at > 450) entra(r); }); // o segundo toque de quem tocou duas vezes no botão anterior
      foco();
    }
    oi();
    return l;
  }

  // ---------- o quiz da rotina ----------
  function quiz() {
    const prev = App.set().quiz || {}, so = curto(); // so: o nível já foi medido na primeira vez e não muda aqui
    const o = { step: 0, exp: prev.exp || null, formats: L.SO ? 'tournament' : prev.formats || null, known: (prev.known || []).slice(), quiz: so ? { ...prev.quiz } : {}, qi: 0, pick: null, focus: prev.focus || null, goal: prev.goal || null };
    let dir = '';
    const l = UI.screen({ name: 'quiz', label: 'Montar a rotina', cls: 'inicio', felt: 'rotina', onBack: () => { if (o.step > 0) { move(-1); return false; } } });
    const q = (s, fn) => l.el.querySelectorAll(s).forEach(b => { b.onclick = () => { UI.fx.tap(); fn(b); }; });
    const steps = () => so ? ['focus', 'time'] : OB.stepsFor(o);
    function move(k) {
      dir = k < 0 ? 'rev' : ''; UI.arm(); if (!l.cw) UI.vigia(l);
      if (steps()[o.step] === 'quiz') { if (k > 0 && o.qi < OB.QUIZ.length - 1) { o.qi++; o.pick = null; return draw(); } if (k < 0 && o.qi > 0) { o.qi--; o.pick = null; delete o.quiz[OB.QUIZ[o.qi].id]; return draw(); } }
      o.step = Math.max(0, o.step + k); o.pick = null;
      if (steps()[o.step] === 'quiz') { o.qi = k > 0 ? 0 : OB.QUIZ.length - 1; delete o.quiz[OB.QUIZ[o.qi].id]; }
      draw();
    }
    function finish(plan, pf) {
      const escolha = L.SO ? {} : { formats: o.formats, format: o.formats === 'tournament' ? 'tournament' : 'cash' };
      App.save({ onboarded: true, ...escolha, ...(so ? {} : { level: pf.level }), dailyGoal: o.goal, plan, quiz: { exp: o.exp, formats: o.formats, known: o.known, quiz: o.quiz, focus: o.focus, goal: o.goal, at: Date.now() } });
      l.close(); App.renderAll(); App.go('rotina'); UI.fx.win();
      Ferramentas.task(0); // "Começar o dia 1" começa mesmo
    }
    function draw() {
      const st = steps(), name = st[o.step], total = st.length;
      const head = `<header class="head"><button class="iconbtn" data-b aria-label="${o.step === 0 ? 'Fechar' : 'Voltar'}">${Art.icon(o.step === 0 ? 'x' : 'back')}</button><span class="meter" role="img" aria-label="Pergunta ${Math.min(o.step + 1, total)} de ${total}"><i style="width:${Math.min(1, (o.step + (name === 'quiz' ? o.qi / OB.QUIZ.length : 0) + 0.4) / total) * 100}%"></i></span>${o.step ? `<button class="iconbtn" data-sair aria-label="Fechar sem mudar a rotina">${Art.icon('x')}</button>` : '<span style="width:44px"></span>'}</header>`;
      const choice = (key, it) => `<button class="choice" data-k="${key}" data-v="${it.v}" aria-pressed="${o[key] === it.v}"><b>${it.title}</b><span>${it.desc}</span></button>`;
      const page = (h1, sub, body, foot = '') => l.set(`${head}<div class="body ${dir}"><h1>${h1}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}${body}</div>${foot ? `<footer class="foot">${foot}</footer>` : ''}`);
      const next = (t, on = true) => `<button class="btn gold big" data-n ${on ? '' : 'disabled'}>${t}</button>`;
      if (name === 'exp') page('Qual a sua experiência com poker?', '', `<div class="choices">${OB.EXPERIENCE.map(it => choice('exp', it)).join('')}</div>`);
      else if (name === 'formats') page('O que você joga, ou quer jogar?', '', `<div class="choices">${OB.FORMATS.map(it => choice('formats', it)).join('')}</div>`);
      else if (name === 'focus') page('O que você mais quer melhorar?', 'A rotina começa por aqui.', `<div class="choices">${OB.FOCUS.map(it => choice('focus', it)).join('')}</div>`);
      else if (name === 'time') page('Quanto tempo por dia?', 'Vira a sua meta diária. Dá para mudar depois.', `<div class="choices">${OB.TIME.map(it => choice('goal', it)).join('')}</div>`);
      else if (name === 'terms') {
        const pool = OB.termsFor(o.formats), n = pool.filter(t => o.known.includes(t.id)).length;
        page('Quais termos você já conhece?', 'Marque só o que saberia explicar a um amigo. O resto entra na rotina, com exemplo.', `<div class="picks felt">${pool.map(t => `<button data-t="${t.id}" aria-pressed="${o.known.includes(t.id)}">${t.name}</button>`).join('')}</div>`, next(n ? `Continuar com ${n}` : 'Não conheço nenhum'));
        q('[data-t]', b => { const i = o.known.indexOf(b.dataset.t); if (i >= 0) o.known.splice(i, 1); else o.known.push(b.dataset.t); b.setAttribute('aria-pressed', i < 0); const c = pool.filter(t => o.known.includes(t.id)).length; l.el.querySelector('[data-n]').textContent = c === pool.length ? 'Conheço todos' : c ? `Continuar com ${c}` : 'Não conheço nenhum'; });
      } else if (name === 'quiz') {
        const Q = OB.QUIZ[o.qi], done = o.pick !== null, ok = o.quiz[Q.id], quase = done && Licoes.perto({ ops: Q.options.map(x => x[0]), certa: Q.options.findIndex(x => x[1]) }, o.pick);
        page(`Conta rápida ${o.qi + 1} de ${OB.QUIZ.length}`, '', `<section class="paper"><p class="i-q">${Q.q}</p>${UI.qopts(Q.options, o.pick, 'q')}${done ? '' : '<button class="qopt idk" data-q="-1">Não sei</button>'}${done ? `<div class="qwhy ${ok ? 'ok' : ''}" tabindex="-1"><b>${ok ? 'Isso mesmo!' : o.pick === -1 ? 'Sem problema.' : quase ? 'Quase.' : 'Não foi essa.'}</b> ${Q.why}</div>` : ''}</section>`, done ? next('Continuar') : '');
        q('[data-q]', b => { const i = Number(b.dataset.q); o.pick = i; o.quiz[Q.id] = i >= 0 && Q.options[i][1]; UI.fx[o.quiz[Q.id] ? 'ok' : 'bad'](); dir = 'none'; draw(); const w = l.el.querySelector('.qwhy'); w.focus({ preventScroll: true }); w.scrollIntoView({ block: 'nearest', behavior: UI.still() ? 'auto' : 'smooth' }); });
      } else {
        const ans = { exp: o.exp, formats: o.formats, known: o.known, quiz: o.quiz, focus: o.focus, goal: o.goal }, pf = OB.profile(ans), plan = L.enxuga(OB.buildPlan(ans));
        page(`Perfil: ${OB.LEVEL_NAME[pf.level]}`, OB.LEVEL_WHY[pf.level], `${L.routine() ? `<p class="warnp">Isto troca a sua rotina atual (dia ${L.routine().day + 1}) e começa do dia 1. ${so ? '' : L.SO ? 'O nível dos Ajustes também muda.' : 'O nível e o formato dos Ajustes também mudam.'}</p>` : ''}<h2>Seu primeiro dia</h2><div class="group">${plan.days[0].map(t => { const k = L.taskLabel(t); return `<div class="row">${Art.pic(k.pic)}<span class="tx"><b>${esc(k.t)}</b><span class="small">${esc(k.d)}</span></span></div>`; }).join('')}</div><p class="sub">Cada dia abre quando você termina o anterior.</p>`, next('Começar o dia 1'));
        q('[data-n]', () => finish(plan, pf));
      }
      q('[data-b]', () => { if (o.step === 0) l.close(); else move(-1); });
      if (o.step < total) q('[data-n]', () => move(1));
      q('[data-sair]', () => l.close());
      let going = false; const at = Date.now(); // toque duplo não pula uma pergunta
      q('[data-k]', b => { if (going || Date.now() - at < 250) return; going = true; const k = b.dataset.k; o[k] = k === 'goal' ? Number(b.dataset.v) : b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); setTimeout(() => move(1), UI.still() ? 0 : 160); });
      l.el.querySelector('h1').tabIndex = -1; l.el.querySelector('h1').focus({ preventScroll: true });
    }
    draw();
    return l;
  }
  return { open, quiz, curto, perfil, PERGUNTAS, TEMA };
})();
