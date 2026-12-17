# Migrations

Each `.sql` file is applied once, in name order, and recorded in `schema_migrations`.
Never edit a migration that has been released: add a new file instead.
(001 has not been released yet, so it is still being edited.)

The reference catalogues shipped with the application (French communes, given
names, occupations) are not in these migrations: they live in a separate,
read-only database file, `catalogues.db`, rebuilt from public data by a script.
See docs/catalogues.md.
