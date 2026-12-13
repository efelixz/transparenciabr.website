#!/usr/bin/env node
/**
 * Lista 5, Rodada 1 (item 2) — medição real do bundle com orçamento.
 *
 * Mede o dist do cliente (padrão: dist/spa): carga inicial = index.html +
 * JS/CSS referenciados nele (script/modulepreload/stylesheet), em gzip;
 * maior chunk único entre todos os assets; precache offline
 * (offline.html + manifest.json). Sai com código 1 se estourar.
 *
 * Os tetos espelham ORCAMENTO_BUNDLE de
 * server/lista4/rodada4/desempenho.ts (fonte da verdade em TS); o teste
 * server/lista5/rodada1/orcamentoBundle.spec.ts confere que os dois
 * conjuntos de números continuam iguais.
 *
 * Uso: node scripts/medir-bundle.mjs [dirDist] [--json]
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

export const ORCAMENTO = {
  cargaInicialGzipMaxBytes: 250_000,
  chunkUnicoGzipMaxBytes: 150_000,
  precacheMaxBytes: 50_000,
};

const gzipBytes = (buffer) => gzipSync(buffer, { level: 9 }).length;

export function medirBundle(dirDist) {
  const indexHtmlPath = path.join(dirDist, "index.html");
  if (!existsSync(indexHtmlPath)) {
    throw new Error(`index.html não encontrado em ${dirDist} — rode o build do cliente antes.`);
  }
  const html = readFileSync(indexHtmlPath);
  const refs = [
    ...new Set(
      [...html.toString("utf8").matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]),
    ),
  ];
  const cargaInicial = [
    { nome: "index.html", bytes: html.length, gzipBytes: gzipBytes(html) },
    ...refs.map((ref) => {
      const buffer = readFileSync(path.join(dirDist, ref));
      return { nome: ref.replace(/^\//, ""), bytes: buffer.length, gzipBytes: gzipBytes(buffer) };
    }),
  ];

  const assetsDir = path.join(dirDist, "assets");
  const chunks = existsSync(assetsDir)
    ? readdirSync(assetsDir)
        .filter((nome) => /\.(js|css)$/.test(nome))
        .map((nome) => {
          const buffer = readFileSync(path.join(assetsDir, nome));
          return { nome: `assets/${nome}`, bytes: buffer.length, gzipBytes: gzipBytes(buffer) };
        })
        .sort((a, b) => b.gzipBytes - a.gzipBytes)
    : [];

  const precacheArquivos = ["offline.html", "manifest.json"].map((nome) => {
    const caminho = path.join(dirDist, nome);
    return { nome, bytes: existsSync(caminho) ? statSync(caminho).size : null };
  });

  const totalInicialGzip = cargaInicial.reduce((s, a) => s + a.gzipBytes, 0);
  const precacheBytes = precacheArquivos.reduce((s, a) => s + (a.bytes ?? 0), 0);
  const excedentes = [];
  if (totalInicialGzip > ORCAMENTO.cargaInicialGzipMaxBytes) {
    excedentes.push(
      `carga inicial ${totalInicialGzip} bytes gzip acima do orçamento de ${ORCAMENTO.cargaInicialGzipMaxBytes}`,
    );
  }
  for (const chunk of chunks) {
    if (chunk.gzipBytes > ORCAMENTO.chunkUnicoGzipMaxBytes) {
      excedentes.push(
        `chunk ${chunk.nome} com ${chunk.gzipBytes} bytes gzip acima de ${ORCAMENTO.chunkUnicoGzipMaxBytes}`,
      );
    }
  }
  for (const arquivo of precacheArquivos) {
    if (arquivo.bytes === null) excedentes.push(`precache: ${arquivo.nome} não encontrado no dist`);
  }
  if (precacheBytes > ORCAMENTO.precacheMaxBytes) {
    excedentes.push(`precache ${precacheBytes} bytes acima do orçamento de ${ORCAMENTO.precacheMaxBytes}`);
  }

  return {
    dirDist,
    cargaInicial,
    totalInicialBytes: cargaInicial.reduce((s, a) => s + a.bytes, 0),
    totalInicialGzipBytes: totalInicialGzip,
    maiorChunk: chunks[0] ?? null,
    chunks: chunks.slice(0, 10),
    precache: { arquivos: precacheArquivos, totalBytes: precacheBytes },
    orcamento: ORCAMENTO,
    dentroDoOrcamento: excedentes.length === 0,
    excedentes,
  };
}

const executadoDireto =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (executadoDireto) {
  const args = process.argv.slice(2).filter((a) => a !== "--json");
  const dirDist = path.resolve(args[0] ?? "dist/spa");
  try {
    const resultado = medirBundle(dirDist);
    if (process.argv.includes("--json")) {
      console.log(JSON.stringify(resultado, null, 2));
    } else {
      console.log(`Bundle em ${dirDist}`);
      for (const arquivo of resultado.cargaInicial) {
        console.log(`  inicial  ${arquivo.nome}  ${arquivo.bytes} B  (gzip ${arquivo.gzipBytes} B)`);
      }
      console.log(
        `  TOTAL inicial gzip: ${resultado.totalInicialGzipBytes} B / orçamento ${ORCAMENTO.cargaInicialGzipMaxBytes} B`,
      );
      if (resultado.maiorChunk) {
        console.log(
          `  maior chunk: ${resultado.maiorChunk.nome} gzip ${resultado.maiorChunk.gzipBytes} B / teto ${ORCAMENTO.chunkUnicoGzipMaxBytes} B`,
        );
      }
      console.log(
        `  precache: ${resultado.precache.totalBytes} B / teto ${ORCAMENTO.precacheMaxBytes} B`,
      );
      for (const excedente of resultado.excedentes) console.error(`  ESTOUROU: ${excedente}`);
      console.log(resultado.dentroDoOrcamento ? "  OK: dentro do orçamento." : "  FALHOU: fora do orçamento.");
    }
    process.exit(resultado.dentroDoOrcamento ? 0 : 1);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
}
