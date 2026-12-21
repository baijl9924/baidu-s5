import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, '..');
const GAMES_ROOT = path.resolve(WORKSPACE_ROOT, 'games');
const ARGS = process.argv.slice(2);
const LAN_MODE = ARGS.includes('--lan') || process.env.HOST === '0.0.0.0';
const HOST = LAN_MODE ? '0.0.0.0' : (process.env.HOST || '127.0.0.1');
const portArgIdx = ARGS.indexOf('--port');
const PORT = Number(
  (portArgIdx >= 0 && ARGS[portArgIdx + 1]) ? ARGS[portArgIdx + 1] : (process.env.PORT || 8590)
);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.data': 'application/json; charset=utf-8',
};

/**
 * Enforce Linux-style case-sensitive path lookup even on Windows NTFS,
 * catching CDN 404 case-mismatch bugs immediately during local playtests.
 */
function resolveExactCase(baseDir, relParts) {
  let cur = baseDir;
  for (const part of relParts) {
    if (!part || part === '.') continue;
    if (part === '..') return { ok: false, reason: 'traversal' };
    let entries;
    try {
      entries = fs.readdirSync(cur);
    } catch {
      return { ok: false, reason: 'missing' };
    }
    if (!entries.includes(part)) {
      const ciMatch = entries.find((e) => e.toLowerCase() === part.toLowerCase());
      if (ciMatch) {
        return {
          ok: false,
          reason: 'case-mismatch',
          requested: part,
          actual: ciMatch,
          dir: cur,
        };
      }
      return { ok: false, reason: 'missing' };
    }
    cur = path.join(cur, part);
  }
  return { ok: true, fullPath: cur };
}

function discoverGames() {
  const groups = ['active-top8', 'candidates', 'new-concepts'];
  const items = [];
  for (const g of groups) {
    const dir = path.join(GAMES_ROOT, g);
    if (!fs.existsSync(dir)) continue;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!ent.isDirectory() || ent.name.endsWith('.v0.bak')) continue;
      const idx = path.join(dir, ent.name, 'index.html');
      if (fs.existsSync(idx)) {
        items.push({ group: g, name: ent.name, url: `/${g}/${ent.name}/` });
      }
    }
  }
  const starterIdx = path.join(WORKSPACE_ROOT, 'templates', 's5-game-starter', 'index.html');
  if (fs.existsSync(starterIdx)) {
    items.push({ group: 'templates', name: 's5-game-starter', url: '/_templates/s5-game-starter/' });
  }
  return items;
}

function getLanAddresses() {
  const addrs = [];
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) {
        addrs.push(info.address);
      }
    }
  }
  return addrs;
}

function renderIndex() {
  const games = discoverGames();
  const cards = games.length
    ? games
        .map(
          (g) =>
            `<a class="card" href="${g.url}"><span class="tag">${g.group}</span><strong>${g.name}</strong></a>`
        )
        .join('')
    : '<p class="empty">当前 games/ 下尚未同步可运行游戏目录。将游戏放入 games/active-top8、candidates 或 new-concepts 后刷新即可试玩。</p>';
  const lanNote = LAN_MODE
    ? ` · 局域网真机直连已开启（${getLanAddresses().map((ip) => `http://${ip}:${PORT}/`).join(' / ') || '未检测到局域网网卡'}）`
    : ' · 仅本机监听（加 --lan 参数可供同 Wi-Fi 手机真机直连）';
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>百度 S5 本地试玩台</title><style>body{margin:0;padding:28px;font-family:system-ui,-apple-system,sans-serif;background:#111318;color:#eef1f6}h1{margin:0 0 8px;font-size:22px}.sub{color:#8e97a8;margin:0 0 10px;font-size:13px;line-height:1.5}.badge{display:inline-block;padding:2px 8px;border-radius:4px;background:#1e2b22;color:#7ee09b;font-size:12px;margin-bottom:20px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}.card{display:flex;flex-direction:column;gap:8px;padding:16px;border-radius:10px;background:#1a1e27;border:1px solid #2b3242;color:#eef1f6;text-decoration:none}.card:hover{border-color:#5b8cff}.tag{font-size:12px;color:#8fb3ff}.empty{color:#9aa3b2;line-height:1.6}</style></head><body><h1>百度 S5 本地试玩台</h1><p class="sub">目录：${GAMES_ROOT.replace(/\\/g, '/')} · 端口：${PORT}${lanNote}</p><div class="badge">Linux 严格大小写校验：ON（路径大小写不符直接报 404，提前拦截上线破图）</div><div class="grid">${cards}</div></body></html>`;
}

const server = http.createServer((req, res) => {
  const rawUrl = (req.url || '/').split('?')[0];
  let reqPath;
  try {
    reqPath = decodeURIComponent(rawUrl);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  if (reqPath === '/' || reqPath === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(renderIndex());
    return;
  }

  let baseDir = GAMES_ROOT;
  let relPath = reqPath.replace(/^\/+/, '');
  if (relPath.startsWith('_templates/')) {
    baseDir = path.join(WORKSPACE_ROOT, 'templates');
    relPath = relPath.slice('_templates/'.length);
  }

  const parts = relPath.split('/').filter(Boolean);
  const check = resolveExactCase(baseDir, parts);
  if (!check.ok) {
    if (check.reason === 'traversal') {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (check.reason === 'case-mismatch') {
      const msg = `[CASE-MISMATCH 404] Requested "${reqPath}" -> segment "${check.requested}" differs from disk "${check.actual}"`;
      console.warn(msg);
      res.writeHead(404, {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-S5-Case-Mismatch': `${check.requested} != ${check.actual}`,
      });
      res.end(msg);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  let filePath = check.fullPath;
  if (fs.statSync(filePath).isDirectory()) {
    if (!reqPath.endsWith('/')) {
      res.writeHead(301, { Location: reqPath + '/' });
      res.end();
      return;
    }
    const idxCheck = resolveExactCase(filePath, ['index.html']);
    if (!idxCheck.ok) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found (index.html missing or wrong case)');
      return;
    }
    filePath = idxCheck.fullPath;
  }

  if (!fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`[baidu-s5] Playtest server (strict case-sensitive) listening at http://127.0.0.1:${PORT}/`);
  if (LAN_MODE) {
    console.warn('[baidu-s5] WARNING: --lan binds 0.0.0.0 without auth; use ONLY on trusted local Wi-Fi, NEVER on public servers like s36.');
    for (const ip of getLanAddresses()) {
      console.log(`[baidu-s5] LAN real-device URL: http://${ip}:${PORT}/`);
    }
  }
});
