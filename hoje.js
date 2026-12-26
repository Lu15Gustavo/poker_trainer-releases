// O botão "Hoje", no pé do mapa: uma fase, o desafio do dia e os erros para rever, um depois do outro.
// O que já foi feito sai das respostas guardadas (Logic.hoje), então vale também o que a pessoa jogou por outro caminho.
const Hoje = (() => {
  const L = Logic, { esc } = UI;
  const falta = () => L.hoje().find(x => !x.ok && !x.vazio) || null;
  const conta = (l = L.hoje().filter(x => !x.vazio)) => ({ feitos: l.filter(x => x.ok).length, total: l.length });
  // No primeiro minuto só existe a fase 1: o botão aparece depois da primeira fase vencida
  const ligado = () => !!App.set().onboarded && Fases.quantas() > 0;
  const VAI = {
    fase: () => Treino.fase(Fases.fase(Fases.atual())),
    portao: () => Treino.start(Fases.barrado().faltam[0].m, App.set().format, undefined, null, null, L.HOJE_PORTAO),
    daily: () => Treino.daily(),
    review: () => Treino.review(L.dueReviews().slice(0, L.teto())),
  };
  // App.S.hoje marca a sessão que nasce daqui (treino.js): o fim dela leva à próxima parte
  const marca = (fn) => { App.S.hoje = true; try { fn(); } finally { App.S.hoje = false; } };
  const vai = (x) => marca(VAI[x.id]);
  function botao() {
    if (!ligado()) return ''; const { feitos, total } = conta(), fim = feitos === total;
    return `<button class="hoje ${fim ? 'fim' : ''}" data-hoje aria-label="Hoje: ${feitos} de ${total} feitos">${fim ? Art.icon('check') : ''}Hoje<span class="pts" aria-hidden="true">${fim ? '' : Array.from({ length: total }, (_, i) => `<i class="${i < feitos ? 'on' : ''}"></i>`).join('')}</span></button>`;
  }
  function abre() {
    const l = L.hoje(), px = falta(), { feitos } = conta();
    const sh = UI.sheet({ name: 'hoje', label: 'Hoje', html: `<h2>Hoje</h2><div class="group flatg">${l.map(x => { const m = `${Art.pic(x.pic)}<span class="tx"><b>${esc(x.t)}</b><span class="small">${esc(x.ok ? 'Feito' : x.d)}</span></span>`; return x.ok || x.vazio ? `<div class="row ${x.ok ? 'feito' : 'vazio'}">${m}${x.ok ? Art.icon('check') : ''}</div>` : `<button class="row" data-h="${x.id}">${m}${Art.icon('chev')}</button>`; }).join('')}</div>
      ${px ? `<button class="btn gold big wide" data-vai>${feitos ? 'Continuar' : 'Começar'}</button>` : `<p class="small muted ctr">Tudo feito. Amanhã tem mais.</p>${Lembrete.oferece() ? '<button class="btn flat wide" data-lemb>Me avise amanhã</button>' : ''}`}` });
    const joga = (x) => { UI.fx.tap(); sh.close(true); vai(x); };
    sh.el.querySelectorAll('[data-h]').forEach(b => { b.onclick = () => joga(l.find(x => x.id === b.dataset.h)); });
    const b = sh.el.querySelector('[data-vai]'); if (b) b.onclick = () => joga(px);
    const a = sh.el.querySelector('[data-lemb]'); if (a) a.onclick = () => { UI.fx.tap(); sh.close(true); Lembrete.abre(); };
  }
  // No fim de cada parte: o nome da próxima, ou nada quando a pessoa não veio por aqui ou já fez tudo
  const proximo = () => { const x = (App.S.training || {}).hoje && falta(); return x ? { x, txt: `Próximo: ${x.id === 'fase' ? x.t.toLowerCase() : x.curto}` } : null; };
  return { ligado, falta, conta, botao, abre, marca, vai, proximo };
})();
