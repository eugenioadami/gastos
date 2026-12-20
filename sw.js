// Guarda os arquivos do app no aparelho para funcionar sem internet.
// Nenhum dado seu passa por aqui: os gastos ficam no armazenamento local.
const V = "meus-gastos-v24.0";
const FILES = ["./", "index.html", "style.css?v=24", "app.js?v=24", "rescue.js?v=24", "manifest.webmanifest", "icon-180.png", "icon-512.png", "lib/pdf.min.mjs", "lib/pdf.worker.min.mjs"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // rede primeiro (pega atualizações), cache se estiver offline
  // no-cache: sempre confere com o servidor se há versão nova (evita misturar versões)
  e.respondWith(fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(e.request.mode === "navigate" ? "index.html" : e.request, cp)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("index.html"))));
});
