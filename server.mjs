import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { extname } from 'node:path';

const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript',
  '.mjs':'text/javascript', '.woff2':'font/woff2', '.glb':'model/gltf-binary', '.webp':'image/webp'
};
const allowed = /^\/(?:index\.html|styles\.css|src\/|assets\/|node_modules\/(?:three|lenis|gsap|@fontsource-variable\/exo-2)\/)/;

export function serve(port = 4173) {
  const app = createServer((req,res) => {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
    if (!allowed.test(pathname) || !types[extname(pathname)] || /[%\\:]/.test(pathname)) {
      res.writeHead(404).end();
      return;
    }
    const path = fileURLToPath(new URL('.' + pathname, import.meta.url));
    const stat = statSync(path, { throwIfNoEntry: false });
    if (!stat?.isFile()) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': types[extname(path)], 'Content-Length': stat.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') res.end();
    else createReadStream(path).on('error', () => res.destroy()).pipe(res);
  });
  return app.listen(port,'127.0.0.1');
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = serve(Number(process.env.PORT || 4173));
  server.on('listening', () => console.log('Northline Migration at http://127.0.0.1:' + server.address().port + '/?film'));
}
