import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, request as proxyRequest } from 'node:http';
import { extname, join, normalize } from 'node:path';

const root = process.argv[2];
const port = Number(process.argv[3] ?? 8082);
const apiPort = Number(process.argv[4] ?? 3000);
if (!root || !Number.isInteger(port) || !Number.isInteger(apiPort)) {
  throw new Error('Usage: node scripts/preview-web.mjs <dist> [port] [api-port]');
}

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.css': 'text/css; charset=utf-8',
};

createServer((request, response) => {
  if (request.url?.startsWith('/api/')) {
    const upstream = proxyRequest({
      host: '127.0.0.1', port: apiPort, path: request.url, method: request.method, headers: request.headers,
    }, (reply) => {
      response.writeHead(reply.statusCode ?? 502, reply.headers);
      reply.pipe(response);
    });
    upstream.on('error', () => {
      response.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ code: 'PREVIEW_PROXY', message: '本地服务暂时不可用。' }));
    });
    request.pipe(upstream);
    return;
  }
  const clean = normalize(decodeURIComponent((request.url ?? '/').split('?')[0]))
    .replaceAll('\\', '/').replace(/^\/+/, '');
  const candidate = join(root, clean || 'index.html');
  const file = existsSync(candidate) && statSync(candidate).isFile() ? candidate : join(root, 'index.html');
  response.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1', () => {
  process.stdout.write(`Preview: http://127.0.0.1:${port}\n`);
});
