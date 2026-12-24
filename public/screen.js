import { labels } from './translations.js';

export function duration(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

let previous;
export function renderScreen(state) {
  const root = document.getElementById('screen');
  const t = labels[state.lang];
  root.hidden = !state.visible;
  root.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  root.lang = state.lang;
  root.dataset.position = state.position;
  root.style.setProperty('--accent', state.color);
  if (!root.childElementCount) {
    root.innerHTML = '<div class="graphic"><div class="top"><span></span><time dir="ltr"></time></div><div class="big" dir="auto"></div><div class="bottom"><bdi></bdi><span></span></div></div>';
  }
  root.querySelector('.top span').textContent = state.winner ? t.winner : t[state.status];
  root.querySelector('time').textContent = state.endsAt ? duration(state.endsAt - state.now) : '';
  const big = root.querySelector('.big');
  big.textContent = state.winner ? '@' + state.winner : state.title;
  root.querySelector('bdi').textContent = state.winner ? state.title : state.status === 'closed' ? t.wait : state.keyword;
  root.querySelector('.bottom span').textContent = t.entries + ' · ' + state.total;
  if (previous !== state.winner) {
    big.classList.remove('won');
    if (state.winner) {
      void big.offsetWidth;
      big.classList.add('won');
    }
    previous = state.winner;
  }
}

if (document.body.classList.contains('obs')) {
  async function update() {
    try {
      const response = await fetch('/api/view', { signal: AbortSignal.timeout(3000) });
      if (!response.ok) throw new Error();
      renderScreen(await response.json());
    } catch {
      document.getElementById('screen').hidden = true;
    } finally {
      setTimeout(update, 500);
    }
  }
  update();
}
