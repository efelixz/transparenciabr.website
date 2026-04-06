const axios = require("axios");
const AdmZip = require("adm-zip");
(async () => {
  const year = 2024;
  const url = `https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_${year}.zip`;
  const res = await axios.get(url, { responseType: "arraybuffer", timeout: 300000 });
  const zip = new AdmZip(Buffer.from(res.data));
  const entry = zip.getEntries().find((e) => /^consulta_cand_2024_[A-Z]{2}\.csv$/i.test(e.entryName));
  const firstLine = entry.getData().toString("latin1").split(/\r?\n/)[0];
  console.log(firstLine);
})();
