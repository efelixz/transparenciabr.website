import { describe, expect, it } from "vitest";
import { montarMapaObras, type ObraEntrada } from "./obras";

const obra = (extra: Partial<ObraEntrada> = {}): ObraEntrada => ({
  id: "o1",
  titulo: "Ponte do bairro",
  cidade: "Campinas",
  uf: "SP",
  orgaoResponsavel: "Secretaria de Obras",
  valorContratadoCents: 1_000_000,
  prazoOficial: "2026-11-30",
  fonteNome: "Prefeitura de Campinas",
  fonteUrl: "https://www.campinas.sp.gov.br/obras/ponte",
  ...extra,
});

describe("mapa de obras da cidade", () => {
  it("atraso só com datas oficiais; sem prazo é null, nunca zero", () => {
    const env = montarMapaObras(
      [
        obra(), // prazo 30/11, hoje 13/12 => 13 dias
        obra({ id: "o2", titulo: "Escola", prazoOficial: null }),
        obra({
          id: "o3",
          titulo: "UBS",
          prazoOficial: "2026-10-01",
          dataConclusaoOficial: "2026-10-11",
        }),
        obra({ id: "o4", titulo: "Praça", prazoOficial: "2027-01-31" }),
      ],
      { cidade: "Campinas", hoje: "2026-12-13" },
    );
    const porId = Object.fromEntries(env.dados.obras.map((o) => [o.id, o]));
    expect(porId.o1).toMatchObject({ atrasoDias: 13, situacao: "atrasada" });
    expect(porId.o2.atrasoDias).toBeNull();
    expect(porId.o2.situacao).toBe("prazo_desconhecido");
    expect(porId.o3).toMatchObject({ atrasoDias: 10, situacao: "concluida" });
    expect(porId.o4).toMatchObject({ atrasoDias: 0, situacao: "dentro_do_prazo" });
    expect(env.dados.listaAcessivel).toHaveLength(4);
    expect(env.dados.listaAcessivel.join(" ")).toContain("não calculável");
  });

  it("sem fonte oficial descarta; valor ausente não vira zero nem entra no total", () => {
    const env = montarMapaObras(
      [
        obra(),
        obra({ id: "x", titulo: "Boato", fonteUrl: "https://blog.exemplo.com/obra" }),
        obra({ id: "o5", titulo: "Sem valor", valorContratadoCents: null, latitude: null }),
        obra({ id: "o6", titulo: "Outra cidade", cidade: "Santos" }),
      ],
      { cidade: "Campinas", hoje: "2026-12-13" },
    );
    expect(env.dados.obras.map((o) => o.id).sort()).toEqual(["o1", "o5"]);
    expect(env.dados.descartadasSemFonteOficial).toBe(1);
    expect(env.dados.totalContratadoConhecidoCents).toBe(1_000_000);
    expect(env.dados.obrasSemValorContratado).toBe(1);
    expect(env.lacunas.join(" ")).toMatch(/sem coordenada oficial/);
  });

  it("sem loader/dado: lacuna explícita, não 'não há obras'", () => {
    const env = montarMapaObras([], { cidade: "Campinas", hoje: "2026-12-13" });
    expect(env.status).toBe("lacuna");
    expect(env.dados.totalContratadoConhecidoCents).toBeNull();
    expect(env.lacunas.join(" ")).toMatch(/não significa que não existam obras/);
  });
});
