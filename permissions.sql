-- Gilman Land Report: let signed-in people read and save. Paste into Supabase > SQL Editor and press Run.
-- Fixes "permission denied for table ...". Safe to run more than once.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table entries, lists, plantings, settings, plans to authenticated;
revoke all on table entries, lists, plantings, settings, plans from anon;
notify pgrst, 'reload schema';
