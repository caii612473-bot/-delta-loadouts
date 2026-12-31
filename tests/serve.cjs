'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const base = '/-delta-loadouts/';
const mime = { '.zip':'application/zip', '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.woff2':'font/woff2', '.svg':'image/svg+xml', '.webp':'image/webp' };
const allow = /^(?:index\.html|game-helper\.zip|app\.js|style\.css|(?:builder|crafting|market|hearing|loot|routes|sensitivity)\.(?:css|js|html)|builder-(?:core|compare)\.js|precision-core\.js|akm-(?:core|ui)\.js|crafting-(?:core|trend)\.js|market-(?:chart|core)\.js|hearing-(?:core|dial|sound|clips)\.js|(?:loot|routes)-(?:core|map)\.js|loot-(?:events|event-ui)\.js|sensitivity-(?:core|axes|range|run)\.js|data\/(?:catalog|builder|akm|precision|crafting|crafting-history)\.js|data\/(?:market|loot)\/[a-z]+\.js|assets\/[a-z0-9./-]+)$/;
async function serve(root) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1').pathname;
    const file = url.slice(base.length) || 'index.html';
    if (!url.startsWith(base) || !allow.test(file) || file.includes('..') || !fs.statSync(path.join(root, file), { throwIfNoEntry: false })?.isFile()) {
      res.writeHead(404); res.end(); return;
    }
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(path.join(root, file)).pipe(res);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, address: 'http://127.0.0.1:' + server.address().port + base };
}
module.exports = { serve };
