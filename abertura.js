// A abertura: o Leke dá oi enquanto o app carrega. Este arquivo vem antes dos grandes, para ele aparecer na hora.
const Abertura = (() => {
  const TEMPO = 1500, LER = 1000; // ms na tela, e o mínimo para ler a saudação depois que ela aparece
  const t0 = performance.now(), $ = (id) => document.getElementById(id);
  let falou = 0;
  const leke = () => Mascote.svg('oi');
  // As cinco fichas dos níveis pulam uma depois da outra enquanto carrega
  const fichas = () => [1, 2, 3, 4, 5].map(n => Art.chip(n, { text: '' })).join('');
  const html = (texto) => `<div id="splash" role="status"><div class="splash-in"><span class="splash-leke" aria-hidden="true">${leke()}</span><b>Poker Trainer</b><span class="splash-fichas" aria-hidden="true">${fichas()}</span><span class="splash-sub">${texto}</span></div></div>`;
  const parte = (h) => h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite';
  const saudacao = (nome, novo, h = new Date().getHours()) => novo ? 'Boas-vindas!' : `${parte(h)}${nome && nome !== 'Jogador' ? `, ${nome}` : ''}!`;
  function fala(texto) { const o = document.querySelector('#splash .ola'); if (!o) return; o.textContent = texto; o.classList.add('on'); falou = performance.now(); }
  // Espera o Leke terminar de dar oi. Um toque em qualquer lugar pula
  const fim = (rapido) => new Promise((ok) => {
    const el = $('splash'), agora = performance.now(), espera = rapido || !el ? 0 : Math.max(t0 + TEMPO, falou + LER) - agora;
    let t = 0;
    const sai = () => { clearTimeout(t); if (el) { el.onclick = null; el.classList.add('off'); setTimeout(() => el.remove(), 400); } ok(); };
    if (espera <= 0) return sai();
    t = setTimeout(sai, espera); el.onclick = sai;
  });
  const s = typeof document !== 'undefined' && document.querySelector('#splash .splash-leke');
  if (s) { s.innerHTML = leke(); document.querySelector('#splash .splash-fichas').innerHTML = fichas(); }
  return { html, saudacao, fala, fim };
})();
