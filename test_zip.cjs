const axios = require('axios');
const AdmZip = require('adm-zip');

async function check() {
  const res = await axios.get('https://cdn.tse.jus.br/estatistica/sead/odsele/bem_candidato/bem_candidato_2022.zip', { responseType: 'arraybuffer' });
  const zip = new AdmZip(res.data);
  const entries = zip.getEntries();
  console.log('Arquivos:', entries.map(e => e.entryName));
  const brasilCsv = entries.find(e => e.entryName.includes('BRASIL.csv'));
  if (brasilCsv) {
    const text = brasilCsv.getData().toString('latin1');
    const header = text.split('\n')[0];
    console.log('Cabecalho:', header);
  }
}
check().catch(console.error);
