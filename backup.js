// Confere um arquivo de backup antes de ele entrar no app. O arquivo pode vir de outra pessoa ou estar
// estragado: número vira número, opção precisa existir e de HTML só passam as marcas que o motor usa.
// O celular usa na própria página; no Windows, src/main.js confere o arquivo antes de guardar.
const Backup = (() => {
  const no = typeof module !== 'undefined';
  const X = no ? require('./exercises.js') : Exercises, AJ = no ? require('./ajustes.js') : Ajustes, sigDe = no ? require('../datautil.js').reviewSig : DataUtil.reviewSig;
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const list = (x) => Array.isArray(x) ? x : [];
  const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
  const oneOf = (v, opts, d) => opts.includes(v) ? v : d;
  const str = (v, max) => String(v === null || v === undefined ? '' : v).slice(0, max);
  const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

  // ---------- HTML ----------
  const TAGS = ['div', 'b', 'ol', 'ul', 'li', 'span', 'p', 'i', 'em', 'strong', 'br', 'small', 'h3', 'table', 'thead', 'tbody', 'tr', 'td', 'th'];
  const ATTR = { class: /^[\w -]{1,80}$/, style: /^(width:[\d.]+%|--w:[\d.]+)$/, title: /^[^<>"]{0,120}$/, 'aria-label': /^[^<>"]{0,160}$/, 'aria-hidden': /^true$/, role: /^img$/ };
  // Remonta cada marca permitida só com os atributos conhecidos; o que sobrar de "<" vira texto
  function html(s) {
    let out = '', at = 0; s = str(s, 60000);
    for (const m of s.matchAll(/<(\/?)([a-z][a-z0-9]*)((?:\s+[a-z-]+="[^"]*")*)\s*\/?>/gi)) {
      out += s.slice(at, m.index).replace(/</g, '&lt;'); at = m.index + m[0].length;
      const tag = m[2].toLowerCase(); if (!TAGS.includes(tag)) continue;
      const at2 = m[1] ? '' : [...m[3].matchAll(/([a-z-]+)="([^"]*)"/gi)].filter(a => ATTR[a[1].toLowerCase()] && ATTR[a[1].toLowerCase()].test(a[2])).map(a => ` ${a[1].toLowerCase()}="${a[2]}"`).join('');
      out += `<${m[1]}${tag}${at2}>`;
    }
    return out + s.slice(at).replace(/</g, '&lt;');
  }
  // Todo texto dentro de um objeto: sem marcas (só "why" e "explanation" têm HTML)
  function deep(v, key = '', depth = 0) {
    if (typeof v === 'string') return key === 'why' || key === 'explanation' ? html(v) : v.slice(0, 4000).replace(['pos', 'cur', 'dealer'].includes(key) ? /[<>"&]/g : /[<>]/g, '');
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    if (typeof v === 'boolean' || v === null) return v;
    if (depth > 9) return null;
    if (Array.isArray(v)) return v.slice(0, 400).map(x => deep(x, '', depth + 1));
    if (isObj(v)) { const o = {}; for (const k of Object.keys(v).slice(0, 400)) if (/^[\w$.:♠♥♦♣-]{1,40}$/.test(k) && k !== '__proto__') o[k] = deep(v[k], k, depth + 1); return o; }
    return null;
  }

  // ---------- mãos ----------
  const cards = (a, lo, hi) => Array.isArray(a) && a.length >= lo && a.length <= hi && a.every(c => Number.isInteger(c) && c >= 0 && c < 52);
  const table = (t) => isObj(t) && Array.isArray(t.seats) && t.seats.length >= 2 && t.seats.length <= 10 && t.seats.every(s => isObj(s) && typeof s.pos === 'string' && Number.isFinite(s.stack) && Number.isFinite(s.bet || 0)) && Number.isFinite(t.pot || 0);
  // o estado da cadeira vira classe na página: só os que o motor usa
  const lugares = (t) => { for (const s of t.seats) if (!['hero', 'villain', 'caller', 'folded', 'waiting'].includes(s.state)) s.state = 'waiting'; };
  function exercise(raw) {
    if (!isObj(raw)) return null;
    const { next, ...ex } = deep(raw);
    if (!X.MODULES[ex.module] || !['cash', 'tournament'].includes(ex.format) || !cards(ex.hero || [], 0, 2) || !cards(ex.board || [], 0, 5) || !table(ex.table)) return null;
    if (!Array.isArray(ex.options) || ex.options.length < 2 || !ex.options.every(o => isObj(o) && typeof o.id === 'string' && typeof o.label === 'string')) return null;
    const ids = ex.options.map(o => o.id), some = (a) => Array.isArray(a) && a.length > 0 && a.every(id => ids.includes(id));
    if (!some(ex.best) || !some(ex.correct) || typeof ex.question !== 'string') return null;
    ex.title = str(ex.title, 80); ex.subtype = str(ex.subtype, 40); ex.why = str(ex.why, 4000); ex.explanation = str(ex.explanation, 60000);
    if (ex.notes !== undefined) ex.notes = list(ex.notes).filter(n => isObj(n) && typeof n.label === 'string' && ['string', 'number'].includes(typeof n.value));
    lugares(ex.table);
    if (ex.range !== undefined && !(isObj(ex.range) && isObj(ex.range.weights))) delete ex.range;
    try { X.grade(ex, ids[0]); } catch (_) { return null; }
    return ex;
  }
  function review(r) {
    const ex = isObj(r) && typeof r.id === 'string' ? exercise(r.ex) : null; if (!ex) return null;
    const t = (v) => Number.isFinite(v) && v > 1.4e12 && v < 4.2e12 ? Math.round(v) : undefined;
    const o = { id: r.id.replace(/[^\w.:-]/g, '').slice(0, 60) || String(Date.now()), ts: t(r.ts) || Date.now(), sig: sigDe(ex), ex, fixed: r.fixed === true, tries: int(r.tries, 0, 9999, 0), stage: int(r.stage, 0, 9, 0), due: t(r.due), lapse: t(r.lapse), fixedAt: t(r.fixedAt) };
    if (r.source === 'hands') o.source = 'hands';
    for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
    if (o.fixed && !o.fixedAt) o.fixedAt = o.ts;
    return o;
  }
  // Uma análise de histórico salva
  const NUM = ['ts', 'hands', 'skipped', 'errors', 'opps', 'loss', 'stackBB'];
  function report(h) {
    if (!isObj(h) || typeof h.id !== 'string' || !Array.isArray(h.leaks)) return null;
    const o = deep(h), nums = (x) => { for (const k of NUM) if (x[k] !== undefined) x[k] = Number(x[k]) || 0; return x; };
    nums(o); o.format = oneOf(o.format, ['cash', 'tournament'], ''); o.stats = isObj(o.stats) ? o.stats : {};
    for (const k of Object.keys(o.stats)) if (typeof o.stats[k] === 'string') delete o.stats[k];
    o.heroCandidates = list(o.heroCandidates).filter(isObj);
    o.leaks = o.leaks.filter(x => isObj(x) && typeof x.title === 'string').map(x => { nums(x); if (!(Array.isArray(x.train) && X.MODULES[x.train[0]])) delete x.train; x.examples = list(x.examples).filter(isObj).map(e => { nums(e); const R = e.replay; if (R && !(cards(R.hero, 2, 2) && Array.isArray(R.frames) && R.frames.length && R.frames.every(f => isObj(f) && Array.isArray(f.log) && cards(f.board || [], 0, 5) && table({ seats: f.seats, pot: f.pot })))) delete e.replay; else if (R) R.frames.forEach(lugares); return e; }); return x; });
    return o;
  }

  // ---------- ajustes e rotina ----------
  // A rotina, o nível e o quiz são conferidos em ajustes.js, que o app de Windows também usa
  function settings(s) {
    const o = AJ.settings(s); if (!isObj(s)) return o;
    // ajustes do próprio app de celular
    const OP = { deck: [4, 2], timer: [0, 10, 20, 30], sessionLen: [0, 10, 25, 50], units: ['auto', 'bb', 'chips'], autoNext: [0, 2, 4], sound: [true, false], haptic: [true, false], anim: [true, false], tipTable: [true], tipRoda: [true], tour: [true], aulas: [true] };
    for (const k of Object.keys(OP)) if (OP[k].includes(s[k])) o[k] = s[k];
    if (isObj(s.dicas)) o.dicas = Object.fromEntries(['aprender', 'rotina', 'treinar', 'perfil'].filter(k => s.dicas[k] === true).map(k => [k, true]));
    if (typeof s.jornada === 'string' && Fases.limpa(s.jornada)) o.jornada = Fases.limpa(s.jornada);
    return o;
  }
  return { html, exercise, review, report, plan: AJ.plan, settings };
})();
if (typeof module !== 'undefined') module.exports = Backup;
