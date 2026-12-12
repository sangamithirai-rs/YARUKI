create table if not exists public.assignment_subtasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  title text not null,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.assignment_subtasks enable row level security;

create policy "Users can view their own assignment subtasks"
  on public.assignment_subtasks for select
  using (auth.uid() = user_id);

create policy "Users can create their own assignment subtasks"
  on public.assignment_subtasks for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.assignments
      where assignments.id = assignment_subtasks.assignment_id
        and assignments.user_id = auth.uid()
    )
  );

create policy "Users can update their own assignment subtasks"
  on public.assignment_subtasks for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own assignment subtasks"
  on public.assignment_subtasks for delete
  using (auth.uid() = user_id);
