alter table public.ddays
  drop constraint ddays_tone_allowed,
  add constraint ddays_tone_allowed check (
    tone in ('accent', 'green', 'blue', 'purple', 'gold', 'teal', 'rose', 'orange', 'brown', 'navy', 'plum')
  );
