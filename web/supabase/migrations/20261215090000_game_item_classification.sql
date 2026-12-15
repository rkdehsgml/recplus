-- Optional editorial fields. Existing prompts, IDs and play snapshots stay unchanged.
alter table public.game_items
  add column if not exists category text check (char_length(category) <= 60),
  add column if not exists difficulty text check (difficulty in ('easy', 'moderate', 'advanced'));
