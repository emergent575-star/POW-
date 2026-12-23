-- Badges sit beside the username. People can read them; only the database owner can hand them out.
alter table public.handles add column badges text[] not null default '{}' check (badges <@ array['verified','admin']);
create or replace function public.claim_handle(h text) returns boolean language plpgsql security definer set search_path='' as
$$ declare me uuid:=auth.uid(); begin
  if me is null then raise exception 'sign in first' using errcode='42501'; end if;
  h:=lower(h);
  if h in ('scoop','pow','admin','support','official','unknown') and not app.is_admin() then return false; end if;
  insert into public.handles(handle,uid) values(h,me) on conflict(uid) do update set handle=excluded.handle;
  return true;
exception when unique_violation then return false;
end $$;
