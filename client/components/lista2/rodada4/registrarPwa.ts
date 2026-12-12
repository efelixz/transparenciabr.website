/**
 * Lista 2, item 19 — registro do service worker leve.
 *
 * NÃO roda sozinho: o coordenador chama registrarPwaLista2() uma vez na
 * entrada do cliente (ex.: client/main.tsx, arquivo compartilhado) após o
 * deploy. A decisão de registrar espelha decidirRegistroPwa() testada em
 * server/lista2/rodada4/pwa.ts (HTTPS ou localhost, com suporte).
 */

export function decidirRegistroPwa(entrada: {
  protocolo: string;
  hostname: string;
  temServiceWorker: boolean;
}): { registrar: boolean; motivo: string } {
  if (!entrada.temServiceWorker) return { registrar: false, motivo: "navegador sem service worker" };
  if (entrada.protocolo === "https:") return { registrar: true, motivo: "HTTPS" };
  if (entrada.hostname === "localhost" || entrada.hostname === "127.0.0.1") {
    return { registrar: true, motivo: "localhost (desenvolvimento)" };
  }
  return { registrar: false, motivo: "service worker exige HTTPS ou localhost" };
}

export async function registrarPwaLista2(): Promise<{ registrado: boolean; motivo: string }> {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { registrado: false, motivo: "fora do navegador" };
  }
  const decisao = decidirRegistroPwa({
    protocolo: window.location.protocol,
    hostname: window.location.hostname,
    temServiceWorker: "serviceWorker" in navigator,
  });
  if (!decisao.registrar) return { registrado: false, motivo: decisao.motivo };
  try {
    await navigator.serviceWorker.register("/sw-lista2.js", { scope: "/" });
    return { registrado: true, motivo: decisao.motivo };
  } catch {
    // Falha de registro nunca quebra o site: ele segue funcionando online.
    return { registrado: false, motivo: "registro do service worker falhou; site segue sem offline" };
  }
}
