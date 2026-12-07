// Детерминированная проверка логики notificationclick из public/serviceworker.js.
// Загружает РЕАЛЬНЫЙ обработчик в изолированный контекст и прогоняет ветки:
//   URL-нормализация, matchAll, focus, navigate, openWindow, fallback.
// Не запускает браузер и не трогает production; Android-тап в реальном PWA здесь не воспроизводится.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = fs.readFileSync(new URL('../public/serviceworker.js', import.meta.url), 'utf8');

function loadHandler() {
  const handlers = {};
  const self = {
    location: { origin: 'https://app.meetgu.ru' },
    clients: {
      matchAll: async () => [],
      openWindow: async () => null,
    },
    registration: { showNotification: async () => {} },
    skipWaiting: () => {},
    addEventListener(type, fn) { handlers[type] = fn; },
  };
  self.self = self;
  const sandbox = { self, URL, console };
  vm.runInNewContext(source, sandbox, { filename: 'serviceworker.js' });
  handlers.__self = self;
  return handlers;
}

async function click(handlers, { url, clients, focusImpl, navigateImpl, openWindowImpl }) {
  const log = [];
  const mkClient = (o) => {
    const base = o.url || 'https://app.meetgu.ru/';
    const client = {
      url: base,
      focus: async () => {
        log.push(['focus', o.id, base]);
        if (focusImpl) return focusImpl(client);
        return o.focusResult;
      },
      navigate: async (u) => {
        log.push(['navigate', o.id, u]);
        if (navigateImpl) return navigateImpl(client, u);
        return o.navigateResult;
      },
    };
    return client;
  };
  const clientList = (clients || []).map(mkClient);

  handlers.__self.clients.matchAll = async () => {
    log.push(['matchAll']);
    return clientList;
  };
  handlers.__self.clients.openWindow = async (u) => {
    log.push(['openWindow', u]);
    if (openWindowImpl) return openWindowImpl(u);
    return { id: 'opened', url: u, focus: async () => { log.push(['focus', 'opened', u]); return {}; } };
  };

  const event = {
    notification: { close() { log.push(['close']); }, data: { url } },
    waitUntil(p) { log.push(['waitUntil']); },
  };
  let settled;
  const done = new Promise((resolve, reject) => {
    handlers.notificationclick.call(handlers.__self, {
      notification: event.notification,
      waitUntil(p) {
        log.push(['waitUntil']);
        p.then(
          (v) => { settled = true; resolve(v); },
          (e) => { settled = true; reject(e); },
        );
      },
    });
  });
  const result = await done;
  return { log, result };
}

const h = loadHandler();
assert.equal(typeof h.notificationclick, 'function', 'notificationclick должен быть зарегистрирован');

// 1. Приложение закрыто: matchAll пуст → openWindow с абсолютным URL.
{
  const { log, result } = await click(h, { url: '/chats?chat=abc', clients: [] });
  assert.equal(result.id, 'opened');
  assert.deepEqual(log.filter((x) => x[0] === 'openWindow'), [['openWindow', 'https://app.meetgu.ru/chats?chat=abc']]);
}

// 2. Окно уже на целевом URL → focus, без navigate и без openWindow.
{
  const { log } = await click(h, {
    url: '/streams?stream=s1',
    clients: [{ id: 'a', url: 'https://app.meetgu.ru/streams?stream=s1', focusResult: { id: 'a' } }],
  });
  const kinds = log.map((x) => x[0]);
  assert.ok(kinds.includes('focus') && !kinds.includes('navigate') && !kinds.includes('openWindow'));
}

// 3. Открытое окно на другой странице: focus ДО navigate, navigate с абсолютным URL, без openWindow.
{
  const { log } = await click(h, {
    url: '/chats?chat=abc',
    clients: [{ id: 'a', url: 'https://app.meetgu.ru/', focusResult: { id: 'a' }, navigateResult: { id: 'a' } }],
  });
  const fi = log.findIndex((x) => x[0] === 'focus');
  const ni = log.findIndex((x) => x[0] === 'navigate');
  assert.ok(fi !== -1 && ni !== -1 && fi < ni, 'focus должен выполняться раньше navigate');
  assert.deepEqual(log[ni], ['navigate', 'a', 'https://app.meetgu.ru/chats?chat=abc']);
  assert.ok(!log.some((x) => x[0] === 'openWindow'));
}

// 4. focus() отклонился (например, InvalidAccessError) → fallback на openWindow с целевым URL.
{
  const { log, result } = await click(h, {
    url: '/chats?chat=abc',
    clients: [{ id: 'a', url: 'https://app.meetgu.ru/', focusImpl: async () => { throw new DOMException('InvalidAccessError'); } }],
  });
  assert.equal(result.id, 'opened');
  assert.deepEqual(log.filter((x) => x[0] === 'openWindow'), [['openWindow', 'https://app.meetgu.ru/chats?chat=abc']]);
}

// 5. focus() вернул null (окно не удалось поднять) → fallback на openWindow.
{
  const { log, result } = await click(h, {
    url: '/club/?club=c1',
    clients: [{ id: 'a', url: 'https://app.meetgu.ru/', focusResult: null }],
  });
  assert.equal(result.id, 'opened');
  assert.deepEqual(log.filter((x) => x[0] === 'openWindow'), [['openWindow', 'https://app.meetgu.ru/club/?club=c1']]);
}

// 6. navigate() упал после успешного focus → ошибка поглощается, окно считается открытым.
{
  const { log, result } = await click(h, {
    url: '/streams?stream=s2',
    clients: [{ id: 'a', url: 'https://app.meetgu.ru/', focusResult: { id: 'a' }, navigateImpl: async () => { throw new Error('navigate failed'); } }],
  });
  assert.equal(result.id, 'a');
  assert.ok(!log.some((x) => x[0] === 'openWindow'));
}

// 7. Полный (абсолютный) URL в data.url не портится.
{
  const { log } = await click(h, {
    url: 'https://app.meetgu.ru/chats?chat=full',
    clients: [],
  });
  assert.deepEqual(log.filter((x) => x[0] === 'openWindow'), [['openWindow', 'https://app.meetgu.ru/chats?chat=full']]);
}

console.log('notificationclick unit: 7/7 scenarios PASS');
