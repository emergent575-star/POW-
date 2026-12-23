create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to anon, authenticated;

create table public.docs (
  col text not null check (col in ('profiles','feed','acts','talk','live')),
  id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data)='object' and octet_length(data::text) < 1500000),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (col,id)
);
create index docs_id on public.docs(id);
create table public.private_docs (
  uid uuid not null references auth.users(id) on delete cascade,
  id text not null check (id in ('prefs','favs','history','onlyme','keys')),
  data jsonb not null check (octet_length(data::text) < 1500000),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (uid,id)
);
create table public.mail (
  uid uuid not null references auth.users(id) on delete cascade,
  id text not null check (length(id) <= 120),
  kind text not null check (kind in ('chats','msgs','react','left')),
  members uuid[] not null check (cardinality(members) between 1 and 50),
  data jsonb not null check (octet_length(data::text) < 200000),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (uid,kind,id)
);
create index mail_members on public.mail using gin(members);
create table public.handles (
  handle text primary key check (handle ~ '^[a-z0-9_.]{3,20}$'),
  uid uuid not null unique references auth.users(id) on delete cascade
);
create table public.reports (
  uid uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null check (octet_length(data::text) < 200000),
  updated_at timestamptz not null default clock_timestamp()
);
create table public.moderation (
  id text primary key check (id='removed'),
  data jsonb not null,
  updated_at timestamptz not null default clock_timestamp()
);
create table public.admins (uid uuid primary key references auth.users(id) on delete cascade);

create function app.is_admin() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.admins where uid=(select auth.uid())) $$;
revoke all on function app.is_admin() from public;
grant execute on function app.is_admin() to authenticated;

create function app.touch() returns trigger language plpgsql set search_path='' as
$$ begin new.updated_at=clock_timestamp(); return new; end $$;
create trigger touch before insert or update on public.docs for each row execute function app.touch();
create trigger touch before insert or update on public.private_docs for each row execute function app.touch();
create trigger touch before insert or update on public.mail for each row execute function app.touch();
create trigger touch before insert or update on public.reports for each row execute function app.touch();
create trigger touch before insert or update on public.moderation for each row execute function app.touch();

create function app.check_handle() returns trigger language plpgsql security definer set search_path='' as
$$ begin
  if not exists(select 1 from public.handles h where h.uid=new.id and h.handle=new.data->>'handle') then
    raise exception 'username not claimed' using errcode='check_violation';
  end if;
  return new;
end $$;
create trigger handle_owned before insert or update on public.docs for each row when (new.col='profiles') execute function app.check_handle();

alter table public.docs enable row level security;
alter table public.private_docs enable row level security;
alter table public.mail enable row level security;
alter table public.handles enable row level security;
alter table public.reports enable row level security;
alter table public.moderation enable row level security;
alter table public.admins enable row level security;

revoke all on public.docs,public.private_docs,public.mail,public.handles,public.reports,public.moderation,public.admins from anon,authenticated;
grant select on public.docs,public.moderation,public.handles to anon,authenticated;
grant insert,update,delete on public.docs to authenticated;
grant select,insert,update,delete on public.private_docs,public.mail to authenticated;
grant select,insert,update on public.reports to authenticated;
grant insert,update on public.moderation to authenticated;
grant select on public.admins to authenticated;

create policy read_all on public.docs for select to anon,authenticated using (true);
create policy ins_own on public.docs for insert to authenticated with check (id=(select auth.uid()));
create policy upd_own on public.docs for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()));
create policy del_own on public.docs for delete to authenticated using (id=(select auth.uid()));
create policy own on public.private_docs for all to authenticated using (uid=(select auth.uid())) with check (uid=(select auth.uid()));
create policy read_member on public.mail for select to authenticated using ((select auth.uid())=any(members));
create policy ins_own on public.mail for insert to authenticated with check (uid=(select auth.uid()) and uid=any(members));
create policy upd_own on public.mail for update to authenticated using (uid=(select auth.uid())) with check (uid=(select auth.uid()) and uid=any(members));
create policy del_own on public.mail for delete to authenticated using (uid=(select auth.uid()));
create policy read_all on public.handles for select to anon,authenticated using (true);
create policy read_reports on public.reports for select to authenticated using (uid=(select auth.uid()) or (select app.is_admin()));
create policy ins_own on public.reports for insert to authenticated with check (uid=(select auth.uid()));
create policy upd_own on public.reports for update to authenticated using (uid=(select auth.uid())) with check (uid=(select auth.uid()));
create policy read_all on public.moderation for select to anon,authenticated using (true);
create policy ins_admin on public.moderation for insert to authenticated with check ((select app.is_admin()));
create policy upd_admin on public.moderation for update to authenticated using ((select app.is_admin())) with check ((select app.is_admin()));
create policy read_self on public.admins for select to authenticated using (uid=(select auth.uid()));

create function public.claim_handle(h text) returns boolean language plpgsql security definer set search_path='' as
$$ declare me uuid:=auth.uid(); begin
  if me is null then raise exception 'sign in first' using errcode='42501'; end if;
  h:=lower(h);
  if h in ('pow','admin','support','official','unknown') then return false; end if;
  insert into public.handles(handle,uid) values(h,me) on conflict(uid) do update set handle=excluded.handle;
  return true;
exception when unique_violation then return false;
end $$;

create function public.room_send(room text, event text, payload jsonb) returns void language plpgsql security definer set search_path='' as
$$ declare me uuid:=auth.uid(); l jsonb; begin
  if me is null then raise exception 'sign in first' using errcode='42501'; end if;
  if room !~ '^live-[0-9a-f-]{36}$' or event not in ('chat','gift','ask') or octet_length(payload::text)>1200 then
    raise exception 'bad message' using errcode='check_violation'; end if;
  select data into l from public.docs where col='live' and id=substr(room,6)::uuid;
  if l is null or (l->>'on')::boolean is not true then raise exception 'not live' using errcode='check_violation'; end if;
  if l->'muted' ? me::text then raise exception 'muted' using errcode='42501'; end if;
  if event='chat' and l->>'chat'='off' and me<>substr(room,6)::uuid then raise exception 'chat off' using errcode='42501'; end if;
  perform realtime.send(jsonb_build_object('by',me,'d',payload),event,room,true);
end $$;

create function public.delete_me() returns void language plpgsql security definer set search_path='' as
$$ begin
  if auth.uid() is null then raise exception 'sign in first' using errcode='42501'; end if;
  delete from auth.users where id=auth.uid();
end $$;
revoke all on function public.claim_handle(text),public.room_send(text,text,jsonb),public.delete_me() from public,anon;
grant execute on function public.claim_handle(text),public.room_send(text,text,jsonb),public.delete_me() to authenticated;

create policy pow_room_read on realtime.messages for select to anon,authenticated
  using (extension in ('broadcast','presence') and (select realtime.topic()) like 'live-%');
create policy pow_room_presence on realtime.messages for insert to anon,authenticated
  with check (extension='presence' and (select realtime.topic()) like 'live-%');

alter publication supabase_realtime add table public.docs,public.private_docs,public.mail,public.moderation;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('media','media',true,33554432,array['video/mp4','video/webm','video/quicktime','image/jpeg','image/png','image/webp','image/gif','audio/mpeg','audio/mp4','audio/webm','audio/wav','audio/x-wav','audio/ogg','audio/aac','audio/x-m4a']);
create policy media_ins on storage.objects for insert to authenticated with check (bucket_id='media' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy media_sel on storage.objects for select to authenticated using (bucket_id='media' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy media_del on storage.objects for delete to authenticated using (bucket_id='media' and (storage.foldername(name))[1]=(select auth.uid())::text);
