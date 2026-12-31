// Gera as imagens do cartão do link (src/assets/img/og/og-<clube>.png, 1200x630) com o Chrome.
// Uso: node scripts/og-imagens.js  (precisa do puppeteer-core de apresentacoes/gerador)
const puppeteer = require('D:/SM/sm-claude/apresentacoes/gerador/node_modules/puppeteer-core');
const fs = require('fs');
const IMG = 'D:/SM/sm-claude/sm-front/src/assets/img/';
const SM = 'D:/SM/sm-claude/apresentacoes/video-microciclo/sm-logo.png';
// cores de cada clube: [fundo 1, fundo 2, destaque]; cover = recorta o logo num circulo (logos com fundo desfocado)
const clubes = [['hcmaia','HC Maia','hcMaia_logo.png',['#e8505d','#ff8f98','#1d43b8']],['advalongo','AD Valongo','ADValongo_logo.png',['#3db46d','#86dea9','#1677c9']],['cis','CIS','CIS_logo.png',['#e85a60','#ff9aa0','#f2c230']],['superpatins','Super Patins','SuperPatins_logo.png',['#4a8ee6','#8ec0fa','#f7c51e'],true,true],['aaespinho','AA Espinho','AAEspinho_logo.png',['#9ba1aa','#d0d4da','#4a4e55']]];
const b64 = f => 'data:image/' + (fs.readFileSync(f)[0] === 0xFF ? 'jpeg' : 'png') + ';base64,' + fs.readFileSync(f).toString('base64');
const html = (nome, logo, [c1, c2, ac], cover, canto) => { const L = b64(IMG + logo); return `<html><body style="margin:0"><div style="width:1200px;height:630px;position:relative;overflow:hidden;font-family:'Segoe UI',Arial,sans-serif;background:#0b1220">
<div style="position:absolute;inset:0;background:linear-gradient(120deg,${c2} 0%,${c1} 70%,${c1} 100%)"></div>
<div style="position:absolute;left:0;top:0;bottom:0;width:14px;background:${ac}"></div>
${canto ? `<div style="position:absolute;inset:0;background:${ac};clip-path:polygon(62% 100%,100% 38%,100% 100%)"></div>` : ''}
<div style="position:absolute;left:80px;top:75px;width:480px;height:480px;border-radius:44px;background:#fff;box-shadow:0 30px 70px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center">
 <img src="${L}" style="${cover ? 'width:88%;height:88%;object-fit:cover;border-radius:50%' : 'width:82%;height:82%;object-fit:contain'}"></div>
<div style="position:absolute;left:630px;right:70px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;color:#fff">
 <div style="font-size:${nome.length > 9 ? 88 : 112}px;font-weight:800;line-height:1.02;letter-spacing:-1px;text-shadow:0 3px 18px rgba(0,0,0,.28)">${nome}</div>
 <div style="width:90px;height:6px;border-radius:3px;background:${ac};margin:34px 0 0"></div>
</div>
<div style="position:absolute;right:56px;bottom:44px;display:flex;align-items:center;gap:12px;padding:10px 18px 10px 10px;border-radius:999px;background:rgba(0,0,0,.18);border:1px solid rgba(255,255,255,.25);color:#fff">
 <div style="width:46px;height:46px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center"><img src="${b64(SM)}" style="width:92%;height:92%;object-fit:contain;mix-blend-mode:multiply"></div>
 <div style="font-size:17px;line-height:1.15;opacity:.9">powered by<br><b style="letter-spacing:1px">SM Sports Management</b></div>
</div></div></body></html>`; };
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const p = await b.newPage(); await p.setViewport({ width: 1200, height: 630 });
  for (const [id, nome, logo, cores, cover, canto] of clubes) {
    await p.setContent(html(nome, logo, cores, cover, canto), { waitUntil: 'load' });
    await p.screenshot({ path: IMG + 'og/og-' + id + '.png', clip: { x: 0, y: 0, width: 1200, height: 630 } });
  }
  await b.close();
})();
