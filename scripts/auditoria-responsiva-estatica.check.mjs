/** Teste da auditoria responsiva estática: node scripts/auditoria-responsiva-estatica.check.mjs */
import assert from "node:assert/strict";
import { auditarTexto, largurasAfetadas } from "./auditoria-responsiva-estatica.mjs";

assert.deepEqual(largurasAfetadas(420, 0), [320, 360, 390]);
assert.deepEqual(largurasAfetadas(600, 768), []); // md: só ativa >=768, cabe
assert.deepEqual(largurasAfetadas(1100, 768), [768, 1024]);

const tipos = (texto) => auditarTexto(texto, "x.tsx").map((a) => a.tipo);

// largura fixa sem proteção estoura no mobile
assert.ok(tipos(`<div className="w-[600px]" />`).includes("largura-fixa"));
// max-w-full protege
assert.ok(!tipos(`<div className="w-[600px] max-w-full" />`).includes("largura-fixa"));
// tabela min-w dentro de overflow-x-auto é o padrão correto, não achado
assert.ok(
  !tipos(`<div className="overflow-x-auto">\n<table className="w-full min-w-[560px]" />`).includes(
    "largura-fixa",
  ),
);
// tabela crua sem wrapper é achado; com wrapper, não
assert.ok(tipos(`<table className="w-full" />`).includes("tabela-sem-scroll"));
assert.ok(
  !tipos(`<div className="overflow-x-auto"><table className="w-full" /></div>`).includes(
    "tabela-sem-scroll",
  ),
);
// fonte <12px
assert.ok(tipos(`<span className="text-[10px]" />`).includes("fonte-pequena"));
assert.ok(!tipos(`<span className="text-xs" />`).includes("fonte-pequena"));
// alvo: h-9 no próprio select; ícone h-4 dentro de botão min-h-11 não conta
assert.ok(tipos(`<select className="h-9" />`).includes("alvo-pequeno"));
assert.ok(
  !tipos(`<button className="min-h-11"><svg className="h-4 w-4" /></button>`).includes(
    "alvo-pequeno",
  ),
);
// grid-cols-4 na base
assert.ok(tipos(`<div className="grid grid-cols-4" />`).includes("grid-base"));
assert.ok(!tipos(`<div className="grid grid-cols-2 md:grid-cols-4" />`).includes("grid-base"));

console.log("auditoria-responsiva-estatica: OK");
