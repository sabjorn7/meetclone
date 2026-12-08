// Поэлементное «прочитано» для сообщений чатов.
// Источник — chat_reads.read_at (водяной знак на участника). Сообщение считается прочитанным,
// когда хотя бы один ДРУГОЙ участник чата имеет read_at >= created_at сообщения.
// В личке это единственный собеседник; в группе — «кто-то из остальных прочитал» (v1).

export function isMessageRead(message, chat, readsByUser, myId) {
    if (!message || !chat || !readsByUser) return false;
    const msgAt = new Date(message.created_at).getTime();
    if (!Number.isFinite(msgAt)) return false;

    const others = [];
    if (Array.isArray(chat.users) && chat.users.length) {
        for (const id of chat.users) if (id && id !== myId) others.push(id);
    } else {
        // fallback для строк, где users[] не заполнен (старые 1:1)
        if (chat.user_1 && chat.user_1 !== myId) others.push(chat.user_1);
        if (chat.user_2 && chat.user_2 !== myId) others.push(chat.user_2);
    }

    return others.some((uid) => {
        const at = readsByUser[uid];
        if (!at) return false;
        const t = new Date(at).getTime();
        return Number.isFinite(t) && t >= msgAt;
    });
}
