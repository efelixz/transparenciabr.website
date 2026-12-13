// @vitest-environment node
import { describe, expect, it } from "vitest";
import { countsFromStepSummary, resolveAutoSyncConfig } from "./autoSync";

describe("auto-sync: configuração do ciclo diário", () => {
  it("padrões: cron 09h/20h SP, votos 7 dias, PNCP ontem+hoje, nenhum passo desligado", () => {
    const config = resolveAutoSyncConfig({});
    expect(config).toMatchObject({
      enabled: true,
      bootstrapOnEmpty: true,
      cronExpression: "0 9,20 * * *",
      timezone: "America/Sao_Paulo",
      votesDays: 7,
      pncpDaysBack: 1,
      disabledSteps: [],
    });
  });

  it("janelas configuráveis com clamp (valor absurdo não vira janela absurda)", () => {
    const config = resolveAutoSyncConfig({
      AUTO_SYNC_VOTES_DAYS: "14",
      AUTO_SYNC_PNCP_DAYS: "3",
    });
    expect(config.votesDays).toBe(14);
    expect(config.pncpDaysBack).toBe(3);
    expect(resolveAutoSyncConfig({ AUTO_SYNC_VOTES_DAYS: "999" }).votesDays).toBe(31);
    expect(resolveAutoSyncConfig({ AUTO_SYNC_VOTES_DAYS: "0" }).votesDays).toBe(1);
    expect(resolveAutoSyncConfig({ AUTO_SYNC_PNCP_DAYS: "-5" }).pncpDaysBack).toBe(0);
    expect(resolveAutoSyncConfig({ AUTO_SYNC_VOTES_DAYS: "abc" }).votesDays).toBe(7);
  });

  it("passos desligáveis um a um; nome inválido é ignorado, não quebra o ciclo", () => {
    const config = resolveAutoSyncConfig({
      AUTO_SYNC_DISABLED_STEPS: "pncp_contracts, federal_votes ,passo_que_nao_existe",
    });
    expect(config.disabledSteps).toEqual(["pncp_contracts", "federal_votes"]);
  });

  it("cron inválido cai no padrão em vez de derrubar o worker", () => {
    expect(resolveAutoSyncConfig({ AUTO_SYNC_CRON: "não é cron" }).cronExpression).toBe(
      "0 9,20 * * *",
    );
  });
});

describe("auto-sync: contagens do relatório por passo", () => {
  it("economia: série consultada/atualizada/falha viram lida/atualizada/rejeitada", () => {
    expect(
      countsFromStepSummary("economy_indicators", {
        seriesChecked: 12,
        seriesUpdated: 11,
        seriesFailed: 1,
      }),
    ).toEqual({ rowsRead: 12, rowsInserted: 0, rowsUpdated: 11, rowsRejected: 1 });
  });

  it("resumo desconhecido ou ausente zera sem estimar", () => {
    const zero = { rowsRead: 0, rowsInserted: 0, rowsUpdated: 0, rowsRejected: 0 };
    expect(countsFromStepSummary("economy_indicators", null)).toEqual(zero);
    expect(countsFromStepSummary("passo_novo", { qualquer: 5 })).toEqual(zero);
  });
});
