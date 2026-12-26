// Versão nova do app. Na tela inicial do iPhone o app só fica "dormindo" quando a pessoa sai, então abrir de novo
// não basta para ele procurar mudanças. Aqui ele procura sozinho ao abrir, ao voltar e de tempos em tempos:
// troca na hora se a pessoa acabou de chegar, e mostra um aviso se ela já estiver usando.
const Versao = (() => {
  const { $ } = UI;
  const LIGADO = !BUILD.previa && 'serviceWorker' in navigator, CHEGOU = 12000, ESPERA = 20000;
  let reg = null, pronta = false, existe = false, visto = 0, mexeu = false, dispensou = false, trocando = false, relogio = 0;
  const ocupado = () => UI.busy && !Login.parado(); // na tela de entrar, sem nada digitado, pode trocar
  const visivel = () => document.visibilityState === 'visible';
  const guarda = (k, v) => { try { if (v === undefined) { const x = sessionStorage.getItem(k); sessionStorage.removeItem(k); return x; } sessionStorage.setItem(k, v); } catch (_) {} return null; };

  // Pergunta ao site qual é a versão de agora. Devolve 'igual', 'nova' ou 'sem-rede'
  async function procura() {
    if (!LIGADO) return 'igual';
    if (pronta) return 'nova';
    let site;
    try { const r = await fetch('versao.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0; site = await r.json(); } catch (_) { return 'sem-rede'; }
    // a data evita trocar para trás quando a resposta vem velha do caminho
    if (site.id === BUILD.id || !(site.data > BUILD.data)) return 'igual';
    existe = true;
    if (reg) reg.update().catch(() => {});
    clearTimeout(relogio); relogio = setTimeout(aviso, ESPERA); // o aparelho não trocou sozinho: oferece o botão
    return 'nova';
  }

  // Recarrega na versão nova e volta para a mesma aba
  function troca() {
    if (trocando) return; trocando = true;
    guarda('pt-volta', JSON.stringify({ aba: App.S.tab, me: App.S.me }));
    tela(); setTimeout(() => location.reload(), 120);
  }
  function tela() {
    if ($('splash')) return;
    $('phone').append(UI.el(Abertura.html('Atualizando…')));
  }
  const ate = (cond, ms) => new Promise(ok => { const t0 = Date.now(), v = () => cond() ? ok(true) : Date.now() - t0 > ms ? ok(false) : setTimeout(v, 200); v(); });
  // A pessoa pediu: espera a versão nova ficar pronta e, se o aparelho travar na antiga, joga fora a cópia guardada
  // e baixa tudo de novo. As respostas e o progresso ficam em outro lugar e não são tocados.
  async function agora() {
    if (trocando) return;
    fecha(); tela();
    if (!pronta && reg) reg.update().catch(() => {});
    if (await ate(() => pronta, ESPERA)) return troca();
    if (trocando) return;
    // Internet lenta: a versão nova ainda está chegando. Apagar tudo agora faria o download recomeçar do zero
    if (reg && (reg.installing || reg.waiting)) { $('splash').remove(); return UI.toast('A versão nova ainda está baixando. Tente daqui a pouco.'); }
    try { const r = await fetch('versao.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0; }
    catch (_) { $('splash').remove(); return UI.toast('Sem internet agora. O app se atualiza quando ela voltar.'); }
    trocando = true; guarda('pt-volta', JSON.stringify({ aba: App.S.tab, me: App.S.me }));
    try {
      for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
      for (const k of await caches.keys()) if (k.startsWith('poker-trainer-')) await caches.delete(k);
    } catch (_) {}
    location.replace('./?v=' + Date.now());
  }

  function aviso() {
    if (!(pronta || existe) || dispensou || trocando || UI.busy || !visivel() || $('nova')) return;
    const b = UI.el(`<div id="nova" role="status"><span class="tx"><b>Versão nova do app</b><span>${pronta ? 'Já está baixada' : 'Pronta para baixar'}</span></span><button class="ir">Atualizar</button><button class="iconbtn" aria-label="Agora não">${Art.icon('x')}</button></div>`);
    b.querySelector('.ir').onclick = () => { UI.fx.tap(); agora(); };
    b.querySelector('.iconbtn').onclick = () => { dispensou = true; fecha(); };
    $('phone').append(b);
  }
  const fecha = () => { const b = $('nova'); if (b) b.remove(); };
  // Baixou: troca já se a pessoa acabou de abrir ou de voltar e não está no meio de nada
  function chegou() {
    pronta = existe = true;
    if (!ocupado() && visivel() && (Login.parado() || (!mexeu && performance.now() - visto < CHEGOU))) return troca();
    fecha(); aviso();
  }

  function liga() {
    if (!LIGADO) return;
    const sw = navigator.serviceWorker;
    // o sw.js novo avisa quando termina de se instalar; sem a resposta "ok" ele mesmo recarrega (versões antigas do app)
    sw.addEventListener('message', (e) => { if (!e.data || !e.data.versao) return; if (e.ports[0]) e.ports[0].postMessage('ok'); if (e.data.versao !== BUILD.id) chegou(); });
    sw.register('sw.js', { updateViaCache: 'none' }).then(r => { reg = r; if (existe) r.update().catch(() => {}); }).catch(() => {});
    addEventListener('pointerdown', () => { mexeu = true; }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!visivel()) return; visto = performance.now(); mexeu = dispensou = false; if (pronta) chegou(); else procura(); });
    addEventListener('online', procura);
    setInterval(() => { if (visivel()) procura(); }, 15 * 60000);
    UI.onLayers(() => { if (UI.busy) fecha(); else if (pronta || existe) setTimeout(aviso, 600); });
    procura();
  }
  // Depois de trocar: onde a pessoa estava (uma vez só)
  const volta = () => { try { return JSON.parse(guarda('pt-volta')); } catch (_) { return null; } };
  const nome = () => { const d = new Date(BUILD.data); return `Versão ${BUILD.version}${isNaN(d) ? '' : `, de ${d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(', ', ' às ')}`}`; };
  // Botão dos Ajustes
  async function botao() {
    UI.toast('Procurando versão nova…');
    const r = await procura();
    if (r === 'nova') return agora();
    UI.toast(''); UI.toast(r === 'igual' ? 'Você já está na versão mais nova.' : 'Sem internet agora. Tente de novo quando ela voltar.');
  }
  return { liga, volta, nome, botao, procura };
})();
