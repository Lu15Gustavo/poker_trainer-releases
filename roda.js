// A mesa do Treinar gira: as cartas dão a volta nela, arrastando o dedo de lado, e a da frente é o treino escolhido.
const Roda = (() => {
  // Cada carta fica a um quarto de volta da vizinha. d = distância até a frente, em cartas:
  // 0 na frente, 1 de um lado, -1 do outro, 2 atrás da mesa (não aparece)
  function lugar(d) {
    const a = Math.max(-2, Math.min(2, d)) * Math.PI / 2, x = Math.sin(a), f = Math.cos(a); // f: 1 na frente, 0 do lado, -1 atrás
    return { x: 101 * x, y: f > 0 ? -44 - 8 * f : -44 + 26 * f, giro: 11 * x, escala: 0.86 + 0.27 * f, some: f >= 0 ? 1 : Math.max(0, 1 + 1.6 * f), z: Math.round(10 + 9 * f) };
  }
  const volta = (v, n) => ((v % n) + n) % n;
  // Distância mais curta em volta da mesa, de -n/2 a n/2
  const dist = (i, pos, n) => { const d = volta(i - pos, n); return d > n / 2 ? d - n : d; };
  // Onde parar depois de soltar: segue o embalo do dedo (v em cartas por ms), no máximo 4 cartas
  const parada = (pos, v) => Math.round(pos + Math.max(-4, Math.min(4, v * 190)));

  // mesa: o elemento com .fan .mc dentro. mudou(i): a carta da frente passou a ser a i. toque(i): tocou na da frente
  function monta(mesa, { inicio = 0, mudou, toque }) {
    const cartas = [...mesa.querySelectorAll('.fan .mc')], n = cartas.length, costura = mesa.querySelector('.costura');
    let pos = inicio, frente = inicio, alvo = inicio, raf = 0, dedo = null, arrastou = false;
    function pinta() {
      cartas.forEach((c, i) => {
        const p = lugar(dist(i, pos, n));
        c.style.visibility = p.some ? '' : 'hidden'; if (!p.some) return;
        c.style.transform = `translate(${(p.x - 50).toFixed(2)}%, ${p.y.toFixed(2)}%) rotate(${p.giro.toFixed(2)}deg) scale(${p.escala.toFixed(3)})`;
        c.style.opacity = p.some; c.style.zIndex = p.z;
      });
      if (costura) costura.style.strokeDashoffset = (-pos * 105).toFixed(1);
      const f = volta(Math.round(pos), n);
      if (f !== frente) { frente = f; marca(); mudou(f); if (dedo && arrastou) UI.fx.giro(); } // cada carta que passa pelo dedo dá um toque
    }
    const marca = () => cartas.forEach((c, i) => c.classList.toggle('frente', i === frente));
    const para = () => { cancelAnimationFrame(raf); raf = 0; mesa.classList.remove('girando'); };
    function vai(ate, ms) {
      para(); alvo = ate;
      const de = pos, t0 = performance.now(), total = ms || Math.min(720, 240 + 90 * Math.abs(alvo - de));
      if (UI.still() || Math.abs(alvo - de) < 0.002) { pos = alvo; return pinta(); }
      mesa.classList.add('girando');
      const passo = (t) => {
        if (!mesa.isConnected) return; // a aba foi refeita no meio do giro: quem manda agora é a mesa nova
        const k = Math.min(1, Math.max(0, t - t0) / total); pos = de + (alvo - de) * (1 - Math.pow(1 - k, 3)); pinta();
        if (k < 1) raf = requestAnimationFrame(passo); else { pos = alvo; para(); pinta(); }
      };
      raf = requestAnimationFrame(passo);
    }
    const gira = (q) => vai(Math.round(raf ? alvo : pos) + q); // toques seguidos somam

    const largura = () => mesa.clientWidth * 0.3 || 100; // arrastar isto passa uma carta
    mesa.addEventListener('pointerdown', (e) => { if (e.button || dedo || e.target.closest('.gira')) return; para(); arrastou = false; dedo = { id: e.pointerId, x: e.clientX, pos, trilha: [[e.timeStamp, e.clientX]] }; });
    mesa.addEventListener('pointermove', (e) => {
      if (!dedo || e.pointerId !== dedo.id) return;
      if (e.pointerType === 'mouse' && !e.buttons) return solta(e); // soltou o botão fora da mesa
      const dx = e.clientX - dedo.x;
      if (!arrastou) { if (Math.abs(dx) < 7) return; arrastou = true; dedo.x = e.clientX; mesa.classList.add('girando'); try { mesa.setPointerCapture(e.pointerId); } catch (_) {} return; }
      dedo.trilha.push([e.timeStamp, e.clientX]); if (dedo.trilha.length > 6) dedo.trilha.shift();
      pos = dedo.pos - dx / largura(); pinta();
    });
    const solta = (e) => {
      if (!dedo || e.pointerId !== dedo.id) return;
      const [t0, x0] = dedo.trilha[0], dt = e.timeStamp - t0, ult = dedo.trilha[dedo.trilha.length - 1]; dedo = null;
      // parou o dedo antes de soltar: sem embalo
      const v = arrastou && dt > 0 && e.timeStamp - ult[0] < 70 ? -(ult[1] - x0) / dt / largura() : 0;
      vai(arrastou ? parada(pos, v) : Math.round(pos));
    };
    mesa.addEventListener('pointerup', solta); mesa.addEventListener('pointercancel', solta);
    mesa.addEventListener('touchmove', (e) => { if (arrastou && dedo && e.cancelable) e.preventDefault(); }, { passive: false }); // sem isto a aba inteira deslizaria junto
    mesa.addEventListener('click', (e) => {
      const seta = e.target.closest('.gira'); if (seta) { UI.fx.tap(); return gira(seta.dataset.q === '1' ? 1 : -1); }
      if (arrastou) { arrastou = false; return; }
      const i = cartas.indexOf(e.target.closest('.mc')); if (i < 0) return;
      UI.fx.tap();
      const d = Math.round(dist(i, pos, n)); if (d) gira(d); else toque(i);
    });
    mesa.addEventListener('keydown', (e) => { const q = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (q) { e.preventDefault(); gira(q); } });
    marca(); pinta();
    // Um empurrãozinho mostra que a mesa gira
    const chama = () => { if (UI.still() || dedo || raf || !mesa.isConnected) return; const p = pos; vai(p + 0.3, 380); setTimeout(() => { if (!dedo && mesa.isConnected && Math.abs(pos - p) < 0.5) vai(p, 420); }, 400); };
    return { gira, chama, get frente() { return frente; } };
  }
  return { monta, lugar, dist, parada };
})();
