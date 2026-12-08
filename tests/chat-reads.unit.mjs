// Чистая логика «прочитано» (isMessageRead) — Node, без браузера/БД.
import assert from 'node:assert/strict';
import { isMessageRead } from '../src/_front/helpers/chatReads.js';

const ME = 'me';
const YOU = 'you';
const T = (s) => new Date(s).toISOString();

// 1:1 — собеседник прочитал после отправки → прочитано.
assert.equal(
    isMessageRead({ created_at: T('2026-12-07T10:00:00Z') }, { users: [ME, YOU] }, { [YOU]: T('2026-12-07T10:05:00Z') }, ME),
    true,
);

// 1:1 — собеседник ещё не дочитал до этого сообщения → не прочитано.
assert.equal(
    isMessageRead({ created_at: T('2026-12-07T10:10:00Z') }, { users: [ME, YOU] }, { [YOU]: T('2026-12-07T10:05:00Z') }, ME),
    false,
);

// 1:1 — у собеседника нет водяного знака → не прочитано.
assert.equal(
    isMessageRead({ created_at: T('2026-12-07T10:00:00Z') }, { users: [ME, YOU] }, {}, ME),
    false,
);

// Группа — прочитал хотя бы один из остальных → прочитано.
assert.equal(
    isMessageRead(
        { created_at: T('2026-12-07T10:00:00Z') },
        { users: [ME, 'a', 'b'] },
        { a: T('2026-12-07T09:00:00Z'), b: T('2026-12-07T10:01:00Z') },
        ME,
    ),
    true,
);

// Группа — никто из остальных не прочитал → не прочитано.
assert.equal(
    isMessageRead({ created_at: T('2026-12-07T10:00:00Z') }, { users: [ME, 'a', 'b'] }, { a: T('2026-12-07T09:00:00Z') }, ME),
    false,
);

// Свой собственный водяной знак не считается.
assert.equal(
    isMessageRead({ created_at: T('2026-12-07T10:00:00Z') }, { users: [ME, YOU] }, { [ME]: T('2026-12-07T11:00:00Z') }, ME),
    false,
);

// Fallback на user_1/user_2, когда users[] не заполнен.
assert.equal(
    isMessageRead({ created_at: T('2026-12-07T10:00:00Z') }, { user_1: ME, user_2: YOU }, { [YOU]: T('2026-12-07T10:02:00Z') }, ME),
    true,
);

// Битые даты не роняют проверку.
assert.equal(
    isMessageRead({ created_at: 'not-a-date' }, { users: [ME, YOU] }, { [YOU]: T('2026-12-07T10:02:00Z') }, ME),
    false,
);

console.log('chat-reads unit: 8/8 PASS');
