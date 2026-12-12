import { describe, expect, it } from "vitest";
import { formatarCnpj, montarPerfilEmpresa } from "./empresa";

// CNPJ de fixture já usado nos testes do repo (publicData.spec.ts).
const CNPJ = "83074302000131";
const contrato = (extra: Record<string, unknown> = {}) => ({
  orgao: "Órgão A", objeto: "Serviço", valorGlobalCents: 100_000,
  dataPublicacao: "2026-01-10", fonteUrl: "https://pncp.gov.br/app/contratos/x", ...extra,
});

describe("Perfil da empresa contratada", () => {
  it("CNPJ integral formatado (regra existente p/ PJ); inválido lança", () => {
    expect(formatarCnpj(CNPJ)).toBe("83.074.302/0001-31");
    expect(() => formatarCnpj("00000000000000")).toThrow();
    expect(() => formatarCnpj("12345678909")).toThrow(); // CPF não entra
  });

  it("total por órgão; sem valor fora do total, nunca zero", async () => {
    const r = await montarPerfilEmpresa(CNPJ, {
      carregarContratos: async () => ({
        razaoSocial: "Empresa Exemplo",
        contratos: [
          contrato(), contrato({ valorGlobalCents: 50_000 }),
          contrato({ orgao: "Órgão B", valorGlobalCents: null }),
        ],
      }),
    });
    expect(r.dados.totalRecebidoCents).toBe(150_000);
    expect(r.dados.contratosSemValor).toBe(1);
    expect(r.dados.porOrgao[0]).toMatchObject({ orgao: "Órgão A", contratos: 2, totalCents: 150_000 });
    expect(r.lacunas.join(" ")).toMatch(/CEIS\/CNEP/); // sanção não consultada ≠ sem sanção
    expect(r.lacunas.join(" ")).toMatch(/sócios|societário/i);
  });

  it("sanção e sócio só com fonte oficial; documento do sócio não sai", async () => {
    const r = await montarPerfilEmpresa(CNPJ, {
      carregarContratos: async () => ({ razaoSocial: null, contratos: [contrato()] }),
      carregarSancoes: async () => [
        { tipo: "CEIS", orgaoSancionador: "CGU", periodo: "2025-2027", fonteUrl: "https://portaldatransparencia.gov.br/sancoes/x" },
        { tipo: "boato", orgaoSancionador: "?", periodo: null, fonteUrl: "https://exemplo.com/x" },
      ],
      carregarSocios: async () => [
        { nome: "Sócia Exemplo", qualificacao: "administradora", fonteUrl: "https://www.gov.br/receitafederal/x", cpf: "000.000.000-00" },
      ],
    });
    expect(r.dados.sancoes).toHaveLength(1);
    expect(r.dados.socios).toEqual([
      { nome: "Sócia Exemplo", qualificacao: "administradora", fonteUrl: "https://www.gov.br/receitafederal/x" },
    ]);
    expect(JSON.stringify(r.dados)).not.toContain("000.000.000-00");
  });

  it("sem loaders: lacuna total, total null", async () => {
    const r = await montarPerfilEmpresa(CNPJ);
    expect(r.status).toBe("lacuna");
    expect(r.dados.totalRecebidoCents).toBeNull();
  });
});
