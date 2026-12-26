// As respostas em português de mesa: primeiro o porquê em uma ou duas frases, sem conta (frase), e as jogadas sempre com o
// mesmo nome dos botões: Desistir, Passar, Pagar, Aumentar e All-in (nomes). O texto do motor, com os números, vem logo abaixo.
const Simples = (() => {
  // ---------- o mesmo nome em todo lugar ----------
  // Ficam em inglês só os termos que têm explicação no glossário: fold equity, push/fold, 3-bet, c-bet, limp e overbet.
  const TROCAS = [
    [/\bFold, Call ou Raise\b/g, 'Pagar ou aumentar?'],
    [/\bAposta e 1 call antes de você/g, 'Uma aposta, e 1 jogador pagou antes de você'], [/\bAposta e (\d) calls antes de você/g, 'Uma aposta, e $1 jogadores pagaram antes de você'], [/\+ (\d) calls? de\b/g, (m, n) => `+ ${n} que ${n === '1' ? 'pagou' : 'pagaram'}`],
    [/\bRaise: All-in\b|\bRaise all-in\b/g, 'All-in'], [/\b[Pp]ush ou fold\?/g, (m) => (m[0] === 'P' ? 'All-in ou desiste?' : 'all-in ou desiste?')], [/\bAll-in ou fold\b/g, 'All-in ou desistir'], [/\ball-in ou fold\b/g, 'all-in ou desistir'],
    [/\bnem o call nem o raise têm EV positivo\b/g, 'nem pagar nem aumentar dá lucro'], [/\bnem o call nem o\b/g, 'nem pagar nem o'], [/\bentão o call é lucrativo\b/g, 'então pagar dá lucro'], [/\bentão o call perde dinheiro\b/g, 'então pagar perde dinheiro'],
    [/\bcostuma ficar largo e o call do BB, apertado\b/g, 'costuma ficar largo, e o BB paga com menos mãos'], [/\bO call dele é calculado contra esse range, e não contra um range fixo\b/g, 'As mãos com que ele paga são calculadas contra esse range, e não são fixas'], [/\bentre o range de all-in e o call de quem abriu\b/g, 'entre o range de all-in e as mãos com que quem abriu paga'],
    [/\bEV\(call\)/g, 'EV(pagar)'], [/\b1 − fold%/g, '1 − % que desiste'], [/\bfold%/g, '% que desiste'], [/\bseu call\b(?= \d)/g, 'o que você paga'], [/\bo seu call\b/g, 'o que você pagou'], [/\bseu call\b/g, 'o que você paga'],
    [/\brange de call de Nash do BB\b/g, 'range de Nash com que o BB paga'], [/\brange de calls?\b/g, 'range de quem paga'], [/\brange de push\b/g, 'range de all-in'], [/\brange de open\b/g, 'range de abertura'], [/\bRange de call do BB\b/g, 'Range com que o BB paga'], [/\bRange de push\b/g, 'Range de all-in'], [/\bRange de open\b/g, 'Range de abertura'],
    // os textos do Aprender
    [/\bo seu próprio call\b/g, 'o que você mesmo paga'], [/\bvalor do call\b/g, 'o que você paga'], [/\bvalor do raise\b/g, 'o que você põe'], [/\bEV\(raise\)/g, 'EV(aumentar)'], [/\b(abra|entre) com raise\b/g, '$1 aumentando'], [/\b(\d+)% de folds\b/g, '$1% de desistências'], [/\bfold necessário\b/g, 'desistência necessária'], [/\bFold do vilão\b/g, 'O vilão desiste'],
    [/\bum call é /g, 'pagar é '], [/\bo mesmo call\b/g, 'a mesma jogada'], [/\bDar check\b/g, 'Passar'], [/\bDar raise\b/g, 'Aumentar'], [/([;,]) mais check\b/g, '$1 passe mais'], [/\bMais check\b/g, 'Passe mais'], [/([;,]) check (com|no) /g, '$1 passe $2 '], [/ \(open-ended\)/g, ''], [/\+ open-ended\b/g, '+ sequência aberta'], [/\bOpen-raise\b/g, 'Abertura'], [/\bo open é pequeno\b/g, 'a abertura é pequena'], [/\bum open\b/g, 'uma abertura'], [/\bo (?=% que desiste é)/g, 'a '],
    [/\bdo call\b/g, 'de pagar'], [/\bo call\b/g, 'pagar'], [/\bO call\b/g, 'Pagar'], [/\bprefere call: o raise\b/g, 'prefere pagar: o aumento'],
    // passar: o verbo acompanha quem joga
    [/\b(?:dê|faça) mais check\b/g, 'passe mais'], [/\bFaça mais check\b/g, 'Passe mais'], [/\bdaria check\b/g, 'passaria'], [/\bderam check\b/g, 'passaram'], [/\bdeu check\b/g, 'passou'], [/\bdão check\b/g, 'passam'], [/\bdá check\b/g, 'passa'], [/\bdar check\b/g, 'passar'], [/\bdê check\b/g, 'passe'], [/\bdando check\b/g, 'passando'],
    [/\bcom o check\b/g, 'passando'], [/\bo check\b/g, 'passar'], [/\bO check\b/g, 'Passar'], [/([,:→]) check\b/g, '$1 passe'], [/\bChecks?\b/g, 'Passar'], [/\bchecks?\b/g, 'passar'],
    // aumentar
    [/\bdão raise\b/g, 'aumentam'], [/\bdá raise\b/g, 'aumenta'], [/\bdar raise\b/g, 'aumentar'], [/\bum raise\b/g, 'um aumento'], [/\bUm raise\b/g, 'Um aumento'], [/\bo raise\b/g, 'aumentar'], [/\bO raise\b/g, 'Aumentar'], [/\bleva raise\b/g, 'leva aumento'], [/\bo aumento ganha o pote\b/g, 'aumentar ganha o pote'], [/\bmin-raise\b/g, 'aumento mínimo'], [/\bopen-raise\b/g, 'abertura'], [/\bRaises?\b/g, 'Aumentar'], [/\braises?\b/g, 'aumentar'],
    // desistir
    [/\bfolds suficientes\b/g, 'desistências suficientes'], [/\bFold necessário\b/g, 'Desistência necessária'], [/\bfold equity\b/gi, (m) => m.replace(/fold/i, (f) => f[0] + '\u0001' + f.slice(1))], [/\bpush\/fold\b/gi, (m) => m.replace(/push/i, (p) => p[0] + '\u0001' + p.slice(1)).replace(/fold/i, (f) => f[0] + '\u0001' + f.slice(1))], [/\bFolds?\b/g, 'Desistir'], [/\bfolds?\b/g, 'desistir'],
    // pagar, all-in e abrir
    [/\b(\d+) calls\b/g, '$1 pagaram'], [/\bCalls?\b/g, 'Pagar'], [/\bcalls?\b/g, 'pagar'], [/\bPush\b/g, 'All-in'], [/\bpush\b/g, 'all-in'],
    [/\bopen-ended\b/g, 'aberta nas duas pontas'], [/\bcontra open\b/g, 'contra abertura'], [/\bo open pequeno coloca\b/g, 'a abertura pequena coloca'], [/\bopen pequeno\b/g, 'abertura pequena'], [/\bo open padrão é pequeno\b/g, 'a abertura padrão é pequena'], [/\bo open padrão\b/g, 'a abertura padrão'], [/\bdo open\b/g, 'da abertura'], [/\bo open\b/g, 'a abertura'], [/\bOpen de\b/g, 'Abertura de'], [/\bOpen\b/g, 'Abertura'], [/\bopen\b/g, 'abertura'],
    [/\u0001/g, ''],
  ];
  const troca = (s) => TROCAS.reduce((x, [a, b]) => x.replace(a, b), s);
  // Só o texto: as marcas do HTML passam como estão
  const nomes = (h) => String(h == null ? '' : h).split(/(<[^>]*>)/).map(p => (p[0] === '<' ? p : troca(p))).join('');
  // O nome de uma resposta: "Call (2 BB)" vira "Pagar (2 BB)", e "Desistir (fold)" fica só "Desistir"
  const rotulo = (l) => troca(String(l)).replace(/ \((?:desistir|pagar|all-in|passar)\)$/, '').replace(/\(aumentar /, '(');

  // ---------- o porquê em uma frase ----------
  const limpa = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const lePct = (s) => [...s.matchAll(/(\d+(?:,\d+)?)%/g)].map(m => parseFloat(m[1].replace(',', '.')));
  const umas = (p) => (p < 0.5 ? 'quase nenhuma' : p > 99.4 ? 'quase todas' : `umas ${Math.round(p)}`);
  // Chance contra preço, a conta de quase tudo: "de cada 100 vezes"
  function preco(tem, pede, { draw, paga, icm, empate }) {
    const a = Math.round(tem), b = Math.round(pede), perto = Math.abs(a - b) <= 2;
    const fim = empate ? 'as duas respostas valem' : perto ? (paga ? 'vale pagar, por pouco' : 'melhor desistir, por pouco') : paga ? 'vale pagar' : 'melhor desistir';
    return `De cada 100 vezes, você ${draw ? 'completa a mão em' : 'ganha'} ${umas(tem)}. O preço pede ${b}: ${fim}.${icm && !paga ? ` ${icm}` : ''}`;
  }
  // Na mesa final todos já têm prêmio: o que custa caro é cair antes dos outros
  const caro = (ex) => /mesa final/i.test(limpa([ex.phase, ex.question, ...(ex.notes || []).map(n => `${n.label} ${n.value}`)].join(' '))) ? 'Na mesa final, cair antes dos outros custa caro.' : 'Perto do prêmio, cair custa mais caro.';
  // Com quantas mãos o outro vai all-in, tirado do texto do motor
  const empurra = (ex) => { const m = /empurra cerca de (\d+)%/.exec(limpa(ex.explanation).replace(/ %/g, '%')); return m ? Number(m[1]) : 100; };
  // O flop de quem abriu: o que manda é a mesa e o que a pessoa tem na mão
  function flop(ex, b) {
    const E = Engine, tex = E.textureOf(ex.board), made = E.madeClass(ex.hero, ex.board), draw = E.drawOuts(ex.hero, ex.board).length >= 8, forte = ['forte', 'overpair', 'toppair'].includes(made);
    const depois = ex.subtype === 'cbet_oop' ? 'Passe e veja o que ele faz.' : 'Passe e veja a próxima carta de graça.';
    if (b === 'check') return ex.subtype === 'cbet_multi' ? 'Contra dois, alguém costuma ter acertado. Sem mão forte, passe.' : tex.kind === 'middle' ? `Essa mesa ajuda mais o outro jogador do que você. ${depois}` : `Sua mão tem pouco a ganhar apostando aqui. ${depois}`;
    if (forte) return b === 'big' ? 'Você está na frente, mas a próxima carta pode ajudar o outro. Aposte grande e cobre caro para ele ver.' : 'Você está na frente, e mãos piores pagam uma aposta pequena.';
    if (draw) return b === 'big' ? 'Faltam poucas cartas para a sua mão ficar ótima. A aposta grande também pode ganhar o pote já.' : 'Sua mão ainda pode melhorar, e uma aposta pequena já faz muita gente desistir.';
    return b === 'big' ? 'Há muitas cartas boas para o outro jogador. Aposte grande para ele pagar caro.' : !tex.dry && !tex.paired ? 'O outro jogador erra essa mesa muitas vezes. Uma aposta pequena costuma levar o pote.' : 'O outro jogador quase nunca acerta uma mesa assim. Uma aposta pequena leva o pote muitas vezes.';
  }
  const TAM = { s33: 'Mãos piores ainda pagam uma aposta pequena, e você está na frente delas.', s75: 'Sua mão é forte: essa aposta tira bastante de quem paga, sem assustar demais.' };
  function monta(ex) {
    const w = limpa(ex.why), p = lePct(w), b = ex.best[0], empate = ex.correct.length > 1, s = ex.subtype, atras = Number((/(\d+) (?:jogador|atrás)/.exec(w) || [])[1]) || 0, N = (re) => { const m = re.exec(w); return m ? m.slice(1) : null; };
    switch (s) {
      case 'call_fold': case 'call_vs_range': case 'call_multiway': case 'allin_call': case 'icm_call': case 'icm_pko':
        return p.length < 2 ? '' : preco(p[0], p[1], { draw: s === 'call_fold', paga: b === 'call', icm: /pelo ICM/.test(w) && caro(ex), empate });
      case 'satellite': return b === 'call' ? 'Aqui esperar não basta para garantir a vaga, e a sua mão é boa o bastante para pagar.' : 'Todas as vagas valem o mesmo: ganhar fichas ajuda pouco, e perder pode tirar você do torneio.';
      case 'required_equity': case 'spr_need': { const m = N(/(\d[\d.,]*) ÷ (\d[\d.,]*) = ([\d,]+)%/); return m ? `Você põe ${m[0]} para disputar ${m[1]}. Para não perder fichas, precisa ganhar ${Math.round(parseFloat(m[2].replace(',', '.')))} de cada 100 vezes.` : ''; }
      case 'spr_calc': { const m = N(/= (\d[\d.,]*) ÷ (\d[\d.,]*) = ([\d,]+)/); return m ? `Sobram ${m[0]} no seu stack e o pote tem ${m[1]}. O que sobra dá ${m[2]} potes: esse é o SPR.` : ''; }
      case 'spr_commit': return empate ? 'Está no limite: dá para ir até o fim ou segurar o pote.' : b === 'no' ? 'Para pôr tudo com esse stack, a mão precisa ser mais forte que a sua.' : 'Sobra pouco stack perto do pote, e a sua mão já é boa o bastante para ir até o fim.';
      case 'mtt_open': case 'abrir_mtt': case 'abrir_cash': case 'mao_pre': case 'rfi': {
        if (/por pouco|logo fora/.test(w) || empate) return b === 'fold' ? 'É uma mão no limite: aqui o costume é desistir.' : 'É uma mão no limite: aqui o costume é abrir.';
        return b === 'fold' ? (atras > 2 ? `Essa mão é fraca para este lugar: ainda faltam falar ${atras} jogadores, e um deles costuma ter coisa melhor.` : atras ? 'Falta pouca gente para falar, e mesmo assim essa mão é fraca. Espere uma melhor.' : 'Essa mão é fraca para abrir deste lugar. Espere uma melhor.') : 'Essa mão é boa o bastante para este lugar. Muitas vezes todos desistem e você já leva os blinds.';
      }
      case 'abrir_push': case 'nash_push': case 'nash_icm': {
        if (/borda/.test(w) || empate) return 'É uma mão no limite: all-in e desistir valem quase o mesmo.';
        return b === 'fold' ? `Mesmo com poucas fichas, essa mão é fraca demais: quem pagar quase sempre estará na frente.${s === 'nash_icm' ? ` ${caro(ex)}` : ''}` : 'Com poucas fichas, o all-in leva os blinds muitas vezes. Se alguém pagar, a mão ainda pode ganhar.';
      }
      case 'nash_call': return /borda/.test(w) || empate ? 'É uma mão no limite: pagar e desistir valem quase o mesmo.' : empurra(ex) < 20 ? (b === 'fold' ? 'Desse lugar ele só vai all-in com mão boa, e a sua fica atrás.' : 'Desse lugar ele só vai all-in com mão boa, mas a sua aguenta.') : b === 'fold' ? 'Mesmo indo all-in com mãos fracas, ele costuma ter coisa melhor que isso.' : 'Ele vai all-in com muita mão fraca, e a sua ganha o bastante para pagar.';
      case 'mtt_reshove': return b === 'fold' ? 'Ele paga vezes demais e, quando paga, costuma estar na frente.' : p.length ? `De cada 100 vezes, ele desiste em ${umas(p[0])} e você leva o pote na hora. Se pagar, a sua mão ainda pode ganhar.` : '';
      case 'bb_defense': return b === 'raise' ? `Aumentar rende mais: ele desiste em ${umas(p[0] || 0)} de cada 100 vezes, e a sua mão segue boa se ele continuar.` : b === 'call' ? 'Você já pôs 1 BB e completa barato. Com esse preço, a mão vale o flop.' : 'Nem o preço barato compensa: a mão é fraca e joga mal depois do flop.';
      case 'cbet': case 'cbet_oop': case 'cbet_multi': case 'mao_flop': return flop(ex, b);
      case 'bet_size': return b === 'check' ? (/mão média/.test(w) ? 'Se você apostar, as mãos piores desistem e só as melhores pagam. Passe e mostre as cartas.' : 'Apostar aqui não traz nada a mais. Passe e mostre as cartas.') : b === 's150' ? (/só ganha se ele desistir|Blefe grande/.test(w) ? 'Sua mão só ganha se ele desistir. Aposte alto para ele largar.' : 'Quase nada ganha de você. Aposte alto e tire o máximo de quem ainda paga.') : /só ganha se ele desistir/.test(w) ? 'Sua mão só ganha se ele desistir, e esse tamanho já basta.' : TAM[b] || '';
      case 'read_main': { const m = N(/é (.+?) \((\d+)%\)/); if (m && b === 'air') return `Quem joga assim muitas vezes não tem nada: é blefe em ${m[1]} de cada 100 mãos.`; return m ? `Quem joga assim tem mais vezes ${m[0].replace(/ \(.*\)$/, '')}: ${m[1]} de cada 100 mãos.` : ''; }
      case 'read_bluff': { const d = /mais ([\d,.]+)% são draws/.exec(w), dr = d ? Math.round(Number(d[1].replace(',', '.'))) : 0; return p.length ? `De cada 100 mãos com que ele aposta assim, ${p[0] < 0.5 ? 'quase nenhuma é blefe puro' : p[0] < 1.5 ? '1 é blefe puro' : `${Math.round(p[0])} são blefe puro`}${dr >= 1 ? ` e outras ${dr} ainda podem melhorar` : ''}.` : ''; }
      case 'read_ahead': return p.length > 1 ? `De cada 100 mãos com que ele aposta, você ganha de ${Math.round(p[0])}. Para pagar, bastam ${Math.round(p[1])}.`.replace(/bastam (\d+)\.$/, (m, n) => (Number(n) > Math.round(p[0]) ? `precisaria de ${n}.` : m)) : '';
      case 'read_hand': return /antes do flop/.test(w) ? 'Com essa mão ele nem teria entrado no pote.' : 'Com essa mão ele não teria apostado até aqui.';
      case 'combos': { const o = ex.options.find(x => x.id === b); return o ? `As cartas que você vê não podem estar com ele. Com as que sobram, dá para montar essa mão de ${o.label} ${o.label === '1' ? 'jeito' : 'jeitos'}.` : ''; }
      case 'ev_call': case 'ev_call_multiway': case 'ev_bluff': { const v = N(/= ([+−-]?)[\d.,]+ BB\.?$/); return p.length > 1 ? `Em 100 vezes, você ganha ${Math.round(p[0])} e perde ${Math.round(p[1])}. Somando tudo, ${v && /= [+−-]?0(?:,0+)? BB\.?$/.test(w) ? 'dá empate' : v && v[0] === '+' ? 'sobra lucro' : v && v[0] ? 'fica no prejuízo' : 'dá quase zero'}.` : ''; }
      case 'mdf': return p.length ? `Se você desistir demais, ele lucra com qualquer carta. Continue em ${Math.round(p[p.length - 1])} de cada 100 vezes.` : '';
      case 'bluff_breakeven': return p.length ? `O blefe se paga se ${/todos juntos/.test(w) ? 'todos desistirem juntos' : 'ele desistir'} em ${Math.round(p[p.length - 1])} de cada 100 vezes.` : '';
      case 'mao_turn_bet': case 'mao_river_bet': return b === 'check' ? (/desistiria só/.test(w) ? 'Ele quase não desistiria: blefar aqui só perde fichas.' : 'Quem pagaria a sua aposta costuma ter mão melhor. Passe.') : /por valor/.test(w) ? 'Você está na frente, e mãos piores pagam: aposte.' : p.length ? `Ele desiste em ${umas(p[0])} de cada 100 vezes: a aposta pode ganhar o pote sem a melhor mão.` : '';
      case 'pre_vs_open': case 'sb_vs_open': case 'vs_3bet': case 'vs_4bet': case 'iso_limp': case 'post_vs_bet': case 'mao_turn': case 'mao_river':
        if (b === 'raise') return /por valor/.test(w) ? 'Você está na frente da maioria das mãos dele. Aumente: mãos piores pagam.' : p.length ? `De cada 100 vezes, ele desiste em ${umas(p[0])} e você leva o pote na hora. Se continuar, você ainda pode ganhar.` : '';
        return b === 'call' ? 'Sua mão vale o preço, mas não um aumento: aí só as mãos melhores continuariam.' : 'Sua mão ganha vezes de menos para esse preço, e aumentar também não resolve.';
      default: return '';
    }
  }
  // Um texto antigo ou estranho (backup, versão passada) nunca derruba a resposta: sem frase, aparece só o do motor
  function frase(ex) { try { return monta(ex) || ''; } catch (_) { return ''; } }
  // O porquê do motor, com os nomes dos botões. Fora de posição o adversário não é o BB, e o texto da mesa fala dele
  const porque = (ex) => nomes(ex.subtype === 'cbet_oop' ? String(ex.why).replace(/\bo BB\b/g, 'o vilão') : ex.why);
  return { nomes, rotulo, frase, porque };
})();
