'use strict';
// Roda num Windows de verdade: instala, usa, atualiza de uma versão "0.1.9" para a que vai ser publicada e desinstala.
const { _electron } = require('playwright-core'), { execSync, execFileSync, spawnSync } = require('child_process'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const dorme = (t) => new Promise((r) => setTimeout(r, t));
const ate = async (f, q, t = 60000) => { const fim = Date.now() + t; let v; while (Date.now() < fim) { try { v = await f(); if (v) return v; } catch (e) { v = e.message; } await dorme(400); } throw new Error('não aconteceu: ' + q + ' (' + v + ')'); };
const pac = path.resolve(process.argv[2]), ver = /^version: (.+)$/m.exec(fs.readFileSync(path.join(pac, 'latest.yml'), 'utf8'))[1].trim();
const inst = path.join(pac, `NikosRefs-Setup-${ver}.exe`), L = process.env.LOCALAPPDATA, A = process.env.APPDATA, prova = path.join(__dirname, '..', 'provas'); fs.mkdirSync(prova, { recursive: true });
const foto = (n) => { try { execSync(`python -c "from PIL import ImageGrab;ImageGrab.grab().save(r'${path.join(prova, n)}')"`); } catch (e) { console.log('sem foto', e.message); } };
const rodando = () => execSync('tasklist /FI "IMAGENAME eq Nikos Refs.exe" /NH').toString().includes('Nikos Refs');
const mata = async () => { spawnSync('taskkill', ['/F', '/IM', 'Nikos Refs.exe', '/T']); await dorme(1500); };
const acha = (d, n) => { for (const x of fs.readdirSync(d)) { const f = path.join(d, x, n); if (fs.existsSync(f)) return f; } };
(async () => {
  execFileSync(inst, ['/S']); const exe = await ate(() => acha(path.join(L, 'Programs'), 'Nikos Refs.exe'), 'instalar'); await dorme(3000); await mata();
  const casa = path.dirname(exe), asar = path.join(casa, 'resources', 'app.asar'); console.log('ok instalou em', casa);
  const atalho = execSync(`powershell -c "Get-ChildItem -Recurse '${A}\\Microsoft\\Windows\\Start Menu','${process.env.USERPROFILE}\\Desktop' -Filter *Refs*.lnk | %{$_.Name}"`).toString().trim(); assert(atalho); console.log('ok atalhos:', atalho.replace(/\s+/g, ' '));
  const lib = require('@electron/asar'), solto = path.join(__dirname, '..', 'solto'); lib.extractAll(asar, solto);
  execFileSync(process.execPath, [path.join(__dirname, 'tudo.js')], { stdio: 'inherit', env: { ...process.env, PROGRAMA: exe, EXTRAIR: path.join(solto, 'app', 'extrair.js') } });
  // atualização: faz o instalado se passar por uma versão antiga
  const pj = path.join(solto, 'package.json'), j = JSON.parse(fs.readFileSync(pj)); j.version = '0.1.9'; fs.writeFileSync(pj, JSON.stringify(j)); await lib.createPackage(solto, asar);
  let baixados = 0;
  const srv = http.createServer((q, r) => { const f = path.join(pac, path.basename(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } const n = fs.statSync(f).size; r.writeHead(200, { 'content-length': n }); fs.createReadStream(f).on('data', (b) => { baixados += b.length; }).pipe(r); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const url = `http://127.0.0.1:${srv.address().port}`;
  fs.writeFileSync(path.join(casa, 'resources', 'app-update.yml'), `provider: generic\nurl: ${url}\nupdaterCacheDirName: nikos-refs-updater\n`);
  const a = await _electron.launch({ executablePath: exe, args: [] });
  const dados = await a.evaluate(({ app }) => app.getPath('userData')); console.log('dados em', dados);
  const w = await ate(() => a.windows().find((x) => x.url().startsWith('file:')), 'janela'), t = () => w.locator('#barra strong').textContent();
  assert.match(await w.textContent('#versao'), /0\.1\.9/);
  await ate(async () => new RegExp(`Versão ${ver.replace(/\./g, '\\.')} disponível`).test(await t()), 'aviso'); foto('aviso.png'); console.log('ok avisou');
  fs.writeFileSync(path.join(dados, 'marca.txt'), 'meu'); await w.click('#atua');
  const versaoInstalada = () => JSON.parse(lib.extractFile(asar, 'package.json').toString()).version;
  await ate(() => { lib.uncacheAll(); return versaoInstalada() === ver; }, 'trocar', 240000); console.log('ok trocou para', versaoInstalada(), 'baixando', Math.round(baixados / 1e6), 'MB');
  await ate(rodando, 'abrir de novo', 60000);
  await ate(() => JSON.parse(fs.readFileSync(path.join(dados, 'ajustes.json'))).versao === ver, 'a versão nova usar os dados antigos', 60000); await dorme(4000); foto('atualizado.png');
  assert.equal(fs.readFileSync(path.join(dados, 'marca.txt'), 'utf8'), 'meu'); assert(rodando()); console.log('ok abriu sozinho e manteve os dados');
  await mata(); srv.close();
  const un = fs.readdirSync(casa).find((x) => /^Uninstall/.test(x)); assert(un); spawnSync(path.join(casa, un), ['/S']); await ate(() => !fs.existsSync(exe), 'desinstalar', 60000);
  assert(fs.existsSync(path.join(dados, 'marca.txt'))); console.log('ok desinstala e não apaga as referências'); console.log('WINDOWS CERTO'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e); foto('falha.png'); process.exit(1); });
