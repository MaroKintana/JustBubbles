-- Just Bubbles: review database setup for Supabase.
-- Paste this whole file into Supabase > SQL Editor > New query, then press Run.
-- Safe to run more than once.

-- 1. Reviews -------------------------------------------------------------
create table if not exists public.reviews (
  id         uuid primary key default gen_random_uuid(),
  op         text not null check (op ~ '^[a-z0-9-]{2,90}$'),
  who        text not null check (char_length(who) between 1 and 60),
  site       text not null check (char_length(site) between 1 and 80),
  dive_date  date not null check (dive_date between date '2000-01-01' and current_date + 1),
  answers    text not null check (answers ~ '^[ynu]{5}$' and answers <> 'uuuuu'),
  txt        text not null default '' check (char_length(txt) <= 2000),
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists reviews_op_idx on public.reviews (op) where not hidden;

-- 2. Reports (the "Report" button) ---------------------------------------
create table if not exists public.reports (
  id         bigint generated always as identity primary key,
  review_id  uuid not null references public.reviews(id) on delete cascade,
  reason     text not null default '' check (char_length(reason) <= 300),
  who_hash   text,
  created_at timestamptz not null default now(),
  unique (review_id, who_hash)
);

-- 3. Private rate-limit log (never readable from the website) -------------
create table if not exists public.rate_log (
  id         bigint generated always as identity primary key,
  kind       text not null,
  who_hash   text not null,
  created_at timestamptz not null default now()
);
create index if not exists rate_log_idx on public.rate_log (kind, who_hash, created_at);

-- Who is posting: a salted hash of the visitor's IP address. The raw address is never stored.
create or replace function public.jb_visitor() returns text
language sql stable as $$
  select md5('just-bubbles:' || coalesce(
    split_part(current_setting('request.headers', true)::json->>'x-forwarded-for', ',', 1),
    'unknown'))
$$;

-- Limits: 5 reviews per visitor per hour, 300 reviews site-wide per day,
-- 10 reports per visitor per hour.
create or replace function public.jb_review_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text := public.jb_visitor();
begin
  new.hidden := false;
  new.created_at := now();
  if (select count(*) from rate_log where kind = 'review' and who_hash = v
        and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many reviews from you in the last hour. Please try again later.';
  end if;
  if (select count(*) from rate_log where kind = 'review'
        and created_at > now() - interval '1 day') >= 300 then
    raise exception 'The site is taking a short break from new reviews. Please try again tomorrow.';
  end if;
  insert into rate_log(kind, who_hash) values ('review', v);
  return new;
end $$;

drop trigger if exists jb_review_guard on public.reviews;
create trigger jb_review_guard before insert on public.reviews
  for each row execute function public.jb_review_guard();

create or replace function public.jb_report_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text := public.jb_visitor();
begin
  new.who_hash := v;
  new.created_at := now();
  if (select count(*) from rate_log where kind = 'report' and who_hash = v
        and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many reports from you in the last hour.';
  end if;
  insert into rate_log(kind, who_hash) values ('report', v);
  return new;
end $$;

drop trigger if exists jb_report_guard on public.reports;
create trigger jb_report_guard before insert on public.reports
  for each row execute function public.jb_report_guard();

-- A review reported by 3 different visitors is hidden until you check it.
create or replace function public.jb_auto_hide() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update reviews set hidden = true
   where id = new.review_id
     and (select count(*) from reports where review_id = new.review_id) >= 3;
  return null;
end $$;

drop trigger if exists jb_auto_hide on public.reports;
create trigger jb_auto_hide after insert on public.reports
  for each row execute function public.jb_auto_hide();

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

-- 4. Row-level security: visitors may read visible reviews, add reviews and
--    add reports. Nobody on the website can edit or delete anything.
alter table public.reviews  enable row level security;
alter table public.reports  enable row level security;
alter table public.rate_log enable row level security;

drop policy if exists "read visible reviews" on public.reviews;
create policy "read visible reviews" on public.reviews
  for select to anon, authenticated using (not hidden);

drop policy if exists "add a review" on public.reviews;
create policy "add a review" on public.reviews
  for insert to anon, authenticated with check (not hidden);

drop policy if exists "add a report" on public.reports;
create policy "add a report" on public.reports
  for insert to anon, authenticated with check (true);

revoke all on public.reviews, public.reports, public.rate_log from anon, authenticated;
grant select (id, op, who, site, dive_date, answers, txt, created_at) on public.reviews to anon, authenticated;
grant insert (op, who, site, dive_date, answers, txt) on public.reviews to anon, authenticated;
grant insert (review_id, reason) on public.reports to anon, authenticated;
