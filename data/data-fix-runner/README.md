# Data-fix runner (`demosdfx`)

Standalone TypeScript CLI for linting and executing targeted PostgreSQL data fixes against an existing DEMOS database.

## Setup

Install dependencies from `data/data-fix-runner`:

```sh
cd data/data-fix-runner
npm ci
```

## Lint

Lint the repository's default fixes directory (`server/src/data_fixes/`) without AWS credentials or a database connection:

```sh
npm run demosdfx -- lint
```

To lint a specific directory, pass it as an optional argument (relative paths resolve from the current working directory):

```sh
npm run demosdfx -- lint ../../server/src/data_fixes/my_fix
```

The default scan checks flat `.sql` files in `server/src/data_fixes/` and `.sql` files in each immediate fix subdirectory. Put a forward fix and its reversal in the same `server/src/data_fixes/<name_of_data_fix>/` folder; their `reverse` / `reverses` header references remain file names, not paths. Files with `runner: demosdfx` are validated against `server/src/model/migrations/` and parsed with `libpg-query`. Manual `runner: psql` fixes remain lintable for headers and reversal pairing, but cannot be executed by this runner.

## Run

Execute a single reviewed `runner: demosdfx` fix:

```sh
npm run demosdfx -- run <env> <file> [--apply]
```

- A bare `<file>` name resolves under `server/src/data_fixes/`; nested fixes require an explicit path.
- Dry run is the default. It runs the fix inside a transaction as `demos_data_fix`, checks row counts, evidence, and deferred constraints, and rolls back. Transactional row changes, history, and ledger writes are rolled back, but PostgreSQL sequences are not transactional and may still advance.
- `--apply` commits the fix atomically with a `demos_app.data_fix_log` entry and requires Jenkins metadata environment variables: `APPROVED_BY`, `APPLIED_BY`, `GIT_COMMIT`, and `BUILD_URL`.
- Setting `DATA_FIX_RESULT_FILE` to a new absolute path writes a v1 JSON outcome record (`version`, `environment`, `filename`, `mode`, `outcome`, `rowsAffected`, `failurePhase`, `rollbackStatus`, `cleanupStatus`) using exclusive creation (`wx`, mode `0600`).
- Exit code `0` indicates a successful dry run, applied fix, or idempotent no-op (already applied with matching checksum); exit code `1` indicates validation, execution, rollback, cleanup, or result-file failure.

Timeout defaults are defined in `src/dataFix.ts`: `DATA_FIX_BODY_TIMEOUT_MS` limits the complete multi-statement SQL body, `DATA_FIX_STATEMENT_TIMEOUT_MS` limits each statement, `DATA_FIX_LOCK_TIMEOUT_MS` bounds each lock wait, and `DATA_FIX_IDLE_IN_TRANSACTION_SESSION_TIMEOUT_MS` limits idle time in an open transaction. They apply in both dry-run and apply modes.

## Generate

Deterministically compile a central DML `.sql` file and fix metadata into a lint-verified `runner: demosdfx` forward and reverse pair under `server/src/data_fixes/<YYYYMMDD>_<TICKET>_<slug>/` (database-free):

```sh
npm run demosdfx -- generate \
  --sql /path/to/central_fix.sql \
  --meta /path/to/meta.json \
  --ticket DEMOS-3152 \
  --slug fix_example \
  --author "Jane Doe" \
  --data-owner "Product Owner" \
  --environments "dev, test, impl, prod" \
  --source "Jira DEMOS-3152" \
  --expected-rows 1
```

- CLI flags override fields loaded from `--meta <json>`.
- `--requires-migration` defaults to the latest migration folder in `server/src/model/migrations/` when omitted.
- `--date <YYYYMMDD>` defaults to today's UTC date.
- `--out-dir <dir>` overrides the default `server/src/data_fixes/` output directory.
- `--dry-run` prints the generated file paths and SQL without writing to disk.
- Existing output files are never overwritten unless `--force` is passed.
- Every generated pair is validated in memory with `lintFile()` and `lintReversePairs()` before writing.

## Testing

Unit, type, and lint checks (database-free):

```sh
npm run test
npm run tsc
npm run lint
```

### PostgreSQL integration test

Run the opt-in live suite from the repository root:

```sh
bash .devcontainer/run-data-fix-integration.sh
```

The launcher runs the existing devcontainer app image with a disposable PostgreSQL 17 service in a uniquely named Compose project. It migrates and refreshes only that database, runs `npm --prefix data/data-fix-runner run test:integration`, and removes that project and its temporary dependency volumes on success or failure. It does not start or connect to the persistent `db` service, publish a database port, or use AWS/RDS. Ordinary `npm test` discovery remains database-free.

Before installing dependencies or running migrations, the app verifies `DEVCONTAINER=true`, `CURRENT_ENV=local`, `IS_TEST_MIGRATION=true`, and the complete per-run disposable database target. Missing or unexpected settings stop the run with guidance and without opening a database connection.

The DEMOS-3362 integration cases seed a synthetic Flint parent and Extension renewal from `scripts/seed_demos_3362.sql` and a synthetic Utah demonstration from `scripts/seed_demos_3362_utah.sql`. They run each state's forward SQL and reversal in the disposable database. Each seed aborts if its fixed application ID already exists; use these only in a local test database.
