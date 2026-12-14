/**
 * Lista 50 · Rodada 2 (itens 11–20) — rotas da camada de ligação.
 * Ponto único de integração; o coordenador monta em server/index.ts:
 *   import { registerLista50Rodada2Routes } from "./lista50/rodada2";
 *   registerLista50Rodada2Routes(app, { ...loaders, autorizarFilaRevisao });
 * Rotas sob /api/lista50/rodada2 (leitura; nada é persistido, nenhum envio
 * externo):
 *   GET /perfil/:idOuSlug                    agregado 11,13–18 (blocos c/ lacuna)
 *   GET /perfil/:idOuSlug/ficha              11 ficha 30s
 *   GET /comparador?a=&b=                    12 lado a lado (mesma régua)
 *   GET /perfil/:idOuSlug/voto-decisivo      13
 *   GET /perfil/:idOuSlug/quem-financia?ano= 14 (só aresta documentada)
 *   GET /perfil/:idOuSlug/promessas          15 público (status c/ prova)
 *   GET /perfil/:idOuSlug/discurso-voto      16 público (sem rótulo automático)
 *   GET /perfil/:idOuSlug/linha-do-tempo     17 oficial × imprensa separados
 *   GET /perfil/:idOuSlug/card               18 metadados/disponibilidade
 *   GET /perfil/:idOuSlug/card.svg           18 SVG com fonte (422 sem dado)
 *   GET /busca?q=                            19 determinística, fora de escopo honesto
 *   GET /modo-eleicao?uf=&municipio=         20 calendário oficial TSE
 *   GET /fila-revisao/:idOuSlug              15+16 fila editorial (GATED: 403
 *                                            sem autorizarFilaRevisao)
 * Sem loaders, leitura responde lacuna nomeada (200), nunca dado inventado.
 */
import { Router, type Express, type Request, type Response } from "express";
import {
  hojePadrao, tentarLoader,
  type IdentidadePerfil, type Lista50Rodada2Deps,
} from "./contratos";
import {
  blocoCard, blocoDiscursoVoto, blocoFicha30s, blocoLinhaDoTempo,
  blocoPromessas, blocoQuemFinancia, blocoVotoDecisivo,
  montarCardLigado, montarComparadorLigado, montarPerfilLigado,
} from "./perfil";
import { ligarDiscursoVoto, ligarPromessas } from "./revisao";
import { montarModoEleicao } from "./eleicao";
import { buscarLigado } from "./busca";

export * from "./contratos";
export * from "./perfil";
export * from "./revisao";
export * from "./eleicao";
export * from "./busca";

const q = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/**
 * Sem resolverIdentidade, o parâmetro é usado como id E slug, com a lacuna
 * dita no payload. Com resolver e retorno null: perfil não existe (404).
 */
async function resolver(
  deps: Lista50Rodada2Deps, idOuSlug: string,
): Promise<{ identidade: IdentidadePerfil; lacunaIdentidade: string | null } | null> {
  if (!deps.resolverIdentidade) {
    return {
      identidade: { politicoId: idOuSlug, slug: idOuSlug, nome: null },
      lacunaIdentidade: "Identidade não resolvida (resolverIdentidade não ligado): o parâmetro foi usado como id e slug; nome não afirmado.",
    };
  }
  const identidade = await deps.resolverIdentidade(idOuSlug);
  return identidade ? { identidade, lacunaIdentidade: null } : null;
}

export function createLista50Rodada2Router(deps: Lista50Rodada2Deps = {}): Router {
  const r = Router();

  const comIdentidade = (
    handler: (id: IdentidadePerfil, lacunaIdentidade: string | null, req: Request, res: Response) => Promise<unknown>,
  ) => async (req: Request, res: Response) => {
    const resolvido = await resolver(deps, String(req.params.idOuSlug));
    if (!resolvido) {
      return res.status(404).json({
        status: "lacuna",
        lacuna: "Perfil não encontrado nesta base para o id/slug informado.",
      });
    }
    return handler(resolvido.identidade, resolvido.lacunaIdentidade, req, res);
  };

  r.get("/perfil/:idOuSlug", comIdentidade(async (id, lacunaIdentidade, _req, res) => {
    const perfil = await montarPerfilLigado(deps, id);
    return res.json({ ...perfil, lacunaIdentidade });
  }));

  r.get("/perfil/:idOuSlug/ficha", comIdentidade(async (id, lac, _req, res) =>
    res.json({ ...(await blocoFicha30s(deps, id)), lacunaIdentidade: lac })));

  r.get("/comparador", async (req, res) => {
    const a = q(req.query.a), b = q(req.query.b);
    if (!a || !b || a === b) {
      return res.status(400).json({
        status: "erro",
        motivo: "Informe dois perfis diferentes (?a=<idOuSlug>&b=<idOuSlug>) para comparar na mesma régua.",
      });
    }
    const carregar = (idOuSlug: string) => tentarLoader(
      deps.carregarPerfilComparavel ? () => deps.carregarPerfilComparavel!(idOuSlug) : undefined,
      "Loader do comparador não ligado (carregarPerfilComparavel).",
    );
    const [ra, rb] = await Promise.all([carregar(a), carregar(b)]);
    const dados = montarComparadorLigado(ra.valor ?? null, rb.valor ?? null);
    return res.json({
      item: 12, titulo: "Comparador lado a lado",
      estado: dados.a && dados.b ? (dados.lacunas.length ? "parcial" : "com-dado") : "lacuna",
      ...dados,
      lacunas: [...new Set([
        ...(ra.lacuna ? [ra.lacuna] : []), ...(rb.lacuna ? [rb.lacuna] : []), ...dados.lacunas,
      ])],
    });
  });

  r.get("/perfil/:idOuSlug/voto-decisivo", comIdentidade(async (id, lac, _req, res) =>
    res.json({ ...(await blocoVotoDecisivo(deps, id)), lacunaIdentidade: lac })));

  r.get("/perfil/:idOuSlug/quem-financia", comIdentidade(async (id, lac, req, res) => {
    const anoBruto = q(req.query.ano);
    const ano = anoBruto === undefined ? undefined : Number(anoBruto);
    if (ano !== undefined && (!Number.isInteger(ano) || ano < 1988 || ano > 2100))
      return res.status(400).json({ status: "erro", motivo: "ano deve ser um ano de eleição válido" });
    return res.json({ ...(await blocoQuemFinancia(deps, id, ano)), lacunaIdentidade: lac });
  }));

  r.get("/perfil/:idOuSlug/promessas", comIdentidade(async (id, lac, _req, res) =>
    res.json({ ...(await blocoPromessas(deps, id)), lacunaIdentidade: lac })));

  r.get("/perfil/:idOuSlug/discurso-voto", comIdentidade(async (id, lac, _req, res) =>
    res.json({ ...(await blocoDiscursoVoto(deps, id)), lacunaIdentidade: lac })));

  r.get("/perfil/:idOuSlug/linha-do-tempo", comIdentidade(async (id, lac, _req, res) =>
    res.json({ ...(await blocoLinhaDoTempo(deps, id)), lacunaIdentidade: lac })));

  r.get("/perfil/:idOuSlug/card", comIdentidade(async (id, lac, req, res) =>
    res.json({ ...(await blocoCard(deps, id, q(req.query.votacaoId))), lacunaIdentidade: lac })));

  r.get("/perfil/:idOuSlug/card.svg", comIdentidade(async (id, _lac, req, res) => {
    const { valor } = await tentarLoader(
      deps.carregarVotoCard ? () => deps.carregarVotoCard!(id.politicoId, q(req.query.votacaoId)) : undefined,
      "Loader do voto do card não ligado.",
    );
    const card = montarCardLigado(valor ?? null);
    if (!card.disponivel) {
      return res.status(422).json({
        status: "lacuna", lacuna: card.lacuna, faltantes: card.faltantes,
      });
    }
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${card.fileName}"`);
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(card.svg);
  }));

  r.get("/busca", async (req, res) => {
    const resultado = await buscarLigado(deps, req.query.q);
    if (!resultado.ok) {
      return res.status(400).json({
        status: "erro", motivo: resultado.motivo,
        perguntasSuportadas: resultado.perguntasSuportadas,
      });
    }
    return res.json(resultado.resposta);
  });

  r.get("/modo-eleicao", async (req, res) => {
    const uf = q(req.query.uf)?.toUpperCase() ?? null;
    if (uf !== null && !/^[A-Z]{2}$/.test(uf))
      return res.status(400).json({ status: "erro", motivo: "UF inválida (duas letras)." });
    // Dado pessoal nunca é aceito aqui (título/CPF/nome): só UF e município.
    const pessoais = ["tituloEleitor", "cpf", "nome", "zona", "secao"]
      .filter((campo) => req.query[campo] !== undefined);
    if (pessoais.length) {
      return res.status(400).json({
        status: "erro",
        motivo: `Não coletamos dado pessoal para o modo eleição (campo recusado: ${pessoais.join(", ")}). Consulte seu local de votação no canal oficial do TSE/TRE.`,
      });
    }
    return res.json(await montarModoEleicao(deps, { uf, municipio: q(req.query.municipio) ?? null }));
  });

  // Fila de revisão editorial (15+16): gated, nunca pública por padrão.
  r.get("/fila-revisao/:idOuSlug", async (req, res) => {
    const autorizado = deps.autorizarFilaRevisao
      ? await deps.autorizarFilaRevisao(req as { headers: Record<string, unknown> })
      : false;
    if (!autorizado) {
      return res.status(403).json({
        status: "erro",
        motivo: "Fila de revisão editorial é interna: exige autorização do coordenador (autorizarFilaRevisao, ex.: sessão admin).",
      });
    }
    const resolvido = await resolver(deps, String(req.params.idOuSlug));
    if (!resolvido)
      return res.status(404).json({ status: "lacuna", lacuna: "Perfil não encontrado nesta base." });
    const { slug } = resolvido.identidade;
    const [promessas, pares] = await Promise.all([
      tentarLoader(
        deps.carregarPromessas ? () => deps.carregarPromessas!(slug) : undefined,
        "Loader de promessas não ligado.",
      ),
      tentarLoader(
        deps.carregarDiscursoVoto ? () => deps.carregarDiscursoVoto!(slug) : undefined,
        "Loader de discurso×voto não ligado.",
      ),
    ]);
    return res.json({
      identidade: resolvido.identidade,
      promessas: {
        fila: ligarPromessas(promessas.valor ?? [], hojePadrao(deps)).fila,
        lacunaLoader: promessas.lacuna,
      },
      discursoVoto: {
        fila: ligarDiscursoVoto(pares.valor ?? []).fila,
        lacunaLoader: pares.lacuna,
      },
      aviso: "Fila interna: nada aqui muda status ou leitura sozinho; toda transição exige evidência + revisor identificado (+ contraditório quando terminal).",
    });
  });

  return r;
}

export function registerLista50Rodada2Routes(app: Express, deps: Lista50Rodada2Deps = {}): void {
  app.use("/api/lista50/rodada2", createLista50Rodada2Router(deps));
}
