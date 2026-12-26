// Leitura e análise de histórico de mãos (.txt) exportado pelos sites.
// Formatos: PokerStars (inglês e português), GGPoker e outros no mesmo estilo; Winamax (ações sem ':').
// Tudo roda no computador: cada decisão do herói é reavaliada com os mesmos ranges e contas do treino.
const HandHistory = (() => {
  const E = (typeof Engine !== 'undefined') ? Engine : require('./engine.js');
  const X = (typeof Exercises !== 'undefined') ? Exercises : require('./exercises.js');
  const N = (typeof NashData !== 'undefined') ? NashData : require('./nash-data.js');
  const R = X.RANGES;
  const rng = X.rng;

  // ======================= LEITURA =======================
  const HAND_START = /^(?:\uFEFF)?\s*(?:Mão PokerStars\b.*?#|PokerStars\b.*?(?:Hand|Mão|Game|Jogo)\s*#|Poker Hand\s*#|GGPoker\b|Winamax Poker\b|Hand\s*#\s*\w+\s*:|Natural8\b.*#)/i;

  function decode(text) {
    let t = String(text || '');
    if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
    return t.replace(/\r\n?/g, '\n').replace(/ /g, ' ');
  }
  // "1,500" "$1.50" "1.500,25" "€0,10" → número
  function amt(s) {
    if (s === undefined || s === null) return 0;
    let t = String(s).replace(/[^\d.,]/g, '');
    if (!t) return 0;
    const lc = t.lastIndexOf(','), ld = t.lastIndexOf('.');
    if (lc >= 0 && ld >= 0) {
      if (lc > ld) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
    } else if (lc >= 0) {
      t = /^\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
    } else if (ld >= 0 && /^\d{1,3}(\.\d{3}){2,}$/.test(t)) t = t.replace(/\./g, '');
    const v = parseFloat(t);
    return isFinite(v) ? v : 0;
  }
  const AMT = '[$€£R]*\\s?[\\d][\\d.,]*';
  const CARD = /\b([2-9TJQKA]|10)([shdc])\b/gi;
  function cards(str) {
    const out = [];
    let m;
    CARD.lastIndex = 0;
    while ((m = CARD.exec(str))) out.push(E.parseCard((m[1] === '10' ? 'T' : m[1]) + m[2]));
    return out;
  }

  // ---------- e-mail (.eml): o PokerStars manda o histórico pedido ao suporte por e-mail ----------
  const looksLikeEmail = (t) => /^(?:Content-Type|MIME-Version|Delivered-To|Received|From|Return-Path):/im.test(t.slice(0, 3000)) && /^[\w-]+:/.test(t);
  function bytesToText(bytes, charset) {
    const cs = /8859-1|latin-?1|1252/i.test(charset || '') ? 'windows-1252' : 'utf-8';
    try { return new TextDecoder(cs).decode(bytes); } catch (_) { return new TextDecoder('utf-8').decode(bytes); }
  }
  function qpDecode(body) {
    const t = body.replace(/=\r?\n/g, '');
    const out = [];
    const enc = new TextEncoder();
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (c === '=' && /^[0-9A-Fa-f]{2}$/.test(t.substr(i + 1, 2))) { out.push(parseInt(t.substr(i + 1, 2), 16)); i += 2; }
      else { const code = t.charCodeAt(i); if (code < 128) out.push(code); else for (const b of enc.encode(c)) out.push(b); }
    }
    return new Uint8Array(out);
  }
  function b64Decode(body) {
    const clean = body.replace(/[^A-Za-z0-9+/=]/g, '');
    if (typeof atob === 'function') { const bin = atob(clean); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  // Junta o texto das partes text/plain e dos anexos .txt do e-mail.
  function emailText(raw, depth = 0) {
    const sep = raw.indexOf('\n\n');
    if (sep < 0) return raw;
    const head = raw.slice(0, sep).replace(/\n[ \t]+/g, ' ');
    const body = raw.slice(sep + 2);
    const hv = (name) => { const m = head.match(new RegExp('^' + name + ':\\s*(.*)$', 'im')); return m ? m[1] : ''; };
    const ctype = hv('Content-Type') || 'text/plain';
    const enc = hv('Content-Transfer-Encoding').trim().toLowerCase();
    const bnd = ctype.match(/boundary="?([^";]+)"?/i);
    if (/multipart\//i.test(ctype) && bnd && depth < 5) {
      return body.split('--' + bnd[1]).slice(1).filter(p => !p.startsWith('--')).map(p => emailText(p.replace(/^\n/, ''), depth + 1)).filter(Boolean).join('\n\n');
    }
    const isTxt = /text\/plain/i.test(ctype) || /\.txt"?\s*$/i.test(hv('Content-Disposition')) || /name="?[^"]+\.txt/i.test(ctype);
    if (!isTxt) return '';
    const charset = (ctype.match(/charset="?([^";\s]+)/i) || [])[1];
    if (enc === 'quoted-printable') return bytesToText(qpDecode(body), charset);
    if (enc === 'base64') return bytesToText(b64Decode(body), charset);
    return body;
  }

  function splitHands(text) {
    let t = decode(text);
    if (looksLikeEmail(t)) t = decode(emailText(t));
    const lines = t.split('\n');
    const hands = [];
    let cur = null;
    for (const line of lines) {
      if (HAND_START.test(line)) { if (cur) hands.push(cur); cur = [line]; }
      else if (cur) cur.push(line);
    }
    if (cur) hands.push(cur);
    return hands;
  }

  const STREET_RE = [
    [/^\*\*\*\s*(HOLE CARDS|PRE-?FLOP|CARTAS (FECHADAS|DA MÃO|DE MÃO|PRÓPRIAS)|MÃOS)/i, 'pre'],
    [/^\*\*\*\s*(FIRST\s+)?FLOP\b/i, 'flop'],
    [/^\*\*\*\s*(FIRST\s+)?TURN\b/i, 'turn'],
    [/^\*\*\*\s*(FIRST\s+)?RIVER\b/i, 'river'],
    [/^\*\*\*\s*(SECOND|2ND)\b/i, 'end'],
    [/^\*\*\*\s*(SHOW\s*DOWN|SUMMARY|RESUMO|SUMÁRIO|SUMARIO|SHOWDOWN)/i, 'end'],
  ];

  // Por que a última mão foi ignorada (aparece na mensagem de importação).
  let skipWhy = '';
  function parseHand(lines) {
    skipWhy = 'broken';
    const head = lines[0];
    const h = {
      id: (head.match(/#\s*([A-Z]*\d+)/i) || [])[1] || '',
      site: /GGPoker|Poker Hand #|Natural8/i.test(head) ? 'GGPoker' : /Winamax/i.test(head) ? 'Winamax' : /PokerStars/i.test(head) ? 'PokerStars' : 'Outro',
      tourn: /Tournament|Torneio|Spin|Sit.?&?.?Go|Tourney/i.test(head),
      game: head,
      sb: 0, bb: 0, ante: 0, button: null,
      players: [], hero: null, heroCards: null,
      actions: { pre: [], flop: [], turn: [], river: [] },
      board: [], date: (head.match(/(\d{4}[/-]\d{2}[/-]\d{2})/) || [])[1] || '',
    };
    if (/\b(?:Omaha|PLO\d?|(?:\w+ )?Stud|Razz|(?:\w+ )?Draw)\b|Short ?Deck|\b6\+ ?(?:Hold|NL|Plus)/i.test(head)) { skipWhy = 'game'; return null; }
    const lv = head.match(/\(\s*([$€£]?[\d.,]+)\s*\/\s*([$€£]?[\d.,]+)(?:\s*\(\s*([\d.,]+)\s*\))?/);
    if (lv) { h.sb = amt(lv[1]); h.bb = amt(lv[2]); }
    let street = null;
    const names = [];
    const findName = (line) => {
      for (const n of names) {
        if (line.startsWith(n + ':')) return { name: n, rest: line.slice(n.length + 1).trim() };
        if (line.startsWith(n + ' ')) return { name: n, rest: line.slice(n.length + 1).trim() };
      }
      return null;
    };
    let postedBB = 0, postedSB = 0;
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const btn = line.match(/(?:Seat|Lugar|Assento)\s*#\s*(\d+)\s+(?:is the button|é o botão|é o dealer)/i);
      if (btn) { h.button = Number(btn[1]); }
      if (h.tourn === false && /\bin chips\b|em fichas/i.test(line) && !/[$€£]/.test(line) && /^(Seat|Lugar|Assento)\s+\d+/i.test(line) && h.players.length === 0 && !/\$|€/.test(head)) h.tourn = true;
      const st = STREET_RE.find(([re]) => re.test(line));
      if (st) {
        street = st[1];
        if (street !== 'pre' && street !== 'end') {
          const bracket = line.match(/\[([^\]]+)\](?!.*\[)/); // último [..]
          const all = [...line.matchAll(/\[([^\]]+)\]/g)].map(m => cards(m[1])).flat();
          if (all.length) h.board = all.slice(0, 5); else if (bracket) h.board = cards(bracket[1]);
        }
        continue;
      }
      const seat = line.match(/^(?:Seat|Lugar|Assento)\s+(\d+)\s*:\s*(.+?)\s*\(\s*([$€£]?\s?[\d.,]+)[^)]*\)(.*)$/i);
      if (seat && street === null) {
        if (/sitting out|está ausente|ausente/i.test(seat[4]) && !/out of hand/i.test(seat[4])) { /* ainda pode receber cartas */ }
        h.players.push({ seat: Number(seat[1]), name: seat[2], stack: amt(seat[3]), out: /sitting out|ausente/i.test(seat[4]) });
        names.push(seat[2]);
        names.sort((a, b) => b.length - a.length);
        continue;
      }
      const dealt = line.match(/^(?:Dealt to|Cartas de|Recebidas por|Distribuídas para|Dadas a|Recebe)\s+(.+?)\s*\[([^\]]+)\]/i)
        || line.match(/^(.+?)\s+(?:recebe|recebeu as cartas)\s*\[([^\]]+)\]\s*$/i);
      if (dealt) {
        const cs = cards(dealt[2]);
        if (cs.length === 2) { h.hero = dealt[1]; h.heroCards = cs; }
        else if (cs.length > 2) return null; // Omaha
        continue;
      }
      if (street === 'end') continue;
      const who = findName(line);
      if (!who) continue;
      const rest = who.rest.replace(/^:\s*/, '');
      const allIn = /all-?in/i.test(rest);
      let m;
      let a = null;
      if ((m = rest.match(new RegExp(`^(?:posts|coloca|põe|paga|posta)\\s+(?:the\\s+|o\\s+)?(small\\s*&\\s*big blinds|small blind|big blind|ante|blinds)\\s*(${AMT})?`, 'i')))) {
        const kind = m[1].toLowerCase();
        const v = amt(m[2]);
        if (kind === 'ante') a = { type: 'ante', amount: v };
        else if (kind.startsWith('small &') || kind === 'blinds') a = { type: 'post', blind: 'both', amount: v };
        else if (kind === 'small blind') { a = { type: 'post', blind: 'sb', amount: v }; postedSB = postedSB || v; }
        else { a = { type: 'post', blind: 'bb', amount: v }; postedBB = Math.max(postedBB, v); }
      }
      else if (/^(folds|desiste|fold|foge|larga)\b/i.test(rest)) a = { type: 'fold' };
      else if (/^(checks|passa|mesa|check|dá check)\b/i.test(rest)) a = { type: 'check' };
      else if ((m = rest.match(new RegExp(`^(?:raises|aumenta|sobe|raise|aumentou)\\s+(${AMT})\\s+(?:to|para|até)\\s+(${AMT})`, 'i')))) a = { type: 'raise', amount: amt(m[2]), by: amt(m[1]) };
      else if ((m = rest.match(new RegExp(`^(?:raises|aumenta|sobe|raise)\\s+(?:to|para|até)\\s+(${AMT})`, 'i')))) a = { type: 'raise', amount: amt(m[1]) };
      else if ((m = rest.match(new RegExp(`^(?:raises|aumenta|sobe|raise)\\s+(${AMT})`, 'i')))) a = { type: 'raise', amount: amt(m[1]), byOnly: true };
      else if ((m = rest.match(new RegExp(`^(?:calls|paga|iguala|call|pagou)\\s+(${AMT})`, 'i')))) a = { type: 'call', amount: amt(m[1]) };
      else if ((m = rest.match(new RegExp(`^(?:bets|aposta|bet|apostou)\\s+(${AMT})`, 'i')))) a = { type: 'bet', amount: amt(m[1]) };
      else if ((m = rest.match(new RegExp(`^(?:Uncalled bet|Aposta não paga)`, 'i')))) a = null;
      if (!a) {
        const un = line.match(new RegExp(`^(?:Uncalled bet|Aposta não (?:paga|igualada)|Aposta (?:de )?(?:\\(?${AMT}\\)?) não paga)\\s*\\(?(${AMT})\\)?\\s+(?:returned to|devolvida (?:para|a))\\s+(.+)$`, 'i'));
        if (un && street && h.actions[street]) h.actions[street].push({ name: un[2].trim(), type: 'return', amount: amt(un[1]) });
        continue;
      }
      if (a.type === 'ante' || a.type === 'post') { h.actions.pre.push({ name: who.name, ...a }); continue; }
      if (!street || !h.actions[street]) continue;
      a.allIn = allIn;
      h.actions[street].push({ name: who.name, ...a });
    }
    // Uncalled bet costuma vir sem prefixo de nome: segunda passada para pegar
    for (const line of lines) {
      const un = line.trim().match(new RegExp(`^(?:Uncalled bet|Aposta não paga|Aposta não[- ]igualada)\\s*\\((${AMT})\\)\\s+(?:returned to|devolvida (?:para|a)|voltou para)\\s+(.+)$`, 'i'));
      if (un) h.returned = (h.returned || []).concat([{ name: un[2].trim(), amount: amt(un[1]) }]);
    }
    if (postedBB) h.bb = h.bb && Math.abs(h.bb - postedBB) / postedBB < 0.01 ? h.bb : (h.bb && h.bb > postedBB ? h.bb : postedBB);
    if (!h.bb) { skipWhy = 'broken'; return null; }
    if (!h.sb) h.sb = postedSB || h.bb / 2;
    h.ante = h.actions.pre.filter(a => a.type === 'ante').reduce((s, a) => s + a.amount, 0);
    // jogadores que receberam cartas: quem postou, agiu ou não está ausente
    const acted = new Set(Object.values(h.actions).flat().map(a => a.name));
    h.players = h.players.filter(p => !p.out || acted.has(p.name));
    if (!h.hero || !h.heroCards || !h.players.some(p => p.name === h.hero)) { skipWhy = 'nohero'; return null; }
    if (h.players.length < 2) { skipWhy = 'broken'; return null; }
    return h;
  }

  function parse(text) {
    const out = [];
    let skipped = 0;
    const reasons = { game: 0, nohero: 0, broken: 0 };
    for (const lines of splitHands(text)) {
      let h = null;
      try { h = parseHand(lines); } catch (_) { h = null; skipWhy = 'broken'; }
      if (h) out.push(h); else { skipped++; reasons[skipWhy] = (reasons[skipWhy] || 0) + 1; }
    }
    return { hands: out, skipped, reasons };
  }

  // ======================= POSIÇÕES =======================
  // Ordem de ação no pré-flop: primeiro depois do BB ... BB.
  function positions(h) {
    const ps = h.players.slice().sort((a, b) => a.seat - b.seat);
    const n = ps.length;
    const posts = h.actions.pre.filter(a => a.type === 'post');
    const bbName = (posts.find(a => a.blind === 'bb') || {}).name;
    const sbName = (posts.find(a => a.blind === 'sb') || {}).name;
    let bbIdx = ps.findIndex(p => p.name === bbName);
    if (bbIdx < 0) {
      // sem post de BB: dois assentos depois do botão (no heads-up, um)
      const bi = Math.max(0, ps.findIndex(p => p.seat >= (h.button || 0)));
      bbIdx = (bi + (n === 2 ? 1 : 2)) % n;
    }
    const order = [];
    for (let i = 1; i <= n; i++) order.push(ps[(bbIdx + i) % n]);
    const nn = Math.min(n, 9);
    // sem ninguém no small blind, quem fala antes do BB é o botão, e não o SB
    const semSB = !sbName && n > 2 && n < 9 && h.button && order[n - 2].seat === h.button;
    const labels = semSB ? X.POSITIONS[nn + 1].filter(p => p !== 'SB') : X.POSITIONS[nn];
    const pos = {};
    order.forEach((p, i) => {
      // mesas com mais de 9: os primeiros recebem 'UTG'
      const li = n > 9 ? Math.max(0, i - (n - 9)) : i;
      pos[p.name] = labels[li];
    });
    if (sbName && n > 2 && pos[sbName] !== 'SB') pos[sbName] = 'SB';
    return { order: order.map(p => p.name), pos, n };
  }

  // ======================= REPLAY =======================
  // Percorre as ações e tira uma "foto" antes de cada decisão do herói.
  function actText(a, bet, mine, bbv) {
    const ai = a.allIn ? ' (all-in)' : '';
    if (a.type === 'fold') return 'desiste';
    if (a.type === 'check') return 'passa (check)';
    if (a.type === 'call') return `paga ${n1(bbv(a.amount))} BB${ai}`;
    if (a.type === 'bet') return `aposta ${n1(bbv(a.amount))} BB${ai}`;
    const to = a.byOnly ? bet + a.amount : a.amount;
    return `aumenta para ${n1(bbv(to))} BB${ai}`;
  }
  function replay(h) {
    const P = positions(h);
    const stack0 = {}; h.players.forEach(p => { stack0[p.name] = p.stack; });
    const ante = {}; h.actions.pre.filter(a => a.type === 'ante').forEach(a => { ante[a.name] = (ante[a.name] || 0) + a.amount; });
    const total = {}; // tudo que cada um colocou (sem ante)
    const folded = new Set();
    const allIn = new Set();
    let pot = h.ante;
    const decisions = [];
    const pre = { raises: 0, lastAggr: null, opener: null, limpers: [], callers: [], raisers: [], firstRaiseAllIn: false, heroVPIP: false, heroPFR: false };
    const streets = ['pre', 'flop', 'turn', 'river'];
    // "Ver na mesa": o que aconteceu desde a última decisão do herói e uma foto da mesa em cada decisão
    let log = [];
    const bbv = (x) => Math.round(x / h.bb * 10) / 10;
    const STREET_PT = { pre: 'Pré-flop', flop: 'Flop', turn: 'Turn', river: 'River' };
    for (const s of streets) {
      const acts = h.actions[s];
      if (!acts.length && s !== 'pre') continue;
      const cur = {}; // colocado nesta rua
      let bet = 0, raisesHere = 0, lastAggr = null, lastBetAllIn = false;
      let firstBetter = null;
      const actedHere = new Set();
      if (s !== 'pre') log.push({ street: true, text: `${STREET_PT[s]}: ${s === 'flop' ? h.board.slice(0, 3).map(E.cardStr).join(' ') : E.cardStr(h.board[s === 'turn' ? 3 : 4])}` });
      const snap = (name) => ({
        street: s, pot: bbv(pot + Object.values(cur).reduce((x, y) => x + y, 0)),
        board: s === 'flop' ? h.board.slice(0, 3) : s === 'turn' ? h.board.slice(0, 4) : s === 'river' ? h.board.slice(0, 5) : [],
        seats: P.order.map(nm => {
          const st = nm === name ? 'hero' : folded.has(nm) ? 'folded' : (cur[nm] || 0) > 0 && nm === lastAggr ? 'villain' : actedHere.has(nm) && (cur[nm] || 0) > 0 ? 'caller' : 'waiting';
          return { pos: P.pos[nm], name: nm === h.hero ? 'Você' : `Vilão ${P.order.filter(x => x !== h.hero).indexOf(nm) + 1}`, stack: bbv(Math.max(0, stack0[nm] - (ante[nm] || 0) - (total[nm] || 0))), bet: bbv(cur[nm] || 0), state: st, allIn: allIn.has(nm) };
        }),
        log: log.splice(0),
      });
      for (const a of acts) {
        if (a.type === 'ante') continue;
        const name = a.name;
        if (!(name in stack0)) continue;
        const left = () => stack0[name] - (ante[name] || 0) - (total[name] || 0);
        if (a.type === 'post') {
          const v = Math.min(a.amount, left());
          if (a.blind === 'both') { const live = Math.min(v, h.bb); cur[name] = (cur[name] || 0) + live; pot += v - live; }
          else cur[name] = (cur[name] || 0) + v;
          total[name] = (total[name] || 0) + v;
          bet = Math.max(bet, cur[name]);
          continue;
        }
        if (a.type === 'return') continue;
        const mine = cur[name] || 0;
        const toCall = Math.max(0, bet - mine);
        if (name === h.hero) {
          const activeOthers = h.players.map(p => p.name).filter(x => x !== h.hero && !folded.has(x));
          decisions.push({
            street: s, toCall: Math.min(toCall, left()), // de cada aposta só conta o que o herói consegue igualar: a sobra volta para o dono
            pot: pot + Object.values(cur).reduce((x, y) => x + Math.min(y, mine + left()), 0), mine, bet,
            heroLeft: left(), raises: s === 'pre' ? pre.raises : raisesHere, lastAggr, lastBetAllIn,
            opener: pre.opener, limpers: pre.limpers.slice(), callers: pre.callers.slice(), raisers: pre.raisers.slice(),
            active: activeOthers, firstBetter, actedHere: [...actedHere], idx: decisions.length,
            board: s === 'flop' ? h.board.slice(0, 3) : s === 'turn' ? h.board.slice(0, 4) : s === 'river' ? h.board.slice(0, 5) : [],
            cur: { ...cur }, total: { ...total },
            action: a.type, amount: a.amount || 0, allInAct: !!a.allIn, byOnly: !!a.byOnly,
            snap: snap(name),
          });
        }
        if (a.type !== 'post' && a.type !== 'return') log.push({ pos: P.pos[name], hero: name === h.hero, text: actText(a, bet, cur[name] || 0, bbv) });
        actedHere.add(name);
        if (a.type === 'fold') { folded.add(name); continue; }
        if (a.type === 'check') continue;
        if (a.type === 'call') {
          const v = Math.min(a.amount, left());
          cur[name] = mine + v; total[name] = (total[name] || 0) + v;
          if (a.allIn || left() <= 1e-9) allIn.add(name);
          if (s === 'pre') { if (pre.raises === 0) pre.limpers.push(name); else pre.callers.push(name); if (name === h.hero) pre.heroVPIP = true; }
          continue;
        }
        let to;
        if (a.type === 'bet') to = mine + a.amount;
        else if (a.byOnly) to = bet + a.amount; // "raises X": X a mais que a aposta atual
        else to = a.amount;
        const add = Math.min(to - mine, left());
        cur[name] = mine + add; total[name] = (total[name] || 0) + add;
        const wentAllIn = a.allIn || left() <= 1e-9;
        if (wentAllIn) allIn.add(name);
        bet = Math.max(bet, cur[name]);
        lastAggr = name; lastBetAllIn = wentAllIn;
        if (!firstBetter) firstBetter = name;
        raisesHere++;
        if (s === 'pre') {
          pre.raises++; pre.lastAggr = name; pre.raisers.push(name);
          if (pre.raises === 1) { pre.opener = name; pre.firstRaiseAllIn = wentAllIn; }
          pre.callers = [];
          if (name === h.hero) { pre.heroVPIP = true; pre.heroPFR = true; }
        }
      }
      pot += Object.values(cur).reduce((x, y) => x + y, 0);
      if (s === 'pre') {
        pre.cur = cur;
        // quem viu o flop
        pre.flopPlayers = h.players.map(p => p.name).filter(x => !folded.has(x));
      }
    }
    // devolução de aposta não paga
    return { P, decisions, pre, stack0, ante, folded };
  }

  // ======================= ANÁLISE =======================
  const LEAKS = {
    open_fold: { title: 'Desiste de mãos boas para abrir', why: 'Quando todos desistem até você, essas mãos dão lucro com raise.', train: ['preflop', 'cash', 'rfi'] },
    open_loose: { title: 'Abre com mãos fracas demais', why: 'Com muita gente para falar depois, essas mãos perdem dinheiro abrindo.', train: ['preflop', 'cash', 'rfi'] },
    limp: { title: 'Entra só pagando o big blind (limp)', why: 'Sem aumento antes, abra com raise ou desista. O limp deixa os outros verem o flop barato.', train: ['preflop', 'cash', 'rfi'] },
    push_fold: { title: 'Desiste quando devia ir all-in', why: 'Com stack curto, essas mãos ganham fichas indo all-in (tabela de Nash).', train: ['preflop', 'tournament', 'nash_push'] },
    push_loose: { title: 'Vai all-in com mão fraca demais', why: 'Pela tabela de Nash, esse all-in perde fichas no longo prazo.', train: ['preflop', 'tournament', 'nash_push'] },
    allin_call_loose: { title: 'Paga all-in sem equity suficiente', why: 'Contra o range de quem foi all-in, sua mão não tinha a chance que o preço pedia.', train: ['preflop', 'tournament', 'nash_call'] },
    allin_fold_tight: { title: 'Desiste de all-in que valia pagar', why: 'O pote pagava bem e sua mão tinha equity suficiente contra o range dele.', train: ['preflop', 'tournament', 'nash_call'] },
    bb_overfold: { title: 'Desiste demais no big blind', why: 'Você já pôs 1 BB; contra um open pequeno o BB defende muitas mãos.', train: ['preflop', 'cash', 'bb_defense'] },
    vs_open_tight: { title: 'Desiste de mão forte contra aumento', why: 'Mãos fortes como essas pagam ou dão 3-bet contra um open.', train: ['acao', 'cash', 'pre_vs_open'] },
    vs_open_loose: { title: 'Entra contra aumento com mão fraca', why: 'Contra um open, só mãos fortes ou que jogam bem depois do flop continuam.', train: ['acao', 'cash', 'pre_vs_open'] },
    short_flat: { title: 'Só paga aumento com stack curto', why: 'Com 15 BB ou menos, contra um open o melhor é ir all-in ou desistir; pagar deixa você sem fold equity.', train: ['preflop', 'tournament', 'mtt_reshove'] },
    mtt_open_fold: { title: 'Desiste de mãos boas para abrir (20 a 40 BB)', why: 'No torneio com ante, o pote já começa grande: essas mãos dão lucro abrindo.', train: ['preflop', 'tournament', 'mtt_open'] },
    mtt_open_loose: { title: 'Abre com mãos fracas demais (20 a 40 BB)', why: 'Com stack médio você não consegue pagar um all-in depois; essas mãos perdem abrindo daí.', train: ['preflop', 'tournament', 'mtt_open'] },
    vs3bet_fold: { title: 'Desiste de mão forte contra 3-bet', why: 'Essas mãos estão no topo do seu range e continuam contra 3-bet.', train: ['acao', 'cash', 'pre_vs_open'] },
    vs3bet_loose: { title: 'Continua demais contra 3-bet', why: 'Contra 3-bet, só a parte forte do range de open continua.', train: ['acao', 'cash', 'pre_vs_open'] },
    post_call_bad: { title: 'Paga apostas sem odds depois do flop', why: 'Sua equity contra o range dele era menor do que o preço do call pedia.', train: ['postflop', 'cash', 'call_vs_range'] },
    post_fold_good: { title: 'Desiste com odds para pagar', why: 'O pote pagava bem e sua mão tinha equity suficiente contra o range dele.', train: ['postflop', 'cash', 'call_vs_range'] },
    cbet_low: { title: 'Desiste da iniciativa no flop (pouca c-bet)', why: 'Quem abriu e foi pago deve continuar apostando com frequência, principalmente em boards secos.', train: ['postflop', 'cash', 'cbet'] },
    fold_cbet: { title: 'Desiste demais para c-bet', why: 'Se você desiste mais do que a MDF, o oponente lucra apostando com qualquer mão.', train: ['ev', 'cash', 'mdf'] },
  };

  // só torneio (app de celular): cada erro leva a um treino de torneio
  const SO = ((typeof Engine !== 'undefined') ? Engine : require('./engine.js')).SO_TORNEIO;
  if (SO) {
    for (const l of Object.values(LEAKS)) l.train[1] = 'tournament';
    for (const id of ['open_fold', 'open_loose', 'limp']) LEAKS[id].train[2] = 'mtt_open';
    for (const id of ['vs3bet_fold', 'vs3bet_loose']) LEAKS[id].train[2] = 'vs_3bet';
  }

  const STRONG_VS_OPEN = '99+,AJs+,KQs,AQo+';
  const THREEBET_OK = 'TT+,AJs+,KQs,AQo+,A5s,A4s,A3s,KJs,QJs,JTs';
  const VS3BET_MUST = 'TT+,AQs+,AKo';
  const RESHOVE_SHORT = '22+,A2s+,A7o+,K9s+,KTo+,QTs+,JTs';
  const RESHOVE_MID = '66+,A9s+,ATo+,KJs+,KQo';
  const SHOVE_DEEP = '99+,AQs+,AKo';
  const OPEN_SHOVE_DEEP = '55+,A8s+,ATo+,KTs+,KQo';
  const SHORT_CONTINUE = '77+,ATs+,AJo+,KQs';
  const SHORT_ALLOWED = RESHOVE_SHORT;
  const VS3BET_RANGE_PRE = '99+,AQs+,AKo,KQs,A5s';

  const suitSym = (c) => E.SUIT_SYMBOL[E.SUITS[E.suitOf(c)]];
  const cardTxt = (c) => { const r = E.RANKS[E.rankOf(c)]; return (r === 'T' ? '10' : r) + suitSym(c); };
  const handTxt = (cs) => cs.map(cardTxt).join(' ');
  const n1 = (x) => (Math.round(x * 10) / 10).toLocaleString('pt-BR');
  const pctTxt = (x) => Math.round(x * 100) + '%';
  const aprox = (x) => x < 0.005 ? 'quase 0%' : '~' + Math.round(x * 100) + '%';
  const STREET_PT = { pre: 'Pré-flop', flop: 'Flop', turn: 'Turn', river: 'River' };
  const ACT_PT = { fold: 'desistiu', call: 'pagou', raise: 'aumentou', bet: 'apostou', check: 'deu check' };

  // Stack da tabela de Nash mais perto do stack real (antes pegava sempre o de baixo: 14,9 BB virava 12).
  function nashKey(S) {
    return N.stacks.reduce((a, k) => Math.abs(k - S) < Math.abs(a - S) ? k : a, N.stacks[0]);
  }
  const nashData = (h, S, k) => N.data[h.ante > 0 ? 'bb' : 'none'][nashKey(S)][Math.max(1, Math.min(8, k))];

  // Equity contra um conjunto de classes, com cache por mão+range.
  const eqCache = new Map();
  function eqVsClasses(hole, set, key) {
    const k = hole.join(',') + '|' + key;
    if (eqCache.has(k)) return eqCache.get(k);
    const v = E.equityVsClasses(hole, set, 3000);
    if (v === null) throw new Error('range sem combos'); // a mão é pulada (conta como erro interno)
    eqCache.set(k, v);
    return v;
  }

  function analyzeHand(h, acc) {
    const r = replay(h);
    const { P, decisions, pre, stack0 } = r;
    const hero = h.hero, bb = h.bb;
    const heroPos = P.pos[hero];
    const cls = E.handClass(h.heroCards[0], h.heroCards[1]);
    const order = P.order;
    const hIdx = order.indexOf(hero);
    const base = { id: h.id, site: h.site, tourn: h.tourn, pos: heroPos, cards: handTxt(h.heroCards), cls, n: P.n };
    const add = (leak, d, text, loss = null, extra = {}) => {
      const L = acc.leaks[leak] || (acc.leaks[leak] = { id: leak, errors: 0, opps: 0, loss: 0, lossN: 0, examples: [] });
      L.errors++;
      if (loss !== null && isFinite(loss)) { L.loss += loss; L.lossN++; }
      if (L.examples.length < 40) {
        const dd = d || preDecs[0];
        const frames = dd ? decisions.slice(0, dd.idx + 1).map(x => x.snap) : [];
        const heroDid = dd ? actText({ type: dd.action, amount: dd.amount, allIn: dd.allInAct, byOnly: dd.byOnly }, dd.bet, dd.mine, (x) => Math.round(x / bb * 10) / 10) : '';
        L.examples.push({ ...base, street: d ? d.street : 'pre', board: d && d.board ? handTxt(d.board) : '', stackBB: extra.stackBB, text, loss,
          replay: frames.length ? { hero: h.heroCards, tourn: h.tourn, frames, heroDid } : null });
      }
    };
    const opp = (leak) => { const L = acc.leaks[leak] || (acc.leaks[leak] = { id: leak, errors: 0, opps: 0, loss: 0, lossN: 0, examples: [] }); L.opps++; };

    acc.hands++;
    if (h.tourn) acc.tourn++; else acc.cash++;
    acc.sites[h.site] = (acc.sites[h.site] || 0) + 1;
    acc.heroes[hero] = (acc.heroes[hero] || 0) + 1;

    const preDecs = decisions.filter(d => d.street === 'pre');
    const first = preDecs[0];
    if (!first) return;
    const heroStart = stack0[hero];
    const behind = order.slice(hIdx + 1);
    const effVs = (names) => Math.min(heroStart, Math.max(0, ...names.map(n => stack0[n] || 0))) / bb;

    // ---- números do estilo ----
    acc.stats.hands++;
    if (pre.heroVPIP) acc.stats.vpip++;
    if (pre.heroPFR) acc.stats.pfr++;

    const act = first.action === 'bet' ? 'raise' : first.action;
    const voluntary = act === 'call' || act === 'raise';
    const isPush = act === 'raise' && (first.allInAct || first.amount >= 0.85 * (heroStart - (r.ante[hero] || 0)));

    // ---- 1ª decisão do pré-flop ----
    if (first.raises === 0 && first.limpers.length === 0 && heroPos !== 'BB') {
      // todos desistiram até você
      const k = behind.length;
      const effBB = effVs(behind);
      if (effBB <= 20.5 && h.tourn) {
        const D = nashData(h, effBB, k);
        const ix = N.classes.indexOf(cls);
        const ev = D.pushEV[ix];
        opp('push_fold'); opp('push_loose'); opp('open_loose'); if (heroPos !== 'SB') opp('limp');
        if (act === 'fold' && ev >= 0.15) add('push_fold', first, `Com ${n1(effBB)} BB em ${heroPos} e ${k} jogador${k > 1 ? 'es' : ''} atrás, você desistiu. Pela tabela de Nash, all-in rende ${n1(ev)} BB.`, ev, { stackBB: effBB });
        else if (isPush && ev <= -0.15) add('push_loose', first, `Você foi all-in com ${n1(effBB)} BB em ${heroPos}. Pela tabela de Nash, esse all-in perde ${n1(-ev)} BB; o certo era desistir.`, -ev, { stackBB: effBB });
        else if (act === 'call' && heroPos !== 'SB') add('limp', first, `Você entrou só pagando com ${n1(effBB)} BB. Com stack curto, ${D.push.includes(cls) ? 'essa mão vai all-in' : 'essa mão desiste'}.`, null, { stackBB: effBB });
        else if (act === 'raise' && !isPush && !D.push.includes(cls) && !rng(X.RFI_BY_BEHIND[P.n === 2 ? 'HU' : Math.min(8, Math.max(1, k))]).has(cls)) add('open_loose', first, `Você abriu com ${n1(effBB)} BB em ${heroPos}, mas essa mão não entra nem no range de all-in.`, null, { stackBB: effBB });
      } else {
        const key = P.n === 2 ? 'HU' : Math.min(8, Math.max(1, k));
        // torneio com 20 a 40 BB usa os ranges de stack médio com ante; acima disso, os de 100 BB
        const set = rng((h.tourn && effBB <= 40.5 ? X.MTT_RFI_BY_BEHIND : X.RFI_BY_BEHIND)[key]);
        const inR = set.has(cls), border = X.isBorder(cls, set);
        const effTxt = h.tourn ? ` com ${n1(effBB)} BB` : '';
        const mid = h.tourn && effBB <= 40.5;
        const LF = mid ? 'mtt_open_fold' : 'open_fold', LL = mid ? 'mtt_open_loose' : 'open_loose';
        opp(LF); opp(LL); opp('limp');
        if (act === 'fold' && inR && !border) add(LF, first, `Todos desistiram até você em ${heroPos}${effTxt} e você desistiu. ${cls} está no range de abertura dessa posição (~${Math.round(E.rangePercent(set))}% das mãos).`, null, { stackBB: effBB });
        else if (act === 'raise' && !inR && !border) add(LL, first, `Você abriu em ${heroPos}${effTxt}, com ${k} jogador${k > 1 ? 'es' : ''} para falar depois. ${cls} fica fora do range dessa posição (~${Math.round(E.rangePercent(set))}% das mãos).`, null, { stackBB: effBB });
        else if (act === 'call' && heroPos !== 'SB') add('limp', first, `Todos desistiram até você em ${heroPos} e você só pagou o big blind. ${inR ? 'Essa mão abre com raise.' : 'Essa mão desiste.'}`, null, { stackBB: effBB });
      }
    } else if (first.raises === 0 && first.limpers.length > 0 && heroPos !== 'BB' && heroPos !== 'SB') {
      opp('limp');
      if (act === 'call') add('limp', first, `Já havia ${first.limpers.length} limp${first.limpers.length > 1 ? 's' : ''} e você também entrou só pagando. Com mão boa, aumente para isolar; com mão fraca, desista.`, null, {});
    } else if (first.raises >= 1 && first.toCall > 0) {
      const aggr = first.lastAggr;
      const aggrAllIn = first.lastBetAllIn;
      const aggrStackBB = (stack0[aggr] || 0) / bb;
      const heroBB = heroStart / bb;
      const othersIn = first.callers.filter(n => n !== aggr && n !== hero).length;
      if (aggrAllIn && othersIn === 0) {
        allInDecision(h, first, aggr, act, acc, add, opp, r, cls);
        // open que já veio all-in: aumentar por cima, com mais gente na mão, também é 3-bet
        if (first.raises === 1 && first.active.length > 1 && first.heroLeft > first.toCall) { acc.stats.threebetOpp++; if (act === 'raise') acc.stats.threebet++; }
      } else if (first.raises === 1 && !aggrAllIn) {
        // contra um open
        opp('vs3bet_fold');
        const openTo = (first.cur[aggr] || 0) / bb;
        const tourShort = h.tourn && Math.min(heroBB, aggrStackBB) <= 25;
        const eff = Math.min(heroBB, aggrStackBB);
        if (tourShort && heroPos !== 'BB') {
          if (eff <= 15) opp('short_flat');
          if (act === 'call' && eff <= 15) add('short_flat', first, `Com ${n1(eff)} BB você só pagou o open de ${aggr === hero ? '' : P.pos[aggr]} (${n1(openTo)} BB). Com stack curto, vá all-in ou desista.`, null, { stackBB: eff });
          else if (act === 'fold' && rng(SHORT_CONTINUE).has(cls)) add('vs_open_tight', first, `${P.pos[aggr]} abriu para ${n1(openTo)} BB e você desistiu de ${cls} com ${n1(eff)} BB. Essa mão vai all-in.`, null, { stackBB: eff });
          else if (voluntary && !rng(SHORT_ALLOWED).has(cls)) add('vs_open_loose', first, `${P.pos[aggr]} abriu para ${n1(openTo)} BB e você ${act === 'call' ? 'pagou' : 'aumentou'} com ${cls} (${n1(eff)} BB). Essa mão é fraca demais para continuar.`, null, { stackBB: eff });
          opp('vs_open_tight'); opp('vs_open_loose');
        } else if (heroPos === 'BB' && h.ante > 0 && act !== 'raise') {
          // BB com ante: o pote paga muito; decide pela conta (equity × pote) em vez de um range fixo
          const kO = order.length - 1 - order.indexOf(aggr);
          const openSet = rng(X.RFI_BY_BEHIND[P.n === 2 ? 'HU' : Math.min(8, Math.max(1, kO))] || X.RFI_BY_BEHIND[3]);
          const eq0 = eqVsClasses(h.heroCards, openSet, 'rfi' + kO + P.n);
          const eq = eq0 * Math.pow(0.8, othersIn);
          const cost = first.toCall / bb;
          const finalPot = (first.pot + first.toCall) / bb;
          const suited = cls.endsWith('s') || cls.length === 2;
          const Rz = suited ? 0.72 : 0.62;
          const ev = Rz * eq * finalPot - cost;
          const need = cost / finalPot;
          opp('bb_overfold'); opp('vs_open_loose'); if (rng(STRONG_VS_OPEN).has(cls)) opp('vs_open_tight');
          const conta = `Pagar custava ${n1(cost)} BB por um pote de ${n1(finalPot)} BB (precisa de ${pctTxt(need)}); ${cls} tem ${aprox(eq)} contra o range dele${othersIn ? ` e mais ${othersIn} jogador${othersIn > 1 ? 'es' : ''}` : ''}, e no BB, fora de posição, aproveita só parte disso.`;
          if (act === 'call' && ev < -0.4) add('vs_open_loose', first, `${P.pos[aggr]} abriu para ${n1(openTo)} BB e você pagou no BB. ${conta}`, -ev, { stackBB: eff });
          else if (act === 'fold' && (ev > 0.6 || rng(STRONG_VS_OPEN).has(cls))) add(rng(STRONG_VS_OPEN).has(cls) ? 'vs_open_tight' : 'bb_overfold', first, `${P.pos[aggr]} abriu para ${n1(openTo)} BB e você desistiu no BB. ${conta}`, Math.max(0, ev), { stackBB: eff });
        } else {
          const isBB = heroPos === 'BB';
          const headsUp = othersIn === 0;
          const callSet = rng(isBB && headsUp ? R.BB_FLAT : R.COLD_CALL);
          const raiseSet = rng(THREEBET_OK);
          const allowed = callSet.has(cls) || raiseSet.has(cls);
          const borderC = X.isBorder(cls, callSet);
          opp(isBB ? 'bb_overfold' : 'vs_open_tight'); opp('vs_open_loose'); if (isBB && rng(STRONG_VS_OPEN).has(cls)) opp('vs_open_tight');
          if (act === 'fold') {
            if (rng(STRONG_VS_OPEN).has(cls)) add('vs_open_tight', first, `${P.pos[aggr]} abriu para ${n1(openTo)} BB e você desistiu de ${cls}. Essa mão paga ou dá 3-bet.`, null, { stackBB: eff });
            else if (isBB && headsUp && openTo <= 3.01 && callSet.has(cls) && !borderC) add('bb_overfold', first, `${P.pos[aggr]} abriu para ${n1(openTo)} BB e você desistiu de ${cls} no BB. Pagando só ${n1(openTo - 1)} BB, essa mão defende.`, null, { stackBB: eff });
          } else if (voluntary && !allowed && !borderC && !X.isBorder(cls, raiseSet)) {
            add('vs_open_loose', first, `${P.pos[aggr]} abriu para ${n1(openTo)} BB e você ${act === 'call' ? 'pagou' : 'deu 3-bet'} com ${cls}${isBB ? ' no BB' : ''}. Essa mão é fraca demais aqui.`, null, { stackBB: eff });
          }
        }
        if (act === 'raise') acc.stats.threebet++;
        acc.stats.threebetOpp++;
      }
    }
    // entrou só pagando e alguém aumentou: aumentar de novo também é 3-bet
    if (first.raises === 0 && first.action === 'call') {
      const dl = preDecs.find(d => d.idx > first.idx && d.raises === 1 && d.toCall > 0 && d.heroLeft > d.toCall);
      if (dl) { acc.stats.threebetOpp++; if (dl.action === 'raise' || dl.action === 'bet') acc.stats.threebet++; }
    }
    // ---- herói abriu e levou 3-bet ----
    if (pre.opener === hero) {
      const d2 = preDecs.find(d => d.idx > first.idx && d.raises === 2 && d.toCall > 0);
      if (d2) {
        const a2 = d2.action === 'bet' ? 'raise' : d2.action;
        const aggr = d2.lastAggr;
        const eff = Math.min(heroStart, stack0[aggr] || 0) / bb;
        if (d2.lastBetAllIn && d2.callers.filter(n => n !== aggr && n !== hero).length === 0) allInDecision(h, d2, aggr, a2, acc, add, opp, r, cls);
        else {
          opp('vs3bet_fold'); opp('vs3bet_loose');
          const to = (d2.cur[aggr] || 0) / bb;
          if (a2 === 'fold' && rng(VS3BET_MUST).has(cls)) add('vs3bet_fold', d2, `Você abriu, ${P.pos[aggr]} deu 3-bet para ${n1(to)} BB e você desistiu de ${cls}. Essa mão continua.`, null, { stackBB: eff });
          else if ((a2 === 'call' || a2 === 'raise') && !rng(R.CONTINUE_VS_3BET).has(cls) && !X.isBorder(cls, rng(R.CONTINUE_VS_3BET))) add('vs3bet_loose', d2, `Você abriu, ${P.pos[aggr]} deu 3-bet para ${n1(to)} BB e você ${a2 === 'call' ? 'pagou' : 'deu 4-bet'} com ${cls}. Contra 3-bet, essa mão desiste.`, null, { stackBB: eff });
        }
      }
    }

    // ---- pós-flop ----
    const postDecs = decisions.filter(d => d.street !== 'pre');
    if (!postDecs.length) return;
    acc.stats.sawFlop++;
    const preAggr = pre.lastAggr;
    const firstFlop = postDecs.find(d => d.street === 'flop');
    if (firstFlop && firstFlop.active.length === 1) {
      const vil = firstFlop.active[0];
      if (preAggr === hero && firstFlop.toCall === 0) {
        acc.stats.cbetOpp++;
        if (firstFlop.action === 'bet' || firstFlop.action === 'raise') acc.stats.cbet++;
        acc.cbetSpots.push({ ...base, board: handTxt(firstFlop.board), did: firstFlop.action === 'bet' });
      }
      // a c-bet pode vir logo de cara ou depois do seu check (o normal no BB)
      const cb = postDecs.find(d => d.street === 'flop' && d.toCall > 0 && d.firstBetter === vil && d.raises === 1);
      if (preAggr === vil && cb) {
        acc.stats.foldCbetOpp++;
        // o MDF de cada aposta: dá para desistir no máximo aposta ÷ (pote + aposta) das vezes
        acc.stats.foldCbetAllowed = (acc.stats.foldCbetAllowed || 0) + (cb.pot > 0 ? Math.min(1, cb.toCall / cb.pot) : 0.4);
        if (cb.action === 'fold') acc.stats.foldCbet++;
        acc.foldCbetSpots.push({ ...base, board: handTxt(cb.board), did: cb.action === 'fold' });
      }
    }
    for (const d of postDecs) {
      if (d.action === 'bet' || d.action === 'raise') acc.stats.aggr++;
      if (d.action === 'call') acc.stats.calls++;
      if (d.toCall <= 0 || d.active.length !== 1 || d.heroLeft <= 0) continue;
      if (d.action === 'raise') continue;
      const vil = d.active[0];
      const vPre = villainPreRange(h, r, vil);
      const type = d.raises >= 2 ? 'tight' : 'regular';
      const { bettor } = X.rangesFor(type, d.board, h.heroCards, vPre, [], false);
      if (!bettor.length) continue;
      const eq = E.equityVsRange(h.heroCards, d.board, bettor, 4000, false);
      if (eq === null) continue;
      const toCall = d.toCall;
      const finalPot = d.pot + toCall;
      const evRaw = (eq * finalPot - toCall) / bb;
      const real = d.street === 'river' ? 1 : 0.8;
      const evReal = (eq * real * finalPot - toCall) / bb;
      const req = toCall / finalPot;
      const potBB = finalPot / bb;
      opp('post_call_bad'); opp('post_fold_good');
      if (d.action === 'call' && evRaw < -Math.max(1, 0.1 * potBB)) {
        add('post_call_bad', d, `Você pagou ${n1(toCall / bb)} BB num pote de ${n1(potBB)} BB. Precisava de ${pctTxt(req)} de equity e tinha ${aprox(eq)} contra o range dele.`, -evRaw, {});
      } else if (d.action === 'fold' && evReal > Math.max(1, 0.1 * potBB)) {
        add('post_fold_good', d, `Você desistiu, mas pagar custava só ${n1(toCall / bb)} BB por um pote de ${n1(potBB)} BB. Precisava de ${pctTxt(req)} e tinha ${aprox(eq)} contra o range dele.`, evReal, {});
      }
    }
  }

  function villainPreRange(h, r, vil) {
    const { pre, P } = r;
    if (pre.raises === 0) return rng(X.RFI_BY_BEHIND[2]);
    if (pre.lastAggr === vil) {
      if (pre.raises >= 2) return rng(VS3BET_RANGE_PRE);
      const k = P.order.length - 1 - P.order.indexOf(vil);
      return rng(X.RFI_BY_BEHIND[P.n === 2 ? 'HU' : Math.min(8, Math.max(1, k))] || X.RFI_BY_BEHIND[3]);
    }
    if (pre.raises >= 2) return rng(R.CONTINUE_VS_3BET);
    return rng(P.pos[vil] === 'BB' ? R.BB_FLAT : R.COLD_CALL);
  }

  // Herói diante de um all-in (no pré-flop): equity contra o range de quem foi all-in.
  function allInDecision(h, d, aggr, act, acc, add, opp, r, cls) {
    const { P, stack0, pre } = r;
    const bb = h.bb;
    const hero = h.hero;
    const sBB = (stack0[aggr] || 0) / bb;
    let set, key, rangeTxt;
    const openShove = d.raisers.length === 1 && d.raisers[0] === aggr;
    if (openShove) {
      if (h.tourn && sBB <= 20.5) {
        const k = P.order.length - 1 - P.order.indexOf(aggr);
        const D = nashData(h, sBB, k);
        set = new Set(D.push); key = `nash${nashKey(sBB)}-${k}-${h.ante > 0}`; rangeTxt = `range de all-in de Nash (~${Math.round(D.pushPct)}% das mãos)`;
      } else { set = rng(OPEN_SHOVE_DEEP); key = 'osd'; rangeTxt = 'range de all-in típico (~' + Math.round(E.rangePercent(set)) + '%)'; }
    } else {
      const s = sBB <= 12 ? RESHOVE_SHORT : sBB <= 25 ? RESHOVE_MID : SHOVE_DEEP;
      set = rng(s); key = s; rangeTxt = `range de re-shove com ${n1(sBB)} BB (~${Math.round(E.rangePercent(set))}% das mãos)`;
    }
    const heroTotal = stack0[hero] - (r.ante[hero] || 0);
    const cap = Math.min(heroTotal, stack0[aggr] - (r.ante[aggr] || 0));
    const mine = d.total[hero] || 0;
    const toCall = Math.max(0, cap - mine);
    let potCapped = h.ante;
    for (const [n, v] of Object.entries(d.total)) potCapped += n === aggr ? Math.min(v, cap) : v;
    const finalPot = potCapped + toCall;
    const eq = eqVsClasses(h.heroCards, set, key);
    const ev = (eq * finalPot - toCall) / bb;
    const req = toCall / finalPot;
    const thr = h.tourn ? 0.8 : 0.5;
    opp('allin_call_loose'); opp('allin_fold_tight');
    const who = `${P.pos[aggr]} foi all-in com ${n1(sBB)} BB`;
    const base = `Pagar custava ${n1(toCall / bb)} BB por um pote de ${n1(finalPot / bb)} BB: precisava de ${pctTxt(req)} e ${cls} tem ${aprox(eq)} contra o ${rangeTxt}.`;
    if ((act === 'call' || act === 'raise') && ev < -thr) add('allin_call_loose', d, `${who} e você pagou. ${base}`, -ev, { stackBB: Math.min(sBB, heroTotal / bb) });
    else if (act === 'fold' && ev > thr) add('allin_fold_tight', d, `${who} e você desistiu. ${base}`, ev, { stackBB: Math.min(sBB, heroTotal / bb) });
  }

  function newAcc() {
    return { hands: 0, tourn: 0, cash: 0, sites: {}, heroes: {}, leaks: {}, cbetSpots: [], foldCbetSpots: [],
      stats: { hands: 0, vpip: 0, pfr: 0, threebet: 0, threebetOpp: 0, sawFlop: 0, cbet: 0, cbetOpp: 0, foldCbet: 0, foldCbetOpp: 0, aggr: 0, calls: 0 } };
  }

  // Monta o relatório final: erros ordenados por frequência e custo.
  function report(acc, meta = {}) {
    const s = acc.stats;
    const leaks = [];
    for (const L of Object.values(acc.leaks)) {
      if (!L.errors) continue;
      const info = LEAKS[L.id];
      leaks.push({ id: L.id, title: info.title, why: info.why, train: info.train, errors: L.errors, opps: Math.max(L.opps, L.errors), loss: L.lossN ? L.loss : null, examples: L.examples.slice().sort((a, b) => (b.loss || 0) - (a.loss || 0)).map((x, i) => i < 8 ? x : { ...x, replay: null }) });
    }
    // frequência de c-bet e de fold para c-bet
    if (s.cbetOpp >= 6) {
      const rate = s.cbet / s.cbetOpp;
      const missing = Math.round(0.5 * s.cbetOpp - s.cbet);
      if (rate < 0.4 && missing > 0) leaks.push({ id: 'cbet_low', ...pickInfo('cbet_low'), errors: missing, opps: s.cbetOpp, loss: null, rate,
        note: `Você apostou no flop em ${pctTxt(rate)} das vezes em que abriu e foi pago (${s.cbet} de ${s.cbetOpp}). O normal fica entre 50% e 70%.`,
        examples: acc.cbetSpots.filter(x => !x.did).slice(0, 40).map(x => ({ ...x, street: 'flop', text: `Você abriu em ${x.pos}, foi pago e deu check no flop.` })) });
    }
    if (s.foldCbetOpp >= 6) {
      const rate = s.foldCbet / s.foldCbetOpp;
      // limite pelo MDF real dos tamanhos que você enfrentou (aposta pequena = pode desistir menos)
      const allowed = (s.foldCbetAllowed || 0.4 * s.foldCbetOpp) / s.foldCbetOpp;
      const extra = Math.round(s.foldCbet - (allowed + 0.08) * s.foldCbetOpp);
      if (rate > allowed + 0.1 && extra > 0) leaks.push({ id: 'fold_cbet', ...pickInfo('fold_cbet'), errors: extra, opps: s.foldCbetOpp, loss: null, rate,
        note: `Você desistiu para c-bet em ${pctTxt(rate)} das vezes (${s.foldCbet} de ${s.foldCbetOpp}). Pelos tamanhos das apostas que você enfrentou, o MDF permitia desistir em no máximo ~${pctTxt(allowed)}.`,
        examples: acc.foldCbetSpots.filter(x => x.did).slice(0, 40).map(x => ({ ...x, street: 'flop', text: `Você pagou o open, o oponente apostou no flop e você desistiu.` })) });
    }
    // pontuação: quantidade de erros, com peso extra para os que custam muitos BB
    for (const l of leaks) l.score = l.errors + (l.loss ? Math.min(l.loss, l.errors * 6) / 3 : 0);
    leaks.sort((a, b) => b.score - a.score);
    const pct = (a, b) => b ? a / b : null;
    const heroName = Object.entries(acc.heroes).sort((a, b) => b[1] - a[1])[0];
    const totalErrors = leaks.reduce((x, l) => x + (l.id === 'cbet_low' || l.id === 'fold_cbet' ? 0 : l.errors), 0);
    return {
      ts: Date.now(), files: meta.files || [], hands: acc.hands, skipped: meta.skipped || 0,
      format: acc.tourn && acc.cash ? 'misto' : acc.tourn ? 'tournament' : 'cash',
      sites: Object.keys(acc.sites), hero: heroName ? heroName[0] : '',
      totalErrors,
      stats: { vpip: pct(s.vpip, s.hands), pfr: pct(s.pfr, s.hands), threebet: pct(s.threebet, s.threebetOpp), cbet: pct(s.cbet, s.cbetOpp), foldCbet: pct(s.foldCbet, s.foldCbetOpp), af: s.calls ? s.aggr / s.calls : null, n: s },
      leaks,
    };
  }
  function pickInfo(id) { const i = LEAKS[id]; return { title: i.title, why: i.why, train: i.train }; }

  // Quem é você nos arquivos: o nome que mais recebe cartas (ou o escolhido). Mãos de outro nome (outra
  // conta, mãos de observador) ficam de fora e o relatório pergunta "Você é X?".
  function heroOf(hands, chosen) {
    const count = {};
    for (const h of hands) count[h.hero] = (count[h.hero] || 0) + 1;
    const candidates = Object.entries(count).sort((a, b) => b[1] - a[1]);
    const hero = chosen && count[chosen] ? chosen : candidates.length ? candidates[0][0] : '';
    return { hero, candidates, mine: hands.filter(h => h.hero === hero) };
  }
  function finish(acc, meta, who, total) {
    const rep = report(acc, meta);
    rep.hero = who.hero;
    rep.heroCandidates = who.candidates.slice(0, 6).map(([name, n]) => ({ name, n }));
    rep.otherHero = total - who.mine.length;
    if (acc.errorsInternal) rep.internalErrors = acc.errorsInternal;
    return rep;
  }
  // Análise síncrona (testes) ou em partes, com progresso (interface).
  function analyze(hands, meta = {}) {
    const acc = newAcc();
    const who = heroOf(hands, meta.hero);
    for (const h of who.mine) { try { analyzeHand(h, acc); } catch (e) { acc.errorsInternal = (acc.errorsInternal || 0) + 1; } }
    return finish(acc, meta, who, hands.length);
  }
  async function analyzeAsync(hands, meta = {}, onProgress) {
    const acc = newAcc();
    const who = heroOf(hands, meta.hero);
    const list = who.mine;
    for (let i = 0; i < list.length; i++) {
      try { analyzeHand(list[i], acc); } catch (e) { acc.errorsInternal = (acc.errorsInternal || 0) + 1; }
      if (i % 10 === 9) { if (onProgress) onProgress(i + 1, list.length); await new Promise(r => setTimeout(r, 0)); }
    }
    return finish(acc, meta, who, hands.length);
  }

  return { parse, emailText, parseHand, splitHands, positions, replay, analyze, analyzeAsync, LEAKS, amt, heroOf, nashKey };
})();
if (typeof module !== 'undefined') module.exports = HandHistory;
