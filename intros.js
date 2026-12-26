// Tutorial interativo de cada módulo (v0.15): aparece na primeira vez que a pessoa entra no treino
// (por módulo e formato) e pode ser revisto a qualquer momento. Cada tutorial é uma sequência de telas:
//   { t: título, html: texto/visual, steps?: [passos revelados um a um], bind?: (root) => void (controles),
//     try?: { q, opts: [[rótulo, certo?]], why } (pergunta "Tente você"), only?: 'cash' | 'tournament' }
const Intros = (() => {
  const E = (typeof Engine !== 'undefined') ? Engine : require('./engine.js');
  const X = (typeof Exercises !== 'undefined') ? Exercises : require('./exercises.js');
  const N = (typeof NashData !== 'undefined') ? NashData : require('./nash-data.js');
  // Só torneio (app de celular): as telas de conta que ficavam na aula de cash passam para a de torneio, com
  // stacks e ranges de torneio, e nenhum texto cita cash.
  const SO = E.SO_TORNEIO;
  const soCash = SO ? undefined : 'cash'; // tela que vale para os dois formatos quando só há torneio
  const RFI = SO ? X.MTT_RFI_BY_BEHIND : X.RFI_BY_BEHIND, quanto = (r) => `~${Math.round(E.rangePercent(E.parseRange(r)))}%`, UTG9 = quanto(RFI[8]), BTN = quanto(RFI[2]);

  const pct = (x, d = 0) => (x * 100).toFixed(d).replace('.', ',') + '%';
  const num = (x, d = 1) => Number(x.toFixed(d)).toLocaleString('pt-BR');
  const oneIn = (p) => p > 0 ? `1 vez a cada ${num(1 / p, 1 / p < 10 ? 1 : 0)}` : 'nunca';

  // ---------- peças visuais ----------
  const SUIT_NAME = { s: 'espadas', h: 'copas', d: 'ouros', c: 'paus' };
  function card(str, cls = 'small') {
    const c = E.parseCard(str), r = E.RANKS[E.rankOf(c)], su = E.SUITS[E.suitOf(c)];
    return `<div class="card s-${su} ${cls}" role="img" aria-label="${E.RANK_NAMES_PT[E.rankOf(c)]} de ${SUIT_NAME[su]}"><span class="r" aria-hidden="true">${r === 'T' ? '10' : r}</span><span class="su" aria-hidden="true">${E.SUIT_SYMBOL[su]}</span></div>`;
  }
  const cards = (s, cls) => s.split(' ').map(x => card(x, cls)).join('');
  // mão + board lado a lado
  const spot = (hero, board, note = '') => `<div class="i-spot"><div><span class="small">Sua mão</span><div class="i-cards">${cards(hero)}</div></div>${board ? `<div><span class="small">Mesa</span><div class="i-cards">${cards(board)}</div></div>` : ''}${note ? `<div class="i-note">${note}</div>` : ''}</div>`;
  // barra do pote: partes proporcionais ao valor
  const potBar = (parts, total) => `<div class="potbar" role="img" aria-label="${parts.map(p => `${p.label} ${p.v}`).join(', ')}">${parts.map(p => `<span class="pb ${p.cls || ''}" style="flex:${p.v}"><b>${num(p.v)}</b><small>${p.label}</small></span>`).join('')}</div>${total ? `<div class="pb-total">${total}</div>` : ''}`;
  // medidor: duas barras, sua chance x o que o preço pede
  const meter = (eq, req) => `<div class="i-meter"><div><span>Sua chance</span><i class="m-eq" style="width:${Math.min(100, eq * 100)}%"></i><b>${pct(eq)}</b></div><div><span>O preço pede</span><i class="m-req" style="width:${Math.min(100, req * 100)}%"></i><b>${pct(req)}</b></div></div>`;
  function grid(set) {
    const R = E.RANKS; let h = '<div class="rgrid i-grid">';
    for (let i = 12; i >= 0; i--) for (let j = 12; j >= 0; j--) {
      const cls = i === j ? R[i] + R[j] : i > j ? R[i] + R[j] + 's' : R[j] + R[i] + 'o';
      h += `<span class="${set.has(cls) ? 'in' : ''} ${i === j ? 'pair' : ''}">${cls}</span>`;
    }
    return h + '</div>';
  }
  const slider = (id, label, min, max, step, val, unit = '') => `<label class="i-slider"><span>${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output id="${id}-o">${val}${unit}</output></label>`;
  const on = (root, ids, fn) => { const upd = () => fn(Object.fromEntries(ids.map(id => [id, Number(root.querySelector('#' + id).value)]))); ids.forEach(id => { root.querySelector('#' + id).oninput = upd; }); upd(); };
  const out = (root, id, v) => { const o = root.querySelector('#' + id + '-o'); if (o) o.textContent = v; };
  const box = (cls, html) => `<div class="i-box ${cls}">${html}</div>`;
  const simple = (html) => box('simple', `<b>Em palavras simples</b><p>${html}</p>`);

  // ======================= POT ODDS =======================
  const potodds = (fmt) => ({
    title: 'Pot Odds', icon: 'potodds',
    sub: 'Você tem um draw e alguém apostou. Vale pagar?',
    slides: [
      { t: 'O que você vai treinar', html: `<p class="i-lead">Você tem uma mão que <b>ainda não está pronta</b> (um "draw") e o adversário aposta. A pergunta é sempre a mesma: <b>o preço da aposta compensa a chance de completar?</b></p>` +
          spot('Ah 7h', 'Kh 9h 2c', 'Faltam copas para o flush. O vilão aposta 10 num pote de 20.') +
          simple('É como uma rifa: se o bilhete custa 10 e o prêmio é 40, só vale comprar se você ganhar pelo menos 1 vez a cada 4. A conta tem 4 passos, e você vai ver cada um agora.') },
      { t: 'Passo 1 · Conte os outs', html: `<p>Outs são as cartas que ainda podem sair e <b>completam a sua mão</b>.</p>` + spot('Ah 7h', 'Kh 9h 2c'),
        steps: [
          'O baralho tem <b>13 copas</b>. Você vê 4 delas (duas na mão, duas na mesa).',
          `Sobram 13 − 4 = <b>9 copas</b>: ${cards('2h 3h 4h 5h 6h 8h Th Jh Qh', 'mini')}`,
          'Então você tem <b>9 outs</b>. Draws comuns: flush 9 · sequência aberta 8 · gutshot (sequência por dentro) 4 · flush + sequência 15.',
        ] },
      { t: 'Passo 2 · Transforme outs em chance', html: `<p>Você não vê 47 cartas (52 − 2 suas − 3 da mesa). Delas, 9 servem.</p>`,
        steps: [
          'Conta exata para a <b>próxima carta</b>: 9 ÷ 47 = <b>19%</b>.',
          'Atalho, a <b>regra do 2</b>: outs × 2 → 9 × 2 = <b>18%</b>. Quase igual, e dá para fazer de cabeça.',
          'Se for <b>all-in no flop</b> (você vê turn e river), use a <b>regra do 4</b>: 9 × 4 = 36%.',
          'Quando a aposta <b>não</b> é all-in, conte só uma carta: no turn vai ter outra aposta.',
        ],
        after: slider('i-outs', 'Seus outs', 1, 15, 1, 9) + '<div class="i-live" id="i-outs-live"></div>',
        bind: (root) => on(root, ['i-outs'], ({ 'i-outs': o }) => {
          out(root, 'i-outs', o);
          root.querySelector('#i-outs-live').innerHTML = `Uma carta: <b>${pct(o / 47)}</b> (regra do 2: ${o * 2}%) · Turn e river: <b>${pct(1 - (47 - o) / 47 * (46 - o) / 46)}</b> (regra do 4: ${o * 4}%)`;
        }) },
      { t: 'Passo 3 · Calcule o preço', html: `<p>Some <b>tudo</b> o que vai estar no pote se você pagar, incluindo o seu <b>call</b> (pagar a aposta). <b>BB</b> é a aposta obrigatória maior: as fichas são contadas nela.</p>` +
          potBar([{ label: 'pote', v: 20 }, { label: 'aposta dele', v: 10, cls: 'v' }, { label: 'seu call', v: 10, cls: 'h' }], 'Pote final = 20 + 10 + 10 = <b>40 BB</b>'),
        steps: [
          'Você paga <b>10</b> para disputar <b>40</b>.',
          'Preço = 10 ÷ 40 = <b>25%</b>, ou seja, você precisa ganhar <b>1 vez a cada 4</b>.',
          'Erro mais comum: esquecer de somar o próprio call (daria 10 ÷ 30 = 33%, errado).',
        ],
        after: slider('i-bet', 'Tamanho da aposta (% do pote)', 10, 200, 5, 50, '%') + '<div class="i-live" id="i-bet-live"></div>',
        bind: (root) => on(root, ['i-bet'], ({ 'i-bet': b }) => {
          out(root, 'i-bet', b + '%');
          const f = b / 100, req = f / (1 + 2 * f);
          root.querySelector('#i-bet-live').innerHTML = `Aposta de ${b}% do pote → você precisa de <b>${pct(req)}</b> (${oneIn(req)}). Quanto maior a aposta, mais caro.`;
        }) },
      { t: 'Passo 4 · Compare', html: meter(0.2, 0.25) + spot('Ah 7h', 'Kh 9h 2c 5s', 'Agora no turn: falta uma carta só. O vilão aposta 10 num pote de 20.'),
        steps: [
          'Sua chance de ganhar se chama <b>equity</b>: 9 ÷ 46 = <b>20%</b>. O preço pede uma equity mínima de <b>25%</b>.',
          '20% é <b>menor</b> que 25%: <b>desista</b>. Você completa ~1 vez a cada 5, mas o preço pede 1 a cada 4.',
          'Imagine pagar 100 vezes: ganha umas 20, levando 30 cada (600); perde umas 80, 10 cada (800). Saldo: <b>−200</b> em 100 vezes.',
          'Se ele apostasse só 5, o preço cairia para 5 ÷ 30 = 17%, e aí pagar <b>daria lucro</b>.',
          'No flop, sem all-in, este treino conta só a próxima carta. O de Pós-flop usa a média entre ver uma e ver as duas: quando fica por pouco, o mesmo draw pode ter outra resposta lá.',
        ] },
      { t: 'No torneio, o preço sobe perto do prêmio', only: 'tournament', html: `<p>No torneio, a aposta costuma ser <b>all-in</b>. Aí você vê turn e river (regra do 4), mas perder significa sair do torneio.</p>`,
        steps: [
          'Longe do dinheiro: fichas ≈ dinheiro. Use ' + (SO ? 'a conta que você acabou de ver.' : 'a mesma conta do cash.'),
          'Perto da premiação (bolha, mesa final): perder fichas custa mais do que ganhar rende. O app mostra a <b>equity necessária pelo ICM</b>, que é maior que a de fichas.',
          'Exemplo: em fichas você precisaria de 40%; na bolha, uns 50%. Um draw de 45% paga no começo do torneio e desiste na bolha.',
        ] },
      { t: 'Tente você', try: { q: 'Pote de 30 BB. O vilão aposta 15 BB (não é all-in). Você tem uma sequência aberta no turn (8 outs). O que fazer?',
          opts: [['Pagar', false], ['Desistir', true]],
          why: 'Pote final = 30 + 15 + 15 = 60. Preço = 15 ÷ 60 = 25%. Sua chance com 8 outs e uma carta: 8 ÷ 46 ≈ 17% (regra do 2: 16%). 17% é menor que 25%: desista.' } },
    ],
  });

  // ======================= PRÉ-FLOP =======================
  const POS9 = [['UTG', 8], ['UTG+1', 7], ['UTG+2', 6], ['LJ', 5], ['HJ', 4], ['CO', 3], ['BTN', 2], ['SB', 1]];
  const preflop = (fmt) => ({
    title: 'Pré-flop', icon: 'preflop',
    sub: SO ? 'Abrir com 20 a 40 BB, defender o BB e all-in com stack curto.' : fmt === 'tournament' ? 'Push/fold, open e all-in contra open no torneio.' : 'Com que mãos entrar, de que tamanho e como defender o BB.',
    slides: [
      { t: 'O que você vai treinar', html: `<p class="i-lead">Antes do flop você decide <b>se entra na mão</b>. A regra de ouro: <b>quanto mais jogadores ainda vão falar depois de você, menos mãos você joga</b>.</p>` +
          simple('Cada jogador atrás de você pode ter uma mão forte. Com 8 pessoas atrás, alguém quase sempre tem algo bom; com 2, raramente. É como atravessar a rua: com 8 carros vindo, só passa com muita certeza.') },
      { t: 'Posição e range', html: `<p>Clique numa posição (mesa de 9) e veja com quantas mãos ela abre. A grade mostra <b>todas as 169 mãos</b>; em azul, as que entram.</p>
          <div class="i-two"><div id="i-rng-g"></div><div><div class="i-pos">${POS9.map(([p, b]) => `<button data-pos="${b}" class="${b === 2 ? 'on' : ''}">${p}<small>${b} atrás</small></button>`).join('')}</div><div id="i-rng"></div></div></div>`,
        bind: (root) => {
          const show = (b) => {
            const set = E.parseRange((fmt === 'tournament' ? X.MTT_RFI_BY_BEHIND[b] : null) || X.RFI_BY_BEHIND[b]);
            root.querySelector('#i-rng').innerHTML = `<p class="i-live">Abre com <b>${num(E.rangePercent(set), 0)}%</b> das mãos${fmt === 'tournament' ? ' (torneio, 20 a 40 BB)' : ''}. ${b >= 6 ? 'Muita gente atrás: só mãos fortes.' : b <= 2 ? 'Pouca gente atrás: entra com muito mais mãos.' : 'Meio da mesa: range médio.'}</p>`;
            root.querySelector('#i-rng-g').innerHTML = grid(set);
            root.querySelectorAll('[data-pos]').forEach(x => x.classList.toggle('on', Number(x.dataset.pos) === b));
          };
          root.querySelectorAll('[data-pos]').forEach(x => x.onclick = () => show(Number(x.dataset.pos)));
          show(2);
        } },
      { t: 'Como ler a grade', html: `<div class="i-two"><div>${grid(E.parseRange('AA,AKs,AKo,KQs,72o'))}</div><div>`,
        steps: [
          '<b>Pares</b> ficam na diagonal: AA, KK, QQ… 22.',
          `<b>Mesmo naipe</b> ("s", de suited) ficam <b>acima</b> da diagonal: ${cards('As Ks', 'mini')} = AKs.`,
          `<b>Naipes diferentes</b> ("o", de offsuit) ficam <b>abaixo</b>: ${cards('As Kd', 'mini')} = AKo.`,
          'Exemplo marcado: AA, AKs, AKo, KQs e 72o (a pior mão do poker, lá no canto de baixo).',
        ], close: '</div></div>' },
      { t: 'Exemplo: a mesma mão em duas posições', only: 'cash', html: spot('Ks Td', '', 'Todos desistiram até você.'),
        steps: [
          'Você está no <b>UTG</b> (8 jogadores atrás). O range abre ~12% e KTo <b>não</b> está nele: <b>desista</b>.',
          'Agora você está no <b>botão</b> (só os blinds atrás). O range abre ~45% e KTo <b>está</b>: <b>abra com raise</b>.',
          'Tamanho do open: 2 BB com 4 ou mais atrás · 2,3 BB no CO · 2,5 BB no BTN · 3 BB no SB. Use o mesmo tamanho com todas as mãos.',
        ] },
      { t: 'Defesa do BB: uma conta de pot odds', only: 'cash', html: potBar([{ label: 'open do BTN', v: 2.5, cls: 'v' }, { label: 'SB', v: 0.5 }, { label: 'seu BB', v: 1 }, { label: 'seu call', v: 1.5, cls: 'h' }], 'Pote final = 2,5 + 0,5 + 1 + 1,5 = <b>5,5 BB</b>'),
        steps: [
          'O BTN abre 2,5 BB. Você, no BB, já pôs 1 BB: falta pagar <b>1,5</b>.',
          'Preço = 1,5 ÷ 5,5 = <b>27%</b>. Muitas mãos têm isso contra um range largo.',
          'Mas fora de posição você realiza só ~70% da equity. Então pague com mãos que jogam bem (conectores, Ax do mesmo naipe), e não com lixo.',
        ] },
      ...(SO ? [{ t: 'Exemplo: a mesma mão em duas posições', html: spot('Ks Td', '', 'Você tem 30 BB e todos desistiram até você.'),
        steps: [
          `Você está no <b>UTG</b> (8 jogadores atrás). O range abre ${UTG9} e KTo <b>não</b> está nele: <b>desista</b>.`,
          `Agora você está no <b>botão</b> (só os blinds atrás). O range abre ${BTN} e KTo <b>está</b>: <b>abra com raise</b>.`,
          'O open é pequeno e muda com o stack: 2 BB com ~20 BB · 2,2 BB com 25 a 35 BB · 2,3 BB com mais. Use o mesmo tamanho com todas as mãos.',
          'O <b>ante</b> (1 BB que o big blind paga por todos) aumenta o pote. Por isso, no fim da mesa, vale roubar mais vezes.',
        ] },
      { t: 'Defesa do BB: uma conta de pot odds', html: potBar([{ label: 'open do BTN', v: 2.2, cls: 'v' }, { label: 'SB', v: 0.5 }, { label: 'ante', v: 1 }, { label: 'seu BB', v: 1 }, { label: 'seu call', v: 1.2, cls: 'h' }], 'Pote final = 2,2 + 0,5 + 1 + 1 + 1,2 = <b>5,9 BB</b>'),
        steps: [
          'O BTN abre 2,2 BB. Você, no BB, já pôs 1 BB: falta pagar <b>1,2</b>.',
          'Preço = 1,2 ÷ 5,9 = <b>20%</b>. Com o ante, quase toda mão tem isso contra um range largo.',
          'Fora de posição você não aproveita toda a sua chance: umas 60% a 80% dela, conforme a mão. Pague com mãos ligadas, do mesmo naipe ou com carta alta, e largue o lixo.',
          'Quanto mais cedo a posição de quem abriu, mais forte o range dele e menos você defende.',
        ] }] : []),
      { t: 'Push/fold: all-in ou nada', only: 'tournament', html: `<p>Com <b>15 BB ou menos</b>, abrir pequeno não funciona: a jogada certa é <b>all-in ou fold</b>. O app usa tabelas de <b>Nash</b> (o range que ninguém consegue explorar).</p>` +
          `<div class="i-two"><div id="i-push-g"></div><div>` + slider('i-st', 'Seu stack', 3, 20, 1, 8) + `<div class="i-pos small-pos">${[['UTG', 8], ['HJ', 4], ['CO', 3], ['BTN', 2], ['SB', 1]].map(([p, b]) => `<button data-k="${b}" class="${b === 2 ? 'on' : ''}">${p}</button>`).join('')}</div><div id="i-push"></div></div></div>`,
        bind: (root) => {
          let k = 2;
          const near = (s) => N.stacks.reduce((a, b) => Math.abs(b - s) < Math.abs(a - s) ? b : a);
          const upd = () => {
            const s = near(Number(root.querySelector('#i-st').value)); out(root, 'i-st', s + ' BB');
            const d = N.data.bb[s][k];
            root.querySelector('#i-push').innerHTML = `<p class="i-live">Com ${s} BB e ${k} jogador${k > 1 ? 'es' : ''} atrás: all-in com <b>${num(d.pushPct, 0)}%</b> das mãos. Arraste o stack: quanto menor, mais largo o push.</p>`;
            root.querySelector('#i-push-g').innerHTML = grid(new Set(d.push));
            root.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', Number(x.dataset.k) === k));
          };
          root.querySelector('#i-st').oninput = upd;
          root.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { k = Number(x.dataset.k); upd(); });
          upd();
        } },
      { t: 'Exemplo de push', only: 'tournament', html: spot('Ac 4d', '', 'Você tem 8 BB no botão. Todos desistiram.'),
        steps: [
          'Stack curto (8 BB) e só 2 jogadores atrás (SB e BB).',
          `Na tabela de Nash, o botão com 8 BB empurra ~${num(N.data.bb[8][2].pushPct, 0)}% das mãos. A4o está dentro: <b>all-in</b>.`,
          'Por quê? Muitas vezes os blinds desistem e você leva o pote sem luta. Quando pagam, A4o ainda tem ~35–45% de chance.',
        ] },
      { t: 'Tente você', try: fmt === 'tournament'
          ? { q: 'Você tem 6 BB no UTG de uma mesa de 9 e recebe K7o. Todos atrás ainda vão falar. O que fazer?', opts: [['All-in', false], ['Fold', true]], why: `Com 8 jogadores atrás, o UTG empurra só ~${num(N.data.bb[6][8].pushPct, 0)}% das mãos mesmo com 6 BB. K7o fica de fora: alguém atrás vai ter uma mão melhor e pagar muitas vezes.` }
          : { q: 'Mesa de 9, todos desistiram e você está no UTG com A9o. O que fazer?', opts: [['Abrir com raise', false], ['Desistir', true]], why: 'Com 8 jogadores atrás, o UTG abre ~12% das mãos (pares médios, Ax do mesmo naipe, AJo+). A9o fica fora: quando alguém paga ou aumenta, você está dominado (AJ, AQ, AK).' } },
    ],
  });

  // ======================= PÓS-FLOP =======================
  const postflop = (fmt) => ({
    title: 'Pós-flop', icon: 'postflop',
    sub: 'Pagar ou desistir contra o range de quem apostou, e c-bet.',
    slides: [
      { t: 'O que você vai treinar', html: `<p class="i-lead">Alguém apostou depois do flop. Você não sabe a mão dele, então pensa no <b>range</b>: todas as mãos que ele apostaria assim.</p>` +
          simple('O mesmo par de dez é ótimo contra quem aposta com qualquer coisa e ruim contra quem só aposta com mão forte. Quem decide é o tipo de jogador.') },
      { t: 'O passo a passo', html: spot('Td Tc', 'Qs 7h 3c', 'Vilão aposta 7 num pote de 10.'),
        steps: [
          '<b>Classifique sua mão</b>: 10-10 num flop Q-7-3 é um <b>par médio</b>: ganha dos blefes e dos pares menores, perde para qualquer dama.',
          '<b>Pense no range de quem apostou</b>: começa no range pré-flop da posição dele, e cada tipo de jogador aposta com um pedaço diferente.',
          '<b>Estime sua equity</b> contra esse range (o app calcula para você na resposta).',
          '<b>Calcule o preço</b>: 7 ÷ (10 + 7 + 7) = <b>29%</b>.',
          '<b>Compare</b>: equity maior que 29%, pague; menor, desista.',
        ] },
      { t: 'O tipo de vilão muda tudo', html: `<div class="i-vs">
          <div><b>Tight</b><small>aposta só com top pair ou melhor</small>${meter(0.08, 0.29)}<p>Ele tem uma dama ou melhor. <b>Desista.</b></p></div>
          <div><b>Agressivo</b><small>aposta com pares, draws e ar</small>${meter(0.57, 0.29)}<p>Você ganha da maioria. <b>Pague.</b></p></div></div>` +
          simple('Mesma mão, mesmo board, mesmo preço. Decisões opostas. Por isso o treino mostra quem apostou.') },
      { t: 'Mais de um oponente', html: `<p>Quando outros jogadores já pagaram antes de você, duas coisas acontecem juntas:</p>`,
        steps: [
          'O <b>preço melhora</b>: o pote fica maior, então a equity necessária cai.',
          'Sua <b>equity cai muito</b>: você precisa ganhar de todo mundo. 60% contra um vira ~35% contra três.',
          'E quase ninguém blefa contra vários oponentes. Pares médios perdem valor; mãos fortes e draws fortes ganham.',
        ] },
      { t: 'C-bet: quando você abriu e o BB deu check', only: soCash, html: `<table class="t i-t"><thead><tr><th>Flop</th><th>O que fazer</th></tr></thead><tbody>
          <tr><td>Seco, com carta alta (K-7-2)</td><td>Aposta pequena (~33%) com quase tudo</td></tr>
          <tr><td>Molhado, muitos draws (J-T-8 com dois naipes)</td><td>Aposta grande (~75%) com valor e draws; check com o resto</td></tr>
          <tr><td>Médio conectado (8-7-5)</td><td>Mais check: esse flop acerta quem pagou</td></tr></tbody></table>` +
          simple('Quem tem mais mãos fortes naquele flop aposta pequeno e muito. Em flops que acertam o range de quem pagou, aposte menos vezes.') },
      ...(SO ? [{ t: 'Quando a aposta é all-in', html: `<p>No torneio, muitas apostas são <b>all-in</b>. A conta do preço é a mesma, com duas diferenças:</p>`,
        steps: [
          'Não há mais apostas depois: conte a sua chance <b>até o river</b>.',
          'Longe do prêmio, compare com o preço em fichas. Perto dele (bolha e mesa final), o app mostra a equity pedida pelo <b>ICM</b>, que é maior.',
          'Exemplo: em fichas o call pede 40%. Na bolha pode pedir 50%, porque perder tira você do torneio.',
        ] }] : []),
      { t: 'Tente você', try: { q: 'Você tem 99 num flop A-K-4. Um jogador tight aposta meio pote (preço: 25%). Sua equity contra o range dele é de ~12%. O que fazer?',
          opts: [['Pagar', false], ['Desistir', true]], why: 'O tight aposta com Ax e Kx, que ganham de 99. Sua equity (12%) é bem menor que os 25% que o preço pede: desista.' } },
    ],
  });

  // ======================= LEITURA DE RANGE =======================
  const RB = (parts) => `<div class="rbar i-rbar">${parts.map(([k, v]) => `<i class="k-${k}" style="flex:${v}" title="${v}%"></i>`).join('')}</div>`;
  const RLEG = '<div class="i-leg"><span class="k-forte"><i></i>Forte</span><span class="k-top"><i></i>Top pair</span><span class="k-mid"><i></i>Par médio</span><span class="k-draw"><i></i>Draw</span><span class="k-air"><i></i>Blefe/ar</span></div>';
  const leitura = (fmt) => ({
    title: 'Leitura de range', icon: 'leitura',
    sub: 'Descubra o que o vilão costuma ter, rua a rua.',
    slides: [
      { t: 'O que você vai treinar', html: `<p class="i-lead">Aqui o foco não é a sua mão: é <b>o que o vilão pode ter</b>. Ele abriu antes do flop, você pagou e ele continuou apostando.</p>` +
          simple('Pense num funil: ele começa com muitas mãos e, a cada aposta, sobram só as que apostariam ali. No river, sobra pouco.') },
      { t: 'Começa no pré-flop', html: `<div class="i-two"><div><b>UTG</b> (${UTG9})${grid(E.parseRange(RFI[8]))}</div><div><b>Botão</b> (${BTN})${grid(E.parseRange(RFI[2]))}</div></div>`,
        steps: ['Quem abre do UTG tem pares altos, AK, AQ e poucas mãos fracas.', `Quem abre do botão tem muito mais lixo: K5s, ${SO ? '87o' : '76o'}, Q8o…`, 'Então a mesma aposta no flop significa mais força vinda do UTG.'] },
      { t: 'Cada aposta filtra o range', html: `<p>Um <b>regular</b> que abriu do CO e apostou em todas as ruas. Mesa: K♥ 8♥ 4♣ 2♠ J♦.</p>
          <div class="i-funnel"><div><span>Flop</span>${RB([['forte', 8], ['top', 43], ['mid', 21], ['draw', 16], ['air', 12]])}</div><div><span>Turn</span>${RB([['forte', 11], ['top', 55], ['mid', 10], ['draw', 18], ['air', 6]])}</div><div><span>River</span>${RB([['forte', 25], ['top', 58], ['mid', 7], ['draw', 0], ['air', 10]])}</div></div>${RLEG}`,
        steps: ['No flop ele aposta com pares, draws e alguns blefes.', 'No turn, pares fracos e blefes param; draws continuam.', 'No river os draws <b>erraram</b>: a maioria desiste e alguns viram blefe. Sobram top pair, mãos fortes e uns 10% de blefes.', 'O agressivo, na mesma mesa, chega ao river com o dobro de blefes. O tight, com quase nenhum.'] },
      { t: 'Os tipos de vilão', html: `<table class="t i-t"><tbody>${Object.values(X.VILLAIN_TYPES).map(v => `<tr><td><b>${v.name.split(' (')[0]}</b></td><td>${v.desc}</td></tr>`).join('')}</tbody></table>` +
          simple('Tight: quase só valor, então largue mãos médias. Agressivo: muitos blefes, então pague mais.') },
      { t: 'Tente você', try: { q: 'Um jogador tight abriu do UTG e apostou flop, turn e river num board A-Q-7-3-2. O que ele mais tem?',
          opts: [['Blefes com draws que erraram', false], ['Mãos fortes e top pair (Ax bom, AQ, sets)', true], ['Pares médios como 88 e 99', false]],
          why: 'UTG tight começa forte e três apostas seguidas filtram ainda mais. Ele quase não tem pares médios (desistiriam) e blefa pouco: o range é Ax forte, AQ e sets.' } },
    ],
  });

  // ======================= EV =======================
  const ev = (fmt) => ({
    title: 'EV (valor esperado)', icon: 'ev',
    sub: SO ? 'EV de calls e blefes, MDF e o valor em dinheiro (ICM).' : fmt === 'tournament' ? 'EV em fichas e em dinheiro (ICM), com bounty.' : 'EV de calls e blefes, fold necessário e MDF.',
    slides: [
      { t: 'O que é EV', html: `<p class="i-lead">EV é quanto uma jogada ganha ou perde <b>em média</b>, se você repetir a mesma situação muitas vezes. Desistir vale 0.</p>` +
          simple('Uma moeda que paga 3 na cara e cobra 1 na coroa. Em 100 jogadas: ganha 50 × 3 = 150, perde 50 × 1 = 50. Lucro de 100, ou <b>+1 por jogada</b>. Você perde muitas vezes, mas ganha no total.') },
      { t: 'EV de pagar, passo a passo', html: potBar([{ label: 'pote', v: 20 }, { label: 'aposta dele', v: 10, cls: 'v' }], 'Você ganha 30 quando vence · perde 10 (seu call) quando perde'),
        steps: [
          'Sua mão ganha <b>30%</b> das vezes.',
          'Quando ganha: leva o pote + a aposta = <b>30 BB</b>. Quando perde: perde o call, <b>10 BB</b>.',
          'Em 100 vezes: ganha 30 × 30 = <b>900</b>; perde 70 × 10 = <b>700</b>.',
          'Saldo: +200 em 100, ou <b>EV = +2 BB</b> por vez. Pague, mesmo perdendo 7 de cada 10.',
          'Na fórmula: EV = 0,3 × 30 − 0,7 × 10 = <b>+2</b>.',
        ],
        after: slider('i-eq', 'Sua equity', 0, 60, 1, 30, '%') + '<div class="i-live" id="i-eq-live"></div>',
        bind: (root) => on(root, ['i-eq'], ({ 'i-eq': q }) => {
          out(root, 'i-eq', q + '%'); const e = q / 100, v = e * 30 - (1 - e) * 10;
          root.querySelector('#i-eq-live').innerHTML = `EV = ${num(e, 2)} × 30 − ${num(1 - e, 2)} × 10 = <b class="${v >= 0 ? 'good' : 'badc'}">${v >= 0 ? '+' : ''}${num(v, 1)} BB</b>. ${Math.abs(v) < 0.05 ? 'Empate: é o ponto de equilíbrio (25%).' : v > 0 ? 'Pagar dá lucro.' : 'Pagar dá prejuízo.'}`;
        }) },
      { t: 'EV do blefe', only: soCash, html: `<p>Você aposta <b>10</b> num pote de <b>20</b> com uma mão que nunca ganha se pagarem.</p>`,
        steps: [
          'Se ele desiste: você leva <b>+20</b>. Se paga: você perde <b>−10</b>.',
          'Quantas vezes ele precisa desistir para empatar? Risco ÷ (risco + prêmio) = 10 ÷ 30 = <b>33%</b> (1 vez a cada 3).',
          'Se ele desiste 40%: EV = 0,4 × 20 − 0,6 × 10 = <b>+2</b>. Blefe lucrativo.',
          'Contra dois oponentes, os <b>dois</b> precisam desistir: 60% × 60% = só 36%. Blefar multiway raramente funciona.',
        ],
        after: slider('i-fe', 'Vilão desiste', 0, 80, 1, 40, '%') + '<div class="i-live" id="i-fe-live"></div>',
        bind: (root) => on(root, ['i-fe'], ({ 'i-fe': f }) => {
          out(root, 'i-fe', f + '%'); const e = f / 100, v = e * 20 - (1 - e) * 10;
          root.querySelector('#i-fe-live').innerHTML = `EV do blefe = ${num(e, 2)} × 20 − ${num(1 - e, 2)} × 10 = <b class="${v >= 0 ? 'good' : 'badc'}">${v >= 0 ? '+' : ''}${num(v, 1)} BB</b>`;
        }) },
      { t: 'MDF: quanto você precisa defender', only: soCash, html: `<p>O outro lado do blefe: quando <b>você</b> enfrenta a aposta, quantas vezes precisa continuar para ele não lucrar blefando qualquer coisa?</p>` +
          slider('i-mdf', 'Aposta dele (% do pote)', 10, 200, 5, 100, '%') + '<div class="i-live" id="i-mdf-live"></div>',
        bind: (root) => on(root, ['i-mdf'], ({ 'i-mdf': b }) => {
          out(root, 'i-mdf', b + '%'); const f = b / 100, alpha = f / (1 + f);
          root.querySelector('#i-mdf-live').innerHTML = `O blefe dele precisa funcionar <b>${pct(alpha)}</b> (aposta ÷ (pote + aposta)). Então continue com pelo menos <b>${pct(1 - alpha)}</b> das suas mãos (MDF), uns ${num((1 - alpha) * 10, 1)} de cada 10.`;
        }) },
      { t: 'Torneio: fichas não são dinheiro', only: 'tournament', html: `<p>No torneio o app compara o EV em <b>fichas</b> (chip EV) com o EV em <b>dinheiro</b> (ICM).</p>`,
        steps: [
          'Exemplo: 3 jogadores, prêmios $50 e $30. Se você dobrar suas fichas, não ganha o dobro: no máximo leva $50.',
          'Mas se perder tudo, sai com $0. Perder dói mais do que ganhar ajuda.',
          'Por isso um call pode ser <b>positivo em fichas e negativo em dinheiro</b>, principalmente na bolha ou com alguém curto na mesa.',
          '<b>Bounty</b> (PKO): se você cobre o jogador e ganha, leva metade do bounty dele na hora. Isso soma ao prêmio e baixa a equity necessária.',
        ] },
      { t: 'Tente você', try: { q: 'Pote de 40 BB. O vilão aposta 20 BB. Sua mão ganha 30% das vezes. Qual o EV de pagar?',
          opts: [['−4 BB', false], ['0 BB', false], ['+4 BB', true], ['+12 BB', false]],
          why: 'Quando ganha, você leva o pote e a aposta dele: 40 + 20 = 60. Quando perde, perde o call de 20. EV = 0,3 × 60 − 0,7 × 20 = 18 − 14 = +4 BB. Em 100 vezes: +1.800 − 1.400 = +400.' } },
    ],
  });

  // ======================= FOLD, CALL OU RAISE (3-bet) =======================
  const acao = (fmt) => ({
    title: 'Fold, Call ou Raise', icon: 'acao',
    sub: fmt === 'tournament' ? 'Contra um open: pagar, desistir ou all-in (re-shove).' : 'Contra um open (3-bet) e contra uma aposta depois do flop.',
    slides: [
      { t: 'O que você vai treinar', html: `<p class="i-lead">Agora você tem <b>três</b> opções. Para escolher, pense no EV de cada uma: desistir vale 0, e você escolhe a maior.</p>
          <div class="i-acts"><span class="a-fold"><b>Fold</b>quando nem o preço nem o fold do vilão compensam</span><span class="a-call"><b>Call</b>mãos médias: ganham dos blefes e de mãos piores</span><span class="a-raise"><b>Raise</b>valor (mãos piores pagam) ou semi-blefe (draws fortes)</span></div>` },
      { t: fmt === 'tournament' ? 'Contra um open, com 12 a 25 BB' : 'O 3-bet: re-aumentar antes do flop', html: fmt === 'tournament'
          ? `<p>Alguém abriu e você tem um stack médio-curto. O "raise" aqui é <b>all-in</b> (re-shove).</p>`
          : `<p><b>3-bet</b> é o re-aumento: o BB é a 1ª aposta, o open a 2ª, o seu aumento a 3ª. Exemplo: o CO abre 2,3 BB e você, no botão, vai para ~7 BB.</p>`,
        steps: fmt === 'tournament' ? [
          'Quem abre do CO ou do botão tem um range largo, e desiste muitas vezes contra um all-in.',
          'Seu all-in ganha o pote na hora quando ele desiste (fold equity) e ainda tem chance quando ele paga.',
          `Exemplo: ${cards('Ah 9c', 'mini')} com 15 BB no BB contra open do botão: <b>all-in</b>. Contra open do UTG (range forte), o all-in já não vale.`,
          'O call aparece mais no BB, onde é barato, e com 18 BB ou mais. Nas outras posições, com pouco stack, quase sempre é all-in ou fold.',
        ] : [
          `<b>3-bet por valor</b>: mãos que ganham de quem paga. ${cards('As Qs', 'mini')} contra open do CO.`,
          `<b>3-bet blefe</b>: mãos que bloqueiam as fortes dele e jogam bem quando pagam. ${cards('Ah 5h', 'mini')} (bloqueia AA, AK).`,
          `<b>Call</b>: mãos boas demais para largar, mas que não ganham de quem paga um 3-bet. ${cards('9s 9d', 'mini')} contra open do CO.`,
          `<b>Fold</b>: mãos dominadas. ${cards('Ks Jd', 'mini')} contra open do UTG perde para AK, AJ, KQ.`,
        ] },
      ...(SO ? [{ t: 'Quando o 3-bet vem contra você', html: `<p><b>3-bet</b> é o re-aumento: o BB é a 1ª aposta, o open é a 2ª e o re-aumento é a 3ª. Exemplo: com 30 BB você abre 2,2 BB no CO e o botão vai para 5,5 BB.</p>`,
        steps: [
          `<b>All-in</b>: as mãos mais fortes, como ${cards('Qs Qd', 'mini')} e ${cards('As Kd', 'mini')}. Se ele desiste, o pote já é grande.`,
          '<b>Call</b>: mãos boas que jogam bem depois do flop, principalmente quando você vai falar por último.',
          '<b>Fold</b>: o resto do que você abriu. Desistir de parte do range contra um 3-bet é normal.',
          'Contra quem abre cedo, o 3-bet costuma ser só mão forte. Contra um open do botão, ele tem mais blefes.',
        ] }] : []),
      { t: 'Depois do flop: o semi-blefe', html: spot('9h 8h', 'Th 7c 2h', 'Flush draw + sequência aberta (~15 outs). Vilão aposta meio pote.'),
        steps: [
          '<b>Fold</b> = 0.',
          '<b>Call</b>: sua equity até o river (~54%) é muito maior que os 25% que o preço pede. Lucrativo.',
          '<b>Raise</b>: ele desiste às vezes (você leva o pote na hora) e, quando paga, você ainda tem muita equity.',
          'Os dois são positivos, mas o raise rende mais: isso é o <b>semi-blefe</b>.',
        ] },
      { t: 'Posição importa', html: simple('Em posição (falando por último) você aproveita ~90% da sua equity. Fora de posição, só ~60–75%, porque decide primeiro e às vezes larga a melhor mão. Por isso, fora de posição, pague menos e prefira o raise ou o fold.') },
      { t: 'Tente você', try: fmt === 'tournament'
          ? { q: `Você tem 14 BB no BB com KJo. O botão, que abre ${quanto(X.MTT_RFI_BY_BEHIND[2])} das mãos, abre 2 BB. O que fazer?`, opts: [['Fold', false], ['Call', false], ['All-in', true]], why: 'Contra um range largo, KJo está bem na frente da média. O all-in ganha muito quando ele desiste e ainda tem boa equity quando ele paga. Pagar também dá lucro, mas rende menos.' }
          : { q: 'O UTG abre e você está no botão com KJo. O que fazer?', opts: [['3-bet', false], ['Call', false], ['Fold', true]], why: 'O UTG tem range forte (AK, AJ, KQ, pares altos). KJo fica dominado: quando você acerta o par, muitas vezes ele tem o mesmo par com kicker melhor. Fold.' } },
    ],
  });

  // ======================= MÃO COMPLETA =======================
  const mao = (fmt) => ({
    title: 'Mão completa', icon: 'mao',
    sub: 'Uma mão inteira contra o BB, com uma decisão em cada rua.',
    slides: [
      { t: 'O que você vai treinar', html: `<p class="i-lead">Você abre antes do flop, o BB paga e você decide em <b>cada rua</b> até o river. Cada decisão vale nota, e no fim aparece o resumo da mão.</p>` +
          simple('Pense num plano: antes de apostar no flop, já imagine quais cartas do turn são boas para você e quais são ruins.') },
      { t: 'Rua a rua', html: spot('Ah Qd', 'Qs 8h 3c 6d 2s'),
        steps: [
          '<b>Pré-flop</b>: AQo no botão está no range: abra ' + (SO ? '2,2' : '2,5') + ' BB. O BB paga.',
          '<b>Flop Q-8-3</b>: top pair, kicker ótimo, board seco. C-bet pequena (~33%) por valor.',
          '<b>Turn 6</b>: carta que não muda nada. Aposte de novo (~66%): mãos piores (Qx, 8x, draws) ainda pagam.',
          '<b>River 2</b>: aposte por valor se mãos piores pagam; dê check se só mãos melhores pagariam.',
        ] },
      { t: 'O BB também joga', html: `<p class="i-lead">No turn e no river, o BB às vezes <b>aposta</b> e às vezes <b>dá check</b>. Olhe o tipo de vilão na mesa:</p><table class="t i-t"><tbody><tr><td><b>Tight</b></td><td>Aposta pouco e quase nunca blefa. Desista mais.</td></tr><tr><td><b>Regular</b></td><td>Mistura valor com alguns blefes.</td></tr><tr><td><b>Agressivo</b></td><td>Aposta muito e blefa mais. Pague mais.</td></tr></tbody></table>` +
          simple('Se os dois deram check na rua anterior, ele tenta levar o pote mais vezes. Se você apostou e ele pagou, o mais comum é ele dar check de novo.') },
      { t: 'A regra do river', html: `<table class="t i-t"><tbody><tr><td><b>Valor</b></td><td>Aposte quando <b>mãos piores pagam</b>.</td></tr><tr><td><b>Blefe</b></td><td>Aposte quando <b>mãos melhores desistem</b> (normalmente draws que erraram).</td></tr><tr><td><b>Check</b></td><td>Mãos médias: apostar só é pago por melhores e faz piores desistirem.</td></tr></tbody></table>` },
      { t: 'Tente você', try: { q: 'Você tem 77 num board K-Q-9-J-4. O BB deu check no river. O que fazer?', opts: [['Apostar por valor', false], ['Check', true]], why: '77 é mão média num board alto e conectado: qualquer K, Q, 9 ou J ganha de você, e as mãos piores (draws que erraram) não pagam. Apostar só é pago por melhores. Check.' } },
    ],
  });

  // ======================= FERRAMENTAS =======================
  const ranges = () => ({
    title: 'Monte seu range', icon: 'ranges',
    sub: 'Pinte as mãos que você jogaria e compare com a referência.',
    slides: [
      { t: 'Como funciona', html: `<div class="i-two"><div>${grid(E.parseRange('22+,A2s+,KTs+,QTs+,JTs,ATo+,KQo'))}</div><div>`,
        steps: [
          'Escolha a <b>posição</b> e o tamanho da mesa.',
          'Clique (ou arraste) nas mãos que você <b>abriria</b> com raise. Pares na diagonal, mesmo naipe acima, naipes diferentes abaixo.',
          'Clique em <b>Comparar</b>: verde = acertou, amarelo = faltou, vermelho = sobrou.',
          'Meta: passar de 90% em cada posição, começando pelo UTG e pelo botão.',
        ], close: '</div></div>' },
    ],
  });

  // ======================= SPR =======================
  const spr = (fmt) => ({
    title: 'SPR (stack-to-pot ratio)', icon: 'spr',
    sub: 'Quanto stack sobra comparado com o pote do flop, e o que isso muda.',
    slides: [
      { t: 'O que é SPR', html: `<p class="i-lead"><b>SPR</b> = stack efetivo que sobra ÷ pote no flop. Ele diz quantos "potes" ainda cabem no seu stack.</p>` +
          potBar([{ label: 'pote no flop', v: 10 }, { label: 'stack que sobra', v: 40, cls: 'v' }], 'SPR = 40 ÷ 10 = 4') +
          simple('SPR baixo: o pote já é grande perto do seu stack, e duas apostas colocam todo mundo all-in. SPR alto: ainda há muito espaço para apostar, e colocar tudo exige mão forte.') },
      { t: 'Passo a passo da conta', html: `<p>${fmt === 'tournament' ? 'Torneio, todos com 30 BB e BB ante (1 BB no pote).' : 'Cash, todos com 100 BB.'} O CO abre para ${fmt === 'tournament' ? '2,2' : '2,5'} BB e o BB paga.</p>`,
        steps: fmt === 'tournament' ? [
          'Pote: 2,2 + 2,2 (os dois) + 0,5 (SB que desistiu) + 1 (ante) = <b>5,9 BB</b>.',
          'Stack que sobra: o BB pagou 2,2 e mais 1 de ante: 30 − 2,2 − 1 = <b>26,8 BB</b>. Vale o menor stack da mão.',
          'SPR = 26,8 ÷ 5,9 ≈ <b>4,5</b> (médio).',
          'Num pote de 3-bet o pote fica bem maior e o SPR cai para perto de 1 ou 2.',
        ] : [
          'Pote: 2,5 + 2,5 (os dois) + 0,5 (SB que desistiu) = <b>5,5 BB</b>.',
          'Stack que sobra: 100 − 2,5 = <b>97,5 BB</b>.',
          'SPR = 97,5 ÷ 5,5 ≈ <b>17,7</b> (alto).',
          'Se fosse um pote de 3-bet (9 BB cada), o pote seria ~19,5 e o SPR ≈ 4,7. Pote de 4-bet: SPR perto de 1.',
        ] },
      { t: 'O que o SPR muda', html: `<table class="t i-t"><tbody><tr><td><b>Baixo</b> (menos de 4)</td><td>${X.sprZoneRows().low}</td></tr><tr><td><b>Médio</b> (4 a 10)</td><td>${X.sprZoneRows().mid}</td></tr><tr><td><b>Alto</b> (mais de 10)</td><td>${X.sprZoneRows().high}</td></tr></tbody></table>`,
        steps: ['Com SPR baixo, pagar um all-in pede pouca equity: SPR 1 → 33%, SPR 3 → 43%.', 'Atalho: equity para pagar o all-in = SPR ÷ (1 + 2 × SPR).', `Com SPR alto, quem coloca ${SO ? 'tudo' : '100 BB'} quase sempre tem mão muito forte. Por isso o mesmo top pair vale menos.`] },
      { t: 'Tente você', try: { q: 'SPR 2 no flop e você tem top pair com ás de kicker. O vilão aposta. Você aceita ir all-in?',
          opts: [['Sim, estou comprometido', true], ['Não, só controlar o pote', false]],
          why: 'Com SPR 2 o pote já é metade do seu stack: para pagar o all-in você precisa de só 40% de equity (2 ÷ 5), e top pair com ás ganha de muita coisa. Está comprometido.' } },
    ],
  });

  // ======================= ABRIR OU NÃO? =======================
  const abrir = (fmt) => ({
    title: 'Abrir ou não?', icon: 'abrir',
    sub: 'Uma mão, uma mesa de 2 a 9 jogadores e blinds de verdade: abrir ou desistir?',
    slides: [
      { t: 'O que você vai treinar', html: `<p class="i-lead">Todos desistiram até você. Você vê a mão, a mesa e os blinds em ${fmt === 'tournament' ? 'fichas' : 'dólares'}, e decide: <b>abrir</b> ou <b>desistir</b>?</p>` +
          simple('Os blinds mudam de mesa para mesa, mas o raciocínio é sempre o mesmo: converta tudo para BB, conte quem ainda fala depois de você e veja se a mão está no range.') },
      { t: 'Passo 1 · Converta para BB', html: `<p>${fmt === 'tournament' ? 'Blinds 200/400 com ante de 400. Você tem 6.000 fichas.' : 'Blinds $0,50/$1. Você tem $100.'}</p>`,
        steps: fmt === 'tournament' ? ['Stack ÷ big blind: 6.000 ÷ 400 = <b>15 BB</b>.', 'Com 15 BB ou menos, abrir é ir <b>all-in</b> (push/fold).', 'Com 20 a 60 BB e ante: open pequeno de ~2,2 BB.', SO ? 'Nos primeiros níveis, sem ante e com stack fundo, abra um pouco menos: há menos fichas para roubar.' : 'Níveis iniciais sem ante e com stack fundo: jogue quase como no cash.']
          : ['Stack ÷ big blind: $100 ÷ $1 = <b>100 BB</b>.', 'No cash o limite não muda o range: $0,50/$1 ou $5/$10, conta em BB é a mesma.', 'O tamanho do open também vem em BB: 2 a 2,5 BB, e 3 BB do SB.'] },
      { t: 'Passo 2 · Conte quem fala depois', html: `<div class="i-two"><div><b>9 jogadores, UTG</b> (${UTG9})${grid(E.parseRange(RFI[8]))}</div><div><b>Botão</b> (${BTN})${grid(E.parseRange(RFI[2]))}</div></div>`,
        steps: ['A mesa varia de 9 a 2 jogadores. O que importa é <b>quantos ainda falam depois de você</b>.', 'UTG numa mesa de 6 tem 5 atrás: abre como o LJ de uma mesa de 9.', 'Heads-up, o SB (botão) abre a grande maioria das mãos (~80%).'] },
      { t: 'Tente você', try: { q: fmt === 'tournament' ? 'Blinds 500/1.000, ante 1.000. Você tem 8.000 fichas no botão, todos desistiram. Sua mão: K8 de naipes diferentes. O que faz?' : 'Blinds $1/$2, você tem $200 e está no UTG numa mesa de 9. Sua mão: K9 de naipes diferentes. Abrir?',
          opts: fmt === 'tournament' ? [['All-in', true], ['Desistir', false]] : [['Abrir', false], ['Desistir', true]],
          why: fmt === 'tournament' ? '8.000 ÷ 1.000 = 8 BB: é push/fold. Do botão, com só os blinds atrás e ante no pote, K8o está bem dentro do range de all-in.' : '$200 ÷ $2 = 100 BB. Do UTG de 9, com 8 jogadores atrás, o range é ~12%: K9o está longe dele. Desista.' } },
    ],
  });

  const daily = () => ({
    title: 'Desafio do dia', icon: 'mix',
    sub: '5 mãos do tema do dia, cada uma mais difícil.',
    slides: [
      { t: 'Como funciona', html: simple('São 5 degraus. O 1º é fácil e o 5º é bem apertado. Errou, o desafio acaba e volta amanhã. No Windows, todo mundo recebe as mesmas mãos no mesmo dia; o celular, que é só de torneio, tem outras.'),
        steps: ['Faça a conta inteira antes de clicar, principalmente nos degraus 4 e 5.', 'Você pode parar no meio e continuar depois.', 'A chama conta quantos dias seguidos você jogou, acertando ou não.'] },
    ],
  });

  const BUILD = { potodds, preflop, postflop, leitura, ev, acao, mao, abrir, spr, ranges, daily };
  function get(module, format = 'cash') {
    const b = BUILD[module]; if (!b) return null;
    if (SO) format = 'tournament';
    const it = b(format);
    it.slides = it.slides.filter(s => !s.only || s.only === format);
    return it;
  }
  const has = (module) => !!BUILD[module];
  // Só torneio: Pré-flop e EV ganharam telas que antes só existiam na aula de cash, então têm marca própria.
  const JUNTAS = ['preflop', 'ev'];
  const key = (module, format) => ['ranges', 'daily'].includes(module) ? module : SO ? module + (JUNTAS.includes(module) ? ':torneio' : ':tournament') : `${module}:${format}`;
  // A pessoa já viu esta aula? Só torneio: a aula antiga de cash vale onde ela ensinava o mesmo; Pré-flop e EV
  // pedem as duas antigas, e Fold, Call ou Raise pede a de torneio.
  function seen(done, module, format) {
    const v = done || {};
    if (v[key(module, format)]) return true;
    if (!SO || !v[module + ':cash']) return false;
    return JUNTAS.includes(module) ? !!v[module + ':tournament'] : module !== 'acao';
  }
  return { get, has, key, seen, MODULES: Object.keys(BUILD) };
})();
if (typeof module !== 'undefined') module.exports = Intros;
