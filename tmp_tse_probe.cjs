const axios = require("axios");

const base = "https://divulgacandcontas.tse.jus.br/divulga/rest/v1/candidatura";
const year = 2024;
const cdEleicao = "619";
const sgUe = "27499";
const sqCand = "20002185775";

const patterns = [
  `/buscar/${cdEleicao}/${year}/${sgUe}/candidato/${sqCand}`,
  `/buscar/${year}/${cdEleicao}/${sgUe}/candidato/${sqCand}`,
  `/buscar/${year}/${sgUe}/${cdEleicao}/candidato/${sqCand}`,
  `/buscar/${cdEleicao}/${sgUe}/${year}/candidato/${sqCand}`,
  `/buscar/${cdEleicao}/${year}/candidato/${sqCand}`,
  `/buscar/${year}/${cdEleicao}/candidato/${sqCand}`,
  `/buscar/${year}/${sgUe}/candidato/${sqCand}`,
  `/buscar/${cdEleicao}/${sgUe}/candidato/${sqCand}`,
  `/buscar/${year}/candidato/${sqCand}`,
  `/buscar/${cdEleicao}/candidato/${sqCand}`,
  `/buscar/${sgUe}/candidato/${sqCand}`,
];

function findPhotoKeys(obj, path = "") {
  const hits = [];
  if (!obj || typeof obj !== "object") return hits;
  for (const [k, v] of Object.entries(obj)) {
    const p = path ? `${path}.${k}` : k;
    const lk = k.toLowerCase();
    if (lk.includes("foto") || lk.includes("image") || lk.includes("img")) {
      hits.push({ path: p, value: typeof v === "string" ? v.slice(0, 200) : v });
    }
    if (v && typeof v === "object") hits.push(...findPhotoKeys(v, p));
  }
  return hits;
}

(async () => {
  for (const p of patterns) {
    const url = `${base}${p}`;
    try {
      const res = await axios.get(url, { timeout: 20000, validateStatus: () => true });
      console.log("\nURL:", url, "status:", res.status);
      if (res.status >= 200 && res.status < 300) {
        const data = res.data;
        const keys = typeof data === "object" && data ? Object.keys(data).slice(0, 25) : [];
        console.log("Top keys:", keys.join(", "));
        const photoHits = findPhotoKeys(data).slice(0, 20);
        console.log("Photo hits:", JSON.stringify(photoHits, null, 2));
      } else {
        console.log("Body snippet:", String(res.data).slice(0, 200));
      }
    } catch (e) {
      console.log("\nURL:", url, "error:", e.message);
    }
  }
})();
