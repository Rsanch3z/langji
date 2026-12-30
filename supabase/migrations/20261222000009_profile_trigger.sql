-- Auto-create profile when a user signs up via auth trigger.
-- Uses security definer to bypass RLS (runs as postgres, not the new user).
-- Nickname defaults to the email prefix; user can update it later.

create or replace function handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, split_part(new.email, '@', 1))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
