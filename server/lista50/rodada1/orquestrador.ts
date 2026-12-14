import type { ImportCounts } from "../../lista5/rodada4/importReports";

/**
 * Item 1 — importação inicial guiada, com ordem e relatório.
 *
 * Orquestrador sobre os importadores EXISTENTES (não reimplementa
 * coleta): plano ordenado com dependências, dry-run onde o importador
 * suporta, relatório por etapa e retomada segura a partir de um
 * estado serializável (etapa concluída com sucesso não roda de novo;
 * etapa que falhou pode ser retomada; dependente de etapa falha fica
 * bloqueada, não "ok").
 *
 * Sem executor injetado para uma etapa, o resultado é
 * `sem_executor` (lacuna nomeada) — nunca sucesso fingido. O CLI
 * (orquestradorCli.ts) injeta os importadores reais.
 */

export interface EtapaImportacaoInicial {
  id: string;
  titulo: string;
  /** Comando pós-deploy equivalente (scripts já existentes). */
  comando: string;
  dependeDe: string[];
  /** Etapa crítica: falha bloqueia dependentes (todas bloqueiam; crítica também marca o plano como erro). */
  critica: boolean;
  /** Importador aceita dry-run real (coleta sem gravar). */
  suportaDryRun: boolean;
  fonteOficial: string;
}

export const PLANO_IMPORTACAO_INICIAL: EtapaImportacaoInicial[] = [
  {
    id: "migracao_schema",
    titulo: "Migração do schema PostgreSQL",
    comando: "pnpm db:pg:migrate",
    dependeDe: [],
    critica: true,
    suportaDryRun: false,
    fonteOficial: "— (estrutura local)",
  },
  {
    id: "federal_politicos",
    titulo: "Deputados e senadores (Câmara/Senado Dados Abertos)",
    comando: "pnpm db:pg:import:federal",
    dependeDe: ["migracao_schema"],
    critica: true,
    suportaDryRun: false,
    fonteOficial: "Câmara e Senado · Dados Abertos",
  },
  {
    id: "executivo_completo",
    titulo: "Executivo completo (Planalto, TSE, mesas, autoridades)",
    comando: "pnpm db:pg:import:executivo -- --dry-run  # conferir; depois sem --dry-run",
    dependeDe: ["federal_politicos"],
    critica: true,
    suportaDryRun: true,
    fonteOficial: "Planalto, TSE consulta_cand, Câmara, Senado, STF, MPF, BCB",
  },
  {
    id: "cargos_em_exercicio",
    titulo: "Cargos federais em exercício e cobertura (513/81)",
    comando: "pnpm db:pg:sync:elected-offices",
    dependeDe: ["executivo_completo"],
    critica: false,
    suportaDryRun: false,
    fonteOficial: "Câmara e Senado · Dados Abertos",
  },
  {
    id: "legislativo_federal",
    titulo: "Matérias legislativas federais",
    comando: "pnpm db:pg:import:legislative",
    dependeDe: ["federal_politicos"],
    critica: false,
    suportaDryRun: false,
    fonteOficial: "Câmara e Senado · Dados Abertos",
  },
  {
    id: "votos_nominais",
    titulo: "Votações nominais federais",
    comando: "pnpm db:pg:import:votes",
    dependeDe: ["legislativo_federal"],
    critica: false,
    suportaDryRun: false,
    fonteOficial: "Câmara e Senado · Dados Abertos",
  },
  {
    id: "tse_bens_doacoes",
    titulo: "Bens e doações TSE (só com vínculo SQ_CANDIDATO — itens 6/7)",
    comando:
      "pnpm db:pg:import:tse:assets:2026 && pnpm db:pg:import:tse:donations:2026  # ano do ciclo; conferir --dry-run antes",
    dependeDe: ["executivo_completo"],
    critica: false,
    suportaDryRun: true,
    fonteOficial: "TSE · bens declarados e receitas de campanha",
  },
  {
    id: "presenca_oficial",
    titulo: "Atividade/presença oficial da Câmara (sem inferir falta — item 8)",
    comando: "pnpm db:pg:import:camara-activity",
    dependeDe: ["federal_politicos"],
    critica: false,
    suportaDryRun: false,
    fonteOficial: "Câmara · arquivos oficiais de presença/eventos",
  },
  {
    id: "gastos_publicos",
    titulo: "Gastos com dinheiro público por pessoa (categorias separadas — item 9)",
    comando: "pnpm db:pg:import:gastos-publicos",
    dependeDe: ["executivo_completo"],
    critica: false,
    suportaDryRun: false,
    fonteOficial: "Portal da Transparência (CGU) · CPGF e viagens",
  },
];

export type StatusEtapa =
  | "ok"
  | "erro"
  | "bloqueada_dependencia"
  | "pulada_dry_run"
  | "pulada_ja_concluida"
  | "sem_executor";

export interface RelatorioEtapa {
  id: string;
  titulo: string;
  comando: string;
  status: StatusEtapa;
  dryRun: boolean;
  duracaoMs: number | null;
  contagens: ImportCounts | null;
  detalhe: string | null;
  erro: string | null;
}

export interface EstadoImportacaoInicial {
  /** IDs concluídos com sucesso em execuções anteriores (retomada). */
  concluidas: string[];
  atualizadoEm: string;
}

export interface RelatorioImportacaoInicial {
  dryRun: boolean;
  iniciadoEm: string;
  finalizadoEm: string;
  status: "ok" | "parcial" | "erro";
  etapas: RelatorioEtapa[];
  /** Estado para a próxima retomada (só sucesso real entra; dry-run não conclui etapa). */
  estado: EstadoImportacaoInicial;
}

export type ExecutorEtapa = (contexto: {
  dryRun: boolean;
}) => Promise<{ contagens?: ImportCounts; detalhe?: string } | void>;

export interface OpcoesOrquestrador {
  dryRun?: boolean;
  estadoAnterior?: EstadoImportacaoInicial | null;
  executores: Partial<Record<string, ExecutorEtapa>>;
  plano?: EtapaImportacaoInicial[];
  agora?: () => Date;
}

/** Valida ordem/dependências do plano (dependência sempre antes do dependente). */
export function validarPlano(plano: EtapaImportacaoInicial[]): string[] {
  const problemas: string[] = [];
  const vistos = new Set<string>();
  for (const etapa of plano) {
    if (vistos.has(etapa.id)) problemas.push(`etapa duplicada: ${etapa.id}`);
    for (const dependencia of etapa.dependeDe) {
      if (!vistos.has(dependencia)) {
        problemas.push(`${etapa.id} depende de ${dependencia}, que não vem antes no plano`);
      }
    }
    vistos.add(etapa.id);
  }
  return problemas;
}

export async function executarImportacaoInicial(
  opcoes: OpcoesOrquestrador,
): Promise<RelatorioImportacaoInicial> {
  const plano = opcoes.plano ?? PLANO_IMPORTACAO_INICIAL;
  const problemas = validarPlano(plano);
  if (problemas.length) {
    throw new Error(`Plano de importação inicial inválido: ${problemas.join("; ")}`);
  }
  const dryRun = Boolean(opcoes.dryRun);
  const agora = opcoes.agora ?? (() => new Date());
  const iniciadoEm = agora().toISOString();
  const concluidas = new Set(opcoes.estadoAnterior?.concluidas ?? []);
  const statusPorEtapa = new Map<string, StatusEtapa>();
  const etapas: RelatorioEtapa[] = [];

  for (const etapa of plano) {
    const base = { id: etapa.id, titulo: etapa.titulo, comando: etapa.comando, dryRun };
    const registrar = (relatorio: RelatorioEtapa) => {
      etapas.push(relatorio);
      statusPorEtapa.set(etapa.id, relatorio.status);
    };

    if (!dryRun && concluidas.has(etapa.id)) {
      registrar({
        ...base, status: "pulada_ja_concluida", duracaoMs: null,
        contagens: null, detalhe: "Concluída em execução anterior; retomada segura não repete a etapa.", erro: null,
      });
      continue;
    }
    const dependenciaFalhou = etapa.dependeDe.some((dep) => {
      const status = statusPorEtapa.get(dep);
      // Em dry-run, dependência pulada não bloqueia a conferência das demais.
      return dryRun
        ? status === "erro" || status === "bloqueada_dependencia"
        : status !== "ok" && status !== "pulada_ja_concluida";
    });
    if (dependenciaFalhou) {
      registrar({
        ...base, status: "bloqueada_dependencia", duracaoMs: null,
        contagens: null,
        detalhe: `Dependência não concluída (${etapa.dependeDe.join(", ")}); etapa não executada.`,
        erro: null,
      });
      continue;
    }
    if (dryRun && !etapa.suportaDryRun) {
      registrar({
        ...base, status: "pulada_dry_run", duracaoMs: null,
        contagens: null,
        detalhe: "Importador sem dry-run: etapa apenas listada na conferência, nada foi coletado nem gravado.",
        erro: null,
      });
      continue;
    }
    const executor = opcoes.executores[etapa.id];
    if (!executor) {
      registrar({
        ...base, status: "sem_executor", duracaoMs: null,
        contagens: null,
        detalhe: "Nenhum executor injetado para esta etapa; rode o comando pós-deploy ou injete o importador existente.",
        erro: null,
      });
      continue;
    }
    const inicio = Date.now();
    try {
      const resultado = await executor({ dryRun });
      registrar({
        ...base, status: "ok", duracaoMs: Date.now() - inicio,
        contagens: resultado?.contagens ?? null,
        detalhe: resultado?.detalhe ?? null, erro: null,
      });
      if (!dryRun) concluidas.add(etapa.id);
    } catch (erro) {
      registrar({
        ...base, status: "erro", duracaoMs: Date.now() - inicio,
        contagens: null, detalhe: null,
        erro: erro instanceof Error ? erro.message : String(erro),
      });
    }
  }

  const criticaFalhou = plano.some(
    (etapa) =>
      etapa.critica &&
      ["erro", "bloqueada_dependencia", "sem_executor"].includes(
        statusPorEtapa.get(etapa.id) ?? "",
      ),
  );
  const algumaFalha = etapas.some((e) =>
    ["erro", "bloqueada_dependencia", "sem_executor"].includes(e.status),
  );
  return {
    dryRun,
    iniciadoEm,
    finalizadoEm: agora().toISOString(),
    status: criticaFalhou ? "erro" : algumaFalha ? "parcial" : "ok",
    etapas,
    estado: { concluidas: [...concluidas], atualizadoEm: agora().toISOString() },
  };
}
