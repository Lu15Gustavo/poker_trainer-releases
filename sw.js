// Guarda o app inteiro no aparelho para abrir sem internet. tools/build-web.js preenche a versão e a lista.
const VERSAO = "0.22.0-8c2eaf150a", CACHE = 'poker-trainer-' + VERSAO;
const FILES = [["./","c841b197c841d536"],["abertura.js","2fd17386055ea254"],["ajustes.js","ae9fade318827f78"],["amigos.css","c15b6d5bbd7205af"],["amigos.js","74e0e3900e7382d9"],["aparelhos.css","14b37bb43774a16c"],["api.js","a01da61623a83976"],["app.css","70935322ff6c8b03"],["app.js","cd1ef1cbc32ad5af"],["art.js","985286a397d293a4"],["aulas.css","09a75f7346fd4cfe"],["aulas.js","bbc84fab1278fdca"],["backup.js","2c91a7e731c6a0ce"],["cadastro.css","30792cf86ad08b87"],["cadastro.js","10e7c7c6dce6b800"],["conta.js","5b5496813f063e7b"],["engine.js","26f1fc9bcd452e20"],["entrar.css","4c4dcb17662f152e"],["entrar.js","d7c55b3fb0ec9723"],["equity-data.js","447687d32e8ebc94"],["exercises.js","2b19a16f3d9dd491"],["fases.js","419de61a0392a400"],["ferramentas.js","89900ea9d38f38f6"],["fonts/lilita-one.woff2","6c6068feeb8d862d"],["fonts/rubik.woff2","dbb4e004ccdee965"],["formatos.js","d1d4e4f72ced64cc"],["fotos.js","dcb6fc2650b99a9c"],["graf.js","0b419432eed5c31e"],["handhistory.js","38d9f0e39225f1b4"],["hoje.js","044e2a743cf8c0aa"],["icons/apple-touch-icon.png","b149c76abd5987f6"],["icons/icon-192.png","af785b618520d1a6"],["icons/icon.svg","a38c507dce114f22"],["index.html","c841b197c841d536"],["inicio.js","c7b9eda8efa7bab3"],["intros.js","b7a800e1e9edf17d"],["jornada.css","02e9dd7c3dd4b143"],["jornada.js","a2a6540bde905dc4"],["legal.js","8e3abcd89e6cb2a6"],["lembrete.js","37ebacd77ed08e44"],["licoes.js","2c1170a57b17b37a"],["logic.js","83d0fb13b5fb4e69"],["login.js","8b29a702003d8a2e"],["manifest.webmanifest","1c3987eff6f93156"],["mascote.js","99eb23c77af56f6b"],["mesa.js","f564c87bdd6fda67"],["nash-data.js","7240740a40eb8a92"],["onboarding.js","fdbaeb6d7e899ee4"],["privacidade.html","bed7f84f92a6d0d3"],["ranking.js","61ae6551c6587725"],["roda.js","72ffa5ef0c472bfa"],["shared.js","8b965a13588c8230"],["simples.js","7942cfca5456f170"],["stats.js","eaf8c35cb3cb913f"],["telas.js","febc85ebc432901e"],["termos.html","41080d12dbc43d9e"],["treino.js","5bfa4de58a605d82"],["tutorial.js","3d4302de67bb1fc9"],["ui.js","fdd9f52d1474ff8f"],["versao.js","54bfba6619075fd9"],["worker.js","ab3f0825674dca83"]]; // [arquivo, começo do SHA-256]

const nossos = async () => (await caches.keys()).filter(k => k.startsWith('poker-trainer-'));
const confere = async (r, h) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('').startsWith(h);
// Aproveita o que já está no aparelho e não mudou; o resto vem do site. O código confere um por um: uma versão
// nova nunca fica misturada com arquivos velhos, e se faltar algum a instalação recomeça depois, de onde parou.
async function guarda(cache, [f, h], outros) {
  const tem = await cache.match(f); if (tem && await confere(tem, h)) return;
  for (const o of outros) { const r = await o.match(f); if (r && await confere(r, h)) return cache.put(f, r); }
  // Na primeira visita a página acabou de baixar os mesmos arquivos com "?v=versão": pega da memória do navegador
  // em vez de baixar duas vezes. Se não for o arquivo certo, pede de novo ao site
  for (const [url, modo] of [[f + '?v=' + VERSAO, 'default'], [f, 'no-cache']]) {
    const r = await fetch(new Request(url, { cache: modo })).catch(() => null);
    if (r && r.ok && await confere(r, h)) return cache.put(f, r);
  }
  throw new Error('arquivo de outra versão: ' + f);
}
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE), outros = await Promise.all((await nossos()).filter(k => k !== CACHE).map(k => caches.open(k)));
    await Promise.all(FILES.map(x => guarda(cache, x, outros)));
    await self.skipWaiting();
  })());
});
// Avisa as telas abertas. As versões antigas do app não sabem responder: essas são recarregadas daqui.
const responde = (c) => new Promise(ok => { const m = new MessageChannel(); m.port1.onmessage = () => ok(true); setTimeout(() => ok(false), 2500); c.postMessage({ versao: VERSAO }, [m.port2]); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const velhos = (await nossos()).filter(k => k !== CACHE);
    await Promise.all(velhos.map(k => caches.delete(k)));
    await self.clients.claim();
    if (!velhos.length) return; // primeira instalação
    const telas = await self.clients.matchAll({ type: 'window' }), ok = await Promise.all(telas.map(responde));
    // sem esperar: a página nova só abre depois que esta ativação termina
    telas.forEach((c, i) => { if (!ok[i]) c.navigate(c.url).catch(() => {}); });
  })());
});
// O lembrete diário (web/lembrete.js) chega vazio, e a frase do dia sai daqui. Sempre mostra alguma coisa: o iPhone tira
// a permissão do app que recebe um aviso e não mostra nada
const LEMBRETES = ['Que tal umas mãos agora?', 'Uma fase leva uns 3 minutos.', 'O desafio de hoje está no ar.', 'Um pouco por dia já faz diferença.', 'Sua próxima fase está pronta.'];
self.addEventListener('push', (e) => {
  e.waitUntil(self.registration.showNotification('Hora do treino', { body: LEMBRETES[Math.floor(Date.now() / 86400000) % LEMBRETES.length], icon: 'icons/icon-192.png', tag: 'lembrete', lang: 'pt-BR' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const c = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(x => x.url.startsWith(self.registration.scope) && !/\.html/.test(x.url));
    if (!c) return self.clients.openWindow('./#hoje');
    await c.focus().catch(() => {}); c.postMessage({ hoje: true });
  })());
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // conta online e o resto vão direto
  if (url.pathname.endsWith('/versao.json')) return; // procura de versão nova
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request).catch(() => e.request.mode === 'navigate' ? caches.match('./') : Response.error())));
});
