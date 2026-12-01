<template>
    <div v-if="visible" class="pt">
        <!-- iPhone без установки на экран «Домой»: web-push там недоступен → подсказка вместо кнопки -->
        <p v-if="mode === 'ios-hint'" class="pt__hint">
            Чтобы получать уведомления на iPhone, добавьте МитГуру на экран «Домой»:
            <b>«Поделиться» → «На экран „Домой“»</b>, затем откройте приложение с иконки.
        </p>

        <!-- уже подписан: статус + выключить -->
        <template v-else-if="mode === 'subscribed'">
            <span class="pt__on" role="status">
                <svg class="pt__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0" />
                </svg>
                Push-уведомления подключены
            </span>
            <button type="button" class="pt__link" :disabled="busy" @click="disable">{{ busy ? '…' : 'Выключить' }}</button>
        </template>

        <!-- заблокировано в настройках браузера -->
        <p v-else-if="mode === 'denied'" class="pt__hint">Уведомления заблокированы в настройках браузера.</p>

        <p v-else-if="mode === 'checking'" class="pt__hint" role="status">Проверяем подключение уведомлений…</p>
        <template v-else-if="mode === 'sync_error'">
            <span class="pt__msg" role="status">Не удалось подключить уведомления.</span>
            <button type="button" class="pt__btn" :disabled="busy" @click="refresh">Повторить</button>
        </template>
        <template v-else-if="mode === 'disable_error'">
            <span class="pt__msg" role="status">Не удалось выключить уведомления.</span>
            <button type="button" class="pt__btn" :disabled="busy" @click="disable">Повторить выключение</button>
        </template>
        <template v-else-if="mode === 'account_disabled'">
            <span class="pt__hint">Уведомления выключены в настройках аккаунта.</span>
            <a class="pt__link" href="/profile">Настройки профиля</a>
        </template>
        <span v-if="msg && mode !== 'off'" class="pt__msg" role="status">{{ msg }}</span>

        <!-- можно включить -->
        <template v-if="mode === 'off'">
            <button type="button" class="pt__btn pt__connect" :disabled="busy" @click="enable">
                <svg class="pt__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0" />
                </svg>
                <span>{{ busy ? '…' : 'Подключить push-уведомления' }}</span>
            </button>
            <span v-if="msg" class="pt__msg">{{ msg }}</span>
        </template>
    </div>
</template>

<script setup>
// Переиспользуемая кнопка подписки на веб-пуши. Видна ВСЕМ залогиненным (не гостям).
// Разрешение запрашивается ТОЛЬКО по клику. Сервер/allowlist не трогает.
import { ref, onMounted, onUnmounted } from 'vue';
import { isPushSupported, subscribeToPush, unsubscribeFromPush, pushState } from '@/_front/chrome/pushClient.js';
import { readStoredSession, authCookieUser } from '@/_front/chrome/headerAccount.js';

const visible = ref(false);
const mode = ref(''); // browser, account and server synchronization states
const busy = ref(false);
const msg = ref('');

function isLoggedIn() {
    try { return !!(readStoredSession()?.user?.id || authCookieUser()?.id); } catch (_) { return false; }
}
function isIOS() {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function isStandalone() {
    if (typeof window === 'undefined') return false;
    return window.navigator.standalone === true
        || (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches);
}

let disposed = false;
async function refresh() {
    if (busy.value || disposed) return;
    if (!isLoggedIn()) { visible.value = false; return; }
    if (isIOS() && !isStandalone()) { mode.value = 'ios-hint'; visible.value = true; return; }
    if (!isPushSupported()) { visible.value = false; return; }
    visible.value = true; mode.value = 'checking'; busy.value = true; msg.value = '';
    try {
        const state = await pushState();
        if (disposed) return;
        if (!isLoggedIn() || state === 'unsupported') { visible.value = false; return; }
        mode.value = state;
    } catch (_) { if (!disposed) mode.value = 'sync_error'; }
    finally { busy.value = false; }
}

async function enable() {
    if (busy.value) return;
    busy.value = true; msg.value = '';
    try {
        const r = await subscribeToPush();
        if (r.ok) { mode.value = 'subscribed'; return; }
        const m = {
            unsupported: 'Уведомления недоступны в этом браузере.',
            no_vapid: 'Push ещё не настроен.',
            denied: 'Уведомления заблокированы в настройках браузера.',
            dismissed: 'Разрешение не выдано.',
            no_sw: 'Обновите страницу и попробуйте снова.',
            subscribe_failed: 'Не удалось подписаться.',
            save_failed: 'Не удалось сохранить подписку.',
        };
        msg.value = m[r.reason] || 'Не удалось включить уведомления.';
        if (r.reason === 'denied') mode.value = 'denied';
        if (r.reason === 'account_disabled') { mode.value = 'account_disabled'; msg.value = ''; }
        if (['sync_error', 'save_failed'].includes(r.reason)) { mode.value = 'sync_error'; msg.value = ''; }
    } catch (_) { msg.value = 'Ошибка. Попробуйте ещё раз.'; }
    finally { busy.value = false; }
}

async function disable() {
    if (busy.value) return;
    busy.value = true; msg.value = '';
    try { const result = await unsubscribeFromPush(); if (result.ok) mode.value = 'off'; else { mode.value = 'disable_error'; msg.value = ''; } }
    catch (_) { mode.value = 'disable_error'; msg.value = ''; }
    finally { busy.value = false; }
}

function resume() { if (!document.hidden && mode.value !== 'disable_error') void refresh(); }
onMounted(() => {
    void refresh();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
});
onUnmounted(() => {
    disposed = true;
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('pageshow', resume);
});
</script>

<style scoped>
.pt { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.pt__btn {
    padding: 12px 26px;
    border-radius: var(--r-pill);
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--ink-2);
    font-family: inherit;
    font-size: 0.98rem;
    font-weight: 700;
    cursor: pointer;
    transition: background 0.15s var(--ease-out), transform 0.15s var(--ease-out);
}
@media (hover: hover) and (pointer: fine) {
    .pt__btn:not(:disabled):hover { background: var(--bg-tint); color: var(--ink); transform: translateY(-1px); }
}
.pt__btn:disabled, .pt__link:disabled { opacity: 0.55; cursor: default; }
.pt__connect, .pt__on { display: inline-flex; align-items: center; gap: 8px; }
.pt__icon { width: 18px; height: 18px; flex: none; color: var(--ink-2); }
.pt__on { font-size: 0.94rem; font-weight: 600; color: var(--green); }
.pt__on .pt__icon { color: var(--blue-ink); }
.pt__link {
    border: none;
    background: none;
    padding: 0;
    color: var(--blue-ink);
    font-family: inherit;
    font-size: 0.94rem;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
}
.pt__link:not(:disabled):hover { text-decoration: underline; }
.pt :is(button, a):focus-visible { outline: 2px solid var(--blue-strong); outline-offset: 3px; }
.pt__hint, .pt__msg { margin: 0; font-size: 0.9rem; line-height: 1.4; color: var(--ink-2); }
.pt__hint b { color: var(--ink); }
</style>
