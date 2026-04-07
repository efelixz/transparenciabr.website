const axios = require('axios');
const AdmZip = require('adm-zip');

async function check() {
  const res = await axios.get('https://cdn.tse.jus.br/estatistica/sead/odsele/prestacao_contas/prestacao_de_contas_eleitorais_candidatos_2022.zip', { responseType: 'arraybuffer' });
  const zip = new AdmZip(res.data);
  const entries = zip.getEntries();
  const brasilCsv = entries.find(e => e.entryName.includes('receitas_candidatos_2022_BRASIL.csv') || e.entryName.includes('receitas_candidatos_2022_BR.csv'));
  if (brasilCsv) {
    const text = brasilCsv.getData().toString('latin1').slice(0, 1000);
    console.log('Cabecalho:', text.split('\n')[0]);
  } else {
    console.log('Nao achou BRASIL/BR. Achou esses:', entries.map(e => e.entryName).slice(0,10));
  }
}
check().catch(console.error);
