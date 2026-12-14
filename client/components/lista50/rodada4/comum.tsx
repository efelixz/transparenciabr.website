import { safeHref } from "@shared/safe-url";

/**
 * Lista 50 · Rodada 4 (itens 31–40) — tipos espelho do servidor
 * (server/lista50/rodada4) sem importar código de server/.
 * Componentes só apresentam; decisão/dado vem das rotas /api/lista50/rodada4/*.
 */

export interface FonteCliente {
  nome: string;
  rotulo: string;
  url: string;
}

export interface PostPublicoCliente {
  slug: string;
  titulo: string;
  categoria: string;
  categoriaRotulo: string;
  resumo: string;
  resumoRotulo: string;
  fatos: string[];
  inferencias: string[];
  numeros: Array<{ trecho: string; fonteUrl: string }>;
  divergencia: { presente: boolean; texto: string };
  contraditorio: { presente: boolean; texto: string };
  comoIssoTeAfeta: { presente: boolean; texto: string };
  fontes: Array<FonteCliente & { tipo: "oficial" | "imprensa"; publicadoEm: string | null }>;
  monitoramento: boolean;
  avisoMonitoramento: string | null;
  revisao: { registrada: boolean; revisadoEm: string | null; publicadoEm: string | null };
}

export function Aviso({ texto, tom = "neutro" }: { texto: string; tom?: "neutro" | "alerta" }) {
  return (
    <p
      role={tom === "alerta" ? "alert" : undefined}
      className={
        tom === "alerta"
          ? "rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm"
          : "rounded-md border p-3 text-sm text-muted-foreground"
      }
    >
      {texto}
    </p>
  );
}

export function ListaFontes({ fontes }: { fontes: FonteCliente[] }) {
  if (!fontes.length) return <Aviso texto="Sem fonte registrada — este item não deveria estar público." tom="alerta" />;
  return (
    <ul className="space-y-1 text-sm">
      {fontes.map((fonte) => (
        <li key={`${fonte.nome}-${fonte.url}`}>
          <span className="font-medium">{fonte.rotulo}:</span>{" "}
          <a className="underline" href={safeHref(fonte.url)} target="_blank" rel="noreferrer">
            {fonte.nome}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Secao({ titulo, secao }: { titulo: string; secao: { presente: boolean; texto: string } }) {
  return (
    <section aria-label={titulo} className="space-y-1">
      <h4 className="text-sm font-semibold">{titulo}</h4>
      <p className={secao.presente ? "text-sm" : "text-sm text-muted-foreground"}>{secao.texto}</p>
    </section>
  );
}
