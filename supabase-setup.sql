-- Magical Gesture Christmas Tree — Supabase 共享照片墙初始化脚本
-- 在 Supabase 控制台左侧打开 SQL Editor -> New query，完整粘贴并点击 Run 即可

-- 1. 照片墙元数据表
create table if not exists public.tree_photos (
  id bigint generated always as identity primary key,
  image_url text not null check (image_url like 'https://%' and char_length(image_url) <= 500),
  caption text not null default '' check (char_length(caption) <= 32),
  author text not null default '' check (char_length(author) <= 20),
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists tree_photos_approved_created_idx
  on public.tree_photos (approved, created_at desc);

-- 2. 开启行级安全策略（RLS）：访客只能读取已通过的照片、只能插入限定字段，不能篡改或删除他人数据
alter table public.tree_photos enable row level security;

revoke all on public.tree_photos from anon, authenticated;
grant select (id, image_url, caption, author, approved, created_at) on public.tree_photos to anon, authenticated;
grant insert (image_url, caption, author) on public.tree_photos to anon, authenticated;

drop policy if exists "Public read approved photos" on public.tree_photos;
create policy "Public read approved photos" on public.tree_photos
  for select to anon, authenticated
  using (approved = true);

drop policy if exists "Public insert photos" on public.tree_photos;
create policy "Public insert photos" on public.tree_photos
  for insert to anon, authenticated
  with check (true);

-- 3. 公开只写/只读照片存储桶（单张最大 200 KB，仅允许常见图片格式）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tree-photos', 'tree-photos', true, 204800, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 204800,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Public read tree-photos" on storage.objects;
create policy "Public read tree-photos" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'tree-photos');

drop policy if exists "Public upload tree-photos" on storage.objects;
create policy "Public upload tree-photos" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'tree-photos');

-- 4. 云端照片池自动封顶：始终保留最新 240 条已审核 + 120 条待审核，防止恶意刷爆
create or replace function public.prune_tree_photos()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;

  delete from public.tree_photos
  where id in (
    select id from public.tree_photos
    where approved = true
    order by created_at desc, id desc
    offset 240
  );

  delete from public.tree_photos
  where id in (
    select id from public.tree_photos
    where approved = false
    order by created_at desc, id desc
    offset 120
  );

  return null;
end;
$$;

drop trigger if exists trg_prune_tree_photos on public.tree_photos;
create trigger trg_prune_tree_photos
  after insert or update of approved on public.tree_photos
  for each statement
  execute function public.prune_tree_photos();

-- ---------------------------------------------------------------------------
-- 默认已开启“先审核再展示”（防止陌生人乱传图）：
-- 新上传的照片 approved 默认为 false，你可以在 Supabase 控制台左侧
-- Table Editor -> tree_photos 里勾选 approved 即可展示，或直接删除不合适的行。
--
-- 如需切换为“上传即直接展示”，在 SQL Editor 运行下面一行：
-- alter table public.tree_photos alter column approved set default true;
-- 想切回“先审核再展示”时运行：
-- alter table public.tree_photos alter column approved set default false;
