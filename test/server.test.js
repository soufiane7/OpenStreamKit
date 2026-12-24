import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { makeServer } from '../server.js';

async function start(t) {
  const server = makeServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return 'http://127.0.0.1:' + server.address().port;
}

const studio = { 'X-Studio': '1' };
const json = { 'Content-Type': 'application/json' };
const send = (url, headers, data) => fetch(url, { method: 'POST', headers, body: JSON.stringify(data) });

test('static pages load and only named resources are served', async t => {
  const base = await start(t);
  for (const path of ['/', '/overlay', '/style.css', '/app.js', '/screen.js', '/translations.js', '/logo.svg', '/overlay.css']) {
    const result = await fetch(base + path);
    assert.equal(result.status, 200);
    assert.ok((await result.text()).length);
  }
  assert.equal((await fetch(base + '/server.js')).status, 404);
});

test('control endpoints reject foreign origins and missing request headers', async t => {
  const base = await start(t);
  assert.equal((await fetch(base + '/api/token')).status, 403);
  assert.equal((await fetch(base + '/api/state')).status, 403);
  const path = base + '/api/action';
  const data = { type: 'open', round: 1 };
  assert.equal((await send(path, { ...studio, ...json, Origin: 'https://example.com' }, data)).status, 403);
  assert.equal((await send(path, { ...studio, ...json }, data)).status, 403);
  assert.equal((await send(path, { ...studio, Origin: base }, data)).status, 415);
  assert.equal((await send(path, { ...studio, ...json, Origin: base }, null)).status, 400);
  assert.equal((await fetch(base + '/api/view').then(r => r.json())).status, 'ready');
});

test('bot input, manual entries and OBS share the same round', async t => {
  const base = await start(t);
  const token = (await fetch(base + '/api/token', { headers: studio }).then(r => r.json())).token;
  const command = data => send(base + '/api/action', { ...studio, ...json, Origin: base }, { round: 1, ...data });
  const chat = base + '/api/chat';
  const headers = { ...json, Authorization: 'Bearer ' + token };
  const msg = { user: 'viewer1', message: '!join' };
  assert.equal((await send(chat, json, msg)).status, 401);
  assert.equal((await send(chat, headers, msg)).status, 400);
  assert.ok((await command({ type: 'open' })).ok);
  assert.equal((await send(chat, headers, msg).then(r => r.json())).added, 1);
  assert.equal((await command({ type: 'add', names: '@Viewer1' }).then(r => r.json())).duplicates, 1);
  assert.ok((await command({ type: 'close' })).ok);
  const results = await Promise.all([0, 0].map(drawIndex => command({ type: 'draw', drawIndex })));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 400]);
  const view = await fetch(base + '/api/view').then(r => r.json());
  assert.equal(view.winner, 'viewer1');
  assert.equal(view.total, 1);
});
