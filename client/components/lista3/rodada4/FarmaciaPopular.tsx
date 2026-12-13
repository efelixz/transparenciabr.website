/**
 * Lista 3, item 17 — Farmácia Popular (apresentação).
 * Estoque só aparece com data de apuração e fonte; sem apuração, a
 * disponibilidade é declarada desconhecida — nunca prometida.
 * Ligação: GET /api/lista3/rodada4/farmacia-popular?ibge=&uf=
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

export type UnidadeItem = {
  id: string;
  nome: string;
  municipioNome: string;
  uf: string;
  enderecoPublicado?: string;
  bairro?: string;
  fonte: FonteOficial;
};

export type MedicamentoItem = {
  id: string;
  nome: string;
  apresentacao?: string;
  condicaoNaFonte?: string;
  fonte: FonteOficial;
};

export type EstoqueItem = {
  medicamentoId: string;
  medicamentoNome: string;
  quantidade?: number;
  disponivel?: boolean;
  apuradoEm: string;
  desatualizado: boolean;
  aviso: string;
  fonte: FonteOficial;
};

export type FarmaciaPopularDados = {
  unidades: UnidadeItem[];
  medicamentos: MedicamentoItem[];
  estoquePorUnidade: Record<string, EstoqueItem[]>;
  lacunas: Lacuna[];
  nota: string;
};

export default function FarmaciaPopular({
  dados,
  carregando,
  rotuloCidade,
}: {
  dados?: FarmaciaPopularDados | null;
  carregando?: boolean;
  rotuloCidade?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Farmácia Popular{rotuloCidade ? ` — ${rotuloCidade}` : ""}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {carregando ? <EstadoCarregando rotulo="unidades do Farmácia Popular" /> : null}
        {!carregando && !dados ? (
          <BlocoLacuna
            lacuna={{ status: "indisponivel", motivo: "Os dados do Farmácia Popular ainda não foram carregados." }}
          />
        ) : null}
        {dados?.unidades.map((unidade) => {
          const estoque = dados.estoquePorUnidade[unidade.id] ?? [];
          return (
            <section key={unidade.id} aria-label={unidade.nome} className="space-y-1">
              <h3 className="font-medium">{unidade.nome}</h3>
              <p className="text-sm text-muted-foreground">
                {unidade.municipioNome}/{unidade.uf}
                {unidade.bairro ? ` · ${unidade.bairro}` : ""}
                {unidade.enderecoPublicado ? ` · ${unidade.enderecoPublicado}` : " · endereço não coletado da fonte oficial"}
              </p>
              {estoque.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Disponibilidade de medicamentos nesta unidade:{" "}
                  <span className="font-medium text-foreground">desconhecida aqui</span> (sem apuração
                  datada com fonte). Não presuma que há ou que falta — confirme na unidade.
                </p>
              ) : (
                <ul className="space-y-2">
                  {estoque.map((item) => (
                    <li key={item.medicamentoId} className="text-sm">
                      <span className="font-medium">{item.medicamentoNome}</span>:{" "}
                      {item.quantidade !== undefined
                        ? `${item.quantidade} unidade(s) apurada(s)`
                        : item.disponivel
                          ? "disponível na apuração"
                          : "indisponível na apuração"}{" "}
                      em {formatarData(item.apuradoEm)}
                      {item.desatualizado ? (
                        <span className="ml-2 rounded bg-muted px-2 py-0.5 text-xs font-semibold uppercase">
                          Apuração desatualizada
                        </span>
                      ) : null}
                      <span className="block text-xs text-muted-foreground">{item.aviso}</span>
                      <LinhaFonte fonte={item.fonte} />
                    </li>
                  ))}
                </ul>
              )}
              <LinhaFonte fonte={unidade.fonte} />
            </section>
          );
        })}
        {dados && dados.medicamentos.length > 0 ? (
          <section aria-label="Medicamentos do programa">
            <h3 className="font-semibold">Medicamentos do programa (lista oficial coletada)</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {dados.medicamentos.map((m) => (
                <li key={m.id}>
                  {m.nome}
                  {m.apresentacao ? ` — ${m.apresentacao}` : ""}
                  {m.condicaoNaFonte ? ` (${m.condicaoNaFonte})` : ""}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {dados?.lacunas.map((lacuna, i) => (
          <BlocoLacuna key={i} lacuna={lacuna} />
        ))}
        {dados ? <p className="text-xs text-muted-foreground">{dados.nota}</p> : null}
      </CardContent>
    </Card>
  );
}
