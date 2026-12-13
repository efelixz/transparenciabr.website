/*
 * TransparênciaBR — service worker leve (Lista 2, item 19).
 * Espelha a política testada em server/lista2/rodada4/pwa.ts.
 *
 * Segurança: só GET, só mesma origem; /api/ e rotas de conta/sessão/admin
 * NUNCA entram em cache; resposta com Set-Cookie ou Cache-Control
 * private/no-store nunca é guardada. Offline mostra /offline.html honesta,
 * nunca dado velho disfarçado de atual.
 *
 * Ligação (coordenador, ver docs/LISTA2_RODADA4.md): registrar no cliente
 * com navigator.serviceWorker.register("/sw-lista2.js") — helper pronto em
 * client/components/lista2/rodada4/registrarPwa.ts. O manifest existente
 * já é referenciado pelo index.html; nada aqui o substitui.
 */
"use strict";

var VERSAO = "v1";
var PREFIXO = "transparenciabr-lista2-";
var CACHE_PRECACHE = PREFIXO + "precache-" + VERSAO;
var CACHE_ASSETS = PREFIXO + "assets-" + VERSAO;
var CACHE_ESTATICOS = PREFIXO + "estaticos-" + VERSAO;
var PRECACHE = ["/offline.html", "/manifest.json"];
var NUNCA_CACHE = ["/api/", "/login", "/criar-conta", "/recuperar-conta", "/perfil", "/dashboard", "/configuracoes", "/admin"];
var ESTATICOS_PUBLICOS = ["/manifest.json", "/icon-192.png", "/icon-512.png", "/offline.html", "/favicon.ico"];

function caminhoNuncaCache(caminho) {
  return NUNCA_CACHE.some(function (p) {
    return caminho === p || caminho.indexOf(p.endsWith("/") ? p : p + "/") === 0;
  });
}

function respostaCacheavel(resposta) {
  if (!resposta || resposta.status !== 200 || resposta.type !== "basic") return false;
  if (resposta.headers.get("set-cookie")) return false;
  var cc = (resposta.headers.get("cache-control") || "").toLowerCase();
  if (cc.indexOf("no-store") !== -1 || cc.indexOf("private") !== -1 || cc.indexOf("no-cache") !== -1) {
    return false;
  }
  var vary = (resposta.headers.get("vary") || "").toLowerCase();
  return vary.indexOf("*") === -1 && vary.indexOf("cookie") === -1 && vary.indexOf("authorization") === -1;
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches
      .open(CACHE_PRECACHE)
      .then(function (cache) {
        return cache.addAll(PRECACHE);
      })
      .then(function () {
        return self.skipWaiting();
      }),
  );
});

self.addEventListener("activate", function (event) {
  var atuais = [CACHE_PRECACHE, CACHE_ASSETS, CACHE_ESTATICOS];
  event.waitUntil(
    caches
      .keys()
      .then(function (nomes) {
        return Promise.all(
          nomes
            .filter(function (nome) {
              // Limpa só caches antigos DESTE service worker.
              return nome.indexOf(PREFIXO) === 0 && atuais.indexOf(nome) === -1;
            })
            .map(function (nome) {
              return caches.delete(nome);
            }),
        );
      })
      .then(function () {
        return self.clients.claim();
      }),
  );
});

self.addEventListener("fetch", function (event) {
  var requisicao = event.request;
  if (requisicao.method !== "GET") return;
  var url = new URL(requisicao.url);
  if (url.origin !== self.location.origin) return;
  if (caminhoNuncaCache(url.pathname)) return; // rede, sem tocar em cache

  if (requisicao.mode === "navigate") {
    // Network-first: página sempre fresca; sem rede, página offline honesta.
    event.respondWith(
      fetch(requisicao).catch(function () {
        return caches.match("/offline.html");
      }),
    );
    return;
  }

  if (url.pathname.indexOf("/assets/") === 0) {
    // Cache-first: nome com hash = arquivo imutável.
    event.respondWith(
      caches.match(requisicao).then(function (guardado) {
        if (guardado) return guardado;
        return fetch(requisicao).then(function (resposta) {
          if (respostaCacheavel(resposta)) {
            var copia = resposta.clone();
            caches.open(CACHE_ASSETS).then(function (cache) {
              cache.put(requisicao, copia);
            });
          }
          return resposta;
        });
      }),
    );
    return;
  }

  if (ESTATICOS_PUBLICOS.indexOf(url.pathname) !== -1) {
    // Stale-while-revalidate: estático público, sem dado pessoal.
    event.respondWith(
      caches.open(CACHE_ESTATICOS).then(function (cache) {
        return cache.match(requisicao).then(function (guardado) {
          var rede = fetch(requisicao)
            .then(function (resposta) {
              if (respostaCacheavel(resposta)) cache.put(requisicao, resposta.clone());
              return resposta;
            })
            .catch(function () {
              return guardado;
            });
          return guardado || rede;
        });
      }),
    );
  }
  // Todo o resto: comportamento padrão do navegador (rede).
});
