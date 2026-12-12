import { RequestHandler } from "express";
import { fetchSafeRemoteImage } from "../security/remoteImage";
import { safeErrorMessage } from "../security/errors";
import {
  getPoliticianBySlug,
  getPoliticianInitialBySlug,
  getPoliticianEntityResolution,
  getPoliticianFacets,
  getPoliticianPhotoContextBySlug,
  getPoliticianPhotoUrlBySlug,
  getPoliticianSectionsBySlug,
  listPoliticians,
  updatePoliticianPhotoUrlBySlug,
} from "../postgres/politiciansReadAdapter";
import { getPoliticianVotesBySlug } from "../postgres/politicianVotesAdapter";
import { getPoliticianLegalEventsBySlug } from "../postgres/politicianLegalEventsAdapter";
import { resolveOfficialPoliticianPhoto } from "../postgres/officialPhotoResolver";
import { fetchWikipediaPhotoByName } from "../postgres/wikipediaPhoto";
import { resolvePhotoByCargoAndNome } from "../postgres/photoSearchPipeline";
import { getPgPool } from "../postgres/client";
import { buildAssetSection, buildMultiYearDonationSection } from "../postgres/tseFichaSections";

/**
 * Expõe na ficha o TSE que já está no banco e não chegava: doações de todos
 * os anos importados (o adaptador expunha só a coleta mais recente) e bens
 * com tipo/maiores itens (antes só o total por ano). Falha aqui não derruba
 * a ficha: mantém as seções originais e registra o erro.
 */
async function enrichTseSections(
  slug: string,
  sections: { patrimonioDeclarado?: unknown; doacoesRecebidas?: unknown },
) {
  try {
    const pool = getPgPool();
    const [donations, assetTotals, assetDetails] = await Promise.all([
      pool.query(
        `SELECT fv.field_value_json, fv.source_url FROM politician_field_values fv
           JOIN politicians p ON p.id = fv.politician_id
          WHERE p.slug = $1 AND fv.field_key IN ('doacoes_recebidas', 'doacoesRecebidas')
          ORDER BY fv.collected_at DESC, fv.id DESC`,
        [slug],
      ),
      pool.query(
        `SELECT a.asset_year, a.declared_total, a.source_url FROM politician_assets a
           JOIN politicians p ON p.id = a.politician_id
          WHERE p.slug = $1 ORDER BY a.asset_year DESC`,
        [slug],
      ),
      pool.query(
        `SELECT fv.field_value_json, fv.source_url FROM politician_field_values fv
           JOIN politicians p ON p.id = fv.politician_id
          WHERE p.slug = $1 AND fv.field_key = 'patrimonio_bens_detalhe'
          ORDER BY fv.collected_at DESC, fv.id DESC`,
        [slug],
      ),
    ]);
    const donationSection = buildMultiYearDonationSection(donations.rows);
    if (donationSection) sections.doacoesRecebidas = donationSection;
    const assetSection = buildAssetSection(assetTotals.rows, assetDetails.rows);
    if (assetSection) sections.patrimonioDeclarado = assetSection;
  } catch (error) {
    console.error("Erro ao enriquecer seções TSE da ficha:", error);
  }
}

const FALLBACK_POLITICIAN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" rx="40" fill="#0f172a"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#e2e8f0" font-family="Arial, sans-serif" font-size="110" font-weight="700">PF</text></svg>`;

function looksLikeAvatarUrl(url: string | null) {
  if (!url) return false;
  const normalized = url.toLowerCase();
  return normalized.includes("ui-avatars.com") || normalized.startsWith("data:image/svg+xml");
}

function normalizeOfficeTitle(value: string | null | undefined) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function shouldUseSearchPipeline(context?: { source?: string | null } | null) {
  return !context?.source?.startsWith("tse_consulta_cand_");
}

function shouldUseWikipediaFallback(
  context?: { source?: string | null; officeTitle?: string | null } | null,
) {
  if (!context?.source?.startsWith("tse_consulta_cand_")) {
    return true;
  }

  const officeTitle = normalizeOfficeTitle(context.officeTitle);
  return officeTitle !== "VEREADOR" && officeTitle !== "PREFEITO" && officeTitle !== "VICE-PREFEITO";
}

function shouldRedirectPhotoUrl(url: string | null) {
  if (!url) return false;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "upload.wikimedia.org" || host.endsWith(".wikimedia.org");
  } catch {
    return false;
  }
}

export const getPoliticians: RequestHandler = async (req, res) => {
  try {
    const filters = {
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      party: typeof req.query.party === "string" ? req.query.party : undefined,
      state: typeof req.query.state === "string" ? req.query.state : undefined,
      house: typeof req.query.house === "string" ? req.query.house : undefined,
      activeOnly: req.query.activeOnly === "true",
      sort: ["relevance", "name", "office"].includes(String(req.query.sort)) ? req.query.sort as "relevance" | "name" | "office" : "relevance" as const,
      page:
        typeof req.query.page === "string" && Number.isFinite(Number(req.query.page))
          ? Number(req.query.page)
          : undefined,
      pageSize:
        typeof req.query.pageSize === "string" && Number.isFinite(Number(req.query.pageSize))
          ? Number(req.query.pageSize)
          : undefined,
    };
    const [data, facets] = await Promise.all([listPoliticians(filters), getPoliticianFacets()]);

    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    res.json({ items: data.items, meta: data.meta, facets });
  } catch (error) {
    console.error("Erro ao listar políticos:", error);
    res.status(500).json({ error: "Erro ao listar políticos." });
  }
};

export const getPoliticianDetail: RequestHandler = async (req, res) => {
  try {
    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const enrich =
      req.query.enrich === "full" || req.query.enrich === "true" || req.query.enrich === "1"
        ? "full"
        : "default";
    const data = await getPoliticianBySlug(slug, { enrich });

    if (!data) {
      res.status(404).json({ error: "Político não encontrado." });
      return;
    }

    await enrichTseSections(slug, data.detalhe);
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(data);
  } catch (error) {
    console.error("Erro ao carregar dossiê do político:", error);
    res.status(500).json({ error: "Erro ao carregar dossiê do político." });
  }
};

export const getPoliticianVotes: RequestHandler = async (req, res) => {
  try {
    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const votes = await getPoliticianVotesBySlug(slug, {
      choice: typeof req.query.escolha === "string" ? req.query.escolha : undefined,
      house: typeof req.query.casa === "string" ? req.query.casa : undefined,
      year: Number.isInteger(Number(req.query.ano)) && req.query.ano ? Number(req.query.ano) : undefined,
    });
    res.setHeader("Cache-Control", "public, max-age=60");
    res.json(votes);
  } catch (error) {
    console.error("Erro ao carregar votos do político:", error);
    res.status(500).json({ error: "Erro ao carregar votos do político." });
  }
};

export const getPoliticianLegalEvents: RequestHandler = async (req, res) => {
  try {
    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const events = await getPoliticianLegalEventsBySlug(slug);
    res.setHeader("Cache-Control", "public, max-age=60");
    res.json(events);
  } catch (error) {
    console.error("Erro ao carregar alertas do político:", error);
    res.status(500).json({ error: "Erro ao carregar alertas do político." });
  }
};

export const getPoliticianInitial: RequestHandler = async (req, res) => {
  try {
    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const data = await getPoliticianInitialBySlug(slug);

    if (!data) {
      res.status(404).json({ error: "Politico nao encontrado." });
      return;
    }

    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(data);
  } catch (error) {
    console.error("Erro ao carregar resumo inicial do politico:", error);
    res.status(500).json({ error: "Erro ao carregar resumo inicial do politico." });
  }
};

export const getPoliticianSections: RequestHandler = async (req, res) => {
  try {
    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const data = await getPoliticianSectionsBySlug(slug);

    if (!data) {
      res.status(404).json({ error: "Politico nao encontrado." });
      return;
    }

    await enrichTseSections(slug, data.sections);
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(data);
  } catch (error) {
    console.error("Erro ao carregar secoes do politico:", error);
    res.status(500).json({ error: "Erro ao carregar secoes do politico." });
  }
};

export const getPoliticianResolver: RequestHandler = async (req, res) => {
  try {
    const query = typeof req.query.query === "string" ? req.query.query : "";
    const data = await getPoliticianEntityResolution(query);
    res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=300");
    res.json(data);
  } catch (error) {
    console.error("Erro ao resolver entidade politica:", error);
    res.status(500).json({ error: "Erro ao resolver entidade politica." });
  }
};

export const getPoliticianPhoto: RequestHandler = async (req, res) => {
  try {
    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    let photoUrl = await getPoliticianPhotoUrlBySlug(slug);

    if (!photoUrl || looksLikeAvatarUrl(photoUrl)) {
      const context = await getPoliticianPhotoContextBySlug(slug);
      const politicianName = context?.fullName || context?.displayName || null;
      const officialPhoto =
        context && !looksLikeAvatarUrl(context.photoUrl)
          ? context.photoUrl
          : context
            ? await resolveOfficialPoliticianPhoto(context)
            : null;

      if (officialPhoto) {
        photoUrl = officialPhoto;
        try {
          await updatePoliticianPhotoUrlBySlug(slug, officialPhoto);
        } catch {
          // Non-blocking cache persist: photo still served in this request.
        }
      }

      if ((!photoUrl || looksLikeAvatarUrl(photoUrl)) && shouldUseSearchPipeline(context)) {
        const queryName = context?.fullName || context?.displayName || null;
        const queryCargo = context?.officeTitle || "politico";

        if (queryName) {
          const searchedPhoto = await resolvePhotoByCargoAndNome(queryName, queryCargo, {
            idPolitico: context?.id,
            sourceSlug: slug,
            persist: true,
          });

          if (searchedPhoto.image_url) {
            photoUrl = searchedPhoto.image_url;
          }
        }
      }

      if ((!photoUrl || looksLikeAvatarUrl(photoUrl)) && politicianName && shouldUseWikipediaFallback(context)) {
        const namedPhoto = await fetchWikipediaPhotoByName(politicianName);
        if (namedPhoto) {
          photoUrl = namedPhoto;
          try {
            await updatePoliticianPhotoUrlBySlug(slug, namedPhoto, {
              query: context?.officeTitle && politicianName ? `${context.officeTitle} ${politicianName}` : null,
              status: "fallback",
              confidence: 65,
            });
          } catch {
            // Non-blocking cache persist: photo still served in this request.
          }
        }
      }

      if (looksLikeAvatarUrl(photoUrl)) {
        photoUrl = null;
      }
    }

    if (!photoUrl) {
      res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=21600");
      res.status(200).send(FALLBACK_POLITICIAN_SVG);
      return;
    }

    if (shouldRedirectPhotoUrl(photoUrl)) {
      res.setHeader("Cache-Control", "public, max-age=21600, stale-while-revalidate=86400");
      res.redirect(302, photoUrl);
      return;
    }

    try {
      const image = await fetchSafeRemoteImage(photoUrl);

      res.setHeader("Content-Type", image.contentType);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=21600, stale-while-revalidate=86400");
      res.status(200).send(image.buffer);
      return;
    } catch {
      const context = await getPoliticianPhotoContextBySlug(slug);
      const politicianName = context?.fullName || context?.displayName || null;

      if (politicianName && shouldUseSearchPipeline(context)) {
        const searchedPhoto = await resolvePhotoByCargoAndNome(politicianName, context?.officeTitle || "politico", {
          idPolitico: context?.id,
          sourceSlug: slug,
          persist: true,
        });

        if (searchedPhoto.image_url) {
          try {
            const image = await fetchSafeRemoteImage(searchedPhoto.image_url);

            res.setHeader("Content-Type", image.contentType);
            res.setHeader("X-Content-Type-Options", "nosniff");
            res.setHeader("Cache-Control", "public, max-age=21600, stale-while-revalidate=86400");
            res.status(200).send(image.buffer);
            return;
          } catch {
            // Tenta fallback de Wikipedia se a imagem escolhida falhar no download final.
          }
        }
      }

      if (politicianName && shouldUseWikipediaFallback(context)) {
        const namedPhoto = await fetchWikipediaPhotoByName(politicianName);
        if (namedPhoto) {
          if (shouldRedirectPhotoUrl(namedPhoto)) {
            try {
              await updatePoliticianPhotoUrlBySlug(slug, namedPhoto, {
                query: context?.officeTitle ? `${context.officeTitle} ${politicianName}` : politicianName,
                status: "fallback",
                confidence: 65,
              });
            } catch {
              // Non-blocking cache persist: photo still served in this request.
            }

            res.setHeader("Cache-Control", "public, max-age=21600, stale-while-revalidate=86400");
            res.redirect(302, namedPhoto);
            return;
          }

          try {
            const image = await fetchSafeRemoteImage(namedPhoto);

            try {
              await updatePoliticianPhotoUrlBySlug(slug, namedPhoto, {
                query: context?.officeTitle ? `${context.officeTitle} ${politicianName}` : politicianName,
                status: "fallback",
                confidence: 65,
              });
            } catch {
              // Non-blocking cache persist: photo still served in this request.
            }

            res.setHeader("Content-Type", image.contentType);
            res.setHeader("X-Content-Type-Options", "nosniff");
            res.setHeader("Cache-Control", "public, max-age=21600, stale-while-revalidate=86400");
            res.status(200).send(image.buffer);
            return;
          } catch {
            // Fall through to SVG fallback.
          }
        }
      }

      res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=21600");
      res.status(200).send(FALLBACK_POLITICIAN_SVG);
      return;
    }
  } catch (error) {
    console.error("Erro ao resolver foto do político:", error);
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
    res.status(200).send(FALLBACK_POLITICIAN_SVG);
  }
};

export const postPoliticianPhotoSearch: RequestHandler = async (req, res) => {
  try {
    const nomeCompletoRaw = typeof req.body?.nome_completo === "string" ? req.body.nome_completo : "";
    const cargoRaw = typeof req.body?.cargo === "string" ? req.body.cargo : "";
    const idPoliticoRaw =
      typeof req.body?.id_politico === "string" || typeof req.body?.id_politico === "number"
        ? req.body.id_politico
        : null;

    const nomeCompleto = nomeCompletoRaw.trim();
    const cargo = cargoRaw.trim();

    if (!nomeCompleto || !cargo) {
      res.status(400).json({ error: "Campos obrigatorios: nome_completo e cargo" });
      return;
    }

    const payload = await resolvePhotoByCargoAndNome(nomeCompleto, cargo, {
      idPolitico: idPoliticoRaw,
      persist: Boolean(idPoliticoRaw),
    });

    res.json(payload);
  } catch (error) {
    console.error("Erro ao buscar foto do político:", error);
    res.status(500).json({
      error: safeErrorMessage(error, "Falha ao buscar foto do político."),
    });
  }
};
