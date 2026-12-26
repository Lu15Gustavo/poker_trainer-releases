// Mini tutorial: como ler a mesa e como calcular cada conceito usado no treino.
const Tutorial = (() => {
  const no = typeof module !== 'undefined'; // no Node (Windows, processo principal) os módulos vêm por require
  const X = no ? require('./exercises.js') : Exercises, E = no ? require('./engine.js') : Engine, N = no ? require('./nash-data.js') : NashData;
  const SO = E.SO_TORNEIO; // só torneio (app de celular): ranges, exemplos e contas de torneio
  const pct = (x, d = 1) => (x * 100).toFixed(d).replace('.', ',') + '%';
  const num = (x, d = 1) => Number(x.toFixed(d)).toLocaleString('pt-BR');
  // "50.000" é cinquenta mil: o ponto antes de três algarismos é de milhar, e não decimal ("0.125" continua decimal)
  const milhar = (s) => /^\s*-?0\./.test(s) ? s : s.replace(/\.(?=\d{3}(\D|$))/g, '');
  const val = (root, id) => parseFloat(milhar(String(root.querySelector('#' + id).value)).replace(',', '.')) || 0;
  // Uma lista de números: "40, 25, 15", "40 25 15", "40;25;15" ou "40,25,15". Havendo outro separador, a vírgula colada é decimal
  const lista = (s) => { s = String(s).trim(); return (/[;\s]/.test(s) ? s.split(/\s*;\s*|,?\s+/) : s.split(',')).filter(x => x.trim()).map(x => Number(milhar(x).replace(',', '.'))).filter(x => x >= 0); };

  const abre = (atras) => `~${Math.round(E.rangePercent(E.parseRange(X.MTT_RFI_BY_BEHIND[atras])))}%`;
  const BEHIND_LABEL = { 8: '8 (UTG numa mesa de 9)', 7: '7', 6: '6', 5: '5 (UTG numa mesa de 6)', 4: '4 (HJ)', 3: '3 (CO)', 2: '2 (BTN)', 1: '1 (SB)', HU: 'Heads-up (SB/BTN)' };

  function rangeGrid(rangeOrSet) {
    const set = typeof rangeOrSet === 'string' ? E.parseRange(rangeOrSet) : rangeOrSet;
    const R = E.RANKS;
    let h = '<div class="rgrid">';
    for (let i = 12; i >= 0; i--) for (let j = 12; j >= 0; j--) {
      const cls = i === j ? R[i] + R[j] : i > j ? R[i] + R[j] + 's' : R[j] + R[i] + 'o';
      h += `<span class="${set.has(cls) ? 'in' : ''} ${i === j ? 'pair' : ''}">${cls}</span>`;
    }
    return h + '</div>';
  }

  // blocos didáticos: "em palavras simples" e exemplo passo a passo
  const plain = (html) => `<div class="plain"><b>Em palavras simples</b><p>${html}</p></div>`;
  const example = (title, steps, end = '') => `<div class="worked"><b>${title}</b><ol class="steps">${steps.map(x => `<li>${x}</li>`).join('')}</ol>${end ? `<p class="wend">${end}</p>` : ''}</div>`;

  const TOPICS = [
    {
      id: 'mesa', title: 'Lendo a mesa',
      html: () => `
        <p>Toda situação do treino aparece numa mesa de <b>2 a 9 jogadores</b>. Você está sempre embaixo, no centro, com borda azul.</p>
        <h3>O que cada assento mostra</h3>
        <ul>
          <li><b>Posição</b> (logo abaixo das cartas): UTG, LJ, HJ, CO, BTN, SB, BB…</li>
          <li><b>Stack</b>: quantas fichas o jogador ainda tem${SO ? ', em big blinds (BB). Nas opções do treino dá para trocar para fichas.' : ', em big blinds (BB).'}</li>
          ${SO ? `<li><b>Ação</b>: <b>Aposta</b> apostou · <b>Aumentou</b> subiu a aposta · <b>Pagou</b> pagou a aposta · <b>Passou</b> não apostou · <b>All-in</b> apostou tudo. Quem desistiu fica apagado, sem cartas; quem ainda vai falar não tem etiqueta.</li>` : `<li><b>Ação</b>: <span class="tag fold">Fold</span> desistiu · <span class="tag bet">Aposta</span> apostou · <span class="tag call">Pagou</span> pagou a aposta · <span class="tag allin">All-in</span> apostou tudo · <span class="tag">Aguardando</span> ainda vai falar.</li>`}
          <li>As fichas na frente do jogador são o que ele colocou <b>nesta rodada</b>. O <b>pote</b> no centro é o que já estava lá antes.</li>
          <li>O botão <b>D</b> marca o dealer. O SB (0,5 BB) e o BB (1 BB) ficam logo à esquerda dele.</li>
        </ul>
        <h3>Posições por tamanho de mesa</h3>
        <table class="t"><thead><tr><th>Jogadores</th><th>Ordem de ação no pré-flop</th></tr></thead><tbody>
        ${Object.entries(X.POSITIONS).reverse().map(([n, p]) => `<tr><td>${n}</td><td>${n === '2' ? 'SB/BTN → BB (heads-up: o botão paga o small blind)' : p.join(' → ')}</td></tr>`).join('')}
        </tbody></table>
        <p class="small">Depois do flop, a ordem muda: começa no SB e o BTN fala por último. Falar por último (estar "em posição") é uma vantagem, porque você vê o que os outros fizeram.</p>`,
    },
    {
      id: 'potodds', title: 'Pot odds e outs',
      html: () => `
        ${plain('Pot odds são o <b>preço</b> da aposta. Imagine uma rifa: você paga 10 por um bilhete e o prêmio é 40. Só vale a pena se você ganhar pelo menos 1 vez a cada 4. No poker é igual: compare o quanto você paga com o tamanho do pote que pode levar.')}
        <div class="formula">Equity necessária = valor a pagar ÷ pote final</div>
        <p>O <b>pote final</b> é tudo o que vai estar no pote se você pagar: pote antes da aposta + aposta do vilão + o que cada outro jogador pagou + <b>o seu call</b> (o erro mais comum é esquecer este).</p>
        ${example('Exemplo passo a passo', [
          'O pote tem <b>20 BB</b>. O vilão aposta <b>10 BB</b>. Agora é você.',
          'Se você pagar, o pote final fica 20 + 10 (dele) + 10 (seu) = <b>40 BB</b>.',
          'Você paga 10 para disputar 40: 10 ÷ 40 = <b>25%</b>.',
          'Tradução: você precisa ganhar a mão <b>1 vez a cada 4</b>. Se ganha mais que isso, pagar dá lucro.',
        ], 'E se um terceiro jogador também pagar os 10 antes de você? O pote final vira 50 e o preço cai para 10 ÷ 50 = 20% (1 em cada 5). Mais gente no pote = preço melhor.')}
        <h3>Como saber se você ganha "1 em cada 4"?</h3>
        <p>Quando você tem um draw (uma mão que ainda precisa melhorar), conte os <b>outs</b>: as cartas que fazem sua mão. Cada out vale ~2% por carta que falta sair.</p>
        ${example('Exemplo com flush draw', [
          'Você tem A♥ 7♥ e, no turn, a mesa é K♥ 9♥ 2♣ 5♠. Faltam 9 copas no baralho: <b>9 outs</b>.',
          'O vilão aposta 10 num pote de 20 e só falta uma carta: 9 × 2 = <b>~18%</b> (a conta exata é 9 ÷ 46 = 20%).',
          'O preço é 25% (veja o exemplo acima). 20% é <b>menor</b> que 25%.',
          'Conclusão: <b>desista</b>. Você acerta o flush ~1 vez a cada 5, mas o preço pede 1 vez a cada 4.',
        ], 'Se ele tivesse apostado só 5 (¼ do pote), o preço seria 5 ÷ 30 = 17%, menor que os seus 20%: aí pagar vale.')}
        <p class="small">No flop, quando a aposta não é all-in, o treino de Pot Odds conta só a próxima carta, porque no turn vem outra aposta. No treino de Pós-flop, a conta usa a média entre ver uma e ver as duas cartas: por isso o mesmo draw pode dar "desista" num e "pague" no outro quando fica por pouco.</p>
        <h3>Atalho heads-up</h3>
        <table class="t"><thead><tr><th>Aposta</th><th>Equity necessária</th></tr></thead><tbody>
          ${[0.25, 0.33, 0.5, 0.66, 0.75, 1, 1.5, 2].map(f => `<tr><td>${Math.round(f * 100)}% do pote</td><td>${pct(f / (1 + 2 * f))}</td></tr>`).join('')}
        </tbody></table>
        <h3>Contando outs</h3>
        <p><b>Outs</b> são as cartas que transformam sua mão na vencedora. Draws comuns:</p>
        <table class="t"><thead><tr><th>Draw</th><th>Outs</th><th>1 carta (×2)</th><th>2 cartas (×4)</th></tr></thead><tbody>
          ${[['Flush draw', 9], ['Sequência aberta (open-ended)', 8], ['Sequência por dentro (gutshot)', 4], ['Flush draw + open-ended', 15], ['Duas overcards', 6]].map(([d, o]) => `<tr><td>${d}</td><td>${o}</td><td>${pct(o / 46)}</td><td>${pct(1 - (47 - o) / 47 * (46 - o) / 46)}</td></tr>`).join('')}
        </tbody></table>
        <p class="small"><b>Duas overcards</b> só somam 6 outs quando um par basta para ganhar. Contra quem já tem dois pares ou trinca elas não salvam você, e por isso o treino não cobra essa conta.</p>
        <p><b>Regra do 2 e do 4:</b> multiplique os outs por 2 quando falta ver uma carta (ou quando a aposta não é all-in), e por 4 quando você vai ver turn e river (all-in no flop).</p>
        <p>Decisão: se sua equity é <b>maior</b> que a necessária, pague. Se é menor, desista. No torneio, perto da premiação o ICM pede mais equity (veja "Torneio e ICM").</p>
        <p class="small"><b>Implied odds:</b> com draws escondidos você ainda ganha fichas nas próximas ruas quando acerta, então pode pagar um pouco abaixo do preço. <b>Reverse implied odds:</b> com draws fracos (ex.: flush baixo) você perde mais quando acerta e o outro tem melhor.</p>
        <div class="calc">
          <h3>Calculadora</h3>
          <div class="calc-row">
            <label>Pote (BB)<input id="po-pot" value="20"></label>
            <label>Aposta (BB)<input id="po-bet" value="10"></label>
            <label>Quem já pagou<input id="po-callers" value="0"></label>
            <label>Seus outs<input id="po-outs" value="9"></label>
          </div>
          <div class="calc-out" id="po-out"></div>
        </div>`,
      bind: (root) => {
        const upd = () => {
          const pot = val(root, 'po-pot'), bet = val(root, 'po-bet'), k = val(root, 'po-callers'), outs = val(root, 'po-outs');
          if (['po-pot', 'po-bet'].some(id => !(val(root, id) > 0))) { root.querySelector('#po-out').textContent = 'Preencha o pote e a aposta para ver a conta.'; return; }
          if (outs < 0 || outs > 47 || k < 0 || k > 8) { root.querySelector('#po-out').textContent = outs < 0 || outs > 47 ? 'Os outs vão de 0 a 47: são as cartas que você não vê no flop.' : 'Quem já pagou vai de 0 a 8 jogadores.'; return; }
          const req = bet / (pot + bet * (k + 2));
          const e1 = Math.min(1, outs / 46), e2 = 1 - (47 - outs) / 47 * (46 - outs) / 46;
          root.querySelector('#po-out').innerHTML = `Pote final: <b>${num(pot + bet * (k + 2))} BB</b> · Equity necessária: <b>${pct(req)}</b><br>` +
            `Sua equity com ${outs} outs: <b>${pct(e1)}</b> (uma carta) ou <b>${pct(e2)}</b> (turn + river) → ` +
            `${e1 >= req ? '<span class="good">pagar vale a pena</span>' : e2 >= req ? '<span class="meh">só vale se for all-in no flop</span>' : '<span class="badc">desistir</span>'}`;
        };
        root.querySelectorAll('.calc input').forEach(i => i.oninput = upd); upd();
      },
    },
    {
      id: 'preflop', title: 'Pré-flop e ranges',
      html: () => `
        ${plain('Antes do flop você decide com que mãos entrar. Quanto mais gente ainda vai falar depois de você, maior a chance de alguém ter uma mão melhor, então entre com menos mãos. É como atravessar uma rua: com 8 carros vindo, você só passa com muita certeza; com 2, passa mais vezes.')}
        <p>O que mais importa no pré-flop é <b>quantos jogadores ainda falam depois de você</b>. Cada um deles pode acordar com uma mão forte. Por isso:</p>
        <ul>
          <li>UTG numa mesa de 9 tem 8 jogadores atrás e abre só ${SO ? abre(8) : '~12%'} das mãos.</li>
          <li>O botão tem só os blinds atrás e abre ${SO ? abre(2) : '~45%'}. Heads-up, o botão abre ~80%.</li>
          <li>A mesma posição muda de range com o tamanho da mesa: o "UTG" de uma mesa de 6 equivale ao LJ de uma mesa de 9.</li>
        </ul>
        ${example('Exemplo: K♠ T♦ em duas posições', [
          'Mesa de 9, todos desistiram até você, que está no <b>UTG</b> (8 jogadores atrás). KTo não está no range de ' + (SO ? abre(8) : '~12%') + ': <b>desista</b>.',
          'Mesma mão, mas agora você está no <b>botão</b> (só os blinds atrás). O range é de ' + (SO ? abre(2) : '~45%') + ' e KTo está dentro: <b>abra com raise</b>.',
        ], 'A mão é a mesma; o que mudou foi quantos jogadores ainda podem ter algo melhor.')}
        ${SO ? `<h3>Com 20 BB ou mais</h3>
        <ul>
          <li><b>Open-raise</b>: entre com raise ou desista. Mãos na <b>borda</b> do range são mistas: os solvers ora abrem, ora desistem. Errar nelas conta só como imprecisão; errar longe da borda é erro grave.</li>
          <li><b>Tamanho do open</b>: pequeno, porque o stack é curto. Com ~20 BB → <b>2 BB</b> · 25 a 35 BB → <b>2,2 BB</b> · mais que isso → <b>2,3 BB</b>. Use o mesmo tamanho com todas as mãos.</li>
          <li><b>Ante</b>: o big blind paga 1 BB por todos, então o pote já começa com 2,5 BB. Roubar os blinds vale mais, e as posições finais abrem bem mais mãos.</li>
          <li><b>Início do torneio</b>: sem ante e com stack fundo há menos para roubar. Os ranges ficam um pouco mais apertados.</li>
          <li><b>Defesa do BB</b>: você já pôs 1 BB, o ante engorda o pote e o open é pequeno, então defende muito largo. Fora de posição você realiza só 60% a 80% da sua equity: largue as mãos baixas de naipes diferentes. O 3-bet fica para as mãos fortes.</li>
          <li><b>All-in contra um open</b>: com 12 a 25 BB, a resposta forte é o all-in, que ganha o pote quando ele desiste.</li>
        </ul>` : `<h3>Cash game</h3>
        <ul>
          <li><b>Open-raise</b>: entre com raise ou desista. Mãos na <b>borda</b> do range são mistas: os solvers ora abrem, ora desistem. Errar nelas custa pouco e conta só como imprecisão; errar longe da borda é erro grave.</li>
          <li><b>Tamanho do open</b>: ${[['4 ou mais atrás', '2 BB'], ['3 atrás (CO)', '2,3 BB'], ['2 atrás (BTN)', '2,5 BB'], ['SB', '3 BB']].map(([a, b]) => a + ' → <b>' + b + '</b>').join(' · ')}. Use o mesmo tamanho com todas as mãos.</li>
          <li><b>Defesa do BB</b>: você já pôs 1 BB e recebe um bom preço, então defende largo. Mas fora de posição você realiza só ~70% da sua equity. O 3-bet funciona com mãos fortes e com mãos que bloqueiam e jogam bem (A5s, K9s), não com lixo.</li>
        </ul>`}
        <h3>${SO ? 'Stack curto' : 'Torneio'}: push/fold de Nash</h3>
        <p>Com 20 BB ou menos, a jogada mais simples e quase ótima é all-in ou fold. O treino usa tabelas de <b>equilíbrio de Nash</b> calculadas por stack (3 a 20 BB) e por ante: o range que nenhum oponente consegue explorar. Com ante, o pote é maior e os ranges abrem.</p>
        <h3>Veja o range</h3>
        <div class="calc-row">
          <label>${SO ? 'Jogada' : 'Formato'}<select id="pf-fmt">${SO ? '<option value="open">Abrir</option><option value="push">Ir all-in</option><option value="call">Pagar all-in</option>' : '<option value="cash">Cash (open-raise)</option><option value="push">Torneio: push</option><option value="call">Torneio: call do BB</option>'}</select></label>
          <label>Jogadores depois de você<select id="pf-behind">${Object.entries(BEHIND_LABEL).map(([k, l]) => `<option value="${k}" ${k === '2' ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Stack${SO ? '' : ' (torneio)'}<select id="pf-stack">${N.stacks.map(v => `<option value="${v}" ${v === 10 ? 'selected' : ''}>${v} BB</option>`).join('')}</select></label>
          <label>Ante<select id="pf-ante"><option value="bb">BB ante</option><option value="none">Sem ante</option></select></label>
        </div>
        <div id="pf-grid"></div>
        <p class="small">Leitura da grade: pares na diagonal, mãos do mesmo naipe (s) acima dela e de naipes diferentes (o) abaixo. ${SO ? 'Os ranges de abertura são aproximações de tabelas conhecidas; os de all-in são Nash' : 'Os ranges de cash são aproximações de tabelas conhecidas; os de torneio são Nash'} em chip EV (perto da bolha, aperte, principalmente para pagar).</p>`,
      bind: (root) => {
        const upd = () => {
          const f = root.querySelector('#pf-fmt').value, b = root.querySelector('#pf-behind').value;
          let set, label;
          if (f === 'cash' || f === 'open') { set = E.parseRange((f === 'open' ? X.MTT_RFI_BY_BEHIND : X.RFI_BY_BEHIND)[b]); label = f === 'open' ? 'Range de open (20 a 40 BB)' : 'Range de open'; }
          else {
            const k = b === 'HU' ? 1 : Number(b);
            const d = N.data[root.querySelector('#pf-ante').value][root.querySelector('#pf-stack').value][k];
            set = new Set(f === 'push' ? d.push : d.bbCall);
            label = SO ? (f === 'push' ? 'Range de all-in' : 'BB paga o all-in com') : f === 'push' ? 'Range de push' : 'BB paga o push com';
          }
          root.querySelector('#pf-grid').innerHTML = `<p>${label}: <b>${num(E.rangePercent(set), 0)}%</b> das mãos</p>` + rangeGrid(set);
        };
        root.querySelectorAll('select').forEach(s => s.onchange = upd); upd();
      },
    },
    {
      id: 'postflop', title: 'Pós-flop: equity contra range',
      html: () => `
        <p>Depois do flop você não sabe a mão exata do vilão. Você pensa no <b>range</b>: todas as mãos que ele apostaria assim.</p>
        <h3>Passo a passo</h3>
        <ol>
          <li><b>Classifique sua mão</b>: dois pares ou mais, overpair, top pair, par médio/baixo ou só draw.</li>
          <li><b>Pense no range do apostador</b> pelo perfil dele:
            <ul>${Object.values(X.VILLAIN_TYPES).map(v => `<li><b>${v.name}</b>: ${v.desc}.</li>`).join('')}</ul></li>
          <li><b>Estime sua equity</b> contra esse range. Contra um tight, top pair fraco costuma estar atrás; contra um agressivo, até um par médio pode estar na frente.</li>
          <li><b>Compare com a equity necessária</b> (pot odds). Se a sua for maior, pague.</li>
        </ol>
        ${example('Exemplo: o mesmo par contra dois tipos de vilão', [
          'Você tem 10♦ 10♣, o flop é Q♠ 7♥ 3♣ (um par abaixo da dama) e o vilão aposta 7 num pote de 10. Preço: 7 ÷ 24 = <b>29%</b>.',
          'Contra um <b>tight</b> (só aposta com top pair ou melhor), você perde de quase tudo: equity ~8%. <b>Desista</b>.',
          'Contra um <b>agressivo</b> (aposta também com draws, pares menores e ar), você está na frente da maioria: equity ~57%. <b>Pague</b>.',
        ], 'Mesma mão, mesmo board, decisões opostas. O range do vilão decide.')}
        <h3>Mais de um oponente (multiway)</h3>
        <p>Quando outros jogadores já pagaram, duas coisas acontecem ao mesmo tempo:</p>
        <ul>
          <li>O <b>preço melhora</b>: o pote fica maior, então a equity necessária cai.</li>
          <li>Sua <b>equity cai bastante</b>: você precisa vencer todo mundo. Uma mão com 60% contra um jogador pode ter 35% contra três.</li>
        </ul>
        <p>Na prática, mãos médias (um par fraco) perdem muito valor em potes multiway, enquanto mãos fortes e draws fortes ganham.</p>
        <p>Em pote multiway os jogadores <b>blefam muito menos</b> e quase não fazem slowplay: uma aposta contra vários oponentes é mais forte.</p>
        <h3>O range começa no pré-flop</h3>
        <p>Quem abriu do UTG tem um range forte; quem abriu do botão tem muito mais lixo. O treino parte do range pré-flop de cada jogador e só depois aplica o que ele aposta no flop.</p>
        <h3>Textura do board e c-bet</h3>
        <table class="t"><thead><tr><th>Board</th><th>Estratégia de quem abriu</th></tr></thead><tbody>
          ${[['Seco, carta alta ou Ás', 'Aposta pequena (≈33%) com quase tudo'], ['Pareado', 'Aposta pequena frequente'], ['Monotone', 'Aposta pequena com valor ou o naipe; check com o resto'], ['Molhado (muitos draws)', 'Aposta grande (≈75%) com valor e draws; check com mãos fracas'], ['Médio conectado (ex.: 8 7 5)', 'Mais check; aposta grande só com mãos fortes']].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}
        </tbody></table>
        <p>A ideia: quem tem <b>vantagem de range</b> (mais mãos fortes naquele board) aposta pequeno e muito. Em boards que acertam o range de quem pagou, aposte menos vezes e maior.</p>
        <p class="small">No flop, quando a aposta não é all-in, o treino usa a média entre a equity até o turn e até o river, porque ainda haverá apostas. No turn e no river (ou com all-in), conta até o fim.</p>`,
    },
    {
      id: 'ev', title: 'EV (valor esperado)',
      html: () => `
        ${plain('EV é quanto uma jogada ganha ou perde <b>em média</b>, se você a repetir muitas vezes. Pense numa moeda: se der cara você ganha 3, se der coroa você perde 1. Em uma jogada você pode perder, mas em 100 jogadas ganha umas 50 × 3 = 150 e perde umas 50 × 1 = 50: lucro de 100, ou <b>+1 por jogada</b>. Esse +1 é o EV.')}
        <p>Desistir tem EV 0: a partir dali você não ganha nem perde mais nada. Por isso uma jogada com EV positivo é melhor que desistir, mesmo perdendo muitas vezes.</p>
        <h3>EV de pagar</h3>
        <div class="formula">EV = equity × (o que você ganha) − (1 − equity) × (o que você paga)</div>
        ${example('Exemplo: pagar uma aposta no river', [
          'Pote de 20 BB, o vilão aposta 10 BB. Sua mão ganha <b>30%</b> das vezes (equity).',
          'Quando você ganha, leva o pote e a aposta dele: 20 + 10 = <b>30 BB</b>.',
          'Quando você perde, perde o seu call: <b>10 BB</b>.',
          'Pense em 100 vezes: ganha 30 × 30 = <b>900</b>; perde 70 × 10 = <b>700</b>.',
          'Saldo: 900 − 700 = +200 em 100 vezes, ou seja, <b>EV = +2 BB</b> por vez. Pague!',
        ], 'Na fórmula: 0,3 × 30 − 0,7 × 10 = 9 − 7 = +2 BB. É a mesma conta, só que dividida por 100.')}
        <h3>EV de blefar</h3>
        <div class="formula">EV = fold% × pote − (1 − fold%) × aposta</div>
        ${example('Exemplo: blefe de meio pote', [
          'Pote de 20 BB. Você aposta 10 BB com uma mão que nunca ganha se ele pagar.',
          'Se ele desiste, você leva <b>20</b>. Se ele paga, você perde os <b>10</b> da aposta.',
          'Ele desiste 40% das vezes. Em 100 vezes: ganha 40 × 20 = 800; perde 60 × 10 = 600.',
          'Saldo: +200 em 100, ou <b>EV = +2 BB</b>. O blefe dá lucro.',
        ], 'Quantas vezes ele precisa desistir para empatar? Você arrisca 10 para ganhar 20: 10 ÷ (20 + 10) = 33%. Ou seja, 1 vez a cada 3.')}
        <p>Ponto de equilíbrio do blefe: <b>aposta ÷ (pote + aposta)</b>. Apostar meio pote precisa de 33% de folds; um pote inteiro, 50%.</p>
        <h3>MDF e alpha</h3>
        <div class="formula">alpha = aposta ÷ (pote + aposta) · MDF = pote ÷ (pote + aposta) = 1 − alpha</div>
        <p><b>Alpha</b> é quantas vezes um blefe precisa funcionar. <b>MDF</b> (frequência mínima de defesa) é quanto do seu range você precisa continuar para o vilão não lucrar blefando qualquer coisa. Contra uma aposta de pote, MDF = 50%; contra meio pote, 67%.</p>
        ${plain('O vilão aposta 10 num pote de 10 (aposta de pote). O blefe dele precisa funcionar 10 ÷ 20 = 50% das vezes. Se você desistir mais da metade das vezes que ele aposta assim, ele lucra apostando com <b>qualquer</b> carta. Então, de cada 10 mãos com que você chega ali, continue com pelo menos 5.')}
        <p class="small">O MDF vale contra um oponente equilibrado. Contra quem quase não blefa, desista mais; contra quem blefa demais, pague mais.</p>
        <p>Contra vários oponentes, o fold% é a chance de <b>todos</b> desistirem. Se cada um desiste 60% das vezes, dois juntos desistem só 36%. Por isso blefar multiway quase nunca funciona.</p>
        <div class="calc">
          <h3>Calculadora</h3>
          <div class="calc-row">
            <label>Pote (BB)<input id="ev-pot" value="20"></label>
            <label>Aposta (BB)<input id="ev-bet" value="10"></label>
            <label>Sua equity (%)<input id="ev-eq" value="30"></label>
            <label>Fold do vilão (%)<input id="ev-fe" value="40"></label>
          </div>
          <div class="calc-out" id="ev-out"></div>
        </div>`,
      bind: (root) => {
        const upd = () => {
          const pot = val(root, 'ev-pot'), bet = val(root, 'ev-bet'), eq = val(root, 'ev-eq') / 100, fe = val(root, 'ev-fe') / 100;
          if (!(pot > 0) || !(bet > 0)) { root.querySelector('#ev-out').textContent = 'Preencha o pote e a aposta para ver a conta.'; return; }
          if (eq < 0 || eq > 1 || fe < 0 || fe > 1) { root.querySelector('#ev-out').textContent = 'As porcentagens vão de 0 a 100.'; return; }
          const evc = eq * (pot + bet) - (1 - eq) * bet, evb = fe * pot - (1 - fe) * bet;
          const s = (v) => `<b class="${v >= 0 ? 'good' : 'badc'}">${v >= 0 ? '+' : ''}${num(v)} BB</b>`;
          root.querySelector('#ev-out').innerHTML = `Pagar a aposta com ${pct(eq, 0)} de equity: ${s(evc)}<br>Blefar esse valor quando ele ${SO ? 'desiste' : 'dá fold'} ${pct(fe, 0)} das vezes: ${s(evb)} (empata em ${pct(bet / (pot + bet))})<br>Defendendo contra essa aposta: MDF <b>${pct(pot / (pot + bet))}</b>`;
        };
        root.querySelectorAll('.calc input').forEach(i => i.oninput = upd); upd();
      },
    },
    {
      id: 'icm', title: 'Torneio e ICM',
      html: () => `
        <p>No torneio, fichas não são dinheiro. Dobrar o stack não dobra o seu prêmio, mas perder tudo zera suas chances. Por isso, perto da premiação, <b>as fichas que você perde valem mais do que as que você ganha</b>.</p>
        ${plain('Imagine um torneio que paga $50 para o 1º e $30 para o 2º, com 3 jogadores. Se você dobrar suas fichas, não ganha o dobro de dinheiro: no máximo leva os $50. Mas se perder tudo, sai com $0. Por isso, perto do prêmio, arriscar fichas custa mais do que rende.')}
        <h3>ICM</h3>
        <p>O <b>ICM</b> (Independent Chip Model) converte stacks em dinheiro: sua chance de terminar em cada colocação é proporcional às suas fichas. No módulo EV de torneio você compara:</p>
        <ul>
          <li><b>Chip EV</b>: quantas fichas você ganha em média pagando.</li>
          <li><b>$EV</b>: quanto dinheiro de prêmio esperado você tem pagando e desistindo.</li>
        </ul>
        <p>Muitas vezes um call é positivo em fichas mas negativo em dinheiro, principalmente quando há stacks curtos na mesa que podem cair antes de você.</p>
        ${example('Exemplo: o mesmo call em fichas e em dinheiro', [
          'Em fichas, você precisa de 45% para pagar um all-in (pot odds).',
          'Na bolha, com bubble factor 1,5, cada ficha perdida vale 1,5 vez a ficha ganha.',
          'A equity necessária sobe: 1,5 × 0,45 ÷ (1 + 0,5 × 0,45) ≈ 0,55, ou seja, <b>55%</b>.',
          'Uma mão com 50% de equity: pagar dá lucro em fichas, mas <b>perde dinheiro</b>. Desista.',
        ])}
        <h3>Equity necessária pelo ICM e bubble factor</h3>
        <div class="formula">Equity necessária = ($ desistindo − $ perdendo) ÷ ($ ganhando − $ perdendo)</div>
        <p>O <b>bubble factor</b> mede quanto uma ficha perdida vale mais que uma ficha ganha naquela mesa. Bubble factor 1,5 significa que perder custa 1,5× o que ganhar rende. Ele é calculado a partir dos stacks e da premiação da própria mesa:</p>
        <ul>
          <li>Na <b>bolha</b>, com stacks médios e alguém curto na mesa, ele costuma ficar entre 1,3 e 2.</li>
          <li>Quem tem o <b>maior stack</b> sofre menos (bubble factor perto de 1) e pode pressionar os outros.</li>
          <li>Longe do dinheiro, fica perto de 1: fichas ≈ dinheiro, e o treino usa o chip EV.</li>
        </ul>
        <h3>Bounty (PKO)</h3>
        <p>No progressive knockout, quem elimina um jogador ganha metade do bounty dele em dinheiro na hora. Só vale quando <b>você cobre</b> o vilão. O bounty soma ao que você ganha vencendo, e isso baixa a equity necessária para pagar.</p>
        <h3>Limites do ICM</h3>
        <p class="small">O ICM ignora a habilidade dos jogadores, a posição nas próximas mãos e os blinds subindo. Stack curto que ainda vai pagar blinds vale um pouco menos do que o ICM diz; em torneios grandes, longe da mesa final, o efeito é bem menor que numa mesa final.</p>
        <div class="calc">
          <h3>Calculadora de ICM</h3>
          <div class="calc-row">
            <label>Stacks (separe com espaço ou vírgula)<input id="icm-st" value="40, 25, 15, 10, 10" style="width:220px"></label>
            <label>Prêmios<input id="icm-pay" value="500, 300, 200" style="width:160px"></label>
          </div>
          <div class="calc-out" id="icm-out"></div>
        </div>`,
      bind: (root) => {
        const upd = () => {
          const parse = (id) => lista(root.querySelector('#' + id).value);
          const st = parse('icm-st'), pay = parse('icm-pay');
          if (!st.length || !pay.length || st.length > 9) { root.querySelector('#icm-out').textContent = 'Informe de 1 a 9 stacks e os prêmios.'; return; }
          if (!st.some(x => x > 0) || !pay.some(x => x > 0)) { root.querySelector('#icm-out').textContent = 'Informe pelo menos um stack e um prêmio maiores que zero.'; return; }
          const eq = X.icmEval(st, pay); // quem está com 0 fichas já caiu e leva o prêmio da colocação dele
          const tot = st.reduce((a, b) => a + b, 0);
          root.querySelector('#icm-out').innerHTML = st.map((s, i) => `Jogador ${i + 1}: ${num(s)} fichas (${pct(s / tot, 0)} das fichas) → <b>$${num(eq[i], 0)}</b>`).join('<br>');
        };
        root.querySelectorAll('.calc input').forEach(i => i.oninput = upd); upd();
      },
    },
  ];
  TOPICS.push({
    id: 'acao', title: 'Fold, Call ou Raise',
    html: () => `
      <p>Neste treino você sempre tem as três ações. Para escolher, compare o EV de cada uma (desistir vale 0):</p>
      <div class="formula">EV(call) ≈ realização × equity × pote final − valor do call</div>
      <div class="formula">EV(raise) = fold% × pote atual + (1 − fold%) × (equity contra quem continua × pote final − valor do raise)</div>
      <ul>
        <li><b>Raise por valor</b>: você ainda ganha das mãos que pagam o seu aumento.</li>
        <li><b>Raise como semi-blefe</b>: draws fortes ganham quando o vilão desiste e ainda podem melhorar quando ele paga.</li>
        <li><b>Call</b>: mãos médias que ganham de blefes e de mãos piores, mas que ficariam atrás de quem paga um raise.</li>
        <li><b>Fold</b>: quando nem o preço nem o fold equity compensam.</li>
      </ul>
      ${example('Exemplo no flop', [
        'Você tem 9♥ 8♥ num flop T♥ 7♣ 2♥ (draw de flush + sequência aberta, ~15 outs). O vilão aposta meio pote.',
        '<b>Fold</b> vale 0. <b>Call</b>: sua equity (~54% até o river) é muito maior que os 25% que o preço pede, então dá lucro.',
        '<b>Raise</b>: além disso, ele desiste às vezes (você leva o pote na hora) e, quando paga, você ainda tem muita equity.',
        'Os dois são positivos, mas o raise ganha mais: é o <b>semi-blefe</b>.',
      ])}
      <p><b>Realização de equity</b>: em posição você aproveita ~90% da sua equity; fora de posição bem menos (~60–75%), porque decide primeiro e às vezes desiste da melhor mão. Por isso o call fora de posição precisa de mais equity.</p>
      <p>No pré-flop de torneio (12 a 25 BB), o raise é um <b>all-in</b>: com stack curto, re-shove contra quem abriu largo ganha muito por fold equity.</p>`,
  });
  TOPICS.push({
    id: 'nota', title: 'Como o treino avalia',
    html: () => `
      <p>Nas decisões (pagar, desistir, apostar), o treino calcula o <b>EV de cada opção</b> e mede quanto você deixou de ganhar em relação à melhor jogada:</p>
      <table class="t"><thead><tr><th>Nota</th><th>Quando</th></tr></thead><tbody>
        <tr><td><b class="good">${X.GRADE_LABEL.best}</b></td><td>Você escolheu a opção de maior EV.</td></tr>
        <tr><td><b class="good">${X.GRADE_LABEL.ok}</b></td><td>Perda pequena (${SO ? 'em fichas, até ~2% do pote final; em dinheiro, até 0,1% da premiação' : 'no cash, até ~2% do pote final; no torneio, até 0,1% da premiação'}). Conta como acerto.</td></tr>
        <tr><td><b class="meh">${X.GRADE_LABEL.inacc}</b></td><td>Perda moderada: até 3× a tolerância. Conta como erro, mas leve.</td></tr>
        <tr><td><b class="badc">${X.GRADE_LABEL.blunder}</b></td><td>Perda grande.</td></tr>
      </tbody></table>
      <p>Em spots de range (open-raise, c-bet, tamanho), a nota vem de uma tabela: errar uma mão na borda do range é "Imprecisão", e longe dela é "Erro grave". No tamanho do open, uma diferença de até 0,2 BB é "Correta". Perguntas de cálculo (equity necessária, EV, MDF) são certo ou errado.</p>
      <p class="small">Por que não só certo/errado? Pagar com 1% a menos de equity do que o necessário custa quase nada; pagar com 15% a menos custa caro. A nota mostra o tamanho do erro.</p>`,
  });
  // Variância em torneio: quanto o resultado oscila com o mesmo ROI. Cerca de 15% dos jogadores recebem prêmio e
  // a maior parte dele fica nas primeiras posições; quem joga melhor chega mais vezes a cada uma delas.
  if (SO) TOPICS.push({
    id: 'variancia', title: 'Variância e amostra',
    html: () => `
      <p>Torneio é o formato em que a sorte mais pesa no curto prazo. Só uns <b>15%</b> dos jogadores recebem prêmio, e a maior parte dele fica na mesa final. Quem joga bem passa semanas sem um bom resultado, e poucos torneios carregam o ano.</p>
      <p>A medida de longo prazo é o <b>ROI</b>: quanto volta a mais do que as inscrições custaram. ROI de 20% = para cada 100 inscrições pagas, voltam 120. O simulador mostra tudo em <b>inscrições</b>.</p>
      <div class="calc">
        <h3>Simulador</h3>
        <div class="calc-row">
          <label>ROI, até 200%<input id="va-roi" value="20"></label>
          <label>Jogadores, até 5.000<input id="va-field" value="300"></label>
          <label>Torneios, até 5.000<input id="va-t" value="200"></label>
        </div>
        <div class="calc-out" id="va-out"></div>
        <svg id="va-svg" class="varsvg" viewBox="0 0 600 220" role="img" aria-label="20 caminhos simulados de resultado"></svg>
        <p class="small">Cada linha é um jogador com o mesmo ROI real. A linha tracejada é o esperado. O sorteio muda a cada ajuste.</p>
      </div>
      <p class="small">Por isso o treino mede <b>EV perdido por decisão</b>, e não o resultado: o EV mostra se a decisão foi boa, sem a sorte das cartas. Use a simulação para entender a oscilação, nunca como promessa de ganho.</p>`,
    bind: (root) => {
      const upd = () => {
        const roi = Math.max(-90, Math.min(200, val(root, 'va-roi'))) / 100, field = Math.max(10, Math.min(5000, Math.round(val(root, 'va-field')) || 10)), n = Math.max(10, Math.min(5000, Math.round(val(root, 'va-t')) || 10));
        const paid = Math.max(1, Math.round(field * 0.15)), w = Array.from({ length: paid }, (_, i) => Math.pow(i + 1, -0.9)), tot = w.reduce((a, b) => a + b, 0);
        const prize = w.map(x => x / tot * field), itm = Math.min(0.95, paid * (1 + roi) / field);
        const one = () => Math.random() < itm ? prize[Math.floor(Math.random() * paid)] - 1 : -1;
        const mean = n * (itm * field / paid - 1), sims = Math.max(200, Math.min(2000, Math.round(1e6 / n))), ends = [], paths = [], S = Math.min(100, n), P = 20;
        for (let s = 0; s < sims; s++) {
          let y = 0; const pts = s < P ? [0] : null;
          for (let i = 1; i <= n; i++) { y += one(); if (pts && Math.floor(i * S / n) >= pts.length) pts.push(y); }
          ends.push(y); if (pts) paths.push(pts);
        }
        ends.sort((a, b) => a - b);
        const q = (p) => ends[Math.min(sims - 1, Math.floor(p * sims))];
        root.querySelector('#va-out').innerHTML = `Esperado em ${num(n, 0)} torneios: <b>${num(mean, 0)} inscrições</b> · 95% das vezes entre <b>${num(q(0.025), 0)}</b> e <b>${num(q(0.975), 0)}</b><br>` +
          `Chance de estar no prejuízo depois desses torneios: <b>${pct(ends.filter(x => x < 0).length / sims, 0)}</b> · Prêmio do 1º lugar: <b>${num(prize[0], 0)} inscrições</b>, e você chega entre os premiados em ${pct(itm, 0)} das vezes`;
        drawPaths(root, paths, S, mean, Math.min(...paths.flat(), mean), Math.max(...paths.flat(), mean), `${num(n, 0)} torneios`);
      };
      root.querySelectorAll('.calc input').forEach(i => i.oninput = upd); upd();
    },
  });
  // Os caminhos simulados: uma linha por jogador, o zero e o esperado (tracejado).
  function drawPaths(root, paths, S, mean, lo, hi, label) {
    const W = 600, H = 220, X = (i) => 40 + i / S * (W - 50), Y = (v) => 10 + (hi - v) / (hi - lo || 1) * (H - 30);
    const line = (pts) => pts.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
    root.querySelector('#va-svg').innerHTML =
      `<line x1="40" x2="${W - 10}" y1="${Y(0)}" y2="${Y(0)}" class="va-zero"/>` +
      `<text x="4" y="${Y(0) + 4}" class="va-lbl">0</text><text x="4" y="${Y(hi) + 10}" class="va-lbl">${num(hi, 0)}</text><text x="4" y="${Y(lo)}" class="va-lbl">${num(lo, 0)}</text>` +
      paths.map(pts => `<path d="${line(pts)}" class="va-path ${pts[S] < 0 ? 'neg' : ''}"/>`).join('') +
      `<path d="M${X(0)},${Y(0)}L${X(S)},${Y(mean)}" class="va-mean"/>` +
      `<text x="${W - 10}" y="${H - 4}" text-anchor="end" class="va-lbl">${label}</text>`;
  }
  // Simulador de variância (v0.19): quanto um winrate real oscila em N mãos.
  if (!SO) TOPICS.push({
    id: 'variancia', title: 'Variância e amostra',
    html: () => `
      <p>Mesmo jogando bem, o resultado de curto prazo oscila muito. O <b>winrate</b> (BB ganhos a cada 100 mãos) só fica confiável depois de muitas mãos. O tamanho da oscilação é o <b>desvio padrão</b>: em cash 6-max, algo entre 80 e 110 BB/100; em mesa cheia, 60 a 80.</p>
      <p>Em N mãos, o resultado esperado é winrate × N/100, e o desvio é desvio × √(N/100). Cerca de 95% das vezes o resultado cai dentro de ±2 desvios.</p>
      <div class="calc">
        <h3>Simulador</h3>
        <div class="calc-row">
          <label>Winrate (BB/100)<input id="va-wr" value="5"></label>
          <label>Desvio (BB/100)<input id="va-sd" value="90"></label>
          <label>Mãos<input id="va-n" value="50000"></label>
        </div>
        <div class="calc-out" id="va-out"></div>
        <svg id="va-svg" class="varsvg" viewBox="0 0 600 220" role="img" aria-label="20 caminhos simulados de resultado"></svg>
        <p class="small">Cada linha é um jogador com o mesmo winrate real. A linha tracejada é o esperado. O sorteio muda a cada ajuste.</p>
      </div>
      <p class="small">Por isso o treino mede <b>EV perdido por decisão</b>, e não o resultado das mãos: o EV mostra se a decisão foi boa, sem a sorte do sorteio das cartas.</p>`,
    bind: (root) => {
      const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
      // normal acumulada (erf de Abramowitz-Stegun 7.1.26, erro < 2e-7)
      const erf = (x) => { const sg = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a); return sg * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a)); };
      const phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
      const upd = () => {
        const wr = val(root, 'va-wr'), sd = Math.max(1, val(root, 'va-sd')), n = Math.max(100, Math.min(5e6, Math.round(val(root, 'va-n'))));
        const blocks = n / 100, mean = wr * blocks, dev = sd * Math.sqrt(blocks);
        const pLose = phi((0 - mean) / dev);
        // mãos para o intervalo de 95% do winrate ficar com ±1 BB/100: (2 × desvio / 1)² × 100
        const need = Math.pow(2 * sd / Math.max(0.5, Math.abs(wr) || 1), 2) * 100;
        root.querySelector('#va-out').innerHTML = `Esperado em ${num(n, 0)} mãos: <b>${num(mean, 0)} BB</b> · 95% das vezes entre <b>${num(mean - 2 * dev, 0)}</b> e <b>${num(mean + 2 * dev, 0)} BB</b><br>` +
          `Chance de estar no prejuízo depois dessas mãos: <b>${pct(pLose)}</b> · Mãos para separar esse winrate de zero com 95% de certeza: <b>~${num(need, 0)}</b>`;
        // 20 caminhos de 100 pontos
        const P = 20, S = 100, step = blocks / S, paths = [];
        let lo = 0, hi = 0;
        for (let p = 0; p < P; p++) { let y = 0; const pts = [0]; for (let i = 0; i < S; i++) { y += wr * step + sd * Math.sqrt(step) * gauss(); pts.push(y); lo = Math.min(lo, y); hi = Math.max(hi, y); } paths.push(pts); }
        lo = Math.min(lo, mean - 2 * dev); hi = Math.max(hi, mean + 2 * dev);
        drawPaths(root, paths, S, mean, lo, hi, `${num(n, 0)} mãos`);
      };
      root.querySelectorAll('.calc input').forEach(i => i.oninput = upd); upd();
    },
  });
  TOPICS.forEach(t => { t.group = 'Conceitos e contas'; });
  // Glossário (v0.14): cada termo com explicação simples e exemplo. ctx.highlight = termos da tarefa da rotina.
  const O = (typeof Onboarding !== 'undefined') ? Onboarding : null;
  if (O) TOPICS.unshift({
    id: 'termos', title: 'Glossário de termos', group: 'Comece aqui',
    html: (ctx = {}) => {
      const hl = ctx.highlight || [];
      const order = hl.length ? [...O.TERMS.filter(t => hl.includes(t.id)), ...O.TERMS.filter(t => !hl.includes(t.id))] : O.TERMS;
      return `<p class="lead">Os termos que aparecem nos treinos, cada um em palavras simples e com um exemplo. ${hl.length ? 'Os termos da sua rotina de hoje estão no topo, destacados.' : ''}</p>
        <div class="glossary">${order.map(t => `<section class="term ${hl.includes(t.id) ? 'hl' : ''}" id="term-${t.id}"><h3>${t.name}${t.tourn ? ' <span class="tag">Torneio</span>' : ''}</h3><p>${t.simple}</p><p class="ex"><b>Exemplo:</b> ${t.example}</p>${TOPICS.some(x => x.id === t.topic) ? `<button class="linkbtn" data-topic="${t.topic}">Saiba mais: ${TOPICS.find(x => x.id === t.topic).title} →</button>` : ''}</section>`).join('')}</div>`;
    },
  });
  const mesa = TOPICS.find(t => t.id === 'mesa'); if (mesa) { mesa.group = 'Comece aqui'; TOPICS.splice(TOPICS.indexOf(mesa), 1); TOPICS.splice(1, 0, mesa); }

  // ---------- Guias: um por treino e por ferramenta, com o passo a passo e como melhorar ----------
  const list = (items, tag = 'ul') => `<${tag}>${items.map(i => `<li>${i}</li>`).join('')}</${tag}>`;
  const see = (ids) => `<p class="seealso">Veja também: ${ids.map(id => { const t = TOPICS.find(x => x.id === id); return t ? `<button class="linkbtn" data-topic="${id}">${t.title}</button>` : ''; }).join(' · ')}</p>`;
  function guide({ id, title, group, what, como, steps, errors, improve, also = [], train, tool }) {
    return {
      id, title, group,
      html: () => `<p class="lead">${what}</p>` +
        (steps ? `<h3>${como || 'Como decidir, passo a passo'}</h3>${list(steps, 'ol')}` : '') +
        (errors ? `<h3>Erros mais comuns</h3>${list(errors)}` : '') +
        `<h3>Como melhorar</h3>${list(improve)}` +
        (also.length ? see(also) : '') +
        (train ? `<div class="guide-cta"><button class="btn primary" data-guide-train="${train}">Treinar ${X.MODULES[train].name}</button></div>` : '') +
        (tool ? `<div class="guide-cta"><button class="btn primary" data-guide-tool="${tool[0]}">${tool[1]}</button></div>` : ''),
    };
  }
  const G = 'Guias dos treinos', F = 'Ferramentas';
  const GUIDES = [
    guide({ id: 'g-potodds', group: G, title: 'Pot Odds', train: 'potodds', also: ['potodds', 'icm'],
      what: 'Você tem um draw e alguém apostou. O treino pergunta se o preço compensa (pagar ou desistir) ou qual é a equity mínima para pagar.',
      steps: [
        '<b>Conte os outs</b>: flush draw 9, sequência aberta 8, gutshot 4, duas cartas acima do board 6. Desconte outs que também melhoram o vilão.',
        '<b>Transforme em equity</b>: aposta que não é all-in, outs × 2 (só a próxima carta); all-in no flop, outs × 4.',
        '<b>Some o pote final</b>: pote + aposta + o que cada outro jogador pagou + o seu call.',
        '<b>Equity necessária</b> = seu call ÷ pote final.',
        'Pague se a sua equity for <b>maior</b> que a necessária. No torneio, perto da premiação, o ICM pede mais.',
      ],
      errors: ['Esquecer de somar o seu próprio call no pote final.', 'Usar × 4 quando a aposta não é all-in (a próxima rua ainda terá aposta).', 'Contar outs que dão mão melhor ao vilão, como a carta do flush num board pareado.', 'No torneio, pagar all-in na bolha só porque o preço em fichas é bom.'],
      improve: ['Decore quatro números: aposta de ½ pote pede 25%, ⅔ pede 28,6%, pote pede 33%, 2× o pote pede 40%.', 'Antes de clicar, diga a frase completa: "preciso de X%, tenho Y%".', 'Quando errar, abra "Ver as contas" (V) e refaça a conta à mão.', 'Nos níveis 4 e 5 a equity costuma ficar a 3 a 6 pontos da necessária: conte os outs com cuidado em vez de arredondar.'] }),
    guide({ id: 'g-preflop', group: G, title: 'Pré-flop', train: 'preflop', also: ['preflop', 'icm'],
      what: SO ? 'Abrir ou desistir com 20 a 40 BB, defender o BB, ir all-in contra um open e push/fold com stack curto, inclusive na bolha.' : 'No cash: abrir ou desistir quando todos desistiram, o tamanho do open e a defesa do BB. No torneio: push/fold com stack curto, open com 20 a 40 BB e all-in contra um open.',
      steps: [
        '<b>Conte quantos jogadores falam depois de você</b>: quanto mais gente atrás, mais estreito o range.',
        `Lembre o range da posição: UTG numa mesa de 9 abre ${SO ? `${abre(8)}, o botão ${abre(2)}` : '~12%, o botão ~45%'}.`,
        'Pergunte: sua mão está <b>dentro</b>, <b>fora</b> ou <b>na borda</b> do range?',
        'No BB: você já pôs 1 BB' + (SO ? ', o ante engorda o pote' : '') + ' e recebe um bom preço. Defenda mais contra o botão e o SB do que contra o UTG.',
        (SO ? 'Com' : 'Torneio com') + ' 15 BB ou menos: é all-in ou fold. Quanto menor o stack e mais tarde a posição, mais largo o push.',
      ],
      errors: ['Abrir mãos offsuit fracas (KTo, QJo, A8o) das primeiras posições.', 'Desistir demais no BB contra um open do botão.', 'Mudar o tamanho do open conforme a força da mão (isso entrega a mão).', SO ? 'Usar o range de abertura no push/fold: com stack curto e perto do botão, o push é bem mais largo.' : 'Usar range de cash no push/fold: com stack curto o push é bem mais largo.'],
      improve: ['Use "Monte seu range" até acertar 90% do range de UTG e do botão; depois as posições do meio.', 'Estude as bordas: é ali que os níveis altos testam você (A9o, K9s, 55 de UTG).', (SO ? 'Olhe' : 'No torneio, olhe') + ' a tabela de push/fold em "Pré-flop e ranges".'] }),
    guide({ id: 'g-postflop', group: G, title: 'Pós-flop', train: 'postflop', also: ['postflop', 'potodds'],
      what: 'Alguém apostou depois do flop e você paga ou desiste contra o range dele. Também tem c-bet: você abriu, o BB pagou e deu check.' + (SO ? ' No all-in perto da premiação, a conta usa o ICM.' : ''),
      steps: [
        '<b>Quem apostou?</b> Tight aposta quase só valor; regular mistura valor, draws e alguns blefes; agressivo aposta com qualquer coisa.',
        '<b>Monte o range dele</b>: o range pré-flop da posição, menos as mãos que não apostariam nesse board.',
        'Estime a sua equity <b>contra esse range</b>, não contra uma mão só.',
        'Compare com a equity necessária (pot odds). Pague se for maior.',
        'Pote com 3 ou mais jogadores: quase ninguém blefa e sua mão vale menos.',
        'C-bet: board seco, aposte pequeno com quase tudo; board molhado, aposte grande com valor e draws; cartas médias conectadas, mais check.',
      ],
      errors: ['Pagar com top pair de kicker fraco contra um tight que só aposta valor.', 'Desistir de um bom bluff-catcher contra um agressivo.', 'Tratar pote multiway como se fosse heads-up.', 'C-bet grande em board seco (ou pequeno em board molhado).'],
      improve: ['Treine "Leitura de range" junto: é a base deste módulo.', 'Depois de cada erro, compare as duas porcentagens em "Ver as contas".', 'Nos níveis altos as decisões ficam perto do empate: o tipo de vilão é o que decide.'] }),
    guide({ id: 'g-leitura', group: G, title: 'Leitura de range', train: 'leitura', also: ['postflop', 'preflop'],
      what: 'Aqui o foco não é a sua mão, é o que o vilão pode ter. Ele abriu antes do flop, você pagou, e ele apostou em todas as ruas até agora. As perguntas: qual a maior parte do range dele, quanto é blefe, de quanto você ganha no river e qual mão ele quase nunca tem.',
      steps: [
        '<b>Comece pelo pré-flop</b>: o range de open da posição dele. UTG é estreito (pares altos, Ax e broadways fortes); botão é largo.',
        '<b>Cada aposta filtra</b>: tight só continua com top pair ou melhor; regular inclui segundo par, draws fortes e alguns blefes; agressivo aposta com qualquer par, qualquer draw e muitos blefes.',
        '<b>Olhe o board</b>: board seco favorece quem abriu (ele blefa mais); board molhado tem mais draws no range.',
        '<b>Turn e river</b>: draws que não entraram viram blefe (o agressivo continua, o tight desiste).',
        '<b>Some as partes</b>: mãos fortes, top pair, pares médios, draws e blefes. A maior parte é o que ele "costuma ter".',
      ],
      errors: ['Esquecer o pré-flop e dar ao UTG mãos como 65s ou K9o.', 'Achar que o agressivo também só aposta com valor.', 'No river, ainda contar draws como draws (eles já erraram e viraram blefe).', 'Esquecer que três apostas seguidas deixam o range bem mais forte que uma.'],
      improve: ['Antes de abrir "Ver as contas", tente prever a barra colorida; depois compare.', 'Na grade 13×13 da resposta, veja quais mãos sobram: a cor mostra o tipo e a intensidade mostra quantos combos apostam.', 'Use a leitura nas suas decisões: se a maior parte do range é valor, desista com mãos médias; se é blefe, pague mais.', 'Nível alto: as partes do range ficam parecidas e as mãos "impossíveis" estão no range pré-flop, mas não apostariam.'] }),
    guide({ id: 'g-ev', group: G, title: 'EV', train: 'ev', also: ['ev', 'icm'],
      what: 'Contas de valor esperado: EV do call, EV do blefe, quanto o vilão precisa desistir e MDF. ' + (SO ? 'E o valor em dinheiro: call com ICM, com bounty e em satélite.' : 'No torneio: call com ICM e com bounty.'),
      steps: [
        '<b>EV do call</b> = equity × pote final − valor do call.',
        '<b>Fold necessário do blefe</b> = aposta ÷ (pote + aposta).',
        '<b>EV do blefe</b> = fold% × pote − (1 − fold%) × aposta.',
        '<b>MDF</b> = pote ÷ (pote + aposta): quanto você precisa continuar para o blefe dele não lucrar sempre.',
        '<b>' + (SO ? 'ICM' : 'Torneio') + '</b>: compare em dinheiro ($), não em fichas. Perto da premiação, perder fichas dói mais do que ganhar ajuda.',
      ],
      errors: ['Usar o pote atual em vez do pote final no EV do call.', 'Confundir fold necessário com MDF (um é o complemento do outro).', 'No ICM, pagar só porque o EV em fichas é positivo.', 'Na bounty, contar o prêmio mesmo quando você não elimina o jogador.'],
      improve: ['Faça as primeiras 20 contas no papel; depois use atalhos (aposta de pote → 50% de fold necessário; ½ pote → 33%).', 'Nos níveis altos as alternativas ficam a poucos pontos da certa: faça a conta inteira, sem estimar.'] }),
    guide({ id: 'g-acao', group: G, title: 'Fold, Call ou Raise', train: 'acao', also: ['acao'],
      what: 'Você sempre tem as três ações: antes do flop contra um open, e depois do flop contra uma aposta.',
      steps: [
        'Quem abriu ou apostou, e qual é o range dele?',
        'Sua mão é <b>valor</b> (ganha de quem paga um raise), <b>média</b> (ganha dos blefes) ou <b>draw</b>?',
        'Valor: raise. Média: call. Draw forte: raise como semi-blefe (ou call). Fraca: fold.',
        'Fora de posição, exija mais para pagar: você realiza menos da sua equity.',
      ],
      errors: ['Pagar com mãos dominadas (KJo contra open de UTG).', 'Dar raise com mãos médias que só são pagas por mãos melhores.', 'Esquecer o semi-blefe com draws fortes.'],
      improve: ['Na resposta, olhe o EV das três opções: o tamanho do erro mostra o que revisar.', 'Se errar mais antes do flop, treine Pré-flop; se for depois, Pós-flop e Leitura de range.'] }),
    guide({ id: 'g-mao', group: G, title: 'Mão completa', train: 'mao', also: ['acao', 'postflop'],
      what: 'Uma mão inteira contra o BB: o open no pré-flop e uma decisão em cada rua até o river. No turn e no river o BB às vezes aposta e às vezes dá check, conforme o tipo dele e o que aconteceu na rua anterior.',
      steps: [
        'No flop, pense no plano: quais cartas do turn são boas para você?',
        'Se o BB dá check: aposte de novo quando o turn melhora a sua mão ou piora a dele; dê check quando a carta ajuda o BB.',
        'Se o BB aposta: compare o preço com a sua chance contra o range daquele tipo de vilão. Aposta de um jogador tight é quase sempre mão forte; a de um agressivo tem mais blefes.',
        'No river: aposte por valor se mãos piores pagam; blefe se mãos melhores desistem; check no resto.',
      ],
      errors: ['Apostar três vezes com mão média (só é paga por melhores).', 'Desistir do blefe com draw que não entrou quando o vilão tem range fraco.', 'Dar check no river com mão de valor.'],
      improve: ['No fim da mão, veja o resumo: decisões certas e EV perdido.', 'Use "← Anterior" para rever cada rua e ver onde a mão mudou.'] }),
    guide({ id: 'g-abrir', group: G, title: 'Abrir ou não?', train: 'abrir', also: ['preflop', 'mesa'],
      what: 'Todos desistiram até você. A mesa tem de 2 a 9 jogadores e os blinds mudam a cada mão' + (SO ? '' : ' (dólares no cash, fichas no torneio)') + '. Você decide se abre ou desiste.',
      steps: [
        '<b>Converta o stack para BB</b>: stack ÷ big blind. ' + (SO ? '' : '$150 em $0,50/$1 = 150 BB; ') + '9.000 fichas em 300/600 = 15 BB' + (SO ? '; 20.000 em 400/800 = 25 BB.' : '.'),
        '<b>Conte quem ainda fala depois de você</b>: quanto mais gente atrás, mais estreito o range.',
        (SO ? 'Com' : 'Torneio com') + ' 15 BB ou menos: abrir é <b>all-in</b>. Com ante e 20 a 60 BB: open pequeno (~2,2 BB). Sem ante e fundo: ' + (SO ? 'abra um pouco menos, há menos fichas para roubar.' : 'como no cash.'),
        'A mão está <b>dentro</b>, <b>fora</b> ou <b>na borda</b> do range daquela posição?',
      ],
      errors: [SO ? 'Decidir pelo número de fichas, e não pelo stack em BB: 20.000 fichas é muito em 100/200 e pouco em 1.000/2.000.' : 'Achar que limite alto pede range mais apertado: no cash o range é o mesmo em BB.', 'Esquecer de converter as fichas e abrir pequeno com 10 BB.', 'Abrir do UTG de 6 jogadores como se fosse o UTG de 9 (lá há menos gente atrás).'],
      improve: ['Faça a conta do stack em BB antes de olhar as cartas.', 'Use "Monte seu range" para decorar os ranges dos extremos (UTG e botão).', 'Nos níveis 1 e 2 o app mostra o stack em BB; depois você converte sozinho.'] }),
    guide({ id: 'g-spr', group: G, title: 'SPR', train: 'spr', also: ['postflop', 'potodds'],
      what: 'SPR = stack efetivo que sobra ÷ pote no flop. O treino pede para calcular o SPR, a equity para pagar um all-in pelo SPR e se a sua mão está comprometida.',
      steps: [
        '<b>Some o pote do flop</b>: o que cada jogador pôs + blinds de quem desistiu + ante.',
        '<b>Stack que sobra</b>: stack inicial − o que já entrou no pré-flop, contando o ante quando o BB está na mão (use o menor stack entre quem está na mão).',
        '<b>SPR</b> = stack que sobra ÷ pote. Baixo: menos de 4. Médio: 4 a 10. Alto: mais de 10.',
        'All-in do vilão: equity necessária = SPR ÷ (1 + 2 × SPR).',
        'Comprometido? Top pair com kicker forte até SPR ~4 (depende até ~6); overpair até ~5 (depende até ~8); dois pares até ~10 (depende até ~15); trinca sempre.',
      ],
      errors: ['Esquecer os blinds e o ante no pote.', 'Usar o stack maior em vez do efetivo.', SO ? 'Colocar 50 BB com top pair fraco num pote simples (SPR médio ou alto).' : 'Colocar 100 BB com top pair num pote simples (SPR alto).', 'Desistir de top pair num pote de 3-bet com SPR 2.'],
      improve: [SO ? 'Decore os SPRs típicos: pote simples com 50 BB ≈ 8, com 30 BB ≈ 5 e com 20 BB ≈ 3; 3-bet com 40 BB ≈ 2.' : 'Decore os SPRs típicos: pote simples com 100 BB ≈ 13 a 18; 3-bet ≈ 4 a 5; 4-bet ≈ 1.', 'Antes de pagar o 3-bet, pense: com que mãos vou querer o all-in com esse SPR?', 'Nos níveis altos, o SPR fica perto do limite da mão: faça a conta com cuidado.'] }),
    guide({ id: 'g-desafio', group: G, title: 'Desafio do dia', also: ['nota'],
      what: 'Cinco mãos do tema do dia, cada degrau num nível mais difícil (do 1 ao 5). Errou, o desafio acaba. ' + (SO ? 'No celular, as mãos do dia são as mesmas para todo mundo, e o ranking mostra quem subiu mais degraus.' : 'No Windows, as mãos do dia são as mesmas para todo mundo, e com a conta online o ranking do grupo mostra quem subiu mais degraus. O app de celular é só de torneio e tem outras mãos no mesmo dia.') + '',
      improve: ['Aqueça com 10 mãos do tema do dia antes de jogar.', 'Nos degraus 4 e 5 as opções ficam quase empatadas: faça a conta inteira antes de clicar.', 'Você pode parar no meio e continuar depois: o desafio volta no degrau em que você parou.', 'A chama conta dias seguidos com pelo menos uma decisão; o desafio também vale.'] }),
    guide({ id: 'g-niveis', group: G, title: 'Como funcionam os níveis', also: ['nota'],
      what: 'Cada treino tem 5 níveis de dificuldade' + (SO ? '' : ', separados para cash e torneio') + '. Quanto mais você acerta, mais apertadas ficam as decisões. Os tracinhos no card do treino mostram o seu nível.',
      como: 'Quando o nível muda',
      steps: [
        '<b>Sobe</b> depois de 4 acertos seguidos naquele treino.',
        '<b>Desce</b> depois de 2 erros sem 2 acertos seguidos entre eles.',
        'Você começa no nível que combina com o que escolheu no primeiro uso (iniciante 1, intermediário 2, avançado 3).',
      ],
      improve: ['Nível 1 e 2: opções bem diferentes e mãos longe da borda do range. Aprenda a regra.', 'Nível 3: decisões médias. Aplique a regra com atenção ao detalhe (posição, tipo de vilão).', 'Nível 4 e 5: a melhor opção ganha por pouco, as mãos ficam na borda do range e as alternativas das contas ficam próximas. Aqui vale fazer a conta inteira.', 'Caiu de nível? É normal: o app volta um passo para você firmar a base e sobe de novo quando acertar 4 seguidas.'] }),
    guide({ id: 'g-hist', group: F, title: 'Analisar histórico', tool: ['hands', 'Abrir Analisar histórico'],
      what: 'Envie o arquivo de histórico de mãos do site (.txt, ou o e-mail .eml do suporte do PokerStars) e o app reavalia as suas decisões, sem enviar nada para a internet.',
      como: 'Passo a passo',
      steps: ['No PokerStars, peça o histórico ao suporte ou use a pasta HandHistory; no GG, baixe pelo PokerCraft.', 'Clique em "Enviar arquivos" e escolha um ou mais arquivos.', 'Veja os erros que mais custaram e use "Ver na mesa" para rever a mão.', 'Clique em "Treinar isso" para ir direto ao treino daquele tipo de spot.'],
      improve: ['Analise uma vez por semana e escolha <b>um</b> erro para corrigir até a próxima.', 'Compare a lista de erros entre semanas: o erro do topo deve mudar.'] }),
    guide({ id: 'g-range', group: F, title: 'Monte seu range', tool: ['ranges', 'Abrir Monte seu range'], also: ['preflop'],
      what: 'Pinte na grade 13×13 as mãos que você abriria numa posição e compare com o range de referência.',
      como: 'Passo a passo',
      steps: ['Escolha a posição e o tamanho da mesa.', 'Clique ou arraste para pintar as mãos.', 'Em "Comparar": verde acertou, amarelo faltou, vermelho sobrou.'],
      improve: ['Comece pelo UTG e pelo botão (os extremos) e depois preencha o meio.', 'Repita até passar de 90% de acerto em cada posição.', 'Preste atenção nas bordas: é onde o treino de pré-flop cobra nos níveis altos.'] }),
    guide({ id: 'g-revisao', group: F, title: 'Revisão de erros', tool: ['review', 'Abrir Revisão'],
      what: 'Toda mão que você erra (ou deixa o tempo acabar) entra na Revisão. Você refaz a mesma situação até acertar, e ela volta depois de 1, 3, 7, 16 e 35 dias para fixar. A tecla M guarda qualquer mão que você quiser rever.',
      improve: ['Comece o dia pela Revisão, antes de treinar mãos novas: "Revisar 10 agora" cabe em poucos minutos.', 'Ao errar de novo, leia "Ver as contas" com calma: é um erro de conceito, não de distração.', 'Acertar no mesmo dia em que errou não conta como etapa: a mão volta amanhã para conferir.'] }),
    guide({ id: 'g-evolucao', group: F, title: 'Evolução', tool: ['stats', 'Abrir Evolução'], also: ['nota'],
      what: 'Mostra o seu acerto por treino, o EV perdido a cada 100 decisões, o tempo por decisão e os pontos fracos por tipo de spot.',
      improve: ['Olhe os pontos fracos e clique para treinar só aquele tipo de spot.', 'Acompanhe o EV perdido por 100 mãos: ele deve cair mesmo quando o nível sobe.', 'Se o acerto cai muito depois de subir de nível, é sinal de rever o guia daquele treino.'] }),
  ];
  TOPICS.unshift(...GUIDES);
  // Para quem nunca jogou: as regras do Texas Hold'em em uma página (entra no dia 1 da rotina).
  TOPICS.unshift({
    id: 'regras', title: 'Como se joga', group: 'Comece aqui',
    html: () => `
      ${plain('Cada jogador recebe <b>2 cartas fechadas</b>. Na mesa abrem <b>5 cartas comunitárias</b>, que todos usam. Ganha quem formar a melhor mão de 5 cartas, ou quem fizer todos os outros desistirem.')}
      <h3>Uma mão, do começo ao fim</h3>
      <ol class="steps">
        <li><b>Blinds</b>: dois jogadores põem apostas obrigatórias antes das cartas, o small blind (SB) e o big blind (BB). Assim sempre há algo para disputar.</li>
        <li><b>Pré-flop</b>: cada um recebe 2 cartas. A partir do jogador à esquerda do BB, cada um <b>desiste</b> (fold), <b>paga</b> (call) ou <b>aumenta</b> (raise).</li>
        <li><b>Flop</b>: abrem 3 cartas na mesa. Nova rodada de apostas; agora dá para <b>passar</b> (check) se ninguém apostou.</li>
        <li><b>Turn</b>: abre a 4ª carta. Mais uma rodada.</li>
        <li><b>River</b>: abre a 5ª carta. Última rodada.</li>
        <li><b>Showdown</b>: quem sobrou mostra as cartas. A melhor mão de 5 cartas (das 7 que cada um pode usar) leva o pote.</li>
      </ol>
      <h3>Ordem das mãos (da mais forte para a mais fraca)</h3>
      <table class="t"><tbody>
        <tr><td><b>Straight flush</b></td><td>5 em sequência do mesmo naipe (9♥ 10♥ J♥ Q♥ K♥)</td></tr>
        <tr><td><b>Quadra</b></td><td>4 cartas iguais (7 7 7 7)</td></tr>
        <tr><td><b>Full house</b></td><td>trinca + par (K K K 4 4)</td></tr>
        <tr><td><b>Flush</b></td><td>5 do mesmo naipe, fora de sequência</td></tr>
        <tr><td><b>Sequência</b></td><td>5 em sequência, naipes misturados (5 6 7 8 9)</td></tr>
        <tr><td><b>Trinca</b></td><td>3 cartas iguais</td></tr>
        <tr><td><b>Dois pares</b></td><td>(A A 8 8)</td></tr>
        <tr><td><b>Par</b></td><td>(Q Q)</td></tr>
        <tr><td><b>Carta alta</b></td><td>nenhuma das anteriores: vale a maior carta</td></tr>
      </tbody></table>
      <p class="small">O app mede tudo em <b>BB</b> (big blinds): ${SO ? '30 BB = 30 vezes o big blind, em qualquer nível do torneio' : '100 BB = 100 vezes o big blind, em qualquer limite'}. Próxima leitura: <b>Lendo a mesa</b>.</p>`,
  });
  const GROUPS = ['Comece aqui', G, F, 'Conceitos e contas'];
  const FOR_MODULE = { potodds: 'g-potodds', preflop: 'g-preflop', postflop: 'g-postflop', ev: 'g-ev', acao: 'g-acao', mao: 'g-mao', leitura: 'g-leitura', abrir: 'g-abrir', spr: 'g-spr' };
  return { TOPICS, GROUPS, FOR_MODULE, milhar, lista };
})();
if (typeof module !== 'undefined') module.exports = Tutorial;
