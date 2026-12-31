-- 有效花钱 · 每个账号一份账本。请在 Supabase SQL Editor 中整段执行。
begin;
create table if not exists public.forest_books (
  owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  revision uuid not null,
  payload jsonb not null check (jsonb_typeof(payload)='object' and payload ? 'transactions' and jsonb_typeof(payload->'transactions')='array'),
  updated_at timestamptz not null default now()
);
alter table public.forest_books enable row level security;
revoke all on public.forest_books from public, anon, authenticated;
grant select, insert (owner,revision,payload), update (revision,payload) on public.forest_books to authenticated;
drop policy if exists forest_read on public.forest_books;
drop policy if exists forest_create on public.forest_books;
drop policy if exists forest_write on public.forest_books;
create policy forest_read on public.forest_books for select to authenticated using ((select auth.uid())=owner);
create policy forest_create on public.forest_books for insert to authenticated with check ((select auth.uid())=owner);
create policy forest_write on public.forest_books for update to authenticated using ((select auth.uid())=owner) with check ((select auth.uid())=owner);
create or replace function public.forest_touch() returns trigger language plpgsql set search_path='' as $$
begin
 if new.revision=old.revision then raise exception 'revision must change'; end if;
 new.updated_at=now();
 return new;
end;
$$;
drop trigger if exists forest_stamp on public.forest_books;
create trigger forest_stamp before update on public.forest_books for each row execute function public.forest_touch();
notify pgrst,'reload schema';
commit;