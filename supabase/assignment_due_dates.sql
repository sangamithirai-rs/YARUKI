-- Convert assignment due dates from timestamptz to date.
-- Run this migration once in the Supabase SQL Editor.

alter table public.assignments
  alter column due_date type date
  using (due_date::date);
