import { AuthRetryableFetchError } from '@supabase/supabase-js';

// Compatibility envelope for the legacy scanner, NOT encryption. Only the
// session record is transformed; PKCE and other SDK keys retain their contract.
const PREFIX = 'mg-auth-v2:';
function encodeSession(value) {
    const bytes = new TextEncoder().encode(value);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return PREFIX + btoa(binary);
}
function decodeSession(value) {
    if (typeof value !== 'string' || !value.startsWith(PREFIX)) return null;
    try {
        const binary = atob(value.slice(PREFIX.length));
        const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch { return null; }
}

const diagnosticKey = 'mg:android-pwa-auth-diagnostic';
const diagnosticStarted = Date.now();
const diagnosticLifetime = 72 * 60 * 60 * 1000;
const diagnosticLimit = 100;

export function isAndroidPwa() {
    return /Android/i.test(navigator.userAgent) &&
        window.matchMedia('(display-mode: standalone)').matches;
}

function readAndroidPwaDiagnostic() {
    try {
        if (!isAndroidPwa()) return null;
        const state = JSON.parse(window.localStorage.getItem(diagnosticKey));
        if (state === null) return null;
        const remaining = state.expiresAt - Date.now();
        if (remaining > 0 && remaining <= diagnosticLifetime && Array.isArray(state.events)) return state;
        window.localStorage.removeItem(diagnosticKey);
    } catch { /* Storage may be unavailable. */ }
    return null;
}

export function androidPwaDiagnosticActive() {
    return readAndroidPwaDiagnostic() !== null;
}

export function startAndroidPwaDiagnostic() {
    try {
        if (!isAndroidPwa()) return false;
        if (!androidPwaDiagnosticActive()) {
            window.localStorage.setItem(diagnosticKey, JSON.stringify({
                expiresAt: Date.now() + diagnosticLifetime, events: [],
            }));
        }
        return true;
    } catch { return false; }
}

export function stopAndroidPwaDiagnostic() {
    window.localStorage.removeItem(diagnosticKey);
}

export function exportAndroidPwaDiagnostic() {
    return JSON.stringify(readAndroidPwaDiagnostic()?.events ?? [], null, 2);
}

function androidPwaDiagnosticEnabled() {
    return Date.now() - diagnosticStarted <= 120_000 && androidPwaDiagnosticActive();
}

export function traceAndroidPwaAuth(type, { sessionStored, status, code, sdk, view } = {}) {
    if (Date.now() - diagnosticStarted > 120_000) return;
    try {
        const state = readAndroidPwaDiagnostic();
        if (!state) return;
        const event = { type, time: new Date().toISOString(), sessionStored, status, code, sdk, view };
        state.events = [...state.events, event].slice(-diagnosticLimit);
        window.localStorage.setItem(diagnosticKey, JSON.stringify(state));
    } catch { /* Diagnostics must never affect auth. */ }
}

export function traceAndroidPwaStorage(stage, storageKey, details = {}) {
    if (!androidPwaDiagnosticEnabled()) return;
    try {
        traceAndroidPwaAuth(stage, {
            ...details,
            sessionStored: window.localStorage.getItem(storageKey) !== null,
        });
    } catch {
        traceAndroidPwaAuth(stage, { ...details, sessionStored: 'unavailable' });
    }
}

const refreshErrorCodes = new Set([
    'refresh_token_not_found', 'refresh_token_already_used', 'session_not_found',
    'session_expired', 'invalid_grant', 'unexpected_failure', 'over_request_rate_limit',
    'validation_failed', 'bad_json', 'bad_jwt', 'request_timeout', 'conflict',
]);

function traceRefresh(response) {
    const status = response.status;
    if (response.ok) {
        traceAndroidPwaAuth('refresh-response', { status, code: null });
    } else {
        response.clone().json().then(body => {
            const code = body?.error_code ?? body?.code ?? body?.error;
            traceAndroidPwaAuth('refresh-response', {
                status, code: refreshErrorCodes.has(code) ? code : code ? 'OTHER' : null,
            });
        }).catch(() => traceAndroidPwaAuth('refresh-response', { status, code: null }));
    }
}

// One SDK owns refresh and its coordination. Never issue an independent preflight request.
// This adapter only fences SDK storage commits and classifies transport failures.
export function authRecoveryOptions(projectUrl, storageKey, { storage, fetcher = globalThis.fetch, timeoutMs = 8000 } = {}) {
    traceAndroidPwaStorage('before-restore', storageKey);
    if (!storage) {
        try { storage = window.localStorage; storage.getItem(storageKey); }
        catch {
            // Same persistence limitation as the SDK fallback: usable for this
            // document only when browser policy denies localStorage entirely.
            const memory = new Map();
            storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) };
        }
    }
    const endpoint = new URL(`${projectUrl.replace(/\/$/, '')}/auth/v1/token`, window.location.origin);
    const commits = new Map();
    const retryable = () => new AuthRetryableFetchError('Temporary or superseded auth refresh', 0);
    const read = () => {
        const raw = decodeSession(storage.getItem(storageKey));
        try { return JSON.parse(raw || 'null'); } catch { return null; }
    };
    const matches = token => read()?.refresh_token === token;
    const adapter = {
        getItem: key => key === storageKey ? decodeSession(storage.getItem(key)) : storage.getItem(key),
        setItem(key, value) {
            if (key === storageKey) {
                let incoming;
                try { incoming = JSON.parse(value); } catch { throw retryable(); }
                const expected = commits.get(incoming?.access_token);
                if (expected !== undefined) {
                    commits.delete(incoming.access_token);
                    if (!matches(expected)) throw retryable();
                }
            }
            storage.setItem(key, key === storageKey ? encodeSession(value) : value);
        },
        // Terminal cleanup belongs to the pinned SDK; a persistent removal fence
        // cannot distinguish a later explicit logout from refresh cleanup.
        removeItem: key => storage.removeItem(key),
    };
    const fetch = async (input, init) => {
        let url;
        try { url = new URL(typeof input === 'string' ? input : input.url, window.location.origin); } catch { return fetcher(input, init); }
        if (url.origin !== endpoint.origin || url.pathname !== endpoint.pathname || url.searchParams.get('grant_type') !== 'refresh_token') return fetcher(input, init);
        let token;
        try { token = JSON.parse(init?.body)?.refresh_token; } catch { throw retryable(); }
        // Includes explicit logout's synchronous storage clear, and login in another tab.
        if (!token || !matches(token)) throw retryable();
        const controller = new AbortController();
        const abort = () => controller.abort();
        init?.signal?.addEventListener('abort', abort, { once: true });
        if (init?.signal?.aborted) abort();
        const timer = setTimeout(abort, timeoutMs);
        try {
            traceAndroidPwaAuth('refresh-request');
            let response;
            try {
                response = await fetcher(input, { ...init, signal: controller.signal });
            } catch (error) {
                traceAndroidPwaAuth('refresh-response', {
                    status: null, code: controller.signal.aborted ? 'ABORTED' : 'NETWORK_ERROR',
                });
                throw error;
            }
            if (androidPwaDiagnosticEnabled()) {
                try { traceRefresh(response); } catch { /* Diagnostic only. */ }
            }
            if (!matches(token)) throw retryable();
            if ([409, 429].includes(response.status) || response.status >= 500) {
                await response.body?.cancel();
                throw retryable();
            }
            if (response.ok) {
                const body = await response.clone().json().catch(() => null);
                if (!body?.access_token || !body.refresh_token || !body.user?.id || !Number.isFinite(body.expires_in) || body.expires_in <= 0) throw retryable();
                if (!matches(token)) throw retryable();
                // Bounded, in-memory only. The SDK still validates/normalizes the response.
                if (commits.size >= 8) commits.delete(commits.keys().next().value);
                commits.set(body.access_token, token);
            }
            return response;
        } catch (error) {
            if (controller.signal.aborted) throw retryable();
            throw error;
        } finally {
            clearTimeout(timer);
            init?.signal?.removeEventListener('abort', abort);
        }
    };
    return { auth: { storageKey, storage: adapter, autoRefreshToken: true, persistSession: true }, global: { fetch } };
}

// SDK retries are bounded. A later online/foreground event may try again, at most
// once per 30s (a new offline transition resets this cooldown), without polling/reload.
export function watchAuthRecovery(client, onPending = () => {}, onRecovered = () => {}) {
    let pending = false, last = -Infinity, stopped = false;
    const recover = () => {
        if (stopped || pending || document.visibilityState === 'hidden' || navigator.onLine === false || Date.now() - last < 30000) return;
        pending = true; last = Date.now();
        client.auth.getSession().then(({ error }) => error ? onPending() : onRecovered()).catch(onPending).finally(() => { pending = false; });
    };
    const offline = () => { last = -Infinity; };
    window.addEventListener('offline', offline);
    window.addEventListener('online', recover);
    window.addEventListener('pageshow', recover);
    document.addEventListener('visibilitychange', recover);
    return () => {
        stopped = true;
        window.removeEventListener('online', recover);
        window.removeEventListener('offline', offline);
        window.removeEventListener('pageshow', recover);
        document.removeEventListener('visibilitychange', recover);
    };
}
