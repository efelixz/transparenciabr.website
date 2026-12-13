/**
 * Lista 3, item 18 — Vacinação (apresentação).
 * Regras do calendário coletado, campanhas vigentes separadas das
 * encerradas/futuras, postos só com fonte e aviso de que não substitui
 * profissional de saúde. Idade sem regra coletada é lacuna explícita.
 * Ligação: GET /api/lista3/rodada4/vacinacao?idade_meses=&ibge=&uf=
 */
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BlocoLacuna,
  EstadoCarregando,
  formatarData,
  LinhaFonte,
  type FonteOficial,
  type Lacuna,
} from "./comum";

export type RegraVacinalItem = {
  vacina: string;
  doseDescricao: string;
  idadeMinMeses: number;
  idadeMaxMeses?: number;
  publicoDescricao?: string;
  fonte: FonteOficial;
};

export type CampanhaItem = {
  nome: string;
  publicoDescricao: string;
  inicioEm: string;
  fimEm: string;
  fonte: FonteOficial;
};

export type PostoItem = {
  nome: string;
  municipioNome: string;
  uf: string;
  enderecoPublicado?: string;
  fonte: FonteOficial;
};

export type VacinacaoDados = {
  idadeMesesConsultada: number | null;
  regrasParaIdade: RegraVacinalItem[] | null;
  calendarioColetado: RegraVacinalItem[];
  campanhasVigentes: CampanhaItem[];
  campanhasFuturas: CampanhaItem[];
  campanhasEncerradas: CampanhaItem[];
  postos: PostoItem[];
  lacunas: Lacuna[];
  aviso: string;
};

function faixaIdade(regra: RegraVacinalItem): string {
  return regra.idadeMaxMeses !== undefined
    ? `de ${regra.idadeMinMeses} a ${regra.idadeMaxMeses} meses`
    : `a partir de ${regra.idadeMinMeses} meses`;
}

function ListaCampanhas({ titulo, campanhas }: { titulo: string; campanhas: CampanhaItem[] }) {
  if (campanhas.length === 0) return null;
  return (
    <section aria-label={titulo}>
      <h3 className="font-semibold">{titulo}</h3>
      <ul className="mt-2 space-y-3">
        {campanhas.map((c) => (
          <li key={`${c.nome}-${c.inicioEm}`} className="space-y-1">
            <h4 className="font-medium">{c.nome}</h4>
            <p className="text-sm">
              Público (segundo a fonte): {c.publicoDescricao} · {formatarData(c.inicioEm)} a{" "}
              {formatarData(c.fimEm)}
            </p>
            <LinhaFonte fonte={c.fonte} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Vacinacao({
  dados,
  carregando,
}: {
  dados?: VacinacaoDados | null;
  carregando?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Vacinação — calendário oficial e campanhas</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {carregando ? <EstadoCarregando rotulo="calendário de vacinação" /> : null}
        {!carregando && !dados ? (
          <BlocoLacuna
            lacuna={{ status: "indisponivel", motivo: "Os dados de vacinação ainda não foram carregados." }}
          />
        ) : null}
        {dados?.regrasParaIdade ? (
          <section aria-label="Regras do calendário para a idade consultada">
            <h3 className="font-semibold">
              No calendário oficial coletado, para {dados.idadeMesesConsultada} meses
            </h3>
            {dados.regrasParaIdade.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">
                Nenhuma regra coletada cobre essa idade (ver lacuna abaixo).
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {dados.regrasParaIdade.map((r) => (
                  <li key={`${r.vacina}-${r.doseDescricao}`} className="text-sm">
                    <span className="font-medium">{r.vacina}</span> — {r.doseDescricao} ({faixaIdade(r)})
                    {r.publicoDescricao ? ` · ${r.publicoDescricao}` : ""}
                    <LinhaFonte fonte={r.fonte} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}
        {dados ? <ListaCampanhas titulo="Campanhas vigentes" campanhas={dados.campanhasVigentes} /> : null}
        {dados ? <ListaCampanhas titulo="Campanhas futuras (ainda não começaram)" campanhas={dados.campanhasFuturas} /> : null}
        {dados ? <ListaCampanhas titulo="Campanhas encerradas" campanhas={dados.campanhasEncerradas} /> : null}
        {dados && dados.postos.length > 0 ? (
          <section aria-label="Postos de vacinação">
            <h3 className="font-semibold">Postos (fonte oficial coletada)</h3>
            <ul className="mt-2 space-y-2">
              {dados.postos.map((p) => (
                <li key={`${p.nome}-${p.municipioNome}`} className="text-sm">
                  <span className="font-medium">{p.nome}</span> — {p.municipioNome}/{p.uf}
                  {p.enderecoPublicado ? ` · ${p.enderecoPublicado}` : ""}
                  <LinhaFonte fonte={p.fonte} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {dados?.lacunas.map((lacuna, i) => (
          <BlocoLacuna key={i} lacuna={lacuna} />
        ))}
        {dados ? (
          <p className="rounded-md border p-3 text-sm" role="note">
            {dados.aviso}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
