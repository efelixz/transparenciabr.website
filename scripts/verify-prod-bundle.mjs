import fs from "node:fs";
import path from "node:path";
import { builtinModules } from "node:module";

const rootDir = process.cwd();
const pkgPath = path.join(rootDir, "package.json");
const serverDistDir = path.join(rootDir, "dist", "server");
const spaDistDir = path.join(rootDir, "dist", "spa");

const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
const prodDeps = new Set(Object.keys(pkg.dependencies || {}));
const builtins = new Set(builtinModules.flatMap((mod) => [mod, `node:${mod}`]));

const requiredEntries = ["node-build.mjs", "migrate.mjs", "worker.mjs", "economy-refresh.mjs"];
for (const entry of requiredEntries) {
  const fullPath = path.join(serverDistDir, entry);
  if (!fs.existsSync(fullPath)) {
    console.error(`[verify-prod-bundle] Artefato obrigatório ausente: ${fullPath}`);
    process.exit(1);
  }
}

if (!fs.existsSync(path.join(spaDistDir, "index.html"))) {
  console.error("[verify-prod-bundle] SPA não encontrado em dist/spa/index.html");
  process.exit(1);
}

const bundleFiles = fs
  .readdirSync(serverDistDir)
  .filter((file) => file.endsWith(".mjs") || file.endsWith(".js"));

const missing = [];
for (const file of bundleFiles) {
  const content = fs.readFileSync(path.join(serverDistDir, file), "utf8");
  for (const match of content.matchAll(/^\s*import\s+(?:[^'"`]+from\s+)?['"]([^'"]+)['"]/gm)) {
    const specifier = match[1];
    if (specifier.startsWith(".") || builtins.has(specifier)) continue;
    const pkgName = specifier.startsWith("@")
      ? specifier.split("/").slice(0, 2).join("/")
      : specifier.split("/")[0];
    if (!prodDeps.has(pkgName)) {
      missing.push({ file, specifier, pkgName });
    }
  }
}

if (missing.length > 0) {
  console.error("[verify-prod-bundle] Imports de runtime fora de package.json#dependencies:", missing);
  process.exit(1);
}

// Verifica isolamento estrito: nenhum arquivo em client/ deve importar de server/.
const clientDir = path.join(rootDir, "client");
const boundaryViolations = [];
function scanClient(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanClient(full);
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      const text = fs.readFileSync(full, "utf8");
      if (/from\s+['"][^'"]*(?:^|\/)server(?:\/|['"])/.test(text)) {
        boundaryViolations.push(path.relative(rootDir, full));
      }
    }
  }
}
scanClient(clientDir);

if (boundaryViolations.length > 0) {
  console.error("[verify-prod-bundle] Violação de isolamento (client importando server):", boundaryViolations);
  process.exit(1);
}

// Verifica ausência de segredos hardcoded no código-fonte (client, server, shared).
const secretPatterns = [
  { name: "Google API Key", regex: /AIza[0-9A-Za-z_-]{35}/ },
  { name: "AWS Access Key ID", regex: /AKIA[0-9A-Z]{16}/ },
  { name: "Private Key PEM", regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
];
const secretFindings = [];
function scanSecrets(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanSecrets(full);
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs|json)$/.test(entry.name)) {
      const text = fs.readFileSync(full, "utf8");
      for (const pattern of secretPatterns) {
        if (pattern.regex.test(text)) {
          secretFindings.push({ file: path.relative(rootDir, full), type: pattern.name });
        }
      }
    }
  }
}
for (const folder of ["client", "server", "shared"]) {
  scanSecrets(path.join(rootDir, folder));
}

if (secretFindings.length > 0) {
  console.error("[verify-prod-bundle] Possíveis segredos hardcoded detectados:", secretFindings);
  process.exit(1);
}

console.log(`[verify-prod-bundle] OK: ${bundleFiles.length} arquivos de servidor verificados contra ${prodDeps.size} dependências de produção, isolamento client/server preservado e nenhum segredo hardcoded encontrado.`);
