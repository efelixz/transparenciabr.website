import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import {
  PLANO_IMPORTACAO_INICIAL,
  executarImportacaoInicial,
  type EstadoImportacaoInicial,
  type ExecutorEtapa,
} from "./orquestrador";
import { anosTseDoCiclo } from "./executivoAutoSync";

/**
 * Item 1 — CLI da importação inicial guiada.
 *
 * Uso (pós-deploy, no servidor com banco):
 *   tsx server/lista50/rodada1/orquestradorCli.ts --plano
 *   tsx server/lista50/rodada1/orquestradorCli.ts --dry-run
 *   tsx server/lista50/rodada1/orquestradorCli.ts --executar --estado=./importacao-inicial.estado.json
 *
 * Sem --executar/--dry-run, só imprime o plano: nada é coletado nem
 * gravado. O estado (retomada segura) só é lido/gravado no caminho
 * informado em --estado. Etapas sem executor programático seguro
 * (migração, presença, gastos — CLIs próprios) ficam `sem_executor`
 * no relatório com o comando equivalente, em vez de fingir sucesso.
 */

function executoresReais(anoTse: number): Partial<Record<string, ExecutorEtapa>> {
  return {
    federal_politicos: async () => {
      const { importFederalPoliticians } = await import("../../postgres/importFederalPoliticians");
      const resumo = (await importFederalPoliticians()) as Record<string, unknown>;
      return { detalhe: JSON.stringify(resumo) };
    },
    executivo_completo: async ({ dryRun }) => {
      const { importExecutiveOffices } = await import("../../postgres/importExecutiveOffices");
      const resumo = await importExecutiveOffices({
        dryRun,
        tseYears: anosTseDoCiclo(new Date().getFullYear()),
        ministros: true,
        exPresidentes: true,
        mesas: true,
        autoridades: true,
      });
      return { detalhe: JSON.stringify(resumo).slice(0, 2000) };
    },
    cargos_em_exercicio: async () => {
      const { syncFederalElectedOffices } = await import("../../postgres/syncFederalElectedOffices");
      const resumo = await syncFederalElectedOffices();
      return { detalhe: JSON.stringify(resumo) };
    },
    legislativo_federal: async () => {
      const { importFederalLegislative } = await import("../../postgres/importFederalLegislative");
      const resumo = (await importFederalLegislative()) as Record<string, unknown>;
      return { detalhe: JSON.stringify(resumo) };
    },
    votos_nominais: async () => {
      const { importFederalVotes } = await import("../../postgres/importFederalVotes");
      const resumo = await importFederalVotes({});
      return { detalhe: JSON.stringify(resumo).slice(0, 2000) };
    },
    tse_bens_doacoes: async ({ dryRun }) => {
      const { importAssets } = await import("../../postgres/importTseAssets");
      const { importDonations } = await import("../../postgres/importTseDonations");
      const bens = await importAssets(anoTse, { dryRun });
      const doacoes = await importDonations(anoTse, { dryRun });
      return { detalhe: JSON.stringify({ bens, doacoes }).slice(0, 2000) };
    },
  };
}

async function main(argv: string[]): Promise<void> {
  const dryRun = argv.includes("--dry-run");
  const executar = argv.includes("--executar");
  const estadoArg = argv.find((a) => a.startsWith("--estado="))?.slice("--estado=".length);
  const anoArg = argv.find((a) => a.startsWith("--ano-tse="))?.slice("--ano-tse=".length);
  const anoTse = anoArg ? Number(anoArg) : anosTseDoCiclo(new Date().getFullYear())[0];

  if (!dryRun && !executar) {
    console.log("Plano de importação inicial (nada executado). Use --dry-run para conferir fontes ou --executar para importar.\n");
    for (const [indice, etapa] of PLANO_IMPORTACAO_INICIAL.entries()) {
      console.log(
        `${indice + 1}. [${etapa.id}] ${etapa.titulo}\n   fonte: ${etapa.fonteOficial}\n   comando: ${etapa.comando}${etapa.suportaDryRun ? "\n   dry-run: suportado" : ""}`,
      );
    }
    return;
  }

  let estadoAnterior: EstadoImportacaoInicial | null = null;
  if (estadoArg && executar) {
    try {
      estadoAnterior = JSON.parse(await readFile(estadoArg, "utf8")) as EstadoImportacaoInicial;
      console.log(`Retomando do estado em ${estadoArg}: concluídas = ${estadoAnterior.concluidas.join(", ") || "(nenhuma)"}`);
    } catch {
      console.log(`Sem estado anterior legível em ${estadoArg}; começando do início.`);
    }
  }

  const relatorio = await executarImportacaoInicial({
    dryRun,
    estadoAnterior,
    executores: executoresReais(anoTse),
  });
  console.log(JSON.stringify(relatorio, null, 2));

  if (estadoArg && executar) {
    await writeFile(estadoArg, JSON.stringify(relatorio.estado, null, 2), "utf8");
    console.log(`Estado de retomada gravado em ${estadoArg}.`);
  }
  if (relatorio.status === "erro") process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((erro) => {
    console.error(erro instanceof Error ? erro.message : erro);
    process.exitCode = 1;
  });
}
