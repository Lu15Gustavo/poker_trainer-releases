// Cálculo de métricas a partir da lista de respostas salvas.
const Stats = (() => {
  const dayKey = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  // Tempo esgotado tem categoria própria: não entra no acerto nem no nível (v0.19).
  const answered = (list) => list.filter(r => !r.timeout);
  const acc = (list) => { const l = answered(list); return l.length ? l.filter(r => r.correct).length / l.length : null; };
  const timeouts = (list) => list.filter(r => r.timeout).length;
  // O desafio do dia fica à parte das estatísticas gerais (spots escolhidos a dedo, mais difíceis).
  const training = (list) => list.filter(r => !r.daily);

  function filter(results, module, format) {
    return results.filter(r => (!module || r.module === module) && (!format || r.format === format));
  }

  function summary(results) {
    const today = dayKey(Date.now());
    const days = new Set(results.map(r => dayKey(r.ts)));
    // sequência de dias seguidos treinando, terminando hoje ou ontem
    let streak = 0;
    const d = new Date(); d.setHours(12);
    if (!days.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
    while (days.has(dayKey(d.getTime()))) { streak++; d.setDate(d.getDate() - 1); }
    const last50 = results.slice(-50);
    return {
      total: results.length,
      accuracy: acc(results),
      last50: acc(last50),
      today: results.filter(r => dayKey(r.ts) === today).length,
      streak,
    };
  }

  function byModule(results, modules, formats) {
    const rows = [];
    for (const m of Object.keys(modules)) for (const f of Object.keys(formats)) {
      const list = filter(results, m, f);
      const recent = list.slice(-30);
      const older = list.slice(-60, -30);
      rows.push({ module: m, format: f, n: list.length, acc: acc(list), recent: acc(recent), trend: (older.length >= 10 && recent.length >= 10) ? acc(recent) - acc(older) : null });
    }
    return rows;
  }

  // Nível de dificuldade (1 a 5) por módulo e formato, refeito a partir das respostas em ordem:
  // sobe depois de LEVEL_UP acertos seguidos; desce depois de 2 erros sem 2 acertos seguidos no meio.
  // junta (opcional): o formato que herda a ficha dos outros. É para o app com um formato só: quem subiu no cash não
  // recomeça de baixo no torneio.
  const LEVEL_UP = 4;
  function levels(results, start = 1, junta = null) {
    const st = {};
    for (const r of results) {
      if (r.daily || !r.module || r.timeout) continue;
      const k = r.module + '|' + r.format;
      const s = st[k] || (st[k] = { level: start, up: 0, down: 0 });
      if (r.correct) {
        s.up++;
        if (s.up >= 2) s.down = 0;
        if (s.up >= LEVEL_UP) { s.level = Math.min(5, s.level + 1); s.up = 0; }
      } else {
        s.down++; s.up = 0;
        if (s.down >= 2) { s.level = Math.max(1, s.level - 1); s.down = 0; }
      }
      if (junta && r.format !== junta) {
        const j = st[r.module + '|' + junta] || (st[r.module + '|' + junta] = { level: start, up: 0, down: 0 });
        if (s.level > j.level || (s.level === j.level && s.up > j.up)) { j.level = s.level; j.up = s.up; j.down = 0; }
      }
    }
    return st;
  }
  const levelOf = (st, module, format, start = 1) => (st[module + '|' + format] || { level: start }).level;

  // Desafio do dia em degraus: quantos acertou em sequência e se já terminou (errou um ou fez todos).
  function dailyLadder(results, day, steps = 5) {
    const list = results.filter(r => r.daily === day).sort((a, b) => a.ts - b.ts);
    const passed = list.filter(r => r.correct).length;
    const failed = list.some(r => !r.correct);
    return { list, step: list.length, passed, failed, done: failed || list.length >= steps, steps };
  }

  // Pontos fracos: tipos de spot com mais erros nas últimas respostas (mínimo de 5 de cada).
  function weakSpots(results, recent = 400, min = 12) {
    const map = new Map();
    for (const r of results.slice(-recent)) {
      if (!r.subtype || r.daily || r.timeout) continue;
      const k = r.module + '|' + r.format + '|' + r.subtype;
      if (!map.has(k)) map.set(k, { module: r.module, format: r.format, subtype: r.subtype, n: 0, ok: 0, lossBB: 0, nBB: 0 });
      const e = map.get(k); e.n++; if (r.correct) e.ok++;
      if (r.unit === 'BB' && Number.isFinite(r.evLoss)) { e.lossBB += r.evLoss; e.nBB++; }
    }
    return [...map.values()].filter(e => e.n >= min)
      .map(e => ({ ...e, acc: e.ok / e.n, avgLoss: e.nBB ? e.lossBB / e.nBB : null }))
      .sort((a, b) => a.acc - b.acc || (b.avgLoss || 0) - (a.avgLoss || 0));
  }

  // Série diária de acerto (últimos N dias com atividade)
  function daily(results, maxDays = 30) {
    const map = new Map();
    for (const r of results) {
      const k = dayKey(r.ts);
      if (!map.has(k)) map.set(k, { day: k, n: 0, ok: 0 });
      if (r.timeout) continue;
      const e = map.get(k); e.n++; if (r.correct) e.ok++;
    }
    return [...map.values()].filter(e => e.n).sort((a, b) => a.day < b.day ? -1 : 1).slice(-maxDays).map(e => ({ ...e, acc: e.ok / e.n }));
  }

  // Média móvel de acerto (janela de N respostas) ao longo de todas as respostas
  function rolling(results, win = 20) {
    const out = [];
    let ok = 0;
    results = answered(results);
    for (let i = 0; i < results.length; i++) {
      if (results[i].correct) ok++;
      if (i >= win && results[i - win].correct) ok--;
      if (i >= win - 1) out.push({ i: i + 1, acc: ok / win });
    }
    return out;
  }

  function sessions(results) {
    const map = new Map();
    for (const r of results) {
      if (!map.has(r.session)) map.set(r.session, { session: r.session, start: r.ts, module: r.module, format: r.format, n: 0, ok: 0, list: [] });
      const s = map.get(r.session); s.list.push(r);
      if (r.timeout) s.timeouts = (s.timeouts || 0) + 1; else { s.n++; if (r.correct) s.ok++; }
      if (s.module !== r.module) s.module = 'mix';
    }
    return [...map.values()].filter(s => s.n).map(s => ({ ...s, ev100: evPer100(s.list), evN: evCount(s.list) })).sort((a, b) => b.start - a.start);
  }

  // ---- métricas de EV e tempo (v0.8) ----
  // BB perdidos a cada 100 decisões, contando só as decisões avaliadas por EV em BB.
  const evList = (results) => results.filter(r => r.unit === 'BB' && Number.isFinite(r.evLoss) && !r.timeout); // o tempo esgotado fica fora daqui e do acerto
  function evPer100(results) {
    const l = evList(results);
    return l.length ? l.reduce((a, r) => a + r.evLoss, 0) / l.length * 100 : null;
  }
  // quantas decisões entram na conta acima (as que têm EV em BB)
  const evCount = (results) => evList(results).length;
  function avgMs(results) {
    const l = results.filter(r => r.ms > 0 && r.ms < 600000 && !r.timeout);
    return l.length ? l.reduce((a, r) => a + r.ms, 0) / l.length : null;
  }
  function grades(results) {
    const c = { best: 0, ok: 0, inacc: 0, blunder: 0 };
    for (const r of results) { if (r.timeout) continue; const g = r.grade || (r.correct ? 'best' : 'blunder'); if (g in c) c[g]++; }
    return c;
  }
  // Recorte por período: últimos N dias (0 = tudo) e o período anterior do mesmo tamanho.
  function period(results, days, now = Date.now()) {
    if (!days) return { cur: results, prev: [] };
    const start = new Date(now); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - days + 1);
    const a = start.getTime(), b = a - days * 86400000;
    return { cur: results.filter(r => r.ts >= a), prev: results.filter(r => r.ts >= b && r.ts < a) };
  }
  // Série diária com acerto, BB/100 e tempo médio
  function dailyFull(results, maxDays = 60) {
    const map = new Map();
    for (const r of results) {
      const k = dayKey(r.ts);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    }
    return [...map.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-maxDays)
      
      .map(([day, l]) => ({ day, n: answered(l).length, nEv: evCount(l), acc: acc(l), ev100: evPer100(l), ms: avgMs(l) }));
  }
  // Média móvel (janela em dias de calendário, não em pontos): suaviza o gráfico sem esconder pausas.
  function movingAvg(series, key, win = 7) {
    const t = (d) => new Date(d.day + 'T12:00:00').getTime();
    const peso = (e) => key === 'ev100' && e.nEv !== undefined ? e.nEv : e.n; // em BB perdidos, só pesam as mãos que têm EV em BB
    return series.map((d) => {
      const end = t(d), l = series.filter(e => e[key] !== null && t(e) <= end && t(e) > end - win * 86400000);
      const w = l.reduce((a, e) => a + peso(e), 0);
      return { day: d.day, v: w ? l.reduce((a, e) => a + e[key] * peso(e), 0) / w : null };
    });
  }
  // Sequência única de "dia treinado" (qualquer decisão conta), com 1 folga por semana: um dia sem treino
  // não quebra a sequência se não houve outra folga nos 7 dias anteriores. Devolve a atual e o recorde.
  function trainStreak(results, now = Date.now()) {
    const days = new Set(results.map(r => dayKey(r.ts)));
    if (!days.size) return { cur: 0, best: 0, freeze: false };
    const step = (d, k) => { const x = new Date(d); x.setDate(x.getDate() + k); return x; };
    // atual: de hoje (ou de ontem, se hoje ainda não treinou) para trás
    let d = new Date(now); d.setHours(12, 0, 0, 0);
    if (!days.has(dayKey(d.getTime()))) d = step(d, -1);
    let cur = 0, lastSkip = -99, freeze = false;
    for (let i = 0; i < 3660; i++, d = step(d, -1)) {
      if (days.has(dayKey(d.getTime()))) { cur++; continue; }
      if (cur > 0 && i - lastSkip >= 7 && days.has(dayKey(step(d, -1).getTime()))) { lastSkip = i; if (i < 7) freeze = true; continue; }
      break;
    }
    // recorde: a mesma regra, do primeiro dia ao último
    const sorted = [...days].sort();
    let x = new Date(sorted[0] + 'T12:00:00'); const end = new Date(sorted[sorted.length - 1] + 'T12:00:00');
    const cal = []; for (; x <= end; x = step(x, 1)) cal.push(days.has(dayKey(x.getTime())));
    // cada bloco de dias pode ser o começo do recorde: a folga de uma sequência que já acabou não pesa na seguinte
    let best = 0;
    for (let a = 0; a < cal.length; a++) {
      if (!cal[a] || (a && cal[a - 1])) continue;
      for (let i = a, run = 0, skip = -99; i < cal.length; i++) {
        if (cal[i]) { run++; best = Math.max(best, run); }
        else if (i - skip >= 7 && cal[i + 1]) skip = i;
        else break;
      }
    }
    return { cur, best: Math.max(best, cur), freeze };
  }
  // Dias desde o último treino (0 = treinou hoje; null = nunca treinou).
  function daysAway(results, now = Date.now()) {
    if (!results.length) return null;
    const last = Math.max(...results.map(r => r.ts));
    const a = new Date(last); a.setHours(0, 0, 0, 0);
    const b = new Date(now); b.setHours(0, 0, 0, 0);
    return Math.round((b - a) / 86400000);
  }
  // Desafio do dia: dias jogados, média de degraus e melhor resultado.
  function dailySummary(results, steps = 5) {
    const days = new Map();
    for (const r of results) if (r.daily) { if (!days.has(r.daily)) days.set(r.daily, []); days.get(r.daily).push(r); }
    const list = [...days.entries()].map(([day, l]) => ({ day, passed: l.filter(r => r.correct).length, n: l.length }));
    return { days: list.length, avg: list.length ? list.reduce((a, d) => a + d.passed, 0) / list.length : null,
      full: list.filter(d => d.passed >= steps).length, best: list.reduce((a, d) => Math.max(a, d.passed), 0) };
  }
  // Decisões por dia nas últimas N semanas (para o calendário)
  function calendar(results, weeks = 18, now = Date.now()) {
    const count = new Map();
    for (const r of results) { const k = dayKey(r.ts); count.set(k, (count.get(k) || 0) + 1); }
    const end = new Date(now); end.setHours(12, 0, 0, 0);
    const start = new Date(end); start.setDate(start.getDate() - (weeks * 7 - 1));
    start.setDate(start.getDate() - start.getDay()); // começa num domingo
    const days = [];
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) { const k = dayKey(d.getTime()); days.push({ day: k, n: count.get(k) || 0, dow: d.getDay() }); }
    return days;
  }
  function toCsv(results, labels = {}) {
    const head = ['data', 'hora', 'modulo', 'formato', 'tipo', 'nota', 'acertou', 'ev_perdido', 'unidade', 'tempo_s', 'desafio_do_dia', 'tempo_esgotado'];
    const q = (v) => { const t = v === null || v === undefined ? '' : String(v); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const rows = results.map(r => {
      const d = new Date(r.ts);
      return [dayKey(r.ts), d.toTimeString().slice(0, 8), (labels.modules || {})[r.module] || r.module, (labels.formats || {})[r.format] || r.format,
        (labels.subtypes || {})[r.subtype] || r.subtype || '', (labels.grades || {})[r.grade] || r.grade || '', r.correct ? 'sim' : 'não',
        Number.isFinite(r.evLoss) ? String(r.evLoss).replace('.', ',') : '', r.unit || '', r.ms ? String(Math.round(r.ms / 100) / 10).replace('.', ',') : '',
        r.daily ? 'sim' : '', r.timeout ? 'sim' : ''].map(q).join(';');
    });
    return [head.join(';'), ...rows].join('\r\n');
  }

  // Gráfico de linha simples em SVG. series: [{name, color, points:[{x(0..1), y(0..1), label}]}]
  // yTicks: [{y(0..1), label}] (padrão: 0% a 100%)
  function lineChart(series, { xLabels = [], yTicks = null } = {}) {
    const W = 560, H = 240, L = 44, R = 14, T = 14, Bm = 30;
    const iw = W - L - R, ih = H - T - Bm;
    let g = '';
    const ticks = yTicks || [0, 25, 50, 75, 100].map(y => ({ y: y / 100, label: y + '%' }));
    for (const tk of ticks) {
      const py = T + ih - tk.y * ih;
      g += `<line x1="${L}" x2="${W - R}" y1="${py}" y2="${py}" stroke="#232833" stroke-width="1"/>`;
      g += `<text x="${L - 8}" y="${py + 4}" fill="#8a93a2" font-size="11" text-anchor="end">${tk.label}</text>`;
    }
    xLabels.forEach(({ x, label }) => {
      g += `<text x="${L + x * iw}" y="${H - 8}" fill="#8a93a2" font-size="11" text-anchor="middle">${label}</text>`;
    });
    for (const s of series) {
      if (!s.points.length) continue;
      const pts = s.points.map(p => [L + p.x * iw, T + ih - p.y * ih]);
      g += `<polyline fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${pts.map(p => p.join(',')).join(' ')}"/>`;
      if (s.dots) pts.forEach((p, i) => { g += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${s.color}"><title>${s.points[i].label || ''}</title></circle>`; });
    }
    return `<svg viewBox="0 0 ${W} ${H}" role="img">${g}</svg>`;
  }

  return { levels, levelOf, LEVEL_UP, dailyLadder, weakSpots, summary, byModule, daily, rolling, sessions, filter, lineChart, dayKey, acc, evPer100, evCount, avgMs, grades, period, dailyFull, movingAvg, dailySummary, trainStreak, daysAway, calendar, toCsv, timeouts, training, answered };
})();
if (typeof module !== 'undefined') module.exports = Stats;
