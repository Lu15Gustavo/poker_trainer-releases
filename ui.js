// Peças de interface: telas que sobem por cima das abas, folhas de baixo, avisos, som e vibração.
const UI = (() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const still = () => document.body.classList.contains('still');

  // ---------- camadas e o botão "voltar" do Android ----------
  // Onde existe (Chrome), o CloseWatcher avisa o "voltar" de cada camada. Nos outros, uma entrada extra no
  // histórico enquanto houver camada aberta: o "voltar" fecha a de cima.
  const CW = typeof CloseWatcher !== 'undefined';
  function vigia(l) {
    if (!CW) return;
    let w; try { w = l.cw = new CloseWatcher(); } catch (_) { return; }
    w.onclose = () => {
      if (l.cw !== w) return; l.cw = null;
      if (!layers.includes(l)) return;
      const r = l.onBack ? l.onBack() : undefined;
      if (r === false) { if (layers.includes(l) && !l.cw) vigia(l); } else if (r !== 'sai') l.close();
    };
  }
  const layers = [], ouvintes = [], mudou = () => ouvintes.forEach(f => f());
  const top = () => layers[layers.length - 1] || null;
  let guard = false, undo = false;
  const arm = () => { if (CW || guard) return; try { history.pushState({ pt: 1 }, ''); guard = true; } catch (_) {} };
  // Fechou tudo pelo X: tira a entrada extra, para o próximo "voltar" sair do app na primeira vez
  const disarm = () => { if (!CW && !BUILD.previa) setTimeout(() => { if (guard && !undo && !layers.length) { undo = true; history.back(); } }, 60); };
  addEventListener('popstate', () => {
    guard = false;
    if (undo) { undo = false; if (layers.length) arm(); return; }
    const t = top(); if (!t) return;
    const r = t.onBack ? t.onBack() : undefined; // 'sai': deixa o próximo "voltar" sair do app
    if (r === 'sai') return;
    if (r !== false && top() === t) t.close();
    if (layers.length) arm();
  });
  addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; const top = layers[layers.length - 1]; if (!top) return; e.preventDefault(); if (top.onBack && [false, 'sai'].includes(top.onBack())) return; if (layers[layers.length - 1] === top) top.close(); });
  function syncInert() {
    const base = [$('pager'), $('bar')];
    base.forEach(b => { b.inert = layers.length > 0; });
    layers.forEach((l, i) => { l.box.inert = i < layers.length - 1; });
  }
  let ultimo = null; // de onde veio a camada que acabou de fechar: quem abre no lugar dela herda
  function push(box, nodes, { onClose, onBack, name } = {}) {
    let prev = document.activeElement, prevPath = pathOf(prev);
    if (ultimo && prev && prev.closest('.out')) ({ prev, prevPath } = ultimo);
    const layer = { box, name, onBack, close(silent) {
      const i = layers.indexOf(layer); if (i < 0) return;
      layers.splice(i, 1); syncInert(); ultimo = { prev, prevPath };
      if (layer.cw) { const w = layer.cw; layer.cw = null; w.destroy(); }
      nodes.forEach(n => { n.classList.add('out'); n.style.pointerEvents = 'none'; setTimeout(() => n.remove(), still() ? 0 : 210); });
      if (onClose && !silent) onClose();
      if (!silent) { const under = top() ? top().el : $('phone'), n = prev && document.contains(prev) && prev !== document.body ? prev : prevPath && under.querySelector(prevPath); const a = document.activeElement; if (n && (!under.contains(a) || nodes.some(x => x.contains(a)))) n.focus({ preventScroll: true }); }
      if (!layers.length) disarm();
      mudou();
    } };
    layers.push(layer); syncInert(); arm(); vigia(layer); setTimeout(mudou);
    return layer;
  }
  // Redesenhar uma tela troca os elementos: guarda quem tinha o foco e devolve ao equivalente novo
  const pathOf = (n) => { if (!n || !n.dataset) return ''; if (n.id) return '#' + CSS.escape(n.id); const d = Object.entries(n.dataset); return d.length ? n.tagName.toLowerCase() + d.map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('') : ''; };
  function keepFocus(root, fn) {
    const a = document.activeElement, p = a && a !== root && root.contains(a) ? pathOf(a) : '';
    fn();
    if (p && !root.contains(document.activeElement)) { const n = root.querySelector(p); if (n) n.focus({ preventScroll: true }); }
  }
  // Opções de uma pergunta de aula. Respondida, ficam só a certa e a escolhida, com sinal e não só cor
  const qopts = (opts, ans, attr) => `<div class="qopts">${opts.map(([t, ok], k) => ans === null ? `<button class="qopt" data-${attr}="${k}">${esc(t)}</button>` : ok || ans === k ? `<p class="qopt ${ok ? 'right' : 'wrong'}">${Art.icon(ok ? 'check' : 'x')}<span>${esc(t)}</span><em>${ans === k ? (ok ? 'sua resposta, certa' : 'sua resposta') : 'certa'}</em></p>` : '').join('')}</div>`;
  // Tela cheia por cima das abas
  function screen({ name, label = 'Poker Trainer', felt = 'treinar', html = '', cls = '', onClose, onBack }) {
    const n = el(`<section class="screen felt-bg ${cls}" data-felt="${felt}" role="dialog" aria-modal="true" aria-label="${label}" tabindex="-1">${html}</section>`);
    $('stack').appendChild(n);
    const layer = push(n, [n], { onClose, onBack, name });
    n.focus({ preventScroll: true });
    layer.el = n;
    layer.set = (h) => keepFocus(n, () => { n.innerHTML = h; });
    return layer;
  }
  const head = (title, { close = 'x', right = '' } = {}) => `<header class="head"><button class="iconbtn" data-close aria-label="${close === 'x' ? 'Fechar' : 'Voltar'}">${Art.icon(close)}</button><h1>${title}</h1>${right}</header>`;
  // Folha que sobe de baixo; arrastar para baixo fecha
  function sheet({ name, label, html, cls = '', onClose, presa = false }) { // presa: só fecha por um dos botões dela
    if (name && top() && top().name === name) return top(); // toque duplo não abre duas
    const scrim = el('<div class="scrim"></div>');
    const n = el(`<section class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1"><button class="grab" ${presa ? 'hidden' : ''} aria-label="Fechar"></button><div class="in">${html}</div></section>`);
    $('stack').append(scrim, n); // na mesma pilha das telas: quem abre por último fica na frente
    const layer = push(n, [scrim, n], { onClose, name, onBack: presa ? () => false : undefined });
    if (!presa) scrim.onclick = () => layer.close();
    dragClose(n, n.querySelector('.grab'), () => layer.close());
    n.focus({ preventScroll: true });
    layer.el = n; layer.body = n.querySelector('.in');
    return layer;
  }
  function dragClose(n, handle, done) {
    let y0 = null, dy = 0, moved = false;
    handle.onpointerdown = (e) => { y0 = e.clientY; dy = 0; moved = false; handle.setPointerCapture(e.pointerId); n.style.transition = 'none'; };
    handle.onpointermove = (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); if (dy > 5) moved = true; n.style.transform = `translateY(${dy}px)`; };
    const end = () => { if (y0 === null) return; y0 = null; n.style.transition = 'transform .2s'; if (dy > 80) done(); else n.style.transform = ''; };
    handle.onpointerup = end; handle.onpointercancel = end;
    handle.onclick = () => { if (!moved) done(); };
  }
  const closeAll = () => { [...layers].reverse().forEach(l => l.close(true)); };
  const find = (name) => layers.find(l => l.name === name) || null;

  // Pergunta de sim ou não numa folha (o navegador do app não deixa usar confirm)
  // fica: o botão dourado é o "não" (continuar onde está), e sair vira o discreto
  const ask = ({ name, title, text, yes, no = 'Cancelar', danger = false, fica = false, presa = false }) => new Promise((ok) => {
    let ans = false;
    const sim = `<button class="btn wide ${danger ? 'red' : fica ? 'flat' : 'gold'}" data-y>${yes}</button>`, nao = `<button class="btn ${fica ? 'gold' : 'flat'} wide" data-n>${no}</button>`;
    const l = sheet({ ...(name ? { name } : {}), label: title, presa, html: `<h2>${title}</h2><p>${text}</p><div class="rows">${fica ? nao + sim : sim + nao}</div>`, onClose: () => ok(ans) });
    l.el.querySelector('[data-y]').onclick = () => { ans = true; l.close(); };
    l.el.querySelector('[data-n]').onclick = () => l.close();
  });

  // ---------- avisos ----------
  let tT = null;
  let tAt = 0;
  function toast(msg) { const t = $('toast'); if (!msg) { clearTimeout(tT); t.className = ''; return; } if (t.className && Date.now() - tAt < 150) msg = `${t.textContent} ${msg}`; tAt = Date.now(); t.textContent = msg; // dois avisos juntos viram um só
    t.className = 'show'; clearTimeout(tT); tT = setTimeout(() => { t.className = ''; }, Math.max(2200, Math.min(7000, String(msg).length * 58))); }

  // ---------- som e vibração ----------
  let ctx = null;
  const prefs = { sound: true, haptic: true };
  // O iPhone só libera o som dentro de um toque: todo toque acorda o áudio, sem tocar nada
  const acorda = () => { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume(); /* o iPhone usa "interrupted" depois de uma ligação */ };
  function tone(notes, type = 'sine', vol = 0.1, step = 0.085) {
    if (!prefs.sound) return;
    try {
      acorda();
      notes.forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + i * step; o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17); o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + 0.19); });
    } catch (_) {}
  }
  const buzz = (p) => { if (prefs.haptic && navigator.vibrate) { try { navigator.vibrate(p); } catch (_) {} } };
  const fx = {
    tap: () => { if (prefs.sound) { try { acorda(); } catch (_) {} } buzz(8); }, // som só para resposta e conquista
    giro: () => buzz(5),
    ok: () => { tone([660, 880]); buzz(18); },
    streak: () => { tone([660, 880, 1100, 1320]); buzz([15, 40, 15, 40, 30]); },
    bad: () => { tone([220, 175], 'triangle', 0.12); buzz([40, 50, 40]); },
    win: () => { tone([523, 659, 784, 1047, 1319], 'sine', 0.11, 0.11); buzz([20, 50, 20, 50, 60]); },
  };
  // Chuva de fichas: só em conquista de verdade (subiu de nível, desafio completo, dia fechado)
  function rain(lv = 0) {
    if (still()) return;
    const box = el('<div class="rain" aria-hidden="true"></div>');
    for (let i = 0; i < 26; i++) { const c = el(`<i style="left:${Math.random() * 100}%;animation-delay:${(Math.random() * 0.7).toFixed(2)}s;animation-duration:${(1.5 + Math.random() * 1.1).toFixed(2)}s;--rx:${Math.round(Math.random() * 60 - 30)}px">${Art.chip(lv || 1 + Math.floor(Math.random() * 5), { text: '' })}</i>`); box.appendChild(c); }
    (top() ? top().el : $('phone')).appendChild(box); setTimeout(() => box.remove(), 3600);
  }

  const seg = (key, list, cur, { label = '', cls = '' } = {}) => `<div class="seg ${cls}" role="group" ${label ? `aria-label="${esc(label)}"` : ''}>${list.map(([v, l]) => `<button data-seg="${key}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
  const parse = (raw) => raw === 'true' ? true : raw === 'false' ? false : raw === '' || isNaN(Number(raw)) ? raw : Number(raw);
  const onSeg = (root, fn) => root.querySelectorAll('[data-seg]').forEach(b => { b.onclick = () => { fx.tap(); fn(b.dataset.seg, parse(b.dataset.v), b); }; });

  // Baixar um arquivo; no iPhone abre a folha de compartilhar (o Safari não baixa bem em app instalado)
  async function saveFile(name, text, type) {
    const blob = new Blob([text], { type });
    try { const f = new File([blob], name, { type }); if (navigator.canShare && navigator.canShare({ files: [f] }) && (/iP(hone|ad|od)|Android/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))) { await navigator.share({ files: [f] }); return true; } } catch (e) { if (e && e.name === 'AbortError') return false; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return true;
  }
  // Mandar um texto: a folha do aparelho ou, sem ela, a área de transferência. O endereço vai dentro do texto,
  // porque no iPhone o campo url separado às vezes chega repetido
  async function shareText(text, copiado) {
    if (navigator.share) { try { await navigator.share({ text }); return true; } catch (e) { if (e && e.name === 'AbortError') return false; } }
    const ok = await copia(text); toast(ok ? copiado : 'Não consegui copiar o texto.'); return ok;
  }
  async function copia(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
    const a = document.createElement('textarea'); a.value = text; a.readOnly = true; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (_) {} a.remove(); return ok;
  }
  const endereco = () => location.origin + location.pathname;
  let escolhendo = false; // com o seletor de arquivos aberto o app não pode se recarregar sozinho
  const pickFile = (accept, multiple = false) => new Promise((done) => {
    const ok = (x) => { escolhendo = false; done(x); }; escolhendo = true;
    const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; i.multiple = multiple; i.style.display = 'none'; document.body.appendChild(i);
    i.onchange = () => { ok([...i.files]); i.remove(); }; i.oncancel = () => { ok([]); i.remove(); }; i.click();
  });

  return { $, esc, el, screen, head, sheet, ask, toast, keepFocus, qopts, fx, rain, prefs, seg, onSeg, closeAll, top, find, still, dragClose, saveFile, shareText, copia, endereco, pickFile, arm, vigia, onLayers: (f) => ouvintes.push(f), get busy() { return layers.length > 0 || escolhendo; } };
})();
