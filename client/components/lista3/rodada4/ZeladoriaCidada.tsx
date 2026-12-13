/**
 * Lista 3, item 20 — Zeladoria cidadã (apresentação).
 *
 * Formulário acessível + resumo público AGREGADO. Sem `onEnviar` (estado
 * atual: sem store/revisor ligados), o formulário aparece DESABILITADO
 * com a lacuna explícita — nunca finge que enviou. Nome/contato são
 * opcionais, internos e nunca públicos; o aviso de privacidade fica
 * visível antes do envio. Reporte nasce pendente em fila de moderação:
 * nada é publicado direto.
 * Ligação futura: escrita só após store+revisor (server/lista3/rodada4/zeladoria.ts);
 * leitura do resumo: GET /api/lista3/rodada4/zeladoria/resumo
 */
import { useId, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BlocoLacuna, type Lacuna } from "./comum";

export const CATEGORIAS_ZELADORIA_UI = [
  { id: "buraco-na-via", rotulo: "Buraco na via" },
  { id: "iluminacao-publica", rotulo: "Iluminação pública apagada" },
  { id: "lixo-e-entulho", rotulo: "Lixo ou entulho acumulado" },
  { id: "calcada-danificada", rotulo: "Calçada danificada" },
  { id: "poda-de-arvore", rotulo: "Árvore precisando de poda" },
  { id: "vazamento-de-agua", rotulo: "Vazamento de água" },
  { id: "sinalizacao", rotulo: "Sinalização danificada ou ausente" },
  { id: "outro", rotulo: "Outro problema de zeladoria" },
] as const;

export type EnvioZeladoria = {
  categoria: string;
  descricao: string;
  bairro: string;
  enderecoReferencia: string;
  fotoArquivo: File | null;
  nomeReportante: string;
  contatoReportante: string;
  consenteContato: boolean;
  /** Honeypot anti-spam: humano deixa vazio. */
  website: string;
};

export type ResumoZeladoriaDados = {
  totalReportes: number;
  porStatus: Record<string, number>;
  porCategoria: Record<string, number>;
  porMunicipio: Array<{ codigoIbge: string; municipioNome: string; uf: string; total: number }>;
  nota: string;
};

export function ResumoZeladoria({ resumo }: { resumo?: ResumoZeladoriaDados | null }) {
  if (!resumo) return null;
  return (
    <section aria-label="Resumo agregado dos reportes" className="space-y-2">
      <h3 className="font-semibold">Reportes recebidos (só contagens agregadas)</h3>
      <p className="text-sm">
        Total na fila de moderação: {resumo.totalReportes}
        {Object.entries(resumo.porStatus).map(([status, total]) => ` · ${status}: ${total}`).join("")}
      </p>
      <p className="text-xs text-muted-foreground">{resumo.nota}</p>
    </section>
  );
}

export default function ZeladoriaCidada({
  onEnviar,
  lacuna,
  resumo,
  rotuloCidade,
}: {
  /** Ausente = reporte fechado (lacuna exibida, formulário desabilitado). */
  onEnviar?: (envio: EnvioZeladoria) => void;
  lacuna?: Lacuna | null;
  resumo?: ResumoZeladoriaDados | null;
  rotuloCidade?: string;
}) {
  const uid = useId();
  const [categoria, setCategoria] = useState<string>(CATEGORIAS_ZELADORIA_UI[0].id);
  const [descricao, setDescricao] = useState("");
  const [bairro, setBairro] = useState("");
  const [enderecoReferencia, setEnderecoReferencia] = useState("");
  const [fotoArquivo, setFotoArquivo] = useState<File | null>(null);
  const [nomeReportante, setNomeReportante] = useState("");
  const [contatoReportante, setContatoReportante] = useState("");
  const [consenteContato, setConsenteContato] = useState(false);
  const [website, setWebsite] = useState("");
  const fechado = !onEnviar;
  const id = (nome: string) => `${uid}-${nome}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Zeladoria cidadã{rotuloCidade ? ` — ${rotuloCidade}` : ""}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Reporte buraco, iluminação apagada, entulho e outros problemas da cidade. O reporte entra
          numa fila de moderação e <span className="font-medium text-foreground">nada é publicado direto</span>.
          Seu nome e contato são opcionais, ficam internos e nunca aparecem publicamente.
        </p>
        {fechado && lacuna ? <BlocoLacuna lacuna={lacuna} /> : null}
        <form
          aria-label="Formulário de reporte de zeladoria"
          onSubmit={(evento) => {
            evento.preventDefault();
            onEnviar?.({
              categoria,
              descricao,
              bairro,
              enderecoReferencia,
              fotoArquivo,
              nomeReportante,
              contatoReportante,
              consenteContato,
              website,
            });
          }}
          className="space-y-3"
        >
          <fieldset disabled={fechado} className="space-y-3">
            <div>
              <label htmlFor={id("categoria")} className="text-sm font-medium">
                Tipo do problema
              </label>
              <select
                id={id("categoria")}
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="mt-1 block w-full rounded-md border bg-background p-2 text-sm"
              >
                {CATEGORIAS_ZELADORIA_UI.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.rotulo}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={id("descricao")} className="text-sm font-medium">
                Descreva o problema
              </label>
              <textarea
                id={id("descricao")}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                required
                minLength={10}
                maxLength={1000}
                rows={4}
                className="mt-1 block w-full rounded-md border bg-background p-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor={id("bairro")} className="text-sm font-medium">
                Bairro
              </label>
              <input
                id={id("bairro")}
                value={bairro}
                onChange={(e) => setBairro(e.target.value)}
                maxLength={120}
                className="mt-1 block w-full rounded-md border bg-background p-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor={id("endereco")} className="text-sm font-medium">
                Endereço de referência do problema
              </label>
              <input
                id={id("endereco")}
                value={enderecoReferencia}
                onChange={(e) => setEnderecoReferencia(e.target.value)}
                maxLength={300}
                className="mt-1 block w-full rounded-md border bg-background p-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor={id("foto")} className="text-sm font-medium">
                Foto do problema (opcional, JPEG/PNG/WebP até 10 MB)
              </label>
              <input
                id={id("foto")}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setFotoArquivo(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-sm"
              />
              <p className="text-xs text-muted-foreground">
                A foto passa por moderação e nunca é publicada sem revisão. Evite fotografar pessoas
                e placas.
              </p>
            </div>
            <div>
              <label htmlFor={id("nome")} className="text-sm font-medium">
                Seu nome (opcional, nunca público)
              </label>
              <input
                id={id("nome")}
                value={nomeReportante}
                onChange={(e) => setNomeReportante(e.target.value)}
                maxLength={120}
                autoComplete="name"
                className="mt-1 block w-full rounded-md border bg-background p-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor={id("contato")} className="text-sm font-medium">
                Contato para retorno (opcional, nunca público)
              </label>
              <input
                id={id("contato")}
                value={contatoReportante}
                onChange={(e) => setContatoReportante(e.target.value)}
                maxLength={160}
                autoComplete="email"
                className="mt-1 block w-full rounded-md border bg-background p-2 text-sm"
              />
            </div>
            <div className="flex items-start gap-2">
              <input
                id={id("consente")}
                type="checkbox"
                checked={consenteContato}
                onChange={(e) => setConsenteContato(e.target.checked)}
                className="mt-1"
              />
              <label htmlFor={id("consente")} className="text-sm">
                Autorizo usar meu contato só para retorno sobre este reporte.
              </label>
            </div>
            {/* Honeypot anti-spam: invisível para humanos e leitores de tela. */}
            <div aria-hidden="true" className="hidden">
              <label htmlFor={id("website")}>Não preencha</label>
              <input
                id={id("website")}
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
              />
            </div>
            <button
              type="submit"
              disabled={fechado}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              {fechado ? "Reporte ainda não aberto" : "Enviar para moderação"}
            </button>
          </fieldset>
        </form>
        <ResumoZeladoria resumo={resumo} />
      </CardContent>
    </Card>
  );
}
