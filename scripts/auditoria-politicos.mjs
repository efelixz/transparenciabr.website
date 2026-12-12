/**
 * Auditoria repetível de completude de perfis de políticos (somente GET).
 *
 * Uso:
 *   node scripts/auditoria-politicos.mjs                     # 10 alvo + substitutos
 *   node scripts/auditoria-politicos.mjs --grupo 50          # próximos 50
 *   node scripts/auditoria-politicos.mjs --grupo todos --json /tmp/auditoria.json --md /tmp/auditoria.md
 *   node scripts/auditoria-politicos.mjs --nomes "Nikolas Ferreira,Erika Hilton"
 *   node scripts/auditoria-politicos.mjs --base http://127.0.0.1:8080
 *
 * Regras:
 * - Só faz GET na API pública (busca, detalhe, votos, alertas, evidências,
 *   score e foto). Nunca escreve, nunca usa credencial.
 * - Sequencial com pausa entre requisições para não pressionar a produção.
 * - A saída resume presença/ausência de campos; não despeja CPF, e-mail nem
 *   o JSON completo dos perfis.
 * - "Não encontrado" exige ausência de correspondência exata de nome na
 *   busca (ex.: buscar "Lula" e achar "Lula da Fonte" NÃO conta como achado).
 */

const DEFAULT_BASE = "https://transparenciabr.website";
const DELAY_MS = 350;

/** Lista-alvo: os 10 de maior relevância pelos critérios de docs/AUDITORIA_10_POLITICOS.md. */
export const ALVO_10 = [
  ["Luiz Inácio Lula da Silva", "presidente da República"],
  ["Jair Bolsonaro", "ex-presidente da República"],
  ["Fernando Haddad", "ministro da Fazenda no ciclo 2023-2026"],
  ["Tarcísio de Freitas", "governador de SP"],
  ["Hugo Motta", "presidente da Câmara"],
  ["Davi Alcolumbre", "presidente do Senado"],
  ["Arthur Lira", "ex-presidente da Câmara, deputado"],
  ["Sergio Moro", "senador, ex-ministro e ex-juiz"],
  ["Nikolas Ferreira", "deputado de alta visibilidade"],
  ["Erika Hilton", "deputada de alta visibilidade"],
];

/** Substitutos auditáveis quando um alvo não existe na base (mesmos critérios, próximos da fila). */
export const SUBSTITUTOS = [
  ["Hamilton Mourão", "ex-vice-presidente, senador"],
  ["Flávio Bolsonaro", "senador de alta visibilidade"],
  ["Gleisi Hoffmann", "ministra no ciclo 2023-2026, registro de deputada na base"],
  ["Marina Silva", "ministra no ciclo 2023-2026, registro de deputada na base"],
];

/** Próximos 50 pelo mesmo critério (ministros com registro parlamentar, lideranças, alta visibilidade). */
export const PROXIMOS_50 = [
  ["Sônia Guajajara", "ministro(a) no ciclo 2023-2026, registro de deputada"],
  ["Alexandre Padilha", "ministro(a) no ciclo 2023-2026, registro de deputado"],
  ["Alexandre Silveira", "ministro(a) no ciclo 2023-2026, registro de senador"],
  ["Carlos Fávaro", "ministro(a) no ciclo 2023-2026, registro de senador"],
  ["Camilo Santana", "ministro(a) no ciclo 2023-2026, registro de senador"],
  ["Renan Filho", "ministro(a) no ciclo 2023-2026, registro de senador"],
  ["Silvio Costa Filho", "ministro(a) no ciclo 2023-2026, registro de deputado"],
  ["Paulo Teixeira", "ministro(a) no ciclo 2023-2026, registro de deputado"],
  ["Luiz Marinho", "ministro(a) no ciclo 2023-2026, registro de deputado"],
  ["Macaé Evaristo", "ministro(a) no ciclo 2023-2026, registro de deputada"],
  ["Randolfe Rodrigues", "senador, liderança do governo"],
  ["Renan Calheiros", "senador, ex-presidente do Senado"],
  ["Omar Aziz", "senador, ex-governador"],
  ["Eduardo Braga", "senador, ex-governador e ex-ministro"],
  ["Jaques Wagner", "senador, ex-governador e ex-ministro"],
  ["Humberto Costa", "senador, ex-ministro"],
  ["Paulo Paim", "senador histórico"],
  ["Fabiano Contarato", "senador de alta visibilidade"],
  ["Alessandro Vieira", "senador de alta visibilidade"],
  ["Eliziane Gama", "senadora de alta visibilidade"],
  ["Rogério Marinho", "senador, ex-ministro, liderança da oposição"],
  ["Marcos Rogério", "senador de alta visibilidade"],
  ["Eduardo Girão", "senador de alta visibilidade"],
  ["Jorge Seif", "senador, ex-secretário nacional"],
  ["Damares Alves", "senadora, ex-ministra"],
  ["Magno Malta", "senador de alta visibilidade"],
  ["Romário", "senador, ex-atleta de projeção nacional"],
  ["Astronauta Marcos Pontes", "senador, ex-ministro"],
  ["Mara Gabrilli", "senadora de projeção nacional"],
  ["Cleitinho", "senador de alta visibilidade"],
  ["Lindbergh Farias", "deputado, liderança partidária"],
  ["Sóstenes Cavalcante", "deputado, liderança partidária"],
  ["Marcel van Hattem", "deputado de alta visibilidade"],
  ["Kim Kataguiri", "deputado de alta visibilidade"],
  ["Tabata Amaral", "deputada de alta visibilidade"],
  ["André Janones", "deputado de alta visibilidade"],
  ["Talíria Petrone", "deputada, liderança partidária"],
  ["Sâmia Bomfim", "deputada de alta visibilidade"],
  ["Glauber Braga", "deputado de alta visibilidade"],
  ["Benedita da Silva", "deputada histórica, ex-governadora"],
  ["Jandira Feghali", "deputada histórica"],
  ["Amom Mandel", "deputado de alta visibilidade"],
  ["Duda Salabert", "deputada de alta visibilidade"],
  ["Célia Xakriabá", "deputada de projeção nacional"],
  ["Carlos Jordy", "deputado, liderança partidária"],
  ["Gustavo Gayer", "deputado de alta visibilidade"],
  ["André Fernandes", "deputado de alta visibilidade"],
  ["Maurício Marcon", "deputado de alta visibilidade"],
  ["Gilvan da Federal", "deputado de alta visibilidade"],
  ["Zé Trovão", "deputado de alta visibilidade"],
];

/** Reservas: entram se alguém dos 50 não existir na base. */
export const RESERVAS = [
  ["Fernanda Melchionna", "deputada de alta visibilidade"],
  ["Chico Alencar", "deputado histórico"],
  ["Orlando Silva", "deputado, ex-ministro"],
  ["Alice Portugal", "deputada histórica"],
  ["Eduardo Bolsonaro", "deputado de alta visibilidade"],
  ["Carlos Viana", "senador, jornalista de projeção"],
  ["Jorge Kajuru", "senador, jornalista de projeção"],
  ["Styvenson Valentim", "senador de alta visibilidade"],
  ["Plínio Valério", "senador"],
  ["Esperidião Amin", "senador, ex-governador"],
];

const SECOES = [
  "patrimonioDeclarado", "doacoesRecebidas", "presencaPlenario", "usoDeVerbaPublica",
  "votacoesEComportamento", "historico", "cargosPoliticos", "filiacao",
  "desempenhoEleitoral", "empresasLigadas", "contratosPublicos", "processos",
];

export function normalizeName(value) {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
}

const PLACEHOLDER = /^(nao|não)\s+(informad|divulgad|integrad)|em triagem|em coleta|pendente|dados não disponíveis/i;

export function isFilled(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === "number") return Number.isFinite(value);
  const text = String(value).trim();
  return text.length > 0 && !PLACEHOLDER.test(text);
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function getJson(base, path) {
  try {
    const res = await fetch(`${base}${path}`, {
      headers: { "user-agent": "TransparenciaBR-auditoria-politicos/1.0" },
      signal: AbortSignal.timeout(30000),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* corpo não-JSON */ }
    return { status: res.status, json, bytes: text.length };
  } catch (error) {
    return { status: 0, json: null, bytes: 0, erro: String(error?.message || error) };
  } finally {
    await sleep(DELAY_MS);
  }
}

async function getFoto(base, slug) {
  try {
    const res = await fetch(`${base}/api/politicos/${encodeURIComponent(slug)}/foto`, {
      headers: { "user-agent": "TransparenciaBR-auditoria-politicos/1.0" },
      signal: AbortSignal.timeout(30000),
    });
    const tipo = res.headers.get("content-type") || "";
    await res.body?.cancel().catch(() => undefined);
    return { status: res.status, tipo, urlFinal: res.url };
  } catch (error) {
    return { status: 0, tipo: "", erro: String(error?.message || error) };
  } finally {
    await sleep(DELAY_MS);
  }
}

/** Resume um detalhe em checklist de campos (sem dados pessoais desnecessários). */
export function summarizeDetail(detail) {
  const d = detail?.detalhe || {};
  const secoes = {};
  for (const key of SECOES) {
    const s = d[key];
    secoes[key] = s ? `${s.status}:${Array.isArray(s.itens) ? s.itens.length : 0}` : "ausente";
  }
  const campos = {
    fotoUrl: isFilled(detail?.fotoUrl),
    cargo: isFilled(detail?.cargo),
    partido: isFilled(detail?.partido),
    partidoNome: isFilled(detail?.partidoNome),
    uf: isFilled(detail?.estado),
    regiao: isFilled(detail?.regiao) || isFilled(d.regiao),
    statusAtual: isFilled(detail?.statusAtual),
    nomeCompletoDistinto:
      isFilled(detail?.nomeCompleto) &&
      normalizeName(detail.nomeCompleto) !== normalizeName(detail.nome),
    idade: isFilled(d.idade),
    dataNascimento: isFilled(d.dataNascimento),
    naturalidade: isFilled(d.naturalidade),
    mandatosComDatas: Array.isArray(d.mandatos) &&
      d.mandatos.some((m) => isFilled(m?.inicio) || isFilled(m?.fim)),
    patrimonio: secoes.patrimonioDeclarado.startsWith("available") ||
      secoes.patrimonioDeclarado.startsWith("partial"),
    doacoes: secoes.doacoesRecebidas.startsWith("available") ||
      secoes.doacoesRecebidas.startsWith("partial"),
    presenca: secoes.presencaPlenario.startsWith("available") ||
      secoes.presencaPlenario.startsWith("partial"),
    gastosVerba: secoes.usoDeVerbaPublica.startsWith("available") ||
      secoes.usoDeVerbaPublica.startsWith("partial"),
    votacoesSecao: secoes.votacoesEComportamento.startsWith("available") ||
      secoes.votacoesEComportamento.startsWith("partial"),
    noticias: Array.isArray(d.ultimasNoticias) && d.ultimasNoticias.length > 0,
    redesSociaisReais: Array.isArray(d.redesSociais) &&
      d.redesSociais.some((r) => /^https?:\/\//.test(r?.url || "") &&
        !/dadosabertos\.camara|senado\.leg\.br\/senadores/.test(r.url)),
    fonteUrl: isFilled(detail?.fonteUrl),
    camposEstruturados: Array.isArray(d.camposEstruturados) && d.camposEstruturados.length > 0,
  };
  const total = Object.keys(campos).length;
  const preenchidos = Object.values(campos).filter(Boolean).length;
  return {
    campos,
    secoes,
    completudeChecklist: Math.round((preenchidos / total) * 100),
    completudeDossieMeta: d.dossieMeta?.completudePercentual ?? null,
    qtdNoticias: Array.isArray(d.ultimasNoticias) ? d.ultimasNoticias.length : 0,
    qtdRedes: Array.isArray(d.redesSociais) ? d.redesSociais.length : 0,
    qtdCamposEstruturados: Array.isArray(d.camposEstruturados) ? d.camposEstruturados.length : 0,
  };
}

export async function auditPolitician(base, nome, motivo) {
  let busca = await getJson(base, `/api/politicos?search=${encodeURIComponent(nome)}&pageSize=10`);
  let items = busca.json?.items || [];
  // A busca de produção é sensível a acento ("Rogério Marinho" → 0, mas o
  // registro é "Rogerio Marinho"): sem resultado, tenta a forma sem acento
  // antes de declarar ausência.
  const semAcento = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (items.length === 0 && semAcento !== nome) {
    busca = await getJson(base, `/api/politicos?search=${encodeURIComponent(semAcento)}&pageSize=10`);
    items = busca.json?.items || [];
  }
  const exato = items.find(
    (i) => normalizeName(i.nome) === normalizeName(nome) ||
      normalizeName(i.nomeCompleto) === normalizeName(nome),
  );
  const resultado = {
    nome, motivo, buscaStatus: busca.status,
    encontradosNaBusca: items.map((i) => i.slug),
    existe: Boolean(exato),
  };
  if (!exato) return resultado;

  const slug = exato.slug;
  resultado.slug = slug;
  resultado.cargo = exato.cargo; resultado.partido = exato.partido;
  resultado.uf = exato.estado; resultado.statusAtual = exato.statusAtual;
  resultado.scoreLista = exato.scoreRisco; resultado.nivelLista = exato.nivelRisco;

  const detalhe = await getJson(base, `/api/politicos/${encodeURIComponent(slug)}`);
  resultado.detalheStatus = detalhe.status;
  if (detalhe.json) Object.assign(resultado, summarizeDetail(detalhe.json), {
    atualizadoEm: detalhe.json.atualizadoEm || detalhe.json.updatedAt || null,
    fonteUrl: detalhe.json.fonteUrl || null,
  });

  const votos = await getJson(base, `/api/politicos/${encodeURIComponent(slug)}/votos`);
  resultado.votosStatus = votos.status;
  resultado.qtdVotos = Array.isArray(votos.json) ? votos.json.length : null;

  const alertas = await getJson(base, `/api/politicos/${encodeURIComponent(slug)}/alertas`);
  resultado.alertasStatus = alertas.status;
  resultado.qtdAlertas = Array.isArray(alertas.json) ? alertas.json.length : null;

  const evid = await getJson(base, `/api/politicos/${encodeURIComponent(slug)}/evidencias?kind=expenses&year=${new Date().getFullYear()}&page=1&pageSize=1`);
  resultado.evidenciasDespesasStatus = evid.status;
  resultado.evidenciasDespesasDisponivel = evid.json?.available ?? null;
  resultado.evidenciasDespesasTotal = evid.json?.pagination?.total ?? null;

  const score = await getJson(base, `/api/politicos/${encodeURIComponent(slug)}/score`);
  resultado.scoreStatus = score.status;
  resultado.scoreFinal = score.json?.data?.score_final ?? null;
  resultado.scoreCobertura = score.json?.data?.coverage_score ?? null;
  resultado.scoreCamposComDados = score.json?.data?.fields_with_data ?? null;
  resultado.scoreCamposTotal = score.json?.data?.fields_total ?? null;

  resultado.foto = await getFoto(base, slug);
  return resultado;
}

export function toMarkdown(rows, base) {
  const lines = [
    `Auditoria de completude — base ${base} — ${new Date().toISOString()}`,
    "",
    "| Nome | Existe | Slug | Cargo/UF | Checklist % | Votos | Alertas | Evid. despesas | Score (cobertura) | Foto |",
    "|---|---|---|---|---:|---|---|---|---|---|",
  ];
  for (const r of rows) {
    if (!r.existe) {
      lines.push(`| ${r.nome} | **não** | — | — | — | — | — | — | — | — |`);
      continue;
    }
    lines.push(
      `| ${r.nome} | sim | ${r.slug} | ${r.cargo}/${r.uf ?? "?"} | ${r.completudeChecklist ?? "?"} | ` +
      `${r.votosStatus === 200 ? r.qtdVotos : `HTTP ${r.votosStatus}`} | ` +
      `${r.alertasStatus === 200 ? r.qtdAlertas : `HTTP ${r.alertasStatus}`} | ` +
      `${r.evidenciasDespesasDisponivel ? r.evidenciasDespesasTotal : "indisponível"} | ` +
      `${r.scoreFinal ?? "?"} (${r.scoreCobertura ?? "?"}%) | HTTP ${r.foto?.status} ${r.foto?.tipo || ""} |`,
    );
  }
  return lines.join("\n") + "\n";
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
  };
  const base = opt("--base", DEFAULT_BASE).replace(/\/$/, "");
  const grupo = opt("--grupo", "10");
  const nomesArg = opt("--nomes", null);
  let lista;
  if (nomesArg) lista = nomesArg.split(",").map((n) => [n.trim(), "manual"]);
  else if (grupo === "50") lista = PROXIMOS_50;
  else if (grupo === "reservas") lista = RESERVAS;
  else if (grupo === "todos") lista = [...ALVO_10, ...SUBSTITUTOS, ...PROXIMOS_50];
  else lista = [...ALVO_10, ...SUBSTITUTOS];

  const rows = [];
  for (const [nome, motivo] of lista) {
    process.stderr.write(`auditando ${nome}…\n`);
    rows.push(await auditPolitician(base, nome, motivo));
  }
  const md = toMarkdown(rows, base);
  process.stdout.write(md);
  const { writeFile } = await import("node:fs/promises");
  if (opt("--md", null)) await writeFile(opt("--md", null), md);
  if (opt("--json", null)) {
    await writeFile(opt("--json", null), JSON.stringify({ base, geradoEm: new Date().toISOString(), rows }, null, 2));
  }
  const ausentes = rows.filter((r) => !r.existe).map((r) => r.nome);
  if (ausentes.length) process.stderr.write(`ausentes: ${ausentes.join(", ")}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => { console.error(error); process.exit(1); });
}
