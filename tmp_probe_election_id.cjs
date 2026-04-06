const axios = require("axios");
(async () => {
  const sgUe = "27499";
  const csvElection = "619";
  const year = 2024;
  const cargo = "13";

  const listUrl = `https://divulgacandcontas.tse.jus.br/divulga/rest/v1/candidatura/listar/${year}/${sgUe}/${csvElection}/${cargo}/candidatos`;
  const list = await axios.get(listUrl);
  const cand = (list.data.candidatos || [])[0];
  if (!cand) {
    console.log("sem candidatos");
    return;
  }

  console.log("cand id", cand.id, "foto(list)", cand.fotoUrl, "publicavel", cand.fotoUrlPublicavel);
  console.log("eleicao.id", cand.eleicao && cand.eleicao.id, "eleicao.codigo", cand.eleicao && cand.eleicao.codigo);

  const electionId = String(cand.eleicao && cand.eleicao.id);
  const byCsv = await axios.get(`https://divulgacandcontas.tse.jus.br/divulga/rest/v1/candidatura/buscar/${year}/${sgUe}/${csvElection}/candidato/${cand.id}`, { validateStatus: () => true });
  const byId = await axios.get(`https://divulgacandcontas.tse.jus.br/divulga/rest/v1/candidatura/buscar/${year}/${sgUe}/${electionId}/candidato/${cand.id}`, { validateStatus: () => true });

  console.log("buscar csv status", byCsv.status, "foto", byCsv.data && byCsv.data.fotoUrl, "pub", byCsv.data && byCsv.data.fotoUrlPublicavel);
  console.log("buscar id  status", byId.status, "foto", byId.data && byId.data.fotoUrl, "pub", byId.data && byId.data.fotoUrlPublicavel);
})();
