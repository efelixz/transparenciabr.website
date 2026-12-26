import { safeHref } from "@shared/safe-url";
import { Aviso, ListaFontes, Secao, type PostPublicoCliente } from "./comum";

/**
 * Itens 33–34 — Post público com fontes/divergência/contraditório visíveis
 * e busca por categoria/texto. Ausência vira texto honesto, nunca some.
 */

export function PostBlogPublico({ post }: { post: PostPublicoCliente }) {
  return (
    <article aria-label={post.titulo} className="space-y-3 rounded-lg border p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {post.categoriaRotulo}
      </p>
      <h3 className="text-lg font-semibold">{post.titulo}</h3>
      {post.monitoramento && post.avisoMonitoramento && (
        <Aviso texto={post.avisoMonitoramento} tom="alerta" />
      )}
      <p className="text-sm">{post.resumo}</p>
      <p className="text-xs text-muted-foreground">{post.resumoRotulo}</p>

      {post.fatos.length > 0 && (
        <section aria-label="Fatos atribuídos às fontes" className="space-y-1">
          <h4 className="text-sm font-semibold">Fatos (atribuídos às fontes)</h4>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {post.fatos.map((fato) => (
              <li key={fato}>{fato}</li>
            ))}
          </ul>
        </section>
      )}
      {post.inferencias.length > 0 && (
        <section aria-label="Leitura e limites" className="space-y-1">
          <h4 className="text-sm font-semibold">Leitura/limites (separado dos fatos)</h4>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {post.inferencias.map((inferencia) => (
              <li key={inferencia}>{inferencia}</li>
            ))}
          </ul>
        </section>
      )}
      {post.numeros.length > 0 && (
        <section aria-label="Números citados da fonte" className="space-y-1">
          <h4 className="text-sm font-semibold">Números (trechos literais da fonte)</h4>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {post.numeros.map((numero) => (
              <li key={numero.trecho}>
                “{numero.trecho}” —{" "}
                <a className="underline" href={safeHref(numero.fonteUrl)} target="_blank" rel="noreferrer">
                  ver na fonte
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Secao titulo="Divergência entre fontes" secao={post.divergencia} />
      <Secao titulo="Contraditório / resposta do citado" secao={post.contraditorio} />
      <Secao titulo="Como isso te afeta?" secao={post.comoIssoTeAfeta} />

      <section aria-label="Fontes" className="space-y-1">
        <h4 className="text-sm font-semibold">Fontes</h4>
        <ListaFontes fontes={post.fontes} />
      </section>
      <p className="text-xs text-muted-foreground">
        {post.revisao.registrada
          ? `Revisão editorial registrada${post.revisao.revisadoEm ? ` em ${post.revisao.revisadoEm}` : ""}.`
          : "Sem revisão registrada — este post não deveria estar público."}
      </p>
    </article>
  );
}

export interface CategoriaCliente {
  id: string;
  rotulo: string;
  publicados: number;
}

export function BuscaCategoriasBlog({
  categorias,
  categoriaAtiva,
  busca,
  onCategoria,
  onBusca,
  estadoVazio = null,
}: {
  categorias: CategoriaCliente[];
  categoriaAtiva: string | null;
  busca: string;
  onCategoria?: (categoria: string | null) => void;
  onBusca?: (busca: string) => void;
  estadoVazio?: string | null;
}) {
  return (
    <section aria-label="Categorias e busca do blog" className="space-y-3 rounded-lg border p-4">
      <h3 className="text-base font-semibold">Blog — categorias e busca</h3>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={categoriaAtiva === null}
          className="inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm"
          onClick={() => onCategoria?.(null)}
        >
          Todas
        </button>
        {categorias.map((categoria) => (
          <button
            key={categoria.id}
            type="button"
            aria-pressed={categoriaAtiva === categoria.id}
            className="inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm"
            onClick={() => onCategoria?.(categoria.id)}
          >
            {categoria.rotulo} ({categoria.publicados})
          </button>
        ))}
      </div>
      <label className="block text-sm">
        Buscar nos posts publicados
        <input
          className="mt-1 min-h-11 w-full rounded-md border bg-transparent px-3 py-2 text-base sm:text-sm"
          value={busca}
          onChange={(e) => onBusca?.(e.target.value)}
          placeholder="Ex.: orçamento, contrato, prefeitura"
        />
      </label>
      {estadoVazio && <Aviso texto={estadoVazio} />}
    </section>
  );
}
