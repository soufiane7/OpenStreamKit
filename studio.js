import { randomInt } from 'node:crypto';

export class InputError extends Error {}

function check(condition, code = 'invalid') {
  if (!condition) throw new InputError(code);
}

function clean(value, max) {
  check(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max);
  const text = value.trim().normalize('NFC');
  check(!/[\p{Cc}\p{Cf}]/u.test(text));
  return text;
}

function username(value) {
  check(typeof value === 'string', 'badName');
  const text = value.trim().replace(/^@/, '').normalize('NFC');
  check(/^[\p{L}\p{N}_][\p{L}\p{N}\p{M}_.-]{0,31}$/u.test(text), 'badName');
  return text;
}

function key(text) {
  return text.normalize('NFKC').toLowerCase();
}

const defaults = {
  title: 'Community giveaway', keyword: '!join', lang: 'en',
  color: '#c2ff76', position: 'bl', visible: true, minutes: 5
};

export class Studio {
  constructor({ clock = Date.now, choose = randomInt } = {}) {
    this.clock = clock;
    this.choose = choose;
    this.settings = { ...defaults };
    this.round = 0;
    this.reset();
  }

  reset() {
    this.round++;
    this.status = 'ready';
    this.endsAt = null;
    this.entries = new Map();
    this.winners = [];
    this.chatters = new Set();
    this.messages = 0;
    this.duplicates = 0;
  }

  tick() {
    if (this.status === 'open' && this.endsAt && this.clock() >= this.endsAt) {
      this.status = 'closed';
      this.endsAt = null;
    }
  }

  view(admin = false) {
    this.tick();
    const { minutes, ...settings } = this.settings;
    const state = {
      ...settings, round: this.round, status: this.status, endsAt: this.endsAt,
      total: this.entries.size + this.winners.length,
      winner: this.winners.at(-1)?.name ?? null, now: this.clock()
    };
    if (admin) Object.assign(state, {
      entries: [...this.entries.values()], winners: [...this.winners],
      minutes, messages: this.messages, chatters: this.chatters.size, duplicates: this.duplicates
    });
    return state;
  }

  add(names) {
    const fresh = new Map();
    for (const name of names) {
      const id = key(name);
      if (!this.entries.has(id) && !fresh.has(id)) fresh.set(id, name);
    }
    check(this.entries.size + fresh.size <= 5000, 'full');
    for (const [id, name] of fresh) this.entries.set(id, name);
    const duplicates = names.length - fresh.size;
    this.duplicates += duplicates;
    return { added: fresh.size, duplicates };
  }

  chat({ user, message }) {
    this.tick();
    check(this.status === 'open', 'notOpen');
    const name = username(user);
    check(typeof message === 'string' && message.length <= 2000);
    const matches = key(message.trim()) === key(this.settings.keyword);
    const result = matches ? this.add([name]) : { added: 0, duplicates: 0 };
    this.messages++;
    if (this.chatters.size < 50000) this.chatters.add(key(name));
    return result;
  }

  act(data) {
    this.tick();
    check(data && data.round === this.round, 'stale');
    switch (data.type) {
      case 'settings': {
        const { color, lang, position, minutes, visible } = data;
        check(['en', 'ar', 'fr'].includes(lang));
        check(['bl', 'br', 'center'].includes(position));
        check(typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color));
        check(Number.isInteger(minutes) && minutes >= 0 && minutes <= 180);
        check(typeof visible === 'boolean');
        const title = clean(data.title, 60);
        const keyword = clean(data.keyword, 24);
        check(!/\s/u.test(keyword), 'badKeyword');
        if (this.status !== 'ready') {
          check(keyword === this.settings.keyword && minutes === this.settings.minutes, 'locked');
        }
        this.settings = { title, keyword, color, lang, position, minutes, visible };
        break;
      }
      case 'open':
        check(this.status === 'ready', 'locked');
        this.status = 'open';
        this.endsAt = this.settings.minutes ? this.clock() + this.settings.minutes * 60000 : null;
        break;
      case 'close':
        check(this.status === 'open', 'notOpen');
        this.status = 'closed';
        this.endsAt = null;
        break;
      case 'add': {
        check(this.status === 'open', 'notOpen');
        check(typeof data.names === 'string');
        const names = data.names.split(/[\n,،]+/).filter(s => s.trim()).map(username);
        check(names.length > 0, 'badName');
        return this.add(names);
      }
      case 'remove':
        check(this.status === 'open', 'notOpen');
        check(this.entries.delete(key(username(data.name))), 'stale');
        break;
      case 'draw': {
        check(this.status === 'closed' && this.entries.size, 'noDraw');
        check(data.drawIndex === this.winners.length, 'stale');
        const id = [...this.entries.keys()][this.choose(this.entries.size)];
        this.winners.push({ name: this.entries.get(id), at: this.clock() });
        this.entries.delete(id);
        break;
      }
      case 'reset':
        check(data.drawIndex === this.winners.length, 'stale');
        this.reset();
        break;
      default: throw new InputError('invalid');
    }
    return {};
  }
}
