import { safeHref } from "@shared/safe-url";
/**
 * Rodada 3 (itens 11–15) — peças comuns dos componentes.
 * Tipos espelham as respostas de server/rodada3/* (cliente não importa de
 * server/; padrão já usado em CombustivelCidade/TransporteCidade).
 */

export type FonteOficial = {
  nome: string;
  url: string;
  coletadoEm: string;
  atualizadoNaFonteEm?: string;
};

export type Lacuna = {
  status: "indisponivel" | "sem-dado" | "nao-calculado";
  motivo: string;
};

export function formatarReais(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

export function formatarData(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return dia && mes && ano ? `${dia}/${mes}/${ano}` : iso;
}

export function LinhaFonte({ fonte }: { fonte: FonteOficial }) {
  return (
    <p className="text-xs text-muted-foreground">
      Fonte oficial:{" "}
      <a className="underline" href={safeHref(fonte.url)} target="_blank" rel="noreferrer">
        {fonte.nome}
      </a>{" "}
      · coletado em {formatarData(fonte.coletadoEm)}
      {fonte.atualizadoNaFonteEm ? ` · atualizado na fonte em ${formatarData(fonte.atualizadoNaFonteEm)}` : ""}
    </p>
  );
}

export function BlocoLacuna({ lacuna }: { lacuna: Lacuna }) {
  return (
    <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground" role="note">
      <span className="font-medium text-foreground">Sem dado oficial aqui. </span>
      {lacuna.motivo}
    </div>
  );
}

export function EstadoCarregando({ rotulo }: { rotulo: string }) {
  return <p className="text-sm text-muted-foreground">Carregando {rotulo}…</p>;
}
