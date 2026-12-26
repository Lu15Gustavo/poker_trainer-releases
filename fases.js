// Regras da Jornada, sem tela: o que cada fase treina, quantas mãos tem e as estrelas guardadas.
// As 30 primeiras são fixas: 10 treinos, 3 fases cada (aula, prática e prova). Daí em diante o treino é sorteado,
// em blocos de 10, até a grande final (331 a 333). Cada trecho é uma mesa, e uma mesa abre a seguinte pelas estrelas.
const Fases = (() => {
  const L = Logic;
  const MODS = [...L.TRACK, 'mix'], FIXAS = MODS.length * 3, VIDAS = 3, BLOCO = 10, BLOCOS = 30, FACEIS = 3;
  const MAX = FIXAS + BLOCOS * BLOCO + 3, GRANDE = MODS.length + BLOCOS + 1; // 333 fases em 41 mesas
  const SOLTAS = MODS.length + 2; // desta mesa em diante (fase 41) as 10 fases abrem juntas; antes, uma de cada vez
  // Na Mão completa cada rua é uma decisão, então as contas são outras: uma mão, uma mão e pouco, duas mãos
  const MAOS = { mix: [5, 7, 8], mao: [3, 4, 6] }, unidade = (f) => f.m === 'mao' ? 'decisões' : 'mãos';
  const TIPO = { aula: 'Aprender', pratica: 'Praticar', prova: 'Prova', sorteio: 'Sorteio', final: 'Final', grande: 'Grande final' };

  // Sorteio com semente: a fase 47 é sempre a mesma, em qualquer aparelho
  const rnd = (n, sal) => { let h = Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(sal + 7, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35); h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // De 10 em 10: os 9 treinos em ordem sorteada, sem repetir, e uma final com tudo misturado
  function bloco(b) {
    const m = L.TRACK.slice();
    for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(rnd(b * 31 + i, 3) * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
    return m;
  }
  // ---------- dificuldade: quanto mais fundo na Jornada, mais difícil a decisão ----------
  const fundo = (n) => Math.max(0, Math.min(1, (n - FIXAS - 1) / (MAX - FIXAS - 4))); // 0 na fase 31, 1 da 330 em diante
  // Nível com vírgula, de 1 a 5: 3,4 são 60% das mãos no nível 3 e 40% no 4. Depende só da fase e do nível escolhido
  // no começo, nunca da ficha: assim a fase 200 é sempre mais difícil que a 100. Nas 30 fixas a aula é leve e a prova aperta.
  function nivel(n) {
    const s = L.nivelJornada() + 0.5, u = Math.floor((n - 1) / 3) / (MODS.length - 1);
    return n > FIXAS ? s + (5 - s) * fundo(n) : 1 + (s - 1) * [0.4 * u, 0.35 + 0.4 * u, 0.7 + 0.3 * u][(n - 1) % 3];
  }
  // Os tipos de spot que mais pesam na cabeça: vários oponentes, fora de posição, 3-bet e 4-bet, ICM, blockers.
  // Eles vão tomando o lugar dos outros. Treino e formato sem lista (pot odds, por exemplo) ficam com todos os tipos.
  const DIFICEIS = {
    preflop: { cash: ['bb_defense'], tournament: ['nash_icm', 'mtt_reshove', 'nash_call', 'bb_defense'] },
    postflop: { cash: ['call_multiway', 'cbet_multi', 'cbet_oop', 'bet_size'], tournament: ['allin_call', 'call_multiway', 'cbet_multi', 'cbet_oop', 'bet_size'] },
    leitura: { cash: ['read_ahead', 'read_hand', 'combos', 'read_bluff'], tournament: ['read_ahead', 'read_hand', 'combos', 'read_bluff'] },
    spr: { cash: ['spr_need', 'spr_commit'], tournament: ['spr_need', 'spr_commit'] },
    ev: { cash: ['ev_call_multiway', 'ev_bluff', 'mdf'], tournament: ['icm_pko', 'icm_call', 'satellite', 'ev_call_multiway', 'ev_bluff'] },
    acao: { cash: ['vs_3bet', 'vs_4bet', 'sb_vs_open', 'post_vs_bet'], tournament: ['vs_3bet', 'sb_vs_open', 'post_vs_bet'] },
  };
  // Alguns só existem no torneio quando ele é o único formato do app: vale o que o motor gera
  const dificeis = (m, f) => ((DIFICEIS[m] || {})[f] || []).filter(t => Exercises.DRILL[m][f].includes(t));
  // A mão i (0 é a primeira) da fase, no treino m: as mais difíceis ficam para o fim. ritmo: tempo para procurar o spot.
  // facil: nas três primeiras fases, um adversário só e sem ICM, para a conta do preço aparecer sozinha
  function mao(f, m, i) {
    const x = nivel(f.n), v = Math.min(4, Math.floor(x)), q = fundo(f.n), resto = f.maos - 1 - i;
    const lista = resto < Math.round(q * (f.m === 'mix' ? 1 : 0.7) * f.maos) && dificeis(m, f.format);
    return { lv: resto < Math.round((x - v) * f.maos) ? v + 1 : v, tipo: lista && lista.length ? lista[Math.floor(Math.random() * lista.length)] : null, ritmo: i ? 1 + 2 * q : 1, facil: f.n <= FACEIS };
  }

  const mesaDe = (n) => n <= FIXAS ? Math.ceil(n / 3) : n > MAX - 3 ? GRANDE : MODS.length + Math.ceil((n - FIXAS) / BLOCO);
  function fase(n) {
    const s = App.set(), so = s.formats === 'cash' || s.formats === 'tournament' ? s.formats : null, x = Math.round(nivel(n) * 100) / 100, lv = Math.round(x);
    if (n <= FIXAS) {
      const m = MODS[Math.floor((n - 1) / 3)], k = (n - 1) % 3, mix = m === 'mix';
      return { n, m, mesa: mesaDe(n), tipo: ['aula', 'pratica', 'prova'][k], format: so || 'cash', lv, nivel: x, maos: (MAOS[m] || [3, 5, 7])[k], aula: !k && !mix };
    }
    const format = so || (rnd(n, 11) < 0.5 ? 'cash' : 'tournament');
    if (n > MAX - 3) return { n, m: 'mix', mesa: GRANDE, tipo: 'grande', format, lv, nivel: x, maos: 10 - (MAX - n), aula: false };
    // As mãos também crescem: uma a mais a cada 10 blocos
    const b = Math.floor((n - FIXAS - 1) / BLOCO), k = (n - FIXAS - 1) % BLOCO, fim = k === BLOCO - 1;
    return { n, m: fim ? 'mix' : bloco(b)[k], mesa: mesaDe(n), tipo: fim ? 'final' : 'sorteio', format, lv, nivel: x, maos: fim ? 8 : 6 + Math.floor(b / 10), aula: false };
  }
  // A mesa (trecho do mapa) que contém a fase: os 3 passos de um treino ou 10 sorteadas
  function mesa(k) {
    if (k <= MODS.length) return { k, de: (k - 1) * 3 + 1, ate: k * 3, m: MODS[k - 1], nome: L.modName(MODS[k - 1]) };
    if (k === GRANDE) return { k, de: MAX - 2, ate: MAX, m: null, nome: 'Grande final' };
    const de = FIXAS + (k - MODS.length - 1) * BLOCO + 1;
    return { k, de, ate: de + BLOCO - 1, m: null, nome: `Fases ${de} a ${de + BLOCO - 1}` };
  }

  // ---------- progresso: um algarismo por fase, com as estrelas (0 a 3; 0 = ainda não passou) ----------
  const limpa = (t) => (/^[0-3]{0,5000}$/.test(String(t || '')) ? String(t || '').slice(0, MAX).replace(/0+$/, '') : '');
  const feitas = () => limpa(App.set().jornada);
  const st = (s, n) => Number(s[n - 1]) || 0;
  const estrelas = (n) => st(feitas(), n);
  const total = () => [...feitas()].reduce((a, c) => a + Number(c), 0);
  const quantas = (s = feitas()) => s.replace(/0/g, '').length;
  // Junta dois progressos pelo melhor de cada fase (backup, duas janelas)
  const junta = (a, b) => { a = limpa(a); b = limpa(b); let r = ''; for (let i = 0; i < Math.max(a.length, b.length); i++) r += Math.max(Number(a[i]) || 0, Number(b[i]) || 0); return r; };
  // Passou da fase n. Quem foi direto para a prova de um treino mostrou que sabe o que vinha antes dela: as fases
  // puladas ganham as estrelas da prova, até 2. Assim o atalho também chega às 6 estrelas que abrem a próxima mesa.
  function grava(antes, n, v) {
    const s = limpa(antes); if (!(v >= 1 && v <= 3) || !(n >= 1 && n <= MAX)) return s;
    const r = [...s.padEnd(n, '0')];
    if (n <= FIXAS && s.length < n) for (let i = mesa(mesaDe(n)).de; i < n; i++) if (r[i - 1] === '0') r[i - 1] = String(Math.min(v, 2));
    r[n - 1] = String(Math.max(st(s, n), v));
    return r.join('');
  }

  // ---------- a prova para pular fases ----------
  // Opcional, para quem já joga bem: 10 mãos no nível 3. Quanto mais certas, mais longe a pessoa começa. Os portões continuam valendo
  const SALTO = { maos: 10, nivel: 3, metas: [[7, 31], [8, 61], [9, 91], [10, 121]] };
  const chega = (certas) => { const m = SALTO.metas.filter(x => certas >= x[0]).pop(); return m ? m[1] : 0; };
  // Uma mão de cada assunto, em ordem sorteada, e mais duas. A Mão completa fica de fora: cada rua dela é uma decisão
  function assuntos() {
    const l = L.TRACK.filter(m => m !== 'mao'), mistura = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    return mistura([...l, ...mistura(l.slice()).slice(0, SALTO.maos - l.length)]);
  }
  // As fases antes de n ficam feitas, com o mínimo de estrelas para cada mesa abrir a seguinte. O que já era melhor não muda
  function salta(antes, n) {
    const r = [...limpa(antes).padEnd(n - 1, '0')].map((x, i) => i < n - 1 && x === '0' ? '2' : x);
    for (let k = 1; k <= GRANDE && mesa(k).ate < n; k++) for (let i = mesa(k).de; placar(k, r.join('')).falta > 0; i++) if (r[i - 1] < '3') r[i - 1] = String(Number(r[i - 1]) + 1);
    return r.join('');
  }

  // ---------- o que está aberto ----------
  // Estrelas que a mesa pede para abrir a próxima: 6 das 9 em cada treino do começo; depois, média acima de 70% (22 das 30)
  const minimo = (k) => k <= MODS.length ? 6 : k < GRANDE ? Math.floor(BLOCO * 3 * 0.7) + 1 : 0;
  function placar(k, s = feitas()) {
    const m = mesa(k); let tem = 0, restam = 0;
    for (let n = m.de; n <= m.ate; n++) { tem += st(s, n); if (!st(s, n)) restam++; }
    return { tem, max: (m.ate - m.de + 1) * 3, restam, falta: Math.max(0, minimo(k) - tem) };
  }
  // Portões: as fases depois das 30 fixas, divididas pelos 5 níveis de ficha (303 / 5 = 60 e sobra). Para passar da fase 90
  // todos os treinos precisam da ficha 1; da 150, da ficha 2; da 210, da 3; da 270, da 4; da 330, da 5.
  const TRECHO = Math.floor((MAX - FIXAS) / 5);
  // O nível que o portão no fim da mesa k pede; 0 = não há portão ali
  const portao = (k) => { const g = (mesa(k).ate - FIXAS) / TRECHO; return g > 0 && Number.isInteger(g) ? g : 0; };
  // A ficha de cada treino, no formato do app, e os acertos seguidos que já tem para subir. Guarda a última conta: o mapa pergunta muitas vezes
  let conta = {};
  function fichas() {
    const r = App.results(), de = L.TRACK.map(m => L.startLevel(m)).join(''), fm = App.set().format;
    if (conta.r !== r || conta.n !== r.length || conta.de !== de || conta.fm !== fm) { const lv = L.levels(); conta = { r, n: r.length, de, fm, f: L.TRACK.map(m => ({ m, lv: Stats.levelOf(lv, m, fm, L.startLevel(m)), up: (lv[`${m}|${fm}`] || {}).up || 0 })) }; }
    return conta.f;
  }
  // Os treinos abaixo do nível g, do mais perto ao mais longe de chegar lá. Portão que já abriu não pede mais nada
  const faltam = (g) => g <= (App.set().portao || 0) ? [] : fichas().filter(x => x.lv < g).sort((a, b) => b.lv - a.lv || b.up - a.up);
  // Quem já jogou uma fase depois desta mesa passou por ela antes de a regra existir: ninguém perde o lugar
  const passou = (k, s) => { if (s.length > mesa(k).ate) return true; const p = placar(k, s); return !p.restam && !p.falta && !faltam(portao(k)).length; };
  const topo = (s = feitas()) => { let k = 1; while (k < GRANDE && passou(k, s)) k++; return k; }; // a última mesa aberta
  // Parado no portão: a mesa está pronta e só faltam fichas
  function barrado(s = feitas()) { const k = topo(s), g = portao(k), p = g && placar(k, s); return g && !p.restam && !p.falta ? { k, nivel: g, faltam: faltam(g) } : null; }
  // Portão que abriu fica aberto, mesmo que uma ficha desça depois
  function confere() { const g = Math.floor((mesa(topo()).de - 1 - FIXAS) / TRECHO); if (g > (App.set().portao || 0)) App.save({ portao: g }); }
  // A fase da vez: a primeira que falta na última mesa aberta. Com todas feitas, a de menos estrelas; no portão, a última
  function atual(s = feitas()) {
    if (barrado(s)) return mesa(topo(s)).ate;
    const m = mesa(topo(s)), ns = Array.from({ length: m.ate - m.de + 1 }, (_, i) => m.de + i), min = Math.min(...ns.map(n => st(s, n)));
    return min === 3 ? m.ate : ns.find(n => st(s, n) === min);
  }
  function livre(n, s = feitas()) {
    const k = mesaDe(n), t = topo(s);
    return k < t || (k === t && (k >= SOLTAS || !!st(s, n) || n === atual(s)));
  }

  return { unidade, MODS, FIXAS, FACEIS, VIDAS, BLOCO, TIPO, MAX, GRANDE, SOLTAS, DIFICEIS, fase, mao, mesa, mesaDe, limpa, atual, estrelas, total, quantas, junta, grava, SALTO, chega, assuntos, salta, feitas, minimo, placar, topo, livre, portao, fichas, faltam, barrado, confere };
})();
