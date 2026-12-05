-- YARUKI: semesters
-- Run this ONCE in the Supabase SQL Editor (safe to run again).

create table if not exists public.semesters (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  start_date  date,
  end_date    date,
  created_at  timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

alter table public.semesters enable row level security;

drop policy if exists "Users can view their own semesters" on public.semesters;
drop policy if exists "Users can create their own semesters" on public.semesters;
drop policy if exists "Users can update their own semesters" on public.semesters;
drop policy if exists "Users can delete their own semesters" on public.semesters;

create policy "Users can view their own semesters"
  on public.semesters for select
  using (auth.uid() = user_id);

create policy "Users can create their own semesters"
  on public.semesters for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own semesters"
  on public.semesters for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own semesters"
  on public.semesters for delete
  using (auth.uid() = user_id);

-- A subject can belong to one semester. Deleting a semester keeps its
-- subjects; they simply move back to "No semester".
alter table public.subjects
  add column if not exists semester_id uuid
  references public.semesters (id) on delete set null;

create index if not exists subjects_semester_id_idx
  on public.subjects (semester_id);

-- A subject can only be placed in a semester that belongs to the same user.
create or replace function public.check_subject_semester_owner()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.semester_id is not null and not exists (
    select 1
    from public.semesters s
    where s.id = new.semester_id
      and s.user_id = new.user_id
  ) then
    raise exception 'Semester does not belong to this user';
  end if;

  return new;
end;
$$;

drop trigger if exists subjects_semester_owner on public.subjects;

create trigger subjects_semester_owner
  before insert or update of semester_id on public.subjects
  for each row execute function public.check_subject_semester_owner();
