import { safeHref } from "@shared/safe-url";
import { useState } from "react";
import {
  ALVO, FOCO, avisosLocais, criarAssinaturaLocal, fonteValida, gerarCsvLocal,
  type AssinaturaLocal, type Fonte,
} from "./comum";

/**
 * Lista 4, Rodada 4 (itens 16–20) — componentes do cidadão no comando.
 * Acessibilidade nos próprios componentes: landmarks/rótulos, foco visível,
 * alvo ≥44px, tabela com caption e scope, lacuna anunciada como lacuna.
 */

// --- 16. Comparação de cidades (mesma régua, sem vencedora) ---
export type LinhaCidade = {
  municipio: string; uf: string; periodo: string;
  valor: number | null; lacuna: string | null; fonte: Fonte | null;
};

export function ComparacaoCidades({
  definicao, unidade, status, motivosNaoComparavel, linhas,
}: {
  definicao: string;
  unidade: string;
  status: "comparavel" | "nao-comparavel" | "recusada";
  motivosNaoComparavel?: string[];
  linhas: LinhaCidade[];
}) {
  if (status === "recusada") {
    return (
      <section aria-labelledby="comp-titulo">
        <h2 id="comp-titulo">Comparação de cidades</h2>
        <p role="alert">Comparação recusada: as cidades não estão na mesma régua (indicador, definição ou unidade divergentes).</p>
      </section>
    );
  }
  return (
    <section aria-labelledby="comp-titulo">
      <h2 id="comp-titulo">Comparação de cidades</h2>
      <p>{definicao} — unidade: {unidade}. Não há vencedora: valor maior ou menor não significa, por si só, melhor ou pior gestão.</p>
      {status === "nao-comparavel" && (
        <p role="alert">
          Não-comparável: {(motivosNaoComparavel ?? []).join("; ")}. Valores lado a lado, sem diferença calculada.
        </p>
      )}
      <div className="overflow-x-auto"><table className="min-w-[520px]">
        <caption>{definicao} ({unidade}) por cidade e período, com a fonte de cada linha</caption>
        <thead>
          <tr><th scope="col">Cidade</th><th scope="col">Período</th><th scope="col">Valor</th><th scope="col">Fonte</th></tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={`${l.municipio}-${l.uf}`}>
              <th scope="row">{l.municipio}/{l.uf}</th>
              <td>{l.periodo}</td>
              <td>{l.valor === null ? <span>sem dado na fonte (lacuna, não é zero){l.lacuna ? ` — ${l.lacuna}` : ""}</span> : l.valor.toLocaleString("pt-BR")}</td>
              <td>{l.fonte ? <a className={FOCO} href={safeHref(l.fonte.url)}>{l.fonte.nome}</a> : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </section>
  );
}

// --- 17. Alertas de contrato novo (opt-in local, sem envio externo) ---
export function AlertasContrato({
  ibge, municipio, contratos,
}: {
  ibge: string;
  municipio: string;
  contratos: Array<{ contratoId: string; ibge: string; titulo: string; fonteUrl: string }>;
}) {
  const [marcou, setMarcou] = useState(false);
  const [assinatura, setAssinatura] = useState<AssinaturaLocal | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const avisos = avisosLocais(assinatura, contratos, []);

  const ativar = () => {
    const r = criarAssinaturaLocal({ ibge, municipio, canal: "local", marcouOptIn: marcou, agoraIso: new Date().toISOString() });
    if (r.ok) { setAssinatura(r.valor); setErro(null); } else setErro(r.erro);
  };
  const descadastrar = () => {
    // Sem reativação silenciosa: voltar exige marcar o opt-in de novo.
    setAssinatura((a) => (a ? { ...a, status: "cancelada", canceladaEm: new Date().toISOString() } : a));
    setMarcou(false);
  };

  return (
    <section aria-labelledby="alertas-titulo">
      <h2 id="alertas-titulo">Alertas de contrato novo em {municipio}</h2>
      <p>Os avisos ficam só neste aparelho, nesta página. Nenhum e-mail, push ou mensagem é enviado.</p>
      {assinatura?.status !== "ativa" ? (
        <>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={marcou} onChange={(e) => setMarcou(e.target.checked)} className={`${ALVO} ${FOCO}`} />
            <span>Quero ver avisos locais de contratos novos de {municipio} neste aparelho.</span>
          </label>
          <button type="button" onClick={ativar} className={`${ALVO} ${FOCO}`}>Ativar alertas locais</button>
          {erro && <p role="alert">{erro}</p>}
        </>
      ) : (
        <>
          <p role="status">Alertas locais ativos para {municipio}.</p>
          <button type="button" onClick={descadastrar} className={`${ALVO} ${FOCO}`}>Descadastrar</button>
          {avisos.length === 0 ? (
            <p>Nenhum contrato novo na fonte oficial desde a ativação (lacuna não é zero contrato garantido).</p>
          ) : (
            <ul>
              {avisos.map((a) => (
                <li key={a.contratoId}>
                  {a.titulo} — <a className={FOCO} href={safeHref(a.fonteUrl)}>fonte oficial</a>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

// --- 18. Exportar ficha (CSV / imprimir-PDF) com fonte e data ---
export function ExportarFicha({
  titulo, colunas, linhas, fonte,
}: {
  titulo: string;
  colunas: string[];
  linhas: Array<Array<string | number | null>>;
  fonte: Fonte | null;
}) {
  const [erro, setErro] = useState<string | null>(null);
  if (!fonteValida(fonte)) {
    return (
      <section aria-labelledby="export-titulo">
        <h2 id="export-titulo">Exportar ficha</h2>
        <p role="alert">Exportação indisponível: esta ficha ainda não tem fonte oficial identificada com data de coleta.</p>
      </section>
    );
  }
  const baixarCsv = () => {
    try {
      const csv = gerarCsvLocal({ titulo, colunas, linhas, fonte: fonte! });
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "ficha.csv";
      a.click();
      URL.revokeObjectURL(url);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "exportação recusada");
    }
  };
  return (
    <section aria-labelledby="export-titulo">
      <h2 id="export-titulo">Exportar ficha</h2>
      <p>Fonte: {fonte!.nome} · Data de coleta: {fonte!.coletadoEm}. O rodapé com fonte e data vai dentro do arquivo.</p>
      <button type="button" onClick={baixarCsv} className={`${ALVO} ${FOCO}`}>Baixar CSV</button>{" "}
      <button type="button" onClick={() => window.print()} className={`${ALVO} ${FOCO}`}>Imprimir / salvar PDF</button>
      {erro && <p role="alert">{erro}</p>}
    </section>
  );
}

// --- 19. Escala de fonte / texto grande ---
export function EscalaFonte() {
  const [escala, setEscala] = useState(100);
  const aplicar = (valor: number) => {
    setEscala(valor);
    // Percentual na raiz respeita rem do layout e a preferência do navegador.
    document.documentElement.style.fontSize = `${valor}%`;
  };
  return (
    <div role="group" aria-label="Tamanho do texto">
      {[100, 125, 150].map((valor) => (
        <button
          key={valor}
          type="button"
          aria-pressed={escala === valor}
          onClick={() => aplicar(valor)}
          className={`${ALVO} ${FOCO}`}
        >
          Texto {valor}%
        </button>
      ))}
    </div>
  );
}

export function RelatorioAcessibilidade({
  achados,
}: {
  achados: Array<{ arquivo: string; regra: string; severidade: string; detalhe: string; ocorrencias: number }>;
}) {
  return (
    <section aria-labelledby="a11y-titulo">
      <h2 id="a11y-titulo">Auditoria de acessibilidade (estática)</h2>
      <p>
        Auditoria automática do código, com severidade. Não é promessa de conformidade total:
        ainda falta teste com leitor de tela real e com pessoas.
      </p>
      {achados.length === 0 ? (
        <p>Nenhum achado nesta auditoria estática.</p>
      ) : (
        <ul>
          {achados.map((a, i) => (
            <li key={i}>
              <strong>[{a.severidade}]</strong> {a.arquivo} — {a.detalhe} ({a.ocorrencias}×)
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// --- 20. Offline honesto + orçamento medido ---
export function PaginaOffline() {
  return (
    <main>
      <h1>Você está sem conexão</h1>
      <p>
        O TransparênciaBR não guarda os dados políticos e econômicos no seu aparelho: eles vêm de
        fontes oficiais e precisam estar atualizados, então sem internet não mostramos número
        velho como se fosse atual.
      </p>
      <button type="button" onClick={() => window.location.reload()} className={`${ALVO} ${FOCO}`}>
        Tentar de novo
      </button>
    </main>
  );
}

export function OrcamentoBundle({
  totalGzipBytes, orcamentoGzipBytes, excedentes,
}: {
  totalGzipBytes: number | null;
  orcamentoGzipBytes: number;
  excedentes: string[];
}) {
  return (
    <section aria-labelledby="perf-titulo">
      <h2 id="perf-titulo">Desempenho (medido no build)</h2>
      {totalGzipBytes === null ? (
        <p>Bundle ainda não medido nesta página (lacuna, não zero).</p>
      ) : (
        <p>
          Carga inicial: {(totalGzipBytes / 1000).toFixed(1)} KB gzip de um orçamento de{" "}
          {(orcamentoGzipBytes / 1000).toFixed(0)} KB.
        </p>
      )}
      {excedentes.length > 0 && (
        <ul>
          {excedentes.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
