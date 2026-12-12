import { FonteLink, Lacunas, moeda } from "../../rodada1/comum";

/**
 * Lista 2 · Rodada 1 — componentes de apresentação (dados vêm das rotas
 * /api/lista2/rodada1/*; nenhum componente busca nem inventa dado).
 * Tipos espelham o envelope do servidor sem importar código de server/.
 */
export interface EnvelopeCliente<T> {
  status: "ok" | "parcial" | "lacuna";
  fonte: string;
  fonteUrl: string | null;
  periodo: string | null;
  limitacoes: string[];
  lacunas: string[];
  dados: T;
}

function Moldura<T>({ titulo, env, children }: {
  titulo: string; env: EnvelopeCliente<T>; children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-lg border p-4" aria-label={titulo}>
      <h3 className="text-base font-semibold">{titulo}</h3>
      {env.periodo && <p className="text-sm text-muted-foreground">Período: {env.periodo}</p>}
      {children}
      <Lacunas itens={[...env.lacunas, ...env.limitacoes]} />
      <FonteLink nome={env.fonte} url={env.fonteUrl} />
    </section>
  );
}

export function BuscaNaturalResultado({ env }: {
  env: EnvelopeCliente<{
    perguntasSuportadas: string[];
    resultado: { proposicao?: string; votos?: Array<{ nome: string; voto: string }> } | null;
  }>;
}) {
  const r = env.dados.resultado;
  return (
    <Moldura titulo="Pergunte aos dados (busca determinística, sem IA)" env={env}>
      {r?.votos ? (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {r.votos.map((v) => <li key={v.nome}>{v.nome} — {v.voto.replace("_", " ")}</li>)}
        </ul>
      ) : (
        <div className="text-sm">
          <p>Posso responder, por exemplo:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {env.dados.perguntasSuportadas.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
      )}
    </Moldura>
  );
}

export function Eleicao2026({ env }: {
  env: EnvelopeCliente<{
    fase: string; uf: string | null;
    calendario: Array<{ data: string; ate: string | null; evento: string }>;
    porCargo: Array<{ cargo: string; rotulo: string; candidatos: Array<{ nomeUrna: string; numero: number | null; partido: string | null; situacaoRegistro: string }> }>;
  }>;
}) {
  return (
    <Moldura titulo={`Eleição 2026${env.dados.uf ? ` — ${env.dados.uf}` : ""}`} env={env}>
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        {env.dados.calendario.map((c) => (
          <li key={c.data + c.evento}>
            {c.data.split("-").reverse().join("/")}
            {c.ate ? ` a ${c.ate.split("-").reverse().join("/")}` : ""} — {c.evento}
          </li>
        ))}
      </ol>
      {env.dados.porCargo.map((cargo) => (
        <div key={cargo.cargo} className="text-sm">
          <p className="font-medium">{cargo.rotulo}</p>
          {cargo.candidatos.length ? (
            <ul className="list-disc pl-5">
              {cargo.candidatos.map((c) => (
                <li key={c.nomeUrna}>{c.nomeUrna}{c.numero ? ` (${c.numero})` : ""}{c.partido ? ` — ${c.partido}` : ""} · registro: {c.situacaoRegistro}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Nenhuma candidatura oficial do TSE exibida aqui (ver lacunas).</p>
          )}
        </div>
      ))}
    </Moldura>
  );
}

export function ParaOndeVaiImposto({ env }: {
  env: EnvelopeCliente<{
    ente: string | null; formula: string; totalCents: number | null;
    funcoes: Array<{ funcao: string; valorCents: number; por100Reais: number | null }>;
  }>;
}) {
  return (
    <Moldura titulo={`Para onde vai seu imposto${env.dados.ente ? ` — ${env.dados.ente}` : ""}`} env={env}>
      <p className="text-sm text-muted-foreground">{env.dados.formula}</p>
      {env.dados.funcoes.length ? (
        <ul className="space-y-1 text-sm">
          {env.dados.funcoes.map((f) => (
            <li key={f.funcao}>
              <strong>{f.funcao}:</strong>{" "}
              {f.por100Reais === null
                ? `${moeda(f.valorCents)} (sem total para calcular de cada R$ 100)`
                : `R$ ${f.por100Reais.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} de cada R$ 100 (${moeda(f.valorCents)})`}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Sem dados do RREO Anexo 02 para este ente/período (ver lacunas).</p>
      )}
    </Moldura>
  );
}

export function Supersalarios({ env }: {
  env: EnvelopeCliente<{
    teto: { tetoCents: number; fonte: string };
    acimaDoTeto: Array<{ nomePublicado: string; orgao: string; cargo: string; periodo: string; totalCents: number; excessoCents: number }>;
  }>;
}) {
  return (
    <Moldura titulo="Folha acima do teto constitucional (triagem)" env={env}>
      <p className="text-sm">Teto de referência: {moeda(env.dados.teto.tetoCents)} — {env.dados.teto.fonte}.</p>
      {env.dados.acimaDoTeto.length ? (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {env.dados.acimaDoTeto.map((i) => (
            <li key={`${i.nomePublicado}-${i.periodo}`}>
              {i.nomePublicado} ({i.cargo}, {i.orgao}, {i.periodo}): {moeda(i.totalCents)},
              {" "}{moeda(i.excessoCents)} acima do teto de referência.
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhum registro publicado acima do teto nesta coleta (ver lacunas — não é atestado).</p>
      )}
    </Moldura>
  );
}

export function PerfilEmpresa({ env }: {
  env: EnvelopeCliente<{
    cnpjFormatado: string; razaoSocial: string | null; totalRecebidoCents: number | null;
    porOrgao: Array<{ orgao: string; contratos: number; totalCents: number }>;
    sancoes: Array<{ tipo: string; orgaoSancionador: string; periodo: string | null }>;
    socios: Array<{ nome: string; qualificacao: string | null }>;
  }>;
}) {
  const d = env.dados;
  return (
    <Moldura titulo={`Empresa contratada — CNPJ ${d.cnpjFormatado}`} env={env}>
      <p className="text-sm">
        {d.razaoSocial ?? "Razão social não informada pela fonte"} · total em contratos importados:{" "}
        {d.totalRecebidoCents === null ? "desconhecido (sem contratos importados)" : moeda(d.totalRecebidoCents)}
      </p>
      {d.porOrgao.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {d.porOrgao.map((o) => (
            <li key={o.orgao}>{o.orgao}: {o.contratos} contrato(s), {moeda(o.totalCents)}</li>
          ))}
        </ul>
      )}
      <p className="text-sm">
        Sanções oficiais: {d.sancoes.length
          ? d.sancoes.map((s) => `${s.tipo} (${s.orgaoSancionador}${s.periodo ? `, ${s.periodo}` : ""})`).join("; ")
          : "nenhuma exibida — confira as lacunas antes de concluir que não há sanção."}
      </p>
      <p className="text-sm">
        Sócios (só com fonte oficial): {d.socios.length
          ? d.socios.map((s) => s.nome + (s.qualificacao ? ` (${s.qualificacao})` : "")).join("; ")
          : "não exibidos (ver lacunas)."}
      </p>
    </Moldura>
  );
}
