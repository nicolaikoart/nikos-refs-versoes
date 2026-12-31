'use strict';
// Um Instagram de mentira, com o mesmo endereço e o mesmo formato de dados, só para testar sem conta real.
const https = require('https'), { execSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-'));
execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout "${dir}/k.pem" -out "${dir}/c.pem" -days 2 -subj "/CN=www.instagram.com"`, { stdio: 'ignore', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
const fotos = path.join(__dirname, 'dados');
const IMG = Object.fromEntries(fs.readdirSync(fotos).filter((f) => /jpg|webp/.test(f)).map((f) => [f, fs.readFileSync(path.join(fotos, f))]));
const log = { pedidos: [], cookiesNaCdn: 0, vencidos: new Set() };
const N = 72, U = 'pessoa.teste', ID = '9001';
const cod = (i) => 'Cxy' + String(i).padStart(3, '0') + 'aB';
const cdn = (n) => `https://scontent.cdninstagram.com/v/${n}`;
function midia(i, foto) {
  const l = i % 4 === 1;
  return { id: `${i}`, media_type: 1, original_width: l ? 1440 : 1080, original_height: l ? 810 : 1350, image_versions2: { candidates: l
    ? [{ width: 1080, height: 1080, url: cdn('q.jpg?corte=' + foto) }, { width: 1440, height: 810, url: cdn('l.jpg?i=' + foto) }, { width: 320, height: 180, url: cdn('p.jpg?m=' + foto) }]
    : [{ width: 1080, height: 1350, url: cdn((i % 10 === 4 ? 'w.webp?i=' : 'a.jpg?i=') + foto) }, { width: 1080, height: 1080, url: cdn('q.jpg?corte=' + foto) }, { width: 360, height: 450, url: cdn('p.jpg?m=' + foto) }] } };
}
function item(i) {
  const m = { pk: `${i}`, code: cod(i), user: { pk: '55', username: 'artista_' + (i % 7) }, caption: { text: 'Arte número ' + i } };
  if (i % 9 === 8) return { ...m, ...midia(i, i), media_type: 2, video_versions: [{ url: 'x' }] };
  if (i % 6 === 3) return { ...m, media_type: 8, carousel_media_count: 3, carousel_media: [midia(i, i + 'a'), { ...midia(i, i + 'b'), media_type: 2, video_versions: [{}] }, midia(i + 1, i + 'c')] };
  return { ...m, ...midia(i, i) };
}
const pagina = (a, b) => ({ items: Array.from({ length: b - a }, (_, k) => ({ media: item(a + k) })), more_available: b < N, next_max_id: b });
const ancora = (i) => `<a href="/${i % 9 === 8 ? 'reel' : 'p'}/${cod(i)}/"><div><img src="${cdn('p.jpg?g=' + i)}"></div></a>`;
const casca = (corpo, extra = '') => `<!doctype html><html><head><meta charset=utf-8><style>body{margin:0;font:14px sans-serif}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}.g a{display:block;aspect-ratio:3/4}.g img{width:100%;height:100%;object-fit:cover}</style></head><body>${corpo}${extra}</body></html>`;
const srv = https.createServer({ key: fs.readFileSync(dir + '/k.pem'), cert: fs.readFileSync(dir + '/c.pem') }, (q, r) => {
  const h = q.headers.host.split(':')[0], u = new URL(q.url, 'https://x'), logado = /ds_user_id=9001/.test(q.headers.cookie || '');
  if (h.endsWith('cdninstagram.com')) {
    if (q.headers.cookie) log.cookiesNaCdn++;
    const chave = u.pathname.split('/').pop();
    if (log.vencidos.has(u.searchParams.get('i'))) { r.writeHead(403); return r.end(); }
    r.writeHead(200, { 'content-type': chave.endsWith('webp') ? 'image/webp' : 'image/jpeg', 'cross-origin-resource-policy': 'cross-origin' }); return r.end(IMG[chave]);
  }
  log.pedidos.push(q.method + ' ' + q.url);
  const html = (t) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'self' https://*.cdninstagram.com 'unsafe-inline'" }); r.end(t); };
  if (u.pathname === '/entrar') { r.writeHead(302, { location: '/', 'set-cookie': ['ds_user_id=9001; Path=/; Domain=.instagram.com; Max-Age=99999; Secure', 'sessionid=x; Path=/; Domain=.instagram.com; HttpOnly; Max-Age=99999; Secure'] }); return r.end(); }
  if (u.pathname === '/' && !logado) return html(casca('<h1>Entrar</h1><a id=entrar href="/entrar">Entrar</a>'));
  if (u.pathname === '/') return html(casca('<h1>Feed</h1><div class=g><a href="/p/FEED12345/"><img src="' + cdn('p.jpg') + '"></a></div>', `<script type="application/json">${JSON.stringify({ a: [{ viewer: { id: ID, username: U } }], f: { items: [{ ...item(0), code: 'FEED12345' }] } })}</script>`));
  const s = /^\/pessoa\.teste\/saved\/([^/]+)/.exec(u.pathname);
  if (s) return html(casca('<h2>Todos os posts</h2><div class=g id=g></div>', `<script type="application/json">${JSON.stringify({ x: { edges: pagina(0, 12).items.map((node) => ({ node })) } })}</script><script>
    const g=document.getElementById('g');g.innerHTML=${JSON.stringify(Array.from({ length: 12 }, (_, i) => ancora(i)).join('') + ancora(900))};
    let prox=12,ind=0;const mais=async()=>{if(ind||prox>=${N})return;ind=1;const t=await(await fetch('/api/v1/feed/saved/posts/?max_id='+prox)).text();const j=JSON.parse(t.replace('for (;;);',''));
    g.insertAdjacentHTML('beforeend',j.items.map(x=>'<a href="/'+(x.media.media_type==2?'reel':'p')+'/'+x.media.code+'/"><div><img src="https://scontent.cdninstagram.com/v/p.jpg?g='+x.media.code+'"></div></a>').join(''));prox=j.next_max_id;ind=0};
    addEventListener('scroll',()=>{if(innerHeight+scrollY>document.body.scrollHeight-300)mais()});</script>`));
  if (u.pathname === '/api/v1/feed/saved/posts/') { const a = +u.searchParams.get('max_id'); r.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }); return r.end('for (;;);' + JSON.stringify(pagina(a, Math.min(N, a + 24)))); }
  const p = /^\/p\/([\w-]+)/.exec(u.pathname);
  if (p) return html(casca('<h1>Post</h1>', `<script type="application/json">${JSON.stringify({ items: [{ ...item(0), code: p[1] }] })}</script>`));
  r.writeHead(404); r.end();
});
module.exports = { abrir: () => new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv.address().port))), fechar: () => srv.close(), log, cod, N };
