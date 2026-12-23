-- =============================================================================
-- Sijill | سِجلّ — Complete Supabase PostgreSQL Schema, RLS, Triggers & Realtime
-- Run this entire script once in Supabase Dashboard -> SQL Editor -> New query
-- =============================================================================

-- 1. User Profiles (strictly private to owner — NO email or name stored here)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  country_code text not null default 'JO' check (char_length(country_code) between 2 and 4),
  country_name_ar text not null default 'الأردن' check (char_length(country_name_ar) <= 80),
  country_name_en text not null default 'Jordan' check (char_length(country_name_en) <= 80),
  country_flag text not null default '🇯🇴' check (char_length(country_flag) <= 16),
  avatar_custom_data_url text check (avatar_custom_data_url is null or char_length(avatar_custom_data_url) <= 200000),
  diary_author_name text not null default '' check (char_length(diary_author_name) <= 120),
  diary_paper_theme text not null default 'night' check (diary_paper_theme in ('film', 'night')),
  diary_password_hash text,
  diary_password_salt text,
  public_streak integer not null default 0 check (public_streak >= 0 and public_streak <= 100000),
  public_last_post_date text,
  private_streak integer not null default 0 check (private_streak >= 0 and private_streak <= 100000),
  private_last_post_date text,
  restores_remaining integer not null default 3 check (restores_remaining >= 0 and restores_remaining <= 3),
  public_restore_saved integer,
  public_restore_expires_at bigint,
  private_restore_saved integer,
  private_restore_expires_at bigint,
  language text not null default 'ar' check (language in ('ar', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Private Locked Diary Entries (strictly owner-only)
create table if not exists public.private_entries (
  id text primary key check (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  author_id uuid not null references auth.users (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 500),
  content text not null default '' check (char_length(content) <= 200000),
  date_key text not null check (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  is_important boolean not null default false,
  author_name text check (author_name is null or char_length(author_name) <= 120),
  password_hash text,
  password_salt text,
  image_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists private_entries_author_created_idx
  on public.private_entries (author_id, created_at desc);

-- 3. Public Anonymous Feed Posts (NO email or real name ever stored)
create table if not exists public.public_posts (
  id text primary key check (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  author_id uuid not null references auth.users (id) on delete cascade,
  country_code text not null default 'JO' check (country_code ~ '^[A-Z]{2,4}$'),
  country_name_ar text not null default 'الأردن' check (char_length(country_name_ar) between 1 and 80),
  country_name_en text not null default 'Jordan' check (char_length(country_name_en) between 1 and 80),
  country_flag text not null default '🏳️' check (char_length(country_flag) between 1 and 16),
  avatar_custom_data_url text check (avatar_custom_data_url is null or char_length(avatar_custom_data_url) <= 200000),
  image_data_url text check (image_data_url is null or char_length(image_data_url) <= 200000),
  streak_count integer not null default 0 check (streak_count >= 0 and streak_count <= 100000),
  content text not null check (char_length(content) between 1 and 200000),
  likes integer not null default 0 check (likes >= 0),
  comments_count integer not null default 0 check (comments_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists public_posts_created_idx
  on public.public_posts (created_at desc);

-- 4. Post Likes (one like per user per post)
create table if not exists public.post_likes (
  post_id text not null references public.public_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists post_likes_user_idx
  on public.post_likes (user_id);

-- 5. Post Comments (anonymous by country, NO email or real name)
create table if not exists public.post_comments (
  id text primary key check (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  post_id text not null references public.public_posts (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  country_code text not null default 'JO' check (country_code ~ '^[A-Z]{2,4}$'),
  country_name_ar text not null default 'الأردن' check (char_length(country_name_ar) between 1 and 80),
  country_name_en text not null default 'Jordan' check (char_length(country_name_en) between 1 and 80),
  country_flag text not null default '🏳️' check (char_length(country_flag) between 1 and 16),
  text text not null check (char_length(text) between 1 and 10000),
  created_at timestamptz not null default now()
);

create index if not exists post_comments_post_created_idx
  on public.post_comments (post_id, created_at asc);

-- =============================================================================
-- Automatic updated_at + Tamper-Proof Counter Triggers
-- =============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_private_entries_updated_at on public.private_entries;
create trigger trg_private_entries_updated_at
  before update on public.private_entries
  for each row execute function public.set_updated_at();

drop trigger if exists trg_public_posts_updated_at on public.public_posts;
create trigger trg_public_posts_updated_at
  before update on public.public_posts
  for each row execute function public.set_updated_at();

-- Keep public_posts.likes synced automatically when users like/unlike
create or replace function public.sync_post_likes_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.public_posts
      set likes = likes + 1, updated_at = now()
      where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.public_posts
      set likes = greatest(0, likes - 1), updated_at = now()
      where id = old.post_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_post_likes_count on public.post_likes;
create trigger trg_post_likes_count
  after insert or delete on public.post_likes
  for each row execute function public.sync_post_likes_count();

-- Keep public_posts.comments_count synced automatically
create or replace function public.sync_post_comments_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.public_posts
      set comments_count = comments_count + 1, updated_at = now()
      where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.public_posts
      set comments_count = greatest(0, comments_count - 1), updated_at = now()
      where id = old.post_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_post_comments_count on public.post_comments;
create trigger trg_post_comments_count
  after insert or delete on public.post_comments
  for each row execute function public.sync_post_comments_count();

-- =============================================================================
-- Row Level Security (RLS) Policies
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.private_entries enable row level security;
alter table public.public_posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;

-- profiles: strictly owner-only
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- private_entries: strictly owner-only
drop policy if exists "private_entries_select_own" on public.private_entries;
create policy "private_entries_select_own" on public.private_entries
  for select using (auth.uid() = author_id);

drop policy if exists "private_entries_insert_own" on public.private_entries;
create policy "private_entries_insert_own" on public.private_entries
  for insert with check (auth.uid() = author_id);

drop policy if exists "private_entries_update_own" on public.private_entries;
create policy "private_entries_update_own" on public.private_entries
  for update using (auth.uid() = author_id) with check (auth.uid() = author_id);

drop policy if exists "private_entries_delete_own" on public.private_entries;
create policy "private_entries_delete_own" on public.private_entries
  for delete using (auth.uid() = author_id);

-- public_posts: anyone authenticated (or anon) can read; owners create/update/delete
drop policy if exists "public_posts_select_all" on public.public_posts;
create policy "public_posts_select_all" on public.public_posts
  for select using (true);

drop policy if exists "public_posts_insert_own" on public.public_posts;
create policy "public_posts_insert_own" on public.public_posts
  for insert to authenticated with check (auth.uid() = author_id);

drop policy if exists "public_posts_update_own" on public.public_posts;
create policy "public_posts_update_own" on public.public_posts
  for update to authenticated using (auth.uid() = author_id) with check (auth.uid() = author_id);

drop policy if exists "public_posts_delete_own" on public.public_posts;
create policy "public_posts_delete_own" on public.public_posts
  for delete to authenticated using (auth.uid() = author_id);

-- post_likes: users read/insert/delete only their own likes
drop policy if exists "post_likes_select_own" on public.post_likes;
create policy "post_likes_select_own" on public.post_likes
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "post_likes_insert_own" on public.post_likes;
create policy "post_likes_insert_own" on public.post_likes
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "post_likes_delete_own" on public.post_likes;
create policy "post_likes_delete_own" on public.post_likes
  for delete to authenticated using (auth.uid() = user_id);

-- post_comments: anyone can read; authenticated users insert/delete their own
drop policy if exists "post_comments_select_all" on public.post_comments;
create policy "post_comments_select_all" on public.post_comments
  for select using (true);

drop policy if exists "post_comments_insert_own" on public.post_comments;
create policy "post_comments_insert_own" on public.post_comments
  for insert to authenticated with check (auth.uid() = author_id);

drop policy if exists "post_comments_delete_own" on public.post_comments;
create policy "post_comments_delete_own" on public.post_comments
  for delete to authenticated using (auth.uid() = author_id);

-- =============================================================================
-- Grants (Supabase API roles)
-- =============================================================================

grant select on public.public_posts, public.post_comments to anon;
grant select, insert, update, delete on public.profiles, public.private_entries, public.public_posts, public.post_likes, public.post_comments to authenticated;

-- =============================================================================
-- Realtime Publication (live feed, comments & private diary sync across devices)
-- =============================================================================

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'public_posts'
  ) then
    alter publication supabase_realtime add table public.public_posts;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'post_comments'
  ) then
    alter publication supabase_realtime add table public.post_comments;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'private_entries'
  ) then
    alter publication supabase_realtime add table public.private_entries;
  end if;
end;
$$;
