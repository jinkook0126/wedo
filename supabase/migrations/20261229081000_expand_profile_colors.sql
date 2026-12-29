alter table public.profiles
  drop constraint profiles_theme_known,
  add constraint profiles_theme_known check (
    theme in ('green', 'blue', 'purple', 'gold', 'teal', 'rose', 'orange', 'brown', 'navy', 'plum')
  );
