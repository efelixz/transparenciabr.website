import { useState } from "react";
import { safeHref } from "@shared/safe-url";

/**
 * Lista 50, Rodada 5 (itens 41–50) — componentes do cidadão.
 * Cliente não importa código de servidor: os tipos espelham os contratos
 * de server/lista50/rodada5/ (mesmo precedente das listas anteriores).
 * Acessibilidade nos próprios componentes: landmarks/rótulos, tabela com
 * caption+scope, foco visível, alvo ≥44px, lacuna anunciada como lacuna.
 */

const FOCO =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";
const ALVO = "inline-flex min-h-11 items-center";

// --- 41 Cobertura pública atualizada ---
export type ModuloCoberturaUi = {
  modulo: string;
  producao: string;
  codigoLocal: string;
  lacuna: string;
};

export function CoberturaAtualizada({
  atualizadoEm,
  idadeDias,
  vencido,
  modulos,
}: {
  atualizadoEm: string;
  idadeDias: number | null;
  vencido: boolean;
  modulos: ModuloCoberturaUi[];
}) {
  return (
    <section aria-labelledby="cobertura-titulo">
      <h2 id="cobertura-titulo">Status de cobertura</h2>
      <p>
        Inventário verificado em {atualizadoEm}
        {idadeDias !== null ? ` (há ${idadeDias} dia(s))` : ""}.{" "}
        <strong>Código local não é cobertura</strong>: só conta o que foi
        publicado, importado da fonte oficial e verificado na rota pública.
        Não exibimos percentual de cobertura porque não há denominador
        honesto para essa conta.
      </p>
      {vencido && (
        <p role="alert">
          Inventário vencido: a última verificação no site público está velha
          e precisa ser refeita antes de este quadro ser apresentado como
          atual.
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="min-w-[560px]">
          <caption>
            Cobertura por módulo: site público verificado, código local ainda
            não publicado e lacuna
          </caption>
          <thead>
            <tr>
              <th scope="col">Módulo</th>
              <th scope="col">No site público (verificado)</th>
              <th scope="col">Código local, não publicado</th>
              <th scope="col">Lacuna</th>
            </tr>
          </thead>
          <tbody>
            {modulos.map((m) => (
              <tr key={m.modulo}>
                <th scope="row">{m.modulo}</th>
                <td>{m.producao}</td>
                <td>{m.codigoLocal}</td>
                <td>{m.lacuna}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// --- 42 Como trabalhamos (completo, contato sem inventar) ---
export function ComoTrabalhamosCompleto() {
  return (
    <section aria-labelledby="metodologia-titulo">
      <h2 id="metodologia-titulo">Como trabalhamos</h2>
      <ul>
        <li>
          <strong>Fato</strong> vem de fonte oficial pública, com fonte, data
          e limitações. <strong>Notícia de imprensa</strong> é camada
          separada e rotulada, nunca somada ao valor oficial.
        </li>
        <li>
          <strong>Dado ausente não é zero.</strong> Zero só aparece quando a
          coleta respondeu e o resultado é zero de verdade; o estado de cada
          módulo está na página de cobertura.
        </li>
        <li>
          <strong>Monitoramento não é acusação</strong> e investigação não é
          condenação: vale a presunção de inocência até decisão judicial.
        </li>
        <li>
          <strong>Gate editorial:</strong> nada publica sem revisão
          registrada; dossiê só sai do monitoramento com documento primário,
          vínculo pessoa–documento, contraditório e segunda revisão.
        </li>
        <li>
          O score separa completude da coleta de confirmação dos dados, sem
          somar as duas coisas numa nota só.
        </li>
      </ul>
      <p>
        Encontrou dado errado? Veja{" "}
        <a className={`${ALVO} ${FOCO}`} href="/correcao">
          correção e contestação
        </a>
        . O canal de contato publicado é o e-mail que consta nos{" "}
        <a className={`${ALVO} ${FOCO}`} href="/termos">
          Termos de uso
        </a>
        ; não publicamos telefone nem endereço postal porque esses canais não
        estão confirmados no site.
      </p>
    </section>
  );
}

// --- 43+44 Moderação: só agregado público ---
export function ResumoModeracaoPublico({
  correcoes,
  zeladoria,
}: {
  correcoes: { total: number; porStatus: Record<string, number> } | null;
  zeladoria: { totalReportes: number; porStatus: Record<string, number> } | null;
}) {
  if (!correcoes && !zeladoria) {
    return (
      <section aria-labelledby="moderacao-titulo">
        <h2 id="moderacao-titulo">Filas de moderação</h2>
        <p role="status">
          Resumo público ainda sem fonte ligada (lacuna nomeada, não é zero):
          as filas existem com moderação, mas o agregado ainda não é
          publicado nesta página.
        </p>
      </section>
    );
  }
  const linha = (rotulo: string, total: number, porStatus: Record<string, number>) => (
    <li key={rotulo}>
      {rotulo}: {total} no total
      {Object.entries(porStatus).length > 0
        ? ` (${Object.entries(porStatus)
            .map(([s, n]) => `${s}: ${n}`)
            .join(", ")})`
        : ""}
    </li>
  );
  return (
    <section aria-labelledby="moderacao-titulo">
      <h2 id="moderacao-titulo">Filas de moderação</h2>
      <p>
        Contagens agregadas apenas. Pedidos individuais, provas, fotos e
        dados de quem reportou nunca são públicos; todo pedido nasce
        pendente e só muda por decisão de revisor registrada.
      </p>
      <ul>
        {correcoes && linha("Correções cidadãs", correcoes.total, correcoes.porStatus)}
        {zeladoria && linha("Zeladoria", zeladoria.totalReportes, zeladoria.porStatus)}
      </ul>
    </section>
  );
}

// --- 45 Alertas locais (opt-in, sem envio externo) ---
export type AvisoLocalUi = {
  chave: string;
  titulo: string;
  corpo: string;
  fonteUrl: string;
  status: "pendente-local" | "lido-local";
};

export function AlertasLocaisFila({
  avisos,
  onMarcarLido,
}: {
  avisos: AvisoLocalUi[];
  onMarcarLido?: (chave: string) => void;
}) {
  const [lidos, setLidos] = useState<Set<string>>(new Set());
  const pendentes = avisos.filter(
    (a) => a.status === "pendente-local" && !lidos.has(a.chave),
  );
  return (
    <section aria-labelledby="alertas-titulo">
      <h2 id="alertas-titulo">Alertas locais</h2>
      <p>
        Avisos guardados só neste aparelho, a partir do seu opt-in. Nenhum
        e-mail, push ou WhatsApp é enviado — esse canal não existe.
      </p>
      {pendentes.length === 0 ? (
        <p role="status">Nenhum aviso local pendente.</p>
      ) : (
        <ul>
          {pendentes.map((a) => (
            <li key={a.chave}>
              <strong>{a.titulo}</strong> — {a.corpo}{" "}
              <a className={`${ALVO} ${FOCO}`} href={safeHref(a.fonteUrl)}>
                fonte oficial
              </a>{" "}
              <button
                type="button"
                className={`min-h-11 ${FOCO}`}
                onClick={() => {
                  setLidos((atual) => new Set(atual).add(a.chave));
                  onMarcarLido?.(a.chave);
                }}
              >
                Marcar como lido
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// --- 46 Exportação ligada (CSV/PDF com fonte+data no arquivo) ---
export function ExportarFichaLigada({
  tipo,
  id,
  fonteNome,
}: {
  tipo: "politico" | "municipio" | "contrato" | "votacao";
  id: string;
  /** Sem fonte identificada, export não é oferecido (lacuna, não arquivo). */
  fonteNome: string | null;
}) {
  if (!fonteNome) {
    return (
      <p role="status">
        Exportação indisponível: esta ficha ainda não tem fonte oficial
        ligada para exportar com fonte e data de coleta (lacuna nomeada).
      </p>
    );
  }
  const base = `/api/lista50/rodada5/exportar/${tipo}/${encodeURIComponent(id)}`;
  return (
    <p>
      Exportar com fonte ({fonteNome}) e data de coleta no rodapé do arquivo:{" "}
      <a className={`${ALVO} ${FOCO}`} href={`${base}.csv`} download>
        CSV
      </a>{" "}
      ·{" "}
      <a className={`${ALVO} ${FOCO}`} href={`${base}.html`}>
        HTML imprimível (salvar como PDF)
      </a>
      . Célula vazia significa sem dado na fonte, nunca zero.
    </p>
  );
}

// --- 47+48 Auditorias com limite declarado ---
export function MatrizResponsivaUi({
  linhas,
}: {
  linhas: Array<{ largura: number; achados: number; estado: string }>;
}) {
  return (
    <section aria-labelledby="responsivo-titulo">
      <h2 id="responsivo-titulo">Matriz responsiva (estática)</h2>
      <div className="overflow-x-auto">
        <table className="min-w-[420px]">
          <caption>
            Achados da auditoria estática por largura; sem achado estático não
            é verificação visual
          </caption>
          <thead>
            <tr>
              <th scope="col">Largura (px)</th>
              <th scope="col">Achados estáticos</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.largura}>
                <th scope="row">{l.largura}</th>
                <td>{l.achados}</td>
                <td>
                  {l.estado === "com-achados"
                    ? "com achados a confirmar visualmente"
                    : "sem achado estático (não verificado visualmente)"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Limites: matriz estática não renderiza; acessibilidade estática não
        substitui teste com leitor de tela real. Conformidade WCAG e
        responsivo visual só são declarados após teste com navegador e
        leitor de tela.
      </p>
    </section>
  );
}

// --- 49 Orçamento de desempenho ---
export function OrcamentoDesempenhoUi({
  medidoEm,
  cargaInicialGzipBytes,
  tetoGzipBytes,
  dentroDoOrcamento,
  excedentes,
}: {
  medidoEm: string;
  cargaInicialGzipBytes: number;
  tetoGzipBytes: number;
  dentroDoOrcamento: boolean;
  excedentes: string[];
}) {
  return (
    <section aria-labelledby="desempenho-titulo">
      <h2 id="desempenho-titulo">Orçamento de desempenho</h2>
      <p>
        Carga inicial medida em {medidoEm}:{" "}
        {cargaInicialGzipBytes.toLocaleString("pt-BR")} bytes gzip de{" "}
        {tetoGzipBytes.toLocaleString("pt-BR")} do orçamento —{" "}
        {dentroDoOrcamento ? "dentro do orçamento" : "fora do orçamento"}.
      </p>
      {!dentroDoOrcamento && (
        <div role="alert">
          <p>Excedentes que travam o build:</p>
          <ul>
            {excedentes.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
