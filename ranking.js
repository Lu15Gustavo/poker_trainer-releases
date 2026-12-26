// O ranking com os amigos, sem tela: os números que cada um mostra, a ordem das classificações e a conferência do
// que chega do servidor. As tabelas e as funções estão no fim do supabase.sql.
const Ranking = (() => {
  const L = Logic, NOME = /^[A-Za-z0-9][A-Za-z0-9._]{1,18}[A-Za-z0-9]$/; // a mesma regra da tabela perfis
  const vizinho = (dia, n) => { const d = new Date(dia + 'T12:00:00'); d.setDate(d.getDate() + n); return Stats.dayKey(d.getTime()); };

  // Dias seguidos terminando o desafio do dia, acertando ou não. dia: o último deles, para o aparelho dos amigos saber
  // se a sequência ainda vale. Quem ainda não jogou hoje continua com a de ontem
  function desafio(results = App.results(), hoje = L.todayKey()) {
    const feito = (dia) => Stats.dailyLadder(porDia.get(dia) || [], dia, L.X.DAILY_STEPS).done, porDia = new Map();
    for (const r of results) if (r.daily) { if (!porDia.has(r.daily)) porDia.set(r.daily, []); porDia.get(r.daily).push(r); }
    const fim = feito(hoje) ? hoje : vizinho(hoje, -1);
    let n = 0; for (let d = fim; feito(d); d = vizinho(d, -1)) n++;
    return { desafio: n, desafio_dia: n ? fim : null };
  }
  // A semana começa na segunda-feira, no dia do aparelho. Contam as mãos certas de qualquer treino, e quem chegou agora
  // disputa de igual para igual com quem joga há meses
  const segunda = (hoje = L.todayKey()) => vizinho(hoje, -((new Date(hoje + 'T12:00:00').getDay() + 6) % 7));
  function semana(results = App.results(), hoje = L.todayKey()) {
    const de = segunda(hoje), t0 = new Date(de + 'T00:00:00').getTime(), t1 = new Date(vizinho(de, 7) + 'T00:00:00').getTime(), l = Stats.answered(results.filter(r => r.ts >= t0 && r.ts < t1));
    return { semana: de, certas: l.filter(r => r.correct).length, maos: l.length };
  }
  // O que os amigos veem de mim. Só entra o treino já jogado: a ficha de partida, do quiz, não vale posição
  function meus() {
    const f = App.set().format, lv = L.levels(), fichas = {};
    for (const m of L.TRACK) if (L.moduleInfo(m, f, lv).n) fichas[m] = [L.levelOf(m, f), (lv[`${m}|${f}`] || {}).up || 0];
    return { fases: Fases.quantas(), estrelas: Fases.total(), fichas, ...desafio(), ...semana() };
  }

  // Os números dos amigos saem do aparelho deles: aqui só passa o que tem o formato certo
  const int = (x, max) => Math.max(0, Math.min(max, Math.floor(Number(x)) || 0));
  const lista = (x) => (Array.isArray(x) ? x : []).filter(p => p && NOME.test(p.usuario)).slice(0, 300);
  const pessoa = (p) => ({ usuario: p.usuario, foto: /^[a-z0-9-]{1,20}$/.test(p.foto) ? p.foto : '' });
  function numeros(p) {
    const fichas = {}; for (const m of L.TRACK) { const x = p.fichas && p.fichas[m]; if (Array.isArray(x) && int(x[0], 5)) fichas[m] = [int(x[0], 5), int(x[1], 3)]; }
    return { fases: int(p.fases, Fases.MAX), estrelas: int(p.estrelas, Fases.MAX * 3), fichas, desafio: int(p.desafio, 20000), desafio_dia: /^\d{4}-\d\d-\d\d$/.test(p.desafio_dia) ? p.desafio_dia : null, semana: /^\d{4}-\d\d-\d\d$/.test(p.semana) ? p.semana : null, certas: int(p.certas, 20000), maos: int(p.maos, 20000) };
  }
  const limpa = (d) => ({ amigos: lista((d || {}).amigos).map(p => ({ ...pessoa(p), eu: p.eu === true, ...numeros(p) })), recebidos: lista((d || {}).recebidos).map(pessoa), enviados: lista((d || {}).enviados).map(pessoa) });

  // Quanto vale cada um numa classificação: compara o primeiro número e, no empate, o segundo. null: ainda não entrou nela
  const VALOR = {
    semana: (p, _m, hoje) => (p.certas || p.maos) && p.semana === segunda(hoje) ? [p.certas, p.certas - p.maos] : null, // no empate, quem errou menos
    jornada: (p) => p.fases ? [p.fases, p.estrelas] : null,
    treinos: (p, m) => p.fichas[m] || null,
    desafio: (p, _m, hoje) => p.desafio && p.desafio_dia >= vizinho(hoje, -1) ? [p.desafio, 0] : null,
  };
  // Em ordem, com a posição de cada um. Empate de verdade divide a posição: 1, 2, 2, 4
  function ordena(gente, tipo, modulo, hoje = L.todayKey()) {
    const l = gente.map(p => ({ p, v: VALOR[tipo](p, modulo, hoje) })), vs = (a, b) => !a.v || !b.v ? !!b.v - !!a.v : b.v[0] - a.v[0] || b.v[1] - a.v[1];
    l.sort((a, b) => vs(a, b) || b.p.eu - a.p.eu || a.p.usuario.localeCompare(b.p.usuario));
    l.forEach((x, i) => { x.pos = !x.v ? 0 : i && !vs(l[i - 1], x) ? l[i - 1].pos : i + 1; });
    return l;
  }
  return { NOME, desafio, segunda, semana, meus, limpa, ordena };
})();
