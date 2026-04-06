const axios = require("axios");
const AdmZip = require("adm-zip");
(async () => {
  const year = 2024;
  const url = `https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_${year}.zip`;
  const res = await axios.get(url, { responseType: "arraybuffer", timeout: 300000 });
  const zip = new AdmZip(Buffer.from(res.data));
  const entry = zip.getEntries().find((e) => /^consulta_cand_2024_[A-Z]{2}\.csv$/i.test(e.entryName));
  const lines = entry.getData().toString("latin1").split(/\r?\n/).filter(Boolean);
  const parse = (line) => {
    const out=[]; let cur=""; let q=false;
    for (let i=0;i<line.length;i++){
      const ch=line[i];
      if (ch==='"'){ if(q && line[i+1]==='"'){ cur+='"'; i++; } else { q=!q; } continue; }
      if (ch===';' && !q){ out.push(cur); cur=""; continue; }
      cur+=ch;
    }
    out.push(cur); return out;
  };
  const header = parse(lines[0]);
  const idx = Object.fromEntries(header.map((h,i)=>[h.replace(/^"|"$/g, ""), i]));
  for (let i=1;i<lines.length;i++){
    const row=parse(lines[i]);
    const status=(row[idx.DS_SIT_TOT_TURNO]||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
    if (status.startsWith("ELEITO")){
      const pick = (k)=>row[idx[k]];
      console.log(JSON.stringify({
        CD_ELEICAO: pick("CD_ELEICAO"),
        SG_UF: pick("SG_UF"),
        SG_UE: pick("SG_UE"),
        NM_UE: pick("NM_UE"),
        SQ_CANDIDATO: pick("SQ_CANDIDATO"),
        NM_CANDIDATO: pick("NM_CANDIDATO"),
        DS_CARGO: pick("DS_CARGO")
      }, null, 2));
      break;
    }
  }
})();
