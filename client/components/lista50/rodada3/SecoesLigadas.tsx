/**
 * Lista 50 · Rodada 3 — seções ligadas 27–30 no cliente (combustível ANP,
 * transporte, indicadores, comparação). Orçamento/contratos/aditivos/
 * rastro/preço reusam os componentes lista4 (mesmo JSON dos núcleos).
 */
import { safeHref } from "@shared/safe-url";
import { SaudeCidade, SaneamentoCidade } from "@/components/lista4/rodada3/IndicadoresCidadeLista4";
import { EducacaoCidade } from "@/components/lista4/rodada3/EducacaoCidade";
import { SegurancaCidade } from "@/components/lista4/rodada3/SegurancaCidade";
import { ComparacaoCidades } from "@/components/lista4/rodada4/Componentes";
import { SecaoLigada, fmtNumero, fmtReais, type MunicipioDados, type SecaoDados } from "./comum";

// ── Item 27 · Combustível ANP ligado ────────────────────────────────────────
export interface CombustivelDados {
  estado: "ok" | "municipio-sem-coleta" | "sem-dados";
  produto: string;
  unidade: string | null;
  semanaMaisRecente: string | null;
  coletasSemanaMaisRecente: number | null;
  amostraPequena: boolean;
  serie: { semanaInicio: string; coletas: number; precoMedio: number; precoMinimo: number; precoMaximo: number }[];
  comparacao: {
    semanaInicio: string;
    estado: { precoMedioPonderado: number; coletas: number; municipios: number } | null;
    nacional: { precoMedioPonderado: number; coletas: number; municipios: number } | null;
  } | null;
  limitacoes: string[];
  fonte: { nome: string; pagina: string };
}

export function CombustivelLigado({ secao }: { secao: SecaoDados<CombustivelDados> }) {
  return (
    <SecaoLigada titulo="Combustível (ANP)" secao={secao}>
      {(d) => (
        <div className="mt-2 text-sm">
          {d.estado !== "ok" ? (
            <p className="italic text-muted-foreground">
              {d.estado === "municipio-sem-coleta"
                ? "Este município não aparece na amostra da ANP no período consultado (lacuna da amostra, não preço zero)."
                : "Nenhuma coleta da ANP deste produto foi importada ainda; nenhum preço é estimado."}
            </p>
          ) : (
            <>
              <p>
                {d.produto} ({d.unidade}): média da amostra de{" "}
                <strong>{fmtReais(d.serie[0].precoMedio)}</strong> na semana de {d.semanaMaisRecente},{" "}
                com {d.coletasSemanaMaisRecente} coleta(s) em revendas
                {d.amostraPequena ? " — amostra pequena, leia com a série abaixo" : ""}.
              </p>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <caption className="text-left text-xs text-muted-foreground">
                    Série semanal da amostra ANP no município (média, mínimo, máximo e nº de coletas)
                  </caption>
                  <thead>
                    <tr><th scope="col" className="py-1 pr-3">Semana</th><th scope="col" className="py-1 pr-3">Média</th>
                    <th scope="col" className="py-1 pr-3">Mín–máx</th><th scope="col" className="py-1">Coletas</th></tr>
                  </thead>
                  <tbody>
                    {d.serie.map((s) => (
                      <tr key={s.semanaInicio} className="border-t border-border/40">
                        <td className="py-1 pr-3">{s.semanaInicio}</td>
                        <td className="py-1 pr-3">{fmtReais(s.precoMedio)}</td>
                        <td className="py-1 pr-3">{fmtReais(s.precoMinimo)} – {fmtReais(s.precoMaximo)}</td>
                        <td className="py-1">{s.coletas}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {d.comparacao && (
                <p className="mt-2">
                  Mesma semana ({d.comparacao.semanaInicio}), mesmo produto/unidade, média ponderada pelas coletas:{" "}
                  {d.comparacao.estado
                    ? <>estado <strong>{fmtReais(d.comparacao.estado.precoMedioPonderado)}</strong> ({d.comparacao.estado.coletas} coletas em {d.comparacao.estado.municipios} municípios)</>
                    : "estado sem amostra comparável"}
                  {"; "}
                  {d.comparacao.nacional
                    ? <>Brasil <strong>{fmtReais(d.comparacao.nacional.precoMedioPonderado)}</strong> ({d.comparacao.nacional.coletas} coletas)</>
                    : "Brasil sem amostra comparável"}.
                </p>
              )}
            </>
          )}
          <ul className="mt-2 list-disc pl-5 text-xs text-muted-foreground">
            {d.limitacoes.map((l) => <li key={l}>{l}</li>)}
          </ul>
          <p className="mt-1 text-xs text-muted-foreground">
            Fonte oficial:{" "}
            <a className="text-primary underline" href={safeHref(d.fonte.pagina)} target="_blank" rel="noreferrer">
              {d.fonte.nome}
            </a>
          </p>
        </div>
      )}
    </SecaoLigada>
  );
}

// ── Item 28 · Transporte ligado ─────────────────────────────────────────────
export interface TransporteDados {
  resposta: {
    estado: "parcial" | "sem-dado";
    municipioNome: string;
    uf: string;
    orgaoGestor: string | null;
    tarifa: { basicaOnibus: number; vigenciaInicio: string; ato: string } | null;
    subsidioPorPassageiro:
      | { status: "ok"; aproximado: boolean; porPassageiro: number; formula: string }
      | { status: string };
    lacunas: string[];
  };
  faltaMapear: string[];
}

export function TransporteLigado({ secao }: { secao: SecaoDados<TransporteDados> }) {
  return (
    <SecaoLigada titulo="Transporte público" secao={secao}>
      {(d) => (
        <div className="mt-2 text-sm">
          {d.resposta.estado === "sem-dado" ? (
            <>
              <p className="italic text-muted-foreground">
                Ainda não há adaptador validado do órgão gestor de {d.resposta.municipioNome}/{d.resposta.uf}.
                Tarifa e subsídio de outra cidade não são usados aqui.
              </p>
              {d.faltaMapear.length > 0 && (
                <>
                  <p className="mt-2 font-medium">O que falta mapear para esta cidade:</p>
                  <ul className="list-disc pl-5 text-muted-foreground">
                    {d.faltaMapear.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </>
              )}
            </>
          ) : (
            <>
              <p>Órgão gestor: {d.resposta.orgaoGestor}</p>
              {d.resposta.tarifa && (
                <p>
                  Tarifa básica do ônibus: <strong>{fmtReais(d.resposta.tarifa.basicaOnibus)}</strong>{" "}
                  desde {d.resposta.tarifa.vigenciaInicio} ({d.resposta.tarifa.ato}).
                </p>
              )}
              {d.resposta.subsidioPorPassageiro.status === "ok" && (
                <p>
                  Subsídio por passageiro transportado:{" "}
                  <strong>
                    {fmtReais((d.resposta.subsidioPorPassageiro as { porPassageiro: number }).porPassageiro)}
                  </strong>{" "}
                  = {(d.resposta.subsidioPorPassageiro as { formula: string }).formula}
                  {(d.resposta.subsidioPorPassageiro as { aproximado: boolean }).aproximado
                    ? " (aproximado: a fonte publica o subsídio arredondado)" : ""}.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </SecaoLigada>
  );
}

// ── Item 29 · Indicadores ligados (reusa componentes lista4) ────────────────
export interface IndicadoresDados {
  // Formatos dos montadores lista4 rodada3; componentes próprios renderizam.
  saude: Parameters<typeof SaudeCidade>[0]["dados"];
  educacao: Parameters<typeof EducacaoCidade>[0]["dados"];
  seguranca: Parameters<typeof SegurancaCidade>[0]["dados"];
  saneamento: Parameters<typeof SaneamentoCidade>[0]["dados"];
  areasSemLoader: string[];
}

export function IndicadoresLigados({ secao }: { secao: SecaoDados<IndicadoresDados> }) {
  return (
    <SecaoLigada titulo="Indicadores da cidade (saúde, educação, segurança, saneamento)" secao={secao}>
      {(d) => (
        <div className="mt-2 grid gap-4">
          {d.areasSemLoader.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Áreas ainda sem loader oficial ligado nesta base: {d.areasSemLoader.join(", ")}.
              O catálogo abaixo aparece em lacuna nomeada — ausência de coleta, não zero.
            </p>
          )}
          <SaudeCidade dados={d.saude} />
          <EducacaoCidade dados={d.educacao} />
          <SegurancaCidade dados={d.seguranca} />
          <SaneamentoCidade dados={d.saneamento} />
        </div>
      )}
    </SecaoLigada>
  );
}

// ── Item 30 · Comparação ligada (reusa componente lista4 rodada4) ───────────
export interface ComparacaoDados {
  indicadorId: string;
  ano: number;
  resultado:
    | { status: "recusada"; motivos: string[] }
    | {
        status: "comparavel" | "nao-comparavel";
        definicao: string;
        unidade: string;
        motivosNaoComparavel: string[];
        linhas: {
          municipio: string; uf: string; periodo: string;
          valor: number | null; lacuna: string | null;
          fonte: { nome: string; url: string; coletadoEm: string } | null;
        }[];
        amplitude: number | null;
        aviso: string;
      };
  semRegistro: MunicipioDados[];
  aviso: string;
}

export function ComparacaoLigada({ secao }: { secao: SecaoDados<ComparacaoDados> }) {
  return (
    <SecaoLigada titulo="Comparação de cidades (mesma régua, mesmo ano)" secao={secao}>
      {(d) => (
        <div className="mt-2 text-sm">
          <p className="text-muted-foreground">{d.aviso}</p>
          {d.resultado.status === "recusada" ? (
            <p role="alert" className="mt-2">
              Comparação recusada: {d.resultado.motivos.join("; ")}. Sem a mesma régua, não comparamos.
            </p>
          ) : (
            <>
              <ComparacaoCidades
                definicao={d.resultado.definicao}
                unidade={d.resultado.unidade}
                status={d.resultado.status}
                motivosNaoComparavel={d.resultado.motivosNaoComparavel}
                linhas={d.resultado.linhas}
              />
              {d.resultado.amplitude !== null && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Amplitude entre o maior e o menor valor presente: {fmtNumero(d.resultado.amplitude)}{" "}
                  {d.resultado.unidade} — aritmética descritiva, não veredito sobre gestão.
                </p>
              )}
            </>
          )}
          {d.semRegistro.length > 0 && (
            <p className="mt-2 text-muted-foreground">
              Fora da tabela por falta de registro oficial em {d.ano}:{" "}
              {d.semRegistro.map((m) => `${m.nome}/${m.uf}`).join(", ")} (lacuna, não zero).
            </p>
          )}
        </div>
      )}
    </SecaoLigada>
  );
}
