-- Recording course category → 'Трансляция' (catalog filter tag).
-- Recording courses are published to the catalog after the stream ends; tag them 'Трансляция'
-- so they appear under that filter. The payment backing course stays unchanged (hidden from manage).

create or replace function public.tg_stream_create_recording_course()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_course uuid;
begin
  if NEW.recording_course_enabled is not true or NEW.author is null then
    return NEW;
  end if;
  insert into public.course (owner, "Title", "Free", "Buy", "Price", "DurationLong", "Category", "ModStatus")
  values (NEW.author, coalesce(NEW.title, 'Трансляция') || ' — запись',
          false, true, coalesce(NEW.price, 0), 0, 'Трансляция', 'Черновик')
  returning id into v_course;
  NEW.recording_course := v_course;
  return NEW;
end $$;

-- Backfill already-created recording courses (only those linked from a stream).
update public.course c
set "Category" = 'Трансляция'
from public.streams s
where s.recording_course = c.id
  and c."Category" is distinct from 'Трансляция';
