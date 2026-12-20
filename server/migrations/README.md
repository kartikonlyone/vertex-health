# Database upgrades

You do NOT need to run any SQL by hand. Every time the API starts, `ensureSchema()` in `src/db.js` upgrades an older database
(adds the missing tables / columns such as `membership_plans`, payment fields, item status, bill tokens ...).
It only ADDS things and never deletes data, and is safe to run again and again.

Fresh install: run `schema.sql` (safe to re-run, never drops anything). `seed-demo.sql` is optional demo data for local testing.
