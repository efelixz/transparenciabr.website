import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { registrarPwaLista2 } from "./components/lista2/rodada4/registrarPwa";

// PWA leve/offline: só HTTPS/localhost, cache nunca guarda /api/ nem sessão;
// falha de registro não quebra o app.
void registrarPwaLista2();

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Elemento raiz não encontrado.");
}

createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
