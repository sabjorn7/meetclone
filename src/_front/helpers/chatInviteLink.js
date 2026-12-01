const PREFIX = '#chat-invite-';
const TOKEN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function isChatInviteHash(hash) {
    return hash.startsWith(PREFIX);
}

export function chatInviteToken(hash) {
    if (!isChatInviteHash(hash)) return null;
    const token = hash.slice(PREFIX.length);
    return TOKEN.test(token) ? token : null;
}

export function chatInviteHref(token, path = '/chats/') {
    return `${path}${PREFIX}${token}`;
}

export function chatInviteReturnPath(hash) {
    const token = chatInviteToken(hash);
    return token ? chatInviteHref(token) : null;
}
