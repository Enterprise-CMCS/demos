# Local renewal migration restore

This tool restores the `demos_app` schema from a trusted custom-format PostgreSQL archive into a **new** local database. It never replaces or drops an existing database. It is for a disposable development loop, not production disaster recovery.

The TablePlus `DEMOS_DB_Dec_29.sql` export is not a valid input: it fails to restore and does not contain all required database objects. Before running the migration, create and verify a custom-format archive of `demos_app` using `pg_dump -Fc`; keep it outside the repository. Use your normal local PostgreSQL connection settings and a role with sufficient read permissions.

```sh
PGHOSTADDR=127.0.0.1 pg_dump --no-password --host=127.0.0.1 --port=5432 \
  --username=postgres --dbname=demos --format=custom --schema=demos_app \
  --file=/secure/path/demos-before-renewal.dump
```

Restore using a local PostgreSQL role with `CREATEDB` and the privileges needed to recreate the archive's extensions. Credentials must come from a local `.pgpass` file or environment, not command-line arguments.

```sh
node scripts/extensionDatabaseResetter/restore-local.js \
  --archive /secure/path/demos-before-renewal.dump \
  --database demos_renewal_restore_01 \
  --port 5432 \
  --user postgres \
  --confirm RESTORE:demos_renewal_restore_01
```

Only `127.0.0.1` is used. Do not run this through a tunnel to a remote database. The target database must not already exist. The restore runs as one transaction and checks key DEMOS tables, Prisma migration metadata, history functions, and enabled triggers. On failure, the newly created database is left in place for inspection; the original is untouched.

Only `demos_app` is restored; public objects, PostgreSQL extensions, cron jobs, ownership, grants, and cluster-wide roles are **not** restored. Missing external dependencies will cause the restore to fail. The basic checks do not certify complete backup contents. Point the local application at the new database only after reviewing the result. Creating or restoring an archive can contain sensitive data; do not commit it.

Run the safety tests with:

```sh
node --test scripts/extensionDatabaseResetter/restore-local.test.js
```
