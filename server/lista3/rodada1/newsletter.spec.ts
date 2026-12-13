import { describe, expect, it } from "vitest";
import type { ConteudoEntrada } from "./conteudo";
import {
  descadastrarAssinatura,
  enfileirarEdicaoLocal,
  gerarEdicaoNewsletter,
  registrarAssinatura,
  VERSAO_TEXTO_CONSENTIMENTO,
  type PedidoAssinatura,
} from "./newsletter";

const pedido = (extra: Partial<PedidoAssinatura> = {}): PedidoAssinatura => ({
  email: "Maria@Exemplo.com",
  cidade: "Campinas",
  optInExplicito: true,
  textoVersao: VERSAO_TEXTO_CONSENTIMENTO,
  consentidoEm: "2026-12-13T10:00:00Z",
  origem: "formulario_site",
  ...extra,
});

const conteudo = (extra: Partial<ConteudoEntrada> = {}): ConteudoEntrada => ({
  id: "c1",
  titulo: "Câmara aprova orçamento",
  resumo: "Resumo aprovado.",
  cidade: "Campinas",
  fonteNome: "Câmara Municipal",
  fonteUrl: "https://www.campinas.sp.leg.br/noticia",
  status: "aprovado",
  ...extra,
});

describe("newsletter da cidade", () => {
  it("sem opt-in explícito, assinatura é recusada", () => {
    const r = registrarAssinatura([], pedido({ optInExplicito: false }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(/opt-in explícito/);
  });

  it("deduplica e-mail+cidade e descadastro não reativa em silêncio", () => {
    const primeira = registrarAssinatura([], pedido());
    expect(primeira.ok).toBe(true);
    if (!primeira.ok) return;
    const repetida = registrarAssinatura([primeira.assinatura], pedido());
    expect(repetida.ok && repetida.jaExistia).toBe(true);

    const fora = descadastrarAssinatura(primeira.assinatura, "2026-12-13T12:00:00Z");
    expect(fora.status).toBe("descadastrada");
    // Mesmo consentimento antigo não reativa.
    const silenciosa = registrarAssinatura([fora], pedido());
    expect(silenciosa.ok).toBe(false);
    // Novo opt-in posterior reativa explicitamente.
    const nova = registrarAssinatura(
      [fora],
      pedido({ consentidoEm: "2026-12-14T09:00:00Z" }),
    );
    expect(nova.ok && nova.reativadaComNovoOptIn).toBe(true);
    expect(nova.ok && nova.assinatura.status).toBe("ativa");
  });

  it("edição só com conteúdo aprovado da cidade; sem aprovado, lacuna", () => {
    const env = gerarEdicaoNewsletter(
      [
        conteudo(),
        conteudo({ id: "c2", status: "rascunho", titulo: "Rascunho" }),
        conteudo({ id: "c3", cidade: "Santos", titulo: "Outra cidade" }),
        conteudo({ id: "c1", titulo: "Duplicado" }),
      ],
      { cidade: "Campinas", data: "2026-12-13" },
    );
    expect(env.dados.edicao?.itens.map((i) => i.id)).toEqual(["c1"]);
    expect(env.dados.edicao?.corpoTexto).toContain("Fonte: Câmara Municipal");
    expect(env.lacunas.join(" ")).toMatch(/fora do status "aprovado"/);

    const vazia = gerarEdicaoNewsletter([conteudo({ status: "em_revisao" })], {
      cidade: "Campinas",
      data: "2026-12-13",
    });
    expect(vazia.status).toBe("lacuna");
    expect(vazia.dados.edicao).toBeNull();
  });

  it("outbox local deduplicada, só ativas da cidade, canal externo recusado", () => {
    const env = gerarEdicaoNewsletter([conteudo()], { cidade: "Campinas", data: "2026-12-13" });
    const edicao = env.dados.edicao!;
    const ativa = registrarAssinatura([], pedido());
    const outraCidade = registrarAssinatura([], pedido({ email: "a@b.com", cidade: "Santos" }));
    if (!ativa.ok || !outraCidade.ok) throw new Error("setup");
    const descadastrada = descadastrarAssinatura(
      { ...ativa.assinatura, id: "nl-fora", email: "fora@exemplo.com" },
      "2026-12-13T12:00:00Z",
    );
    const assinaturas = [ativa.assinatura, outraCidade.assinatura, descadastrada];

    const fila = enfileirarEdicaoLocal(edicao, assinaturas, [], {
      agora: "2026-12-13T13:00:00Z",
    });
    expect(fila.ok && fila.novos).toHaveLength(1);
    if (fila.ok) {
      expect(fila.novos[0].status).toBe("na_fila_local");
      expect(fila.novos[0].destinatarioMascarado).toBe("m***@exemplo.com");
      expect(JSON.stringify(fila.novos)).not.toContain("maria@exemplo.com");
      const deNovo = enfileirarEdicaoLocal(edicao, assinaturas, fila.novos, {
        agora: "2026-12-13T14:00:00Z",
      });
      expect(deNovo.ok && deNovo.novos).toHaveLength(0);
    }
    const externo = enfileirarEdicaoLocal(edicao, assinaturas, [], {
      canal: "smtp",
      agora: "2026-12-13T13:00:00Z",
    });
    expect(externo.ok).toBe(false);
    if (!externo.ok) expect(externo.motivo).toMatch(/recusado/);
  });
});
