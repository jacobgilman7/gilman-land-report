-- Adds a notes box to Food Plots plantings. Safe to run more than once.
alter table plantings add column if not exists notes text;
notify pgrst, 'reload schema';
