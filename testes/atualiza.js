'use strict';
const { _electron } = require('playwright-core'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), assert = require('assert');
const dorme = (t) => new Promise((r) => setTimeout(r, t)), casa = fs.mkdtempSync(path.join(os.tmpdir(), 'at-'));
const ate = async (f, q) => { let v; for (let i = 0; i < 100; i++) { try { v = await f(); if (v) return v; } catch (e) { v = e.message; } await dorme(100); } throw new Error(q + ': ' + v); };
const pac = crypto.randomBytes(6e6), hash = crypto.createHash('sha512').update(pac).digest('base64');
let ver = '9.0.0', manda = pac, pedidos = 0;
const srv = http.createServer((q, r) => {
  if (/^\/latest[^.]*\.yml/.test(q.url)) { pedidos++; return r.end(`version: ${ver}\nfiles:\n  - url: X.exe\n    sha512: ${hash}\n    size: ${pac.length}\npath: X.exe\nsha512: ${hash}\nreleaseNotes: Coisa nova de teste.\nreleaseDate: '2026-12-31T00:00:00.000Z'\n`); }
  if (q.url.startsWith('/X.exe') && !q.url.includes('blockmap')) { r.writeHead(200, { 'content-length': manda.length }); let i = 0; const f = () => { if (i >= manda.length) return r.end(); r.write(manda.subarray(i, i += 1e6)); setTimeout(f, 200); }; return f(); }
  r.writeHead(404); r.end();
});
(async () => {
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const url = `http://127.0.0.1:${srv.address().port}/`;
  fs.writeFileSync(path.join(casa, 'cfg.yml'), 'provider: generic\nurl: ' + url + '\nupdaterCacheDirName: refs-teste\n');
  const abre = async () => { const a = await _electron.launch({ executablePath: require('electron'), args: [path.join(__dirname, '..'), '--no-sandbox', '--no-proxy-server', '--host-resolver-rules=MAP *.instagram.com 127.0.0.1:1', '--user-data-dir=' + casa], env: { ...process.env, REFS_ATUALIZA: url, REFS_ATUALIZA_CFG: path.join(casa, 'cfg.yml'), XDG_CACHE_HOME: casa } }); return { a, w: await ate(() => a.windows().find((x) => x.url().startsWith('file:')), 'janela') }; };
  let { a, w } = await abre();
  const t = () => w.locator('#barra strong').textContent();
  await ate(async () => /Versão 9.0.0 disponível/.test(await t()), 'aviso'); assert.equal(pedidos, 1); console.log('ok avisa ao abrir, com um pedido só');
  await a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1280, height: 800 })); await w.click('[data-aba=biblioteca]'); await dorme(400);
  fs.writeFileSync(path.join(__dirname, '../provas/atualiza.png'), await w.screenshot());
  await w.click('#dep'); assert.equal(await w.isVisible('#barra'), false); console.log('ok depois');
  manda = Buffer.from(pac); manda[5] ^= 1; await w.click('#versao'); await ate(async () => /disponível/.test(await t()), 'procurar'); await w.click('#atua'); await ate(async () => /Baixando/.test(await t()), 'baixando');
  await ate(async () => /Não deu/.test(await t()), 'arquivo com defeito'); assert(!await a.evaluate(() => global.instalou)); console.log('ok recusa arquivo com defeito');
  manda = pac; await w.click('#atua'); await ate(() => a.evaluate(() => global.instalou), 'instalar'); console.log('ok baixa, confere e manda instalar');
  await a.close();
  ver = '0.0.1'; ({ a, w } = await abre()); await dorme(3500); assert.equal(await w.isVisible('#barra'), false); await w.click('#versao'); await ate(async () => /mais nova/.test(await w.locator('#barra strong').textContent()), 'igual'); console.log('ok não oferece versão antiga'); await a.close();
  const f = path.join(casa, 'ajustes.json'), j = JSON.parse(fs.readFileSync(f)); j.versao = '0.1.9'; fs.writeFileSync(f, JSON.stringify(j));
  ({ a, w } = await abre()); await ate(async () => /Atualizado para a/.test(await w.locator('#barra strong').textContent()), 'atualizado'); console.log('ok conta que atualizou'); await a.close();
  srv.close(); console.log('TUDO CERTO'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
