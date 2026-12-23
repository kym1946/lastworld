create extension if not exists citext with schema extensions;
create table public.profiles(
  id uuid primary key references auth.users on delete cascade,
  pseudo citext unique not null check (char_length(pseudo) between 3 and 20),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
create policy "lecture connectés" on public.profiles for select to authenticated using (true);
create function public.new_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id,pseudo) values (new.id, new.raw_user_meta_data->>'pseudo');
  return new;
end $$;
revoke execute on function public.new_profile() from public, anon, authenticated;
create trigger on_signup after insert on auth.users for each row execute function public.new_profile();
