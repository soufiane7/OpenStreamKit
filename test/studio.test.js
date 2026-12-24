import test from 'node:test';
import assert from 'node:assert/strict';
import { Studio } from '../studio.js';
import { labels } from '../public/translations.js';

function run(studio, type, extra) {
  return studio.act({ type, round: studio.round, drawIndex: studio.winners.length, ...extra });
}

test('all languages have the same keys', () => {
  for (const dictionary of Object.values(labels)) {
    assert.deepEqual(Object.keys(dictionary).sort(), Object.keys(labels.en).sort());
  }
});

test('a round rejects early entries and late edits', () => {
  const studio = new Studio();
  assert.throws(() => run(studio, 'add', { names: 'sam' }), /notOpen/);
  run(studio, 'open');
  assert.throws(() => run(studio, 'draw'), /noDraw/);
  run(studio, 'close');
  assert.throws(() => run(studio, 'draw'), /noDraw/);
  assert.throws(() => run(studio, 'add', { names: 'sam' }), /notOpen/);
  assert.throws(() => run(studio, 'open'), /locked/);
});

test('names deduplicate across case, @, Unicode and manual or chat input', () => {
  const s = new Studio();
  run(s, 'open');
  assert.deepEqual(run(s, 'add', { names: ' @Ray,ray\nعبدالله،لينا,Zoë,Zoe\u0308' }), { added: 4, duplicates: 2 });
  assert.equal(s.chat({ user: 'RAY', message: ' !Join ' }).duplicates, 1);
  s.chat({ user: 'Jo', message: '!join now' });
  s.chat({ user: 'Jo', message: '!JOIN' });
  assert.deepEqual(s.view(true).entries, ['Ray', 'عبدالله', 'لينا', 'Zoë', 'Jo']);
  assert.equal(s.view(true).chatters, 2);
  assert.equal(s.view(true).messages, 3);
  assert.equal(s.view(true).duplicates, 3);
  run(s, 'remove', { name: 'ray' });
  assert.equal(s.view().total, 4);
});

test('invalid batches are atomic, including unsafe spreadsheet and markup input', () => {
  const s = new Studio();
  run(s, 'open');
  for (const names of ['abc,=2+2', 'a,b,<x>', 'a,\n+SUM', '@@tester', ' ', 'a'.repeat(33), 'name\u202e']) {
    assert.throws(() => run(s, 'add', { names }), /badName/);
  }
  const names = Array.from({ length: 5001 }, (_, i) => 'p' + i).join(',');
  assert.throws(() => run(s, 'add', { names }), /full/);
  assert.equal(s.view().total, 0);
});

test('time limit is enforced at the server even without a viewer', () => {
  let now = 100;
  const s = new Studio({ clock: () => now });
  run(s, 'settings', { ...s.settings, minutes: 1 });
  run(s, 'open');
  now += 59999;
  s.chat({ user: 'OnTime', message: '!join' });
  now++;
  assert.throws(() => s.chat({ user: 'Late', message: '!join' }), /notOpen/);
  assert.equal(s.view().status, 'closed');
  assert.equal(s.view().total, 1);
});

test('manual mode has no deadline, locks the keyword and allows overlay settings', () => {
  let now = 0;
  const s = new Studio({ clock: () => now });
  run(s, 'settings', { ...s.settings, minutes: 0, keyword: '!enter' });
  run(s, 'open');
  now += 86400000;
  assert.equal(s.view().status, 'open');
  assert.throws(() => run(s, 'settings', { ...s.settings, keyword: '!new' }), /locked/);
  run(s, 'settings', { ...s.settings, lang: 'ar', visible: false });
  assert.equal(s.view().visible, false);
  assert.equal(s.chat({ user: 'Ana', message: '!enter' }).added, 1);
});

test('draws remove the winner and reject repeated or stale requests', () => {
  const s = new Studio({ choose: count => count - 1 });
  run(s, 'open');
  run(s, 'add', { names: 'a,b,c' });
  run(s, 'close');
  run(s, 'draw');
  assert.equal(s.view().winner, 'c');
  assert.equal(s.view().total, 3);
  assert.throws(() => run(s, 'draw', { drawIndex: 0 }), /stale/);
  run(s, 'draw');
  run(s, 'draw');
  assert.deepEqual(s.view(true).winners.map(w => w.name), ['c', 'b', 'a']);
  assert.throws(() => run(s, 'draw'), /noDraw/);
  run(s, 'reset');
  assert.throws(() => run(s, 'open', { round: 1 }), /stale/);
  assert.equal(s.view().winner, null);
  assert.equal(s.view().total, 0);
});

test('public overlay omits entrants and chat data', () => {
  const s = new Studio();
  run(s, 'open');
  s.chat({ user: 'Tester', message: '!join' });
  assert.ok(!JSON.stringify(s.view()).includes('Tester'));
  for (const field of ['entries', 'winners', 'chatters', 'messages', 'duplicates']) {
    assert.equal(field in s.view(), false);
  }
});
