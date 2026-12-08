<!--
  ChatsPage.vue — "/chats" in the MeetGuru promo (pd-*) brand language. Demo at /chats-demo; the live
  WeWeb /chats is untouched.

  STAGE 1 — 1-on-1 (shipped & verified): chats.user_1/user_2, read[], sort_date; messages.creator/text/chat.
  STAGE 2 — groups (this file): a chat is a GROUP when chats.users[] has >2 members (is_group is a GENERATED
  column = array_length(users,1) > 2). Membership is the chats.users uuid[] array — the single source of
  truth (chat_participants is a VIEW over it, read-only). Group ops mutate only chats.users / chats.title.

  Faithful to the WeWeb model + LIVE DB triggers:
    - list = chats where users[] contains me, ordered by sort_date DESC (covers 1-on-1 AND groups).
    - open user X (1-on-1): find (user_1,user_2)=(me,X)|(X,me), else insert {user_1:me, user_2:X, users:[me,X], read:[me,X]}.
    - create group: insert {users:[...members, me], read:[...members, me], title, creator:me}. is_group derives.
    - send: insert messages {chat, text, creator:me}. LIVE triggers then set chats.read=[me] (→ unread for
      everyone else, N-member-correct) and chats.sort_date=now; we also patch locally for snappy UI.
    - rename / add / remove / leave / delete: update or delete the chats row; triggers cascade messages +
      users.chats[]. Rename & delete are creator-only; anyone can leave.
    - realtime: a per-active-chat messages channel; a chats channel that reflects reorder, unread, rename,
      being added to / removed from a group, and deletion.
-->
<template>
    <main class="pd" :class="{ 'is-ready': ready }">
        <section v-if="inviteHash" class="pd-hero">
            <div class="pd-wrap">
                <div class="pd-group-avatar-row">
                    <GroupChatAvatar v-if="invitePreview" class="pd-chatrow__ava" :src="groupAvatarUrl(invitePreview.avatar_path)" />
                    <h1 class="pd-hero__title">{{ invitePreview?.title || 'Приглашение в групповой чат' }}</h1>
                </div>
                <p v-if="invitePreview?.description" class="pd-hero__sub pd-group-description">{{ invitePreview.description }}</p>
                <p v-if="inviteLoading" class="pd-hero__sub" role="status">Загружаем приглашение…</p>
                <p v-if="inviteError" class="pd-hero__sub" role="alert">{{ inviteError }}</p>
                <div class="pd-invite__actions">
                    <template v-if="invitePreview">
                        <button v-if="inviteUser" class="pd-btn" type="button" :disabled="inviteJoining" @click="joinInvite">
                            {{ inviteJoining ? 'Вступаем…' : 'Вступить' }}
                        </button>
                        <a v-else class="pd-btn" :href="chatInviteHref(inviteToken, '/login/')">Войти, чтобы вступить</a>
                    </template>
                    <a class="pd-btn pd-btn--ghost" href="/chats/">К чатам</a>
                </div>
            </div>
        </section>
        <header v-else-if="!activeChat" class="pd-hero">
            <div class="pd-wrap">
                <h1 class="pd-hero__title" data-reveal>Чаты</h1>
                <p class="pd-hero__sub" data-reveal>Личные сообщения и группы с преподавателями и участниками сообщества.</p>
            </div>
        </header>

        <section v-if="!inviteHash && !myId" class="pd-section">
            <div class="pd-wrap">
                <p>Для просмотра чатов необходимо войти в аккаунт. Если вы уже вошли, дождитесь восстановления сессии.</p>
                <a href="/login">Войти</a>
            </div>
        </section>
        <section v-else-if="!inviteHash" class="pd-section">
            <div class="pd-wrap">
                <div class="pd-chat" data-reveal>
                    <!-- ── LEFT: search + new group + my chats ─────────── -->
                    <aside class="pd-chat__side" :class="{ 'is-hidden': !!activeChat }">
                        <label class="pd-search">
                            <svg viewBox="0 0 24 24" class="pd-ic" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
                            <input v-model="searchQ" type="search" placeholder="Найти пользователя" aria-label="Найти пользователя" @input="onSearch" />
                        </label>

                        <button class="pd-newgroup" type="button" @click="openCreate">
                            <svg viewBox="0 0 24 24" class="pd-ic" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg>
                            Новая группа
                        </button>

                        <div class="pd-chat__list">
                            <!-- search results (start a new 1-on-1) -->
                            <template v-if="searchQ.trim()">
                                <p class="pd-chat__hint">{{ searching ? 'Поиск…' : (searchResults.length ? 'Начать чат:' : 'Никого не найдено') }}</p>
                                <button v-for="u in searchResults" :key="u.id" class="pd-chatrow" type="button" @click="openChat(u.id)">
                                    <img v-if="u.Photo" class="pd-chatrow__ava" :src="u.Photo" :alt="u.Name" />
                                    <span v-else class="pd-chatrow__ava pd-chatrow__ava--i">{{ initials(u.Name) }}</span>
                                    <span class="pd-chatrow__body"><b>{{ u.Name || 'Пользователь' }}</b></span>
                                </button>
                            </template>

                            <!-- my chats -->
                            <template v-else>
                                <p v-if="!myChats.length && !loading" class="pd-chat__hint">Пока нет диалогов. Найдите пользователя выше или создайте группу.</p>
                                <button
                                    v-for="c in myChats" :key="c.id"
                                    class="pd-chatrow" :class="{ 'is-on': activeChat && activeChat.id === c.id, 'is-unread': isUnread(c) }"
                                    type="button" @click="openChatRow(c)"
                                >
                                    <template v-if="isGroup(c)">
                                        <GroupChatAvatar class="pd-chatrow__ava" :src="groupAvatarUrl(c.avatar_path)" />
                                    </template>
                                    <template v-else>
                                        <img v-if="other(c)?.Photo" class="pd-chatrow__ava" :src="other(c).Photo" :alt="other(c).Name" />
                                        <span v-else class="pd-chatrow__ava pd-chatrow__ava--i">{{ initials(other(c)?.Name) }}</span>
                                    </template>
                                    <span class="pd-chatrow__body">
                                        <b>{{ chatTitle(c) }}</b>
                                        <span v-if="isGroup(c)" class="pd-chatrow__last">{{ (c.users || []).length }} участников</span>
                                        <span v-else-if="c.preview" class="pd-chatrow__last">{{ c.preview }}</span>
                                    </span>
                                    <span v-if="isUnread(c)" class="pd-chatrow__dot" aria-label="Непрочитано"></span>
                                </button>
                            </template>
                        </div>
                    </aside>

                    <!-- ── RIGHT: active thread ────────────────────── -->
                    <div class="pd-chat__main" :class="{ 'is-hidden': !activeChat }">
                        <template v-if="activeChat">
                            <div class="pd-thread__head">
                                <button class="pd-thread__back" type="button" aria-label="Назад к чатам" @click="closeActive">
                                    <svg viewBox="0 0 24 24" class="pd-ic" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
                                </button>
                                <template v-if="isGroup(activeChat)">
                                    <GroupChatAvatar class="pd-thread__ava" :src="groupAvatarUrl(activeChat.avatar_path)" />
                                    <div class="pd-thread__titles">
                                        <b>{{ chatTitle(activeChat) }}</b>
                                        <span class="pd-thread__meta">{{ (activeChat.users || []).length }} участников</span>
                                    </div>
                                    <button class="pd-thread__manage" type="button" @click="mgmtOpen = !mgmtOpen" :aria-expanded="mgmtOpen">
                                        {{ mgmtOpen ? 'Скрыть' : 'Участники' }}
                                    </button>
                                </template>
                                <template v-else>
                                    <img v-if="other(activeChat)?.Photo" class="pd-thread__ava" :src="other(activeChat).Photo" :alt="other(activeChat).Name" />
                                    <span v-else class="pd-thread__ava pd-thread__ava--i">{{ initials(other(activeChat)?.Name) }}</span>
                                    <a
                                        v-if="otherId(activeChat)"
                                        class="pd-thread__name"
                                        :href="`/profile_page?user=${otherId(activeChat)}`"
                                        title="Открыть профиль собеседника"
                                    >{{ chatTitle(activeChat) }}</a>
                                    <b v-else>{{ chatTitle(activeChat) }}</b>
                                    <span v-if="confirmAction === 'delete'" class="pd-confirm pd-confirm--head">
                                        Удалить диалог?
                                        <button class="pd-btn pd-btn--sm pd-btn--danger" type="button" @click="deleteActiveChat">Да</button>
                                        <button class="pd-btn pd-btn--sm pd-btn--ghost" type="button" @click="confirmAction = null">Нет</button>
                                    </span>
                                    <button v-else class="pd-thread__del" type="button" aria-label="Удалить диалог" @click="confirmAction = 'delete'">
                                        <svg viewBox="0 0 24 24" class="pd-ic" aria-hidden="true"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m2 0v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7"/><path d="M10 11v6M14 11v6"/></svg>
                                    </button>
                                </template>
                            </div>

                            <!-- group management panel -->
                            <div v-if="isGroup(activeChat) && mgmtOpen" class="pd-group">
                                <div class="pd-group-avatar-row">
                                    <GroupChatAvatar class="pd-thread__ava" :src="groupAvatarUrl(activeChat.avatar_path)" />
                                    <div v-if="isCreator(activeChat)" class="pd-group__actions">
                                        <input ref="groupAvatarInput" type="file" class="pd-hidden-file"
                                            accept="image/jpeg,image/png,image/webp" @change="onGroupAvatarFile" />
                                        <button class="pd-btn pd-btn--sm pd-btn--ghost" type="button" :disabled="avatarBusy"
                                            @click="groupAvatarInput?.click()">
                                            {{ activeChat.avatar_path ? 'Заменить аватарку' : 'Загрузить аватарку' }}
                                        </button>
                                        <button v-if="activeChat.avatar_path" class="pd-btn pd-btn--sm pd-btn--ghost" type="button"
                                            :disabled="avatarBusy" @click="changeGroupAvatar(null)">Удалить аватарку</button>
                                    </div>
                                </div>
                                <span v-if="avatarNotice?.chatId === activeChat.id" role="status">{{ avatarNotice.text }}</span>
                                <div v-if="renaming" class="pd-group__rename">
                                    <input v-model="renameVal" type="text" placeholder="Название группы" aria-label="Название группы" maxlength="80" />
                                    <button class="pd-btn pd-btn--sm" type="button" :disabled="!renameVal.trim()" @click="saveRename">Сохранить</button>
                                    <button class="pd-btn pd-btn--sm pd-btn--ghost" type="button" @click="renaming = false">Отмена</button>
                                </div>
                                <div v-else-if="isCreator(activeChat)" class="pd-group__row">
                                    <button class="pd-linkbtn" type="button" @click="startRename">Переименовать группу</button>
                                    <button v-if="!descriptionEdit" class="pd-linkbtn" type="button" @click="startDescription">
                                        {{ activeChat.description?.trim() ? 'Изменить описание' : 'Добавить описание' }}
                                    </button>
                                </div>

                                <form v-if="descriptionEdit && isCreator(activeChat)" class="pd-description-form" @submit.prevent="saveDescription">
                                    <label for="group-description">Описание группы</label>
                                    <textarea id="group-description" v-model="descriptionEdit.value" rows="3"
                                        aria-describedby="group-description-length" :disabled="descriptionEdit.busy" />
                                    <small id="group-description-length">{{ descriptionLength }} / {{ DESCRIPTION_LIMIT }} символов</small>
                                    <p v-if="descriptionEdit.error" role="alert">{{ descriptionEdit.error }}</p>
                                    <div class="pd-group__actions">
                                        <button class="pd-btn pd-btn--sm" type="submit"
                                            :disabled="descriptionEdit.busy || descriptionLength > DESCRIPTION_LIMIT">Сохранить</button>
                                        <button class="pd-btn pd-btn--sm pd-btn--ghost" type="button" @click="descriptionEdit = null">Отмена</button>
                                    </div>
                                </form>
                                <p v-else-if="activeChat.description?.trim()" class="pd-group-description pd-group__description">{{ activeChat.description }}</p>

                                <div class="pd-group__members">
                                    <span v-for="m in members(activeChat)" :key="m.id" class="pd-chip">
                                        <img v-if="m.Photo" class="pd-chip__ava" :src="m.Photo" :alt="m.Name" />
                                        <span v-else class="pd-chip__ava pd-chip__ava--i">{{ initials(m.Name) }}</span>
                                        <span class="pd-chip__name">{{ m.id === myId ? 'Вы' : (m.Name || 'Участник') }}</span>
                                        <button
                                            v-if="canRemove(activeChat, m.id)"
                                            class="pd-chip__x" type="button"
                                            :aria-label="m.id === myId ? 'Выйти из группы' : 'Удалить участника'"
                                            @click="removeMember(m.id)"
                                        >×</button>
                                    </span>
                                </div>

                                <div class="pd-group__actions">
                                    <button v-if="isCreator(activeChat)" class="pd-btn pd-btn--sm" type="button" @click="openAdd">＋ Добавить</button>
                                    <template v-if="isCreator(activeChat)">
                                        <button class="pd-btn pd-btn--sm pd-btn--ghost" type="button" :disabled="activeInvite?.busy" @click="shareInvite">
                                            {{ activeInvite?.url ? 'Скопировать ссылку' : 'Пригласить по ссылке' }}
                                        </button>
                                        <button v-if="confirmAction !== 'delete'" class="pd-btn pd-btn--sm pd-btn--danger" type="button" @click="confirmAction = 'delete'">Удалить группу</button>
                                        <span v-else class="pd-confirm">
                                            Удалить для всех?
                                            <button class="pd-btn pd-btn--sm pd-btn--danger" type="button" @click="deleteActiveChat">Да</button>
                                            <button class="pd-btn pd-btn--sm pd-btn--ghost" type="button" @click="confirmAction = null">Нет</button>
                                        </span>
                                    </template>
                                    <template v-else>
                                        <button v-if="confirmAction !== 'leave'" class="pd-btn pd-btn--sm pd-btn--ghost" type="button" @click="confirmAction = 'leave'">Выйти из группы</button>
                                        <span v-else class="pd-confirm">
                                            Выйти?
                                            <button class="pd-btn pd-btn--sm pd-btn--danger" type="button" @click="removeMember(myId)">Да</button>
                                            <button class="pd-btn pd-btn--sm pd-btn--ghost" type="button" @click="confirmAction = null">Нет</button>
                                        </span>
                                    </template>
                                </div>
                                <template v-if="isCreator(activeChat) && activeInvite">
                                    <input v-if="activeInvite.url" class="pd-invite__url" type="text" readonly
                                        aria-label="Ссылка-приглашение" :value="activeInvite.url" @focus="$event.target.select()" />
                                    <span v-if="activeInvite.note" role="status">{{ activeInvite.note }}</span>
                                </template>
                            </div>

                            <p v-if="modNote" class="pd-modnote">{{ modNote }}</p>
                            <div ref="threadEl" class="pd-thread__body">
                                <p v-if="!visibleMessages.length" class="pd-thread__empty">Нет сообщений. Напишите первым!</p>
                                <div
                                    v-for="m in visibleMessages" :key="m.id"
                                    class="pd-msg" :class="{ 'is-mine': m.creator === myId, 'is-grp': showSender(m) }"
                                >
                                    <component v-if="showSender(m)" :is="senderHref(m) ? 'a' : 'span'" :href="senderHref(m)" class="pd-msg__author-avatar" :aria-label="`Профиль: ${senderName(m)}`">
                                        <img v-if="usersById[m.creator]?.Photo" class="pd-msg__ava" :src="usersById[m.creator].Photo" :alt="senderName(m)" />
                                        <span v-else class="pd-msg__ava pd-msg__ava--i">{{ usersById[m.creator]?.Name ? initials(senderName(m)) : '·' }}</span>
                                    </component>
                                    <div class="pd-msg__col">
                                        <component v-if="showSender(m)" :is="senderHref(m) ? 'a' : 'span'" :href="senderHref(m)" class="pd-msg__sender">{{ senderName(m) }}</component>
                                        <div class="pd-msg__bubble">
                                            <a v-if="m.attachment_url && m.attachment_type === 'image'" class="pd-msg__img" :href="m.attachment_url" target="_blank" rel="noopener">
                                                <img :src="m.attachment_url" :alt="m.attachment_name || 'Изображение'" loading="lazy" />
                                            </a>
                                            <VoiceMessagePlayer v-else-if="m.attachment_url && m.attachment_type === 'audio'" class="pd-msg__voice" :src="m.attachment_url" :mine="m.creator === myId" />
                                            <a v-else-if="m.attachment_url" class="pd-msg__file" :href="m.attachment_url" target="_blank" rel="noopener" download>
                                                <span class="pd-msg__file-ico" aria-hidden="true">📄</span>
                                                <span class="pd-msg__file-meta">
                                                    <span class="pd-msg__file-name">{{ m.attachment_name || 'Файл' }}</span>
                                                    <span v-if="m.attachment_size" class="pd-msg__file-size">{{ formatBytes(m.attachment_size) }}</span>
                                                </span>
                                            </a>
                                            <span v-if="m.text" class="pd-msg__text"><ChatMessageText :text="m.text" /></span>
                                            <ChatLinkPreview v-if="m.text" :text="m.text" :mine="m.creator === myId" />
                                            <span class="pd-msg__time">{{ fmtTime(m.created_at) }}</span>
                                            <span
                                                v-if="m.creator === myId"
                                                class="pd-msg__tick" :class="{ 'is-read': isRead(m) }"
                                                :title="isRead(m) ? 'Прочитано' : 'Отправлено'"
                                                :aria-label="isRead(m) ? 'Прочитано' : 'Отправлено'"
                                            >{{ isRead(m) ? '✓✓' : '✓' }}</span>
                                        </div>
                                    </div>
                                    <div v-if="m.creator !== myId" class="pd-msg__mod">
                                        <button type="button" class="pd-msg__kebab" aria-label="Действия с сообщением" @click="msgMenuId = msgMenuId === m.id ? null : m.id">⋯</button>
                                        <div v-if="msgMenuId === m.id" class="pd-msg__menu">
                                            <button type="button" @click="reportMessage(m)">Пожаловаться</button>
                                            <button type="button" @click="toggleBlock(m.creator)">{{ blockedIds.has(m.creator) ? 'Разблокировать' : 'Заблокировать' }}</button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div class="pd-composer">
                                <div v-if="pendingPreview" class="pd-attach">
                                    <VoiceMessagePlayer v-if="pendingPreview.kind === 'audio'" class="pd-attach__voice" :src="pendingPreview.audioUrl" />
                                    <template v-else>
                                        <img v-if="pendingPreview.thumb" class="pd-attach__thumb" :src="pendingPreview.thumb" alt="" />
                                        <span v-else class="pd-attach__ico" aria-hidden="true">📄</span>
                                        <span class="pd-attach__meta">
                                            <span class="pd-attach__name">{{ pendingPreview.name }}</span>
                                            <span class="pd-attach__size">{{ pendingPreview.sizeLabel }}{{ uploading ? ' · загрузка…' : '' }}</span>
                                        </span>
                                    </template>
                                    <button type="button" class="pd-attach__x" :disabled="uploading" aria-label="Убрать файл" @click="clearAttachment">×</button>
                                </div>
                                <p v-if="attachError" class="pd-attach__err">{{ attachError }}</p>
                                <div v-if="recording" class="pd-recbar">
                                    <span class="pd-recbar__dot" aria-hidden="true"></span>
                                    <span class="pd-recbar__time">{{ recordLabel }}</span>
                                    <span class="pd-recbar__hint">Идёт запись…</span>
                                    <button type="button" class="pd-btn pd-btn--ghost pd-btn--sm" @click="cancelRecording">Отмена</button>
                                    <button type="button" class="pd-btn pd-btn--sm" @click="stopRecording">Стоп</button>
                                </div>
                                <div v-else-if="encoding" class="pd-recbar">
                                    <span class="pd-recbar__dot" aria-hidden="true"></span>
                                    <span class="pd-recbar__hint">Обработка записи…</span>
                                </div>
                                <form v-else class="pd-thread__input" @submit.prevent="send">
                                    <input ref="fileInputEl" type="file" class="pd-hidden-file" :accept="ACCEPT_ATTR" @change="onPickFile" />
                                    <button type="button" class="pd-attach-btn" :disabled="sending || uploading" aria-label="Прикрепить файл" @click="fileInputEl?.click()">
                                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.44 11.05l-9.19 9.19a5 5 0 0 1-7.07-7.07l9.19-9.19a3 3 0 0 1 4.24 4.24l-9.2 9.19a1 1 0 0 1-1.41-1.41l8.49-8.49"/></svg>
                                    </button>
                                    <button v-if="audioSupported" type="button" class="pd-attach-btn" :disabled="sending || uploading || encoding || !!pendingFile" aria-label="Записать голосовое" @click="startRecording">
                                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M5 10v1a7 7 0 0 0 14 0v-1"/><path d="M12 19v3"/></svg>
                                    </button>
                                    <textarea
                                        ref="inputEl" v-model="text" rows="1" placeholder="Написать сообщение…" aria-label="Сообщение"
                                        :disabled="sending" @keydown.enter.exact="onEnter" @input="autogrow"
                                    ></textarea>
                                    <button class="pd-send" type="submit" :disabled="sending || uploading || (!text.trim() && !pendingFile)" aria-label="Отправить">
                                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-3-6-7-2z"/></svg>
                                    </button>
                                </form>
                            </div>
                        </template>

                        <div v-else class="pd-thread__none">
                            <img src="/images/minime-06.png" alt="" aria-hidden="true" />
                            <p>Выберите диалог, найдите пользователя или создайте группу.</p>
                        </div>
                    </div>
                </div>
            </div>
        </section>

        <!-- ── Create group / add participants modal ─────────────────── -->
        <div v-if="pickMode && !inviteHash" class="pd-modal" @click.self="closePick">
            <div class="pd-modal__panel" role="dialog" aria-modal="true">
                <div class="pd-modal__head">
                    <b>{{ pickMode === 'create' ? 'Новая группа' : 'Добавить участников' }}</b>
                    <button class="pd-modal__close" type="button" aria-label="Закрыть" @click="closePick">×</button>
                </div>

                <input v-if="pickMode === 'create'" v-model="pickTitle" class="pd-modal__title" type="text" placeholder="Название группы" aria-label="Название группы" maxlength="80" />

                <div v-if="pickSel.length" class="pd-modal__sel">
                    <span v-for="u in pickSel" :key="u.id" class="pd-chip pd-chip--sel">
                        <span class="pd-chip__name">{{ u.Name || 'Пользователь' }}</span>
                        <button class="pd-chip__x" type="button" aria-label="Убрать" @click="togglePick(u)">×</button>
                    </span>
                </div>

                <label class="pd-search pd-search--modal">
                    <svg viewBox="0 0 24 24" class="pd-ic" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
                    <input v-model="pickQ" type="search" placeholder="Найти пользователя" aria-label="Найти пользователя" @input="onPickSearch" />
                </label>

                <div class="pd-modal__list">
                    <p v-if="pickSearching" class="pd-chat__hint">Поиск…</p>
                    <p v-else-if="pickQ.trim() && !pickResults.length" class="pd-chat__hint">Никого не найдено</p>
                    <p v-else-if="!pickQ.trim()" class="pd-chat__hint">Начните вводить имя, чтобы найти людей.</p>
                    <button
                        v-for="u in pickResults" :key="u.id" class="pd-chatrow" type="button"
                        :class="{ 'is-picked': isPicked(u.id) }" @click="togglePick(u)"
                    >
                        <img v-if="u.Photo" class="pd-chatrow__ava" :src="u.Photo" :alt="u.Name" />
                        <span v-else class="pd-chatrow__ava pd-chatrow__ava--i">{{ initials(u.Name) }}</span>
                        <span class="pd-chatrow__body"><b>{{ u.Name || 'Пользователь' }}</b></span>
                        <span class="pd-pick" :class="{ 'is-on': isPicked(u.id) }" aria-hidden="true"></span>
                    </button>
                </div>

                <div class="pd-modal__foot">
                    <template v-if="pickMode === 'create'">
                        <button class="pd-btn" type="button" :disabled="pickSel.length < 2 || !pickTitle.trim() || pickBusy" @click="createGroup">
                            Создать группу
                        </button>
                        <span class="pd-modal__hint">Минимум 2 участника + вы</span>
                    </template>
                    <template v-else>
                        <button class="pd-btn" type="button" :disabled="!pickSel.length || pickBusy" @click="confirmAdd">Добавить</button>
                    </template>
                </div>
            </div>
        </div>
    </main>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { useRoute } from 'vue-router';
import { getSupabase, readStoredSession, authCookieUser } from '@/_front/chrome/headerAccount.js';
import { listBlockedUserIds, blockUser, unblockUser, reportContent } from '@/_front/moderation/moderationApi.js';
import { uploadChatFile, validateFile, formatBytes, ACCEPT_ATTR, pickAudioFormat, audioRecordingSupported } from '@/_front/helpers/chatAttachments.js';
import ChatLinkPreview from '@/_front/components/ChatLinkPreview.vue';
import ChatMessageText from '@/_front/components/ChatMessageText.vue';
import VoiceMessagePlayer from '@/_front/components/VoiceMessagePlayer.vue';
import GroupChatAvatar from '@/_front/components/GroupChatAvatar.vue';
import { encodeBlobToMp3 } from '@/_front/helpers/mp3Encode.js';
import { chatInviteHref, chatInviteToken, isChatInviteHash } from '@/_front/helpers/chatInviteLink.js';
import { isMessageRead } from '@/_front/helpers/chatReads.js';

const DESCRIPTION_LIMIT = 500;
const GROUP_AVATAR_BUCKET = 'profile';
const GROUP_AVATAR_LIMIT = 5 * 1024 * 1024;
const GROUP_AVATAR_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const CHAT_COLS = 'id, user_1, user_2, users, read, sort_date, is_group, title, creator, description, avatar_path';
const MSG_COLS = 'id, chat, text, creator, created_at, attachment_url, attachment_type, attachment_name, attachment_size';
const READ_COLS = 'chat_id, user_id, read_at';

const route = useRoute();
const myId = ref(null);
const myChats = ref([]);       // [{ id, user_1, user_2, users, read, sort_date, is_group, title, creator, preview }]
const usersById = ref({});     // uuid -> { id, Name, Photo }
const activeChat = ref(null);
const inviteHash = computed(() => isChatInviteHash(route.hash));
const inviteToken = computed(() => chatInviteToken(route.hash));
const invitePreview = ref(null);
const inviteUser = computed(() => readStoredSession()?.user?.id);
const inviteError = ref('');
const inviteLoading = ref(false);
const inviteJoining = ref(false);
const inviteShare = ref(null);
const activeInvite = computed(() => inviteShare.value?.chatId === activeChat.value?.id ? inviteShare.value : null);
const messages = ref([]);
const reads = ref({});          // user_id -> read_at (водяной знак «прочитано») для активного чата
const text = ref('');

// UGC moderation (Apple 1.2): blocked users' messages are hidden; per-message report/block menu.
const blockedIds = ref(new Set());   // uuids the current user has blocked
const msgMenuId = ref(null);         // id of the message whose action menu is open
const modNote = ref('');             // transient toast under the thread header
let modNoteTimer = null;
// A blocked user's messages disappear from the thread immediately (1-on-1 and groups alike).
const visibleMessages = computed(() => messages.value.filter((m) => m.creator === myId.value || !blockedIds.value.has(m.creator)));
const sending = ref(false);
// pending file attachment (selected but not yet sent)
const pendingFile = ref(null);       // the File object
const pendingPreview = ref(null);    // { kind, name, sizeLabel, thumb? (objectURL) }
const attachError = ref('');
const uploading = ref(false);
const fileInputEl = ref(null);
// voice recording (MediaRecorder)
const MAX_REC_SECS = 300;                       // 5-minute hard cap (auto-stop)
const audioSupported = audioRecordingSupported();
const recording = ref(false);
const recordSecs = ref(0);
const encoding = ref(false);   // transcoding the finished recording → MP3
let mediaRecorder = null;
let mediaStream = null;
let recChunks = [];
let recTimer = null;
let recCancelled = false;
let recFormat = null;
const recordLabel = computed(() => {
    const s = recordSecs.value;
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
});
const searchQ = ref('');
const searchResults = ref([]);
const searching = ref(false);
const loading = ref(true);
const ready = ref(false);
const threadEl = ref(null);
const inputEl = ref(null);

// group management
const mgmtOpen = ref(false);
const renaming = ref(false);
const renameVal = ref('');
const descriptionEdit = ref(null);
const groupAvatarInput = ref(null);
const avatarBusy = ref(false);
const avatarNotice = ref(null);
const descriptionLength = computed(() => Array.from(descriptionEdit.value?.value || '').length);
const confirmAction = ref(null);  // null | 'leave' | 'delete'

// create-group / add-participants modal
const pickMode = ref(null);       // null | 'create' | 'add'
const pickTitle = ref('');
const pickSel = ref([]);          // [{ id, Name, Photo }]
const pickQ = ref('');
const pickResults = ref([]);
const pickSearching = ref(false);
const pickBusy = ref(false);

// grow the textarea with its content (Shift+Enter newlines), capped at ~5 rows
function autogrow() {
    const el = inputEl.value;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 132) + 'px';
}
function resetInputHeight() { const el = inputEl.value; if (el) el.style.height = 'auto'; }

// On desktop, Enter sends (and prevents the newline). On touch devices Enter must insert a newline
// (send is the button) — so don't hijack it there.
const isTouch = (typeof window !== 'undefined') && (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);
function onEnter(e) { if (isTouch) return; e.preventDefault(); send(); }

let sb = null;
let msgChannel = null;   // per-active-chat messages stream
let chatsChannel = null; // list reorder + unread + membership
let readsChannel = null; // per-active-chat read watermarks (chat_reads)
let searchTimer = null;
let pickTimer = null;

function initials(name) {
    const p = (name || '').split(/\s+/).filter(Boolean);
    return ((p[0]?.[0] || '') + (p[1]?.[0] || '')).toUpperCase() || '·';
}
function fmtTime(iso) {
    const d = new Date(iso);
    if (!iso || isNaN(d)) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function isGroup(c) { return c?.is_group === true; }
function isCreator(c) { return !!c && c.creator === myId.value; }
function otherId(chat) { return chat?.user_1 === myId.value ? chat?.user_2 : chat?.user_1; }
function other(chat) { return usersById.value[otherId(chat)] || null; }
function chatTitle(c) {
    if (isGroup(c)) return c.title || 'Группа';
    return other(c)?.Name || 'Пользователь';
}
function members(c) { return (c?.users || []).map((id) => usersById.value[id]).filter(Boolean); }
function isUnread(chat) { return !!chat && Array.isArray(chat.read) && !chat.read.includes(myId.value); }
function senderName(m) { return usersById.value[m.creator]?.Name || 'Участник'; }
function showSender(m) { return isGroup(activeChat.value); }
function isRead(m) { return isMessageRead(m, activeChat.value, reads.value, myId.value); }
function senderHref(m) { return typeof m.creator === 'string' && m.creator ? `/profile_page?user=${encodeURIComponent(m.creator)}` : undefined; }
// creator can remove anyone but self via this button-set; anyone can remove (leave) themselves.
function canRemove(c, uid) { return uid === myId.value ? true : isCreator(c); }

async function loadInvite(hash) {
    invitePreview.value = null;
    inviteError.value = '';
    inviteJoining.value = false;
    const token = chatInviteToken(hash);
    inviteLoading.value = !!token;
    if (!token) {
        inviteError.value = 'Ссылка-приглашение недействительна.';
        return;
    }

    try {
        const { data, error } = await getSupabase().rpc('preview_group_chat_invite', { p_token: token, p_with_description: true });
        if (error) throw error;
        if (route.hash !== hash) return;
        if (data) invitePreview.value = data;
        else inviteError.value = 'Ссылка-приглашение недействительна.';
    } catch {
        if (route.hash === hash) inviteError.value = 'Не удалось загрузить приглашение. Обновите страницу.';
    } finally {
        if (route.hash === hash) inviteLoading.value = false;
    }
}

async function joinInvite() {
    if (!inviteToken.value || !inviteUser.value || inviteJoining.value) return;
    const hash = route.hash;
    inviteJoining.value = true;
    inviteError.value = '';

    try {
        const { data, error } = await getSupabase().rpc('join_group_chat_invite', { p_token: inviteToken.value });
        if (error) throw error;
        if (route.hash !== hash) return;
        if (data) window.location.replace(`/chats/?chat=${encodeURIComponent(data)}`);
        else {
            invitePreview.value = null;
            inviteError.value = 'Ссылка-приглашение недействительна.';
        }
    } catch {
        if (route.hash === hash) inviteError.value = 'Не удалось вступить в группу. Попробуйте ещё раз.';
    } finally {
        if (route.hash === hash) inviteJoining.value = false;
    }
}

async function load() {
    sb = getSupabase();
    myId.value = readStoredSession()?.user?.id || authCookieUser()?.id || null;
    if (!sb || !myId.value) { loading.value = false; return; }
    try { blockedIds.value = new Set(await listBlockedUserIds(myId.value)); } catch (e) { /* non-fatal */ }

    // one query covers 1-on-1 AND groups: chats whose users[] array contains me
    const { data: chats } = await sb.from('chats')
        .select(CHAT_COLS)
        .contains('users', [myId.value])
        .order('sort_date', { ascending: false, nullsFirst: false });
    myChats.value = chats || [];

    // resolve the "other" of each 1-on-1 for the list label (groups show title, no lookup needed)
    ensureUsers(myChats.value.filter((c) => !isGroup(c)).map((c) => otherId(c))).catch(() => {});

    subscribeChats();
    loading.value = false;

    if (route.query.user) await openChat(route.query.user); // deep-link /chats-demo?user=<id>
    else if (route.query.chat) {                            // deep-link /chats-demo?chat=<id>
        const c = myChats.value.find((x) => x.id === route.query.chat);
        if (c) openChatRow(c);
    }
    await nextTick();
    ready.value = true;
}

async function ensureUsers(ids) {
    const need = [...new Set(ids.filter((id) => id && !usersById.value[id]))];
    if (!need.length) return;
    // chunk the .in() — a single request with 100+ uuids overflows the request URL and fails silently
    for (let i = 0; i < need.length; i += 40) {
        const { data } = await sb.from('users').select('id, "Name", "Photo"').in('id', need.slice(i, i + 40));
        // Merge against current state: parallel group/sender lookups must not lose each other.
        usersById.value = { ...usersById.value, ...Object.fromEntries((data || []).map((u) => [u.id, u])) };
    }
}

function onSearch() {
    clearTimeout(searchTimer);
    const q = searchQ.value.trim();
    if (!q) { searchResults.value = []; return; }
    searching.value = true;
    searchTimer = setTimeout(async () => {
        const { data } = await sb.from('users').select('id, "Name", "Photo"').ilike('Name', `%${q}%`).neq('id', myId.value).limit(20);
        searchResults.value = data || [];
        searching.value = false;
    }, 280);
}

function openChatRow(c) { closeMgmt(); activeChat.value = c; afterOpen(c); }

// open (or create) the 1-on-1 chat with user X
async function openChat(xId) {
    if (!xId || xId === myId.value) return;
    searchQ.value = ''; searchResults.value = [];
    closeMgmt();
    await ensureUsers([xId]);
    // existing 1-on-1?
    let chat = myChats.value.find((c) => !isGroup(c) && otherId(c) === xId);
    if (!chat) {
        const { data: found } = await sb.from('chats')
            .select(CHAT_COLS)
            .or(`and(user_1.eq.${myId.value},user_2.eq.${xId}),and(user_1.eq.${xId},user_2.eq.${myId.value})`)
            .limit(1);
        chat = found?.[0];
        if (!chat) {
            const now = new Date().toISOString();
            // is_group is a GENERATED column — must NOT be set on insert. users:[me,X] keeps it a 1-on-1
            // (length 2) and makes contains-load + the reverse users.chats[] trigger work.
            const { data: created } = await sb.from('chats')
                .insert({ user_1: myId.value, user_2: xId, users: [myId.value, xId], read: [myId.value, xId], mod_date: now, sort_date: now })
                .select(CHAT_COLS).limit(1);
            chat = created?.[0];
        }
        if (chat) { chat = { ...chat, preview: '' }; myChats.value = [chat, ...myChats.value.filter((c) => c.id !== chat.id)]; }
    }
    if (!chat) return;
    activeChat.value = chat;
    afterOpen(chat);
}

async function afterOpen(chat) {
    msgMenuId.value = null;   // close any open message action menu when switching threads
    if (isGroup(chat)) ensureUsers(chat.users || []).catch(() => {});   // resolve member names/photos
    await loadMessages(chat.id);
    subscribeMessages(chat.id);
    subscribeReads(chat.id);
    markRead(chat);
}

async function loadMessages(chatId) {
    const [{ data }, { data: readRows }] = await Promise.all([
        sb.from('messages').select(MSG_COLS).eq('chat', chatId).order('created_at', { ascending: true }),
        sb.from('chat_reads').select(READ_COLS).eq('chat_id', chatId),
    ]);
    messages.value = data || [];
    const map = {};
    for (const r of (readRows || [])) if (r.user_id) map[r.user_id] = r.read_at;
    reads.value = map;
    // resolve any senders not yet known (former members etc.) so group sender labels render
    ensureUsers([...new Set((data || []).map((m) => m.creator))]).catch(() => {});
    scrollBottom();
}

// mark the active chat read by me (add me to read[])
async function markRead(chat) {
    if (!chat || isUnread(chat) === false) return;
    const read = [...new Set([...(chat.read || []), myId.value])];
    patchChat(chat.id, { read });
    // по-сообщению: обновляем СВОЙ водяной знак read_at; отправители увидят «прочитано» через realtime
    const now = new Date().toISOString();
    reads.value = { ...reads.value, [myId.value]: now };
    await Promise.all([
        sb.from('chats').update({ read }).eq('id', chat.id),
        sb.from('chat_reads').upsert({ chat_id: chat.id, user_id: myId.value, read_at: now }, { onConflict: 'chat_id,user_id' }),
    ]);
}

async function send() {
    const t = text.value.trim();
    const file = pendingFile.value;
    // a message needs text OR a file
    if ((!t && !file) || !activeChat.value || sending.value || uploading.value) return;
    sending.value = true;
    try {
        // 1) upload the attachment first (if any) — validated + explicit contentType in the helper
        let attach = null;
        if (file) {
            uploading.value = true;
            attach = await uploadChatFile(sb, file);
            uploading.value = false;
        }
        // 2) optimistic clear (snappy input); restore text on failure below
        text.value = '';
        clearAttachment();
        resetInputHeight();
        const { data } = await sb.from('messages')
            .insert({ chat: activeChat.value.id, text: t || null, creator: myId.value, ...(attach || {}) })
            .select(MSG_COLS).limit(1);
        const row = data?.[0];
        if (row && !messages.value.some((m) => m.id === row.id)) { messages.value.push(row); scrollBottom(); }
        // LIVE triggers set chats.read=[me] (→ unread for everyone else) and sort_date=now on message insert;
        // we patch locally for a snappy list. (The explicit update keeps parity if triggers ever change.)
        const now = new Date().toISOString();
        const preview = t || (attach ? attachLabel(attach.attachment_type) : '');
        await sb.from('chats').update({ sort_date: now, mod_date: now, read: [myId.value] }).eq('id', activeChat.value.id);
        patchChat(activeChat.value.id, { sort_date: now, read: [myId.value], preview });
        reorderChats();
    } catch (e) {
        if (t) text.value = t; /* restore text on failure (an uploaded file is not re-attached) */
        attachError.value = e.message || 'Не удалось отправить сообщение.';
    } finally { sending.value = false; uploading.value = false; }
}

/* ── attachment picker (photo + document; one per message) ───────────────── */
function attachLabel(type) { return type === 'image' ? '📷 Фото' : type === 'audio' ? '🎤 Голосовое' : '📎 Файл'; }
function clearThumb() {
    const p = pendingPreview.value;
    if (p?.thumb) { try { URL.revokeObjectURL(p.thumb); } catch (e) { /* noop */ } }
    if (p?.audioUrl) { try { URL.revokeObjectURL(p.audioUrl); } catch (e) { /* noop */ } }
}
function clearAttachment() { clearThumb(); pendingFile.value = null; pendingPreview.value = null; attachError.value = ''; }
function onPickFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';  // allow re-picking the same file
    if (!file) return;
    const v = validateFile(file);
    if (!v.ok) { clearAttachment(); attachError.value = v.error; return; }
    clearThumb();
    pendingFile.value = file;
    pendingPreview.value = {
        kind: v.kind,
        name: file.name,
        sizeLabel: formatBytes(file.size),
        thumb: v.kind === 'image' ? URL.createObjectURL(file) : null,
    };
    attachError.value = '';
}
onBeforeUnmount(() => { clearThumb(); teardownRecorder(); });

/* ── voice recording (MediaRecorder → pending audio attachment) ──────────── */
function teardownRecorder() {
    clearInterval(recTimer); recTimer = null;
    if (mediaStream) { try { mediaStream.getTracks().forEach((t) => t.stop()); } catch (e) { /* noop */ } mediaStream = null; }
    mediaRecorder = null; recChunks = [];
}
async function startRecording() {
    if (recording.value || sending.value || uploading.value || pendingFile.value) return;
    recFormat = pickAudioFormat();
    if (!recFormat) { attachError.value = 'Запись не поддерживается в этом браузере.'; return; }
    attachError.value = '';
    try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
        if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') attachError.value = 'Доступ к микрофону запрещён. Разрешите его в настройках браузера.';
        else if (e?.name === 'NotFoundError') attachError.value = 'Микрофон не найден.';
        else attachError.value = 'Не удалось получить доступ к микрофону.';
        return;
    }
    recChunks = []; recCancelled = false;
    try {
        mediaRecorder = new MediaRecorder(mediaStream, { mimeType: recFormat.mimeType });
        mediaRecorder.ondataavailable = (ev) => { if (ev.data && ev.data.size) recChunks.push(ev.data); };
        mediaRecorder.onstop = () => {
            const chunks = recChunks; const cancelled = recCancelled; const fmt = recFormat;
            teardownRecorder();
            recording.value = false;
            if (cancelled || !chunks.length) return;
            const blob = new Blob(chunks, { type: fmt.mimeType });
            finalizeRecording(blob, fmt);
        };
        mediaRecorder.start();
    } catch (e) {
        teardownRecorder();
        attachError.value = 'Не удалось начать запись.';
        return;
    }
    recording.value = true; recordSecs.value = 0;
    recTimer = setInterval(() => {
        recordSecs.value += 1;
        if (recordSecs.value >= MAX_REC_SECS) stopRecording();
    }, 1000);
}
function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') { try { mediaRecorder.stop(); } catch (e) { /* noop */ } }
    clearInterval(recTimer); recTimer = null;
}
function cancelRecording() {
    recCancelled = true;
    if (mediaRecorder && mediaRecorder.state !== 'inactive') { try { mediaRecorder.stop(); } catch (e) { /* onstop discards */ } }
    else { teardownRecorder(); recording.value = false; }
    clearInterval(recTimer); recTimer = null;
}
// Transcode the recording to universal MP3 (plays in every browser incl. Safari).
// On failure keep the original recording so it at least plays same-browser.
async function finalizeRecording(blob, fmt) {
    encoding.value = true;
    let file;
    try {
        const mp3 = await encodeBlobToMp3(blob);
        file = new File([mp3], 'voice-message.mp3', { type: 'audio/mpeg' });
    } catch (e) {
        file = new File([blob], `voice-message.${fmt.ext}`, { type: fmt.mimeType });
    } finally { encoding.value = false; }
    clearAttachment();
    pendingFile.value = file;
    pendingPreview.value = { kind: 'audio', name: 'Голосовое сообщение', sizeLabel: formatBytes(file.size), audioUrl: URL.createObjectURL(file) };
}

/* ── UGC moderation (report / block) ─────────────────────────────────────── */
function flashNote(t) { modNote.value = t; clearTimeout(modNoteTimer); modNoteTimer = setTimeout(() => { modNote.value = ''; }, 2600); }
// Snapshot for the moderator queue. For an attachment the text is often empty, so
// include the file kind / name / URL — the report rides the SAME message path
// (target_type='message', target_id=m.id), just with a richer snapshot.
function reportSnapshot(m) {
    const parts = [];
    if (m.text) parts.push(m.text);
    if (m.attachment_url) {
        const tag = m.attachment_type === 'image' ? '[фото]' : m.attachment_type === 'audio' ? '[голосовое]' : '[файл]';
        const name = m.attachment_name ? ` ${m.attachment_name}` : '';
        parts.push(`${tag}${name} ${m.attachment_url}`);
    }
    return parts.join('\n') || null;
}
async function reportMessage(m) {
    msgMenuId.value = null;
    if (!m || m.creator === myId.value) return;
    try {
        await reportContent({
            reporter: myId.value,
            surface: isGroup(activeChat.value) ? 'group' : 'chat',
            targetType: 'message', targetId: m.id, targetUser: m.creator,
            textSnapshot: reportSnapshot(m),
        });
        flashNote('Жалоба отправлена — мы рассмотрим её в течение 24 часов.');
    } catch (e) { flashNote('Не удалось отправить жалобу.'); }
}
async function toggleBlock(uid) {
    msgMenuId.value = null;
    if (!uid || uid === myId.value) return;
    const wasBlocked = blockedIds.value.has(uid);
    try {
        if (wasBlocked) {
            await unblockUser(myId.value, uid);
            const s = new Set(blockedIds.value); s.delete(uid); blockedIds.value = s;
            flashNote('Пользователь разблокирован.');
        } else {
            await blockUser(myId.value, uid);
            blockedIds.value = new Set([...blockedIds.value, uid]);
            flashNote('Пользователь заблокирован — его сообщения скрыты.');
        }
    } catch (e) { flashNote('Не удалось изменить блокировку.'); }
}

/* ── group operations (all mutate chats.users / chats.title) ─────────────── */
async function shareInvite() {
    const chat = activeChat.value;
    if (!isGroup(chat) || !isCreator(chat) || activeInvite.value?.busy) return;
    if (!activeInvite.value) inviteShare.value = { chatId: chat.id, url: '', note: '', busy: false };
    const share = activeInvite.value;
    share.note = '';
    share.busy = true;
    try {
        if (!share.url) {
            const { data, error } = await sb.rpc('create_group_chat_invite', { p_chat_id: chat.id });
            if (error || !data) throw error || new Error('Invite unavailable');
            share.url = new URL(chatInviteHref(data), window.location.origin).href;
        }
        if (activeInvite.value !== share) return;
        try {
            await navigator.clipboard.writeText(share.url);
            share.note = 'Ссылка скопирована.';
        } catch {
            share.note = 'Скопируйте ссылку из поля.';
        }
    } catch {
        share.note = 'Не удалось получить ссылку. Попробуйте ещё раз.';
    } finally {
        share.busy = false;
    }
}
function openCreate() {
    pickMode.value = 'create';
    pickTitle.value = ''; pickSel.value = []; pickQ.value = ''; pickResults.value = [];
}
function openAdd() {
    pickMode.value = 'add';
    pickSel.value = []; pickQ.value = ''; pickResults.value = [];
    confirmAction.value = null;
}
function closePick() { pickMode.value = null; clearTimeout(pickTimer); }
function isPicked(id) { return pickSel.value.some((u) => u.id === id); }
function togglePick(u) {
    pickSel.value = isPicked(u.id) ? pickSel.value.filter((x) => x.id !== u.id) : [...pickSel.value, u];
}
function onPickSearch() {
    clearTimeout(pickTimer);
    const q = pickQ.value.trim();
    if (!q) { pickResults.value = []; return; }
    pickSearching.value = true;
    pickTimer = setTimeout(async () => {
        const { data } = await sb.from('users').select('id, "Name", "Photo"').ilike('Name', `%${q}%`).neq('id', myId.value).limit(20);
        // in "add" mode, hide people already in the group
        const inGroup = pickMode.value === 'add' ? new Set(activeChat.value?.users || []) : new Set();
        pickResults.value = (data || []).filter((u) => !inGroup.has(u.id));
        pickSearching.value = false;
    }, 280);
}

async function createGroup() {
    if (pickSel.value.length < 2 || !pickTitle.value.trim() || pickBusy.value) return;
    pickBusy.value = true;
    try {
        const ids = [...new Set([myId.value, ...pickSel.value.map((u) => u.id)])];
        const now = new Date().toISOString();
        // is_group derives from users length (>2); creator=me; read=[everyone] so it starts "read" for all.
        const { data: created } = await sb.from('chats')
            .insert({ users: ids, read: ids, title: pickTitle.value.trim(), creator: myId.value, mod_date: now, sort_date: now })
            .select(CHAT_COLS).limit(1);
        const chat = created?.[0];
        if (chat) {
            for (const u of pickSel.value) usersById.value[u.id] = usersById.value[u.id] || u;
            usersById.value = { ...usersById.value };
            const row = { ...chat, preview: '' };
            myChats.value = [row, ...myChats.value.filter((c) => c.id !== row.id)];
            closePick();
            openChatRow(row);
            mgmtOpen.value = true;
        }
    } finally { pickBusy.value = false; }
}

async function confirmAdd() {
    if (!pickSel.value.length || !activeChat.value || pickBusy.value) return;
    pickBusy.value = true;
    try {
        const merged = [...new Set([...(activeChat.value.users || []), ...pickSel.value.map((u) => u.id)])];
        const readMerged = [...new Set([...(activeChat.value.read || []), ...pickSel.value.map((u) => u.id)])];
        // NOTE: PostgREST rejects UPDATE ... select().limit() without an order (PGRST109) — .eq('id') already
        // scopes to one row, so no limit is needed.
        const { data } = await sb.from('chats').update({ users: merged, read: readMerged }).eq('id', activeChat.value.id).select(CHAT_COLS);
        for (const u of pickSel.value) usersById.value[u.id] = usersById.value[u.id] || u;
        usersById.value = { ...usersById.value };
        const patch = data?.[0] ? { users: data[0].users, read: data[0].read, is_group: data[0].is_group } : { users: merged, read: readMerged };
        patchChat(activeChat.value.id, patch);
        closePick();
    } finally { pickBusy.value = false; }
}

function startRename() { renameVal.value = activeChat.value?.title || ''; renaming.value = true; }

function groupAvatarUrl(path) {
    return path ? getSupabase()?.storage.from(GROUP_AVATAR_BUCKET).getPublicUrl(path).data.publicUrl : '';
}

function onGroupAvatarFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) changeGroupAvatar(file);
}

async function removeAvatarFile(storage, path) {
    try {
        const { error } = await storage.remove([path]);
        return !error;
    } catch {
        return false;
    }
}

async function changeGroupAvatar(file) {
    const chat = activeChat.value;
    if (!isGroup(chat) || !isCreator(chat) || avatarBusy.value) return;
    const previous = chat.avatar_path || null;
    if (!file && !previous) return;

    const notice = (text) => { avatarNotice.value = { chatId: chat.id, text }; };
    const extension = file && GROUP_AVATAR_TYPES[file.type];
    if (file && (!extension || !file.size || file.size > GROUP_AVATAR_LIMIT)) {
        notice('Выберите JPG, PNG или WebP размером до 5 МБ.');
        return;
    }

    avatarBusy.value = true;
    notice(file ? 'Загружаем аватарку…' : 'Удаляем аватарку…');
    try {
        const storage = sb.storage.from(GROUP_AVATAR_BUCKET);
        const path = file ? `group-avatars/${chat.id}/${crypto.randomUUID()}.${extension}` : null;
        if (file) {
            const { error } = await storage.upload(path, file, { upsert: false, contentType: file.type });
            if (error) throw error;
        }

        const update = sb.from('chats').update({ avatar_path: path })
            .eq('id', chat.id).eq('creator', myId.value).eq('is_group', true);
        const { data, error } = await (previous ? update.eq('avatar_path', previous) : update.is('avatar_path', null))
            .select('avatar_path');
        if (error) throw error;
        if (!data?.length) {
            if (path) await removeAvatarFile(storage, path);
            notice('Аватарка уже изменилась. Обновите чат и попробуйте ещё раз.');
            return;
        }

        patchChat(chat.id, { avatar_path: data[0].avatar_path });
        const removed = !previous || await removeAvatarFile(storage, previous);
        if (!removed) notice('Аватарка обновлена в чате. Старый файл не удалось удалить.');
        else notice(file ? 'Аватарка сохранена.' : 'Аватарка удалена.');
    } catch {
        notice(file ? 'Не удалось сохранить аватарку. Попробуйте ещё раз.' : 'Не удалось удалить аватарку. Попробуйте ещё раз.');
    } finally {
        avatarBusy.value = false;
    }
}

function startDescription() {
    descriptionEdit.value = { value: activeChat.value.description || '', busy: false, error: '' };
}

async function saveDescription() {
    const chat = activeChat.value;
    const edit = descriptionEdit.value;
    if (!isGroup(chat) || !isCreator(chat) || !edit || edit.busy || descriptionLength.value > DESCRIPTION_LIMIT) return;
    edit.error = '';
    edit.busy = true;
    try {
        const { data, error } = await sb.from('chats')
            .update({ description: edit.value.trim() || null })
            .eq('id', chat.id)
            .eq('creator', myId.value)
            .eq('is_group', true)
            .select('description')
            .single();
        if (error || !data) throw error || new Error('Description update returned no row');
        patchChat(chat.id, { description: data.description });
        if (descriptionEdit.value === edit) descriptionEdit.value = null;
    } catch {
        edit.error = 'Не удалось сохранить описание. Попробуйте ещё раз.';
    } finally {
        edit.busy = false;
    }
}
async function saveRename() {
    const t = renameVal.value.trim();
    if (!t || !activeChat.value) return;
    renaming.value = false;
    await sb.from('chats').update({ title: t }).eq('id', activeChat.value.id);
    patchChat(activeChat.value.id, { title: t });
}

// remove a member; if it's me → leave the group and close the thread
async function removeMember(uid) {
    if (!activeChat.value) return;
    const id = activeChat.value.id;
    const users = (activeChat.value.users || []).filter((x) => x !== uid);
    confirmAction.value = null;
    const { data } = await sb.from('chats').update({ users }).eq('id', id).select(CHAT_COLS);   // no limit — see confirmAdd
    if (uid === myId.value) {
        myChats.value = myChats.value.filter((c) => c.id !== id);
        closeActive();
    } else {
        const patch = data?.[0] ? { users: data[0].users, is_group: data[0].is_group } : { users };
        patchChat(id, patch);
    }
}

// hard-delete the active chat (row + all its messages, for everyone — matches the original /chats).
// A group can only be deleted by its creator; a 1-on-1 by either participant.
async function deleteActiveChat() {
    if (!activeChat.value) return;
    if (isGroup(activeChat.value) && !isCreator(activeChat.value)) return;
    const id = activeChat.value.id;
    confirmAction.value = null;
    await sb.from('chats').delete().eq('id', id);   // BEFORE-DELETE trigger cascades messages + users.chats[]
    myChats.value = myChats.value.filter((c) => c.id !== id);
    closeActive();
}

function closeMgmt() { mgmtOpen.value = false; renaming.value = false; descriptionEdit.value = null; confirmAction.value = null; }
function closeActive() {
    if (msgChannel) { try { sb.removeChannel(msgChannel); } catch (e) { /* noop */ } msgChannel = null; }
    if (readsChannel) { try { sb.removeChannel(readsChannel); } catch (e) { /* noop */ } readsChannel = null; }
    activeChat.value = null; messages.value = []; reads.value = {}; closeMgmt();
}

/* ── realtime ───────────────────────────────────────────────────────────── */
function subscribeMessages(chatId) {
    if (msgChannel) { try { sb.removeChannel(msgChannel); } catch (e) { /* noop */ } }
    msgChannel = sb.channel('cd-msgs-' + chatId)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat=eq.${chatId}` }, (payload) => {
            const m = payload.new;
            if (!messages.value.some((x) => x.id === m.id)) {
                if (!usersById.value[m.creator]) ensureUsers([m.creator]).catch(() => {});  // resolve group sender label
                messages.value.push(m); scrollBottom();
            }
            // if it's someone else's message and this chat is open, mark read
            if (m.creator !== myId.value) markRead(activeChat.value);
        })
        .subscribe();
}
function subscribeReads(chatId) {
    if (readsChannel) { try { sb.removeChannel(readsChannel); } catch (e) { /* noop */ } }
    readsChannel = sb.channel('cd-reads-' + chatId)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reads', filter: `chat_id=eq.${chatId}` }, (payload) => {
            const r = payload.new || payload.old;
            if (!r) return;
            if (payload.eventType === 'DELETE') {
                const next = { ...reads.value };
                delete next[r.user_id];
                reads.value = next;
            } else {
                reads.value = { ...reads.value, [r.user_id]: r.read_at };
            }
        })
        .subscribe((status) => { /* не фатально: если таблица ещё не создана, чат работает как раньше */ });
}
function subscribeChats() {
    chatsChannel = sb.channel('cd-chats')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chats' }, (payload) => {
            if (payload.eventType === 'DELETE') {
                const oldId = payload.old?.id;
                if (oldId) {
                    myChats.value = myChats.value.filter((x) => x.id !== oldId);
                    if (activeChat.value?.id === oldId) closeActive();
                }
                return;
            }
            const row = payload.new;
            if (!row) return;
            const isMember = Array.isArray(row.users) && row.users.includes(myId.value);
            if (!isMember) {
                // I left or was removed → drop it (and close if open)
                myChats.value = myChats.value.filter((x) => x.id !== row.id);
                if (activeChat.value?.id === row.id) closeActive();
                return;
            }
            const existing = myChats.value.find((x) => x.id === row.id);
            if (existing) {
                patchChat(row.id, { read: row.read, sort_date: row.sort_date, users: row.users, title: row.title, description: row.description, avatar_path: row.avatar_path, is_group: row.is_group });
                if (isGroup(row)) ensureUsers(row.users || []);
                // if this is the chat I'm actively viewing and the server just marked it unread for me
                // (a message reset read[] to [sender]), re-assert my read — robust to realtime event ordering
                if (activeChat.value?.id === row.id && Array.isArray(row.read) && !row.read.includes(myId.value)) {
                    markRead(activeChat.value);
                }
            } else {
                const resolve = isGroup(row) ? ensureUsers(row.users || []) : ensureUsers([otherId(row)]);
                resolve.then(() => { myChats.value = [{ ...row, preview: '' }, ...myChats.value.filter((x) => x.id !== row.id)]; });
            }
            reorderChats();
        })
        .subscribe();
}
function patchChat(id, patch) {
    myChats.value = myChats.value.map((c) => (c.id === id ? { ...c, ...patch } : c));
    if (activeChat.value?.id === id) activeChat.value = { ...activeChat.value, ...patch };
}
function reorderChats() {
    myChats.value = [...myChats.value].sort((a, b) => new Date(b.sort_date || 0) - new Date(a.sort_date || 0));
}
function scrollBottom() {
    nextTick(() => {
        const el = threadEl.value;
        if (!el) return;
        el.scrollTop = el.scrollHeight;
        // second pass after layout/images settle so opening a chat lands on the last message
        requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
    });
}

let stopStartupAuthWatch;
onMounted(() => {
    ensureFonts();
    // Public UI must not wait for Auth restoration or chat requests.
    ready.value = true;
    watch(() => route.hash, (hash) => {
        if (isChatInviteHash(hash)) loadInvite(hash);
    }, { immediate: true });
    // The confirmed plugin snapshot may still be empty on a hard refresh.
    // Observe only startup; stop once the first confirmed identity is available.
    stopStartupAuthWatch = watch(() => inviteHash.value ? null : readStoredSession()?.user?.id, (uid) => {
        if (!uid) { loading.value = false; return; }
        stopStartupAuthWatch?.();
        loading.value = true;
        load();
    }, { immediate: true });
    // An immediate callback runs before watch() returns its stop function.
    if (myId.value) stopStartupAuthWatch();
});
onBeforeUnmount(() => {
    stopStartupAuthWatch?.();
    try { if (msgChannel) sb.removeChannel(msgChannel); } catch (e) { /* noop */ }
    try { if (chatsChannel) sb.removeChannel(chatsChannel); } catch (e) { /* noop */ }
});

function ensureFonts() {
    if (document.getElementById('pd-fonts')) return;
    const l = document.createElement('link');
    l.id = 'pd-fonts';
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(l);
}
</script>

<style scoped>
.pd {
    --bg: #ffffff; --bg-tint: #f1f6fd; --surface: #ffffff;
    --ink: #091747; --ink-2: #5b6472; --ink-3: #98a0ad; --line: #e4e9f1;
    --blue: #2e70dd; --blue-soft: #5495f3; --blue-strong: #2360c6; --blue-ink: #1f5fc9; --blue-tint: #eaf1fe;
    --orange: #f09157; --orange-ink: #c2410c;
    --red: #de0030;
    --r-lg: 26px; --r-md: 16px; --r-pill: 999px;
    --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
    --shadow: 0 14px 40px -20px rgba(9, 23, 71, 0.24); --shadow-sm: 0 4px 16px -8px rgba(9, 23, 71, 0.18);
    --shadow-lg: 0 30px 80px -30px rgba(9, 23, 71, 0.4);
    --wrap: 1200px;
    background: var(--bg); color: var(--ink);
    font-family: 'Onest', system-ui, -apple-system, 'Segoe UI', sans-serif;
    font-size: 17px; line-height: 1.55; -webkit-font-smoothing: antialiased; overflow-x: hidden;
}
.pd *, .pd *::before, .pd *::after { box-sizing: border-box; }
.pd-wrap { width: 100%; max-width: var(--wrap); margin-inline: auto; padding-inline: 40px; }
.pd-section { padding: 8px 0 72px; }
.pd-ic { fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
[data-reveal] { opacity: 0; transform: translateY(20px); transition: opacity 0.6s var(--ease-out), transform 0.6s var(--ease-out); }
.pd.is-ready [data-reveal] { opacity: 1; transform: none; }
@media (prefers-reduced-motion: reduce) { [data-reveal] { opacity: 1; transform: none; transition: none; } }

.pd-hero { padding: 48px 0 24px; }
.pd-hero__title { margin: 0; font-weight: 800; font-size: clamp(2rem, 4.6vw, 3rem); line-height: 1.04; letter-spacing: -0.03em; }
.pd-hero__sub { margin: 14px 0 0; color: var(--ink-2); font-size: 1.08rem; }

.pd-invite__actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
.pd-invite__actions a { text-decoration: none; }
.pd-invite__url { width: 100%; padding: 8px 12px; border: 1px solid var(--line); border-radius: var(--r-md); font: inherit; color: var(--ink); }

/* ── Chat shell ─────────────────────────────────────────────────────────── */
.pd-chat { display: grid; grid-template-columns: 340px 1fr; gap: 20px; height: 640px; }
.pd-chat__side { display: flex; flex-direction: column; gap: 12px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-lg); padding: 16px; overflow: hidden; }
.pd-search { display: flex; align-items: center; gap: 10px; background: var(--bg-tint); border: 1px solid transparent; border-radius: var(--r-pill); padding: 0 16px; height: 46px; flex: none; }
.pd-search:focus-within { border-color: var(--blue-soft); background: var(--surface); }
.pd-search .pd-ic { width: 18px; height: 18px; color: var(--ink-3); flex: none; }
.pd-search input { flex: 1; border: none; outline: none; background: transparent; font-family: inherit; font-size: 15px; color: var(--ink); min-width: 0; }

.pd-newgroup { display: flex; align-items: center; justify-content: center; gap: 8px; flex: none; height: 44px; border: 1px dashed var(--blue-soft); border-radius: var(--r-pill); background: var(--blue-tint); color: var(--blue-ink); font-family: inherit; font-weight: 600; font-size: 0.94rem; cursor: pointer; transition: background 0.15s var(--ease-out), border-color 0.15s var(--ease-out); }
.pd-newgroup .pd-ic { width: 18px; height: 18px; }
@media (hover: hover) and (pointer: fine) { .pd-newgroup:hover { background: #dfeafe; border-color: var(--blue); } }

.pd-chat__list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; margin: 0 -6px; padding: 0 6px; }
.pd-chat__hint { margin: 6px 8px; color: var(--ink-3); font-size: 0.86rem; }

.pd-chatrow { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; background: transparent; border: none; border-radius: var(--r-md); padding: 10px 12px; cursor: pointer; font-family: inherit; color: inherit; transition: background 0.14s var(--ease-out); }
@media (hover: hover) and (pointer: fine) { .pd-chatrow:hover { background: var(--bg-tint); } }
.pd-chatrow.is-on { background: var(--blue-tint); }
.pd-chatrow.is-picked { background: var(--blue-tint); }
.pd-chatrow__ava { width: 42px; height: 42px; border-radius: 50%; object-fit: cover; flex: none; }
.pd-chatrow__ava--i { display: grid; place-items: center; background: var(--blue-tint); color: var(--blue-ink); font-weight: 700; font-size: 0.9rem; }
.pd-chatrow__body { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
.pd-chatrow__body b { font-weight: 600; font-size: 0.98rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pd-chatrow__last { color: var(--ink-3); font-size: 0.85rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pd-chatrow.is-unread .pd-chatrow__body b { font-weight: 700; }
.pd-chatrow__dot { width: 9px; height: 9px; border-radius: 50%; background: var(--blue); flex: none; margin-left: auto; }
.pd-pick { width: 20px; height: 20px; border-radius: 50%; border: 2px solid var(--line); flex: none; margin-left: auto; transition: border-color 0.14s, background 0.14s; }
.pd-pick.is-on { border-color: var(--blue); background: var(--blue); box-shadow: inset 0 0 0 3px var(--surface); }

/* ── Thread ─────────────────────────────────────────────────────────────── */
.pd-chat__main { display: flex; flex-direction: column; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-lg); overflow: hidden; }
.pd-thread__head { display: flex; align-items: center; gap: 12px; padding: 16px 22px; border-bottom: 1px solid var(--line); font-weight: 700; font-size: 1.05rem; flex: none; }
.pd-thread__back { display: none; place-items: center; width: 40px; height: 40px; flex: none; border: none; background: none; color: var(--ink); cursor: pointer; border-radius: 50%; }
.pd-thread__back .pd-ic { width: 24px; height: 24px; }
.pd-thread__back:active { background: var(--bg-tint); }
.pd-thread__ava { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; flex: none; }
.pd-thread__ava--i { display: grid; place-items: center; background: var(--blue-tint); color: var(--blue-ink); font-weight: 700; font-size: 0.85rem; }
.pd-thread__titles { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
.pd-thread__titles b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 1-on-1 peer name → clickable link to their profile (/profile_page?user=<id>) */
.pd-thread__name { color: inherit; text-decoration: none; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; transition: color 0.16s var(--ease-out); }
@media (hover: hover) and (pointer: fine) { .pd-thread__name:hover { color: var(--blue); text-decoration: underline; } }
.pd-thread__meta { font-weight: 500; font-size: 0.8rem; color: var(--ink-3); }
.pd-thread__manage { margin-left: auto; flex: none; border: 1px solid var(--line); background: var(--surface); border-radius: var(--r-pill); padding: 7px 15px; font-family: inherit; font-size: 0.85rem; font-weight: 600; color: var(--blue-ink); cursor: pointer; transition: background 0.14s, border-color 0.14s; }
@media (hover: hover) and (pointer: fine) { .pd-thread__manage:hover { background: var(--blue-tint); border-color: var(--blue-soft); } }
.pd-thread__del { margin-left: auto; flex: none; width: 38px; height: 38px; display: grid; place-items: center; border: 1px solid var(--line); background: var(--surface); border-radius: 50%; color: var(--ink-3); cursor: pointer; transition: background 0.14s, border-color 0.14s, color 0.14s; }
.pd-thread__del .pd-ic { width: 18px; height: 18px; }
@media (hover: hover) and (pointer: fine) { .pd-thread__del:hover { background: #fdeef1; border-color: var(--red); color: var(--red); } }
.pd-confirm--head { margin-left: auto; flex: none; }

/* ── Group management panel ─────────────────────────────────────────────── */
.pd-group { flex: none; border-bottom: 1px solid var(--line); padding: 14px 22px; background: #fafcff; display: flex; flex-direction: column; gap: 12px; }
.pd-group-avatar-row { display: flex; align-items: center; gap: 12px; }
.pd-group__row { display: flex; flex-wrap: wrap; gap: 8px 16px; }
.pd-group-description { white-space: pre-wrap; overflow-wrap: anywhere; }
.pd-group__description { margin: 0; color: var(--ink-2); }
.pd-description-form { display: grid; gap: 8px; }
.pd-description-form textarea { width: 100%; padding: 9px 14px; border: 1px solid var(--line); border-radius: var(--r-md); font: inherit; color: var(--ink); resize: vertical; }
.pd-description-form small { color: var(--ink-2); }
.pd-description-form p { margin: 0; color: var(--red); }
.pd-linkbtn { border: none; background: transparent; color: var(--blue-ink); font-family: inherit; font-size: 0.9rem; font-weight: 600; cursor: pointer; padding: 0; }
.pd-linkbtn:hover { text-decoration: underline; }
.pd-group__rename { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.pd-group__rename input { flex: 1; min-width: 160px; border: 1px solid var(--line); border-radius: var(--r-md); padding: 9px 14px; font-family: inherit; font-size: 0.95rem; color: var(--ink); background: var(--surface); outline: none; }
.pd-group__rename input:focus { border-color: var(--blue-soft); }
.pd-group__members { display: flex; flex-wrap: wrap; gap: 8px; }
.pd-chip { display: inline-flex; align-items: center; gap: 8px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-pill); padding: 4px 10px 4px 4px; font-size: 0.86rem; }
.pd-chip--sel { padding: 6px 8px 6px 12px; background: var(--blue-tint); border-color: var(--blue-soft); }
.pd-chip__ava { width: 26px; height: 26px; border-radius: 50%; object-fit: cover; flex: none; }
.pd-chip__ava--i { display: grid; place-items: center; background: var(--blue-tint); color: var(--blue-ink); font-weight: 700; font-size: 0.68rem; }
.pd-chip__name { font-weight: 500; max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pd-chip__x { border: none; background: transparent; color: var(--ink-3); font-size: 1.15rem; line-height: 1; cursor: pointer; padding: 0 2px; border-radius: 50%; }
@media (hover: hover) and (pointer: fine) { .pd-chip__x:hover { color: var(--red); } }
.pd-group__actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pd-confirm { display: inline-flex; align-items: center; gap: 8px; font-size: 0.86rem; color: var(--ink-2); }

.pd-btn { border: none; border-radius: var(--r-pill); background: var(--blue); color: #fff; font-family: inherit; font-weight: 600; font-size: 0.95rem; padding: 11px 22px; cursor: pointer; transition: background 0.15s var(--ease-out), transform 0.15s var(--ease-out); }
.pd-btn--sm { padding: 8px 15px; font-size: 0.85rem; }
.pd-btn--ghost { background: var(--surface); color: var(--ink-2); border: 1px solid var(--line); }
.pd-btn--danger { background: var(--red); color: #fff; }
.pd-btn:disabled { opacity: 0.5; cursor: default; }
@media (hover: hover) and (pointer: fine) {
    .pd-btn:not(:disabled):hover { background: var(--blue-strong); transform: translateY(-1px); }
    .pd-btn--ghost:not(:disabled):hover { background: var(--bg-tint); color: var(--ink); }
    .pd-btn--danger:not(:disabled):hover { background: #b8002a; }
}

.pd-thread__body { flex: 1; overflow-y: auto; padding: 22px; display: flex; flex-direction: column; gap: 10px; background: var(--bg-tint); }
.pd-thread__empty { margin: auto; color: var(--ink-3); }
.pd-msg { display: flex; align-items: flex-end; gap: 8px; }
.pd-msg.is-mine { justify-content: flex-end; }
.pd-msg__author-avatar { display: block; flex: none; border-radius: 50%; text-decoration: none; }
.pd-msg__author-avatar:focus-visible, .pd-msg__sender:focus-visible { outline: 2px solid var(--blue); outline-offset: 3px; }
.pd-msg.is-mine .pd-msg__author-avatar { order: 1; }
.pd-msg.is-mine .pd-msg__sender { align-self: flex-end; }
a.pd-msg__sender:hover { text-decoration: underline; }
.pd-msg__ava { width: 30px; height: 30px; border-radius: 50%; object-fit: cover; flex: none; margin-bottom: 2px; }
.pd-msg__ava--i { display: grid; place-items: center; background: var(--blue-tint); color: var(--blue-ink); font-weight: 700; font-size: 0.66rem; }
.pd-msg__col { display: flex; flex-direction: column; max-width: 74%; min-width: 0; }
.pd-msg__sender { font-size: 0.76rem; font-weight: 600; color: var(--blue-ink); margin: 0 0 3px 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pd-msg__bubble { background: var(--surface); border: 1px solid var(--line); border-radius: 16px 16px 16px 5px; padding: 10px 14px 7px; box-shadow: var(--shadow-sm); }
.pd-msg.is-mine .pd-msg__bubble { background: var(--blue); border-color: var(--blue); color: #fff; border-radius: 16px 16px 5px 16px; }
.pd-msg__text { display: block; font-size: 0.98rem; line-height: 1.4; white-space: pre-wrap; word-break: break-word; }
.pd-msg__text :deep(.pd-msg__link) { color: var(--blue-ink); }
.pd-msg.is-mine .pd-msg__text :deep(.pd-msg__link) { color: #fff; }
.pd-msg__time { display: block; margin-top: 3px; text-align: right; font-size: 0.72rem; color: var(--ink-3); }
.pd-msg.is-mine .pd-msg__time { color: rgba(255, 255, 255, 0.75); }
.pd-msg__tick { display: inline-block; margin-left: 4px; font-weight: 700; letter-spacing: -1px; color: rgba(255, 255, 255, 0.7); }
.pd-msg__tick.is-read { color: #b6ecff; }

/* per-message report/block menu (others' messages only) */
.pd-msg__mod { position: relative; align-self: flex-end; margin-bottom: 2px; flex: none; }
.pd-msg__kebab { border: 0; background: none; cursor: pointer; color: var(--ink-3); font-size: 18px; line-height: 1; padding: 4px 6px; border-radius: 8px; opacity: 0; transition: opacity 0.12s, background 0.12s; }
.pd-msg:hover .pd-msg__kebab, .pd-msg__kebab:focus-visible { opacity: 1; }
@media (hover: hover) and (pointer: fine) { .pd-msg__kebab:hover { background: var(--bg-tint); color: var(--ink); } }
@media (hover: none) { .pd-msg__kebab { opacity: 0.55; } }
.pd-msg__menu { position: absolute; z-index: 5; bottom: calc(100% + 4px); left: 0; min-width: 168px; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow-md, 0 12px 34px -12px rgba(9,23,71,.35)); padding: 5px; display: flex; flex-direction: column; }
.pd-msg__menu button { text-align: left; border: 0; background: none; cursor: pointer; font-family: inherit; font-size: 0.9rem; font-weight: 600; color: var(--ink); padding: 9px 11px; border-radius: 8px; white-space: nowrap; }
@media (hover: hover) and (pointer: fine) { .pd-msg__menu button:hover { background: var(--bg-tint); } }
.pd-modnote { flex: none; margin: 0; padding: 9px 16px; background: var(--blue-tint); color: var(--blue-ink); font-size: 0.86rem; font-weight: 600; text-align: center; }

.pd-composer { flex: none; border-top: 1px solid var(--line); }
.pd-thread__input { display: flex; align-items: flex-end; gap: 8px; padding: 12px 18px; }
.pd-hidden-file { display: none; }
.pd-attach-btn { width: 42px; height: 46px; flex: none; border: none; background: none; color: var(--ink-3); display: grid; place-items: center; cursor: pointer; border-radius: 12px; transition: color 0.14s, background 0.14s; }
.pd-attach-btn svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.pd-attach-btn:disabled { opacity: 0.5; cursor: default; }
@media (hover: hover) and (pointer: fine) { .pd-attach-btn:not(:disabled):hover { color: var(--blue); background: var(--bg-tint); } }
.pd-attach { display: flex; align-items: center; gap: 10px; margin: 12px 18px 0; padding: 8px 10px; background: var(--bg-tint); border: 1px solid var(--line); border-radius: 12px; }
.pd-attach__thumb { width: 40px; height: 40px; object-fit: cover; border-radius: 8px; flex: none; }
.pd-attach__ico { width: 40px; height: 40px; display: grid; place-items: center; font-size: 20px; background: var(--surface); border-radius: 8px; flex: none; }
.pd-attach__meta { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.pd-attach__name { font-size: 0.88rem; font-weight: 600; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pd-attach__size { font-size: 0.75rem; color: var(--ink-3); }
.pd-attach__x { border: none; background: none; color: var(--ink-3); font-size: 1.35rem; line-height: 1; cursor: pointer; padding: 0 6px; border-radius: 50%; flex: none; }
.pd-attach__x:disabled { opacity: 0.4; cursor: default; }
@media (hover: hover) and (pointer: fine) { .pd-attach__x:not(:disabled):hover { color: var(--red); } }
.pd-attach__err { margin: 8px 18px 0; color: var(--red); font-size: 0.82rem; }
.pd-msg__img { display: block; margin-bottom: 6px; }
.pd-msg__img img { display: block; max-width: 240px; max-height: 280px; width: auto; height: auto; border-radius: 10px; }
.pd-msg__file { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; padding: 8px 10px; border-radius: 10px; background: var(--bg-tint); text-decoration: none; max-width: 260px; }
.pd-msg.is-mine .pd-msg__file { background: rgba(255, 255, 255, 0.16); }
.pd-msg__file-ico { font-size: 22px; flex: none; }
.pd-msg__file-meta { display: flex; flex-direction: column; min-width: 0; }
.pd-msg__file-name { font-size: 0.9rem; font-weight: 600; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pd-msg.is-mine .pd-msg__file-name { color: #fff; }
.pd-msg__file-size { font-size: 0.74rem; color: var(--ink-3); }
.pd-msg.is-mine .pd-msg__file-size { color: rgba(255, 255, 255, 0.75); }
.pd-msg__voice { width: 240px; max-width: 100%; margin-bottom: 4px; }
.pd-attach__voice { flex: 1; min-width: 0; }
.pd-recbar { display: flex; align-items: center; gap: 12px; padding: 14px 18px; }
.pd-recbar__dot { width: 12px; height: 12px; border-radius: 50%; background: var(--red); flex: none; animation: pd-recpulse 1.2s ease-in-out infinite; }
.pd-recbar__time { font-variant-numeric: tabular-nums; font-weight: 700; color: var(--ink); font-size: 1rem; }
.pd-recbar__hint { color: var(--ink-3); font-size: 0.86rem; flex: 1; }
@keyframes pd-recpulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
@media (prefers-reduced-motion: reduce) { .pd-recbar__dot { animation: none; } }
.pd-thread__input textarea { flex: 1; border: 1px solid var(--line); outline: none; background: var(--bg-tint); border-radius: 20px; padding: 11px 18px; font-family: inherit; font-size: 15px; line-height: 1.4; color: var(--ink); min-width: 0; resize: none; max-height: 132px; overflow-y: auto; display: block; }
.pd-thread__input textarea:focus { border-color: var(--blue-soft); background: var(--surface); }
.pd-send { width: 46px; height: 46px; flex: none; border: none; border-radius: 50%; background: var(--blue); color: #fff; display: grid; place-items: center; cursor: pointer; transition: background 0.16s var(--ease-out), transform 0.16s var(--ease-out); }
.pd-send svg { width: 22px; height: 22px; fill: currentColor; }
.pd-send:disabled { opacity: 0.5; cursor: default; }
@media (hover: hover) and (pointer: fine) { .pd-send:not(:disabled):hover { background: var(--blue-strong); transform: translateY(-1px); } }

.pd-thread__none { margin: auto; text-align: center; color: var(--ink-2); padding: 40px; }
.pd-thread__none img { width: 110px; height: auto; margin: 0 auto 16px; display: block; }

/* ── Modal (create group / add participants) ────────────────────────────── */
.pd-modal { position: fixed; inset: 0; z-index: 60; background: rgba(9, 23, 71, 0.42); display: grid; place-items: center; padding: 20px; }
.pd-modal__panel { width: 100%; max-width: 460px; max-height: 84vh; background: var(--surface); border-radius: var(--r-lg); box-shadow: var(--shadow-lg); display: flex; flex-direction: column; overflow: hidden; }
.pd-modal__head { display: flex; align-items: center; justify-content: space-between; padding: 18px 22px; border-bottom: 1px solid var(--line); font-size: 1.1rem; }
.pd-modal__close { border: none; background: transparent; font-size: 1.6rem; line-height: 1; color: var(--ink-3); cursor: pointer; }
@media (hover: hover) and (pointer: fine) { .pd-modal__close:hover { color: var(--ink); } }
.pd-modal__title { margin: 16px 22px 0; border: 1px solid var(--line); border-radius: var(--r-md); padding: 12px 16px; font-family: inherit; font-size: 1rem; color: var(--ink); background: var(--bg-tint); outline: none; }
.pd-modal__title:focus { border-color: var(--blue-soft); background: var(--surface); }
.pd-modal__sel { display: flex; flex-wrap: wrap; gap: 8px; padding: 14px 22px 0; }
.pd-search--modal { margin: 14px 22px 0; }
.pd-modal__list { flex: 1; overflow-y: auto; padding: 10px 16px 14px; display: flex; flex-direction: column; gap: 4px; min-height: 120px; }
.pd-modal__foot { display: flex; align-items: center; gap: 12px; padding: 16px 22px; border-top: 1px solid var(--line); }
.pd-modal__hint { color: var(--ink-3); font-size: 0.82rem; }

/* ── Responsive ─────────────────────────────────────────────────────────── */
@media (max-width: 860px) {
    .pd-wrap { padding-inline: 22px; }
    /* на мобильном чат занимает всю ширину — messenger-режим «список → диалог» */
    .pd-section .pd-wrap { padding-inline: 0; }
    .pd-section { padding: 0; }
    .pd-chat { grid-template-columns: 1fr; gap: 0; height: calc(100dvh - 120px); min-height: 540px; }
    .pd-chat__side { height: 100%; max-height: none; border: none; border-radius: 0; }
    .pd-chat__main { height: 100%; min-height: 0; border: none; border-radius: 0; }
    .pd-chat__side.is-hidden,
    .pd-chat__main.is-hidden { display: none; }
    .pd-thread__back { display: grid; }
    .pd-thread__head { padding: 10px 14px; }
}
</style>
