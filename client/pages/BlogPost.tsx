import { safeHref } from "@shared/safe-url";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Header from "@/components/Header";
import { Card } from "@/components/ui/card";
import { BLOG_CATEGORY_LABELS, type BlogPost as BlogPostType } from "@shared/blog";
import { artigoBlogJsonLd } from "@shared/seo";
import { aplicarSeo } from "@/lib/seo";

export default function BlogPost() {
  const { slug } = useParams();
  const [post, setPost] = useState<BlogPostType | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/blog/${encodeURIComponent(slug)}`)
      .then(async (response) => {
        if (response.status === 404) {
          setState("missing");
          return;
        }
        if (!response.ok) throw new Error(String(response.status));
        const data = (await response.json()) as { post: BlogPostType };
        setPost(data.post);
        setState("ok");
        // Meta de artigo + JSON-LD Article com as datas reais do post.
        aplicarSeo(`/blog/${data.post.slug}`, {
          titulo: `${data.post.title} — Blog TransparênciaBR`,
          descricao: data.post.summary,
          tipoOg: "article",
          jsonLdExtra: artigoBlogJsonLd(data.post),
        });
      })
      .catch(() => setState("error"));
  }, [slug]);

  const shareUrl = typeof window !== "undefined" ? window.location.href : "";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="mx-auto max-w-3xl px-4 pb-16 pt-28 md:px-6">
        <Link to="/blog" className="inline-flex min-h-11 items-center text-primary underline">
          ← Voltar ao blog
        </Link>
        {state === "loading" && <p className="mt-8 text-muted-foreground">Carregando post…</p>}
        {state === "missing" && (
          <Card className="mt-8 border-border/60 p-6">
            <h1 className="text-2xl font-bold">Post não encontrado</h1>
            <p className="mt-2 text-muted-foreground">
              Este post não existe ou ainda não passou pela revisão editorial.
            </p>
          </Card>
        )}
        {state === "error" && (
          <Card className="mt-8 border-border/60 p-6">
            <p>Blog indisponível no momento.</p>
          </Card>
        )}
        {state === "ok" && post && (
          <article>
            <p className="mt-4 text-sm text-muted-foreground">
              {BLOG_CATEGORY_LABELS[post.category]}
              {post.publishedAt
                ? ` · Publicado em ${new Date(post.publishedAt).toLocaleDateString("pt-BR")}`
                : ""}
            </p>
            <h1 className="mt-2 break-words text-2xl font-bold sm:text-3xl md:text-4xl">{post.title}</h1>

            <Card className="mt-6 border-border/60 p-4 sm:p-6">
              <h2 className="text-lg font-semibold">Resumo automático</h2>
              <p className="mt-2 leading-7 text-muted-foreground">{post.summary}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Resumo gerado automaticamente a partir da fonte coletada e revisado antes de
                publicar. Confira sempre a matéria original nos links abaixo.
              </p>
            </Card>

            <h2 className="mt-8 text-xl font-semibold">O que a fonte diz</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-7">
              {post.facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>

            {post.numbers.length > 0 && (
              <>
                <h2 className="mt-8 text-xl font-semibold">Números citados na fonte</h2>
                <ul className="mt-3 list-disc space-y-2 pl-5 leading-7">
                  {post.numbers.map((claim) => (
                    <li key={claim.excerpt}>
                      “{claim.excerpt}”{" "}
                      <a
                        href={safeHref(claim.sourceUrl)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline"
                      >
                        ver na fonte
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {post.inferences.length > 0 && (
              <>
                <h2 className="mt-8 text-xl font-semibold">Leitura e limites</h2>
                <ul className="mt-3 list-disc space-y-2 pl-5 leading-7">
                  {post.inferences.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </>
            )}

            {post.divergence && (
              <Card className="mt-8 border-border/60 p-4 sm:p-6">
                <h2 className="text-lg font-semibold">Divergência entre fontes</h2>
                <p className="mt-2 leading-7 text-muted-foreground">{post.divergence}</p>
              </Card>
            )}
            {post.counterpoint && (
              <Card className="mt-8 border-border/60 p-4 sm:p-6">
                <h2 className="text-lg font-semibold">Contraditório</h2>
                <p className="mt-2 leading-7 text-muted-foreground">{post.counterpoint}</p>
              </Card>
            )}
            {post.howItAffectsYou && (
              <Card className="mt-8 border-border/60 p-4 sm:p-6">
                <h2 className="text-lg font-semibold">Como isso te afeta?</h2>
                <p className="mt-2 leading-7 text-muted-foreground">{post.howItAffectsYou}</p>
              </Card>
            )}

            {(post.politicianSlugs.length > 0 || post.city) && (
              <>
                <h2 className="mt-8 text-xl font-semibold">Veja também</h2>
                <ul className="mt-3 space-y-2">
                  {post.politicianSlugs.map((politicianSlug) => (
                    <li key={politicianSlug}>
                      <Link
                        to={`/politicos/${politicianSlug}`}
                        className="inline-flex min-h-11 items-center text-primary underline"
                      >
                        Perfil do político citado
                      </Link>
                    </li>
                  ))}
                  {post.city && (
                    <li>
                      <Link
                        to={`/municipio/${post.city.uf}/${post.city.ibgeId}`}
                        className="inline-flex min-h-11 items-center text-primary underline"
                      >
                        Página de {post.city.name} ({post.city.uf})
                      </Link>
                    </li>
                  )}
                </ul>
              </>
            )}

            <h2 className="mt-8 text-xl font-semibold">Fontes</h2>
            <ul className="mt-3 space-y-2 leading-7">
              {post.sources.map((source) => (
                <li key={source.url}>
                  <a
                    href={safeHref(source.url)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline"
                  >
                    {source.sourceName}
                  </a>{" "}
                  ({source.kind === "oficial" ? "fonte oficial" : "imprensa — camada rotulada"})
                  {source.publishedAt
                    ? ` · ${new Date(source.publishedAt).toLocaleDateString("pt-BR")}`
                    : ""}
                </li>
              ))}
            </ul>

            <p className="mt-8 flex flex-wrap gap-3">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`${post.title} ${shareUrl}`)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center rounded-full border border-border px-4"
              >
                Compartilhar no WhatsApp
              </a>
              <button
                type="button"
                className="min-h-11 rounded-full border border-border px-4"
                onClick={() => void navigator.clipboard?.writeText(shareUrl)}
              >
                Copiar link
              </button>
            </p>
          </article>
        )}
      </main>
    </div>
  );
}
