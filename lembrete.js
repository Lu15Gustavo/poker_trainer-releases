// Lembrete diário: um aviso no celular, só para quem liga, e só nos dias em que a pessoa ainda não treinou. O servidor
// guarda a hora e o endereço de aviso deste aparelho (supabase.sql); a frase quem escreve é o próprio aparelho (sw.js).
const Lembrete = (() => {
  const HORAS = [7, 9, 12, 15, 18, 20, 21, 22], PADRAO = 20;
  let demo = null; // na prévia nada é enviado
  // Precisa de conta: é ela que diz ao servidor se a pessoa já treinou hoje
  const cabe = () => BUILD.previa || (Login.ligado && Api.cloudStatus().linked);
  const pode = () => BUILD.previa || ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
  const barrado = () => !BUILD.previa && pode() && Notification.permission === 'denied';
  const hora = () => BUILD.previa ? demo : Api.lembrete.hora, ligado = () => hora() !== null;
  const oferece = () => cabe() && pode() && !barrado() && !ligado();
  const limite = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('tempo')), ms))]);
  const avisos = async () => (await limite(navigator.serviceWorker.ready, 8000)).pushManager;
  const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

  // O endereço deste aparelho no serviço de avisos dele (Apple, Google ou Mozilla)
  async function endereco(chave) {
    const pm = await avisos(); let sub = await pm.getSubscription();
    const dela = sub && sub.options && sub.options.applicationServerKey;
    if (dela && b64(dela) !== chave) { await sub.unsubscribe(); sub = null; } // a chave do servidor mudou
    return (sub || await pm.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(chave) })).endpoint;
  }
  const NAO = 'Este aparelho não aceitou os avisos. Tente de novo mais tarde.';
  // Sai de um toque: o iPhone só deixa perguntar assim, e a pergunta é a primeira coisa que acontece
  async function liga(h) {
    if (BUILD.previa) { demo = h; return { ok: true }; }
    if (await Notification.requestPermission() !== 'granted') return { ok: false, negou: true };
    const { ok, chave, error } = await Api.lembrete.chave(); if (!ok || !chave) return { ok: false, error: error || 'O lembrete ainda não está ligado no servidor. Tente mais tarde.' };
    let onde; try { onde = await limite(endereco(chave), 20000); } catch (_) { return { ok: false, error: NAO }; }
    return Api.lembrete.liga(onde, h);
  }
  // Daqui a pouco o servidor também esquece: o endereço que o aparelho largou não recebe mais nada
  async function desliga() {
    if (BUILD.previa) { demo = null; return; }
    const sub = !pode() ? null : await avisos().then(pm => pm.getSubscription()).catch(() => null);
    await Api.lembrete.desliga(sub && sub.endpoint);
    if (sub) await sub.unsubscribe().catch(() => {});
  }
  // Uma vez por dia, ao abrir: diz ao servidor que o app continua em uso neste aparelho e em que fuso ele está
  let indo = false;
  async function confere() {
    if (BUILD.previa || indo || !ligado() || !navigator.onLine || !cabe() || Date.now() - Api.lembrete.visto < 20 * 3600000) return;
    indo = true;
    try {
      if (!pode() || Notification.permission !== 'granted') return await desliga(); // a pessoa desligou os avisos no aparelho
      const { chave } = await Api.lembrete.chave(); if (chave) await Api.lembrete.liga(await limite(endereco(chave), 20000), hora());
    } catch (_) {} finally { indo = false; }
  }

  function abre() {
    if (!pode() || barrado()) {
      const falta = Conta.ios() && !Conta.installed() && !barrado();
      const sh = UI.sheet({ name: 'lembrete', label: 'Lembrete diário', html: `<h2>Lembrete diário</h2><p class="muted">${barrado() ? 'Os avisos deste app estão bloqueados no aparelho. Libere nos ajustes do celular, em Notificações, e volte aqui.' : falta ? 'No iPhone, o aviso só chega com o app na Tela de Início.' : `Este ${Conta.ios() ? 'iPhone precisa do iOS 16.4 ou mais novo' : 'navegador não recebe avisos. Abra o app no Chrome'}.`}</p>${falta ? '<button class="btn gold big wide" data-i>Ver como instalar</button>' : ''}` });
      const i = sh.el.querySelector('[data-i]'); if (i) i.onclick = () => { UI.fx.tap(); sh.close(true); Conta.install(); };
      return;
    }
    let h = ligado() ? hora() : PADRAO, espera = false;
    const horas = HORAS.includes(h) ? HORAS : [...HORAS.slice(0, -1), h].sort((a, b) => a - b);
    const sh = UI.sheet({ name: 'lembrete', label: 'Lembrete diário', html: `<h2>Lembrete diário</h2><p class="muted">Um aviso por dia, na hora que você escolher. Se já treinou, ele não vem.</p>
      <div class="seg horas" role="group" aria-label="Hora do lembrete">${horas.map(x => `<button data-h="${x}">${x}h</button>`).join('')}</div><button class="btn big wide" data-vai></button>` });
    const vai = sh.el.querySelector('[data-vai]'), pinta = () => {
      sh.el.querySelectorAll('[data-h]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.h) === h));
      vai.disabled = espera; vai.className = `btn big wide ${ligado() ? 'flat' : 'gold'}`; vai.textContent = espera ? 'Um instante…' : ligado() ? 'Desligar lembrete' : 'Ligar lembrete';
    };
    const faz = async (novo) => {
      const antes = h, era = ligado(); h = novo; espera = true; pinta();
      const r = await liga(novo); espera = false; if (!r.ok) h = antes; pinta(); App.renderAll();
      if (r.ok) { UI.toast(`Lembrete ${era ? 'mudou para as' : 'ligado, às'} ${h}h.${BUILD.previa ? ' Na prévia ele não chega.' : ''}`); if (!era) sh.close(); }
      else if (r.negou) { sh.close(true); if (barrado()) abre(); else UI.toast('Sem a permissão, o aviso não chega. O lembrete ficou desligado.'); } else UI.toast(r.error);
    };
    sh.el.querySelectorAll('[data-h]').forEach(b => { b.onclick = () => { const x = Number(b.dataset.h); if (espera || x === h) return; UI.fx.tap(); if (ligado()) faz(x); else { h = x; pinta(); } }; });
    vai.onclick = async () => { UI.fx.tap(); if (!ligado()) return faz(h); espera = true; pinta(); await desliga(); sh.close(); App.renderAll(); UI.toast('Lembrete desligado.'); };
    pinta();
  }
  // Tocou no aviso com o app já aberto: o sw.js manda para cá
  if ('serviceWorker' in navigator && !BUILD.previa) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.hoje) App.lembrou(); });
  return { cabe, pode, ligado, hora, oferece, liga, desliga, confere, abre };
})();
