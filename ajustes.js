// Confere a rotina, o nível e o quiz que chegam de fora: de um backup (celular) ou da conta online (celular e Windows).
// Número vira número e opção precisa existir nesta versão do app; o que não serve fica de fora.
const Ajustes = (() => {
  const no = typeof module !== 'undefined';
  const OB = no ? require('./onboarding.js') : Onboarding, X = no ? require('./exercises.js') : Exercises, T = no ? require('./tutorial.js') : Tutorial;
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const list = (x) => Array.isArray(x) ? x : [];
  const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
  const oneOf = (v, opts, d) => opts.includes(v) ? v : d;
  const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const vals = (k) => OB[k].map(x => x.v);

  function plan(p) {
    if (!isObj(p) || !Array.isArray(p.days) || !p.days.length || p.days.length > 5000) return null;
    const terms = (a) => list(a).filter(id => OB.termById[id]);
    const task = (t) => {
      if (!isObj(t)) return null;
      switch (t.kind) {
        case 'learn': return T.TOPICS.some(x => x.id === t.topic) ? { kind: 'learn', topic: t.topic } : null;
        case 'terms': { const l = terms(t.terms); return l.length ? { kind: 'terms', terms: l } : null; }
        case 'train': return X.MODULES[t.module] || t.module === 'mix' ? { kind: 'train', module: t.module, n: int(t.n, 1, 500, 15), ...(t.repeat ? { repeat: true } : {}) } : null;
        case 'weak': return { kind: 'weak', n: int(t.n, 1, 500, 15) };
        case 'daily': case 'review': case 'hands': return { kind: t.kind };
        default: return null;
      }
    };
    // a rotina ganha um dia a cada dia concluído: com mais de um ano de uso, guarda as últimas semanas
    const sobra = Math.max(0, Math.floor((p.days.length - 364) / 7) * 7);
    const days = p.days.slice(sobra).map(d => list(d).map(task).filter(Boolean)); if (days.some(d => !d.length)) return null;
    const day = int(Number(p.day) - sobra, 0, days.length - 1, -1); if (day < 0 || !isDay(p.dayDate)) return null;
    const read = {}; if (isObj(p.read)) for (const k of Object.keys(p.read)) if (/^\d{1,2}$/.test(k) && p.read[k]) read[k] = true;
    const start = Number.isFinite(p.dayStart) ? p.dayStart : Date.now();
    return { v: 1, created: Number.isFinite(p.created) ? p.created : start, level: oneOf(p.level, Object.keys(OB.LEVEL_NAME), 'inter'), goal: int(p.goal, 5, 500, 30), formats: oneOf(p.formats, vals('FORMATS'), 'both'), focus: oneOf(p.focus, vals('FOCUS'), 'basics'), unknown: terms(p.unknown), days, day, dayStart: start, dayDate: p.dayDate, doneOn: isDay(p.doneOn) ? p.doneOn : null, read };
  }
  function settings(s) {
    const o = {}; if (!isObj(s)) return o;
    const p = plan(s.plan); if (p) o.plan = p;
    if (isObj(s.quiz)) { const q = {}; for (const k of OB.QUIZ) if (isObj(s.quiz.quiz) && typeof s.quiz.quiz[k.id] === 'boolean') q[k.id] = s.quiz.quiz[k.id];
      o.quiz = { exp: oneOf(s.quiz.exp, vals('EXPERIENCE'), null), formats: oneOf(s.quiz.formats, vals('FORMATS'), null), known: list(s.quiz.known).filter(id => OB.termById[id]), quiz: q, focus: oneOf(s.quiz.focus, vals('FOCUS'), null), goal: int(s.quiz.goal, 5, 500, null) }; }
    const lv = oneOf(s.level, Object.keys(OB.LEVEL_NAME), null); if (lv) o.level = lv;
    const f = oneOf(s.formats, vals('FORMATS'), null); if (f) { o.formats = f; if (f === 'tournament') o.format = 'tournament'; else if (f === 'cash') o.format = 'cash'; }
    const g = int(s.dailyGoal, 5, 500, null); if (g) o.dailyGoal = g;
    if (isObj(s.intros)) { o.intros = {}; for (const k of Object.keys(s.intros).slice(0, 60)) if (/^[a-z:]{2,30}$/.test(k) && s.intros[k]) o.intros[k] = true; }
    if (isObj(s.read)) { o.read = {}; for (const t of T.TOPICS) if (s.read[t.id]) o.read[t.id] = true; }
    const pt = int(s.portao, 1, 5, 0); if (pt) o.portao = pt;
    return o;
  }

  // O progresso que veio da conta online (src/progresso.js). limpa: confere as estrelas da Jornada
  const texto = (x, n) => typeof x === 'string' && x.trim() ? x.trim().replace(/[<>]/g, '').slice(0, n) : undefined;
  function progresso(d, limpa) {
    if (!isObj(d)) return null;
    const { formats, format, ...s } = settings(d); // o formato é de cada app: o celular só tem torneio
    return JSON.parse(JSON.stringify({ v: 1, ...s, nome: texto(d.nome, 24), naipe: oneOf(d.naipe, ['s', 'h', 'd', 'c'], undefined), grupo: /^[a-z0-9_-]{1,30}$/.test(d.grupo) ? d.grupo : undefined, apelido: texto(d.apelido, 30),
      tour: d.tour === true || undefined, onboarded: d.onboarded === true || undefined, jornada: (typeof d.jornada === 'string' && limpa(d.jornada)) || undefined }));
  }
  return { plan, settings, progresso };
})();
if (typeof module !== 'undefined') module.exports = Ajustes;
