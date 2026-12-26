import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { Card } from "@/components/ui/card";
import { BLOG_CATEGORIES, BLOG_CATEGORY_LABELS, type BlogCategory, type BlogPost } from "@shared/blog";

/**
 * Blog automatizado: lista só posts publicados após revisão editorial.
 * Resumo automático é rotulado; fonte oficial e imprensa são distinguidas.
 */
export default function Blog() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [category, setCategory] = useState<BlogCategory | "">("");
  const [search, setSearch] = useState("");
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");

  useEffect(() => {
    const params = new URLSearchParams();
    if (category) params.set("categoria", category);
    if (search.trim()) params.set("q", search.trim());
    setState("loading");
    fetch(`/api/blog?${params.toString()}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const data = (await response.json()) as { posts: BlogPost[] };
        setPosts(data.posts);
        setState("ok");
      })
      .catch(() => setState("error"));
  }, [category, search]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="mx-auto max-w-5xl px-4 pb-16 pt-28 md:px-6">
        <h1 className="text-3xl font-bold md:text-4xl">Blog TransparênciaBR</h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          Notícias coletadas de fontes identificadas, com resumo automático rotulado, fontes com
          link e revisão editorial antes de publicar. Investigação noticiada não é condenação.
        </p>
        <p className="mt-2">
          <a href="/blog/rss.xml" className="inline-flex min-h-11 items-center text-primary underline">
            Assinar o RSS do blog
          </a>
        </p>

        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Categorias do blog">
          <button
            type="button"
            onClick={() => setCategory("")}
            className="min-h-11 rounded-full border border-border px-4"
            aria-pressed={category === ""}
          >
            Todas
          </button>
          {BLOG_CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className="min-h-11 rounded-full border border-border px-4"
              aria-pressed={category === item}
            >
              {BLOG_CATEGORY_LABELS[item]}
            </button>
          ))}
        </div>

        <label className="mt-4 block">
          <span className="text-sm text-muted-foreground">Buscar no blog</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3"
            placeholder="Tema, cidade ou nome citado"
          />
        </label>

        {state === "loading" && <p role="status" className="mt-8 text-muted-foreground">Carregando posts…</p>}
        {state === "error" && (
          <Card className="mt-8 border-border/60 p-6">
            <p role="alert">Blog indisponível no momento. Nenhum post é exibido sem a base de dados.</p>
          </Card>
        )}
        {state === "ok" && posts.length === 0 && (
          <Card className="mt-8 border-border/60 p-6">
            <h2 className="text-xl font-semibold">Nenhum post publicado ainda</h2>
            <p className="mt-2 leading-7 text-muted-foreground">
              Os rascunhos coletados automaticamente só aparecem aqui depois de revisão editorial
              registrada. Sem revisor, nada publica.
            </p>
          </Card>
        )}

        <div className="mt-8 grid gap-4">
          {posts.map((post) => (
            <Card key={post.slug} className="border-border/60 p-4 sm:p-6">
              <p className="text-sm text-muted-foreground">
                {BLOG_CATEGORY_LABELS[post.category]}
                {post.publishedAt
                  ? ` · ${new Date(post.publishedAt).toLocaleDateString("pt-BR")}`
                  : ""}
                {post.sources[0]
                  ? ` · Fonte: ${post.sources[0].sourceName} (${post.sources[0].kind === "oficial" ? "oficial" : "imprensa"})`
                  : ""}
              </p>
              <h2 className="mt-2 break-words text-xl font-semibold">
                <Link to={`/blog/${post.slug}`} className="underline-offset-4 hover:underline">
                  {post.title}
                </Link>
              </h2>
              <p className="mt-2 leading-7 text-muted-foreground">
                <span className="font-medium text-foreground">Resumo automático: </span>
                {post.summary}
              </p>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
