# Gilman Land Report

A phone web app for the Gilman family land: camera photos and stand sits, with weather, sun and moon for each entry.

- Hosting: GitHub Pages (free). Data and photos: Supabase (free plan), private to invited people.
- Weather: Open-Meteo (free, no key), hourly at the photo's time for the land's location.
- Sun and moon: worked out in the app, no internet needed.

## One-time setup
1. In Supabase, open SQL Editor, paste `setup.sql`, press Run.
2. In Supabase, Authentication > Sign In / Providers: turn off "Allow new users to sign up". Under URL Configuration, set Site URL to the app's GitHub Pages address.
3. In Supabase, Project Settings > API: copy the Project URL and the anon public key into `config.js` on GitHub.
4. Authentication > Users > Invite user: add each hunter's email.
5. Planner: in SQL Editor, paste `planner.sql`, press Run. Until then the Planner page says it needs this step.
6. Permissions: in SQL Editor, paste `permissions.sql`, press Run. Newer Supabase projects don't give the app access to tables made in SQL until this runs (the app shows "The database is blocking the app").
7. Planting notes: in SQL Editor, paste `planting-notes.sql`, press Run. Until then a planting with notes won't save (one without notes still does).
