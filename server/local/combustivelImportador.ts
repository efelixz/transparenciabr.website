/**
 * Importador agendável dos CSVs da ANP (SHPC, últimas 4 semanas).
 *
 * Fluxo por arquivo: baixar (GET; HEAD no gov.br responde 403 — verificado em
 * 2026-12-12) -> hash SHA-256 do bruto p/ auditoria -> parseAnpCsv ->
 * agregarAnpPorMunicipio -> casamento município->IBGE por UF -> upsert do
 * agregado -> registro de auditoria com descartadas e não casados.
 * Nunca baixar no caminho de uma requisição: isto roda no worker/CLI.
 *
 * Histórico anterior à janela de 4 semanas vem dos arquivos mensais da página
 * da SHPC, cujos nomes mudam por era; descobrir/baixar histórico é passo
 * separado (docs/ANP_COMBUSTIVEL.md), não assumido aqui.
 */
import { createHash } from "node:crypto";
import { parsePublicHttpsUrl, readArrayBufferCapped } from "../security/safeUrl";
import { officialRequest } from "../postgres/officialRequest";
import { pathToFileURL } from "node:url";
import cron from "node-cron";
import { ANP_SHPC_FONTE, agregarAnpPorMunicipio, parseAnpCsv } from "./anpPrecos";
import {
  buscarMunicipiosIbge,
  casarMunicipiosAnp,
  type MunicipioIbge,
} from "./combustivelCasamento";
import {
  criarRepositorioCombustivelPg,
  type RegistroImportacaoAnp,
  type RepositorioCombustivel,
} from "./combustivelRepositorio";
import { closePgPool } from "../postgres/client";
import type { ImportCounts } from "../lista5/rodada4/importReports";

/** UA honesto; o gov.br aceitou GET com ele (206 em range, 2026-12-12). */
export const ANP_USER_AGENT = "TransparenciaBR/1.0 (+https://transparenciabr.website)";

export const ANP_ARQUIVOS_ULTIMAS_4_SEMANAS: string[] = [
  ANP_SHPC_FONTE.ultimasQuatroSemanas.gasolinaEtanol,
  ANP_SHPC_FONTE.ultimasQuatroSemanas.dieselGnv,
  ANP_SHPC_FONTE.ultimasQuatroSemanas.glp,
];

export type RelatorioArquivoAnp = RegistroImportacaoAnp & { gravados: number };

export type DependenciasImportadorAnp = {
  repositorio?: RepositorioCombustivel;
  fetchFn?: typeof fetch;
  /** Injetável p/ teste; padrão: IBGE Localidades por UF, com cache por execução. */
  buscarMunicipios?: (uf: string) => Promise<MunicipioIbge[]>;
  timeoutMs?: number;
};

export async function baixarCsvAnp(
  url: string,
  options: { fetchFn?: typeof fetch; timeoutMs?: number } = {},
): Promise<{ texto: string; bytes: number; sha256: string }> {
  parsePublicHttpsUrl(url);
  const init = {
    headers: { "user-agent": ANP_USER_AGENT, accept: "text/csv" },
    signal: AbortSignal.timeout(options.timeoutMs ?? 120_000),
  };
  // Sem fetch injetado (produção): redirect validado como https público.
  const response = options.fetchFn
    ? await options.fetchFn(url, init)
    : await officialRequest(url, init, { attempts: 1, maxBytes: 256 * 1024 * 1024 });
  if (!response.ok) throw new Error(`ANP não respondeu ao arquivo (HTTP ${response.status}): ${url}`);
  const buffer = Buffer.from(await readArrayBufferCapped(response, 256 * 1024 * 1024));
  return {
    texto: buffer.toString("utf8"),
    bytes: buffer.byteLength,
    sha256: createHash("sha256").update(buffer).digest("hex"),
  };
}

/**
 * Importa um arquivo CSV da ANP. Erro de download/parse/IBGE/banco vira
 * relatório com status "erro" (e registro de auditoria, se o banco responder),
 * sem derrubar os outros arquivos da rodada.
 */
export async function importarArquivoAnp(
  url: string,
  deps: DependenciasImportadorAnp = {},
): Promise<RelatorioArquivoAnp> {
  const repositorio = deps.repositorio || criarRepositorioCombustivelPg();
  const buscarMunicipios =
    deps.buscarMunicipios || ((uf: string) => buscarMunicipiosIbge(uf, { fetchFn: deps.fetchFn }));
  const relatorio: RelatorioArquivoAnp = {
    arquivoUrl: url,
    sha256: null,
    bytes: null,
    linhasLidas: null,
    linhasDescartadas: null,
    agregados: null,
    agregadosCasados: null,
    naoCasados: [],
    status: "erro",
    erro: null,
    gravados: 0,
  };
  try {
    await repositorio.garantirSchema();
    const arquivo = await baixarCsvAnp(url, { fetchFn: deps.fetchFn, timeoutMs: deps.timeoutMs });
    relatorio.sha256 = arquivo.sha256;
    relatorio.bytes = arquivo.bytes;

    const { linhas, descartadas } = parseAnpCsv(arquivo.texto);
    relatorio.linhasLidas = linhas.length + descartadas;
    relatorio.linhasDescartadas = descartadas;

    const agregados = agregarAnpPorMunicipio(linhas);
    relatorio.agregados = agregados.length;

    const ufs = [...new Set(agregados.map((item) => item.uf))].sort();
    const municipiosPorUf = new Map<string, MunicipioIbge[]>();
    for (const uf of ufs) municipiosPorUf.set(uf, await buscarMunicipios(uf));

    const aliases = await repositorio.listarAliases();
    const { casados, naoCasados } = casarMunicipiosAnp(agregados, municipiosPorUf, aliases);
    relatorio.agregadosCasados = casados.length;
    relatorio.naoCasados = naoCasados;

    relatorio.gravados = await repositorio.gravarAgregados(casados, url);
    relatorio.status = naoCasados.length || descartadas ? "parcial" : "ok";
  } catch (error) {
    relatorio.status = "erro";
    relatorio.erro = error instanceof Error ? error.message : String(error);
  }
  try {
    await repositorio.registrarImportacao(relatorio);
  } catch (error) {
    // Auditoria falhar não apaga o resultado da importação, mas fica visível.
    console.error("[anp] falha ao registrar auditoria da importação:", error instanceof Error ? error.message : error);
    if (relatorio.status !== "erro") {
      relatorio.status = "parcial";
      relatorio.erro = `Importou, mas a auditoria não gravou: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
  return relatorio;
}

/** Rodada completa: os 3 arquivos das últimas 4 semanas, em sequência. */
export async function importarUltimasQuatroSemanasAnp(
  deps: DependenciasImportadorAnp & { arquivos?: string[] } = {},
): Promise<{ status: "ok" | "parcial" | "erro"; arquivos: RelatorioArquivoAnp[] }> {
  const arquivos: RelatorioArquivoAnp[] = [];
  for (const url of deps.arquivos || ANP_ARQUIVOS_ULTIMAS_4_SEMANAS) {
    arquivos.push(await importarArquivoAnp(url, deps));
  }
  const status = arquivos.every((item) => item.status === "ok")
    ? "ok"
    : arquivos.every((item) => item.status === "erro")
      ? "erro"
      : "parcial";
  return { status, arquivos };
}

/**
 * Contagens p/ import_reports (admin): linhas lidas dos CSVs, agregados
 * gravados (upsert = atualizadas) e rejeitadas = linhas descartadas no
 * parse + municípios não casados + arquivos que falharam por inteiro.
 * Contagem desconhecida (arquivo que nem baixou) fica fora, sem estimar.
 */
export function countsFromAnpRodada(rodada: {
  arquivos: RelatorioArquivoAnp[];
}): ImportCounts {
  const sum = (pick: (a: RelatorioArquivoAnp) => number | null) =>
    rodada.arquivos.reduce((acc, a) => acc + (pick(a) ?? 0), 0);
  return {
    rowsRead: sum((a) => a.linhasLidas),
    rowsInserted: 0,
    rowsUpdated: sum((a) => a.gravados),
    rowsRejected:
      sum((a) => a.linhasDescartadas) +
      rodada.arquivos.reduce((acc, a) => acc + a.naoCasados.length, 0) +
      rodada.arquivos.filter((a) => a.status === "erro").length,
  };
}

/* ------------------------------------------------------------- agendamento */

export type ConfigAgendamentoAnp = { enabled: boolean; cronExpression: string; timezone: string };

/**
 * Padrão operacional (hipótese de operação, não fato da ANP): terça 06:30
 * America/Sao_Paulo, depois da atualização semanal da janela de 4 semanas.
 * Como a janela cobre 4 semanas, uma rodada perdida não perde dado — a
 * seguinte reimporta as mesmas semanas por upsert.
 */
export const DEFAULT_ANP_IMPORT_CRON = "30 6 * * 2";

export function resolveConfigAgendamentoAnp(env: NodeJS.ProcessEnv = process.env): ConfigAgendamentoAnp {
  const candidato = (env.ANP_IMPORT_CRON || DEFAULT_ANP_IMPORT_CRON).trim();
  return {
    enabled: (env.ANP_IMPORT_ENABLED ?? "true") !== "false",
    cronExpression: cron.validate(candidato) ? candidato : DEFAULT_ANP_IMPORT_CRON,
    timezone: (env.ANP_IMPORT_TIMEZONE || "America/Sao_Paulo").trim() || "America/Sao_Paulo",
  };
}

/**
 * Agenda a importação semanal. Ligado em server/worker.ts com trava
 * entre processos e relatório em import_reports (ver docs/ATUALIZACAO_DIARIA.md).
 * Rodadas sobrepostas são descartadas (a janela de 4 semanas se recupera).
 */
export function agendarImportacaoCombustivelAnp(
  config: ConfigAgendamentoAnp = resolveConfigAgendamentoAnp(),
  importar: () => Promise<unknown> = () => importarUltimasQuatroSemanasAnp(),
): { stop: () => void } {
  if (!config.enabled) {
    console.log("[anp] importação agendada desabilitada por ANP_IMPORT_ENABLED=false.");
    return { stop: () => {} };
  }
  let stopped = false;
  let running = false;
  const task = cron.schedule(
    config.cronExpression,
    () => {
      if (stopped || running) return;
      running = true;
      void importar()
        .then((relatorio) => console.log("[anp] rodada de importação concluída", JSON.stringify(relatorio).slice(0, 2000)))
        .catch((error) => console.error("[anp] rodada de importação falhou:", error instanceof Error ? error.message : error))
        .finally(() => {
          running = false;
        });
    },
    { timezone: config.timezone },
  );
  console.log("[anp] importação agendada", { cron: config.cronExpression, timezone: config.timezone });
  return {
    stop() {
      stopped = true;
      task.stop();
    },
  };
}

/* --------------------------------------------------------------------- CLI */

// Uso manual: npx tsx server/local/combustivelImportador.ts [url-do-csv]
// Sem argumento importa os 3 arquivos das últimas 4 semanas.
if (process.argv[1]?.endsWith("combustivelImportador.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.argv[2];
  const rodada = url ? importarArquivoAnp(url) : importarUltimasQuatroSemanasAnp();
  rodada
    .then((relatorio) => {
      console.log(JSON.stringify(relatorio, null, 2));
      if (relatorio.status === "erro") process.exitCode = 1;
    })
    .catch((error) => {
      console.error("[anp]", error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closePgPool();
    });
}
