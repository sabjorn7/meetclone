-- PENDING REVIEW — NOT APPLIED. Подготовлено локально, применяется вручную только после согласования.
--
-- Поэлементное «прочитано» для сообщений чатов. Сейчас факт прочтения хранится только на уровне чата
-- (chats.read[] = кто открывал диалог). Здесь вводится водяной знак на участника: chat_reads.read_at —
-- момент, до которого этот пользователь прочитал сообщения конкретного чата. Сообщение считается
-- прочитанным, если created_at <= read_at соответствующего получателя (сравнение на клиенте).
--
-- Группы: одна строка на (чат, участник) — масштабируется, без N×M-таблицы на каждое сообщение.
-- Примечание: RLS на chats/messages пока выключен (см. pending_chats_messages_rls.sql). Политики ниже
-- опираются на принадлежность к чату (auth.uid() = any(chats.users)); они продолжат работать и после
-- включения RLS, т.к. та миграция выдаёт authenticated select на chats с политикой членства.

begin;

create table if not exists public.chat_reads (
    chat_id uuid not null references public.chats(id) on delete cascade,
    user_id uuid not null references public.users(id) on delete cascade,
    read_at timestamptz not null default now(),
    primary key (chat_id, user_id)
);

alter table public.chat_reads enable row level security;

-- Читать read_at могут только участники чата (отправитель видит, когда получатель прочитал).
create policy "chat_reads_select_member"
  on public.chat_reads
  for select
  to authenticated
  using (
    exists (
      select 1 from public.chats c
      where c.id = chat_id and auth.uid() = any(c.users)
    )
  );

-- Писать/обновлять можно только СВОЙ водяной знак и только в чате, где состоишь.
create policy "chat_reads_insert_self"
  on public.chat_reads
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.chats c
      where c.id = chat_id and auth.uid() = any(c.users)
    )
  );

create policy "chat_reads_update_self"
  on public.chat_reads
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.chats c
      where c.id = chat_id and auth.uid() = any(c.users)
    )
  );

-- Realtime: чтобы отправитель видел, когда получатель прочитал сообщение.
alter publication supabase_realtime add table public.chat_reads;

commit;

-- rollback:
--   alter publication supabase_realtime drop table public.chat_reads;
--   drop table public.chat_reads;
