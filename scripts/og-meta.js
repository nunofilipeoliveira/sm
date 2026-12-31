// Depois do build de um clube (postbuild:<clube>): acrescenta ao dist/index.html as etiquetas Open Graph,
// para o WhatsApp mostrar o cartão com o logo SM e o do clube nos links ({link}). Atualiza o hash do
// index.html no ngsw.json, senão o service worker recusa a nova versão.
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const NOMES = { hcmaia: 'HC Maia', advalongo: 'AD Valongo', cis: 'CIS', superpatins: 'Super Patins', aaespinho: 'AA Espinho' };
const clube = process.argv[2];
if (!NOMES[clube]) { console.error('og-meta: clube desconhecido: ' + clube); process.exit(1); }

const dist = path.join(__dirname, '..', 'dist');
const indexPath = path.join(dist, 'index.html');
const url = 'https://sm.com.pt/' + clube + '/';
// fora de assets/: o deploy por FTP exclui **/assets/**, por isso a imagem vai para a raiz do dist
const imagem = url + 'og-' + clube + '.png';
fs.copyFileSync(path.join(__dirname, '..', 'src', 'assets', 'img', 'og', 'og-' + clube + '.png'),
  path.join(dist, 'og-' + clube + '.png'));
const titulo = NOMES[clube] + ' · SM Sports Management';
const descricao = 'Treinos, convocatórias e presenças da equipa.';
const tags = [
  ['property', 'og:type', 'website'], ['property', 'og:site_name', 'SM Sports Management'],
  ['property', 'og:title', titulo], ['property', 'og:description', descricao], ['property', 'og:url', url],
  ['property', 'og:image', imagem], ['property', 'og:image:width', '1200'], ['property', 'og:image:height', '630'],
  ['name', 'twitter:card', 'summary_large_image']
].map(([a, k, v]) => `<meta ${a}="${k}" content="${v}">`).join('');

let html = fs.readFileSync(indexPath, 'utf8').replace(/<meta (property="og:|name="twitter:)[^>]*>/g, '');
html = html.replace('</head>', tags + '</head>');
fs.writeFileSync(indexPath, html);

const ngswPath = path.join(dist, 'ngsw.json');
if (fs.existsSync(ngswPath)) {
  const ngsw = JSON.parse(fs.readFileSync(ngswPath, 'utf8'));
  const sha1 = crypto.createHash('sha1').update(fs.readFileSync(indexPath)).digest('hex');
  Object.keys(ngsw.hashTable || {}).filter(k => k.endsWith('/index.html')).forEach(k => { ngsw.hashTable[k] = sha1; });
  fs.writeFileSync(ngswPath, JSON.stringify(ngsw, null, 2));
}
console.log('og-meta: ' + clube + ' -> ' + imagem);
