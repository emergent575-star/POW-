-- Limits how many accounts can be made without an email check: 8 an hour per address, 300 an hour in all.
create table public.signup_log(who text not null, at timestamptz not null default now());
create index signup_log_at on public.signup_log(at);
alter table public.signup_log enable row level security;
revoke all on public.signup_log from anon, authenticated;
create function public.signup_allowed(who text) returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtext('signup'));
  delete from public.signup_log l where l.at < now() - interval '1 hour';
  if (select count(*) from public.signup_log) >= 300 or (select count(*) from public.signup_log l where l.who = signup_allowed.who) >= 8 then return false; end if;
  insert into public.signup_log(who) values (signup_allowed.who);
  return true;
end $$;
revoke all on function public.signup_allowed(text) from public, anon, authenticated;
grant execute on function public.signup_allowed(text) to service_role;
