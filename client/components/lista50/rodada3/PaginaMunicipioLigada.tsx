/**
 * Item 21 — página do município ligada no cliente. Consome
 * GET /api/lista50/rodada3/municipio (coordenador monta a rota e liga
 * esta view em /municipio/:uf/:ibgeId — ver docs/LISTA50_RODADA3.md).
 * Cada seção mostra dado oficial DESTA cidade ou lacuna nomeada; o
 * piloto São Paulo/SP nunca aparece como dado de outra cidade.
 */
import { useEffect, useState } from "react";
import { OrcamentoCidade, type OrcamentoCidadeDados } from "@/components/lista4/rodada3/OrcamentoCidade";
import {
  AlertaAditivos, RankingEmpresasCidade,
  type AlertasAditivosDados, type RankingCidadeDados,
} from "@/components/lista4/rodada1/DinheiroPublico";
import { SecaoLigada, type MunicipioDados, type SecaoDados } from "./comum";
import {
  CombustivelLigado, IndicadoresLigados, TransporteLigado,
  type CombustivelDados, type IndicadoresDados, type TransporteDados,
} from "./SecoesLigadas";

export interface PaginaMunicipioDados {
  municipio: MunicipioDados;
  ano: number;
  cobertura: { comDado: number; parciais: number; lacunas: number; indisponiveis: number; totalSecoes: number };
  secoes: {
    orcamento: SecaoDados<OrcamentoCidadeDados>;
    contratosRanking: SecaoDados<RankingCidadeDados & { semDataAssinatura: number }>;
    aditivosAlerta: SecaoDados<AlertasAditivosDados>;
    combustivel: SecaoDados<CombustivelDados>;
    transporte: SecaoDados<TransporteDados>;
    indicadores: SecaoDados<IndicadoresDados>;
  };
  nota: string;
}

export function PaginaMunicipioView({ dados }: { dados: PaginaMunicipioDados }) {
  const { municipio, cobertura, secoes } = dados;
  return (
    <main className="mx-auto min-w-0 max-w-5xl px-4 pb-12">
      <h1 className="text-2xl font-bold">{municipio.nome} · {municipio.uf}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Código IBGE {municipio.codigoIbge} · ano {dados.ano}. Cobertura desta página:{" "}
        {cobertura.comDado} seção(ões) com dado oficial, {cobertura.parciais} parcial(is),{" "}
        {cobertura.lacunas} em lacuna e {cobertura.indisponiveis} indisponível(is), de{" "}
        {cobertura.totalSecoes}. Lacuna é ausência de coleta nesta base — não é zero nem
        ausência na cidade.
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{dados.nota}</p>

      <div className="mt-6 grid gap-4">
        <SecaoLigada titulo="Orçamento da cidade (Siconfi/RREO)" secao={secoes.orcamento}>
          {(d) => <div className="mt-2"><OrcamentoCidade dados={d} /></div>}
        </SecaoLigada>

        <SecaoLigada titulo="Contratos da cidade (PNCP) — contratado, não pago" secao={secoes.contratosRanking}>
          {(d) => (
            <div className="mt-2">
              <RankingEmpresasCidade dados={d} />
              {d.semDataAssinatura > 0 && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {d.semDataAssinatura} contrato(s) sem data de assinatura ficaram fora do ranking por ano.
                </p>
              )}
            </div>
          )}
        </SecaoLigada>

        <SecaoLigada titulo="Aditivos de contratos (alerta aritmético, sem juízo)" secao={secoes.aditivosAlerta}>
          {(d) => <div className="mt-2"><AlertaAditivos dados={d} /></div>}
        </SecaoLigada>

        <CombustivelLigado secao={secoes.combustivel} />
        <TransporteLigado secao={secoes.transporte} />
        <IndicadoresLigados secao={secoes.indicadores} />
      </div>
    </main>
  );
}

export type EstadoPagina =
  | { status: "carregando" }
  | { status: "erro"; motivo: string }
  | { status: "ok"; dados: PaginaMunicipioDados };

/** Busca a página ligada; falha de rede vira estado honesto, sem dado falso. */
export function usePaginaMunicipioLigada(consulta: {
  ibge: string; nome: string; uf: string; ano: number;
}): EstadoPagina {
  const [estado, setEstado] = useState<EstadoPagina>({ status: "carregando" });
  const { ibge, nome, uf, ano } = consulta;
  useEffect(() => {
    let vivo = true;
    setEstado({ status: "carregando" });
    const params = new URLSearchParams({ ibge, nome, uf, ano: String(ano) });
    fetch(`/api/lista50/rodada3/municipio?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as PaginaMunicipioDados;
      })
      .then((dados) => { if (vivo) setEstado({ status: "ok", dados }); })
      .catch((erro) => {
        if (vivo) {
          setEstado({
            status: "erro",
            motivo: `Não foi possível carregar os dados de ${nome}/${uf} (${erro instanceof Error ? erro.message : "falha de rede"}). Nenhum dado de outra cidade é exibido no lugar.`,
          });
        }
      });
    return () => { vivo = false; };
  }, [ibge, nome, uf, ano]);
  return estado;
}

export function PaginaMunicipioLigada({ consulta }: {
  consulta: { ibge: string; nome: string; uf: string; ano: number };
}) {
  const estado = usePaginaMunicipioLigada(consulta);
  if (estado.status === "carregando") {
    return <p className="mx-auto max-w-5xl px-4 py-8 text-sm text-muted-foreground">Carregando dados oficiais de {consulta.nome}/{consulta.uf}…</p>;
  }
  if (estado.status === "erro") {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-2xl font-bold">{consulta.nome} · {consulta.uf}</h1>
        <p role="alert" className="mt-2 text-sm">{estado.motivo}</p>
      </main>
    );
  }
  return <PaginaMunicipioView dados={estado.dados} />;
}
