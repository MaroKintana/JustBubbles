-- Just Bubbles: admin access (run once in Supabase > SQL Editor, after setup.sql).
-- BEFORE RUNNING: on the last line, replace YOUR-EMAIL-HERE with the email you will sign in with.
-- Lets the listed admin email(s) see hidden reviews and reports, and hide or restore reviews.
-- Nothing is ever deleted from the admin page.

create table if not exists public.admins (email text primary key);
alter table public.admins enable row level security;   -- no policies: unreadable from the website
revoke all on public.admins from anon, authenticated;

create or replace function public.jb_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where lower(email) = lower(coalesce(auth.jwt()->>'email', '')))
$$;
revoke all on function public.jb_is_admin() from public;
grant execute on function public.jb_is_admin() to anon, authenticated;

drop policy if exists "admin reads all reviews" on public.reviews;
create policy "admin reads all reviews" on public.reviews
  for select to authenticated using (public.jb_is_admin());

drop policy if exists "admin hides or restores reviews" on public.reviews;
create policy "admin hides or restores reviews" on public.reviews
  for update to authenticated using (public.jb_is_admin()) with check (public.jb_is_admin());

drop policy if exists "admin reads reports" on public.reports;
create policy "admin reads reports" on public.reports
  for select to authenticated using (public.jb_is_admin());

grant select (hidden) on public.reviews to authenticated;
grant update (hidden) on public.reviews to authenticated;
grant select (id, review_id, reason, created_at) on public.reports to authenticated;

-- When the admin restores a review, old reports no longer count toward auto-hiding it.
alter table public.reviews add column if not exists cleared_at timestamptz;
grant select (cleared_at), update (cleared_at) on public.reviews to authenticated;

create or replace function public.jb_auto_hide() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update reviews r set hidden = true
   where r.id = new.review_id
     and (select count(*) from reports p
           where p.review_id = new.review_id
             and p.created_at > coalesce(r.cleared_at, '-infinity'::timestamptz)) >= 3;
  return null;
end $$;

-- Spam-limit log: keep only the last 2 days (matches the privacy note).
create or replace function public.jb_purge_rate_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from rate_log where created_at < now() - interval '2 days';
  return null;
end $$;
drop trigger if exists jb_purge_rate_log on public.rate_log;
create trigger jb_purge_rate_log after insert on public.rate_log
  for each statement execute function public.jb_purge_rate_log();

insert into public.admins (email) values (lower('YOUR-EMAIL-HERE')) on conflict do nothing;
