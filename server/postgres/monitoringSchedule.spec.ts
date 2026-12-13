// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  countsFromMonitoringSnapshot,
  resolveMonitoringScheduleConfig,
} from "./monitoringSchedule";

describe("monitoramento: agendamento da coleta p/ fila editorial", () => {
  it("padrão ligado 07:15/19:15 SP; desligável e com cron configurável", () => {
    expect(resolveMonitoringScheduleConfig({})).toEqual({
      enabled: true,
      cronExpression: "15 7,19 * * *",
      timezone: "America/Sao_Paulo",
    });
    expect(resolveMonitoringScheduleConfig({ MONITORING_ENABLED: "false" }).enabled).toBe(false);
    expect(
      resolveMonitoringScheduleConfig({ MONITORING_CRON: "0 6 * * *" }).cronExpression,
    ).toBe("0 6 * * *");
    expect(
      resolveMonitoringScheduleConfig({ MONITORING_CRON: "lixo" }).cronExpression,
    ).toBe("15 7,19 * * *");
  });

  it("contagens honestas: coletado = lido/gravado na fila; inserido não é inventado", () => {
    expect(countsFromMonitoringSnapshot(17)).toEqual({
      rowsRead: 17,
      rowsInserted: 0,
      rowsUpdated: 17,
      rowsRejected: 0,
    });
    expect(countsFromMonitoringSnapshot(0).rowsRead).toBe(0);
    expect(countsFromMonitoringSnapshot(Number.NaN).rowsRead).toBe(0);
  });
});
