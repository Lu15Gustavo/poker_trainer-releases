// As aulas do celular: poucas telas, uma frase em cada uma e sempre algo para fazer com o dedo.
// O passo a passo por extenso continua nos guias do Aprender, e o app de Windows segue com as aulas de intros.js.
// Uma tela: t (título), p (uma frase), v (desenho parado) e faz (o que a pessoa faz; "Continuar" espera por isso).
const Licoes = (() => {
  const E = Engine, X = Exercises, N = NashData;
  const pct = (x, d = 0) => (x * 100).toFixed(d).replace('.', ',') + '%';
  const num = (x, d = 1) => Number(x.toFixed(d)).toLocaleString('pt-BR');
  const sinal = (x) => `${x > 0.04 ? '+' : x < -0.04 ? '−' : ''}${num(Math.abs(x))}`;
  const cor = (v) => `<b class="${v >= 0 ? 'good' : 'badc'}">`;

  // ---------- desenhos ----------
  const cartas = (s, cls = 'mini') => s.split(' ').map(c => Mesa.card(E.parseCard(c), cls)).join('');
  const mesa = (mao, board, nota = '') => `<div class="i-spot lz-mesa"><div><span class="small">Sua mão</span><div class="i-cards">${cartas(mao, 'lz')}</div></div>${board ? `<div><span class="small">Mesa</span><div class="i-cards">${cartas(board, 'lz')}</div></div>` : ''}${nota ? `<div class="i-note">${nota}</div>` : ''}</div>`;
  const pote = (partes) => `<div class="potbar" role="img" aria-label="${partes.map(([n, v]) => `${n} ${num(v)}`).join(', ')}">${partes.map(([n, v, c = '']) => `<span class="pb ${c}" style="flex:${v}"><b>${num(v)}</b><small>${n}</small></span>`).join('')}</div>`;
  const barras = (l) => `<div class="i-meter">${l.map(([n, v, c]) => `<div><span>${n}</span><i class="${c}" style="width:${Math.min(100, v * 100)}%"></i><b>${pct(v)}</b></div>`).join('')}</div>`;
  const chance = (tem, pede) => barras([['Sua chance', tem, 'm-eq'], ['O preço pede', pede, 'm-req']]);
  // As 169 mãos: pares na diagonal, mesmo naipe acima, naipes diferentes abaixo. botao: cada mão responde ao toque
  function grade(set, botao) {
    const R = E.RANKS; let h = `<div class="rgrid i-grid" ${botao ? 'role="group" aria-label="As 169 mãos"' : `role="img" aria-label="${Math.round(E.rangePercent(set))}% das mãos"`}>`;
    for (let i = 12; i >= 0; i--) for (let j = 12; j >= 0; j--) {
      const c = i === j ? R[i] + R[j] : i > j ? R[i] + R[j] + 's' : R[j] + R[i] + 'o', cls = `${set.has(c) ? 'in' : ''} ${i === j ? 'pair' : ''}`;
      h += botao ? `<button data-m="${c}" class="${cls}">${c}</button>` : `<span class="${cls}">${c}</span>`;
    }
    return h + '</div>';
  }
  const abre = (atras) => E.parseRange(X.MTT_RFI_BY_BEHIND[atras]), quanto = (atras) => Math.round(E.rangePercent(abre(atras)));
  // A tabela não tem todos os stacks (11 e 13 BB, por exemplo): no meio, a porcentagem é a média dos vizinhos
  function nash(bb, atras) {
    if (N.data.bb[bb]) return N.data.bb[bb][atras];
    const a = N.data.bb[Math.max(...N.stacks.filter(s => s < bb))][atras], b = N.data.bb[Math.min(...N.stacks.filter(s => s > bb))][atras];
    return { ...b, pushPct: (a.pushPct + b.pushPct) / 2 };
  }
  const funil = (l) => `<div class="rbar i-rbar" aria-hidden="true">${l.map(([k, v]) => `<i class="k-${k}" style="flex:${v}"></i>`).join('')}</div>`;
  const LEGENDA = '<div class="i-leg"><span class="k-forte"><i></i>Forte</span><span class="k-top"><i></i>Top pair</span><span class="k-mid"><i></i>Par médio</span><span class="k-draw"><i></i>Draw</span><span class="k-air"><i></i>Blefe</span></div>';

  // ---------- as aulas ----------
  const DP = ['Desistir', 'Pagar'], preco = (p, b) => b / (p + 2 * b);
  const FORCA = [['Straight flush', '9h 8h 7h 6h 5h', 'sequência do mesmo naipe'], ['Quadra', 'Kh Kd Ks Kc', 'quatro iguais'], ['Full house', 'Qh Qd Qc 7s 7h', 'trinca e par'], ['Flush', 'Ah Jh 8h 5h 2h', 'cinco do mesmo naipe'], ['Sequência', '9c 8d 7s 6h 5c', 'cinco seguidas'], ['Trinca', '8h 8d 8c', 'três iguais'], ['Dois pares', 'Js Jd 4c 4h', ''], ['Um par', 'As Ad', '']];
  const AULAS = {
    // Para quem nunca jogou: o jogo inteiro em seis telas, antes de qualquer conta
    comojoga: () => ({ title: 'Como se joga', sub: 'O poker em dois minutos, tocando.', telas: [
      { t: 'Duas suas, cinco de todos', p: 'Cada um recebe duas cartas. As da mesa abrem aos poucos, com apostas no meio.',
        faz: { tipo: 'passos', telas: [
          ['', '', 'Só você vê estas duas. Hora da primeira aposta.'],
          ['flop', 'Ah 7c 2s', 'O <b>flop</b> abre três de uma vez. Você já tem um par de Ases.'],
          ['turn', 'Ah 7c 2s Kc', 'O <b>turn</b> é a quarta. Agora são dois pares: Ases e Reis.'],
          ['river', 'Ah 7c 2s Kc 9d', 'O <b>river</b> é a última. Quem não desistiu mostra as cartas.'],
        ].map(([n, b, x]) => ({ rot: `Abrir o ${n}`, html: `${mesa('As Kd', b)}<p>${x}</p>` })), fim: 'Vale a melhor combinação de <b>cinco cartas</b> entre as sete.' } },
      { t: 'Quem ganha de quem', p: 'Da mais forte para a mais fraca. Sem nada disso, vale a carta mais alta.',
        v: `<ol class="lz-forca">${FORCA.map(([n, c, s]) => `<li><span><b>${n}</b>${s ? `<small>${s}</small>` : ''}</span><span class="i-cards">${cartas(c)}</span></li>`).join('')}</ol>` },
      { t: 'Que mão ganha?', faz: { tipo: 'raio', itens: [
        { mesa: 'Kc 9h 4s 2d 7c', q: 'Junte cada mão com a mesa.', cartas: true, ops: ['8h 8d', 'Ks 3d'], certa: 1, porque: 'Par de Reis ganha de par de oitos.' },
        { mesa: 'Qh 8h 3h 5c Js', q: 'E agora?', cartas: true, ops: ['Ah 2h', 'Qs Jd'], certa: 0, porque: 'Cinco cartas de copas são um flush, que ganha de dois pares.' },
        { mesa: 'Td 9c 8s 2h Kc', q: 'Mais uma.', cartas: true, ops: ['Ks Kd', 'Jh 7d'], certa: 1, porque: '7-8-9-10-J é sequência, e ganha da trinca de Reis.' },
      ] } },
      { t: 'Os lugares na mesa', p: 'Dois lugares apostam antes de ver as cartas. Toque em cada um.',
        faz: { tipo: 'abas', cls: 'acoes4', itens: [
          { n: 'SB', s: 'small blind', html: '<p>Paga <b>meia aposta</b> obrigatória, antes de ver as cartas.</p>' },
          { n: 'BB', s: 'big blind', html: '<p>Paga a aposta obrigatória <b>inteira</b>. Tudo no app é contado nela: 30 BB são 30 dessas.</p>' },
          { n: 'UTG', s: 'o primeiro', html: '<p>Fala antes de todos. Com tanta gente atrás, só entra com mão boa.</p>' },
          { n: 'BTN', s: 'o botão', html: '<p>Depois do flop, fala por <b>último</b>: vê o que todos fizeram. É o melhor lugar.</p>' },
        ], fim: 'A cada mão, os lugares andam uma cadeira.' } },
      { t: 'O que dá para fazer', p: 'Na sua vez, são quatro jogadas. O nome em inglês vem embaixo.',
        faz: { tipo: 'abas', cls: 'acoes3 acoes4', itens: [
          { n: 'Desistir', s: 'fold', cor: 'a-fold', html: '<p>Larga as cartas. Você só perde o que já tinha posto.</p>' },
          { n: 'Passar', s: 'check', cor: 'a-call', html: '<p>Ninguém apostou, e você também não aposta. É de graça.</p>' },
          { n: 'Pagar', s: 'call', cor: 'a-call', html: '<p>Põe o mesmo que o outro apostou e continua na mão.</p>' },
          { n: 'Aumentar', s: 'raise', cor: 'a-raise', html: '<p>Aposta mais. Os outros pagam a diferença ou desistem.</p>' },
        ], fim: 'Apostar todas as fichas é ir <b>all-in</b>.' } },
      { t: 'Sua vez', faz: { tipo: 'raio', itens: [
        { mao: 'Ah Qd', mesa: 'Qs 7h 2c', q: 'O que você tem?', ops: ['Nada', 'Um par', 'Dois pares'], certa: 1, porque: 'A sua dama com a dama da mesa: um par.' },
        { mao: '8c 3d', mesa: 'Ks Jh 5c', q: 'Sua mão é fraca, e ninguém apostou.', ops: ['Desistir', 'Passar'], certa: 1, porque: 'Passar é de graça. Só desista quando houver algo a pagar.' },
      ], fim: 'Pronto: é isso que você vai decidir em cada mão daqui.' } },
    ] }),

    potodds: () => ({ sub: 'Falta uma carta e alguém apostou. Vale pagar?', telas: [
      { t: 'Que cartas salvam você?', p: 'Você tem quatro copas e falta uma. Toque nas cartas que completam o flush.', v: mesa('Ah 7h', 'Kh 9h 2c'),
        faz: { tipo: 'toca', cartas: ['2h', 'Kd', 'Jh', '5c', 'Qh', 'As', '4h', '9s'], certa: (c) => c[1] === 'h', nao: 'Essa não é de copas.', fim: 'Cada carta que salva você é um <b>out</b>. São 13 copas e você já vê 4: sobram <b>9 outs</b>.' } },
      { t: 'Outs × 2 = sua chance', p: 'Cada out vale uns 2% por carta que ainda vai sair.',
        faz: { tipo: 'arrasta', rot: 'Seus outs', min: 1, max: 15, de: 4, alvo: 'Arraste até o flush draw: 9 outs.', ok: (v) => v === 9, vivo: (v) => `${barras([['Próxima carta', v / 47, 'm-eq']])}<p>${v} × 2 = <b>${v * 2}%</b></p>`, fim: 'Um flush draw completa <b>1 vez em cada 5</b>.' } },
      { t: 'A aposta tem um preço', p: 'O pote tem 20. Pague só quando a sua chance for maior que o preço.',
        faz: { tipo: 'arrasta', rot: 'Ele aposta', un: ' BB', min: 2, max: 20, de: 16, alvo: 'Arraste até pagar dar lucro.', ok: (v) => preco(20, v) < 9 / 47,
          vivo: (v) => `${pote([['pote', 20], ['aposta', v, 'v'], ['você paga', v, 'h']])}${chance(9 / 47, preco(20, v))}<p>Você põe ${v} para disputar ${20 + 2 * v}: ${preco(20, v) < 9 / 47 ? '<b class="good">pague</b>' : '<b class="badc">desista</b>'}.</p>`, fim: 'É essa a conta inteira: <b>o que você paga ÷ pote final</b>, comparado com a sua chance.' } },
      { t: 'Sua vez', faz: { tipo: 'raio', itens: [
        { q: 'Turn. Pote de 30, ele aposta 15. Você tem 8 outs.', ops: DP, certa: 0, porque: 'O preço é 15 ÷ 60 = 25%, e 8 outs dão uns 17%.' },
        { q: 'Turn. Pote de 40, ele aposta 10. Você tem 9 outs.', ops: DP, certa: 1, porque: 'O preço é 10 ÷ 60 = 17%, e 9 outs dão uns 20%.' },
        { q: 'Flop. Pote de 30, ele vai all-in de 20. Você tem 9 outs.', ops: DP, certa: 1, porque: 'No all-in saem duas cartas: outs × 4, uns 35%. O preço é 20 ÷ 70 = 29%.' },
      ], fim: 'Perto do prêmio do torneio, o app pede uma chance maior: perder ali custa mais.' } },
    ] }),

    preflop: () => ({ sub: 'Com que mãos entrar no pote.', telas: [
      { t: 'Quem fala depois de você?', p: 'Quanto menos gente atrás, mais mãos você joga. Toque em cada posição.',
        faz: { tipo: 'abas', itens: [['UTG', 8], ['CO', 3], ['BTN', 2]].map(([n, b]) => ({ n, s: `${b} atrás`, html: `<p>Abre com <b>${quanto(b)}%</b> das mãos, em verde.</p>${grade(abre(b))}` })), fim: 'A mesma mão é para desistir no UTG e abrir no botão (BTN).' } },
      { t: 'Abre ou desiste?', p: 'Você tem 30 BB e todos desistiram até você.', faz: { tipo: 'raio', itens: [
        { mao: 'Ks Td', q: 'Você está no UTG, com 8 jogadores atrás.', ops: ['Desistir', 'Abrir'], certa: 0, porque: `O UTG só abre ${quanto(8)}% das mãos. K-10 fica fora.` },
        { mao: 'Ks Td', q: 'Agora você está no botão, com 2 atrás.', ops: ['Desistir', 'Abrir'], certa: 1, porque: `O botão abre ${quanto(2)}% das mãos. K-10 entra.` },
      ] } },
      { t: 'Poucas fichas: tudo ou nada', p: 'Com 15 BB ou menos, a jogada é all-in ou desistir. Você está no botão.',
        faz: { tipo: 'arrasta', rot: 'Seu stack', un: ' BB', min: 3, max: 15, de: 15, alvo: 'Arraste até o all-in passar de metade das mãos.', ok: (v) => nash(v, 2).pushPct > 50, vivo: (v) => `<p>Com ${v} BB, all-in com <b>${Math.round(nash(v, 2).pushPct)}%</b> das mãos.</p>${grade(new Set(nash(v, 2).push))}`, fim: 'Quanto menor o stack, mais mãos viram all-in.' } },
      { t: 'Sua vez', faz: { tipo: 'raio', itens: [
        { mao: 'Ac 4d', q: 'Você tem 8 BB no botão. Todos desistiram.', ops: ['Desistir', 'All-in'], certa: 1, porque: `Com 8 BB o botão empurra ${Math.round(nash(8, 2).pushPct)}% das mãos.` },
        { mao: 'Kd 7c', q: 'Você tem 6 BB no UTG de uma mesa de 9.', ops: ['Desistir', 'All-in'], certa: 0, porque: 'Com 8 jogadores atrás, alguém quase sempre tem uma mão melhor.' },
        { mao: '8s 7s', q: 'Você é o BB. O botão abre para 2,2 BB e falta pagar 1,2.', ops: DP, certa: 1, porque: 'O preço é 1,2 ÷ 5,9 = 20%, e a sua mão tem uns 40% contra as dele.' },
      ] } },
    ] }),

    abrir: () => ({ sub: 'Uma mão, uma mesa e blinds de verdade.', telas: [
      { t: 'Primeiro, conte em BB', p: 'Divida as suas fichas pelo big blind. Aqui os blinds são 200/400.',
        faz: { tipo: 'arrasta', rot: 'Suas fichas', min: 2000, max: 20000, passo: 400, de: 16000, mostra: (v) => v.toLocaleString('pt-BR'), alvo: 'Arraste até virar all-in ou desistir.', ok: (v) => v / 400 <= 15,
          vivo: (v) => `<p class="lz-conta"><span>${v.toLocaleString('pt-BR')} ÷ 400</span><b>${num(v / 400)} BB</b></p><p>${v / 400 <= 15 ? 'Abrir é ir <b>all-in</b>.' : 'Dá para abrir pequeno, com uns <b>2,2 BB</b>.'}</p>`, fim: 'De 15 BB para baixo, abrir pequeno não funciona mais.' } },
      { t: 'Depois, olhe para trás', p: 'O que vale é quantos jogadores ainda falam depois de você.',
        faz: { tipo: 'arrasta', rot: 'Jogadores atrás', min: 2, max: 8, de: 8, alvo: 'Arraste até abrir mais de um terço das mãos.', ok: (v) => quanto(v) > 33, vivo: (v) => `<p>Com ${v} atrás, abra <b>${quanto(v)}%</b> das mãos.</p>${grade(abre(v))}`, fim: 'Isso vale para mesa de 9, de 6 ou de 3.' } },
      { t: 'Sua vez', p: 'Todos desistiram até você.', faz: { tipo: 'raio', itens: [
        { mao: 'Kc 8d', q: 'Blinds 500/1.000. Você tem 8.000 fichas no botão.', ops: ['Desistir', 'All-in'], certa: 1, porque: 'São 8 BB com só os blinds atrás: a mão está no range.' },
        { mao: 'Kh 9c', q: 'Blinds 100/200. Você tem 6.000 fichas no UTG de uma mesa de 9.', ops: ['Desistir', 'Abrir'], certa: 0, porque: `São 30 BB com 8 jogadores atrás: só ${quanto(8)}% das mãos entram.` },
        { mao: 'Qs 9s', q: 'Blinds 100/200. Você tem 6.000 fichas no botão.', ops: ['Desistir', 'Abrir'], certa: 1, porque: 'São 30 BB com 2 atrás: abra para uns 2,2 BB.' },
      ] } },
    ] }),

    postflop: () => ({ sub: 'Pagar ou desistir depois do flop, e quando apostar.', telas: [
      { t: 'Quem está apostando?', p: 'Mesma mão, mesmo preço: 25%. Toque em cada tipo de vilão.', v: mesa('Td Tc', 'Qs 7h 3c'),
        faz: { tipo: 'abas', itens: [['Tight', 'só mão boa', 0.08], ['Regular', 'mistura', 0.38], ['Agressivo', 'blefa muito', 0.57]].map(([n, s, q]) => ({ n, s, html: `${chance(q, 0.25)}<p>${q < 0.25 ? 'Ele quase sempre tem uma dama ou melhor: <b class="badc">desista</b>.' : q < 0.5 ? 'Já aparecem draws e pares menores: <b class="good">pague</b>.' : 'Você ganha da maioria: <b class="good">pague</b>.'}</p>` })), fim: 'Antes de olhar a sua mão, pense nas mãos dele: isso é o <b>range</b>.' } },
      { t: 'Onde apostar pequeno?', p: 'Você abriu, o BB pagou e agora passou.', faz: { tipo: 'raio', itens: [
        { q: 'Em qual flop vale apostar pequeno com quase tudo?', cartas: true, ops: ['Js Ts 8d', 'Kd 7c 2s', '8h 7d 5c'], certa: 1, porque: 'Rei alto e nada ligado: o BB raramente acertou. Nos outros dois ele acerta muito mais.' },
      ], fim: 'Essa aposta de quem abriu antes do flop se chama <b>c-bet</b>.' } },
      { t: 'Sua vez', faz: { tipo: 'raio', itens: [
        { mao: '9c 9d', mesa: 'Ah Kc 4s', q: 'Um vilão tight aposta meio pote.', ops: DP, certa: 0, porque: 'Ele tem Ás ou Rei quase sempre. Você ganha menos de 1 em cada 10.' },
        { mao: 'Ac Jd', mesa: 'Js 8h 3c', q: 'Um vilão agressivo aposta meio pote.', ops: DP, certa: 1, porque: 'Par mais alto da mesa com Ás, contra alguém que blefa muito.' },
        { mao: 'Ad 8d', mesa: 'Qs 8h 3c', q: 'Um tight aposta e outro jogador já pagou.', ops: DP, certa: 0, porque: 'Com mais gente na mão quase ninguém blefa, e o seu par do meio perde valor.' },
      ], fim: 'Se a aposta for all-in, conte a sua chance até o river.' } },
    ] }),

    leitura: () => ({ sub: 'O que o vilão costuma ter, rua a rua.', telas: [
      { t: 'O range vai afinando', p: 'Um regular abriu do CO e aposta em todas as ruas. Veja o que sobra das mãos dele.',
        faz: { tipo: 'passos', telas: [
          ['Flop', 'Kh 8h 4c', [['forte', 7], ['top', 43], ['mid', 21], ['draw', 16], ['air', 13]], 'Pares, draws de copas e alguns blefes.'],
          ['Turn', 'Kh 8h 4c 2s', [['forte', 10], ['top', 54], ['mid', 10], ['draw', 19], ['air', 7]], 'Os pares fracos param. Os draws continuam.'],
          ['River', 'Kh 8h 4c 2s Jd', [['forte', 23], ['top', 58], ['mid', 7], ['air', 12]], 'Os draws erraram: quase todos desistem, e poucos viram blefe.'],
        ].map(([n, b, r, x]) => ({ rot: `Ver o ${n.toLowerCase()}`, html: `<div class="i-spot lz-mesa"><div><span class="small">${n}</span><div class="i-cards">${cartas(b, 'lz')}</div></div></div>${funil(r)}${LEGENDA}<p>${x}</p>` })), fim: 'A cada aposta sobram menos mãos médias.' } },
      { t: 'O que ele mais tem?', faz: { tipo: 'raio', itens: [
        { mesa: 'As Qd 7c 3h 2s', q: 'Um tight abriu do UTG e apostou as três ruas.', ops: ['Mão forte', 'Blefe'], certa: 0, porque: 'UTG já começa forte, e o tight quase não blefa.' },
        { mesa: 'Kh 8h 4c 2s Jd', q: 'Um agressivo abriu do botão e apostou as três ruas.', ops: ['Só mão forte', 'Força e blefes'], certa: 1, porque: 'Os draws de copas erraram, e o agressivo continua apostando.' },
        { mesa: 'Kh 8h 4c 2s Jd', q: 'Qual destas mãos é o blefe mais natural dele?', cartas: true, ops: ['Kc Js', '8s 7s', 'Ah 5h'], certa: 2, porque: 'É o flush que não veio: não ganha passando, então aposta.' },
      ], fim: 'Contra o tight, largue mãos médias. Contra o agressivo, pague mais.' } },
    ] }),

    spr: () => ({ sub: 'Quanto stack sobra perto do pote.', telas: [
      { t: 'SPR = stack ÷ pote', p: 'O pote do flop tem 10 BB. O SPR diz quantos potes cabem no seu stack.',
        faz: { tipo: 'arrasta', rot: 'Seu stack', un: ' BB', min: 10, max: 150, passo: 5, de: 120, alvo: 'Arraste até o SPR ficar abaixo de 4.', ok: (v) => v / 10 < 4,
          vivo: (v) => `${pote([['pote', 10], ['stack', v, 'v']])}<p class="lz-conta"><span>${v} ÷ 10</span><b>SPR ${num(v / 10)}</b></p><p>${v / 10 < 4 ? '<b>Baixo</b>: um top pair bom já vale tudo.' : v / 10 <= 10 ? '<b>Médio</b>: para pôr tudo, dois pares ou melhor.' : '<b>Alto</b>: para pôr tudo, só trinca ou melhor.'}</p>`, fim: 'Quanto maior o SPR, mais forte a mão precisa ser para ir até o fim.' } },
      { t: 'Faça a conta', p: 'Todos têm 30 BB. O CO abre para 2,2 e o BB paga.', v: pote([['CO', 2.2, 'v'], ['BB', 2.2, 'h'], ['ante', 1], ['SB', 0.5]]),
        faz: { tipo: 'raio', itens: [{ q: 'Qual é o SPR no flop, mais ou menos?', ops: ['2', '4,5', '14'], certa: 1, porque: 'O BB pagou 2,2 e 1 de ante: sobram 26,8. O pote tem 5,9: 26,8 ÷ 5,9 = 4,5.' }] } },
      { t: 'Vai até o fim?', faz: { tipo: 'raio', itens: [
        { mao: 'As Qd', mesa: 'Qc 8h 3d', q: 'SPR 1,5. O vilão vai all-in.', ops: DP, certa: 1, porque: 'Top pair com Ás e SPR baixo: você está comprometido.' },
        { mao: 'As Qd', mesa: 'Qc 8h 3d', q: 'Mesma mão, agora com SPR 14. O vilão põe tudo.', ops: DP, certa: 0, porque: 'Quem arrisca 14 potes quase sempre tem dois pares ou mais.' },
        { mao: 'Ah 6h', mesa: 'Kh 9h 2c', q: 'SPR 1. O vilão vai all-in.', ops: DP, certa: 1, porque: 'Com SPR 1 o preço é 33%, e o draw de flush com Ás chega a isso.' },
      ] } },
    ] }),

    ev: () => ({ sub: 'Quanto uma jogada rende em média.', telas: [
      { t: 'Uma moeda boa', p: 'Cara paga 3 fichas, coroa cobra 1. Jogue algumas vezes.',
        faz: { tipo: 'moeda', fim: 'Você perde metade das vezes e mesmo assim lucra: na média, <b>+1 por jogada</b>. Isso é o <b>EV</b>.' } },
      { t: 'EV de pagar', p: 'Pagar custa 10. Se ganhar, você leva 30. Desistir vale 0.',
        faz: { tipo: 'arrasta', rot: 'Sua chance', un: '%', min: 5, max: 60, de: 10, alvo: 'Arraste até o EV ficar positivo.', ok: (v) => v > 25,
          vivo: (v) => { const e = v / 100 * 30 - (1 - v / 100) * 10; return `<p class="lz-conta"><span>${v}% × 30 − ${100 - v}% × 10</span>${cor(e)}${sinal(e)} BB</b></p>`; }, fim: 'Acima de 25%, pagar dá lucro, mesmo perdendo a maioria das vezes.' } },
      { t: 'EV do blefe', p: 'O blefe só precisa funcionar uma parte das vezes.',
        faz: { tipo: 'arrasta', rot: 'Sua aposta (% do pote)', un: '%', min: 25, max: 200, passo: 5, de: 50, alvo: 'Arraste até apostar o pote inteiro: 100%.', ok: (v) => v === 100,
          vivo: (v) => { const a = v / (100 + v); return `${barras([['Ele desiste', a, 'm-req'], ['Ele continua', 1 - a, 'm-eq']])}<p>O blefe se paga se ele desistir <b>${pct(a)}</b> das vezes.</p>`; }, fim: 'Vire o jogo: contra uma aposta do pote, continue com metade das suas mãos. Essa defesa é o <b>MDF</b>.' } },
      { t: 'Sua vez', faz: { tipo: 'raio', itens: [
        { q: 'Pote de 40, ele aposta 20. Você ganha 30% das vezes.', ops: DP, certa: 1, porque: '30% × 60 − 70% × 20 = +4 BB.' },
        { q: 'Você blefa 10 num pote de 20. Ele desiste 25% das vezes.', ops: ['Dá lucro', 'Dá prejuízo'], certa: 1, porque: 'Precisava funcionar 33% das vezes: 10 ÷ 30.' },
        { q: 'Na bolha, pagar rende +0,2 BB em fichas e −$4 em prêmio.', ops: DP, certa: 0, porque: 'No torneio vale o prêmio: cair agora custa mais do que dobrar rende.' },
      ], fim: 'Essa conta de fichas para prêmio se chama <b>ICM</b>, e o app faz por você.' } },
    ] }),

    acao: () => ({ sub: 'Três botões: qual rende mais?', telas: [
      { t: 'Quando usar cada um', p: 'Toque nos três.',
        faz: { tipo: 'abas', cls: 'acoes3', itens: [
          { n: 'Desistir', s: 'fold', cor: 'a-fold', html: '<p>Nem o preço nem um blefe compensam. Vale <b>0</b>, e às vezes 0 é o melhor.</p>' },
          { n: 'Pagar', s: 'call', cor: 'a-call', html: '<p>Mão média: ganha dos blefes, mas não quer um pote enorme.</p>' },
          { n: 'Aumentar', s: 'raise', cor: 'a-raise', html: '<p>Mãos piores pagam, ou mãos melhores desistem.</p>' },
        ], fim: 'Escolha sempre o maior EV dos três.' } },
      { t: 'Alguém abriu', p: 'Com 12 a 25 BB, aumentar costuma ser ir all-in.', faz: { tipo: 'raio', itens: [
        { mao: 'Ah 9c', q: '15 BB no BB. Quem abriu foi o botão.', ops: ['Desistir', 'All-in'], certa: 1, porque: 'O botão abre muita mão fraca e desiste bastante.' },
        { mao: 'Ah 9c', q: '15 BB no HJ. Quem abriu foi o UTG.', ops: ['Desistir', 'All-in'], certa: 0, porque: 'O UTG abre pouco e forte: o seu Ás costuma estar dominado.' },
        { mao: 'Qs Qd', q: 'Com 30 BB, você abriu do CO e o BB aumentou de novo.', ops: ['Desistir', 'All-in'], certa: 1, porque: 'Só AA e KK ganham de você, e o pote já é grande.' },
      ], fim: 'Aumentar por cima de quem abriu se chama <b>3-bet</b>.' } },
      { t: 'O semi-blefe', p: 'Faltam copas ou uma ponta da sequência: uns 15 outs. Ele aposta meio pote.', v: mesa('9h 8h', 'Th 7c 2h'), faz: { tipo: 'raio', itens: [
        { q: 'Qual rende mais?', ops: ['Desistir', 'Pagar', 'Aumentar'], certa: 2, perto: [1], porque: 'Às vezes ele desiste na hora. E, se pagar, você ainda ganha mais da metade.' },
      ], fim: 'Pagar também dá lucro aqui. Aumentar dá mais.' } },
    ] }),

    mao: () => ({ sub: 'Uma mão inteira, do pré-flop ao river.', telas: [
      { t: 'Uma mão, quatro decisões', p: 'Você está no botão com A-Q. Siga a mão.',
        faz: { tipo: 'passos', telas: [
          ['pré-flop', '', 'Está no range: <b>abra</b> para uns 2,2 BB. O BB paga.'],
          ['flop', 'Qs 8h 3c', 'Par de damas com Ás, mesa seca: <b>aposte pequeno</b>.'],
          ['turn', 'Qs 8h 3c 6d', 'Nada mudou: <b>aposte de novo</b>, maior. Mãos piores ainda pagam.'],
          ['river', 'Qs 8h 3c 6d 2s', 'Uma dama pior ainda paga: <b>aposte</b> mais uma vez.'],
        ].map(([n, b, x]) => ({ rot: `Ver o ${n}`, html: `${mesa('Ah Qd', b)}<p>${x}</p>` })), fim: 'Pense no plano antes de apostar: quais cartas são boas para você?' } },
      { t: 'E se o BB apostar?', p: 'Olhe o tipo de vilão escrito na mesa.',
        faz: { tipo: 'abas', itens: [
          { n: 'Tight', s: 'quase não blefa', html: '<p><b class="badc">Desista mais.</b> Se ele apostou, ele tem.</p>' },
          { n: 'Regular', s: 'mistura', html: '<p><b>Faça a conta</b> do preço contra a sua chance.</p>' },
          { n: 'Agressivo', s: 'blefa muito', html: '<p><b class="good">Pague mais.</b> O seu par médio ganha dos blefes.</p>' },
        ] } },
      { t: 'No river', p: 'O BB passou. Aposta ou passa?', faz: { tipo: 'raio', itens: [
        { mao: 'As Kd', mesa: 'Kc 9h 5s 3d 2h', q: 'Par mais alto com Ás.', ops: ['Passar', 'Apostar'], certa: 1, porque: 'Reis piores e pares menores pagam: é aposta por valor.' },
        { mao: '7s 7d', mesa: 'Kc Qh 9s Jd 4h', q: 'Um par pequeno numa mesa alta.', ops: ['Passar', 'Apostar'], certa: 0, porque: 'Só mãos melhores pagam. Passe e veja quem ganha.' },
        { mao: '6h 5h', mesa: 'Ah Kh 9c 2s 3d', q: 'O flush não veio, e ele mostrou fraqueza a mão toda.', ops: ['Passar', 'Apostar'], certa: 1, porque: 'Sem par você nunca ganha passando. O blefe faz mãos melhores desistirem.' },
      ] } },
    ] }),

    ranges: () => ({ sub: 'Pinte as mãos que você jogaria.', telas: [
      { t: 'Como ler a grade', p: 'Pares na diagonal, mesmo naipe (s) acima, naipes diferentes (o) abaixo.',
        faz: { tipo: 'acha', alvos: [['AKs', 'As Ks'], ['QQ', 'Qs Qh'], ['72o', '7h 2c']], fim: 'Agora pinte as mãos que você <b>abriria</b> e toque em <b>Conferir</b>.' } },
    ] }),

    daily: () => ({ sub: '5 mãos, cada uma mais difícil.', telas: [
      { t: 'Suba os 5 degraus', p: 'As duas primeiras são fáceis. Errou, acabou, e amanhã tem outro. As mãos são as mesmas em todos os celulares.', v: '<div class="lz-degraus" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>' },
    ] }),
  };

  const get = (module) => { if (!AULAS[module]) return null; const a = AULAS[module](); return { title: a.title || (X.MODULES[module] ? X.MODULES[module].name : module === 'daily' ? 'Desafio do dia' : 'Monte seu range'), sub: a.sub, slides: a.telas }; };

  // ---------- o que a pessoa faz em cada tela ----------
  // html(f) desenha; liga(el, f, a) põe para funcionar. a.passo(rótulo, fn): o botão dourado anda dentro da tela; a.fim(): ele segue a aula
  const diz = (f) => `<p class="lz-diz" aria-live="polite">${f.alvo || ''}</p>`;
  const fala = (el, txt, bom) => { const d = el.querySelector('.lz-diz'); d.innerHTML = txt || ''; d.className = `lz-diz ${bom === true ? 'ok' : bom || ''}`; };
  const TIPOS = {
    toca: {
      html: (f) => `<div class="lz-cartas">${f.cartas.map(c => `<button data-c="${c}">${cartas(c, 'lz')}</button>`).join('')}</div>${diz({ alvo: `Faltam ${f.cartas.filter(f.certa).length}` })}`,
      liga(el, f, a) {
        let falta = f.cartas.filter(f.certa).length;
        el.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => {
          if (b.disabled || !falta) return;
          if (!f.certa(b.dataset.c)) { UI.fx.bad(); b.classList.remove('nao'); void b.offsetWidth; b.classList.add('nao'); return fala(el, f.nao); }
          b.disabled = true; b.classList.add('ok'); falta--; UI.fx.ok();
          if (falta) fala(el, falta === 1 ? 'Falta 1' : `Faltam ${falta}`); else { fala(el, f.fim, true); a.fim(); }
        }; });
      },
    },
    arrasta: {
      html: (f) => `<p class="lz-alvo">${f.alvo}</p><label class="i-slider"><span>${f.rot}</span><input type="range" min="${f.min}" max="${f.max}" step="${f.passo || 1}" value="${f.de}"><output></output></label><div class="lz-vivo"></div>${diz({})}`,
      liga(el, f, a) {
        const i = el.querySelector('input'), o = el.querySelector('output'), v = el.querySelector('.lz-vivo'); let foi = false;
        const muda = () => { const x = Number(i.value); o.textContent = f.mostra ? f.mostra(x) : x + (f.un || ''); i.setAttribute('aria-valuetext', o.textContent); v.innerHTML = f.vivo(x); if (!foi && f.ok(x)) { foi = true; UI.fx.ok(); fala(el, f.fim, true); a.fim(); } };
        i.oninput = muda; muda();
      },
    },
    abas: {
      html: (f) => `<div class="i-pos lz-abas ${f.cls || ''}" role="group">${f.itens.map((x, k) => `<button data-k="${k}" class="${x.cor || ''}" aria-pressed="false">${x.n}<small>${x.s}</small></button>`).join('')}</div><div class="lz-vivo" aria-live="polite"></div>${diz(f)}`,
      liga(el, f, a) {
        const vistas = new Set();
        el.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => {
          const k = Number(b.dataset.k), v = el.querySelector('.lz-vivo'); UI.fx.tap();
          el.querySelectorAll('[data-k]').forEach(x => { const eu = x === b; x.classList.toggle('on', eu); x.setAttribute('aria-pressed', eu); }); b.classList.add('visto');
          v.innerHTML = f.itens[k].html; v.classList.remove('entra'); void v.offsetWidth; v.classList.add('entra');
          if (vistas.size === f.itens.length) return; vistas.add(k);
          if (vistas.size === f.itens.length) { if (f.fim) fala(el, f.fim, true); a.fim(); }
        }; });
      },
    },
    passos: {
      html: (f) => `<div class="lz-vivo" aria-live="polite">${f.telas[0].html}</div>${diz(f)}`,
      liga(el, f, a) {
        let k = 0; const v = el.querySelector('.lz-vivo');
        const vai = () => { if (k === f.telas.length - 1) { if (f.fim) fala(el, f.fim, true); return a.fim(); }
          a.passo(f.telas[k + 1].rot, () => { k++; v.innerHTML = f.telas[k].html; v.classList.remove('entra'); void v.offsetWidth; v.classList.add('entra'); vai(); }); };
        vai();
      },
    },
    // Mãos rápidas, uma por vez, com a resposta na hora
    raio: {
      // ao: avisa cada resposta. naosei: mais uma opção, para quem prefere não chutar (o quiz da primeira vez)
      html: () => '<div class="lz-raio"></div><p class="lz-diz" aria-live="polite"></p>',
      liga(el, f, a) {
        const box = el.querySelector('.lz-raio'), n = f.itens.length; let k = 0;
        const op = (x, i) => x.cartas ? `<span class="lz-op">${cartas(x.ops[i])}</span>` : UI.esc(x.ops[i]);
        const mostra = () => {
          const x = f.itens[k];
          box.innerHTML = `${n > 1 ? `<span class="lz-n num">${k + 1} de ${n}</span>` : ''}${x.mao ? mesa(x.mao, x.mesa) : x.mesa ? `<div class="i-spot lz-mesa"><div class="i-cards">${cartas(x.mesa, 'lz')}</div></div>` : ''}<p class="i-q" tabindex="-1">${x.q}</p><div class="lz-ops ${x.cartas || x.ops.some(o => o.length > 14) ? 'larga' : x.ops.length === 3 ? 'tres' : ''}">${x.ops.map((_, i) => `<button class="qopt" data-o="${i}">${op(x, i)}</button>`).join('')}${f.naosei ? '<button class="qopt idk" data-o="-1">Não sei</button>' : ''}</div>`;
          box.classList.remove('entra'); void box.offsetWidth; box.classList.add('entra'); fala(el, '');
          if (k) { a.espera(); box.querySelector('.i-q').focus({ preventScroll: true }); }
          box.querySelectorAll('[data-o]').forEach(b => { b.onclick = () => {
            const i = Number(b.dataset.o), ok = i === x.certa; UI.fx[ok ? 'ok' : 'bad']();
            box.querySelectorAll('[data-o]').forEach((y) => { const j = Number(y.dataset.o); y.disabled = true; y.classList.toggle('right', j === x.certa); y.classList.toggle('wrong', j === i && !ok); if (j === x.certa || (j === i && i >= 0)) y.insertAdjacentHTML('beforeend', `${Art.icon(j === x.certa ? 'check' : 'x')}<span class="sr-only">${j === x.certa ? ', certa' : ', sua resposta'}</span>`); });
            if (f.ao) f.ao(ok);
            const ultima = k === n - 1;
            fala(el, `<b>${ok ? 'Isso!' : i < 0 ? 'Sem problema.' : perto(x, i) ? 'Quase.' : 'Não foi essa.'}</b> ${x.porque}${ultima && f.fim ? `<span class="lz-fim">${f.fim}</span>` : ''}`, ok || (i < 0 && 'neutra'));
            if (ultima) a.fim(); else a.passo('Próxima', () => { k++; mostra(); });
          }; });
        };
        mostra();
      },
    },
    moeda: {
      html: () => '<div class="lz-moeda"><button class="lz-cara" aria-label="Jogar a moeda 10 vezes"><i>+3</i></button><p class="lz-conta"><span class="num">0 jogadas</span><b class="num">0</b></p></div><p class="lz-diz" aria-live="polite">Toque na moeda: cada toque joga 10 vezes.</p>',
      liga(el, f, a) {
        const m = el.querySelector('.lz-cara'), face = m.querySelector('i'); let n = 0, tot = 0, soma = 0, girando = false, foi = false;
        m.onclick = () => {
          if (girando) return; girando = true; UI.fx.tap(); let caras = 0;
          for (let i = 0; i < 10; i++) if (Math.random() < 0.5) caras++;
          n += 10; soma += caras; tot += caras * 3 - (10 - caras); m.classList.remove('lz-vira'); void m.offsetWidth; m.classList.add('lz-vira');
          setTimeout(() => {
            girando = false; const cara = Math.random() < 0.5; face.textContent = cara ? '+3' : '−1'; m.classList.toggle('coroa', !cara);
            el.querySelector('.lz-conta').innerHTML = `<span class="num">${n} jogadas: ${soma} caras, ${n - soma} coroas</span>${cor(tot).replace('class="', 'class="num ')}${sinal(tot)}</b>`;
            if (n >= 30 && !foi) { foi = true; UI.fx.ok(); fala(el, f.fim, true); a.fim(); } else if (!foi) fala(el, `Média até aqui: <b>${sinal(tot / n)}</b> por jogada. Jogue mais ${3 - n / 10 === 1 ? 'uma vez' : 'duas vezes'}.`);
          }, UI.still() ? 0 : 520);
        };
      },
    },
    acha: {
      html: (f) => `${diz({})}${grade(new Set(), true)}`,
      liga(el, f, a) {
        let k = 0; const pede = () => fala(el, `Ache <b>${f.alvos[k][0]}</b>: ${cartas(f.alvos[k][1])}`); pede();
        el.querySelector('.rgrid').onclick = (e) => {
          const b = e.target.closest('[data-m]'); if (!b || k >= f.alvos.length) return;
          if (b.dataset.m !== f.alvos[k][0]) { UI.fx.bad(); return fala(el, `Essa é ${b.dataset.m}. Ache <b>${f.alvos[k][0]}</b>: ${cartas(f.alvos[k][1])}`); }
          UI.fx.ok(); b.classList.add('in'); k++; if (k < f.alvos.length) pede(); else { fala(el, f.fim, true); a.fim(); }
        };
      },
    },
  };
  // "Quase" só quando passou perto: o número vizinho do certo, ou uma resposta que a própria pergunta marca (perto)
  const numero = (t) => { const m = /[+−-]?\d[\d.]*(?:,\d+)?/.exec(String(t)); return m ? parseFloat(m[0].replace('−', '-').replace(/\./g, '').replace(',', '.')) : NaN; };
  function perto(x, i) {
    if (i < 0 || i === x.certa) return false;
    if (x.perto) return x.perto.includes(i);
    const v = x.cartas || x.ops.length < 3 ? [] : x.ops.map(numero);
    if (!v.length || v.some(n => !Number.isFinite(n))) return false;
    const d = v.map(n => Math.abs(n - v[x.certa]));
    return d.every((k, j) => j === x.certa || k >= d[i]);
  }
  const html = (f) => `<div class="faz faz-${f.tipo}">${TIPOS[f.tipo].html(f)}</div>`;
  const liga = (el, f, a) => TIPOS[f.tipo].liga(el, f, a);

  return { get, html, liga, perto, mesa, cartas, preco, TIPOS: Object.keys(TIPOS), MODULES: Object.keys(AULAS) };
})();
