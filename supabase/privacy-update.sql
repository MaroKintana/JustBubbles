-- Just Bubbles: privacy update (2026-12-30). Run once in Supabase > SQL Editor, after setup.sql and admin.sql.
-- 1. Visitor codes use a secret key that never leaves the database, mixed with the date,
--    so they can't be turned back into an internet address and can't be linked across days.
-- 2. Codes are deleted after 2 days: from the spam-limit log, and from reports (the report itself stays).
-- 3. A cleanup function the site's daily GitHub job calls, so deletion happens even on quiet days.

create table if not exists public.jb_secret (id int primary key default 1 check (id = 1), k text not null);
alter table public.jb_secret enable row level security;   -- no policies: unreadable from the website
revoke all on public.jb_secret from anon, authenticated;
insert into public.jb_secret (k) values (md5(gen_random_uuid()::text) || md5(gen_random_uuid()::text))
  on conflict (id) do nothing;

create or replace function public.jb_visitor() returns text
language sql stable security definer set search_path = public as $$
  select encode(sha256(convert_to(
    (select k from jb_secret where id = 1) || ':' || current_date::text || ':' ||
    coalesce(split_part(current_setting('request.headers', true)::json->>'x-forwarded-for', ',', 1), 'unknown'),
    'UTF8')), 'hex')
$$;
revoke all on function public.jb_visitor() from public, anon, authenticated;

create or replace function public.jb_purge() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from rate_log where created_at < now() - interval '2 days';
  update reports set who_hash = null where who_hash is not null and created_at < now() - interval '2 days';
end $$;
revoke all on function public.jb_purge() from public;
grant execute on function public.jb_purge() to anon, authenticated;

-- Run the cleanup on every new review or report too.
create or replace function public.jb_purge_rate_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.jb_purge();
  return null;
end $$;

-- Clean up right away.
select public.jb_purge();
