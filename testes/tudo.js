'use strict';
const { _electron } = require('playwright-core'), fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const ig = require('./instagram_falso');
const raiz = path.join(__dirname, '..'), fotos = path.join(raiz, 'provas'); fs.mkdirSync(fotos, { recursive: true });
const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'refs-')), pasta = path.join(casa, 'Imagens', 'Referências');
fs.mkdirSync(path.join(casa, 'dados'), { recursive: true });
fs.writeFileSync(path.join(casa, 'dados', 'ajustes.json'), JSON.stringify({ pasta }));
const dorme = (t) => new Promise((r) => setTimeout(r, t));
const ate = async (f, q, t = 12000) => { const fim = Date.now() + t; let v; while (Date.now() < fim) { try { v = await f(); if (v) return v; } catch (e) { v = e.message; } await dorme(120); } throw new Error('não aconteceu: ' + q + ' (' + JSON.stringify(v) + ')'); };
let port, n = 0; const ok = (q) => console.log('ok', ++n, q);
async function abre() {
  const a = await _electron.launch({ executablePath: process.env.PROGRAMA || require('electron'), args: [...(process.env.PROGRAMA ? [] : [process.env.PACOTE || raiz]), '--no-sandbox', '--user-data-dir=' + path.join(casa, 'dados'), '--no-proxy-server', '--ignore-certificate-errors', `--host-resolver-rules=MAP *.instagram.com 127.0.0.1:${port},MAP *.cdninstagram.com 127.0.0.1:${port}`] });
  const w = await ate(() => a.windows().find((x) => x.url().startsWith('file:')), 'janela'); const erros = [];
  a.process().stderr.on('data', (d) => { if (/Error|error:|Unhandled/i.test(d) && !/dbus|gpu|vaapi|ssl|cert|gl/i.test(d)) erros.push(String(d)); });
  w.on('pageerror', (e) => erros.push(e.message)); w.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  const noIg = (js) => a.evaluate(({ BrowserWindow }, c) => BrowserWindow.getAllWindows()[0].contentView.children.find((v) => v.webContents && v.webContents.session !== BrowserWindow.getAllWindows()[0].webContents.session).webContents.executeJavaScript(c), js);
  const foto = async (nome) => { const b = await a.evaluate(async ({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return (await w.webContents.capturePage()).toPNG().toString('base64'); }); fs.writeFileSync(path.join(fotos, nome + '.png'), Buffer.from(b, 'base64')); };
  return { a, w, noIg, foto, erros, txt: (s) => w.textContent(s) };
}
(async () => {
  port = await ig.abrir();
  let p = await abre();
  await p.a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1280, height: 800 }));
  await ate(() => p.noIg('!!document.querySelector("#entrar")'), 'tela de entrar'); ok('sem conta, abre a tela de entrar');
  assert.equal(await p.noIg("typeof PublicKeyCredential+(navigator.credentials?'+':'-')"), 'undefined+'); assert.equal(await p.noIg('navigator.credentials.get({publicKey:{challenge:new Uint8Array(16)}}).catch(e=>e.name)'), 'NotAllowedError'); ok('chave de acesso desligada: o Windows não é chamado');
  await p.noIg('document.querySelector("#entrar").click()');
  await ate(() => p.noIg('location.pathname==="/pessoa.teste/saved/all-posts/"'), 'ir aos salvos'); ok('depois de entrar, vai sozinho aos salvos');
  const vis = await ate(async () => { const v = +(await p.txt('#grande')); return v > 0 && v; }, 'capturar'); await dorme(600);
  assert(vis < 12 * 2, 'só o que apareceu'); ok('captura só o que apareceu na tela: ' + vis);
  assert.equal(await p.noIg('document.querySelectorAll("a[data-nk=ok]").length>0'), true);
  assert.match(await p.txt('#dica'), /Role a página/); ok('o post do feed não entrou, marca na página');
  const { execSync } = require('child_process'); const tela = (n) => { try { execSync(process.platform === 'win32' ? `python -c "from PIL import ImageGrab;ImageGrab.grab().save(r'${path.join(fotos, n)}')"` : `import -display ${process.env.DISPLAY} -window root ${path.join(fotos, n)}`); } catch (e) { console.log('sem foto', e.message); } }; tela('capturar.png');
  for (let i = 0; i < 60; i++) { await p.noIg('scrollBy(0,350)'); await dorme(110); }
  await dorme(800);
  // conta esperada: 72 posts; vídeos 8,17,...; carrosséis i%6==3 rendem 2 imagens e 1 vídeo
  let im = 0, vd = 0; for (let i = 0; i < ig.N; i++) { if (i % 9 === 8) vd++; else if (i % 6 === 3) { im += 2; vd++; } else im++; }
  assert.equal(+(await p.txt('#grande')), im); assert.equal(+(await p.txt('#dVi')), vd); ok(`todos os salvos: ${im} imagens, ${vd} vídeos ignorados`);
  assert.match(await p.txt('#dica'), /1 post apagado/); ok('avisa do post sem dados');
  assert(!ig.log.pedidos.some((x) => /FEED/.test(x)));
  const antes = ig.log.pedidos.length;
  await p.w.click('#irEsc'); await dorme(700); await p.foto('escolher');
  const c = p.w.locator('.cartao'); assert.equal(await c.count(), im);
  await c.nth(0).click(); await c.nth(2).click();
  assert.equal(await p.txt('#conta'), `${im - 2} de ${im} marcadas`); ok('desmarcar');
  await p.w.click('#nenhuma'); assert.equal(await p.w.isDisabled('#baixar'), true); await p.w.click('#todas');
  await c.nth(0).click(); await c.nth(2).click();
  ig.log.vencidos.add('5');
  await p.w.click('#baixar');
  await ate(async () => /baixadas/.test(await p.txt('#recado span')), 'baixar', 60000);
  assert.match(await p.txt('#recado span'), new RegExp(`${im - 3} imagens baixadas.*1 com link vencido.*2 descartadas`)); ok('baixa: ' + await p.txt('#recado span'));
  const arqs = fs.readdirSync(path.join(pasta, 'Instagram')); assert.equal(arqs.length, im - 3); assert(!arqs.some((f) => f.endsWith('.parte')));
  const { medir } = require(process.env.EXTRAIR || '../app/extrair');
  for (const f of arqs) { const m = medir(fs.readFileSync(path.join(pasta, 'Instagram', f))); assert([1440, 1350].includes(Math.max(m.w, m.h)), f + JSON.stringify(m)); assert(!(m.w === 1080 && m.h === 1080)); }
  assert(arqs.some((f) => f.endsWith('.webp'))); ok('arquivos inteiros, no maior tamanho e sem corte quadrado');
  assert.equal(ig.log.pedidos.length, antes); assert.equal(ig.log.cookiesNaCdn, 0); ok('nenhum pedido extra ao Instagram, e o download não leva a conta junto');
  ig.log.vencidos.clear();
  await p.w.click('[data-aba=biblioteca]'); await dorme(900); await p.foto('biblioteca');
  assert(await p.w.locator('.arte').count() >= 40);
  await p.w.locator('.arte').nth(3).click(); assert.match(await p.txt('#fInfo'), /Instagram, salvos, \d+ × \d+/);
  await p.w.click('.nova'); await p.w.fill('#fTags input', 'Cenário'); await p.w.keyboard.press('Enter');
  await ate(async () => (await p.w.locator('.tag').count()) === 1, 'etiqueta');
  await p.w.fill('#busca', 'cenario'); await ate(async () => (await p.w.locator('.arte').count()) === 1, 'busca'); ok('etiqueta e busca sem acento');
  await p.w.click('#copiar'); await ate(async () => /Copiada/.test(await p.txt('#copiar')), 'copiar');
  await p.w.fill('#busca', ''); await dorme(400);
  await p.a.evaluate(({ clipboard }) => clipboard.clear());
  // uma webp
  const wid = JSON.parse(await p.w.evaluate(() => JSON.stringify(bib.find((b) => b.arq.endsWith('.webp')).id)));
  await ate(async () => /Copiar/.test(await p.txt('#copiar')), 'botão voltar'); await p.w.evaluate((i) => { sel = i; ficha(); }, wid); await p.w.click('#copiar'); await ate(async () => /Copiada/.test(await p.txt('#copiar')), 'copiar webp');
  const t = await p.a.evaluate(async ({ clipboard }) => { const it = await clipboard.read(); if (!it[0] || !it[0].types.includes('image/png')) return JSON.stringify(it.map((x) => x.types)); const b = Buffer.from(await (await it[0].getType('image/png')).arrayBuffer()); return b.readUInt32BE(16); }); assert.equal(t, 1440); ok('copiar imagem, inclusive webp');
  assert.deepEqual(p.erros, []); ok('nenhum erro nas telas');
  await p.a.close();
  p = await abre();
  await ate(() => p.noIg('/saved/.test(location.pathname)'), 'continuar logado'); await dorme(1500);
  assert(+(await p.txt('#dJa')) > 0); ok('reabrindo, continua logado e reconhece o que já tinha: ' + await p.txt('#dJa'));
  assert.equal(+(await p.txt('#grande')), 1);
  await p.w.click('[data-aba=escolher]'); await p.w.click('#baixar'); await ate(async () => /1 imagem baixada/.test(await p.txt('#recado span')), 'renovar'); ok('o link vencido foi renovado ao rever os salvos');
  await p.w.click('[data-aba=escolher]'); await p.w.click('#recup'); await ate(async () => (await p.w.locator('.cartao').count()) === 2, 'recuperar'); ok('traz de volta as descartadas');
  // exportação
  const ex = path.join(casa, 'saved_posts.json'); fs.writeFileSync(ex, JSON.stringify({ s: [0, 1, 700, 701].map((i) => ({ href: 'https://www.instagram.com/p/' + ig.cod(i) + '/' })) }).replace(/\//g, '\\/'));
  await p.a.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, ex);
  await p.w.click('[data-aba=capturar]'); await p.w.click('#exp'); await ate(async () => (await p.txt('#dExp')) === '2 de 4', 'exportação');
  await p.w.click('#prox'); await ate(async () => (await p.txt('#dExp')) === '3 de 4', 'próximo'); await p.w.click('#prox'); await ate(async () => (await p.txt('#dExp')) === '4 de 4', 'próximo 2'); ok('arquivo de exportação');
  // janela vertical
  await p.a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 780, height: 1100 })); await dorme(900); await p.foto('vertical-capturar');
  await p.w.click('[data-aba=biblioteca]'); await dorme(700); await p.foto('vertical-biblioteca');
  for (const q of ['#copiar', '#verPost', '#fImg']) { const r = await p.w.locator(q).boundingBox(); assert(r && r.y + r.height <= 1100 && r.x + r.width <= 780, q); }
  assert.equal(await p.w.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); ok('janela vertical, com a ficha visível');
  assert.deepEqual(p.erros, []);
  await p.a.close(); ig.fechar(); console.log('TUDO CERTO');
  process.exit(0);
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
