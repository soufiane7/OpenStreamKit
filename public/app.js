import { renderScreen, duration } from './screen.js';
import { labels } from './translations.js';

const $ = id => document.getElementById(id);
const settings = ['title', 'keyword', 'minutes', 'color', 'position', 'lang', 'visible'];
let state, dirty = false, busy = false, revision = 0, connected = false;
let toastTimer, lastEntries, lastWinners;
const t = () => labels[$('lang').value];

function translate() {
  const language = $('lang').value;
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-t]').forEach(el => el.textContent = t()[el.dataset.t]);
  $('names').placeholder = t().placeholder;
  $('names').setAttribute('aria-label', t().people);
  $('connection').textContent = connected ? t().online : t().offline;
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4200);
}

async function request(path, data) {
  const options = { headers: { 'X-Studio': '1' }, signal: AbortSignal.timeout(5000) };
  if (data) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }
  const response = await fetch(path, options);
  const value = await response.json();
  if (!response.ok) throw new Error(value.error);
  return value;
}

function readSettings() {
  const values = Object.fromEntries(settings.map(id => [id, $(id).value]));
  values.minutes = Number(values.minutes);
  values.visible = $('visible').checked;
  return values;
}

function showLists() {
  const lang = $('lang').value;
  const entries = state.entries.slice(-100).reverse();
  const stamp = JSON.stringify([lang, entries, state.status]);
  if (stamp !== lastEntries) {
    lastEntries = stamp;
    $('entryList').replaceChildren(...entries.map(name => {
      const row = document.createElement('div');
      const label = document.createElement('bdi');
      label.textContent = '@' + name;
      row.append(label);
      if (state.status === 'open') {
        const remove = document.createElement('button');
        remove.className = 'plain';
        remove.textContent = '×';
        remove.setAttribute('aria-label', t().remove + ' ' + name);
        remove.onclick = () => act('remove', { name });
        row.append(remove);
      }
      return row;
    }));
  }
  const winners = JSON.stringify([lang, state.winners]);
  if (winners !== lastWinners) {
    lastWinners = winners;
    $('winnerList').replaceChildren(...state.winners.map(({ name, at }, index) => {
      const row = document.createElement('li');
      const label = document.createElement('bdi');
      label.textContent = '#' + (index + 1) + '   @' + name;
      const time = document.createElement('time');
      time.textContent = new Date(at).toLocaleTimeString(lang);
      row.append(label, time);
      return row;
    }).reverse());
  }
  $('winnerHint').hidden = !!state.winners.length;
  $('csv').disabled = !state.winners.length;
  $('remaining').textContent = t().left + ' · ' + state.entries.length + (state.entries.length > 100 ? ' (100 / ' + state.entries.length + ')' : '');
}

function render() {
  $('connection').textContent = connected ? t().online : t().offline;
  $('connection').classList.toggle('active', connected);
  for (const id of ['reset', 'chat', 'action', 'add', 'save', 'applyOverlay']) $(id).disabled = !connected || busy;
  if (!state) return;
  const config = readSettings();
  const { status, winners, entries } = state;
  const open = status === 'open';
  const closed = status === 'closed';
  $('round').textContent = t().round + ' ' + String(state.round).padStart(2, '0');
  for (const id of ['total', 'chatters', 'duplicates']) $(id).textContent = state[id];
  $('count').textContent = winners.length;
  $('badge').textContent = t()[status] + (state.endsAt ? ' · ' + duration(state.endsAt - state.now) : '');
  $('badge').dataset.status = status;
  $('keyword').disabled = $('minutes').disabled = status !== 'ready';
  $('names').disabled = !open;
  $('add').disabled ||= !open || !$('names').value.trim();
  $('applyOverlay').hidden = $('save').hidden = !dirty;
  $('action').textContent = open ? t().stop : !closed ? t().start : !entries.length ? t().done : winners.length ? t().next : t().draw;
  $('action').disabled ||= closed && !entries.length;
  $('note').textContent = open ? t().openNote + ' · ' + state.messages : !closed ? t().readyNote : state.total ? t().closedNote : t().empty;
  $('colorValue').textContent = config.color.toUpperCase();
  $('hiddenLabel').hidden = config.visible;
  renderScreen({ ...state, ...config });
  showLists();
}

function sync(next, force = false) {
  const changed = state && state.round !== next.round;
  if (changed) $('names').value = '';
  if (force || !dirty || changed || (state?.status === 'ready' && next.status !== 'ready')) {
    for (const id of settings) {
      if (id === 'visible') $(id).checked = next.visible;
      else if ($(id).value !== String(next[id])) $(id).value = next[id];
    }
    dirty = false;
    if (document.documentElement.lang !== next.lang) translate();
  }
  connected = true;
  state = next;
  render();
}

async function poll() {
  const current = revision;
  try {
    if (!busy) {
      const next = await request('/api/state');
      if (!busy && current === revision) sync(next);
    }
  } catch {
    if (current === revision) { connected = false; render(); }
  } finally { setTimeout(poll, 900); }
}

async function act(type, extra = {}) {
  if (busy || !connected || !state) return;
  busy = true;
  revision++;
  render();
  try {
    const perform = (op, props) => request('/api/action', {
      type: op, round: state.round, drawIndex: state.winners.length, ...props
    });
    if (dirty && ['open', 'settings'].includes(type)) {
      sync((await perform('settings', readSettings())).state, true);
    }
    if (type === 'settings') toast(t().saved);
    else {
      const result = await perform(type, extra);
      sync(result.state, type === 'reset');
      if (type === 'add') {
        $('names').value = '';
        toast(t().added + ' · ' + result.added + '    ' + t().duplicates + ' · ' + result.duplicates);
      }
    }
  } catch (error) {
    toast(t()[error.message] || t().unexpected);
  } finally { busy = false; render(); }
}

function dialog(title, text, label, callback, endpoint = '') {
  $('dialogTitle').textContent = title;
  $('description').textContent = text;
  $('endpoint').hidden = !endpoint;
  $('endpoint').textContent = endpoint;
  $('fallback').hidden = true;
  $('confirm').textContent = label;
  $('confirm').hidden = !callback;
  $('confirm').onclick = () => { $('dialog').close(); callback(); };
  $('dialog').showModal();
}

async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    toast(t().copied);
  } catch {
    dialog(t().copyByHand, '', '', null);
    $('fallback').value = value;
    $('fallback').hidden = false;
    $('fallback').select();
  }
}

const obsUrl = location.origin + '/overlay';
$('url').textContent = obsUrl;
$('copy').onclick = () => copy(obsUrl);
$('help').onclick = () => dialog(t().guide, t().helpBody, t().copy, () => copy(obsUrl), obsUrl);
$('dismiss').onclick = () => $('dialog').close();
$('dialog').onclose = () => { if (!$('dialog').open) $('fallback').value = ''; };
$('chat').onclick = () => dialog(t().chat, t().chatBody, t().token, async () => {
  try { await copy((await request('/api/token')).token); } catch { toast(t().unexpected); }
}, 'POST ' + location.origin + '/api/chat');
$('reset').onclick = () => {
  const { round, winners } = state;
  dialog(t().reset, t().resetBody, t().reset, () => act('reset', { round, drawIndex: winners.length }));
};
$('action').onclick = () => act({ ready: 'open', open: 'close', closed: 'draw' }[state.status]);
$('applyOverlay').onclick = $('save').onclick = () => act('settings');
$('add').onclick = () => act('add', { names: $('names').value });
$('names').oninput = render;
for (const id of settings) {
  $(id).oninput = () => {
    dirty = true;
    if (id === 'lang') translate();
    render();
  };
}
$('csv').onclick = () => {
  const csv = ['round,draw,username,drawn_at_utc', ...state.winners.map((w, i) =>
    [state.round, i + 1, w.name, new Date(w.at).toISOString()].join(','))].join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = 'openstreamkit-round-' + state.round + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
};

translate();
render();
poll();
