import { BlocoLacuna, LinhaFonte, Secao, dataBr, instanteBr, reais,
         type FonteIdentificada, type Lacuna } from "./comum";

/** Itens 8, 9 (cidade) e 10 — apresentação pura dos dados das rotas;
 * lacuna nunca vira número, contexto nunca vira o dado pedido. */

type RegistroImovel = { municipioNome: string; uf: string; bairro: string | null;
  periodo: string; tipo: "aluguel" | "venda"; valorM2: number;
  variacao12MesesPercentual: number | null; amostra: number | null;
  fonte: FonteIdentificada; limitacao: string };
export type ImovelBairroDados = { status: "ok" | "sem-pesquisa";
  registro: RegistroImovel | null; contextoCidade: RegistroImovel | null;
  lacunas: Lacuna[]; nota: string };

function LinhaIndice({ r, rotulo }: { r: RegistroImovel; rotulo: string }) {
  return (
    <div className="space-y-1 text-sm">
      <p>{rotulo}: <strong>{reais(r.valorM2)}/m²</strong> ({r.tipo}, {r.periodo})
        {r.variacao12MesesPercentual !== null
          ? ` · ${r.variacao12MesesPercentual >= 0 ? "+" : ""}${r.variacao12MesesPercentual}% em 12 meses` : ""}
        {r.amostra !== null ? ` · amostra de ${r.amostra} anúncios/observações` : " · amostra não declarada pela fonte"}</p>
      <p className="text-xs text-muted-foreground">Limitação da pesquisa: {r.limitacao}</p>
      <LinhaFonte fonte={r.fonte} />
    </div>
  );
}

export function ImovelBairro({ dados }: { dados: ImovelBairroDados }) {
  const r = dados.registro;
  return (
    <Secao titulo="Aluguel e imóvel por bairro (índice de pesquisa identificada)">
      {r
        ? <LinhaIndice r={r} rotulo={r.bairro ? `${r.bairro}, ${r.municipioNome}/${r.uf}` : `${r.municipioNome}/${r.uf} (cidade)`} />
        : dados.lacunas.map((l, i) => <BlocoLacuna key={i} lacuna={l} />)}
      {!r && dados.contextoCidade ? (
        <div className="rounded-md border border-dashed p-3">
          <p className="text-xs font-medium">Contexto da cidade — não é o valor do bairro:</p>
          <LinhaIndice r={dados.contextoCidade}
            rotulo={`${dados.contextoCidade.municipioNome}/${dados.contextoCidade.uf} (cidade inteira)`} />
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">{dados.nota}</p>
    </Secao>
  );
}

export type TransitoCidadeDados = { status: "ok" | "sem-dado-oficial"; nota: string;
  lacunas: Lacuna[];
  registros: { indicador: string; valor: number; unidade: string;
    dataReferencia: string; fonte: FonteIdentificada }[];
  promessas: { titulo: string; orgao: string; prazoDeclarado: string | null;
    statusDeclarado: string | null; fonte: FonteIdentificada }[] };

export function TransitoCidade({ dados }: { dados: TransitoCidadeDados }) {
  return (
    <Secao titulo="Trânsito e promessas de mobilidade (só fonte oficial)">
      {dados.registros.length ? (
        <ul className="space-y-2 text-sm">
          {dados.registros.map((r, i) => (
            <li key={i}>{r.indicador}: <strong>{r.valor} {r.unidade}</strong>
              {" "}(referência {dataBr(r.dataReferencia)})
              <LinhaFonte fonte={r.fonte} /></li>
          ))}
        </ul>
      ) : null}
      {dados.promessas.length ? (
        <ul className="space-y-2 text-sm">
          {dados.promessas.map((p, i) => (
            <li key={i}><strong>{p.titulo}</strong> — {p.orgao}
              {p.prazoDeclarado ? ` · prazo declarado na fonte: ${p.prazoDeclarado}` : " · fonte não declara prazo"}
              {p.statusDeclarado ? ` · status declarado: ${p.statusDeclarado}` : ""}
              <LinhaFonte fonte={p.fonte} /></li>
          ))}
        </ul>
      ) : null}
      {dados.lacunas.map((l, i) => <BlocoLacuna key={i} lacuna={l} />)}
      <p className="text-xs text-muted-foreground">{dados.nota}</p>
    </Secao>
  );
}

type EstacaoAr = { estacaoNome: string; medidoEm: string; indice: number;
  classificacao: string; orientacao: string | null; poluenteDominante: string | null;
  idadeHoras: number; fonte: FonteIdentificada };
export type QualidadeArDados = { status: "ok" | "sem-estacao" | "desatualizado";
  estacoesAtuais: EstacaoAr[]; ultimoConhecido: EstacaoAr | null;
  maxIdadeHoras: number; lacunas: Lacuna[]; nota: string };

function LinhaEstacao({ e, atual }: { e: EstacaoAr; atual: boolean }) {
  return (
    <li className="rounded-md border p-3 text-sm">
      <strong>{e.estacaoNome}</strong>: índice <strong>{e.indice}</strong> — {e.classificacao}
      {e.poluenteDominante ? ` (poluente dominante: ${e.poluenteDominante})` : ""}
      <span className="block text-xs text-muted-foreground">
        {atual ? "Medição" : "Último dado conhecido (não é atual)"} em {instanteBr(e.medidoEm)} · há {e.idadeHoras}h
      </span>
      {e.orientacao ? <span className="block">Orientação da fonte: {e.orientacao}</span> : null}
      <LinhaFonte fonte={e.fonte} />
    </li>
  );
}

export function QualidadeAr({ dados }: { dados: QualidadeArDados }) {
  return (
    <Secao titulo="Qualidade do ar (índice oficial por estação)">
      {dados.estacoesAtuais.length ? (
        <ul className="space-y-2">
          {dados.estacoesAtuais.map((e) => <LinhaEstacao key={e.estacaoNome} e={e} atual />)}
        </ul>
      ) : null}
      {dados.ultimoConhecido ? (
        <ul className="space-y-2"><LinhaEstacao e={dados.ultimoConhecido} atual={false} /></ul>
      ) : null}
      {dados.lacunas.map((l, i) => <BlocoLacuna key={i} lacuna={l} />)}
      <p className="text-xs text-muted-foreground">{dados.nota}</p>
    </Secao>
  );
}
