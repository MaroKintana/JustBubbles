# Just Bubbles

Cozumel dive centers, rated just by how they treat the reef. A static site (plain HTML, CSS and JavaScript, no build step) hosted on GitHub Pages, with shared reviews stored in a free Supabase database.

## Files
- `index.html`, `css/style.css`, `js/app.js`: the site
- `js/data.js`: the quiz questions and weights, sample operators, and the 58 real Cozumel dive centers (name, address, lat, lng, marina pin, website, temporarily closed)
- `config.js`: Supabase Project URL and public anon/publishable key. Never put a secret or service_role key here.
- `supabase/setup.sql`: run once in Supabase's SQL Editor to create the tables, limits and security rules; then `supabase/admin.sql` and `supabase/privacy-update.sql`
- `fonts/`: Manrope, self-hosted (no Google Fonts)
- `vendor/`: Leaflet 1.9.4 and Leaflet.markercluster 1.5.3 (map library)

## Abuse protection
- Row-level security: visitors can only read visible reviews, add reviews, and add reports. Nobody can edit or delete from the site.
- Limits: 5 reviews per visitor per hour, 300 site-wide per day, 10 reports per visitor per hour (by salted hash of IP).
- A review reported by 3 different visitors is hidden automatically. Un-hide or delete it in Supabase > Table Editor > reviews.
- A hidden form field catches simple bots.

## Custom domain later
Buy the domain, then add it in GitHub > Settings > Pages > Custom domain and follow GitHub's DNS instructions.

Map tiles: standard OpenStreetMap tiles (no key needed, attribution shown on the map). If traffic grows a lot, switch to a dedicated tile provider.

## Admin
- `admin.html` (https://justbubbles.org/admin.html): sign in with an emailed link, see flagged reviews, hide or restore any review. Nothing is deleted.
- One-time setup: run `supabase/admin.sql` in Supabase's SQL Editor with your email on the last line, and in Supabase > Authentication > URL Configuration set Site URL to `https://justbubbles.org` and add `https://justbubbles.org/admin.html` to Redirect URLs.
- To add another admin later, run: `insert into public.admins (email) values ('their@email');`

## Backups
`.github/workflows/backup.yml` downloads all public reviews (JSON + CSV) every Monday and Thursday and keeps each copy for 90 days under GitHub > Actions > Back up reviews. It also stops the free Supabase project from pausing.

## Updating CSS or JS
Bump the `?v=` number on the links in `index.html` and `admin.html`, so browsers fetch the new files.
