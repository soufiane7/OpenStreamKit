import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Studio, InputError } from './studio.js';

const files = new Map(Object.entries({
  '/': ['index.html', 'text/html'],
  '/overlay': ['overlay.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/overlay.css': ['overlay.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/screen.js': ['screen.js', 'text/javascript'],
  '/translations.js': ['translations.js', 'text/javascript'],
  '/logo.svg': ['logo.svg', 'image/svg+xml']
}).map(([path, [name, type]]) => [path, { type, body: readFileSync(new URL('./public/' + name, import.meta.url)) }]));

async function readJson(req) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > 512 * 1024) throw new InputError('tooLarge');
    parts.push(part);
  }
  const input = JSON.parse(Buffer.concat(parts).toString('utf8'));
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new InputError('invalid');
  return input;
}

export function makeServer() {
  const studio = new Studio();
  const token = randomBytes(24).toString('hex');
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'");
    function json(code, data) {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    }
    try {
      const address = '127.0.0.1:' + req.socket.localPort;
      const origin = 'http://' + address;
      if (req.headers.host !== address || (req.headers.origin && req.headers.origin !== origin))
        return json(403, { error: 'forbidden' });
      const path = req.url;
      if (req.method === 'GET') {
        const file = files.get(path);
        if (file) {
          res.writeHead(200, { 'Content-Type': file.type + '; charset=utf-8' });
          return res.end(file.body);
        }
        if (path === '/api/view') return json(200, studio.view());
        if (!['/api/token', '/api/state'].includes(path)) return json(404, { error: 'missing' });
        if (req.headers['x-studio'] !== '1') return json(403, { error: 'forbidden' });
        if (path === '/api/state') return json(200, studio.view(true));
        if (path === '/api/token') return json(200, { token });
      }
      if (req.method === 'POST') {
        if (req.headers['content-type']?.split(';')[0] !== 'application/json')
          return json(415, { error: 'invalid' });
        if (path === '/api/chat') {
          if (req.headers.authorization !== 'Bearer ' + token) return json(401, { error: 'forbidden' });
          return json(200, studio.chat(await readJson(req)));
        }
        if (path === '/api/action') {
          if (req.headers.origin !== origin || req.headers['x-studio'] !== '1')
            return json(403, { error: 'forbidden' });
          const result = studio.act(await readJson(req));
          return json(200, { ...result, state: studio.view(true) });
        }
      }
      json(404, { error: 'missing' });
    } catch (error) {
      if (error instanceof SyntaxError) return json(400, { error: 'invalid' });
      if (error instanceof InputError) return json(400, { error: error.message });
      json(500, { error: 'unexpected' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 4178);
  const server = makeServer();
  server.on('error', error => {
    console.error('Could not start OpenStreamKit. Check PORT and close any other instance.', error.code);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    const base = 'http://127.0.0.1:' + server.address().port;
    console.log('OpenStreamKit\nStudio  ' + base + '/\nOBS     ' + base + '/overlay\nKeep this window open. Stopping clears the session.');
  });
}
